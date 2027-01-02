"""Draws a film person through the same camera as the pictures they were fitted to.

    python tools/beside.py PERSON.glb LOOK.json MARKS.json OUT.png [--hair WORD] [--views 0,1,2] [--size 520x650]

For every view: the picture, the person, and the person with the traced lines on top. The
camera stands where fit_face.py found it, so a fault is a real fault and not a matter of
distance or angle. --hair none shows the bare head. "light": "day" in MARKS.json, or --light day,
takes soft daylight instead of a lamp.
"""
import json,math,os,subprocess,sys,tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image,ImageDraw
def posed(raw,doc,name='Head'):
    """How a joint is turned and moved when the person stands, seen from the model's own pose."""
    from scipy.spatial.transform import Rotation
    start=28+int.from_bytes(raw[12:16],'little'); nodes=doc['nodes']; kind={5126:'<f4'}
    def read(i): a=doc['accessors'][i]; v=doc['bufferViews'][a['bufferView']]; n=dict(SCALAR=1,VEC3=3,VEC4=4)[a['type']]; return np.frombuffer(raw,kind[a['componentType']],a['count']*n,start+v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
    move={}
    for c in doc['animations'][0]['channels'] if doc.get('animations') else []: q=doc['animations'][0]['samplers'][c['sampler']]; move[(c['target']['node'],c['target']['path'])]=read(q['output'])[0]
    up={k:i for i,n in enumerate(nodes) for k in n.get('children',[])}
    def world(i,moved):
        n=nodes[i]; m=np.eye(4); t=move.get((i,'translation')) if moved else None; q=move.get((i,'rotation')) if moved else None
        m[:3,3]=n.get('translation',[0,0,0]) if t is None else t; m[:3,:3]=Rotation.from_quat(n.get('rotation',[0,0,0,1]) if q is None else q).as_matrix(); return (world(up[i],moved) if i in up else np.eye(4))@m
    i=next(i for i,n in enumerate(nodes) if n.get('name')==name); return world(i,True)@np.linalg.inv(world(i,False))
def film(glb,view,size,hair,eyes,skin,span,standing,lift,T,camera=False,light='lamp'):
    yaw,pitch,roll=(math.radians(a) for a in view['turn']); a,b=math.cos(yaw),math.sin(yaw); Y=np.array([[a,-b,0],[b,a,0],[0,0,1]]); c,s=math.cos(pitch),math.sin(pitch); X=np.array([[1,0,0],[0,c,-s],[0,s,c]]); R=X@Y
    C0=np.array(view['about'])/1000; far=view['far']/1000; at=C0+R.T@np.array([0,-far,0]); gl=lambda p:tuple((T@np.array([p[0],p[2],-p[1],1.]))[:3]+[0,lift,0]); w,h=size; focal=24*far/(span[1]/view['scale']/1000)
    L=lambda d,up,side:gl(C0+R.T@np.array([side,-d,up])); key,fill,rim,warm=L(2.3,1.15,-1.25),L(2.4,.1,2.2),L(-1.7,.9,1.6),L(-1.5,.7,-1.9)
    def lamp(p,power,colour,wide,high): t=np.array(gl(C0))-np.array(p); return f'  paint({colour}, .8, 0, 0, {power})\n  box(0,0,0, {wide},{high},.01)\n  key(0, {p[0]:.4f},{p[1]:.4f},{p[2]:.4f}, {math.degrees(-math.asin(t[1]/np.linalg.norm(t))):.2f},{math.degrees(math.atan2(t[0],t[2])):.2f},0)\n'
    lamps=[lamp(key,26,'#fdfbff',1.15,1.15),lamp(fill,2.6,'#e9eeff',2.4,2.4),lamp(rim,13,'#ffeedd',.8,1.8),lamp(warm,11,'#ffe2c8',.7,1.6)]
    # "day": a bright overcast sky before and above her, as in pictures taken outside. Nothing throws a hard shadow.
    # Most of it comes from the whole sky, which hair needs to show its brown. The rest is from one side and behind.
    sky_='sky(#b9bdc6, exposure:.60, bloom:0.01, spp:96, bounces:8)'
    if light=='day': sky_='sky(#c3c6ce, exposure:1.15, bloom:0.01, spp:96, bounces:8)'; lamps=[lamp(L(2.1,1.7,-.45),.95,'#fbfaff',3.4,2.2),lamp(L(1.7,.15,2.0),.62,'#f4f5ff',2.2,2.6),lamp(L(1.7,.15,-2.0),1.05,'#fff8f0',2.2,2.6),lamp(L(-1.9,1.1,1.7),.5,'#ffeedd',1.2,2.0),lamp(L(-2.5,.7,-1.7),4.2,'#ffe2c8',1.0,2.0)]
    # The head may lean when the person stands. The picture is turned by as much.
    a_,c_=np.array(gl(at)),np.array(gl(C0)); f=(c_-a_)/np.linalg.norm(c_-a_); side=np.cross(f,[0,1.,0]); side/=np.linalg.norm(side); top=np.array(gl(C0+R.T@np.array([0,0,.1])))-c_; lean=math.degrees(math.atan2(top@side,top@np.cross(side,f)))
    # Where the eyes have to turn to look at the camera.
    e=-R[1]; gaze=''.join(f'  joint("Eye_{k}",0, {math.degrees(-math.asin(e[2])):.2f},{math.degrees(math.atan2(e[0],-e[1])):.2f},0)\n' for k in 'LR') if camera else ''
    return lean,f'''film "beside" 1s at 24 fps size {w}x{h} {{
  {sky_}
  grade(1.34,1.02,0,0,0)
  lens(0, {','.join('%.5f'%v for v in gl(at))}, {','.join('%.5f'%v for v in gl(C0))}, {focal:.3f},{far-.075:.3f},{min(128,max(16,focal*.6)):.0f})
{''.join(lamps)}  actor("{os.path.basename(glb)}",0,0,0,{standing:.5f},0)
  alive(0)
  act("stand",0,0)
  skin({skin})
  eyes({eyes})
{gaze}  groom({hair})
}}
'''
def measure(raw,doc,L,M):
    """How far the finished head is from the traced lines, in millimetres: both lids of each
    eye and the middle and size of the iris. Everything that the build does after the fit counts."""
    sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from fit_face import turned
    go=doc['extras'].get('head',[0,0,0,1]); start=28+int.from_bytes(raw[12:16],'little')
    def places(name):
        a=doc['accessors'][next(m for m in doc['meshes'] if m['name']==name)['primitives'][0]['attributes']['POSITION']]; v=doc['bufferViews'][a['bufferView']]; return np.frombuffer(raw,'<f4',a['count']*3,start+v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,3).astype('f8')
    back=lambda p:((lambda q:np.stack([q[:,0],-q[:,2],q[:,1]],1))((np.asarray(p)-go[:3])/go[3]))*1000; lines=[]; C0=np.array(L['views'][0]['about'])
    dense=lambda q,n=200:(lambda t:np.stack([np.interp(np.linspace(0,t[-1],n),t,q[:,c]) for c in range(q.shape[1])],1))(np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))])
    for i,w in enumerate(L['views']):
        R=turned([math.radians(x) for x in w['turn']]); see=lambda p:(lambda q:np.stack([w['middle'][0]+w['scale']*q[:,0]/(1+q[:,1]/w['far']),w['middle'][1]-w['scale']*q[:,2]/(1+q[:,1]/w['far'])],1))((p-C0)@R.T)
        for side in 'LR':
            for k,name in enumerate(('lidup_','lidlow_')):
                t=M['views'][i].get('curves',{}).get(name+side)
                if t is None: continue
                # extras hold the lids in the axes of the file, from the outer corner to the inner one
                e=np.array([np.asarray(q)[:3] for q in doc['extras']['lids'][side][k]['edge']]); a=dense(see(back(e))); b=dense(np.array(t,float)); b[:,1]+=(1 if k else -1)*M.get('rims',(0,0))[k]*w['scale']*np.sin(np.pi*np.linspace(0,1,len(b)))**.6; d=np.linalg.norm(b[:,None]-a[None],axis=2).min(1)/w['scale']; lines.append('%s: %.2f mm in the middle, %.2f at most'%(name+side,np.median(d),d.max()))
            iris=M['views'][i].get('marks',{}).get('iris_'+side)
            # The film turns the eye to the camera. What the dome leans away from straight ahead stays.
            if iris is not None and M['views'][i].get('gaze')=='camera': p=places('Eye_'+side); c=back(p); far=np.linalg.norm(c-c.mean(0),axis=1); c=.5*(c.max(0)+c.min(0)); d_=back(p)-c; top_=d_[np.argmax(np.linalg.norm(d_,axis=1))]; c=c+top_*[1,0,1]; q=see(c[None])[0]; lines.append('iris_%s: %.2f mm to the right, %.2f mm down of where it should be'%(side,(q[0]-iris[0])/w['scale'],(q[1]-iris[1])/w['scale']))
    return lines
