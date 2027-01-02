"""Draws a figure from clean shapes and writes it as an .ink file, the kind that films show.

    from ink import Ink
    a=Ink(dict(hair='#7f0514',skin='#f8b48c'),foot=(195,386))
    a.shape('skin',"171,49! 172,57 178,69 195,77 ...",shade=[('shadow',"...")])   # fill, shadows, outline
    a.line("184,20 180,30 178,45",1.0)                                            # one brush line
    drawing=a.done()

Points are "x,y" in the points of the sketch, down counted downward. A line through them is
smooth. "!" behind a point makes it a corner. Every outline is thicker on the side away from
the light and runs out thin at a tip, as a brush does. Shapes cover what was drawn before.
"""
import json,math,gzip
import numpy as np
def points(text):
    """Places and corners of a text such as "1,2 3,4! 5,6"."""
    if not isinstance(text,str): return np.array([p[:2] for p in text],float),np.array([len(p)>2 and bool(p[2]) for p in text])
    q=text.replace('\n',' ').split(); return np.array([[float(v) for v in p.rstrip('!').split(',')] for p in q]),np.array([p.endswith('!') for p in q])
def smooth(p,corner,ring,step=.55):
    """The smooth line through the points, and how far each place is from the next sharp corner."""
    n=len(p); out=[]; idx=range(n if ring else n-1)
    for i in idx:
        b,c=p[i],p[(i+1)%n]; a=p[i-1] if ring or i>0 else b; d=p[(i+2)%n] if ring or i+2<n else c
        if corner[i]: a=b
        if corner[(i+1)%n]: d=c
        k=lambda u,v:max(1e-4,math.sqrt(np.hypot(*(v-u)))); t1=k(a,b) if (a!=b).any() else 0; t2=t1+k(b,c); t3=t2+(k(c,d) if (d!=c).any() else 0); m=max(2,int(np.hypot(*(c-b))/step)); t=np.linspace(t1,t2,m,endpoint=False)[:,None]
        A=((t1-t)*a+t*b)/t1 if t1 else np.repeat(b[None],m,0); B=((t2-t)*b+(t-t1)*c)/(t2-t1); C=((t3-t)*c+(t-t2)*d)/(t3-t2) if t3>t2 else np.repeat(c[None],m,0); D=((t2-t)*A+t*B)/t2 if t1 else B; E=((t3-t)*B+(t-t1)*C)/(t3-t1) if t3>t2 else B; out.append(((t2-t)*D+(t-t1)*E)/(t2-t1))
    return np.concatenate(out+([] if ring else [p[-1:]]))
