"""Many pictures of one film from one load.

    from room import Room
    with Room() as r:
        r.load('face.eid')
        r.picture((760,560), 64, eye=(at,target,focal,focus,stop)).save('mouth.png')

`eid studio frame` starts the renderer, loads the person and lets the clothes fall again for
every single picture. That takes 25 s, and a second for the picture itself. Here the renderer
stays open. With still=True the clothes go along with the skin and nobody waits for them, which
is right for faces and hands. Judge clothes with still=False.
"""
import json,math,os,subprocess,tempfile
from PIL import Image
ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
# The film as the command line would draw it: the same print, the same settings.
BAKE='''const B=require('./film/tools/studio/build'),F=require('./film/tools/studio/finish');const [file,out]=process.argv.slice(1),s=B.compile(file,new Map(),{}),o={};F(s,o,'frame');Promise.resolve(B.bake(s,out)).then(()=>console.log(JSON.stringify(F.settings(o))));'''
class Room:
    def __init__(s): s.n=0; s.child=None; s.folder=None
    def __enter__(s):
        exe=os.path.join(ROOT,'film/build/bin/eidolon-film'+('.exe' if os.name=='nt' else '')); s.folder=tempfile.mkdtemp(prefix='eidolon-room-'); s.log=open(os.path.join(s.folder,'log.txt'),'w+')
        s.child=subprocess.Popen([exe,'room'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=s.log); s.take(); return s
    def __exit__(s,*_):
        try: s.child.stdin.write(b'\n'); s.child.stdin.close(); s.child.wait(5)
        except Exception: s.child.kill()
        s.log.close()
        for f in os.listdir(s.folder): os.remove(os.path.join(s.folder,f))
        os.rmdir(s.folder)
    def exactly(s,n):
        b=s.child.stdout.read(n)
        if len(b)<n: s.log.seek(0); raise RuntimeError('The renderer stopped. '+s.log.read()[-400:])
        return b
    def take(s):
        top=s.exactly(16); who,w,h,n=(int.from_bytes(top[i:i+4],'little',signed=True) for i in (0,4,8,12)); data=s.exactly(n)
        if w==-1: raise RuntimeError(data.decode('utf8','replace'))
        return who,w,h,data
    def ask(s,**q): s.n+=1; s.child.stdin.write((json.dumps(dict(q,id=s.n))+'\n').encode()); s.child.stdin.flush(); return s.take()
    def load(s,film):
        out=os.path.join(s.folder,'%d.eid3'%s.n); r=subprocess.run(['node','-e',BAKE,os.path.abspath(film),out],cwd=ROOT,capture_output=True,text=True)
        if r.returncode: raise RuntimeError(r.stderr[-600:])
        s.ask(load=out,settings=json.loads(r.stdout.strip().splitlines()[-1])); return s
    def picture(s,size,spp=64,eye=None,frame=0,still=True,hair=True,gate=24.):
        """eye: where the camera stands, what it looks at, its length in mm, its focus in metres, its f-number."""
        q=dict(frame=frame,width=size[0],height=size[1],spp=spp,samples=1,shutter=0,stiff=int(still),hair=int(hair))
        if eye: at,to,focal,focus,stop=eye; q['eye']=[[0,*map(float,at),*map(float,to),360/math.pi*math.atan(gate/(2*focal)),focus,focal/(2000*stop)]]
        _,w,h,data=s.ask(**q); return Image.frombytes('RGBA',(w,h),data).convert('RGB')
