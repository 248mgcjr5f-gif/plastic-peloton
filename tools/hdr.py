import numpy as np,sys,glob,base64
from PIL import Image
def rd(p):
    b=open(p,'rb').read();i=b.index(b'\n\n')+2;j=b.index(b'\n',i);h,w=int(b[i:j].split()[1]),int(b[i:j].split()[3]);D=np.frombuffer(b,np.uint8)[j+1:];o=np.zeros((h,w,4),np.uint8);k=0
    for y in range(h):
        k+=4
        for c in range(4):
            x=0
            while x<w:
                n=int(D[k]);k+=1
                if n>128: o[y,x:x+n-128,c]=D[k];k+=1;x+=n-128
                else: o[y,x:x+n,c]=D[k:k+n];k+=n;x+=n
    return o[...,:3].astype(np.float32)*(2.**(o[...,3:].astype(np.float32)-136))
if __name__=='__main__':
    ims=[]
    for p in sorted(glob.glob('/root/ph/hdr/*.hdr')):
        a=rd(p);a=a.reshape(a.shape[0]//4,4,a.shape[1]//4,4,3).mean((1,3));np.save(p[:-4]+'.npy',a);print(p,a.shape,a.mean(),a.max());e=a/a.mean()*.35;ims.append((np.clip(e/(1+e)*1.3,0,1)**(1/2.2)*255).astype(np.uint8))
    Image.fromarray(np.concatenate(ims)).save('/root/work/h.jpg')
