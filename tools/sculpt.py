"""Sculpts the toy soldiers as signed distance fields and writes compact meshes.
units ~ metres of a 1.8m man; +y up, +z forward, soldier's RIGHT = -x"""
import numpy as np, sys, json, base64, time, os
from skimage.measure import marching_cubes
import fast_simplification as fs
from multiprocessing import Pool
A=lambda *a:np.array(a,dtype=np.float32)
def nrm(v): v=np.asarray(v,np.float32); return v/max(np.linalg.norm(v),1e-9)
def frame(fwd,up=(0,1,0)):
    f=nrm(fwd); x=nrm(np.cross(up,f)); u=np.cross(f,x); return np.stack([x,u,f]).astype(np.float32)  # rows: x,y,z axes
def rot(rx=0,ry=0,rz=0):
    rx,ry,rz=np.radians([rx,ry,rz]);cx,sx,cy,sy,cz,sz=np.cos(rx),np.sin(rx),np.cos(ry),np.sin(ry),np.cos(rz),np.sin(rz)
    X=np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]]);Y=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]);Z=np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
    return (Y@X@Z).T.astype(np.float32) # rows = local axes in world
L=lambda P,o,R:(P-A(*o))@R.T
W=lambda o,R,p:np.asarray(o)+np.asarray(p)@R
def length(v): return np.sqrt(np.einsum('ij,ij->i',v,v))
def sph(P,c,r): return length(P-A(*c))-r
def ell(P,c,r):
    r=A(*r);q=P-A(*c);k0=length(q/r);k1=length(q/(r*r));return k0*(k0-1)/np.maximum(k1,1e-6)
def box(P,c,h,r=.01):
    q=np.abs(P-A(*c))-(A(*h)-r);return length(np.maximum(q,0))+np.minimum(q.max(1),0)-r
def cap(P,a,b,r1,r2=None):
    r2=r1 if r2 is None else r2;a=A(*a);ba=A(*b)-a;pa=P-a
    t=np.clip(pa@ba/max(ba@ba,1e-9),0,1);return length(pa-t[:,None]*ba)-(r1+(r2-r1)*t)
def cyl(P,a,b,r,rd=.004):
    a=A(*a);ba=A(*b)-a;l=np.linalg.norm(ba);d=ba/l;pa=P-a;y=pa@d;x=length(pa-y[:,None]*d)-r+rd;y=np.abs(y-l/2)-l/2+rd
    return np.minimum(np.maximum(x,y),0)+np.sqrt(np.maximum(x,0)**2+np.maximum(y,0)**2)-rd
def torus(P,c,R,r,ax=1):
    q=P-A(*c);o=[i for i in range(3) if i!=ax];x=np.hypot(q[:,o[0]],q[:,o[1]])-R;return np.hypot(x,q[:,ax])-r
def su(a,b,k):
    h=np.maximum(k-np.abs(a-b),0)/k;return np.minimum(a,b)-h*h*k*.25
def ss(a,b,k): return -su(-a,b,k)   # a minus b
def si(a,b,k): return -su(-a,-b,k)
mn=np.minimum;mx=np.maximum
def U(*d):
    r=d[0]
    for e in d[1:]: r=np.minimum(r,e)
    return r
def noise(P,f,s=0):
    return (np.sin(P[:,0]*f+1.3*np.sin(P[:,1]*f*.8+s)+s)*np.sin(P[:,1]*f*1.1+1.2*np.sin(P[:,2]*f*.9+s*2))*np.sin(P[:,2]*f*.95+1.1*np.sin(P[:,0]*f*.7)+s*3))
def folds(P,a,b,amp,n,s,ends=1.):
    """cloth creases running round a limb, strongest at its ends"""
    a=A(*a);ba=A(*b)-a;l=np.linalg.norm(ba);R=frame(ba,(0.31,.2,.93));q=(P-a)@R.T;t=q[:,2]/l
    an=np.arctan2(q[:,1],q[:,0]);e=np.exp(-((t-1)/.33)**2)*ends+.35
    w=t*n*5.2+an+1.5*np.sin(an+s)+.8*np.sin(2*an+s*2.1);w2=t*n*4.1-an+1.3*np.sin(an*2+s*1.7)
    g=lambda w:(1-np.abs(np.sin(w*.5)))**2.2          # narrow valleys instead of inflated rings
    m=.45+.55*np.sin(an+s*1.3)
    return amp*e*(1.25*g(w)*m+1.05*g(w2)*(1-m)-.32)*np.clip(1.3-np.abs(t-.5)*1.1,0,1)
def ik(a,b,l1,l2,hint):
    a=A(*a);b=A(*b);d=b-a;D=min(np.linalg.norm(d),(l1+l2)*.995);d=nrm(d);x=(l1*l1-l2*l2+D*D)/(2*D);h=np.sqrt(max(l1*l1-x*x,0))
    p=A(*hint);p=nrm(p-d*(p@d));return a+d*x+p*h, a+d*D

