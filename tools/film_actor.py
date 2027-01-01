"""Fit Claude's Studio portrait and the matching CC0 body to a native motion take.
Run after tools/motion.js. Geometry stays in bind space. Animation is local glTF TRS.
"""
from pathlib import Path
import argparse
import json
import numpy as np
from film_person import Glb, gl, smooth, person, normals, cut, tri, relax, sets_at

def xyz(v):
    """EIDOLON coordinates to the source artist's coordinates."""
    return np.stack((v[...,0],-v[...,2],v[...,1]),-1)

def mix(a,b,u):
    return a+(b-a)*u[...,None]

def skin(part,columns):
    count=len(part['p'])
    j=np.zeros((count,4),int)
    w=np.zeros((count,4))
    for k,(index,value) in enumerate(columns):
        j[:,k],w[:,k]=index,value
    part.update(j=j,w=w/np.maximum(w.sum(1,keepdims=True),1e-10))
    return part

def surface(name,v,q,colour=None):
    item=dict(name=name,p=xyz(v),n=xyz(normals(v,q)),rest=v,t=tri(q))
    if colour is not None: item['colour']=colour
    return item

def unit(v):
    return v/np.maximum(1e-10,np.linalg.norm(v,axis=-1,keepdims=True))

def around(p,a,b):
    # Local coordinates around an oblique limb. Stretch only along its axis.
    down=unit(np.array(b)-a)
    out=unit(np.cross([0,0,1],down))
    forward=np.cross(down,out)
    return (p-a)@np.array([out,down,forward]).T

def arm_space(v,female):
    side=np.where(v[:,0]>0,1,-1)
    right=v.copy()
    right[:,0]*=side
    shoulder=[.151,1.304,-.009] if female else [.18,1.337,-.004]
    elbow=[.234,1.056,-.026] if female else [.295,1.076,-.008]
    wrist=[.348,.858,.029] if female else [.375,.876,.068]
    up=around(right,shoulder,elbow)
    low=around(right,elbow,wrist)
    a=np.stack([.209+up[:,0],1.423-up[:,1]*.331/np.linalg.norm(np.subtract(elbow,shoulder)),up[:,2]],1)
    b=np.stack([.209+low[:,0],1.092-low[:,1]*.268/np.linalg.norm(np.subtract(wrist,elbow)),low[:,2]],1)
    fore=smooth(-.04,.04,low[:,1])
    fit=mix(a,b,fore)
    fit[:,0]*=side
    return fit,fore,low[:,1],np.where(side==1,30,6)

def shirt(part,female,offset):
    v=gl(part['p'])
    seam=.151 if female else .179
    dy=.0393 if female else 0
    if part['name']=='Shirt':
        # Cut at the same distance down the arm on either side. The portrait
        # garment originally ended at the boundary of a chest-up shot.
        upper=arm_space(v,female)[0]
        keep=(np.abs(v[:,0])<seam) | (upper[:,1]>1.234)
        used,part['t']=cut(v,part['t'],keep[part['t']].all(1))
        v=v[used]
    x,y,z=v.T
    y=y+dy
    arm,elbow,_,base=arm_space(v,female)
    sideX=np.abs(x)+(.029 if female else 0)
    sleeve=smooth(.126,.206,sideX-.185*np.maximum(0,1.33-y))
    sleeve*=smooth(1.41,1.32,y)
    # Keep the sewn collar and neckline together. Let the lower edge follow the belt.
    body=v+offset
    body[:,1]-=.072*smooth(1.245,.97,y)
    body[:,2]+=.018*smooth(1.25,1,y)
    # Ease around the waist and the biceps. Leave the neckline unaltered.
    ease=smooth(1.359,1.15,y)
    body[:,0]*=1+.168*ease+(.09 if female else 0)*smooth(1.38,1.29,y)
    body[:,2]*=1+.175*ease
    body[:,2]+=.003*ease*np.sin(x*109+z*38+y*4)
    arm[:,0]+=.17*(arm[:,0]-.209*np.sign(x))
    arm[:,2]*=1.14
    arm[:,1]-=.012*smooth(1.252,1.226,arm[:,1])
    fit=mix(body,arm,sleeve)
    if part['name']=='Shirt':
        # Level each cuff along its boundary and fold the hem towards the arm.
        t=part['t']
        edges=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1)
        edge,count=np.unique(edges,axis=0,return_counts=True)
        edge=edge[count==1]
        rim=np.unique(edge)
        cuff=rim[(abs(x[rim])>seam)&(y[rim]<1.28)]
        fit[cuff,1]=1.216
        fit[cuff,0]=.209*np.sign(x[cuff])+.92*(fit[cuff,0]-.209*np.sign(x[cuff]))
        fit[cuff,2]*=.92
    hem=smooth(1.16,.975,y)
    mid=smooth(1.29,1.06,y)
    flex=smooth(.125,.222,sideX-.15*np.maximum(0,1.33-y))*(1-smooth(1.32,1.405,y))
    part['p']=xyz(fit)
    part['rest']=fit
    if part['name']=='Shirt':
        # Reconstruct the normals after rotating the sleeves from the source A pose.
        triangles=part['t']
        n=np.cross(fit[triangles[:,1]]-fit[triangles[:,0]],fit[triangles[:,2]]-fit[triangles[:,0]])
        part['n']=xyz(unit(np.stack([sum(np.bincount(i,c,minlength=len(v)) for i in triangles.T) for c in n.T],1)))
        chest=smooth(1.06,1.29,y)*smooth(1.40,1.32,y)*(1-sleeve)
        delta=np.stack([x*.03,np.zeros(len(v)),np.maximum(z,0)*.05],1)*chest[:,None]
        billow=np.zeros_like(v)
        billow[:,2]=hem*(1-sleeve)*.023
        part['shapes']={'breathing':xyz(delta),'hem':xyz(billow)}
    if not female:
        part['colour']=(.024,.129,.149,.81) if part['name']=='Shirt' else (.012,.054,.06,.91)
    return skin(part,[(2,(1-mid)*(1-flex)),(1,mid*(1-hem)*(1-flex)),(0,mid*hem*(1-flex)),(base+3,flex)])

