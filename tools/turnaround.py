"""Draws a person from several sides as one sheet, beside the pictures they were made from.

    python tools/turnaround.py PERSON.glb LOOK.json OUT.png [--turns 0,-35,-90,180] [--size 400x800] [--spp 64]
           [--close 0.34]   only the head, that many metres high in the picture
           [--style anime]  in a drawn look

All sides stand on one base line, equally large, in the same light. "sheet" in LOOK.json
may name pictures of the whole body with the part of each that shows one side:
  "sheet": [{"picture": "real/body_front.png", "box": [100, 0, 480, 1086], "turn": 0}, ...]
"""
import json,math,os,subprocess,sys
from PIL import Image
def film(glb,turn,size,G,tall,sole,head=None,style=''):
    w,h=size; focal=24*6.2/(tall+.16); eye_,at_=f'0,{tall*.55:.3f},6.2',f'0,{tall*.5-.005:.3f},0'; far=6.2
    if head:
        # Close: the head fills the picture, seen from its own height.
        y,z,high=head; far=1.9; focal=24*far/high; a=math.radians(turn); x_,z_=z*math.sin(a),z*math.cos(a); eye_,at_=f'{x_:.4f},{y:.4f},{far+z_:.4f}',f'{x_:.4f},{y:.4f},{z_:.4f}'
    return f'''film "side" 2s at 24 fps size {w}x{h} {{
  sky(#b4b8c2, exposure:1.0, bloom:0.01, spp:72, bounces:8)
{style}  lens(0, {eye_}, {at_}, {focal:.2f},{far},16)
  paint(#d6d6dd, .95)
  box(0,2,-6, 30,14,.1)
  box(0,-.05,0, 30,.1,16)
  paint(#fff6ec, .8, 0, 0, 9)
  box(0,0,0, 2.6,3.0,.01)
  key(0, -2.6,2.6,3.4, 0,142.6,0)
  paint(#eef2ff, .8, 0, 0, 7)
  box(0,0,0, 2.6,3.0,.01)
  key(0, 2.9,2.2,3.0, 0,-136,0)
  paint(#ffffff, .8, 0, 0, 9)
  box(0,0,0, 1.0,2.2,.01)
  key(0, 1.9,2.4,-2.2, 0,-41,0)
  actor("{os.path.basename(glb)}",0,0,0,{tall:.5f},{turn})
  act("stand",3.2,0)
  skin({G.get('skin','.12,.10,.3,.26,1')})
  eyes({G.get('eyes','"#4a3526",4.0')})
  groom({G.get('groom','"short",.6,.3')})
}}
'''
def main(a):
    opt=lambda k,d:a[a.index(k)+1] if k in a else d
    glb,look,out=a[:3]; L=json.load(open(look,encoding='utf8')); size=tuple(int(v) for v in opt('--size','400x800').split('x')); turns=[int(v) for v in opt('--turns','0,-35,-90,180').split(',')]; raw=open(glb,'rb').read(); doc=json.loads(raw[20:20+int.from_bytes(raw[12:16],'little')]); tall=doc['extras']['standing']; root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); mine=[]; theirs=[]; style='  style("%s",1,%s,%s)\n'%(opt('--style',''),opt('--line','1'),opt('--stroke','1')) if '--style' in a else ''; head=None
    if '--close' in a:
        at=next(n for n in doc['nodes'] if n.get('name')=='Eye_L'); up={k:i for i,n in enumerate(doc['nodes']) for k in n.get('children',[])}; i=doc['nodes'].index(at); p=[0,0,0]
        while i is not None: p=[u+v for u,v in zip(p,doc['nodes'][i].get('translation',[0,0,0]))]; i=up.get(i)
        head=(p[1]+doc['extras'].get('sole',0)+float(opt('--lift','-.02')),max(.02,p[2]-.02),float(opt('--close','.34')))
    for t in turns:
        name=os.path.join(os.path.dirname(os.path.abspath(glb)),'side_%d.eid'%t); open(name,'w',encoding='utf8').write(film(glb,t,size,L.get('draw',{}),tall,doc['extras'].get('sole',0),head,style)); png=name[:-4]+'.png'
        if os.path.exists(png): os.remove(png)
        r=subprocess.run(['node',os.path.join(root,'tools/eid.js'),'studio','frame',name,'--frame','24','--size','%dx%d'%size,'--spp',opt('--spp','64'),'--out',png],capture_output=True,text=True)
        if r.returncode: sys.exit(r.stdout[-400:]+r.stderr[-400:])
        mine.append(Image.open(png).convert('RGB')); p=next((s for s in L.get('sheet',[]) if s['turn']==t),None)
        if p: im=Image.open(os.path.join(os.path.dirname(look),p['picture'])).convert('RGB').crop(p['box']); im=im.resize((round(im.width*size[1]/im.height),size[1]),Image.LANCZOS); b=Image.new('RGB',size,im.getpixel((2,2))); b.paste(im,((size[0]-im.width)//2,0)); theirs.append(b)
        else: theirs.append(None)
    both=any(theirs); o=Image.new('RGB',(size[0]*len(turns),size[1]*(2 if both else 1)),'white')
    for i,(m,t) in enumerate(zip(mine,theirs)):
        if t: o.paste(t,(i*size[0],0))
        o.paste(m,(i*size[0],size[1] if both else 0))
    o.save(out)
if __name__=='__main__': main(sys.argv[1:])