def leg(P,hip,foot,knee,ftR,s,boot=True):
    """foot = ankle position, ftR = frame of the foot (rows x,y,z)"""
    k,an=ik(hip,foot,.44,.43,knee)
    d=cap(P,hip,k,.099,.077)+folds(P,hip,k,.009,4.5,s)
    c=cap(P,k,an,.079,.07)+folds(P,an,k,.011,5,s+2)
    d=su(d,c,.05)
    # trouser blouse above the boot
    m=an+(k-an)*.30; d=su(d,cap(P,m,an+(k-an)*.36,.079),.03)+noise(P,38,s)*.0035
    q=L(P,an,ftR)
    # cargo pocket
    side=np.sign(hip[0]) or 1
    m2=np.asarray(hip)*.42+k*.58; R=frame(k-np.asarray(hip),(0,0,1) if abs((k-np.asarray(hip))[2])<.3 else (0,1,0))
    pq=L(P,m2,R)
    out=.083
    pk=box(pq,(-out*side if R[0][0]<0 else out*side,0,0),(.02,.062,.07),.012);pf=box(pq,(-(out+.006)*side if R[0][0]<0 else (out+.006)*side,0,-.052),(.022,.066,.02),.008)
    d=su(d,pk,.012);d=mn(d,pf)
    sh=cap(P,an+(k-an)*.27,an,.058,.052); sh=sh+.003*np.sin(q[:,1]*130)*(q[:,2]>.02)
    toe=ell(q,(0,-.045,.125),(.052,.045,.085));mid=box(q,(0,-.04,.04),(.044,.04,.085),.035);heel=ell(q,(0,-.05,-.022),(.043,.05,.045))
    b=su(su(su(toe,mid,.03),heel,.03),sh,.045)
    b=mx(b,-(q[:,1]+.092))
    so=mx(su(ell(q*A(1,0,1),(0,0,.125),(.058,1,.09)),su(box(q*A(1,0,1),(0,0,.035),(.045,1,.07),.03),ell(q*A(1,0,1),(0,0,-.022),(.049,1,.05)),.03),.03),np.abs(q[:,1]+.088)-.011)
    lace=np.full(len(P),9.,np.float32)
    for i in range(4): lace=mn(lace,cap(q,(-.026,.012+i*.027,.062-i*.006),(.026,.012+i*.027,.062-i*.006),.0065))
    return U(d,su(b,lace,.008),so)

def arm(P,sh,hand,elbow,s,handdir=None,palm=None,grip=True):
    e,h=ik(sh,hand,.285,.27,elbow)
    d=cap(P,sh,e,.074,.058)+folds(P,sh,e,.008,4,s)
    f=cap(P,e,h+(e-h)*.16,.061,.047)+folds(P,h,e,.009,4.5,s+1)
    d=su(d,f,.035)+noise(P,42,s)*.003
    cf=h+(e-h)*.17;dr=nrm(h-e);d=su(d,cyl(P,cf-dr*.018,cf+dr*.018,.051,.008),.008)
    hd=nrm(handdir if handdir is not None else dr);R=frame(hd,palm if palm is not None else (0,1,.01))
    q=L(P,h,R)
    g=su(cap(P,cf,h,.03,.032),ell(q,(0,0,.012),(.036,.024,.044)),.02)
    if grip:
        for i in range(4):
            x=-.027+i*.018;g=su(g,cap(q,(x,.008,.045),(x,-.03,.05),.0115),.006);g=su(g,cap(q,(x,-.03,.05),(x,-.042,.018),.0105),.006)
        g=su(g,cap(q,(-.034,-.004,.0),(-.03,-.036,.036),.013),.01)
    else:
        for i in range(4):
            x=-.027+i*.018;g=su(g,cap(q,(x,0,.04),(x*1.1,-.006,.104-abs(i-1.4)*.008),.0112,.009),.005)
        g=su(g,cap(q,(-.034,-.004,.0),(-.052,-.008,.045),.0125,.010),.01)
    return mn(d,g)

