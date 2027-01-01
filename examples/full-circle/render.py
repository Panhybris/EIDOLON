"""Render a baked EIDOLON scene in pieces, so that an interruption costs at most one piece.
render.py SCENE --out DIR [--start N --end N --chunk N --picks a,b] [--size WxH --spp N --exposure X] [--samples N]"""
import argparse,struct,subprocess,sys,time,os,shutil,tempfile
HERE=os.path.dirname(os.path.abspath(__file__));EXE=os.environ.get('EID_EXE') or os.path.join(HERE,'..','..','film','build','bin','eidolon-film.exe')
LOOK={'marbles':dict(contrast=1.34,saturation=1.10,warmth=.10,vignette=.28,grain=.02,starburst=.55,rotation=13),
      'wall':dict(contrast=1.26,saturation=1.12,warmth=.10,vignette=.25,grain=.02,starburst=.5,rotation=13),
      'sun':dict(contrast=1.38,saturation=1.22,warmth=.06,vignette=.30,grain=.05,starburst=0,rotation=0)}
a=argparse.ArgumentParser();a.add_argument('scene');a.add_argument('--out',required=True);a.add_argument('--start',type=int,default=0);a.add_argument('--end',type=int)
a.add_argument('--chunk',type=int,default=12);a.add_argument('--picks');a.add_argument('--size');a.add_argument('--spp',type=int);a.add_argument('--exposure',type=float);a.add_argument('--samples',type=int,default=16);a,more=a.parse_known_args()
packet=os.path.join(HERE,a.scene+'.eid3')
with open(packet,'rb') as f:head=bytearray(f.read(60))
frames=struct.unpack_from('<I',head,16)[0]
if a.size or a.spp or a.exposure:
    test=os.path.join(tempfile.gettempdir(),f'eid-look-{a.scene}-{os.getpid()}.eid3');shutil.copyfile(packet,test)
    if a.size:struct.pack_into('<II',head,4,*map(int,a.size.split('x')))
    if a.spp:struct.pack_into('<I',head,32,a.spp)
    if a.exposure:struct.pack_into('<f',head,52,a.exposure)
    with open(test,'r+b') as f:f.write(head)
    packet=test
os.makedirs(a.out,exist_ok=True);end=a.end or frames
look=[v for k,x in {'wear':.55,'haze':.0008,**LOOK[a.scene]}.items() for v in ('--'+k,str(x))]
def go(lo,hi,picks=None):
    s=time.time();r=subprocess.run([EXE,'packet','--in',packet,'--out',a.out,'--start',str(lo),'--end',str(hi),*look,'--shutter','180','--samples',str(a.samples),*(['--picks',picks] if picks else []),*more],capture_output=True,text=True)
    if r.returncode:sys.exit(r.stdout+r.stderr)
    print(a.scene,lo,hi,f'{time.time()-s:.0f}s',r.stdout.strip().splitlines()[-1][-95:],flush=True)
name=lambda i:os.path.join(a.out,f'{i:06d}.png')
if a.picks:go(0,frames,a.picks)
else:
    for lo in range(a.start,end,a.chunk):
        hi=min(end,lo+a.chunk)
        if all(os.path.exists(name(i)) and os.path.getsize(name(i))>1000 for i in range(lo,hi)):continue
        go(lo,hi)
if packet.startswith(tempfile.gettempdir()):os.remove(packet)
