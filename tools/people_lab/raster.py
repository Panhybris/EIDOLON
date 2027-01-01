"""Draws triangles on the processor, quickly and without a renderer, for checking shapes."""
import numpy as np
from numba import njit
@njit(cache=True)
def raster(t,U,Z,D,C,u0,z1,pp,W,H):
    dep=np.full((H,W),1e9); img=np.zeros((H,W,3))
    for k in range(len(t)):
        a,b,c=t[k]; x0=(U[a]-u0)*pp;x1=(U[b]-u0)*pp;x2=(U[c]-u0)*pp;y0=(z1-Z[a])*pp;y1=(z1-Z[b])*pp;y2=(z1-Z[c])*pp
        lx=max(0,int(np.floor(min(x0,x1,x2)))); hx=min(W-1,int(np.ceil(max(x0,x1,x2)))); ly=max(0,int(np.floor(min(y0,y1,y2)))); hy=min(H-1,int(np.ceil(max(y0,y1,y2))))
        if lx>hx or ly>hy: continue
        ar=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(ar)<1e-12: continue
        for y in range(ly,hy+1):
            for x in range(lx,hx+1):
                px=x+.5;py=y+.5; w1=((px-x0)*(y2-y0)-(x2-x0)*(py-y0))/ar; w2=((x1-x0)*(py-y0)-(px-x0)*(y1-y0))/ar; w0=1-w1-w2
                if w0<-1e-4 or w1<-1e-4 or w2<-1e-4: continue
                d=w0*D[a]+w1*D[b]+w2*D[c]
                if d<dep[y,x]:
                    dep[y,x]=d
                    for i in range(3): img[y,x,i]=w0*C[a,i]+w1*C[b,i]+w2*C[c,i]
    return img