def torso(P,pel,pR,ch,cR,s,pack=None,straps=True,pouches=True):
    """pel: pelvis centre, ch: chest centre"""
    pel=np.asarray(pel);ch=np.asarray(ch)
    p=L(P,pel,pR);c=L(P,ch,cR)
    hips=ell(p,(0,-.02,0),(.172,.135,.128))
    rib=ell(c,(0,.0,0),(.186,.2,.128));shd=cap(c,(-.15,.115,-.01),(.15,.115,-.01),.076)
    pec=su(ell(c,(-.075,.05,.075),(.085,.075,.055)),ell(c,(.075,.05,.075),(.085,.075,.055)),.02)
    d=su(su(su(rib,shd,.08),pec,.04),cap(P,pel,ch,.15),.1)
    # creases of the jacket
    w=c[:,1]*62+np.sin(c[:,0]*17+s)*1.6+np.sin(c[:,2]*21)*.8
    env=np.exp(-((c[:,1]+.17)/.085)**2);d=d+env*.0065*np.sin(w)+noise(P,30,s)*.004
    d=su(d,hips,.05)
    # jacket skirt under the belt
    sk=ell(p,(0,-.045,0),(.187,.12,.142));sk=mx(np.abs(sk)-.011,p[:,1]-.05);sk=sk+.004*np.sin(np.arctan2(p[:,0],p[:,2])*11)
    d=su(d,mx(sk,-(p[:,1]+.12)),.012)
    # collar + neck
    d=su(d,cap(c,(0,.15,-.005),(0,.245,.012),.062,.056),.03)
    col=mx(np.abs(ell(c,(0,.195,.004),(.088,.07,.082)))-.009,np.abs(c[:,1]-.2)-.03);col=mx(col,-box(c,(0,.2,.1),(.018,.06,.06),.004));d=su(d,col,.01)
    # button placket, pockets
    d=su(d,box(c,(0,-.03,.137),(.017,.15,.014),.006),.006)
    for sx in(-1,1):
        q=L(c,(sx*.088,.025,.131),rot(-4,sx*20,0));d=mn(d,box(q,(0,0,0),(.045,.05,.022),.01));d=mn(d,box(q,(0,.037,.004),(.05,.019,.025),.008));d=mn(d,sph(q,(0,.026,.031),.0085))
    # belt
    be=ell(p,(0,.05,0),(.172,.3,.137));be=mx(np.abs(be)-.014,np.abs(p[:,1]-.052)-.025);d=mn(d,be)
    d=mn(d,box(p,(0,.052,.143),(.03,.026,.012),.005));d=mx(d,-box(p,(0,.052,.156),(.018,.014,.006),.002))
    if pouches:
        for sx,z,r in((-1,.118,14),(1,.118,-14),(-1,.066,48),(1,.066,-48)):
            q=L(p,(sx*(.083 if z>.1 else .15),.035,z+.012),rot(0,-r,0));d=mn(d,box(q,(0,0,0),(.034,.046,.024),.009));d=mn(d,box(q,(0,.026,.004),(.037,.019,.026),.007));d=mn(d,sph(q,(0,.014,.03),.007))
        q=L(p,(.16,.0,-.06),rot(0,65,0));cn=su(ell(q,(0,0,0),(.055,.072,.034)),cyl(q,(0,.06,0),(0,.088,0),.018),.012);d=mn(d,cn+.002*np.cos(q[:,0]*160))
    if straps:
        dc=su(su(rib,shd,.08),cap(P,pel,ch,.15),.1);dc=su(dc,pec,.04)
        for sx in(-1,1):
            q=c-A(sx*.082,0,0);st=dc-.016
            st=mx(np.abs(st)-.012,np.abs(q[:,0]-sx*.03*np.clip(c[:,1]*5,-1,1))-.02);d=mn(d,mx(st,-(c[:,1]+.21)))
    if pack=='roll':
        d=mn(d,box(c,(0,.0,-.175),(.115,.12,.055),.03)+noise(P,40)*.004);r=cap(c,(-.13,.145,-.17),(.13,.145,-.17),.052)+.003*np.sin(np.arctan2(c[:,1]-.145,c[:,2]+.17)*2+c[:,0]*20);d=mn(d,r)
        for x in(-.07,.07): d=mn(d,mx(np.abs(U(cap(c,(-.13,.145,-.17),(.13,.145,-.17),.056),box(c,(0,0,-.175),(.12,.125,.06),.03)))-.006,np.abs(c[:,0]-x)-.012))
        d=mn(d,box(c,(0,-.04,-.232),(.06,.05,.018),.012))
    if pack=='radio':
        d=mn(d,box(c,(0,.035,-.2),(.14,.2,.075),.018));d=mn(d,box(c,(0,.215,-.2),(.147,.028,.083),.012))
        for x in(-.075,-.02): d=mn(d,cyl(c,(x,.23,-.19),(x,.268,-.19),.018))
        for i in range(5): d=ss(d,box(c,(0,-.1+i*.035,-.278),(.085,.007,.01),.003),.004)
        d=mn(d,cyl(c,(.095,.2,-.2),(.095,.31,-.2),.02));d=mn(d,cap(c,(.095,.3,-.2),(.095,.78,-.2),.014,.0105));d=mn(d,sph(c,(.095,.79,-.2),.02))
    if pack=='bag':
        q=L(c,(.2,-.24,-.03),rot(0,80,0));d=mn(d,box(q,(0,0,0),(.1,.082,.045),.018));d=mn(d,box(q,(0,.045,.012),(.105,.042,.046),.014))
        d=mn(d,box(q,(0,-.018,.05),(.012,.036,.012),.003));d=mn(d,box(q,(0,-.018,.05),(.036,.012,.012),.003))
        d=mn(d,mx(np.abs(su(ell(c,(0,0,0),(.2,.23,.15)),cap(c,(-.15,.115,-.01),(.15,.115,-.01),.09),.08))-.012,np.abs(c@nrm((.72,.69,0))+.0)-.02))
    return d