def hands(d,bind,female):
    # The body mesh has marked face sets for the phalanges. Follow each finger's
    # centreline into the rest hand and feather the blend at each knuckle.
    q=d['lv2'].reshape(-1,4)
    area=sets_at(d,2)
    raw=gl(d['p2'])
    keep=np.isin(area,(9,10,11,12,20,21))|(area>=64)
    used,quads=cut(raw,q,keep & (raw[q,1]<(1.235 if female else 1.274)).all(1))
    v=raw[used]
    fit,fore,along,base=arm_space(v,female)
    taper=1-.28*smooth(1.195,1.31,fit[:,1])
    fit[:,0]=np.sign(v[:,0])*.209+(fit[:,0]-np.sign(v[:,0])*.209)*taper
    fit[:,2]*=taper
    side=np.sign(v[:,0])
    right=v.copy()
    right[:,0]*=side
    wrist=np.array([.348,.858,.029] if female else [.375,.876,.068])
    forward=unit(np.array([.37,-.86,.34]))
    across=unit(np.cross([1,0,0],forward))*-1
    out=np.cross(across,forward)
    hand=(right-wrist)@np.array([out,across,forward]).T
    hand[:,0]*=side
    hand+=bind[base+5]
    wristBlend=smooth(.199,.25,along)
    fit=mix(fit,hand,wristBlend)
    item=skin(dict(p=v),[(base+3,1-fore),(base+4,fore*(1-wristBlend)),(base+5,wristBlend)])
    ids=np.full(len(raw),-1)
    ids[used]=np.arange(len(used))
    for s,start in [(1,30),(-1,6)]:
        for i,mark in enumerate([76,72,68,64,80] if s==1 else [88,92,96,100,84]):
            cells=[np.unique(ids[q[area==mark+k]]) for k in range(4)]
            verts=np.unique(np.concatenate(cells))
            first=np.intersect1d(cells[0],np.unique(ids[q[area==(9 if s==1 else 10)]]))
            second=np.intersect1d(cells[0],cells[1])
            third=np.intersect1d(cells[1],cells[2])
            tip=v[cells[2]].mean(0)
            line=np.array([v[ring].mean(0) for ring in [first,second,third]])
            axis=unit(tip-line[0])
            along=(v[verts]-line[0])@axis
            knots=(line-line[0])@axis
            distal=max(along.max(),knots[2]+.01)
            bone=start+9+3*i
            centre=np.stack([np.interp(along,knots,line[:,j]) for j in range(3)],1)
            extend=np.maximum(0,along-knots[2])
            centre+=extend[:,None]*axis
            offset=v[verts]-centre
            up=unit(np.cross([1,0,0],axis))*-1
            aim=bind[bone]+np.stack([offset@np.cross(up,axis),offset@up,np.interp(along,
                [0,*knots[1:],distal],[0,*list(bind[bone+1:bone+3,2]-bind[bone,2]),bind[bone+2,2]-bind[bone,2]+.018])],1)
            blend=smooth(-.005,.018,along)
            fit[verts]=mix(fit[verts],aim,blend)
            f1=smooth(knots[1]-.009,knots[1]+.009,along)
            f2=smooth(knots[2]-.008,knots[2]+.008,along)
            item['j'][verts]=[start+5,bone,bone+1,bone+2]
            item['w'][verts]=np.stack((1-blend,blend*(1-f1),blend*(f1-f2),blend*f2),1)
    item.update(surface('ArmSkin',fit,quads))
    item['regions']=np.zeros((len(fit),8))
    return item