def area(p): return .5*float(np.sum(p[:,0]*np.roll(p[:,1],-1)-np.roll(p[:,0],-1)*p[:,1]))
class Ink:
    def __init__(s,colours,foot,ink='#1a0b10',light=(-.55,-.83),line=1.25,edge=None,warp=None): s.c=dict(colours); s.edge=dict(edge or {}); s.warp=warp; s.foot=np.array(foot,float); s.ink=ink; s.light=np.array(light)/np.hypot(*light); s.w=line; s.items=[]; s.face=None; s.low=[1e9,1e9]; s.high=[-1e9,-1e9]; s.to=s.items; s.move=lambda p:p
    def _put(s,p): p=s.move(np.asarray(p,float)); p=s.warp(p) if s.warp else p; s.low=np.minimum(s.low,p.min(0)); s.high=np.maximum(s.high,p.max(0)); return np.round((p-s.foot)*[1,-1],2).ravel().tolist()
    def colour(s,c): return s.c.get(c,c)
    def fill(s,c,pts,corners=None): p,k=points(pts); q=smooth(p,k,True); s.to.append(dict(c=s.colour(c),d=s._put(q))); return q
    def line(s,pts,w=1.,c=None,ends=(.25,.25),shape=None):
        """A brush line. ends: how thin it begins and ends. shape: widths along the way instead."""
        p,k=points(pts); q=smooth(p,k,False); t=np.linspace(0,1,len(q)); v=np.interp(t,np.linspace(0,1,len(shape)),shape) if shape else w*np.minimum(1,np.minimum(ends[0]+(1-ends[0])*np.clip(t/.3,0,1)**.7,ends[1]+(1-ends[1])*np.clip((1-t)/.3,0,1)**.7)); i=np.unique(np.r_[np.arange(0,len(q),3),len(q)-1]); s.to.append(dict(l=[dict(d=s._put(q[i]),w=np.round(v[i],2).tolist(),**({'c':s.colour(c)} if c else {}))]))
    def outline(s,q,w=None,skip=(),c=None):
        """The line around a shape. skip: parts of the way (0 to 1) that stay open."""
        w=s.w if w is None else w; n=len(q); d=np.roll(q,-1,0)-np.roll(q,1,0); d/=np.maximum(1e-9,np.hypot(*d.T))[:,None]; o=np.stack([d[:,1],-d[:,0]],1)*np.sign(area(q)); v=w*(.82+.42*np.clip(-(o@s.light),0,1))
        # A tip: where the way turns by more than a right angle within two points.
        k=3; f=np.roll(q,-k,0)-q; b=np.roll(q,k,0)-q; turn=(f*b).sum(1)/np.maximum(1e-9,np.hypot(*f.T)*np.hypot(*b.T)); tip=np.nonzero(turn>-.05)[0]
        if len(tip): a=np.abs(np.arange(n)[:,None]-tip[None]); a=np.minimum(a,n-a).min(1); v=v*(.42+.58*np.clip(a/9.,0,1)**.8)
        t=np.arange(n)/n; gone=np.zeros(n,bool)
        for a,b in skip: gone|=((t>=a)&(t<=b)) if a<b else ((t>=a)|(t<=b))
        if gone.all(): return
        if not gone.any(): runs=[np.r_[np.arange(n),0,1]]
        else: start=int(np.nonzero(gone)[0][0]); r=(np.arange(n)+start)%n; cut=np.nonzero(np.diff(gone[r].astype(int)))[0]+1; runs=[x for x in np.split(r,cut) if not gone[x[0]] and len(x)>4]
        for r in runs:
            u=v[r].copy()
            if gone.any(): m=min(8,len(r)//3); u[:m]*=np.linspace(.3,1,m); u[-m:]*=np.linspace(1,.3,m)
            i=np.unique(np.r_[np.arange(0,len(r),2),len(r)-1]); s.to.append(dict(l=[dict(d=s._put(q[r][i]),w=np.round(u[i],2).tolist(),**({'c':s.colour(c)} if c else {}))]))
    def shape(s,c,pts,shade=(),line=None,skip=(),lines=()):
        """A filled shape with its shadows and lines inside it and its outline around it."""
        p,k=points(pts); q=smooth(p,k,True); s.to.append(dict(c=s.colour(c),d=s._put(q)))
        if shade or lines:
            g=dict(clip=[s._put(q)],items=[]); old=s.to; s.to=g['items']
            for c_,r in shade: s.fill(c_,r)
            for l in lines: k=dict(l[1]) if len(l)>1 else {}; k.setdefault('c',s.edge.get(c)); s.line(l[0],**k)
            s.to=old; s.to.append(g)
        if line!=0: s.outline(q,line,skip,s.edge.get(c))
        return q
    def lock(s,pts,wide,base,shade,light=None,root=.55,full=.38,strands=1,side=1,line=1.05,gloss=(.26,.50),tip=2.3,open_=True):
        """One lock of hair: a ribbon along a line from its root to its tip, wide in the middle and
        pointed at the end, with a shadow side, a few strands and a shine where it bends to the light."""
        p,k=points(pts); q=smooth(p,k,False); n=len(q); t=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]; t/=t[-1]; d=np.gradient(q,axis=0); d/=np.maximum(1e-9,np.hypot(*d.T))[:,None]; o=np.stack([-d[:,1],d[:,0]],1)
        w=.5*wide*np.where(t<full,root+(1-root)*np.sin(np.clip(t/full,0,1)*np.pi/2),np.clip(1-np.clip((t-full)/(1-full),0,1)**tip,0,1)**.82); at=lambda x:q+o*(w*x)[:,None]; l,r=at(1),at(-1); i=np.unique(np.r_[np.arange(0,n,2),n-1]); ring=np.r_[l[i],r[i][::-1]]; s.to.append(dict(c=s.colour(base),d=s._put(ring))); g=dict(clip=[s._put(ring)],items=[]); old=s.to; s.to=g['items']
        e=side; a_=at(.34*e+.16*e*np.sin(t*6.+wide)); b_=at(1.6*e); s.to.append(dict(c=s.colour(shade),d=s._put(np.r_[a_[i],b_[i][::-1]])))
        if light:
            for j,(x,u,v,m) in enumerate(((-.48*e,gloss[0],gloss[1],.26),(-.02*e,gloss[0]+.02,gloss[1]-.05,.15),(-.80*e,gloss[0]+.03,gloss[1]-.07,.10))):
                z=(t>=u)&(t<=v); z=np.nonzero(z)[0]
                if len(z)>4: f=np.sin(np.linspace(0,np.pi,len(z)))*m; c=at(x)[z]; h=(w[z]*f)[:,None]*o[z]; s.to.append(dict(c=s.colour(light),d=s._put(np.r_[c+h,(c-h)[::-1]])))
        s.to=old; s.to.append(g)
        ink=s.edge.get(base); ink=dict(c=s.colour(ink)) if ink else {}
        for j in range(strands):
            x=(-.30,.34,-.02)[j%3]*e; u,v=((.10,.78),(.22,.90),(.0,.6))[j%3]; z=np.nonzero((t>=u)&(t<=v))[0][::3]
            if len(z)>3: y=np.linspace(0,1,len(z)); s.to.append(dict(l=[dict(d=s._put(at(x)[z]),w=np.round(line*.46*np.minimum(1,np.minimum(.1+y*3,.1+(1-y)*2.4)),2).tolist(),**ink)]))
        for c,f in ((l,1+.25*(side>0)),(r,1+.25*(side<0))):
            z=i; y=t[z]; u=line*f*np.clip(.35+(1-y)*5,.35,1)*(np.clip(.06+y*5,0,1) if open_ else 1); s.to.append(dict(l=[dict(d=s._put(c[z]),w=np.round(u,2).tolist(),**ink)]))
    def mirror(s,axis): s.move=lambda p:np.asarray(p)*[-1,1]+[2*axis,0]
    def same(s): s.move=lambda p:p
    def done(s,height=None,face=None):
        lo,hi=s.low-s.foot,s.high-s.foot; box=[[lo[0]-4,-hi[1]-4],[hi[0]+4,-hi[1]-4],[hi[0]+4,-lo[1]+4],[lo[0]-4,-lo[1]+4]]; d=dict(height=float(height or hi[1]-lo[1]),at=s.foot.tolist(),areas=[],black=[],lines=[],rim=[],shine=[],edge=[np.round(np.array(box),2).ravel().tolist()],fixes=s.items,drawn=True)
        if face: d['face']=face
        return d