def head(P,c,R,hat='helmet',s=0):
    """c = head centre (between the ears)"""
    K=1.13;q=L(P,c,R)/K
    d=su(ell(q,(0,.02,-.008),(.083,.105,.097)),ell(q,(0,-.052,.026),(.06,.062,.066)),.04)
    d=su(d,cap(q,(0,-.06,-.02),(0,-.16,-.03),.053),.03)
    for sx in(-1,1):
        d=ss(d,ell(q,(sx*.034,.012,.094),(.021,.014,.02)),.012);d=su(d,sph(q,(sx*.033,.010,.074),.0125),.004)
        d=su(d,ell(q,(sx*.043,-.026,.066),(.022,.017,.02)),.018);d=su(d,cap(q,(sx*.014,.032,.092),(sx*.055,.03,.076),.0085),.01)
        e=ell(q,(sx*.086,-.005,-.005),(.012,.031,.021));e=ss(e,ell(q,(sx*.098,-.003,.0),(.007,.018,.011)),.005);d=su(d,e,.006)
    d=su(d,cap(q,(0,.022,.09),(0,-.017,.112),.0095,.0145),.012);d=su(d,cap(q,(-.012,-.022,.099),(.012,-.022,.099),.0085),.008)
    d=su(d,ell(q,(0,-.09,.07),(.027,.02,.022)),.018)
    d=su(d,cap(q,(-.02,-.047,.09),(.02,-.047,.09),.0075),.006);d=su(d,cap(q,(-.016,-.061,.088),(.016,-.061,.088),.0075),.006);d=ss(d,cap(q,(-.026,-.0535,.099),(.026,-.0535,.099),.0035),.004)
    if hat=='cap':
        band=mx(ell(q,(0,.06,-.01),(.106,.2,.117)),np.abs(q[:,1]-.075)-.026)
        t=L(q,(0,.128,.0),rot(-9,0,0));top=ell(t,(0,0,0),(.158,.037,.165));top=su(top,ell(t,(0,.012,.09),(.08,.035,.06)),.03)
        d=mn(d,su(band,top,.02));v=L(q,(0,.05,.1),rot(24,0,0));vis=mx(np.abs(ell(v,(0,-.03,.0),(.103,.045,.088)))-.007,-(v[:,2]+.02));vis=mx(vis,-(v[:,1]+.02));d=mn(d,vis)
        d=mn(d,cap(q,(-.09,.057,.075),(.09,.057,.075),.0085)) if False else d
        d=mn(d,ell(q,(0,.108,.142),(.022,.024,.014)));d=su(d,mx(np.abs(ell(q,(0,.06,-.01),(.11,.2,.121)))-.005,np.abs(q[:,1]-.056)-.007),.004)
        d=su(d,mx(ell(q,(0,.01,-.03),(.089,.09,.095)),q[:,2]-.02),.01)
    else:
        h=ell(q,(0,.052,-.008),(.137,.128,.158));h=mx(h,-(q[:,1]-.035-.012*np.cos(np.arctan2(q[:,0],q[:,2])*2)))
        rim=ell(q,(0,.045,-.004),(.156,.05,.182));y=q[:,1]-.036-.012*np.cos(np.arctan2(q[:,0],q[:,2])*2);rim=mx(rim,np.abs(y)-.0085)
        h=su(h,rim,.022);inn=ell(q,(0,.02,-.008),(.112,.11,.13))
        h=ss(h,mx(inn,q[:,1]-.05),.006)
        bd=mx(np.abs(ell(q,(0,.052,-.008),(.137,.128,.158)))-.0065,np.abs(q[:,1]-.082)-.011);h=mn(h,bd)
        if hat=='net':
            u=np.arctan2(q[:,0],q[:,2]+.008);v=q[:,1]*8;n=np.maximum(np.abs(np.sin(u*9+v*2.6)),np.abs(np.sin(u*9-v*2.6)));h=h-.0045*np.clip((n-.93)/.07,0,1)*(q[:,1]>.06)
        if hat=='leaf':
            for i in range(11):
                an=i*2.399;r=.09+.02*np.sin(i*3);y=.135+.02*np.cos(i*5);lq=L(q,(r*np.sin(an),y,r*np.cos(an)-.008),rot(-35+20*np.sin(i),np.degrees(an),25*np.cos(i*2)));h=mn(h,ell(lq,(0,.02,0),(.021,.05,.009)))
        if hat=='cross':
            f=np.abs(ell(q,(0,.052,-.008),(.137,.128,.158)))-.011;h=mn(h,mx(f,mx(np.minimum(mx(np.abs(q[:,0])-.014,np.abs(q[:,1]-.125)-.04),mx(np.abs(q[:,0])-.04,np.abs(q[:,1]-.125)-.014)),-q[:,2])))
        for sx in(-1,1): d=mn(d,cap(q,(sx*.098,.03,.02),(sx*.05,-.095,.05),.0085))
        d=mn(d,cap(q,(-.05,-.095,.05),(.05,-.095,.05),.0095));d=mn(d,h)
    return d*K

def rifle(P,o,R,kind='m16'):
    q=L(P,o,R)  # origin = pistol grip, z = muzzle, y up
    if kind=='m16':
        d=box(q,(0,.045,.07),(.019,.036,.125),.007);d=mn(d,box(q,(0,.036,-.17),(.0165,.04,.125),.01));d=ss(d,box(q,(0,-.03,-.13),(.03,.03,.06),.01),.01)
        d=mn(d,box(q,(0,.02,-.29),(.018,.062,.012),.006));d=mn(d,cap(q,(0,.02,0),(0,-.06,-.028),.0175))
        m=L(q,(0,-.05,.115),rot(-10,0,0));d=mn(d,box(m,(0,0,0),(.0135,.075,.03),.006))
        hg=cyl(q,(0,.05,.195),(0,.05,.4),.029);hg=hg+.0028*np.sin(q[:,2]*190);d=mn(d,hg);d=mn(d,cyl(q,(0,.05,.38),(0,.05,.6),.0125));d=mn(d,cyl(q,(0,.05,.57),(0,.05,.625),.0175))
        d=mn(d,cap(q,(0,.05,.41),(0,.112,.41),.0085));d=mn(d,box(q,(0,.115,.06),(.009,.01,.09),.005));d=mn(d,cap(q,(0,.08,-.015),(0,.115,-.015),.01));d=mn(d,cap(q,(0,.08,.14),(0,.115,.14),.01))
        d=mn(d,cap(q,(0,-.008,.02),(0,-.008,.07),.006))
    elif kind=='sniper':
        d=box(q,(0,.04,.05),(.019,.03,.16),.01);d=mn(d,box(q,(0,.02,-.22),(.0175,.045,.12),.012));d=mn(d,cap(q,(0,.03,-.06),(0,-.045,-.05),.019));d=su(d,cap(q,(0,.025,-.04),(0,.02,-.14),.018),.02)
        d=mn(d,box(q,(0,.03,.27),(.021,.024,.12),.012));d=mn(d,cyl(q,(0,.055,.2),(0,.055,.8),.0135));d=mn(d,cyl(q,(0,.055,.77),(0,.055,.85),.021))
        d=mn(d,cyl(q,(0,.12,-.06),(0,.12,.17),.019));d=mn(d,cyl(q,(0,.12,.15),(0,.12,.225),.029));d=mn(d,cyl(q,(0,.12,-.1),(0,.12,-.05),.026));d=mn(d,cyl(q,(0,.12,.05),(0,.155,.05),.014))
        for z in(0,.11): d=mn(d,box(q,(0,.09,z),(.013,.028,.013),.004))
        for sx in(-1,1): d=mn(d,cap(q,(0,.02,.36),(sx*.075,-.155,.4),.0105))
        d=mn(d,cap(q,(0,.05,0),(-.055,.03,-.01),.0095));d=mn(d,sph(q,(-.058,.028,-.01),.015))
    elif kind=='pistol':
        d=box(q,(0,.045,.055),(.0145,.021,.095),.005);d=mn(d,cap(q,(0,.03,-.012),(0,-.045,-.03),.018));d=mn(d,cap(q,(0,.0,.015),(0,.0,.05),.0065));d=mn(d,cyl(q,(0,.048,.14),(0,.048,.165),.011))
    elif kind=='bazooka':
        d=cyl(q,(0,0,-.52),(0,0,.5),.052,.006);d=mn(d,cyl(q,(0,0,.44),(0,0,.54),.068,.008));d=mn(d,cyl(q,(0,0,-.58),(0,0,-.45),.072,.01))
        for z in(-.28,.12,.3): d=mn(d,cyl(q,(0,0,z-.013),(0,0,z+.013),.06))
        d=mx(d,-cyl(q,(0,0,.4),(0,0,.7),.043));d=mx(d,-cyl(q,(0,0,-.8),(0,0,-.5),.046))
        d=mn(d,cap(q,(0,-.04,.06),(0,-.15,.04),.0175));d=mn(d,cap(q,(0,-.04,.25),(0,-.15,.25),.0175));d=mn(d,box(q,(0,-.06,.0),(.02,.02,.1),.008));d=mn(d,box(q,(-.07,.045,.14),(.017,.032,.038),.006));d=mn(d,cap(q,(-.05,0,.14),(-.07,.03,.14),.012))
        d=mn(d,cyl(q,(0,0,.5),(0,0,.62),.036));d=mn(d,cap(q,(0,0,.6),(0,0,.72),.036,.008))
    return d
