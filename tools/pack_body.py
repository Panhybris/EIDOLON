"""Packs a body of the CC0 human base meshes small enough for the repository.

    python tools/pack_body.py SOURCE male|female OUT.body

SOURCE is the bundle of Blender Studio (run this inside Blender then) or a folder
with male.npz and female.npz. film/people holds the two bodies made this way, and
film_person.py, film_actor.py and live_person.py read them from there.

People are only ever shown dressed. What the clothes cover is therefore kept as a
smooth dressmaker's form: the large shape stays, so that clothes hang as they
should, and every detail is taken away. Head, arms, hands, lower legs and feet
stay as they were made. Places are kept to a thousandth of a millimetre.
"""
import json, lzma, sys
import numpy as np

KEPT=('p0','p2','p3','lv0','lv2','lv3','lt0','sets','eyeL','eyeR')
def rows(v):
    """Numbers as the change from row to row, every byte with its own kind."""
    d=np.diff(v.reshape(len(v),-1).astype('i8'),axis=0,prepend=0).astype('<i4'); return d.view('u1').reshape(len(v),-1,4).transpose(1,2,0).tobytes()
def write(path,d):
    head=[]; body=b''
    for k in KEPT:
        v=np.asarray(d[k]); real=v.dtype.kind=='f'; q=np.round(v.astype('f8')*1e6).astype('i4') if real else v.astype('i4')
        if k[:2]=='lv' and len(q)%4==0: q=q.reshape(-1,4)
        head.append([k,list(q.shape),list(v.shape),bool(real)]); body+=rows(q)
    text=json.dumps(head).encode(); open(path,'wb').write(lzma.compress(len(text).to_bytes(4,'little')+text+body,preset=9))
def read(path):
    raw=lzma.decompress(open(path,'rb').read()); n=int.from_bytes(raw[:4],'little'); at=4+n; out={}
    for k,stored,shape,real in json.loads(raw[4:at]):
        n=stored[0]; wide=int(np.prod(stored[1:])) if len(stored)>1 else 1; size=4*n*wide
        q=np.frombuffer(raw,'u1',size,at).reshape(wide,4,n).transpose(2,0,1).copy().view('<i4').reshape(n,wide); at+=size
        q=np.cumsum(q,axis=0,dtype='i4').reshape(shape); out[k]=(q*1e-6).astype('f4') if real else q
    return out

