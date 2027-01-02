"""The build of a film person: how they hold themselves, and how long and wide each part is.

The base body keeps its net of points, its marked areas and its weights. Only places change,
so every walk, grip and expression made for one body also moves the next. Bones come first
and flesh follows them, as in a real body: each joint is turned, each bone made longer or
shorter, each part wider or thinner, and the skin goes along by the same weights that move it
in a film. Joints, skin, eyes and the hidden body under the clothes stay one.

What a description may say under "body":
  "posture": {"neck": 18, "chest": 4}   degrees the neck and the chest come back. The head stays level
  "long":    {"legs": 1.05, "arms": .97, "trunk": 1, "neck": 1}        bones, as shares of the base
  "wide":    {"shoulders": 1.1, "hips": .95, "chest": 1, "waist": 1}   the trunk, to the side
  "thick":   {"chest": 1, "waist": 1.2, "hips": 1}                     the trunk, to the front and back
  "round":   {"thighs": 1, "calves": 1, "upper_arms": 1, "forearms": 1, "neck": 1}
  "head": 1, "hands": 1, "feet": 1                                     whole parts
"""
import math
import numpy as np
import film_body as B
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def about(x,degrees): a=math.radians(degrees); c,s=math.cos(a),math.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
LEGS=('Thigh','Shin'); ARMS=('UpperArm','Forearm','ForearmTwist'); TRUNK=('Hips','Spine','Chest')
def plan(want,joints):
    """For every joint: how it is turned, and how its bone and its flesh grow."""
    of=lambda part,k,d=1.:float(want.get(part,{}).get(k,d)) if isinstance(want.get(part,{}),dict) else d
    at={n:x for n,_,x in joints}; parent={n:p for n,p,_ in joints}; child={}; out={}
    for n,p,_ in joints: child.setdefault(p,[]).append(n)
    turn={'Chest':-of('posture','chest',0.),'Neck':-of('posture','neck',0.)}; turn['Head']=-sum(turn.values())
    for n,p,x in joints:
        base=n.rsplit('_',1)[0] if n[-2:] in ('_L','_R') else n; grow=np.eye(3); long=1.
        if base in LEGS+ARMS:
            long=of('long','legs' if base in LEGS else 'arms'); g=of('round',dict(Thigh='thighs',Shin='calves',UpperArm='upper_arms').get(base,'forearms')); end=at[{'Thigh':'Shin','Shin':'Foot','UpperArm':'Forearm','Forearm':'Hand','ForearmTwist':'Hand'}[base]+n[-2:]]; u=(end-x)/max(1e-9,np.linalg.norm(end-x)); grow=g*np.eye(3)+(long-g)*np.outer(u,u)
        elif base in TRUNK:
            w=dict(Hips='hips',Spine='waist',Chest='chest')[base]; grow=np.diag([of('wide',w),of('thick',w),of('long','trunk')])
        elif base=='Neck': grow=np.diag([of('round','neck')]*2+[of('long','neck')])
        elif base in ('Head','Eye'): grow=np.eye(3)*float(want.get('head',1))
        elif base in ('Foot','Toe'): grow=np.eye(3)*float(want.get('feet',1))
        else: grow=np.eye(3)*float(want.get('hands',1))
        out[n]=(about('x',turn.get(n,0.)),grow)
    return out
def shape(d,M,want,shoulders):
    """Changes the places in d. Keeps the old ones as o0, o2, o3, for everything that is
    measured on the base body. Returns where a place on the head of the base body is now."""
    joints=d.get('joints') or B.skeleton(d); names=[j[0] for j in joints]; base=d['weights'] if 'weights' in d else B.weights(d,joints); dz=M['eye']-1573.7 if M['eye']>100 else 0; P=plan(want,joints); at={n:x for n,_,x in joints}; new={}; turned={}
    wide=float(want.get('wide',{}).get('shoulders',1))
    for n,p,x in joints:
        # A joint sits on its parent's bone, which may be longer, wider or turned.
        if p is None: new[n]=x.copy(); turned[n]=P[n][0]; continue
        off=x-at[p]; grow=P[p][1]
        if n.startswith('UpperArm'): off=off*[wide/max(1e-6,grow[0,0]),1,1]
        new[n]=new[p]+turned[p]@grow@off; turned[n]=turned[p]@P[n][0]
    for level in (0,2,3):
        p=d['p%d'%level].astype('f8'); w=base if level==0 else B.lift(d,level,base); w=shoulders(p,w,names); q=np.zeros_like(p)
        for k,n in enumerate(names):
            use=w[:,k]>1e-7
            if use.any(): q[use]+=w[use,k:k+1]*(new[n]+(p[use]-at[n])@(turned[n]@P[n][1]).T)
        d['o%d'%level]=p; d['p%d'%level]=q
    for s in 'LR': d['eye'+s]=new['Eye_'+s].copy()
    # The soles stay on the ground.
    low=d['p0'][:,2].min()-d['o0'][:,2].min()
    for level in (0,2,3): d['p%d'%level][:,2]-=low
    for s in 'LR': d['eye'+s][2]-=low
    d['joints']=[(n,p,new[n]-[0,0,low]) for n,p,_ in joints]; d['weights']=base; big=P['Head'][1][0,0]
    # What is measured on the head of the base body, such as a traced face, goes along with this.
    to=new['Head']-[0,0,low]; d['head']=(to-at['Head']*big,big); return lambda v:(v-at['Head'])*big+to
