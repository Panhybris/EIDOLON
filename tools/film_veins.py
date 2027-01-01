"""Veins under the skin of a film person's hands and arms.

Where they run follows the usual anatomy: three dorsal metacarpal veins come from the
webs between the fingers and join in an uneven arch on the back of the hand. From its
thumb side the cephalic vein goes up the forearm, from the side of the little finger
the basilic vein. A middle vein runs on the inner side, and a slanting one joins both
below the elbow. No two arms have the same veins, so every point is moved a little by
its own luck. Places are in the mesh's own axes, z up, in metres.
"""
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree

def unit(v): return v/np.maximum(1e-12,np.linalg.norm(v,axis=-1,keepdims=True))
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)

# For each person: their own luck, and how far the fullest vein lifts the skin, in metres.
SEED=dict(male=11,female=41); LIFT=dict(male=.0009,female=.00045)
# On the back of the hand: how far from the wrist to the knuckles, and across, from the
# index knuckle (-1) to that of the little finger (1). Last: how full, how wide in mm.
HAND=[
    ('index side',[(1.06,-1.22),(.80,-1.20),(.55,-1.10),(.34,-1.02)],.50,1.7),
    ('web 1 a',[(1.04,-.86),(.97,-.74),(.86,-.63)],.40,1.5),('web 1 b',[(1.03,-.46),(.96,-.55),(.86,-.63)],.34,1.5),
    ('web 1',[(.86,-.63),(.74,-.57),(.58,-.62),(.44,-.74),(.34,-.98)],.72,1.9),
    ('web 2 a',[(1.05,-.18),(.98,-.07),(.88,.02)],.38,1.5),('web 2 b',[(1.04,.22),(.97,.11),(.88,.02)],.34,1.5),
    ('web 2',[(.88,.02),(.76,.08),(.60,-.02),(.46,-.12)],.66,1.8),
    ('web 3 a',[(1.03,.46),(.96,.56),(.85,.64)],.44,1.5),('web 3 b',[(1.01,.88),(.95,.76),(.85,.64)],.40,1.5),
    # The fullest one most often lies between the ring and the little finger.
    ('web 3',[(.85,.64),(.72,.58),(.58,.66),(.44,.60),(.30,.72)],1.,2.1),
    ('arch',[(.44,-.74),(.40,-.40),(.46,-.12),(.55,.22),(.44,.60)],.78,1.9),
    ('middle',[(.46,-.12),(.30,.06),(.14,.02),(-.02,.16)],.50,1.8)]
# Around the forearm: how far from wrist (0) to elbow (1), and the angle from its back (0)
# over the side of the thumb (90) to its inner side (180). Above 1 it is the upper arm.
# They lie deeper than on the hand, so they look wider and softer.
ARM=[
    ('cephalic',[('h',.34,-1.0),('h',.10,-1.06),(.08,72),(.22,92),(.40,104),(.58,122),(.78,140),(.95,146),(1.10,140),(1.35,128),(1.60,120)],.72,3.2),
    ('basilic',[('h',.30,.72),('h',.08,.90),(.08,-50),(.25,-66),(.45,-88),(.65,-108),(.85,-132),(1.02,-142),(1.25,-140)],.56,3.1),
    ('inner',[(.10,186),(.28,176),(.48,186),(.68,178),(.84,190),(.97,206)],.38,2.8),
    ('slant',[(.74,137),(.84,154),(.93,178),(1.02,206),(1.08,218)],.62,3.1),
    ('back',[('h',.02,.16),(.10,14),(.26,34),(.42,62),(.56,92),(.64,128)],.42,2.7),
    ('link',[(.30,97),(.40,128),(.50,158),(.56,184)],.30,2.5)]

