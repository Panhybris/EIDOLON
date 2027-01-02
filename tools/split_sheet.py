"""Cuts a character sheet into single drawings on clear paper.

    python tools/split_sheet.py SHEET.png OUT_FOLDER [--names front,three,side,back] [--holes yes|no]
    python tools/split_sheet.py --clear JOBS.json                single drawings: take the paper away, one size
    python tools/split_sheet.py --look PICTURE|FOLDER            what is this? answers as JSON
    python tools/split_sheet.py --beside DRAWN.ink FOLDER OUT.png   originals and copies side by side

The sheet needs a plain background: one colour, or one that changes slowly. Shadows on the
ground go away with it, gaps between hair and body become clear, and soft edges stay soft
without a rim of the old background. Whole figures are named from left to right, heads get
"head_" in front, and everything else is "detail_a", "detail_b". All whole figures come out on
one scale with their feet on one line. Everything happens on this computer.
"""
import json,math,os,sys
import numpy as np
from PIL import Image
from scipy import ndimage as I
KINDS=('.png','.webp','.jpg','.jpeg','.bmp','.tif','.tiff'); SIDES={1:['front'],2:['front','back'],3:['front','side','back'],4:['front','three','side','back'],5:['front','three','side','three_back','back']}
LETTER=lambda i:(chr(96+i//26) if i>25 else '')+chr(97+i%26)
class Trouble(Exception): pass
def read(path):
    try: im=Image.open(path); im.load()
    except FileNotFoundError: raise Trouble('There is no picture at %s.'%path)
    except Exception: raise Trouble('%s is not a picture that can be read. Use PNG, WEBP or JPG.'%os.path.basename(path))
    return np.asarray(im.convert('RGBA')).astype(np.float32)/255
def clear(a): return bool((a[...,3]<.5).mean()>.03)
def ground(c):
    """The colour of the plain background at every place: a slow surface through the rim of the
    picture. Also how much of the rim does not fit it."""
    H,W=c.shape[:2]; y,x=np.mgrid[0:H,0:W].astype(np.float32); y=y/H*2-1; x=x/W*2-1; A=np.stack([np.ones_like(x),x,y,x*x,y*y,x*y],-1); e=max(3,min(H,W)//60); rim=np.zeros((H,W),bool); rim[:e]=rim[-e:]=True; rim[:,:e]=rim[:,-e:]=True
    use=rim&(np.abs(c-np.median(c[rim],0)).max(-1)<.16)
    for step in range(5):
        k=np.nonzero(use.ravel())[0]; k=k[::max(1,len(k)//60000)]; w=np.linalg.lstsq(A.reshape(-1,6)[k],c.reshape(-1,3)[k],rcond=None)[0] if len(k)>200 else None
        if w is None: return np.broadcast_to(np.median(c[rim],0),c.shape).copy(),1.
        B=(A.reshape(-1,6)@w).reshape(c.shape); off=np.abs(c-B).max(-1); use=(off<.035) if step else rim&(off<.05)
    return np.clip(B,0,1).astype(np.float32),float((off[rim]>.06).mean())
def rim_of(m): r=np.zeros_like(m); r[0]=m[0]; r[-1]=m[-1]; r[:,0]=m[:,0]; r[:,-1]=m[:,-1]; return r
def cut(c,holes=None,feet=None,reach=None):
    """Foreground colours and how much of every point belongs to a figure. feet: places where a
    darker shadow with an edge may lie on the ground. reach: how far inside the outline a closed
    light gap between locks may be; further in, something light is an eye or a tooth."""
    H,W=c.shape[:2]; B,rough=ground(c); d=c-B; off=np.sqrt((d*d).sum(-1)); noise=float(np.median(off[off<.06])) if (off<.06).any() else .01; near=max(.030,3.2*noise)
    plain=off<near
    # A shadow on the ground is the same colour, only darker, and it has no edges.
    s=(c*B).sum(-1)/np.maximum(1e-6,(B*B).sum(-1)); tint=np.sqrt(((c-B*s[...,None])**2).sum(-1)); g=I.gaussian_gradient_magnitude(c.mean(-1),1.2); shadow=(s<1.02)&(s>.42)&(tint<max(.028,2.4*noise))&(g<.018); glow=(s>.985)&(s<1.14)&(tint<max(.03,2.6*noise))
    if feet is not None: shadow|=feet&(s<1.02)&(s>.36)&(tint<max(.030,2.6*noise))&(g<.055)
    back=plain|shadow|glow; rim=lambda l:np.unique(np.r_[l[0],l[-1],l[:,0],l[:,-1]])
    # Paper is what can be reached from the rim of the sheet, but not through a crack of one point.
    lab,n=I.label(I.binary_erosion(back,border_value=1)); k=rim(lab); out=I.binary_dilation(np.isin(lab,k[k>0]),iterations=2)&back; lab,n=I.label(back&~out)
    # Gaps inside a figure: on coloured paper they are paper. On white paper they may be the white
    # of an eye or a shirt, so there they stay unless somebody asks.
    white=bool(B.min()>.93)
    if holes is None: holes=not white
    if holes:
        size=np.bincount(lab.ravel(),minlength=n+1); like=np.bincount(lab.ravel(),weights=plain.ravel(),minlength=n+1)/np.maximum(size,1); ok=(size>=max(10,H*W*2e-6))&(like>.45); ok[0]=False; out|=ok[lab]
        # Painters leave the paper a little lighter in the gaps between locks, arms and legs. Follow it
        # in from the rim; closed gaps count only close to the outline, so that eyes and teeth stay.
        light=(s>.965)&(s<1.32)&(tint<np.where(s>1,.1,.07)); out=I.binary_propagation(out,mask=out|light); lab,n=I.label((light|((s>.84)&(s<1.32)&(tint<.11)))&~out) if reach is not None else (None,0)
        if n:
            size=np.bincount(lab.ravel()); far=I.distance_transform_edt(~I.binary_propagation(rim_of(out),mask=out)); k=np.arange(n+1); ok=(size>=3)&(np.nan_to_num(I.maximum(far-reach,lab,k),nan=1e9)<0)&(np.nan_to_num(I.maximum(light,lab,k))>0); ok[0]=False; out|=ok[lab]
    sure=I.binary_erosion(out,iterations=1); deep=I.distance_transform_edt(~out); k=I.distance_transform_edt(~sure,return_indices=True)[1]; paper=I.uniform_filter(np.where(sure[...,None],c,0),(3,3,1))/np.maximum(1e-3,I.uniform_filter(sure.astype(np.float32),3))[...,None]; P=paper[k[0],k[1]]
    # At the edge a point is a mixture of paper and figure. What the figure is there is seen by looking
    # straight inwards, two points deep at most: a pale cheek must not be compared with the lashes beside it.
    D=np.sqrt(((c-P)**2).sum(-1)); best=D.copy(); F=c.copy(); soft=I.gaussian_filter((~out).astype(np.float32),1.2); gy,gx=np.gradient(soft); q=np.maximum(1e-6,np.hypot(gy,gx)); gy/=q; gx/=q; yy,xx=np.mgrid[0:H,0:W]; edge=(deep>0)&(deep<3.2)
    for r in (.8,1.5,2.2):
        v=[yy[edge]+gy[edge]*r,xx[edge]+gx[edge]*r]; C=np.stack([I.map_coordinates(c[...,i],v,order=1,mode='nearest') for i in range(3)],-1); e=np.sqrt(((C-P[edge])**2).sum(-1)); m=e>best[edge]; best[edge]=np.where(m,e,best[edge]); F[edge]=np.where(m[:,None],C,F[edge])
    # Against a dark figure, what counts is how far the point went from paper towards it. A light
    # glow beside dark hair goes the other way and is paper. A pale figure is judged by size alone.
    w=F-P; t=((c-P)*w).sum(-1)/np.maximum(1e-6,(w*w).sum(-1)); a=np.clip(np.where(best>.25,t,D/np.maximum(1e-6,best)),0,1)
    # A loose hair has no inside. There the strongest colour close by is the hair itself.
    thick=I.binary_dilation(I.binary_erosion(~out,iterations=2),iterations=3); thin=(deep>0)&~thick; top=np.where(thick,0,D); G=c.copy()
    for y in range(-3,4):
        for x in range(-3,4):
            if 0<y*y+x*x<=10: q=np.roll(np.where(thick|out,0,D),(y,x),(0,1)); m=thin&(q>top); top=np.where(m,q,top); G[m]=np.roll(c,(y,x),(0,1))[m]
    # A hair thinner than one point never shows its full colour. It has that of the lock beside it.
    solid=deep>2.3; u=I.uniform_filter(np.where(solid[...,None],c,0),(5,5,1))/np.maximum(1e-3,I.uniform_filter(solid.astype(np.float32),5))[...,None]; gap,k=I.distance_transform_edt(~solid,return_indices=True); T=u[k[0],k[1]]; w=T-P; lost=thick&(deep>0)&(deep<3.2)&(best<1.2*D); G=np.where(lost[...,None],c,G); thin|=lost; v=G-P; lt=np.sqrt((w*w).sum(-1)); lv=np.sqrt((v*v).sum(-1)); m=thin&(gap<H*.03)&(lt>lv)&((w*v).sum(-1)>.72*lt*lv); G=np.where(m[...,None],T,G)
    w=G-P; t=np.clip(((c-P)*w).sum(-1)/np.maximum(1e-6,(w*w).sum(-1)),0,1); a=np.where(thin,t,a); F=np.where(thin[...,None],G,F); best=np.where(thin,np.sqrt((w*w).sum(-1)),best)
    pale=(s>.965)&(s<1.32)&(tint<np.where(s>1,.1,.07))&(deep<1.6); a=np.where(pale&(thin|(s>1.01)|(D<near*2)),0,a); a=np.where(out|(best<near*1.5),0,a); body=(deep>2.3)&thick
    a=np.where(body,1,a); a=np.where(sure&(D<near),0,a); a=np.where(a<.1,0,a); f=np.where((a>.02)[...,None],(c-(1-a[...,None])*P)/np.maximum(a,.05)[...,None],F); k=np.clip((a-.3)/.4,0,1)[...,None]; f=np.where((a<.999)[...,None],F*(1-k)+np.clip(f,0,1)*k,c)
    # Single specks are left over from the paper.
    lab,n=I.label(a>.12,np.ones((3,3))); size=np.bincount(lab.ravel(),minlength=n+1); a=np.where((lab>0)&(size<max(7,H*W*4e-6))[lab],0,a); a=np.where(I.uniform_filter((a>.12).astype(np.float32),3)<.13,0,a)
    return np.clip(f,0,1),a.astype(np.float32),B,rough,white
def pieces(a):
    """The single things on the sheet: what hangs together, with loose hairs and small bits
    given to the thing they are closest to."""
    H,W=a.shape; r=max(1,round(H/900)); lab,n=I.label(I.binary_dilation(a>.5,iterations=r))
    if not n: return []
    lab=np.where(a>.02,I.grey_dilation(lab,size=5)*(lab==0)+lab,0); size=np.bincount(lab.ravel(),minlength=n+1).astype(float); size[0]=0; big=np.nonzero(size>max(size.max()*.04,80))[0]; small=[i for i in np.nonzero(size)[0] if i not in big]; box=I.find_objects(lab,n)
    for i in small:
        b=box[i-1]; cy,cx=(b[0].start+b[0].stop)/2,(b[1].start+b[1].stop)/2; gap=[(math.hypot(max(0,box[j-1][0].start-cy,cy-box[j-1][0].stop),max(0,box[j-1][1].start-cx,cx-box[j-1][1].stop)),j) for j in big]; g,j=min(gap); lab[lab==i]=j if g<H*.03 else 0
    out=[]
    for j in big: b=I.find_objects((lab==j).astype(np.uint8))[0]; out.append(dict(mask=lab==j,y0=b[0].start,y1=b[0].stop,x0=b[1].start,x1=b[1].stop))
    return out
def tones(c,a):
    """Which colours a part of the picture has, as a small table."""
    m=a>.6
    if m.sum()<20: return np.zeros(216)
    q=np.clip((c[m]*5.999).astype(int),0,5); t=np.bincount(q[:,0]*36+q[:,1]*6+q[:,2],minlength=216).astype(float); return t/t.sum()
def sort_out(f,a,things,names=None):
    """Whole figures, heads and details, each row from left to right."""
    tall=max(t['y1']-t['y0'] for t in things); whole=[t for t in things if t['y1']-t['y0']>.74*tall and (t['y1']-t['y0'])>1.15*(t['x1']-t['x0'])]
    if not whole: whole=[max(things,key=lambda t:t['y1']-t['y0'])]
    rest=[t for t in things if all(t is not w for w in whole)]; whole.sort(key=lambda t:t['x0']+t['x1']); rest.sort(key=lambda t:t['x0']+t['x1']); part=lambda t,u,v:(lambda y0,y1:tones(f[y0:y1,t['x0']:t['x1']],a[y0:y1,t['x0']:t['x1']]*t['mask'][y0:y1,t['x0']:t['x1']]))(int(t['y0']+u*(t['y1']-t['y0'])),int(t['y0']+v*(t['y1']-t['y0'])))
    # A head picture has the colours of the heads of the whole figures, more than those of any other part.
    bands=[np.mean([part(w,u,v) for w in whole],0) for u,v in ((0,.17),(.2,.5),(.5,.9),(.9,1))]; like=lambda t,u,v:[float(np.minimum(part(t,u,v),q).sum()) for q in bands]; shaped=lambda t:.55<(t['y1']-t['y0'])/(t['x1']-t['x0'])<1.9
    heads=[t for t in rest if shaped(t) and (lambda q:q[0]>.25 and q[0]>=max(q[1:])-.02)(like(t,0,.55))]; other=[t for t in rest if all(t is not h for h in heads)]
    want=list(names or SIDES.get(len(whole),['view_'+LETTER(i) for i in range(len(whole))]))
    if len(want)<len(whole): raise Trouble('The sheet has %d whole figures, but %d names were given: %s.'%(len(whole),len(want),', '.join(want)))
    for t,n in zip(whole,want): t['name']=n; t['kind']='figure'
    side=want if len(heads)==len(whole) else SIDES.get(len(heads),[LETTER(i) for i in range(len(heads))])
    for t,n in zip(heads,side): t['name']='head_'+n; t['kind']='head'
    for i,t in enumerate(other): t['name']='detail_'+LETTER(i); t['kind']='detail'
    return whole,heads,other
def write(path,f,a): Image.fromarray(np.round(np.dstack([f,a])*255).astype('u1')).save(path)
def split(path,out,names=None,holes=None,quiet=False):
    a=read(path)
    if clear(a): f,al,B,rough,white=a[...,:3],a[...,3],None,0.,False
    else:
        f,al,B,rough,white=cut(a[...,:3],holes)
        q=pieces(al); low=np.zeros(al.shape,bool); reach=np.zeros(al.shape,np.float32)
        if q: sort_out(f,al,q)
        for t in q:
            # Only hair has light gaps deep inside the outline. A close-up of feet has shadow higher up.
            h=t['y1']-t['y0']; b=(slice(t['y0'],t['y1']),slice(t['x0'],t['x1'])); reach[b]=np.maximum(reach[b],h*(.038 if t['kind']=='head' else .0085)); low[max(0,int(t['y1']-(.5 if t['kind']=='detail' else .15)*h)):int(t['y1']+.06*h)+2,max(0,t['x0']-h//3):t['x1']+h//3]|=t['kind']!='head'
        if q and rough<=.35: f,al,B,rough,white=cut(a[...,:3],holes,low,reach)
        if rough>.35: raise Trouble('The background of %s is not plain. A sheet needs one even colour behind the figures. Cut the figures out yourself and save them as PNG with a clear background.'%os.path.basename(path))
    things=pieces(al)
    if not things: raise Trouble('No figure was found on %s. Is the figure the same colour as the background?'%os.path.basename(path))
    whole,heads,other=sort_out(f,al,things,names); os.makedirs(out,exist_ok=True); tall=[t['y1']-t['y0'] for t in whole]; mid=float(np.median(tall)); pad=6; report=[]
    high=int(round(mid))+2*pad+4
    for t in whole+heads+other:
        y0,y1,x0,x1=max(0,t['y0']-pad),min(al.shape[0],t['y1']+pad),max(0,t['x0']-pad),min(al.shape[1],t['x1']+pad); m=al[y0:y1,x0:x1]*t['mask'][y0:y1,x0:x1]; c=f[y0:y1,x0:x1]; k=1.
        if t['kind']=='figure':
            # One scale: only when a figure really was drawn larger or smaller than the others.
            k=mid/(t['y1']-t['y0']); k=k if abs(k-1)>.015 else 1.
            if k!=1: w,h=int(round(c.shape[1]*k)),int(round(c.shape[0]*k)); r=lambda v:np.asarray(Image.fromarray(v.astype(np.float32)).resize((w,h),Image.LANCZOS)); p=np.stack([r(c[...,i]*m) for i in range(3)],-1); m=np.clip(r(m),0,1); c=np.clip(p/np.maximum(m,1e-3)[...,None],0,1)
            row=np.nonzero(m.max(1)>.5)[0].max()+1; H=max(high,row+pad); C=np.zeros((H,c.shape[1],3)); M=np.zeros((H,c.shape[1])); top=H-pad-row; u=max(0,-top); v=min(c.shape[0],H-top); C[top+u:top+v]=c[u:v]; M[top+u:top+v]=m[u:v]; c,m=C,M
        write(os.path.join(out,t['name']+'.png'),c,m); report.append(dict(name=t['name'],kind=t['kind'],width=int(c.shape[1]),height=int(t['y1']-t['y0']),scaled=round(k,3)))
    return dict(sheet=os.path.basename(path),figures=[r for r in report if r['kind']=='figure'],heads=[r for r in report if r['kind']=='head'],details=[r for r in report if r['kind']=='detail'],white=white,holes=bool(not white if holes is None else holes))
def _clear(job):
    a=read(job['from']); f,al=a[...,:3],a[...,3]
    if not clear(a):
        f,al,B,rough,_=cut(f,job.get('holes'))
        if rough>.35: raise Trouble('The background of %s is not plain. Give it one even colour, or cut the figure out and save it with a clear background.'%os.path.basename(job['from']))
        # The sheet of a single drawing stays whole, so that the steps of a movement keep their places.
        q=pieces(al); low=np.zeros(al.shape,bool); reach=np.zeros(al.shape,np.float32)
        for t in q: h=t['y1']-t['y0']; low[max(0,int(t['y1']-.15*h)):int(t['y1']+.06*h)+2,max(0,t['x0']-h//3):t['x1']+h//3]=True; reach[t['y0']:t['y1'],t['x0']:t['x1']]=h*.0085
        if q: f,al,*_=cut(a[...,:3],job.get('holes'),low,reach)
    k=job.get('scale',1.); H,W=al.shape
    if k!=1: w,h=max(8,round(W*k)),max(8,round(H*k)); r=lambda v:np.asarray(Image.fromarray(v.astype(np.float32)).resize((w,h),Image.LANCZOS)); p=np.stack([r(f[...,i]*al) for i in range(3)],-1); al=np.clip(r(al),0,1); f=np.clip(p/np.maximum(al,1e-3)[...,None],0,1)
    # The tracer needs some clear paper around the figure.
    f=np.pad(f,((8,8),(8,8),(0,0)),mode='edge'); al=np.pad(al,8); write(job['to'],f,al); return job['to']
def clean(path):
    from concurrent.futures import ProcessPoolExecutor as Pool
    jobs=json.load(open(path,encoding='utf8'))
    with Pool(min(len(jobs),max(1,min(6,(os.cpu_count() or 2)-2)))) as pool: return dict(written=list(pool.map(_clear,jobs)))
def look(path):
    """What somebody gave: one sheet, single drawings, or photos."""
    if os.path.isdir(path): files=sorted(os.path.join(path,f) for f in os.listdir(path) if f.lower().endswith(KINDS) and not f.startswith('.') and not os.path.splitext(f)[0].endswith('-check'))
    elif os.path.exists(path): files=[path]
    else: raise Trouble('There is nothing at %s.'%path)
    if not files: raise Trouble('There are no pictures in %s. Put PNG, WEBP or JPG files there.'%path)
    info=[]
    for p in files[:400]:
        a=read(p); H,W=a.shape[:2]; r=dict(file=p,width=W,height=H,clear=clear(a)); y=np.nonzero((a[...,3]>.5).any(1))[0]; r['tall']=int(y.max()-y.min()+1) if r['clear'] and len(y) else H
        if min(H,W)<24: raise Trouble('%s is only %d by %d points. That is too small to trace.'%(os.path.basename(p),W,H))
        if r['clear'] and not len(y): raise Trouble('%s is empty: everything in it is clear.'%os.path.basename(p))
        if not r['clear'] and len(info)<12:
            s=max(1,min(H,W)//400); B,rough=ground(a[::s,::s,:3]); r['plain']=rough<.35; y=np.nonzero((np.abs(a[::s,::s,:3]-B).max(-1)>.12).mean(1)>.004)[0]; r['tall']=int((y.max()-y.min()+1)*s) if len(y) else 0
            if r['plain'] and not r['tall']: raise Trouble('There is nothing on %s but background.'%os.path.basename(p))
        info.append(r)
    one=info[0]; kind='drawings'
    if any(r.get('plain') is False for r in info): kind='photos'
    elif len(files)==1 and not one['clear']: kind='sheet'
    elif len(files)==1: kind='sheet' if len([t for t in pieces(read(files[0])[...,3])])>1 else 'drawings'
    return dict(kind=kind,pictures=info)
def even(paths):
    """How much of the drawings is one even colour: 1 for flat colours, near 0 for a painting."""
    o=[]
    for p in paths[:6]:
        a=read(p); ok=I.binary_erosion(a[...,3]>.98,iterations=3); d=np.max([I.maximum_filter(a[...,i],3)-I.minimum_filter(a[...,i],3) for i in range(3)],0)
        if ok.sum()>50: o.append(float((d[ok]<.008).mean()))
    return dict(even=round(float(np.mean(o)),3) if o else 0)
def beside(ink,folder,out,most=8):
    """The originals above, the copies below at the same size, and how far they are apart."""
    import subprocess,tempfile
    from concurrent.futures import ThreadPoolExecutor as Threads
    sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import trace_drawing as T
    F=T.load(ink); js=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','film','tools','drawn.js'); have={os.path.splitext(f)[0]:os.path.join(folder,f) for f in os.listdir(folder) if f.lower().endswith(('.png','.webp'))}; first=lambda n:(['front','three','side','back','head_front','head_three','head_side','head_back']+[n]).index(n); names=sorted([n for n in F['drawings'] if n in have],key=first); pick=names[::max(1,-(-len(names)//12))]; r=dict(zip(pick,Threads(4).map(lambda n:T.check(have[n],n,ink),pick))); show=names[:most] if first(names[0])<8 and len(names)<20 else names[::max(1,-(-len(names)//most))]; cells=[]
    for n in show:
        a=Image.open(have[n]).convert('RGBA'); k=max(1,min(4,round(760/a.height))); at=F['drawings'][n]['at']; f,png=tempfile.mkstemp('.png'); os.close(f); os.remove(png); subprocess.run(['node',js,ink,'--drawing',n,'--out',png,'--sheet','%d,%d'%(a.width*k,a.height*k),'--feet','%.3f,%.3f'%(at[0]*k,at[1]*k),'--scale',str(k)],check=True,stdout=subprocess.DEVNULL); cells.append((a.resize((a.width*k,a.height*k),Image.LANCZOS),Image.open(png).convert('RGBA'))); os.remove(png)
    h=640; fit=lambda i:i.resize((max(1,int(i.width*h/i.height)),h),Image.LANCZOS); cells=[(fit(a),fit(b)) for a,b in cells]; W=sum(a.width for a,_ in cells)+12*(len(cells)+1); o=Image.new('RGB',(W,2*h+36),(206,209,216)); x=12
    for a,b in cells: o.paste(a,(x,12),a); o.paste(b,(x,h+24),b); x+=a.width+12
    o.save(out); return dict(drawings={k:{u:round(float(v),3) for u,v in d.items()} for k,d in r.items()},shown=show)
def main(a):
    opt=lambda k:a[a.index(k)+1] if k in a and a.index(k)+1<len(a) else None
    if a and a[0]=='--look': return look(a[1])
    if a and a[0]=='--clear': return clean(a[1])
    if a and a[0]=='--even': return even(a[1:])
    if a and a[0]=='--beside': return beside(*a[1:4])
    files=[x for i,x in enumerate(a) if not x.startswith('--') and not (i and a[i-1].startswith('--'))]
    if len(files)!=2: raise Trouble(__doc__.strip())
    h=opt('--holes'); return split(files[0],files[1],opt('--names').split(',') if opt('--names') else None,None if h is None else h=='yes')
if __name__=='__main__':
    try: print(json.dumps(main(sys.argv[1:])))
    except Trouble as e: print(json.dumps(dict(trouble=str(e)))); sys.exit(2)
