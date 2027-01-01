"""Builds the person a game draws: the film person with about a quarter of the points.

    python tools/live_person.py BODIES male|female OUT.glb [--fine .95] [--drape FILE]

It is the same body, the same skin and the same settled clothes as in a film.
Skin keeps every second point of the finest body, with the finest normals, and a
second list of triangles with every fourth point for people far away. Clothes are
cut again from the same pattern with fewer points and laid on the settled cloth,
so every fold stays where it was. A still coarser net of the same pattern is what
a game moves: it starts at rest in the folds, and only leaves them when the body
pulls, swings or leans.
"""
import copy, math, sys
import numpy as np
from scipy.spatial import cKDTree
import film_body as B, film_person as F
from film_person import cut, gl, smooth, tri, xyz

def grid(d,level,step):
    """Faces of the body that use only every so many points of a level."""
    N=2**level; lt=d['lt0']; f=d['lv%d'%level].reshape(-1,4); first=np.r_[0,np.cumsum(lt)[:-1]]*4**(level-1); quad=np.where(lt==4)[0]
    G=np.zeros((len(quad),N+1,N+1),int)
    for k,(i,j) in enumerate(B.cells(N)):
        for c,(a,b) in enumerate([(0,0),(1,0),(1,1),(0,1)]): G[:,i+a,j+b]=f[first[quad]+k,c]
    at=range(0,N,step); q=[np.stack([G[:,i,j],G[:,i+step,j],G[:,i+step,j+step],G[:,i,j+step]],1) for i in at for j in at]; own=[quad]*len(q)
    # The few faces with three corners stay as they are.
    for g in np.where(lt==3)[0]: n=3*4**(level-1); q.append(f[first[g]:first[g]+n]); own.append(np.full(n,g))
    return np.concatenate(q),d['sets'][np.concatenate(own)]

def thinner(part,d,fine,far):
    """Skin with every second point, and triangles with every fourth for far away."""
    at=np.full(len(d['p3']),-1); at[part['ids']]=np.arange(len(part['ids'])); q=at[fine]; q=q[(q>=0).all(1)]
    used,t=cut(part['p'],q,np.ones(len(q),bool)); out=dict(part,t=tri(t))
    for k in ('p','n','j','w','rest','regions','ids'): out[k]=part[k][used]
    if 'shapes' in part: out['shapes']={k:v[used] for k,v in part['shapes'].items()}
    at[:]=-1; at[out['ids']]=np.arange(len(used)); q=at[far]; out['far']=tri(q[(q>=0).all(1)]); return out

def find(v,q,t):
    """The triangle of a flat piece under each place, and the shares of its corners."""
    a,b,c=q[t[:,0]],q[t[:,1]],q[t[:,2]]; k=min(24,len(t)); _,near=cKDTree((a+b+c)/3).query(v,k); near=near.reshape(len(v),k)
    u=b[near]-a[near]; w=c[near]-a[near]; e=v[:,None]-a[near]; D=u[...,0]*w[...,1]-u[...,1]*w[...,0]
    s=(e[...,0]*w[...,1]-e[...,1]*w[...,0])/D; r=(u[...,0]*e[...,1]-u[...,1]*e[...,0])/D
    best=np.argmax(np.minimum(np.minimum(s,r),1-s-r),1); i=np.arange(len(v)); s,r=s[i,best],r[i,best]
    return near[i,best],np.stack([1-s-r,s,r],1)
def kept(w,least):
    w=np.maximum(w,least); return w/w.sum(1,keepdims=True)
def out_of(x,t):
    n=np.cross(x[t[:,1]]-x[t[:,0]],x[t[:,2]]-x[t[:,0]]); v=np.stack([sum(np.bincount(t[:,k],n[:,c],len(x)) for k in range(3)) for c in range(3)],1)
    return v/np.maximum(1e-12,np.linalg.norm(v,axis=1,keepdims=True))
def lay(fine,g):
    """Lays a coarser net of the same pattern on settled cloth. Returns the way out of it."""
    n=out_of(fine.x,fine.net); x=np.zeros_like(g.x); m=np.zeros_like(x); c=np.zeros(len(x))
    for k in range(len(g.flat)):
        corner=fine.point[fine.start[k]:fine.start[k+1]][fine.tri[k]-fine.start[k]]; t,w=find(g.flat[k],fine.flat[k],fine.tri[k]-fine.start[k]); w=kept(w,0)
        to=g.point[g.start[k]:g.start[k+1]]; np.add.at(x,to,(fine.x[corner[t]]*w[...,None]).sum(1)); np.add.at(m,to,(n[corner[t]]*w[...,None]).sum(1)); np.add.at(c,to,1)
    g.x=x/c[:,None]; return m/np.maximum(1e-12,np.linalg.norm(m,axis=1,keepdims=True))
