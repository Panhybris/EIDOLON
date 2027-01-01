// node tools/people_lab/alive.js FILM.eid [step] : how eyes, head, neck and chest move
// through a film, and how fast the head turns at most.
const b=require('../../film/tools/studio/build.js');
const scene=b.compile(process.argv[2]);
const o=require('../../film/tools/studio/alive').live(scene.people[0],scene),n=scene.frames,fps=scene.fps;
const at=(k,f,c)=>o.turns.get(k)[3*f+c],T=(k,f)=>[0,1,2].map(c=>at(k,f,c).toFixed(1).padStart(5)).join(' ');
for(let f=0;f<n;f+=Number(process.argv[3]||4))console.log((f/fps).toFixed(2),' chest',T('Chest',f),'| neck',T('Neck',f),'| head',T('Head',f),'| eye',T('Eye_L',f),'| lid',o.shapes.get('blink_L')[f].toFixed(2));
const y=f=>at('Chest',f,1)+at('Neck',f,1)+at('Head',f,1);let v=0,a=0;
for(let f=1;f+1<n;f++){v=Math.max(v,Math.abs(y(f)-y(f-1))*fps);a=Math.max(a,Math.abs(y(f+1)-2*y(f)+y(f-1))*fps*fps);}
console.log('fastest head turn',v.toFixed(0),'degrees a second, hardest push',a.toFixed(0),'degrees a second squared');