def smooth01(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def covered(p,area,sex):
    """How much of each point the clothes cover for certain, 0 to 1. Height is z."""
    collar=1.335 if sex=='male' else 1.295
    trunk=np.isin(area,(1,18,19)); thigh=np.isin(area,(23,24))
    return np.where(trunk,smooth01(collar,collar-.05,p[:,2]),0)+np.where(thigh,smooth01(.70,.79,p[:,2]),0)
def dressform(p,q,much,wave):
    """Keeps shapes wider than `wave` metres and flattens what is narrower, as a
    thin sheet would that soft springs hold to the body. `wave` is given for every
    point, and `much` says how far the form takes the place of the body."""
    from scipy.sparse import coo_matrix, diags
    from scipy.sparse.linalg import splu
    e=np.unique(np.sort(np.concatenate([q[:,[i,(i+1)%4]] for i in range(4)]),axis=1),axis=0)
    near=np.zeros(len(p),bool); near[much>0]=True
    for _ in range(3): near[e[near[e].any(1)]]=True
    ring=np.where(near)[0]; at=np.full(len(p),-1); at[ring]=np.arange(len(ring)); k=at[e]; k=k[(k>=0).all(1)]; m=len(ring); x=p[ring]
    i=np.r_[k[:,0],k[:,1]]; j=np.r_[k[:,1],k[:,0]]; deg=np.bincount(i,minlength=m); size=np.bincount(i,((x[i]-x[j])**2).sum(1),m)/np.maximum(1,deg)
    bend=diags(4/np.maximum(1e-9,size*deg))@(coo_matrix((np.ones(len(i)),(i,j)),(m,m)).tocsr()-diags(deg.astype(float)))
    S=(bend.T@diags(much[ring]*(wave[ring]/(2*np.pi))**4)@bend+diags(np.ones(m))).tocsc(); free=np.where(much[ring]>0)[0]; fixed=np.where(much[ring]<=0)[0]
    solve=splu(S[free][:,free]); rest=S[free][:,fixed]; out=p.copy()
    out[ring[free]]=np.stack([solve.solve(x[free,c]-rest@x[fixed,c]) for c in range(3)],1); return out
def turns(p,q,which):
    """How sharply the surface turns at each point, as one over the radius in metres."""
    e=np.unique(np.sort(np.concatenate([q[:,[i,(i+1)%4]] for i in range(4)]),axis=1),axis=0); i=np.r_[e[:,0],e[:,1]]; j=np.r_[e[:,1],e[:,0]]; n=len(p); deg=np.maximum(1,np.bincount(i,minlength=n))
    c=np.cross(p[q[:,2]]-p[q[:,0]],p[q[:,3]]-p[q[:,1]]); N=np.stack([np.bincount(q.ravel(),np.repeat(c[:,k],4),n) for k in range(3)],1); N/=np.maximum(1e-12,np.linalg.norm(N,axis=1,keepdims=True))
    v=p[j]-p[i]; return np.abs(np.bincount(i,2*(v*N[i]).sum(1)/np.maximum(1e-12,(v*v).sum(1)),n)/deg)[which]
def areas(d,level):
    """The mark of the area every point belongs to."""
    f=d['lv%d'%level].reshape(-1,4); own=np.repeat(np.repeat(d['sets'],d['lt0']),4**(level-1)); a=np.zeros(len(d['p%d'%level]),int); a[f.ravel()]=np.repeat(own,4); return a
def dressed(d,sex):
    """The body with a smooth form under the clothes."""
    d=dict(d); told=[]; mid=(d['eyeL'][0]+d['eyeR'][0])/2; low=d['p2'][(np.abs(d['p2'][:,0]-mid)<.004)&(d['p2'][:,2]>.6)&(d['p2'][:,2]<1)][:,2].min()
    for level in (2,3):
        p=d['p%d'%level].astype('f8'); q=d['lv%d'%level].reshape(-1,4); much=covered(p,areas(d,level),sex); new=p
        # Nothing narrower than a hand's breadth, and a plain curve below the belly.
        below=smooth01(.17,.10,np.linalg.norm(p-[mid,0,low+.05],axis=1)); wave=.065+.215*below
        for _ in range(3): new=dressform(new,q,much,wave)
        moved=np.linalg.norm(new-p,axis=1); all_=much>.99; told.append('level %d: %d points, moved %.1f mm on average, most %.1f mm, sharpest turn from %.0f mm to %.0f mm'%(level,(much>0).sum(),moved[much>0].mean()*1e3,moved.max()*1e3,1e3/turns(p,q,all_).max(),1e3/turns(new,q,all_).max())); d['p%d'%level]=new
    d['p0']=d['p2'][:len(d['p0'])]; return d,told
def check(path,sex):
    """Numbers that show whether a packed body is whole, and smooth under the clothes."""
    d=read(path); p=d['p2'].astype('f8'); q=d['lv2'].reshape(-1,4); a=areas(d,2); mid=(d['eyeL'][0]+d['eyeR'][0])/2; much=covered(p,a,sex)
    # The crease of the armpit belongs to the arm, which stays as it was made.
    under=(much>.99)&(np.abs(p[:,0]-mid)<.155); t=turns(p,q,slice(None))
    return dict(points=[len(d[k]) for k in ('p0','p2','p3')],faces=[len(d[k])//4 for k in ('lv2','lv3')],inside=bool(all(d['lv'+k[1]].min()>=0 and d['lv'+k[1]].max()<len(d[k]) for k in ('p0','p2','p3'))),
        tall=float(np.ptp(d['p3'][:,2])),eyes=float(abs(d['eyeL'][0]-d['eyeR'][0])),form=float(1e3/t[under].max()),hand=float(1e3/np.percentile(t[np.isin(a,(9,10))],99)))
if __name__=='__main__' and '--check' in sys.argv:
    at=sys.argv.index('--check'); print(json.dumps(check(sys.argv[at+1],sys.argv[at+2])))
elif __name__=='__main__':
    a=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
    source,sex,out=a[:3]
    if source.endswith('.blend'):
        from film_person import from_blender; d=from_blender(source,sex)
    else: d=dict(np.load(source+'/'+sex+'.npz'))
    d,told=dressed(d,sex); write(out,d); back=read(out)
    print(sex,'; '.join(told),'; %.1f MB'%(os.path.getsize(out)/1e6),'; read back within %.4f mm'%(max(np.abs(back[k]-d[k]).max() for k in ('p0','p2','p3'))*1e3),'; faces the same',all((back[k]==np.asarray(d[k])).all() for k in ('lv0','lv2','lv3','lt0','sets')))
