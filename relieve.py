import json,math,io,urllib.request,numpy as np,concurrent.futures as F
from PIL import Image
Z=json.load(open('zonas.json'))
def t(z,x,y):
    for i in range(4):
        try:
            a=np.array(Image.open(io.BytesIO(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',timeout=40).read())).convert('RGB'),float);return a[...,0]*256+a[...,1]+a[...,2]/256-32768
        except Exception as e:err=e
    print('falta',z,x,y,err);return np.zeros((256,256))
def zona(k,b,z):
    X=lambda lo:(lo+180)/360*2**z;Y=lambda la:(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*2**z
    x0,x1,y0,y1=int(X(b[0])),int(X(b[2])),int(Y(b[3])),int(Y(b[1]))
    with F.ThreadPoolExecutor(16) as p:T=list(p.map(lambda q:t(z,*q),[(x,y) for y in range(y0,y1+1) for x in range(x0,x1+1)]))
    n=x1-x0+1;A=np.vstack([np.hstack(T[i*n:i*n+n]) for i in range(y1-y0+1)]);np.savez_compressed(f'sal/{k}-alt.npz',a=np.round(A).astype(np.int16),z=z,x0=x0,y0=y0);print(k,A.shape,A.min(),A.max(),flush=True)
for k,b in Z.items():zona(k,[b[2]-.16,b[3]-.16,b[4]+.16,b[5]+.16],11)
zona('colombia',[-79.3,-4.4,-66.7,13.0],8)