def main(a):
    opt=lambda k,d:a[a.index(k)+1] if k in a else d
    glb,look,marks,out=a[:4]; L=json.load(open(look,encoding='utf8')); M=json.load(open(marks,encoding='utf8')); size=tuple(int(v)//2*2 for v in opt('--size','520x650').split('x')); root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); pick=[int(v) for v in opt('--views',','.join(str(i) for i in range(len(L['views'])))).split(',')]
    raw=open(glb,'rb').read(); doc=json.loads(raw[20:20+int.from_bytes(raw[12:16],'little')]); standing=doc['extras']['standing']
    
    if '--measure' in a: print('\n'.join(measure(raw,doc,L,M))); return
    picture=Image.open(os.path.join(os.path.dirname(marks),M['picture'].split(' ')[0].rstrip('.'))).convert('RGB'); G=L.get('draw',{}); hair=opt('--hair',G.get('groom','"none",.6,.3')); hair='"none",.6,.3' if hair=='none' else hair; rows=[]; go=doc['extras'].get('head',[0,0,0,1]); G4=np.diag([go[3]]*3+[1.]); G4[:3,3]=go[:3]; T=posed(raw,doc)@G4; sole=float(doc['extras'].get('sole',0))
    def one(i):
        v=L['views'][i]; zoom=float(opt('--zoom',1)); span=(size[0]/size[1]*340*v['scale']/zoom,340*v['scale']/zoom); lean,text=film(glb,v,size,hair,G.get('eyes','"#4a3526",4.0'),G.get('skin','.045,.075,.55,.26,1'),span,standing,sole,T,M['views'][i].get('gaze')=='camera',opt('--light',M.get('light','lamp')))
        name=os.path.join(os.path.dirname(os.path.abspath(glb)),'beside_%d.eid'%i); open(name,'w',encoding='utf8').write(text); png=name[:-4]+'.png'
        if os.path.exists(png): os.remove(png)
        r=subprocess.run(['node',os.path.join(root,'tools/eid.js'),'studio','frame',name,'--frame','0','--size','%dx%d'%size,'--spp',opt('--spp','96'),'--out',png],capture_output=True,text=True)
        if r.returncode: sys.exit(r.stdout[-400:]+r.stderr[-400:])
        # The picture, turned upright around the middle of the view, at the same scale.
        cx,cy=v['middle']; k=size[1]/span[1]; a_=math.radians(v['turn'][2]-lean); c,s=math.cos(a_),math.sin(a_); W,H=size; f=1/k
        # A place in the picture belongs to the place of the upright view turned by the lean.
        photo=picture.transform(size,Image.AFFINE,(c*f,-s*f,cx-(c*W/2-s*H/2)*f,s*f,c*f,cy-(s*W/2+c*H/2)*f),Image.BICUBIC); mine=Image.open(png).convert('RGB'); over=mine.copy(); d=ImageDraw.Draw(over); photo2=photo.copy(); d2=ImageDraw.Draw(photo2)
        def to(q): q=np.array(q,float)-[cx,cy]; return [(W/2+(c*x+s*y)*k,H/2+(-s*x+c*y)*k) for x,y in q]
        lines=list(M['views'][i].get('curves',{}).values())+[M['views'][i][n] for n in ('outline','profile') if n in M['views'][i]]
        for q in lines: d.line(to(q),fill=(0,255,120),width=1); d2.line(to(q),fill=(0,255,120),width=1)
        for q in M['views'][i].get('marks',{}).values(): x,y=to([q])[0]; d.ellipse((x-2,y-2,x+2,y+2),outline=(255,220,0))
        # The same base lines through all three: eyes, nose, mouth and chin where the picture has them.
        marks_=M['views'][i].get('marks',{}); high=[('eyes',[q for k,q in marks_.items() if k.startswith('iris')]),('nose',[marks_[k] for k in ('base',) if k in marks_]),('mouth',[marks_[k] for k in ('mouth',) if k in marks_] or [q[0] for k,q in M['views'][i].get('curves',{}).items() if k.startswith('line')]),('chin',[marks_[k] for k in ('chin',) if k in marks_])]
        for im in (photo,mine,over):
            e=ImageDraw.Draw(im)
            for _,q in high:
                if q: y=np.mean([to([t])[0][1] for t in q]); e.line([(0,y),(W,y)],fill=(255,80,80),width=1)
            if abs(v['turn'][0])<45 and high[0][1]: x=np.mean([to([t])[0][0] for t in high[0][1]]); e.line([(x,0),(x,H)],fill=(255,80,80),width=1)
        return [photo,mine,over]
    # Most of the time goes into loading the person and letting the clothes fall, so all views load at once.
    with ThreadPoolExecutor(3) as pool: rows=list(pool.map(one,pick))
    o=Image.new('RGB',(3*size[0],len(rows)*size[1]))
    for y,r in enumerate(rows):
        for x,im in enumerate(r): o.paste(im,(x*size[0],y*size[1]))
    o.save(out)
if __name__=='__main__': main(sys.argv[1:])
