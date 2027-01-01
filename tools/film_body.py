"""The body of a film person: where the joints are and how the skin follows them.

The joints sit where the marked areas of the CC0 body meet. Their names are those
of the native human rig, so its walks and grips can move this body. The skin takes
its weights from heat that spreads from every bone through the body (the idea of
Baran and Popovic, "Automatic rigging and animation of 3D characters", 2007).
Places are in the mesh's own axes: x to the left, y to the back, z up, in metres.
"""
import numpy as np
SIDES=(('R',-1),('L',1))
# Marked areas, left and right.
ARM=dict(L=21,R=20); FOREARM=dict(L=12,R=11); PALM=dict(L=9,R=10)
THIGH=dict(L=24,R=23); SHIN=dict(L=15,R=16); FOOT=dict(L=14,R=13)
FINGERS=dict(Index=(76,88),Middle=(72,92),Ring=(68,96),Little=(64,100),Thumb=(80,84))
TORSO,WAIST,PELVIS=1,19,18

def unit(v): return v/np.maximum(1e-12,np.linalg.norm(v,axis=-1,keepdims=True))
def corners(d):
    """For every corner of every base face: its face, its point, its marked area."""
    face=np.repeat(np.arange(len(d['lt0'])),d['lt0']); return face,d['lv0'],d['sets'][face]
def touching(d):
    """Which marked areas every base point belongs to."""
    _,v,a=corners(d); has=np.zeros((len(d['p0']),int(a.max())+1),bool); has[v,a]=True; return has
def skeleton(d):
    """Names, parents and places of all joints."""
    p=d['p0']; has=touching(d); out=[]
    ring=lambda a,b:p[has[:,a]&has[:,b]].mean(0)
    add=lambda name,parent,at:out.append((name,parent,np.array(at,float)))
    waist=ring(TORSO,WAIST); hip=ring(WAIST,PELVIS); neck=p[has[:,TORSO]&(np.abs(p[:,0])<.09)]; up=d['eyeL'][2]-1.5737
    add('Hips',None,(0,.002,hip[2]-.018)); add('Spine','Hips',(0,.004,waist[2]+.012)); add('Chest','Spine',(0,.006,1.235+up))
    add('Neck','Chest',(0,.022,1.425+up)); add('Head','Neck',(0,-.032,1.532+up))
    for s,k in SIDES:
        f=lambda *n:n[0] if s=='L' else n[1]
        # The ball of the thigh bone is above and inside the crease of the leg.
        crease=ring(PELVIS,THIGH[s]); knee=ring(THIGH[s],SHIN[s]); ankle=ring(SHIN[s],FOOT[s])
        add('Thigh_'+s,'Hips',(k*.088,.000,crease[2]+.075)); add('Shin_'+s,'Thigh_'+s,knee+[0,.004,.008]); add('Foot_'+s,'Shin_'+s,ankle+[0,-.008,.012])
        ball=p[has[:,25:64].any(1)&has[:,FOOT[s]]]
        add('Toe_'+s,'Foot_'+s,[ball[:,0].mean(),ball[:,1].mean(),ball[:,2].min()+.014])
        shoulder=ring(TORSO,ARM[s]); elbow=ring(ARM[s],FOREARM[s]); wrist=ring(FOREARM[s],PALM[s])
        add('UpperArm_'+s,'Chest',shoulder+[k*.012,0,.022]); add('Forearm_'+s,'UpperArm_'+s,elbow+[0,.004,0]); add('ForearmTwist_'+s,'Forearm_'+s,elbow+.55*(wrist-elbow))
        add('Hand_'+s,'Forearm_'+s,wrist)
        for name,marks in FINGERS.items():
            m=marks[0 if s=='L' else 1]; root=ring(PALM[s],m); one=ring(m,m+1); two=ring(m+1,m+2)
            # The knuckle is deeper in the hand than the web between the fingers.
            if name!='Thumb': root=root-unit(one-root)*.011
            add(name+'1_'+s,'Hand_'+s,root); add(name+'2_'+s,name+'1_'+s,one); add(name+'3_'+s,name+'2_'+s,two)
    add('Eye_L','Head',d['eyeL']); add('Eye_R','Head',d['eyeR'])
    return out