def trousers(d,female):
    raw=gl(d['p2'])
    q=d['lv2'].reshape(-1,4)
    area=sets_at(d,2)
    used,quads=cut(raw,q,np.isin(area,(15,16,18,19,23,24)) & (raw[q,1]>.075).all(1) & (raw[q,1]<1).all(1))
    p=relax(raw[used],quads,16)
    x,y,z=p.T
    u=p.copy()
    # Rest knees and ankles directly under the socket in the native rig.
    shift=[.034,.025,.016,0,0] if female else [.094,.067,.044,0,0]
    u[:,0]-=np.sign(x)*np.interp(y,[.06,.25,.45,.73,.92],shift)
    u[:,1]=np.interp(y,[.07,.445,.829,1],[.093,.504,.886,1.043])
    u[:,2]+=np.interp(y,[.07,.24,.445,.8,1],[.042,.035,.01,-.016,-.025])
    w=smooth(.125,.24,y)*smooth(.49,.34,y)
    folds=np.sin(160*y+24*z+35*x)*.0019+np.sin(93*y-30*x)*.002
    loose=.013+w*.004+folds*(.22+.78*smooth(.72,.49,y))
    u+=normals(u,quads)*loose[:,None]
    u=relax(u,quads,4)
    hips=smooth(.78,.93,y)
    thigh=smooth(.396,.488,y)
    leg=np.where(x>0,30,6)
    return skin(surface('Denim',u,quads,(.031,.049,.072,.86)),
                [(0,hips),(leg,(1-hips)*thigh),(leg+1,1-thigh)])

def footwear(parts):
    for k,name,colour in [(3,'Sole',(.67,.58,.41,.76)),(2,'Trainer',(.19,.168,.135,.65)),(1,'Vamp',(.34,.26,.18,.81))]:
        part=parts[k]
        j=np.array(part['joints']).reshape(-1,4)
        w=np.array(part['weights']).reshape(-1,4)
        t=np.array(part['indices']).reshape(-1,3)
        mask=np.isin(j[:,0],[8,32])
        used,t=cut(j,t,mask[t].all(1))
        v=np.array(part['positions'])[used]
        yield dict(name=name,p=xyz(v),n=xyz(np.array(part['normals'])[used]),j=j[used],w=w[used],t=t,rest=v,colour=colour)

def skeleton():
    names=['Hips','Spine','Chest','Neck','Head','Tail']
    parents=[-1,0,1,2,3,4]
    for b,side in [(6,'R'),(30,'L')]:
        names.extend(n+'_'+side for n in ('Thigh','Shin','Foot','UpperArm','Forearm','Hand','Eye','Pupil','Brow'))
        parents.extend((0,b,b+1,2,b+3,b+4,4,4,4))
        for d in ('Index','Middle','Ring','Little','Thumb'):
            for j in range(3):
                parents.append(len(names)-1 if j else b+5)
                names.append(d+str(j+1)+'_'+side)
    return names,parents

def inverse(q):
    return q*[-1,-1,-1,1]

def rotate(q,v):
    a=2*np.cross(q[...,:3],v)
    return v+q[...,3:]*a+np.cross(q[...,:3],a)

def mul(a,b):
    x,y=a[...,:3],b[...,:3]
    return np.concatenate([a[...,3:]*y+b[...,3:]*x+np.cross(x,y),
                           a[...,3:]*b[...,3:]-(x*y).sum(-1,keepdims=True)],-1)

