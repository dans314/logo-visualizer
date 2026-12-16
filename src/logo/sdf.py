"""Turns the logo PNG into the four-stroke distance-field atlas the shader draws (atlas.png + meta.json).
   python3 sdf.py   (needs Pillow, numpy and scipy)
   The grouping of shapes into the four strokes below is written for this logo; another logo needs its own grouping."""
import os
from PIL import Image
import numpy as np, json, base64, io
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(HERE, 'logo.png')
im=np.array(Image.open(src))
a=im[...,3]
X0,Y0,W,H=270,30,960,1440
m=(a>20)[Y0:Y0+H, X0:X0+W]
lab,n=ndimage.label(m)
# map components to lines by centroid
groups={0:[],1:[],2:[],3:[]}
for i in range(1,n+1):
    ys,xs=np.nonzero(lab==i)
    if len(ys)<30: continue
    cx,cy=xs.mean()+X0, ys.mean()+Y0
    if cy<800: g=0          # big top stroke (3 pieces)
    elif cx<700: g=1        # left stroke
    elif cx<900 and cy>1200: g=3  # small stroke
    else: g=2               # bottom-right stroke (2 pieces)
    groups[g].append(i)
print({k:len(v) for k,v in groups.items()})
R=128.0
S=0.6
tw,th=int(W*S),int(H*S)
atlas=np.zeros((th*2,tw*2),np.uint8)
meta=[]
for g in range(4):
    mask=np.isin(lab,groups[g])
    dout=ndimage.distance_transform_edt(~mask)
    din=ndimage.distance_transform_edt(mask)
    d=dout-din  # + outside, - inside (px)
    d=np.where(mask, -(din-0.5), dout-0.5)
    # downsample by area via PIL float
    di=Image.fromarray(d.astype(np.float32),'F').resize((tw,th),Image.BOX)
    dd=np.array(di)
    enc=np.clip(np.round((0.5+dd/(2*R))*255),0,255).astype(np.uint8)
    ty,tx=divmod(g,2)
    atlas[ty*th:(ty+1)*th, tx*tw:(tx+1)*tw]=enc
    ys,xs=np.nonzero(mask)
    pts=np.stack([xs,ys],1).astype(float)
    c=pts.mean(0)
    u,s,vt=np.linalg.svd(pts-c,full_matrices=False)
    ax=vt[0]
    if ax[1]<0: ax=-ax   # point downward (top->bottom)
    proj=(pts-c)@ax
    meta.append(dict(c=[c[0]/W,c[1]/H],ax=[float(ax[0]),float(ax[1])],t0=float(proj.min()),t1=float(proj.max()),area=int(mask.sum()),
                     bbox=[int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())]))
Image.fromarray(atlas,'L').save(os.path.join(HERE,'atlas.png'),optimize=True)
print('atlas',atlas.shape,os.path.getsize(os.path.join(HERE,'atlas.png')))
json.dump(dict(W=W,H=H,R=R,tw=tw,th=th,lines=meta),open(os.path.join(HERE,'meta.json'),'w'),indent=1)
print(json.dumps(meta,indent=1))