def unstretched(g):
    """The flat shape of every triangle as it lies in the settled cloth, threads as in the pattern."""
    c=g.corner.reshape(-1,3,2); x=g.x[g.net]; D=np.stack([c[:,1]-c[:,0],c[:,2]-c[:,0]],2); E=np.stack([x[:,1]-x[:,0],x[:,2]-x[:,0]],2)
    U,S,V=np.linalg.svd(E@np.linalg.inv(D),full_matrices=False); D=np.swapaxes(V,1,2)@(S[...,None]*V)@D
    return np.stack([np.zeros((len(D),2)),D[:,:,0],D[:,:,1]],1).reshape(-1,2)
def tied(g,at):
    """How firmly each point keeps to the body, as the pace in hertz at which it would swing."""
    y=g.x[:,1]
    if g.name=='Jeans':
        pace=np.interp(y,[.05,.20,at['Shin_L'][1],at['Thigh_L'][1]-.10,at['Thigh_L'][1]+.03,g.x[:,1].max()-.05,g.x[:,1].max()-.035],[2.0,2.3,3.6,4.6,7,9,14]); return pace
    side=np.maximum(0,np.abs(g.x[:,0])-np.abs(at['UpperArm_L'][0])); arm=smooth(.0,.05,side)
    body=np.interp(y,[g.x[:,1].min(),at['Spine'][1],at['Chest'][1],at['UpperArm_L'][1]-.02,at['UpperArm_L'][1]+.05],[1.7,2.3,3.6,6,11])
    a,b=at['UpperArm_L'],at['Forearm_L']; x=g.x*[1,1,1]; x=np.c_[np.abs(x[:,0]),x[:,1:]]; down=np.clip(((x-a)@(b-a))/((b-a)@(b-a)),0,1); sleeve=np.interp(down,[0,.15,.6],[9,5,2.6])
    return body*(1-arm)+np.minimum(body,sleeve)*arm

def clothes(body,at,fine,net):
    """The garments of a game: what is drawn, and the net that moves it."""
    under=body[2]; films=[p['net'] for p in body[3] if 'net' in p]; drawn=under['cut'](fine,split=1); coarse=under['cut'](net,split=1); tree=cKDTree(under['points']); skin=out_of(under['points'],under['t']); parts=[]
    for f,g,h in zip(films,drawn,coarse):
        assert f.name==g.name==h.name
        n=lay(f,g); lay(f,h); h.j,h.w=f.part_weights(h.x); part=f.part(g)
        # Shading keeps the small folds that the fine cloth had.
        m=(n[g.bind]*g.share[...,None]).sum(1); part['n']=xyz(m/np.maximum(1e-12,np.linalg.norm(m,axis=1,keepdims=True)))
        bind=np.zeros_like(g.bind); share=np.zeros_like(g.share); owner=np.concatenate(g.owner)
        for k in range(len(h.flat)):
            i=np.where(owner==k)[0]; t,w=find(g.spot[i],h.flat[k],h.tri[k]-h.start[k]); bind[i]=h.point[h.start[k]:h.start[k+1]][(h.tri[k]-h.start[k])[t]]; share[i]=kept(w,-.15)
        h.bind,h.share,h.up=bind,share,np.zeros(len(bind)); h.corner=unstretched(h); h.held=tied(h,at); _,i=tree.query(h.x); h.touch=np.c_[under['points'][i],skin[i]]; part['net']=h; parts.append(part)
    return parts

def person(source,sex,out,fine=.95,drape=None,drawn=1.15,net=2.7):
    parts,joints,extras,d=F.person(source,sex,None,True,fine,None,drape); body=d['body']; at={n:gl(x) for n,_,x in joints}; two,four=grid(d,3,2)[0],grid(d,3,4)[0]; new=[]
    cloth={p['name']:p for p in clothes(body,at,drawn,net)}
    for p in parts:
        if 'ids' in p: new.append(thinner(p,d,two,four))
        elif p['name'].startswith('Eye_'): new.append(smaller_eye(p,d))
        else: new.append(cloth.get(p['name'],p))
    extras={k:v for k,v in extras.items() if k!='under'}; extras['live']=1
    F.Glb(small=True).write(out,new,joints,extras)
    import os
    print(out,'%.1f MB'%(os.path.getsize(out)/1e6),[(x['name'],len(x['p']),len(x['t'])) for x in new],'net',[len(x['net'].x) for x in new if 'net' in x])
def smaller_eye(part,d):
    """The same ball with fewer points."""
    p,q,n=F.eyeball(48,72); a,b=part['rest'],part['p']
    # Where the big one went, this one goes: a turn and a shift.
    m=a-a.mean(0); M,_,_,_=np.linalg.lstsq(np.c_[a,np.ones(len(a))],b,rcond=None); j,w=part['j'],part['w']
    return dict(part,p=np.c_[p,np.ones(len(p))]@M,n=n@M[:3],rest=p,t=tri(q),j=np.repeat(j[:1],len(p),0),w=np.repeat(w[:1],len(p),0))
if __name__=='__main__':
    a=sys.argv[1:]; at=lambda k,x:a[a.index(k)+1] if k in a else x
    person(a[0].replace('\\','/'),a[1],a[2],float(at('--fine',.95)),at('--drape',None),float(at('--drawn',1.15)),float(at('--net',2.7)))