def bones(joints,d):
    """Every joint's bone as a line, for the distance from the skin to it."""
    at={n:x for n,_,x in joints}; p=d['p0']; has=touching(d); lines={}
    line=lambda n,*q:lines.__setitem__(n,[np.asarray(x,float) for x in q])
    line('Hips',at['Hips']+[0,0,-.06],at['Hips']+[0,0,.05]); line('Spine',at['Spine']+[0,0,-.03],at['Chest']+[0,0,-.03])
    line('Chest',at['Chest'],at['Neck']+[0,0,-.05]); line('Neck',at['Neck']+[0,0,-.01],at['Head']+[0,0,-.03]); line('Head',at['Head'],at['Head']+[0,0,.14])
    for s,k in SIDES:
        line('Thigh_'+s,at['Thigh_'+s]+[0,0,-.03],at['Shin_'+s]); line('Shin_'+s,at['Shin_'+s],at['Foot_'+s]); line('Foot_'+s,at['Foot_'+s],at['Toe_'+s]); line('Toe_'+s,at['Toe_'+s],at['Toe_'+s]+unit(at['Toe_'+s]-at['Foot_'+s])*[1,1,0]*.06)
        line('UpperArm_'+s,at['UpperArm_'+s]+.12*(at['Forearm_'+s]-at['UpperArm_'+s]),at['Forearm_'+s]); line('Forearm_'+s,at['Forearm_'+s],at['Hand_'+s]); line('Hand_'+s,at['Hand_'+s],at['Middle1_'+s])
        for name,marks in FINGERS.items():
            m=marks[0 if s=='L' else 1]; tip=p[has[:,m+3]].mean(0); q=[at[name+'%d_'%i+s] for i in (1,2,3)]+[tip]
            for i in (1,2,3): line(name+'%d_'%i+s,q[i-1],q[i])
    return lines
def allowed(d):
    """Which bones may warm a face, by its marked area."""
    of={TORSO:['Spine','Chest','Neck'],WAIST:['Hips','Spine'],PELVIS:['Hips']}
    for s in 'LR':
        i=0 if s=='L' else 1
        of.update({ARM[s]:['UpperArm_'+s],FOREARM[s]:['Forearm_'+s],PALM[s]:['Hand_'+s],THIGH[s]:['Thigh_'+s],SHIN[s]:['Shin_'+s],FOOT[s]:['Foot_'+s]})
        for name,marks in FINGERS.items():
            for j in range(4): of[marks[i]+j]=[name+'%d_'%min(3,j+1)+s]
    return of
def weights(d,joints):
    """Shares of every joint for every base point."""
    p=d['p0']; n=len(p); names=[j[0] for j in joints]; lines=bones(joints,d); of=allowed(d); face,v,area=corners(d)
    lt=d['lt0']; start=np.r_[0,np.cumsum(lt)[:-1]]; lv=d['lv0']
    t=np.concatenate([np.stack([lv[start],lv[start+1],lv[start+2]],1),np.stack([lv[start],lv[start+2],lv[start+3*(lt==4)]],1)[lt==4]])
    # Cotangent weights and areas of the base body.
    a,b,c=p[t[:,0]],p[t[:,1]],p[t[:,2]]; full=np.linalg.norm(np.cross(b-a,c-a),axis=1); mass=sum(np.bincount(t[:,k],full/6,n) for k in range(3))
    I=[];J=[];W=[]
    for k in range(3):
        i,j,o=t[:,k],t[:,(k+1)%3],t[:,(k+2)%3]; cot=((p[i]-p[o])*(p[j]-p[o])).sum(1)/np.maximum(1e-12,full); I+=[i,j]; J+=[j,i]; W+=[cot/2,cot/2]
    I,J,W=np.concatenate(I),np.concatenate(J),np.maximum(np.concatenate(W),1e-4); diag=np.bincount(I,W,n)
    # The nearest bone that may warm a point, and how strongly it does.
    near=np.full(n,1e9); best=np.zeros(n,int); legs={25+i for i in range(39)}
    may=[set() for _ in range(n)]
    for x,k in zip(v,area):
        k=int(k)
        if k in of: may[x].update(of[k])
        elif k in legs: may[x].add('Toe_'+('L' if p[x,0]>0 else 'R'))
        else: may[x].update(('Head','Neck'))
    for name,q in lines.items():
        ok=np.array([name in m for m in may]); i=np.where(ok)[0]; d_=np.full(len(i),1e9)
        for a,b in zip(q[:-1],q[1:]):
            s=np.clip(((p[i]-a)@(b-a))/max(1e-12,(b-a)@(b-a)),0,1); d_=np.minimum(d_,np.linalg.norm(p[i]-a-s[:,None]*(b-a),axis=1))
        win=d_<near[i]; near[i[win]]=d_[win]; best[i[win]]=names.index(name)
    heat=mass/np.maximum(.004,near)**2; rhs=np.zeros((n,len(names))); rhs[np.arange(n),best]=heat; inv=1/(diag+heat)
    def A(x):
        y=(diag+heat)[:,None]*x
        for col in range(x.shape[1]): y[:,col]-=np.bincount(I,W*x[J,col],n)
        return y
    use=np.unique(best); w=np.zeros((n,len(names)))
    try:
        from scipy.sparse import coo_matrix,diags
        from scipy.sparse.linalg import splu
        x=splu((diags(diag+heat)-coo_matrix((W,(I,J)),(n,n))).tocsc()).solve(rhs[:,use])
    except ImportError:
        x=rhs[:,use]*inv[:,None]; r=rhs[:,use]-A(x); z=r*inv[:,None]; q=z.copy(); rz=(r*z).sum(0)
        for _ in range(400):
            Aq=A(q); al=rz/np.maximum(1e-30,(q*Aq).sum(0)); x+=al*q; r-=al*Aq
            if np.abs(r).max()<1e-9: break
            z=r*inv[:,None]; new=(r*z).sum(0); q=z+new/np.maximum(1e-30,rz)*q; rz=new
    w[:,use]=np.clip(x,0,1); return w/w.sum(1,keepdims=True)
