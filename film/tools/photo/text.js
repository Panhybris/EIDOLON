// Letters as outlines, from a font that this computer has. The font is never copied: only the
// finished letters end up in the picture. opentype.js reads it, as for letters on blocks in films.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const homes=[path.join(process.env.WINDIR||'C:/Windows','Fonts'),path.join(process.env.LOCALAPPDATA||'','Microsoft/Windows/Fonts'),'/usr/share/fonts','/usr/local/share/fonts','/System/Library/Fonts','/System/Library/Fonts/Supplemental','/Library/Fonts'];
let list=null;
// The name that people see ("Georgia Bold"), from the name table of a font file.
function names(file){
  const fd=fs.openSync(file,'r');try{
    const h=Buffer.alloc(12);fs.readSync(fd,h,0,12,0);if(!['\0\x01\0\0','OTTO','true'].includes(h.toString('latin1',0,4)))return [];
    const n=h.readUInt16BE(4),t=Buffer.alloc(16*n);fs.readSync(fd,t,0,t.length,12);
    for(let i=0;i<n;i++)if(t.toString('latin1',16*i,16*i+4)==='name'){const b=Buffer.alloc(Math.min(t.readUInt32BE(16*i+12),1e6));fs.readSync(fd,b,0,b.length,t.readUInt32BE(16*i+8));const out=new Set(),c=b.readUInt16BE(2),s=b.readUInt16BE(4);
      for(let k=0;k<c;k++){const p=6+12*k,id=b.readUInt16BE(p+6),l=b.readUInt16BE(p+8),o=s+b.readUInt16BE(p+10);if(id!==4&&id!==6||b.readUInt16BE(p)!==3)continue;let v='';for(let j=0;j<l;j+=2)v+=String.fromCharCode(b.readUInt16BE(o+j));out.add(v.toLowerCase());}return [...out];}
    return [];
  }catch{return [];}finally{fs.closeSync(fd);}
}
function all(){
  if(list)return list;list=[];
  const walk=(d,deep)=>{let l;try{l=fs.readdirSync(d,{withFileTypes:true});}catch{return;}for(const e of l){const f=path.join(d,e.name);if(e.isDirectory()){if(deep<4)walk(f,deep+1);}else if(/\.(ttf|otf)$/i.test(e.name))list.push(f);}};
  for(const h of homes)if(path.isAbsolute(h))walk(h,0);return list;
}
const found=new Map();let named=null;
function find(want,folder){
  const id=want+'|'+folder;if(found.has(id))return found.get(id);let f;
  if(!want)f=['arialbd.ttf','DejaVuSans-Bold.ttf','Arial Bold.ttf'].map(n=>all().find(q=>path.basename(q).toLowerCase()===n.toLowerCase())).find(Boolean);
  else{
    const beside=path.resolve(folder,want),low=want.toLowerCase().trim(),bare=low.replace(/\.(ttf|otf)$/,'');
    if(/\.(ttf|otf)$/i.test(want)&&fs.existsSync(beside))f=beside;
    else f=all().find(q=>{const b=path.basename(q).toLowerCase();return b===low||b.replace(/\.\w+$/,'')===bare;});
    if(!f){named??=new Map(all().flatMap(q=>names(q).map(n=>[n,q])));f=named.get(bare)||named.get(bare+' regular')||named.get(bare.replace(/ regular$/,''));}
  }
  if(!f)throw Error(want?'This computer has no font called "'+want+'". Write its full name, like "Georgia Bold", or put the font file beside the photo':'This computer has no font to write with. Name one');
  found.set(id,f);return f;
}
const fonts=new Map();
function load(file){if(!fonts.has(file)){let f;try{const o=require('../studio/node_modules/opentype.js');f=o.parse(new Uint8Array(fs.readFileSync(file)).buffer);}catch(e){throw Error(e.code==='MODULE_NOT_FOUND'?'Text needs the parts of the film tools. Run npm install in film/tools/studio':'The font '+path.basename(file)+' cannot be read');}fonts.set(file,f);}return fonts.get(file);}
// Loops of x, y. y is the line that the letters of the first row stand on.
function outline({text,x,y,size,font,align,tracking,leading,turn},folder){
  // Joined letters and writing from right to left need rules that are not built yet. A word that
  // looks wrong to those who can read it is worse than none.
  text=text.normalize('NFC');const hard=/[\p{scx=Arab}\p{scx=Hebr}\p{scx=Syrc}\p{scx=Thaa}\p{scx=Nkoo}\p{scx=Mong}\p{scx=Deva}\p{scx=Beng}\p{scx=Guru}\p{scx=Gujr}\p{scx=Orya}\p{scx=Taml}\p{scx=Telu}\p{scx=Knda}\p{scx=Mlym}\p{scx=Sinh}\p{scx=Thai}\p{scx=Laoo}\p{scx=Tibt}\p{scx=Mymr}\p{scx=Khmr}]/u.exec(text.replace(/[\p{scx=Zyyy}\p{scx=Zinh}]/gu,''));
  if(hard)throw Error('Letters like "'+hard[0]+'" join, stack or run from right to left. Text cannot set them yet. Set the words in another program and lay them on with layer');
  const f=load(find(font,folder)),k=size/f.unitsPerEm,loops=[],gap=size*tracking/1000,a=turn*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a);
  for(const [row,line] of text.split(/\\n|\n/).entries()){
    // Some fonts hold rules for joining letters that opentype.js does not know. Then each letter stands for itself.
    let g;try{g=f.stringToGlyphs(line);}catch{g=Array.from(line,c=>f.charToGlyph(c));}const near=(a,b)=>{try{return f.getKerningValue(a,b)||0;}catch{return 0;}},at=[];let w=0;
    for(let i=0;i<g.length;i++){if(g[i].index===0&&line.trim())throw Error('The font '+path.basename(find(font,folder))+' lacks a letter of "'+line+'"');at.push(w);w+=(g[i].advanceWidth||0)*k;if(i<g.length-1)w+=near(g[i],g[i+1])*k+gap;}
    const left=align==='center'?-w/2:align==='right'?-w:0,down=row*size*leading;
    for(let i=0;i<g.length;i++){
      let l=null,px=0,py=0;const put=(u,v)=>{l.push(x+u*cs-v*sn,y+u*sn+v*cs);px=u;py=v;};
      for(const c of g[i].getPath(left+at[i],down,size).commands){
        if(c.type==='M'){l=[];loops.push(l);put(c.x,c.y);}else if(c.type==='L')put(c.x,c.y);
        else if(c.type==='Q'){const n=Math.max(1,Math.ceil(Math.sqrt(Math.hypot(px-2*c.x1+c.x,py-2*c.y1+c.y)/.12))),[u,v]=[px,py];for(let j=1;j<=n;j++){const t=j/n,s=1-t;put(s*s*u+2*s*t*c.x1+t*t*c.x,s*s*v+2*s*t*c.y1+t*t*c.y);}}
        else if(c.type==='C'){const n=Math.max(2,Math.ceil(Math.sqrt(Math.max(Math.hypot(px-2*c.x1+c.x2,py-2*c.y1+c.y2),Math.hypot(c.x1-2*c.x2+c.x,c.y1-2*c.y2+c.y))*6))),[u,v]=[px,py];for(let j=1;j<=n;j++){const t=j/n,s=1-t;put(s*s*s*u+3*s*s*t*c.x1+3*s*t*t*c.x2+t*t*t*c.x,s*s*s*v+3*s*s*t*c.y1+3*s*t*t*c.y2+t*t*t*c.y);}}
      }
    }
  }
  return loops.filter(l=>l.length>4);
}
module.exports={outline,find};
