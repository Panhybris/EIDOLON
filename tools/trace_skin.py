"""Traces the colours of a face from its pictures onto the skin of a film person.

    python tools/trace_skin.py PERSON.glb LOOK.json MARKS.json OUT.png

Run it after fit_face.py and film_person.py: it uses the cameras that the fit found. Every
place on the skin asks each picture that sees it. Strands of hair over the face are found
and left out, light and shadow are taken off as far as they change slowly, and what stays
is the skin itself: freckles, moles, lips, the dark line of the lashes. The result is a map
around the head, 0.22 mm for a point. film_person.py puts it on the skin when LOOK.json says
"tint": "OUT.png". Everything happens on this computer.
"""
import json,math,os,sys
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as I
from scipy.interpolate import LinearNDInterpolator
WIDE,HIGH,TURN,TALL,LOW,AXIS=1536,1280,2.0,.280,.160,.015
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4); srgb=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.maximum(a,1e-9)**(1/2.4)-.055)
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def skin(path,name='Skin'):
    raw=open(path,'rb').read(); n=int.from_bytes(raw[12:16],'little'); doc=json.loads(raw[20:20+n]); start=28+n; mesh=next(m for m in doc['meshes'] if m['name']==name)['primitives'][0]; out={}
    go=doc['extras'].get('head',[0,0,0,1])
    for k,i in dict(mesh['attributes'],ix=mesh['indices']).items():
        a=doc['accessors'][i]; v=doc['bufferViews'][a['bufferView']]; c=dict(SCALAR=1,VEC2=2,VEC3=3,VEC4=4)[a['type']]; out[k]=np.frombuffer(raw,{5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']],a['count']*c,start+v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,c).astype('f8')
    # Back to the head of the base body, where the cameras were found.
    out['POSITION']=(out['POSITION']-go[:3])/go[3]; return out
def spread(a,w,s):
    """A blur that only listens to places with weight."""
    b=I.gaussian_filter(w,s); c=np.maximum(b,1e-6)
    return (np.stack([I.gaussian_filter(a[...,k]*w,s)/c for k in range(a.shape[2])],-1) if a.ndim>2 else I.gaussian_filter(a*w,s)/c),b
def main(a):
    glb,look,marks,out=a[:4]; L=json.load(open(look,encoding='utf8')); M=json.load(open(marks,encoding='utf8')); S=skin(glb); p,n,z=S['POSITION'],S['NORMAL'],np.c_[S['_REGION0'],S['_REGION1']]/255; C0=np.array(L['views'][0]['about']); eye=(C0[2]+20)/1000
    u=(np.arctan2(p[:,0],p[:,2]-AXIS)/TURN*.5+.5)*WIDE; v=(1-(p[:,1]-(eye-LOW))/TALL)*HIGH; keep=(u>-20)&(u<WIDE+20)&(v>-20)&(v<HIGH+20); r=np.hypot(p[:,0],p[:,2]-AXIS)
    # Of several layers, as in a nostril or behind the lips, only the outer one counts.
    cell=(np.clip(v,0,HIGH-1)//6).astype(int)*(WIDE//6+1)+(np.clip(u,0,WIDE-1)//6).astype(int); far=np.zeros(cell.max()+1); np.maximum.at(far,cell[keep],r[keep]); keep&=r>far[cell]-.0035; k=np.where(keep)[0]
    X,Y=np.meshgrid(np.arange(WIDE)+.5,np.arange(HIGH)+.5); field=LinearNDInterpolator(np.c_[u[k],v[k]],np.c_[p[k],n[k],z[k]],fill_value=np.nan)(X[::2,::2],Y[::2,::2]); field=np.stack([I.zoom(np.nan_to_num(field[...,c]),2,order=1) for c in range(field.shape[-1])],-1); there=field[...,1]>.5
    P=field[...,:3]; N=field[...,3:6]/np.maximum(1e-9,np.linalg.norm(field[...,3:6],axis=-1,keepdims=True)); Z=field[...,6:]; body=np.stack([P[...,0],-P[...,2],P[...,1]],-1)*1000; way=np.stack([N[...,0],-N[...,2],N[...,1]],-1)
    # Places that are dark by themselves: lips, brows, the rims of the eyes, the nostrils.
    own=np.clip(Z[...,0]*1.5,0,1)+(Z[...,6]>.25)+(Z[...,7]>.2); wing=np.stack([body[...,0].__abs__()/15,(body[...,2]-C0[2]-20+43)/9,0*body[...,0]],-1); own=np.clip(own+((wing**2).sum(-1)<1),0,1); own=I.maximum_filter(own,11)>0
    hub=skin(glb,'Eye_L')['POSITION'],skin(glb,'Eye_R')['POSITION']
    # The dark line of the lashes: three millimetres around the rims of the lids.
    for h in hub: c=.5*(h.max(0)+h.min(0)); eye_=(np.abs(P[...,0]-c[0])<.021)&(np.abs(P[...,1]-c[1])<.013)&(P[...,2]>c[2]); own|=eye_&(I.distance_transform_edt(~((Z[...,7]>.3)&eye_))<13) if ((Z[...,7]>.3)&eye_).any() else eye_&False
    disk=lambda r:np.hypot(*np.mgrid[-r:r+1,-r:r+1])<=r+.3
    from fit_face import turned
    got=[]; weight=[]
    guess=own
    for i,w in enumerate(L['views']):
        R=turned([math.radians(x) for x in w['turn']]); pic=lin(np.asarray(Image.open(os.path.join(os.path.dirname(marks),M['picture'].split(' ')[0].rstrip('.'))).convert('RGB'))/255.)
        def see(q): d=(q-C0)@R.T; near=1/(1+d[...,1]/w['far']); return w['middle'][0]+w['scale']*d[...,0]*near,w['middle'][1]-w['scale']*d[...,2]*near,d[...,1]
        x,y,deep=see(body); gx,gy,gd=see(np.stack([p[:,0],-p[:,2],p[:,1]],-1)*1000); h,b=pic.shape[:2]; front=np.full((h,b),1e9); ok=(gx>0)&(gx<b-1)&(gy>0)&(gy<h-1); np.minimum.at(front,(gy[ok].astype(int),gx[ok].astype(int)),gd[ok]); front=I.minimum_filter(front,3)
        inside=(x>1)&(x<b-2)&(y>1)&(y<h-2)&there; d=I.map_coordinates(front,[y,x],order=0,mode='nearest'); eye_=C0+R.T@np.array([0,-w['far'],0]); to=eye_-body; to/=np.linalg.norm(to,axis=-1,keepdims=True); facing=(way*to).sum(-1); seen=inside&(deep<d+3.5)&(facing>.15)
        T=np.stack([I.map_coordinates(pic[...,c],[y,x],order=1,mode='nearest') for c in range(3)],-1); lines=M['views'][i].get('curves',{}); own=guess
        if lines:
            # Lashes, brows, lips and nostrils are dark by themselves, just as far as they were traced.
            big=3; im=Image.new('L',(b*big,h*big)); dr=ImageDraw.Draw(im); up=lambda q,dy=0.:[(px*big,(py+dy)*big) for px,py in q]; k=w['scale']/2.
            for name,q in lines.items():
                if name.startswith('browtop'): dr.polygon(up(q)+up(lines['browlow'+name[7:]])[::-1],fill=255)
                elif name.startswith('brow_') and 'browtop'+name[4:] not in lines: dr.line(up(q),fill=255,width=int(11*k*big),joint='curve')
                elif name.startswith('lidup'): dr.line(up(q,-3*k),fill=255,width=int(13*k*big),joint='curve')
                elif name.startswith('lidlow'): dr.line(up(q,3.5*k),fill=255,width=int(12*k*big),joint='curve')
            for s in 'LR':
                if 'top_'+s in lines and 'low_'+s in lines: dr.polygon(up(lines['top_'+s]+lines['low_'+s][::-1]),fill=255); dr.line(up(lines['top_'+s]),fill=255,width=int(4*k*big)); dr.line(up(lines['low_'+s]),fill=255,width=int(4*k*big)); dr.line(up(lines['line_'+s]),fill=255,width=int(7*k*big))
            own=I.map_coordinates(np.asarray(im.resize((b,h),Image.BOX)).astype(float)/255,[y,x],order=1,mode='constant')>.4; own=own|((wing**2).sum(-1)<1)
        Yy=T@[.2126,.7152,.0722]
        # Hair over the face: much darker than the skin around it, and long. A mole is round.
        mid=I.zoom(I.percentile_filter(np.where(seen,Yy,0)[::6,::6],70,13),6,order=1)[:HIGH,:WIDE]; plain=(T[...,0]>1.22*T[...,2])&(T[...,0]>1.06*T[...,1]); dark=seen&~own&((Yy<.80*mid)|(Yy<.10)|~plain); lab,m=I.label(dark,np.ones((3,3)))
        if m: box=I.find_objects(lab); long_=np.array([max(s[0].stop-s[0].start,s[1].stop-s[1].start) for s in box]); size=np.bincount(lab.ravel())[1:]; hair=np.r_[False,(long_>15)&((size<.45*long_**2)|(size>500))][lab]
        else: hair=dark
        hair=I.binary_dilation(hair,disk(3)); off=I.binary_dilation(I.binary_opening(seen&(Yy<.10)&~own,iterations=3),iterations=6); ok=seen&~hair&~off&plain|seen&own; ok=I.binary_opening(ok,disk(9))|ok&own; fore=(body[...,2]>C0[2]+20+22)|(np.abs(body[...,0])>66); ok&=~fore|I.binary_opening(ok,disk(24))|own; w_=ok*np.clip(facing,0,1)**3*I.gaussian_filter(I.binary_erosion(ok,iterations=5).astype(float),3)
        # Light changes slowly over a face, skin does not. What changes slowly goes.
        light,many=spread(Yy,(ok&~own)*np.clip(facing,.05,1),62.); glare=Yy>1.45*light; w_=w_*~I.binary_dilation(glare&~own,disk(4)); D=T/np.maximum(light,.02)[...,None]; got.append(D); weight.append(w_)
        print('view %d: sees %.0f%% of the map, %.0f%% of that is hair'%(i,100*seen.mean(),100*(seen&(hair|off)).sum()/max(1,seen.sum())))
    # The middle of the face belongs to the view from the front, the cheeks to the sides. Two
    # pictures never agree to the last millimetre, and then a nostril would show twice.
    side=smooth(22,40,np.abs(body[...,0])); fronts=[abs(math.sin(math.radians(w['turn'][0])))<.6 for w in L['views']]
    if any(fronts): weight=[w if f else w*side for w,f in zip(weight,fronts)]
    weight=[I.gaussian_filter(w,2.2) for w in weight]
    W=np.stack(weight); W=W**1.5; A=(np.stack(got)*W[...,None]).sum(0)/np.maximum(W.sum(0),1e-9)[...,None]; sure=np.clip(W.sum(0)/.02,0,1)
    # Gaps under the hair get the colour of the skin around them, and the same fine grain.
    have=sure*(~own); fill=np.zeros_like(A); cover=np.zeros(A.shape[:2])[...,None]
    for s in (6.,18.,60.,180.): b,many=spread(A,have,s); f=(1-cover)*np.clip(many/.08,0,1)[...,None]; fill+=f*b; cover+=f
    # The middle tone of the face is that of the rest of the body, so no edge shows at the neck.
    fill=fill/np.maximum(cover,1e-6); A=A*sure[...,None]+fill*(1-sure[...,None])
    cheek=(np.abs(np.abs(body[...,0])-32)<16)&(np.abs(body[...,2]-C0[2]-20+34)<14)&(sure>.8); m_,b_=[float(x) for x in L.get('draw',{}).get('skin','.12,.10').split(',')[:2]]; b_+=.11; base=np.exp(-(np.array([.216,.736,1.029])+m_*np.array([1.148,1.289,1.347])+b_*np.array([.05,.28,.20]))); A=A*(base/np.median(A[cheek],0)); soft,_=spread(A,np.ones(A.shape[:2]),9.); A=soft*np.clip(A/np.maximum(soft,.01),.2,3)**float(L.get('tint_contrast',1.7)); A=np.clip(A,.004,.95)
    # What is left of the pictures on the skin is grain and bits of strands. Freckles and moles
    # are dark and round: they stay, the rest lies down.
    soft,_=spread(A,np.ones(A.shape[:2]),5.); ratio=(A@[.3,.6,.1])/np.maximum(soft@[.3,.6,.1],.01); lum=np.log(np.maximum(A@[.3,.6,.1],.01)); S2=1.5; xx,yy,xy=(S2*S2*I.gaussian_filter(lum,S2,order=q) for q in ((0,2),(2,0),(1,1))); half_=(xx+yy)/2; root_=np.sqrt(((xx-yy)/2)**2+xy**2); round_=smooth(.025,.075,half_-root_)*smooth(.25,.55,(half_-root_)/np.maximum(half_+root_,1e-6)); round_=I.grey_dilation(round_,size=(3,3))*I.gaussian_filter(I.binary_erosion(sure>.55,disk(7)).astype(float),2.); spot=np.maximum(smooth(.90,.74,ratio)*smooth(.15,.5,round_+.3*(ratio<.72)),round_)*(~own); near_=np.clip(spot+own,0,1); near_=I.gaussian_filter(near_.astype(float),1.); calm_=.42; A=soft*(A/np.maximum(soft,.01))**(calm_+(1-calm_)*near_+float(L.get('freckles',.0))*round_*(~own))[...,None]
    # Real hairs grow in the brows, so the skin below them is skin: the colour of the clean skin
    # around them, and only a little of the shade that the roots give. In a picture, strands of
    # the fringe lie over the brows, and a painted brow would keep them.
    tone=np.median(A[cheek],0); light_=A.sum(-1); above=(body[...,2]>C0[2]+20+4)&(body[...,2]<C0[2]+20+34)&(np.abs(body[...,0])<66); clean=(light_>.84*tone.sum())&(A[...,0]/np.maximum(A[...,2],1e-4)>.9*tone[0]/tone[2])&(Z[...,6]<.05); under,many=spread(A,clean.astype(float),34.); under=under*np.clip(many/.1,0,1)[...,None]+tone*(1-np.clip(many/.1,0,1))[...,None]
    dark_=above&((light_<.84*under.sum(-1))|(A[...,0]/np.maximum(A[...,2],1e-4)<.86*tone[0]/tone[2]))&(I.distance_transform_edt(Z[...,6]<.10)>=0); lids=Z[...,7]>.12; dark_&=~I.binary_dilation(lids,disk(13)); brow=I.binary_dilation((Z[...,6]>.10)|I.binary_opening(dark_,disk(2)),disk(9))&~I.binary_dilation(lids,disk(8)); core=I.gaussian_filter((Z[...,6]>.45).astype(float),4.)[...,None]; brow=I.gaussian_filter(brow.astype(float),4.)[...,None]; A=A*(1-brow)+under*(1-.16*core)*brow
    # What no picture sees of the lips, such as the underside of the upper one, has the colour of
    # the lips beside it. The dark between them is not paint: no light gets in there.
    lip=(Z[...,0]>.30)&(np.abs(body[...,0])<36)&(body[...,2]<C0[2]+20-50)
    if lip.any():
        lip=I.binary_closing(np.pad(lip,20),disk(11))[20:-20,20:-20]
        red=A[...,0]/np.maximum(A[...,1],1e-4); known=(sure>.85)*lip*(red>1.3*np.median(red[cheek])); known=I.binary_erosion(known,iterations=1).astype(float) if known.sum()>400 else sure*lip; tone_=np.zeros_like(A); cover=np.zeros(A.shape[:2])[...,None]
        for s in (5.,14.,45.): b,many=spread(A,known,s); f=(1-cover)*np.clip(many/.06,0,1)[...,None]; tone_+=f*b; cover+=f
        less=np.clip(1.5*I.gaussian_filter((lip&(sure<.85)).astype(float),1.3),0,1)[...,None]*I.gaussian_filter(lip.astype(float),1.)[...,None]; A=A*(1-less)+tone_/np.maximum(cover,1e-6)*.94*less
    # The fold above an open eye lies in its own shade.
    from film_person import near_eye,fold_high,fold_shown
    doc_=json.loads(open(glb,'rb').read()[20:20+int.from_bytes(open(glb,'rb').read(16)[12:16],'little')]); go=np.array(doc_['extras'].get('head',[0,0,0,1])); fold_=L.get('fold')
    if fold_ and doc_['extras'].get('lids'):
        for s,k in (('L',1),('R',-1)):
            e=(np.array(doc_['extras']['lids'][s][0]['edge'])-go[:3])/go[3]; e=np.stack([e[:,0],-e[:,2],e[:,1]],1); c=e.mean(0)*1000; by=there&(np.abs(body[...,0]-c[0])<24)&(np.abs(body[...,2]-c[2])<14)&(body[...,1]<c[1]+16); t_,up_=near_eye(body[by]/1000,e,k,None); h_=fold_high(t_,float(fold_.get('above',2.8))); A[by]*=np.exp(-float(fold_.get('dark',.8))*np.array([.55,.95,1.05])*((np.exp(-((up_-h_)/.34)**2)+.28*np.exp(-(np.maximum(0,up_-h_)/1.5)**2)*(up_>h_)+.28*np.exp(-((up_-h_)/.9)**2)*(up_<=h_))*fold_shown(t_))[:,None])
    edge=smooth(eye*1000-150,eye*1000-122,body[...,2])*smooth(1.95,1.6,np.abs(np.arctan2(P[...,0],P[...,2]-AXIS)))*there; edge=I.gaussian_filter(edge,8)*there
    Image.fromarray(np.round(np.c_[srgb(A).reshape(-1,3),edge.reshape(-1)[:,None]].reshape(HIGH,WIDE,4)*255).astype('u1')).save(out); L['tint']=os.path.relpath(out,os.path.dirname(look)).replace('\\','/'); json.dump(L,open(look,'w',encoding='utf8'),indent=1); print('skin traced to',out)
if __name__=='__main__': sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); main(sys.argv[1:])
