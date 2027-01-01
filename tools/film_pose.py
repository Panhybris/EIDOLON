"""How a film person stands: weight on one leg, arms hanging, fingers at ease.

Writes a clip "stand" that runs on and on. The feet stay where they are; hips,
knees and spine follow from that. Angles come from how people stand when nobody
tells them to (the contrapposto that sculptors use), not from a recording.
"""
import math
import numpy as np

def turn(axis,deg):
    a=np.asarray(axis,float); a=a/np.linalg.norm(a); r=math.radians(deg); K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]); return np.eye(3)+math.sin(r)*K+(1-math.cos(r))*K@K
def unit(v): return v/max(1e-12,np.linalg.norm(v))
def frame(along,side):
    """A turn whose first axis runs along, the second as near to side as can be."""
    x=unit(along); y=unit(side-x*(side@x)); return np.stack([x,y,np.cross(x,y)],1)
def quat(m):
    q=np.zeros(4); t=np.trace(m)
    if t>0: s=math.sqrt(t+1)*2; q[:]=[(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s,s/4]
    else:
        i=int(np.argmax(np.diag(m))); j,k=(i+1)%3,(i+2)%3; s=math.sqrt(max(1e-12,1+m[i,i]-m[j,j]-m[k,k]))*2; q[i]=s/4; q[j]=(m[j,i]+m[i,j])/s; q[k]=(m[k,i]+m[i,k])/s; q[3]=(m[k,j]-m[j,k])/s
    return q/np.linalg.norm(q)
def leg(hip,ankle,a,b,ahead):
    """Where the knee is, for a thigh and a shin of these lengths."""
    d=ankle-hip; l=min(np.linalg.norm(d),(a+b)*.9995); u=unit(d); x=(a*a-b*b+l*l)/(2*l); h=math.sqrt(max(0,a*a-x*x)); f=unit(ahead-u*(ahead@u)); return hip+u*x+f*h
def smooth(x): x=min(1,max(0,x)); return x*x*x*(10+x*(6*x-15))

class Body:
    """The joints in film axes, with places in metres."""
    def __init__(s,joints,flank=None,carry=5.):
        """flank: heights and how far hips and clothes reach to the side there. carry: how
        far the forearms lean outward from the elbow, more for wide hips."""
        from film_person import gl
        s.flank=flank; s.carry=carry
        s.names=[j[0] for j in joints]; s.up={j[0]:j[1] for j in joints}; s.at={n:gl(x) for n,_,x in joints}
    def where(s,n,world,move):
        """The place of a joint when its parents stand like this."""
        chain=[n]
        while s.up[chain[-1]]: chain.append(s.up[chain[-1]])
        p=s.at[chain[-1]]+move; R=world.get(chain[-1],np.eye(3))
        for a,b in zip(chain[::-1][:-1],chain[::-1][1:]): p=p+R@(s.at[b]-s.at[a]); R=world.get(b,R)
        return p
    def write(s,world,move):
        """Turns in the room for some joints; the others keep to their parents."""
        out={}; R={}
        for n in s.names:
            p=s.up[n]; P=R[p] if p else np.eye(3); R[n]=world[n] if n in world else P; out[n]=quat(P.T@R[n])
        return out,move
def pose(b,lean,drift,breath=0.):
    """One moment. lean: -1 all weight on the right leg, 1 on the left. drift: small
    sway to the side and to the front, in metres."""
    at=b.at; W={}; foot={}; rest={}
    wide=.115
    hip=at['Hips'].copy(); side=.030*lean; free=dict(L=max(0,-lean),R=max(0,lean))
    roll=3.6*lean; yaw=2.5*lean; H=turn([0,1,0],yaw)@turn([0,0,1],roll)@turn([1,0,0],1.5); W['Hips']=H
    for s,k in (('L',1),('R',-1)):
        a0=at['Foot_'+s]; t0=at['Toe_'+s]; f0=(t0-a0)*[1,0,1]; out0=math.degrees(math.atan2(f0[0]*k,f0[2])); out=8+9*free[s]
        F=turn([0,1,0],k*(out-out0)); W['Foot_'+s]=F; foot[s]=np.array([k*(wide+.022*free[s]),a0[1],at['Hips'][2]-.050+.050*free[s]]); rest[s]=f0
    # The hips are as high as the standing leg allows with its knee nearly locked.
    shift=np.array([side+drift[0],0,drift[1]-.004])
    def places(y): return {s:hip+shift+[0,y,0]+H@(at['Thigh_'+s]-hip) for s in 'LR'}
    length={s:(np.linalg.norm(at['Shin_'+s]-at['Thigh_'+s]),np.linalg.norm(at['Foot_'+s]-at['Shin_'+s])) for s in 'LR'}
    lo,hi=-.10,.10
    for _ in range(40):
        y=(lo+hi)/2; h=places(y); far=max(np.linalg.norm(foot[s]-h[s])/(sum(length[s])*(.9975 if free[s]<.5 else .999)) for s in 'LR')
        if far>1: hi=y
        else: lo=y
    move=shift+[0,lo,0]; h=places(lo)
    for s,k in (('L',1),('R',-1)):
        a,c=length[s]; ahead=W['Foot_'+s]@unit(rest[s]); ahead=unit(ahead+[0,.0,0]); knee=leg(h[s],foot[s],a,c,ahead); hinge0=np.cross([0,1,0],unit(rest[s])); hinge=np.cross([0,1,0],ahead)
        W['Thigh_'+s]=frame(knee-h[s],hinge)@frame(at['Shin_'+s]-at['Thigh_'+s],hinge0).T; W['Shin_'+s]=frame(foot[s]-knee,hinge)@frame(at['Foot_'+s]-at['Shin_'+s],hinge0).T; W['Toe_'+s]=W['Foot_'+s]
    # The spine brings the shoulders back over the feet, tilted the other way.
    W['Spine']=turn([0,1,0],.4*yaw)@turn([0,0,1],.30*roll)@turn([1,0,0],.5); W['Chest']=turn([0,1,0],-.3*yaw)@turn([0,0,1],-1.9*lean)@turn([1,0,0],-1.0-.6*breath)
    W['Neck']=turn([0,0,1],-.5*lean)@turn([1,0,0],1.5); W['Head']=turn([0,0,1],.6*lean)
    for s,k in (('L',1),('R',-1)):
        # Arms hang a little forward and off the body, elbows soft, palms to the thighs.
        sh,el,wr=(at[n+s] for n in ('UpperArm_','Forearm_','Hand_')); d0=unit(el-sh); own=unit(wr-el); C=W['Chest']
        hinge0=unit(np.cross(d0,own)); hinge=unit(np.array([-1.,-.0,-k*.16])); hinge*=np.sign(hinge@hinge0) or 1; flex=17+4*free[s]; from_=b.where('UpperArm_'+s,W,move)
        def hang(out):
            d=unit(np.array([k*math.sin(math.radians(out)),-math.cos(math.radians(out)),-.045+.02*free[s]])); fore=turn(hinge-d*(hinge@d),flex)@d
            if fore[2]<d[2]: fore=turn(hinge-d*(hinge@d),-flex)@d
            return d,unit(fore+np.array([k*math.tan(math.radians(b.carry)),0,0]))
        def room(out):
            """How far the arm stays clear of hips and clothes."""
            if b.flank is None: return 1.
            d,fore=hang(out); e=from_+d*np.linalg.norm(el-sh); l=np.linalg.norm(wr-el); least=1.
            for t,r in ((.15,.040),(.45,.037),(.75,.028),(1.,.024),(1.25,.021),(1.5,.018)):
                p=e+fore*l*t; side_=(hip+move)[0]-(p[1]-hip[1]-move[1])*math.sin(math.radians(roll))+k*np.interp(p[1],*b.flank); least=min(least,(p[0]-side_)*k-r)
            return least
        lo_,hi_=4.2+1.2*free[s],17.
        if room(lo_)<0:
            for _ in range(24):
                m=(lo_+hi_)/2
                if room(m)<0: lo_=m
                else: hi_=m
        d,fore=hang(lo_); U=frame(d,hinge)@frame(d0,hinge0).T; W['UpperArm_'+s]=U
        E=frame(fore,hinge)@frame(own,hinge0).T; W['Forearm_'+s]=E
        # Turn the palm to the thigh: the line across the knuckles should run forward.
        across=unit(at['Index1_'+s]-at['Little1_'+s]); now=E@across; now=unit(now-fore*(now@fore)); want=unit(np.array([-k*.30,0,1.])); want=unit(want-fore*(want@fore)); ang=math.degrees(math.atan2(np.cross(now,want)@fore,now@want)); ang=max(-70,min(70,ang))
        W['ForearmTwist_'+s]=turn(fore,.55*ang)@E; hand=turn(fore,ang)@E; palm0=None
        W['Hand_'+s]=turn(hand@across,0)@hand
        mid=unit(at['Middle1_'+s]-wr); P=np.cross(across,mid); tips=sum(at[x+'3_'+s]-at[x+'1_'+s] for x in ('Index','Middle','Ring','Little')); P=unit(P); P=P*(1 if P@unit(tips)>0 else -1)
        mid1=unit(mid-P*(mid@P))
        for x,curl in dict(Index=(15,6,4),Middle=(18,8,5),Ring=(20,10,6),Little=(21,11,7),Thumb=(4,8,9)).items():
            R=W['Hand_'+s]
            if x=='Thumb':
                # The thumb rests beside the first finger.
                t1=unit(at['Thumb2_'+s]-at['Thumb1_'+s]); R=R@turn(np.cross(t1,unit(mid+.25*P-.15*across)),25)
            else:
                # Fingers at rest lie nearly side by side.
                l1=unit(at[x+'2_'+s]-at[x+'1_'+s]); l1=unit(l1-P*(l1@P)); R=R@turn(P,.62*math.degrees(math.atan2(np.cross(l1,mid1)@P,l1@mid1)))
            d1=unit(at[x+'2_'+s]-at[x+'1_'+s]); axis=np.cross(d1,P); axis=unit(axis) if np.linalg.norm(axis)>1e-3 else across
            for j,deg in enumerate(curl,1): R=R@turn(axis,deg*1.); W[x+'%d_'%j+s]=R
    return b.write(W,move)
def stand(glb,doc,joints,flank=None,carry=5.,seconds=16,hertz=12):
    """Adds the clip: a slow change of the standing leg, and a sway that never stops."""
    b=Body(joints,flank,carry); n=seconds*hertz; times=np.arange(n+1)/hertz; rows={k:[] for k in b.names}; moves=[]
    for t in times:
        u=t/seconds; lean=-.92+1.75*(smooth((t-6.2)/1.9)-smooth((t-13.4)/1.9))+.05*math.sin(2*math.pi*3*u+1); w=2*math.pi*u
        drift=(.0035*math.sin(2*w+.4)+.002*math.sin(5*w+1.1),.0045*math.sin(3*w+2)+.0022*math.sin(7*w)); q,m=pose(b,lean,drift)
        for k in b.names:
            if rows[k] and rows[k][-1]@q[k]<0: q[k]=-q[k]
            rows[k].append(q[k])
        moves.append(b.at['Hips']+m)
    clock=glb.put(times.astype('<f4'),'SCALAR',5126); glb.accessors[clock].update(min=[0.],max=[float(seconds)]); samplers=[]; channels=[]
    def add(node,path,a,kind): samplers.append(dict(input=clock,output=glb.put(np.ascontiguousarray(a,'<f4'),kind,5126),interpolation='LINEAR')); channels.append(dict(sampler=len(samplers)-1,target=dict(node=node,path=path)))
    add(0,'translation',np.array(moves),'VEC3')
    for i,k in enumerate(b.names):
        if not k.startswith('Eye'): add(i,'rotation',np.array(rows[k]),'VEC4')
    doc.setdefault('animations',[]).append(dict(name='stand',samplers=samplers,channels=channels))