def grip(R,o,p): return W(o,R,p)

def base(P,rx,rz,cz=0,cx=0):
    q=P-A(cx,0,cz);n=2.6;r=((np.abs(q[:,0])/rx)**n+(np.abs(q[:,2])/rz)**n)**(1/n);d=(r-1)*min(rx,rz)+.006*np.sin(np.arctan2(q[:,0],q[:,2])*5)
    y=np.abs(q[:,1]+.03)-.03;k=.016;d=d+k;y=y+k
    return np.minimum(np.maximum(d,y),0)+np.sqrt(np.maximum(d,0)**2+np.maximum(y,0)**2)-k+noise(P,26)*.0025

FT=lambda yaw=0,pitch=0:rot(pitch,yaw,0)
AN=.099
def upright(P,role,crouch):
    # weapon-bearing upper bodies; pelvis position differs per stance
    rng=dict(rifle=1,charge=2,officer=3,scout=4,radio=5,medic=6,bazooka=7)[role]
    aim=role in('rifle','bazooka')
    if crouch:
        pel=A(0,.565,-.06);pR=rot(4,-20 if aim else -8,0)
        hr=W(pel,pR,(-.095,-.03,0));hl=W(pel,pR,(.095,-.03,0))
        d=leg(P,hl,A(.15,AN,.27),(0.12,1,.55),FT(8),1.);d=mn(d,leg(P,hr,A(-.17,.115,-.44),(-.15,-1,.55),FT(-14,58),2.))
        lean=9;bs=base(P,.30,.47,-.06)
    elif role=='bazooka':
        return upright(P,role,True)
    elif role=='charge':
        pel=A(0,.93,.02);pR=rot(12,-14,0)
        d=leg(P,W(pel,pR,(.095,-.03,0)),A(.12,AN,.36),(.05,.2,1),FT(4),1.);d=mn(d,leg(P,W(pel,pR,(-.095,-.03,0)),A(-.13,.135,-.36),(-.05,.1,1),FT(-10,28),2.));lean=17;bs=base(P,.27,.52,.02)
    elif role=='medic':
        pel=A(0,.945,0);pR=rot(3,8,0);d=leg(P,W(pel,pR,(.095,-.03,0)),A(.15,AN,-.12),(.1,.1,1),FT(20),1.);d=mn(d,leg(P,W(pel,pR,(-.095,-.03,0)),A(-.13,AN,.17),(-.05,.1,1),FT(-6),2.));lean=5;bs=base(P,.31,.36,.02)
    else:
        w=.2 if role!='rifle' else .19;yw=-24 if aim else 0;pel=A(0,.955,-.01);pR=rot(0,yw,0)
        d=leg(P,W(pel,pR,(.095,-.03,0)),A(w,AN,.09 if aim else .01),(.12,0,1),FT(16),1.);d=mn(d,leg(P,W(pel,pR,(-.095,-.03,0)),A(-w,AN,-.13 if aim else .0),(-.14,0,1),FT(-32 if aim else -16),2.))
        lean=6 if aim else 1;bs=base(P,.36,.29,0.02)
    yaw=dict(rifle=-34,bazooka=-24,charge=-22,officer=-12,scout=0,radio=6,medic=-4)[role]
    cR=rot(lean,yaw,0);ch=pel+A(0,0,0)+W((0,0,0),rot(lean+ (3 if crouch else 0),0,0),(0,.375,0))
    d=su(d,torso(P,pel,pR,ch,cR,rng,dict(rifle='roll',radio='radio',medic='bag',charge='roll').get(role),pouches=role not in('officer',)),.02)
    SR=W(ch,cR,(-.2,.105,-.01));SL=W(ch,cR,(.2,.105,-.01))
    hy=.345;hc=W(ch,cR,(0,hy,.03));hR=rot(3,0,0);hat='net'
    if role=='rifle':
        g=hc+A(-.105,-.125,.20);gR=rot(0,2,0);d=mn(d,rifle(P,g,gR));d=mn(d,arm(P,SR,grip(gR,g,(-.012,-.005,-.035)),(-1,-.35,-.1),3,(.25,.35,1),(1,.0,0)));d=mn(d,arm(P,SL,grip(gR,g,(.012,.005,.27)),(.5,-1,0),4,(-.35,.6,.5),(-.3,-1,0.4)))
        hc=hc+A(-.03,-.01,.03);hR=rot(6,0,-13)
    elif role=='charge':
        g=W(pel,rot(0,0,0),(-.17,.17,.17));gR=rot(-9,16,0);d=mn(d,rifle(P,g,gR));d=mn(d,arm(P,SR,grip(gR,g,(-.012,-.0,-.03)),(-.9,-.1,-1),3,(.2,.3,1),(1,0,0)));d=mn(d,arm(P,SL,grip(gR,g,(.02,.02,.29)),(.9,-1,0),4,(-.5,.5,.3),(-.2,-1,.4)))
        b=L(P,g,gR);d=mn(d,mx(box(b,(0,.028,.70),(.006,.016,.1),.004),(b[:,2]-.8)+np.abs(b[:,1]-.028)*2));d=mn(d,box(b,(0,.035,.6),(.012,.02,.014),.004));hR=rot(-6,0,0);hc=hc+A(0,.0,.03)
    elif role=='officer':
        g=W(ch,rot(0,0,0),(-.13,.13,.56));gR=rot(-2,3,0);d=mn(d,rifle(P,g,gR,'pistol'));d=mn(d,arm(P,SR,g+A(-.004,-.012,-.03),(-1,-.7,0),3,(0,.1,1),(1,0,0)))
        hp=W(pel,pR,(.2,.09,.0));d=mn(d,arm(P,SL,hp,(1,.1,-.75),4,(-.8,-.5,.5),(.3,1,.4),grip=False));hat='cap';hR=rot(0,-5,0)
        q=L(P,W(pel,pR,(-.185,-.03,.0)),rot(0,0,8));d=mn(d,box(q,(0,0,0),(.026,.085,.045),.014));d=mn(d,box(q,(-.006,.055,0),(.027,.03,.049),.012))
        q=L(P,W(pel,pR,(.12,-.05,-.13)),rot(0,20,0));d=mn(d,box(q,(0,0,0),(.09,.075,.02),.01))
    elif role=='scout':
        b=hc+A(0,.012,.155);bR=rot(-2,0,0);q=L(P,b,bR);e=np.full(len(P),9.,np.float32)
        for sx in(-1,1): e=U(e,cyl(q,(sx*.04,0,-.05),(sx*.04,0,.04),.026),cyl(q,(sx*.047,0,.02),(sx*.047,0,.115),.037),cyl(q,(sx*.04,0,-.065),(sx*.04,0,-.04),.031));e=mx(e,-cyl(q,(sx*.047,0,.1),(sx*.047,0,.2),.028))
        e=U(e,box(q,(0,.004,.02),(.03,.014,.035),.006),cyl(q,(0,0,-.03),(0,0,.05),.012));d=mn(d,e)
        for sx,S in((-1,SR),(1,SL)): d=mn(d,arm(P,S,b+A(sx*.085,-.012,.015),(sx*1.,-.55,.1),3+sx,(-sx*.35,.75,.45),(-sx,0,-.2) ))
        for sx in(-1,1): d=mn(d,cap(P,b+A(sx*.07,-.03,0),W(ch,cR,(sx*.06,.17,.09)),.006))
        q=L(P,W(ch,cR,(.02,-.06,-.155)),rot(0,0,-38));d=mn(d,rifle(q,(0,-.03,0),frame((0,1,0),(0,0,-1))));hat='leaf'
    elif role=='radio':
        h=hc+A(-.125,-.03,.035);q=L(P,h,rot(8,-8,6));e=U(box(q,(0,0,0),(.016,.085,.02),.011),box(q,(.012,.075,.0),(.024,.024,.027),.012),box(q,(.012,-.075,.012),(.024,.022,.027),.012));d=mn(d,e)
        d=mn(d,arm(P,SR,h+A(-.022,-.02,-.005),(-1,-.5,.35),3,(.2,.95,.12),(1,-.1,0)))
        pr=h+A(0,-.09,0);last=pr
        for i in range(1,15):
            t=i/14;p=pr*(1-t)+W(ch,cR,(-.1,-.02,-.21))*t+A(-.09*np.sin(t*3.14)-.012*np.sin(t*50),-.14*np.sin(t*3.14),.012*np.cos(t*50));d=mn(d,cap(P,last,p,.0095));last=p
        g=W(ch,cR,(.13,-.10,.24));gR=rot(-42,52,0)
        mp=W(ch,cR,(.12,-.105,.235));d=mn(d,arm(P,SL,mp,(1,-.6,-.2),4,(-.5,.05,1),(-.2,-1,.2),grip=False));m=L(P,mp+A(-.03,.03,.06),rot(-52,-12,0));d=mn(d,box(m,(0,0,0),(.105,.075,.008),.004)-.0012*np.sin(m[:,0]*70)*np.sin(m[:,1]*80));hR=rot(5,6,0)
    elif role=='medic':
        h=W(ch,rot(0,0,0),(-.27,.40,.2));d=mn(d,arm(P,SR,h,(-1,-.5,-.1),3,(-.1,1,.25),(0,.2,-1),grip=False))
        hl=W(ch,rot(0,0,0),(.23,-.13,.24));d=mn(d,arm(P,SL,hl,(1,-.8,-.3),4,(.0,.1,1),(-1,0,0)));q=L(P,hl+A(-.03,-.0,.04),rot(0,10,0))
        r=cyl(q,(-.0,-.06,0),(0,.06,0),.046,.012);r=ss(r,cyl(q,(0,.045,0),(0,.1,0),.018),.005)+.0025*np.sin(np.hypot(q[:,0],q[:,2])*420)*(np.abs(q[:,1])>.05);d=mn(d,r);d=mn(d,cap(q,(.04,-.05,.02),(.06,-.2,.03),.012));hat='cross';hR=rot(-3,-8,0)
        a=W(ch,cR,(.2,.105,-.01))
    elif role=='bazooka':
        g=hc+A(-.155,-.055,.08);gR=rot(-5,1,0);d=mn(d,rifle(P,g,gR,'bazooka'));d=mn(d,arm(P,SR,grip(gR,g,(-.012,-.11,.03)),(-1,-.7,-.2),3,(.4,.3,1),(1,0,0)));d=mn(d,arm(P,SL,grip(gR,g,(.012,-.11,.25)),(.6,-1,-.1),4,(-.7,.4,.4),(-.6,-.4,.7)))
        q=W(ch,cR,(.02,-.02,-.17))
        for i in(-1,0,1): d=mn(d,cyl(P,W(ch,cR,(i*.075,-.17,-.17)),W(ch,cR,(i*.075,.11,-.17)),.036,.008));d=mn(d,cap(P,W(ch,cR,(i*.075,.11,-.17)),W(ch,cR,(i*.075,.17,-.17)),.034,.012))
        d=mn(d,box(L(P,W(ch,cR,(0,-.09,-.17)),cR),(0,0,0),(.122,.045,.047),.015));hR=rot(3,3,6)
    d=mn(d,head(P,hc,hR,hat))
    return mn(d,bs)
