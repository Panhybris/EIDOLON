"""Makes flat movements from EIDOLON's own motion, for drawn figures with bones.

    node tools/motion.js examples/motion_take.eid film/out/take 15 120
    python tools/flat_moves.py film/out/take/poses.jsonl film/tools/moves.json

A movement is what a camera at the side sees: the angle of every bone, 24 times a second.
"walk", "run" and "stand" follow the textbooks of human gait. "stride" and "dash" are the
steps of EIDOLON's own solid people, cut to one exact round, so they go on without a seam. The angles are
degrees from straight down, forward counted plus, so they fit any figure.
"""
import json,math,sys
import numpy as np
BONES=dict(hips=(0,1),chest=(1,3),head=(4,5),thighN=(6,7),shinN=(7,8),armN=(9,10),foreN=(10,11),thighF=(30,31),shinF=(31,32),armF=(33,34),foreF=(34,35)); FEET=dict(footN=8,footF=32); HANDS=dict(handN=11,handF=35)
def spin(q,v): u=np.array(q[:3]); return v+2*np.cross(u,np.cross(u,v)+q[3]*np.array(v))
def read(path):
    rows=[]; head=None
    for line in open(path):
        d=json.loads(line)
        if head is None: head=d; continue
        rows.append(d)
    return head,rows
def angles(d):
    J=d['joints']; at=lambda i:np.array(J[i][:3]); down=lambda v:math.degrees(math.atan2(v[2],-v[1])); a={k:down(at(j)-at(i)) for k,(i,j) in BONES.items()}
    # Hips, chest and head point up, so their angle is counted from straight up.
    for k in ('hips','chest'): v=at(BONES[k][1])-at(BONES[k][0]); a[k]=math.degrees(math.atan2(v[2],v[1]))
    v=spin(J[4][3:7],np.array([0,1.,0])); a['head']=math.degrees(math.atan2(v[2],v[1]))
    for k,i in FEET.items(): a[k]=down(spin(J[i][3:7],np.array([0,-.35,1.])/math.hypot(.35,1)))
    for k,i in HANDS.items(): a[k]=down(spin(J[i][3:7],np.array([0,-1.,0])))
    return a
def gait():
    """Walking, running and standing as textbooks of human movement describe them: the angles of
    hip, knee and foot over one round of a leg (after Winter 1991, Perry 1992 and Novacheck 1998,
    read off as round numbers). The other leg is half a round behind. Arms swing against the legs."""
    from scipy.interpolate import CubicSpline
    def ring(pairs): x,y=np.array(pairs,float).T; return CubicSpline(np.r_[x,100.],np.r_[y,y[0]],bc_type='periodic')
    G=dict(
      walk=dict(seconds=1.04,hip=ring([(0,22),(10,20),(20,13),(30,5),(40,-3),(50,-8),(56,-7),(62,-1),(70,11),(80,21),(90,25)]),knee=ring([(0,3),(7,10),(14,15),(25,9),(35,6),(43,11),(50,24),(57,38),(63,50),(71,60),(78,54),(86,31),(94,8)]),
        foot=lambda x:np.interp(x%100,[0,3,7,38,44,50,57,62,68,76,84,92,97,100],[16,10,0,0,-3,-10,-30,-46,-46,-26,-4,11,16,16]),on=(0,62),arm=lambda p:-2-19*np.cos(2*np.pi*p),elbow=lambda p:15+9*(1-np.cos(2*np.pi*(p-.03)))/2,lean=lambda p:2.2+.9*np.cos(4*np.pi*p+.6),head=lambda p:.6-.8*np.cos(4*np.pi*p+.3)),
      run=dict(seconds=.66,hip=ring([(0,34),(10,26),(20,10),(30,-8),(37,-16),(45,-12),(55,8),(65,30),(75,45),(85,46),(93,40)]),knee=ring([(0,18),(8,34),(15,42),(24,32),(33,19),(40,26),(50,60),(60,92),(68,96),(77,74),(87,38),(95,17)]),
        foot=lambda x:np.interp(x%100,[0,5,20,28,35,42,55,65,78,88,95,100],[9,0,0,-18,-46,-68,-80,-62,-22,0,10,9]),on=(0,36),arm=lambda p:-6-33*np.cos(2*np.pi*p),elbow=lambda p:86-10*np.cos(2*np.pi*p),lean=lambda p:9+1.2*np.cos(4*np.pi*p+.4),head=lambda p:2.-1.*np.cos(4*np.pi*p)))
    out={}
    for name,g in G.items():
        n=int(round(g['seconds']*48)); rows=[]; ground=[]
        for i in range(n):
            p=i/n; r={}
            for s,o in (('N',0.),('F',.5)):
                x=((p+o)%1)*100; r['thigh'+s]=float(g['hip'](x)); r['shin'+s]=float(g['hip'](x)-max(0,g['knee'](x))); r['foot'+s]=70.7+float(g['foot'](x)); a=float(g['arm'](p+o)); r['arm'+s]=a; r['fore'+s]=a+float(g['elbow'](p+o)); r['hand'+s]=r['fore'+s]+4
            r['hips']=float(g['lean'](p))*.35; r['chest']=float(g['lean'](p)); r['head']=float(g['head'](p)); rows.append(r); ground.append([int(g['on'][0]<=((p+o)%1)*100<g['on'][1]) for o in (0,.5)])
        bones=sorted(rows[0]); up=[0.]*n
        if name=='run':
            # Two short flights in each round: the body goes up and comes down like a thrown ball.
            air=[a+b==0 for a,b in ground]; up=[0.]*n
            for i in range(n):
                if not air[i]: continue
                j=i
                while air[(j-1)%n]: j-=1
                k=i
                while air[(k+1)%n]: k+=1
                u=(i-j+1)/(k-j+2); up[i]=.022*4*u*(1-u)
        out[name]=dict(seconds=round(g['seconds'],4),loop=True,bones=bones,angles=[[round(r[b],1) for b in bones] for r in rows],hips=[round(.535+u,4) for u in up],ground=ground)
    n=96; rows=[]
    for i in range(n): q=math.sin(2*math.pi*i/n); rows.append(dict(thighN=2.5,shinN=-1.5,footN=70.7,thighF=-3.5,shinF=-6.,footF=70.7,armN=-3+.5*q,foreN=8+.8*q,handN=10+.8*q,armF=1+.5*q,foreF=11+.8*q,handF=13+.8*q,hips=.2,chest=.6+.5*q,head=-.4-.4*q))
    bones=sorted(rows[0]); out['stand']=dict(seconds=4.,loop=True,bones=bones,angles=[[round(r[b],2) for b in bones] for r in rows],hips=[.535]*n,ground=[[1,1]]*n); return out