def cells(N):
    """The order of the small faces in a base face: the inner ones row by row, then once around."""
    inner=[(i,j) for j in range(1,N-1) for i in range(1,N-1)]; e=N-1
    return np.array(inner+[(i,0) for i in range(N)]+[(e,j) for j in range(1,N)]+[(i,e) for i in range(N-2,-1,-1)]+[(0,j) for j in range(N-2,0,-1)])
def lift(d,level,value):
    """Carries values of the base points to the points of a finer level."""
    N=2**level; lt=d['lt0']; f=d['lv%d'%level].reshape(-1,4); first=np.r_[0,np.cumsum(lt)[:-1]]*4**(level-1); start=np.r_[0,np.cumsum(lt)[:-1]]; lv=d['lv0']
    m=len(d['p%d'%level]); out=np.zeros((m,value.shape[1]),'f4'); seen=np.zeros(m,bool); out[:len(value)]=value; seen[:len(value)]=True
    quad=np.where(lt==4)[0]; C=value[np.stack([lv[start[quad]+k] for k in range(4)],1)]
    for k,(i,j) in enumerate(cells(N)):
        for c,(a,b) in enumerate([(0,0),(1,0),(1,1),(0,1)]):
            u=(i+a)/N; v=(j+b)/N; at=f[first[quad]+k,c]; new=~seen[at]
            if not new.any(): continue
            g=np.where(new)[0]; out[at[g]]=(1-u)*(1-v)*C[g,0]+u*(1-v)*C[g,1]+u*v*C[g,2]+(1-u)*v*C[g,3]; seen[at[g]]=True
    # The few triangles: take the nearest base point of the face.
    for g in np.where(lt==3)[0]:
        q=np.unique(f[first[g]:first[g]+3*4**(level-1)]); q=q[~seen[q]]; c=lv[start[g]:start[g]+3]
        for x in q:
            w=1/np.maximum(1e-6,np.linalg.norm(d['p0'][c]-d['p%d'%level][x],axis=1))**2; out[x]=(w[:,None]*value[c]).sum(0)/w.sum(); seen[x]=True
    return out
def halved(d):
    """The body with four small faces in every base face, and the base face of each."""
    N=4; lt=d['lt0']; f=d['lv2'].reshape(-1,4); first=np.r_[0,np.cumsum(lt)[:-1]]*4; quad=np.where(lt==4)[0]; G=np.zeros((len(quad),N+1,N+1),int)
    for k,(i,j) in enumerate(cells(N)):
        for c,(a,b) in enumerate([(0,0),(1,0),(1,1),(0,1)]): G[:,i+a,j+b]=f[first[quad]+k,c]
    q=[np.stack([G[:,i,j],G[:,i+2,j],G[:,i+2,j+2],G[:,i,j+2]],1) for i in (0,2) for j in (0,2)]; own=[quad]*4
    for g in np.where(lt==3)[0]: q.append(f[first[g]:first[g]+12]); own.append(np.full(12,g))
    return np.concatenate(q),np.concatenate(own)
def strongest(w,keep=8):
    """The strongest joints of every point, and their shares. All of them lose what the
    first joint left out has. So a joint stands at zero when another takes its place,
    and the skin cannot tear between two neighbours. test/people.js measures it."""
    j=np.argsort(-w,axis=1)[:,:keep+1]; x=np.take_along_axis(w,j,1); y=np.maximum(0,x[:,:keep]-x[:,keep:]); none=y.sum(1)<1e-9; y[none]=x[none,:keep]
    return j[:,:keep],y/y.sum(1,keepdims=True)
def twist(w,p,joints):
    """The lower half of a forearm turns with the hand."""
    names=[j[0] for j in joints]; at={n:x for n,_,x in joints}; w=w.copy()
    for s in 'LR':
        a,b=at['Forearm_'+s],at['Hand_'+s]; t=np.clip(((p-a)@(b-a))/((b-a)@(b-a)),0,1); u=np.clip((t-.2)/.62,0,1); u=u*u*(3-2*u)
        f=w[:,names.index('Forearm_'+s)]; w[:,names.index('ForearmTwist_'+s)]=f*u; w[:,names.index('Forearm_'+s)]=f*(1-u)
    return w