def prone(P,role=None,crouch=False):
    pR=np.stack([A(-1,0,0),nrm((0,.13,1)),nrm((0,-1,.13))]).astype(np.float32); # local y -> forward, local z -> down
    pel=A(0,.135,-.30);cR=np.stack([A(-1,0,0),nrm((0,.42,.9)),nrm((0,-.9,.42))]).astype(np.float32);ch=A(0,.235,.05)
    flat=lambda yaw:np.stack([np.cross(nrm((0,-1,-.12)),nrm((np.sin(yaw),-.12,-1))),nrm((0,-1,-.12))*-1*-1,nrm((np.sin(yaw),-.12,-1))]).astype(np.float32)
    def foot(yaw):
        z=nrm((np.sin(yaw),-.35,-1));y=nrm(np.cross(z,(np.cos(yaw),0,np.sin(yaw))));y=y if y[1]<0 else -y;x=np.cross(y,z);return np.stack([x,y,z]).astype(np.float32)
    f1=foot(.35);f2=foot(-.35)
    # the sole faces up/back when lying down
    d=leg(P,A(.09,.12,-.36),A(.25,.095,-1.13),(.6,.1,.0),np.stack([f1[0],-f1[2]*0+nrm((0,.25,1)),nrm((.35,-1,.2))]).astype(np.float32),1.) if False else mn(leg(P,A(.09,.12,-.36),A(.27,.075,-1.10),(.8,.2,0),rotfoot(28),1.),leg(P,A(-.09,.12,-.36),A(-.23,.075,-1.12),(-.8,.2,0),rotfoot(-28),2.))
    d=su(d,torso(P,pel,pR,ch,cR,8,None,pouches=False),.02)
    q=L(P,W(ch,cR,(0,-.03,-.16)),cR);d=mn(d,box(q,(0,0,0),(.1,.1,.045),.025)+noise(P,40)*.004)
    hc=A(-.02,.485,.30);g=A(-.05,.33,.50);gR=rot(1,0,0);d=mn(d,rifle(P,g,gR,'sniper'))
    SR=W(ch,cR,(.2,.105,0));SL=W(ch,cR,(-.2,.105,0))
    if SR[0]>0: SR,SL=SL,SR
    d=mn(d,arm(P,SR,g+A(-.012,-.01,-.085),(-1,-1.,.3),3,(.3,.3,1),(1,0,0)));d=mn(d,arm(P,SL,g+A(.015,.0,.21),(1,-1.2,.2),4,(-.6,.5,.4),(-.3,-1,.3)))
    d=mn(d,head(P,hc,rot(3,0,-8),'leaf'))
    return U(d,base(P,.33,.45,.33),base(P,.36,.33,-.92),base(P,.2,.6,-.35))