def main(a):
    head,rows=read(a[0]); hz=head['hz']; A=[angles(d) for d in rows]; names=sorted(A[0]); X=np.array([[r[k] for k in names] for r in A]); X=np.degrees(np.unwrap(np.radians(X),axis=0)); tall=head['bind'][5][1]; up=np.array([d['joints'][0][1] for d in rows]); phase=np.array([d['phase'] for d in rows]); root=np.array([d['root'] for d in rows]); on=np.array([[d['left'],d['right']] for d in rows])*1; out={}
    def put(name,i,j,round_):
        n=max(2,int(round((j-i)/hz*24))); t=np.linspace(i,j,n,endpoint=not round_); get=lambda v:np.interp(t,np.arange(len(v)),v)
        rows_=np.stack([get(X[:,k]) for k in range(len(names))],1)
        if round_:
            # The last picture leads into the first: what is left over is spread over the round.
            e=X[j]-X[i]; e-=360*np.round(e/360); rows_-=np.outer(np.arange(n)/n,e)
        out[name]=dict(seconds=round((j-i)/hz,4),loop=bool(round_),bones=names,angles=np.round(rows_,1).tolist(),hips=np.round(get(up)/tall,4).tolist(),ground=[[int(on[min(len(on)-1,int(round(q))),k]) for k in (0,1)] for q in t])
        print(name,n,'pictures',round((j-i)/hz,2),'s')
    def cycle(name,a_,b_):
        # One exact round: the two moments in the steady part whose poses are most alike.
        i0,i1=int(a_*hz),int(b_*hz); best=None
        for i in range(i0,i1):
            for j in range(i+int(.5*hz),min(i1,i+int(1.5*hz))):
                e=np.abs((X[j]-X[i]+180)%360-180).mean()+40*abs(up[j]-up[i])+.25*np.abs((X[j+1]-X[j-1])-(X[i+1]-X[i-1])).mean()*hz/24
                if best is None or e<best[0]-.0: best=(e,i,j)
        print('   round closes to',round(best[0],2),'degrees'); put(name,best[1],best[2],True)
    cycle('stride',.85,2.20); cycle('dash',11.45,12.10); put('sit',int(7.3*hz),int(8.2*hz),False); put('rise',int(9.2*hz),int(10.3*hz),False); put('reach',int(4.5*hz),int(7.7*hz),False); put('stumble',int(12.05*hz),int(13.1*hz),False); put('idle',int(6.95*hz),int(7.3*hz),False)
    out.update(gait()); json.dump(out,open(a[1],'w'),separators=(',',':')); print(a[1])
if __name__=='__main__': main(sys.argv[1:])
