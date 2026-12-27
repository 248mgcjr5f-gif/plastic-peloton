import json,os,base64,numpy as np
from PIL import Image,ImageEnhance
G='/root/game/assets/';os.makedirs(G+'tex',exist_ok=True);R='/root/ph/'
P=json.load(open('/root/work/props.json'))
for k in('ball','cabinet','pad','uke','bootR'): P.pop(k)
used={}
for n,p in P.items():
    for q in p['parts']:
        T=[]
        for i,t in enumerate(q['T']):
            if not t: T.append(None);continue
            if q['al'] and i: T.append(None);continue
            o=t.split('/')[-1].replace('_1k.jpg','.jpg');used[o]=(t,i,n);T.append(o)
        q['T']=T
for o,(t,i,n) in used.items():
    im=Image.open(R+'mod/'+t).convert('RGB').resize((512,512),Image.LANCZOS)
    if 'duck' in o and 'diff' in o:
        a=np.asarray(im).astype(float);m=(a[...,1]>90)&(a[...,0]>180);a[...,1]=np.where(m,a[...,1]*1.38,a[...,1]);a[...,2]=np.where(m,a[...,2]+18,a[...,2]);im=Image.fromarray(np.clip(a,0,255).astype(np.uint8))
    im.save(G+'tex/'+o,quality=84)
json.dump(P,open(G+'props.json','w'),separators=(',',':'))
for t,k,s,n in(('wood_floor','Diffuse',1024,'floor'),('wood_floor','nor_gl',1024,'floor_n'),('wood_floor','arm',512,'floor_r'),('oak_veneer_01','Diffuse',1024,'oak'),('oak_veneer_01','nor_gl',512,'oak_n'),('white_maple_veneer','Diffuse',512,'maple'),('wool_boucle','nor_gl',512,'wool_n'),('curly_teddy_natural','nor_gl',512,'pile_n'),('curly_teddy_natural','Diffuse',512,'pile'),('knitted_fleece','nor_gl',512,'knit_n'),('gingham_check','Diffuse',512,'check')):
    f=R+f'tex/{t}_{k}.jpg'
    if not os.path.exists(f): print('missing',f);continue
    Image.open(f).convert('RGB').resize((s,s),Image.LANCZOS).save(G+f'tex/{n}.jpg',quality=84)
a=np.load(R+'hdr/lythwood_room.npy');m=np.maximum(a.max(2),1e-9);e=np.ceil(np.log2(m));o=np.zeros(a.shape[:2]+(4,),np.uint8);o[...,:3]=np.clip(a/2**e[...,None]*255,0,255);o[...,3]=e+128
json.dump(dict(w=a.shape[1],h=a.shape[0],rgbe=base64.b64encode(o.tobytes()).decode()),open(G+'env.json','w'))
os.system(f'cp {R}sold.json {G}soldiers.json; du -sh {G} {G}*; ls {G}tex | wc -l')