def rotfoot(yaw):
    z=nrm((np.sin(np.radians(yaw))*.95,-.02,-.55));y=nrm((0,0,1.));y=nrm(y-z*(y@z));return np.stack([np.cross(y,z),y,z]).astype(np.float32)
def sandbags(P,*_):
    d=np.full(len(P),9.,np.float32);k=0
    for row,(y,n,off) in enumerate(((.085,5,0),(.235,4,0),(.38,3,0))):
        for i in range(n):
            an=(i-(n-1)/2)*.36;r=.80-row*.015;c=(r*np.sin(an),y,r*np.cos(an)-.02);k+=1
            q=L(P,c,rot(4*np.sin(k*2.),np.degrees(an)+5*np.sin(k*7),4*np.sin(k*5)));n4=((np.abs(q[:,0])/.165)**3+(np.abs(q[:,1])/.085)**2.4+(np.abs(q[:,2])/.105)**2.6)**(1/2.6)
            b=(n4-1)*.085*.8+.004*np.sin(q[:,0]*60+3*np.sin(q[:,1]*30+k))+noise(P,30,k)*.005
            b=su(b,cap(q,(.15,.0,-.05),(.15,.0,.05),.022),.02);b=mn(b,cap(q,(-.13,.079,0),(.13,.079,0),.007));d=su(d,b,.012)
    return d