def animate(stream,doc,poses,hz,bind,parents,parts):
    channels=[]
    samplers=[]
    doc['animations']=[dict(name='Take',samplers=samplers,channels=channels)]
    times=np.arange(len(poses),dtype='<f4')/hz
    clock=stream.put(times[:,None],'SCALAR',5126,True)
    def channel(node,path,values,kind):
        values=np.ascontiguousarray(values,'<f4')
        if not np.isfinite(values).all(): raise ValueError('Nonfinite '+path)
        index=stream.put(values,kind,5126)
        channels.append(dict(sampler=len(samplers),target=dict(node=node,path=path)))
        samplers.append(dict(input=clock,output=index,interpolation='LINEAR'))
    raw=np.array([r['joints'] for r in poses])
    p,q=raw[:,:,:3],unit(raw[:,:,3:])
    track=lambda name: np.array([r[name] for r in poses])
    for i,parent in enumerate(parents):
        if i in (12,36):
            # Aim from the actual eye centres, compensating the delayed head turn.
            ax,ay=track('look')*.39,track('pitch')*-.25
            q[:,i]=mul(q[:,4],np.stack([np.sin(ay/2)*np.cos(ax/2),np.sin(ax/2)*np.cos(ay/2),
                                         -np.sin(ay/2)*np.sin(ax/2),np.cos(ax/2)*np.cos(ay/2)],1))
            p[:,i]=p[:,4]+rotate(q[:,4],bind[i]-bind[4])
        if parent<0:
            pos,rot=p[:,i],q[:,i]
        else:
            inv=inverse(q[:,parent])
            pos=rotate(inv,p[:,i]-p[:,parent])
            rot=mul(inv,q[:,i])
        rest=bind[i]-(bind[parent] if parent>=0 else 0)
        if abs(pos-rest).max()>1e-6: channel(i,'translation',pos,'VEC3')
        if abs(rot[:,:3]).max()>1e-6: channel(i,'rotation',unit(rot),'VEC4')
    for i,part in enumerate(parts):
        if not part.get('shapes'): continue
        def weight(key):
            if key.startswith('blink_'):
                w=track('blink')
                return 1-abs(2*w-1) if key.endswith('half') else np.maximum(0,2*w-1)
            if key=='breathing': return np.clip(track('breath'),0,1)
            if key=='hem': return np.clip(track('cloth')/.023,-1,1)
            if key=='expression': return track('mood')
            raise ValueError(key)
        weights=np.stack([weight(k) for k in part['shapes']],1)
        channel(len(bind)+i,'weights',weights.ravel(),'SCALAR')

def export(directory,source,sex):
    with (directory/'poses.jsonl').open() as f:
        header=json.loads(next(f))
        poses=[json.loads(line) for line in f]
    bind=np.array(header['bind'])
    female=sex=='female'
    features,original,extra,d=person(str(source),sex,None)
    names,parents=skeleton()
    offset=np.array([0,.1243 if female else .085,-.026])
    for k in [4,5]:
        bind[names.index(original[k][0])]=gl(original[k][2])+offset
    for part in features[:3]:
        part['p']+=xyz(offset)
        part['j']=np.array([0,2,3,4,36,12])[part['j']]
    head=features[0]
    px,py,pz=head['rest'].T
    # A subtle asymmetric pull at the mouth, with the original lid shapes kept intact.
    corner=np.exp(-((abs(px)-.023)/.015)**2-((py-(1.468 if female else 1.505))/.014)**2-((pz-.137)/.028)**2)
    head['shapes']['expression']=xyz(np.stack([.003*np.sign(px),.005+.001*np.sign(px),-.001*np.ones(len(px))],1)*corner[:,None])
    for pair in extra['lids'].values():
        for lid in pair: lid['edge']=(np.array(lid['edge'])+offset).tolist()
    extra['standing']=1.78
    parts=features[:3]+[shirt(part,female,offset) for part in features[3:]]
    parts.extend([hands(d,bind,female),trousers(d,female),*footwear(header['parts'])])
    joints=[(name,names[parent] if parent>=0 else None,xyz(bind[i])) for i,(name,parent) in enumerate(zip(names,parents))]
    for part in parts:
        if not np.allclose(part['w'].sum(1),1) or not np.isfinite(part['p']).all():
            raise ValueError('Invalid geometry or weights in '+part['name'])
    take=lambda stream,doc: animate(stream,doc,poses,header['hz'],bind,parents,parts)
    Glb().write(directory/'intermission.glb',parts,joints,extra,take)
    print(len(poses),'poses',[(part['name'],len(part['p'])) for part in parts])

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path,nargs='?',default=Path('film/out/take'))
    parser.add_argument('--source',type=Path)
    parser.add_argument('--sex',choices=['female','male'],default='female')
    args=parser.parse_args()
    export(args.directory,args.source or args.directory,args.sex)