class Arm:
    """The frame of one arm: its two lines, and which way back and thumb side are."""
    def __init__(a,v,m,at,s,palm):
        a.v,a.m=v,m; a.wrist,a.elbow,a.shoulder=at['Hand_'+s],at['Forearm_'+s],at['UpperArm_'+s]
        knuckles=np.array([at[x+'1_'+s] for x in ('Index','Middle','Ring','Little')]); mid=knuckles.mean(0)
        a.ahead=unit(mid-a.wrist); a.long=np.linalg.norm(mid-a.wrist); up=-palm; a.up=unit(up-a.ahead*(up@a.ahead))
        across=knuckles[3]-knuckles[0]; across=across-a.ahead*(across@a.ahead)-a.up*(across@a.up); a.half=np.linalg.norm(across)/2; a.across=unit(across)
        fore=unit(a.wrist-a.elbow); upper=unit(a.elbow-a.shoulder)
        # The elbow bends toward its inner side. The thumb side is the outer one.
        inner=unit(fore-upper*(fore@upper)); side=np.cross(upper,inner); out=np.array([np.sign(a.elbow[0]),0,0.]); side=side*(np.sign(side@out) or 1)
        a.frames=[(a.up,-a.across),(-inner,side)]
        flat=v-a.wrist; a.back=np.where((m@a.up>.25)&(flat@a.ahead>-.03))[0]; a.plane=cKDTree(np.c_[flat[a.back]@a.ahead,flat[a.back]@a.across])
        a.t,a.angle,a.r=a.around(v); a.skin=cKDTree(np.c_[a.t*.25,np.cos(np.radians(a.angle))*.045,np.sin(np.radians(a.angle))*.045])
    def line(a,t):
        t=np.asarray(t,float)[...,None]; low=a.wrist+(a.elbow-a.wrist)*np.minimum(t,1); return low+(a.shoulder-a.elbow)*np.maximum(t-1,0)
    def axes(a,t):
        k=smooth(0,1,np.asarray(t,float))[...,None]; x=np.where(np.asarray(t,float)[...,None]<1,unit(a.elbow-a.wrist),unit(a.shoulder-a.elbow))
        b=(1-k)*a.frames[0][0]+k*a.frames[1][0]; b=unit(b-x*(b*x).sum(-1,keepdims=True)); c=(1-k)*a.frames[0][1]+k*a.frames[1][1]; c=c-x*(c*x).sum(-1,keepdims=True); return b,unit(c-b*(b*c).sum(-1,keepdims=True))
    def around(a,p):
        f=a.elbow-a.wrist; t=((p-a.wrist)@f)/(f@f); g=a.shoulder-a.elbow; u=((p-a.elbow)@g)/(g@g); t=np.where(t<1,t,1+np.maximum(0,u)); b,c=a.axes(t); d=p-a.line(t)
        return t,np.degrees(np.arctan2((d*c).sum(-1),(d*b).sum(-1))),np.linalg.norm(d,axis=-1)
    def place(a,q):
        """Points of a path on the skin."""
        out=np.zeros((len(q),3))
        for k,x in enumerate(q):
            if x[0]=='h':
                g=np.array([x[1]*a.long,x[2]*a.half]); d,i=a.plane.query(g,8); w=1/(d+.001)**2; w/=w.sum(); flat=a.v[a.back[i]]-a.wrist
                out[k]=a.wrist+a.ahead*g[0]+a.across*g[1]+a.up*(w@(flat@a.up))
            else:
                t,g=x; r=np.radians(g); d,i=a.skin.query([t*.25,np.cos(r)*.045,np.sin(r)*.045],8); w=1/(d+.001)**2; w/=w.sum(); b,c=a.axes(t); out[k]=a.line(t)+(b*np.cos(r)+c*np.sin(r))*(w@a.r[i])
        return out

def veins(v,m,at,s,palm,seed):
    """How much of a vein lies under each point of the skin, 0 to 1."""
    rnd=np.random.default_rng(seed); a=Arm(v,m,at,s,palm); skin=cKDTree(v); full=np.zeros(len(v)); moved={}
    def nudge(x):
        # Veins that meet must meet again after they were moved.
        if x not in moved: moved[x]=(('h',x[1]+.035*rnd.normal(),x[2]+.075*rnd.normal()) if x[0]=='h' else (x[0]+.012*rnd.normal(),x[1]+7*rnd.normal()))
        return moved[x]
    for name,path,strength,wide in [(n,[('h',*x) for x in p],g,w) for n,p,g,w in HAND]+ARM:
        luck=rnd.uniform(.72,1.12)
        # Small links are missing in some arms.
        if name in ('link','web 1 b','web 2 b','index side') and rnd.random()<.3: continue
        p=a.place([nudge(x) for x in path]); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; n=max(8,int(d[-1]/.0005)); u=np.linspace(0,d[-1],n); q=CubicSpline(d,p)(u)
        # It wanders a little, and lies on the skin again afterwards.
        w=sum(rnd.normal()*np.sin(u/l*6.283+rnd.uniform(0,6.283)) for l in ((.021,.034,.055) if name in [x[0] for x in HAND] else (.055,.08,.12)))*.0007*np.sin(np.pi*np.linspace(0,1,n)); near=skin.query(q)[1]; side=unit(np.cross(np.gradient(q,axis=0),m[near])); q=q+side*w[:,None]
        k=skin.query(q,6); c=1/(k[0]+.0008)**2; c/=c.sum(1,keepdims=True); off=((v[k[1]]-q[:,None])*m[k[1]]).sum(2); q=q+m[k[1][:,0]]*(c*off).sum(1)[:,None]
        # It sinks and rises on its way.
        deep=np.clip(.80+.30*np.sin(u/.047*6.283+rnd.uniform(0,6.283))*rnd.uniform(.3,1)+.14*np.sin(u/.019*6.283+rnd.uniform(0,6.283)),.25,1.1)
        ends=np.ones(n)
        if name in ('web 1 a','web 1 b','web 2 a','web 2 b','web 3 a','web 3 b','index side'): ends=smooth(0,.6,u/u[-1])
        if name in ('cephalic','basilic'): ends=1-smooth(.68,.98,u/u[-1])
        if name in ('inner','link','back','middle'): ends=smooth(0,.2,u/u[-1])*(1-.5*smooth(.8,1,u/u[-1]))
        if name=='slant': ends=1-smooth(.75,1,u/u[-1])
        e,i=cKDTree(q).query(v,distance_upper_bound=.010); hit=np.isfinite(e); g=np.zeros(len(v)); g[hit]=strength*luck*(deep*ends)[i[hit]]*np.exp(-(e[hit]/(wide*.001))**2)
        full=np.maximum(full,g)
    return np.clip(full,0,1)