SETS={'rifle':(upright,0),'rifle_d':(upright,1),'charge':(upright,0),'charge_d':(upright,1),'officer':(upright,0),'officer_d':(upright,1),'scout':(upright,0),'scout_d':(upright,1),'radio':(upright,0),'radio_d':(upright,1),'medic':(upright,0),'medic_d':(upright,1),'bazooka':(upright,0),'sniper':(prone,0),'sandbags':(sandbags,0)}
def build(a):
    name,vox,target=a;t=time.time();fn,cr=SETS[name];role=name.split('_')[0];f=lambda P:fn(P.astype(np.float32),role,cr)
    lo,hi=(A(-.85,-.1,-1.35),A(.85,1.0,1.5)) if name=='sniper' else (A(-1,-.05,0),A(1,.55,1.05)) if name=='sandbags' else (A(-.75,-.1,-.95),A(.75,2.3 if name=='radio' else 1.95 if not cr else (2.0 if role=='radio' else 1.6),1.25))
    # coarse pass finds the bounds and the active cells
    n=np.ceil((hi-lo)/vox).astype(int);cs=4;gx=[np.arange(0,k+cs,cs) for k in n];C=np.stack(np.meshgrid(*gx,indexing='ij'),-1).reshape(-1,3);v=f(lo+C*vox).reshape([len(g) for g in gx])
    n=np.array([len(g)*cs for g in gx]);V=np.full(n,vox*3,np.float32)
    act=np.abs(v)<vox*cs*2.6;ins=v<0
    for i in range(cs):
        for j in range(cs):
            for k in range(cs): V[i::cs,j::cs,k::cs][ins]=-vox*3
    idx=np.argwhere(act);o=np.stack(np.meshgrid(*[np.arange(cs)]*3,indexing='ij'),-1).reshape(-1,3);I=(idx[:,None]*cs+o[None]).reshape(-1,3)
    for s in range(0,len(I),400000):
        J=I[s:s+400000];V[J[:,0],J[:,1],J[:,2]]=f(lo+J*vox)
    vv,ff,_,_=marching_cubes(V,0);vv=vv*vox+lo
    # drop loose crumbs
    tri0=len(ff);vv,ff=fs.simplify(vv.astype(np.float32),ff.astype(np.int64),target_count=target,agg=4)
    vv=vv.astype(np.float32)
    def grad(p,e): return np.stack([f(p+A(*(e*(i==k) for k in range(3))))-f(p-A(*(e*(i==k) for k in range(3)))) for i in range(3)],1)/(2*e)
    g=grad(vv,.004);d=f(vv);vv=vv-g*np.clip(d,-vox,vox)[:,None]*.9
    N=grad(vv,.005);N/=np.maximum(length(N),1e-6)[:,None]
    ao=np.zeros(len(vv),np.float32)
    for h,w in((.02,.8),(.045,.7),(.09,.55),(.16,.4),(.26,.25)): ao+=w*np.clip(h-f(vv+N*h),0,h)/h
    ao=np.clip(1-ao*.62,.08,1)
    # orientation check
    a_,b_,c_=vv[ff[:,0]],vv[ff[:,1]],vv[ff[:,2]];fn_=np.cross(b_-a_,c_-a_)
    if np.einsum('ij,ij->i',fn_,N[ff[:,0]]).mean()<0: ff=ff[:,::-1]
    print(name,tri0,len(ff),len(vv),round(time.time()-t,1),flush=True)
    return name,vv,N,ao,ff
if __name__=='__main__':
    names=sys.argv[1].split(',') if len(sys.argv)>1 and sys.argv[1]!='all' else list(SETS);vox=float(sys.argv[2]) if len(sys.argv)>2 else .012;tg=int(sys.argv[3]) if len(sys.argv)>3 else 14000
    out=sys.argv[4] if len(sys.argv)>4 else '/root/ph/sold.json'
    J={}
    with Pool(4) as p:
        for name,v,N,ao,f in p.imap_unordered(build,[(n,vox,tg if n!='sandbags' else tg//2) for n in names]):
            lo=v.min(0);hi=v.max(0);q=np.round((v-lo)/(hi-lo)*65535).astype('<u2');nn=np.concatenate([np.round(N*127).astype(np.int8),np.round(ao*127).astype(np.int8)[:,None]],1)
            J[name]=dict(lo=[round(float(x),5) for x in lo],size=[round(float(x),5) for x in hi-lo],nv=len(v),pos=base64.b64encode(q.tobytes()).decode(),nor=base64.b64encode(nn.tobytes()).decode(),idx=base64.b64encode(f.astype('<u2').tobytes()).decode())
    json.dump(J,open(out,'w'));print(os.path.getsize(out)/1e6,'MB')