def face(F,foot):
    """A face description (see drawnface.js) from points of the sketch to points of the drawing."""
    foot=np.array(foot,float); flat=lambda q:np.round((np.asarray(q,float)-foot)*[1,-1],3).ravel().tolist(); one=lambda h:[round(h[0]-foot[0],3),round(foot[1]-h[1],3),*h[2:]]; g={k:v for k,v in F.items() if k=='colours'}
    g['eyes']=[dict(top=flat(e['top']),low=flat(e['low']),lid=flat(e['lid']),iris=one(e['iris']),shine=[one(h) for h in e.get('shine',[])],flicks=[flat(f) for f in e.get('flicks',[])],**({'fold':dict(d=flat(e['fold']['d']),w=e['fold']['w'])} if 'fold' in e else {})) for e in F.get('eyes',[])]; g['brows']=[dict(b,d=flat(b['d'])) for b in F.get('brows',[])]; g['cheeks']=[one(c) for c in F.get('cheeks',[])]
    for k in ('nose','mouth'):
        if k in F: g[k]=dict(F[k],d=flat(F[k]['d']))
    return g
def save(path,colours,drawings,clips=None,figures=None,ink='#1a0b10'): b=json.dumps(dict(eidolon='drawing',version=1,ink=ink,colours=list(colours.values()),clips=clips or {},**({'figures':figures} if figures else {}),drawings=drawings),separators=(',',':')).encode(); open(path,'wb').write(gzip.compress(b,6) if len(b)>1<<20 else b); return len(b)
