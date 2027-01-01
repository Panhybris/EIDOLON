"""4K pictures to full HD, four pixels into one. half.py IN OUT"""
import sys,os,glob
from PIL import Image
from multiprocessing import Pool
def one(a):
    f,o=a;t=os.path.join(o,os.path.basename(f))
    if not os.path.exists(t):Image.open(f).convert('RGB').resize((1920,1080),Image.BOX).save(t,compress_level=2)
if __name__=='__main__':
    os.makedirs(sys.argv[2],exist_ok=True);fs=sorted(glob.glob(sys.argv[1]+'/*.png'))
    with Pool(6) as p:p.map(one,[(f,sys.argv[2]) for f in fs])
    print(len(glob.glob(sys.argv[2]+'/*.png')),'pictures')
