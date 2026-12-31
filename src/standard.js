// Host operations for command-line programs. These are also available to
// browser programs with injected data. No path is opened by a Wasm import.
(function (E) {
'use strict';
const api = Object.create(null);
function define(name, args, result, run, effect) {
  api[name] = { params: args ? args.split(' ') : [], result, run, effect };
}
const index = (list, i) => {
  if (i < 0 || i >= list.length) throw Error('Index ' + i + ' outside 0..' + list.length);
  return list[i];
};
const numeric = s => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s.trim()) && Number.isFinite(Number(s));
define('arg_count', '', 'int', h => h.args.length, 'args');
define('argument', 'int', 'text', (h,i) => index(h.args,i), 'args');
define('read_stdin', '', 'text', h => h.stdin, 'stdin');
define('has_file', 'text', 'bool', (h,k) => h.files.has(k), 'files');
define('read_text', 'text', 'text', (h,k) => {
  if (!h.files.has(k)) throw Error('Missing input "' + k + '"');
  return h.files.get(k);
}, 'files');
define('write_text', 'text text', 'void', (h,k,s) => {
  if (h.outputs && !h.outputs.has(k)) throw Error('Undeclared output "' + k + '"');
  h.files.set(k,s);
  h.written.add(k);
}, 'files');

define('char_count', 'text', 'int', (_,s) => [...s].length);
define('substring', 'text int int', 'text', (_,s,a,b) => [...s].slice(a,b).join(''));
define('trim', 'text', 'text', (_,s) => s.trim());
define('lower', 'text', 'text', (_,s) => s.toLowerCase());
define('upper', 'text', 'text', (_,s) => s.toUpperCase());
define('contains', 'text text', 'bool', (_,s,t) => s.includes(t));
define('starts_with', 'text text', 'bool', (_,s,t) => s.startsWith(t));
define('ends_with', 'text text', 'bool', (_,s,t) => s.endsWith(t));
define('replace_all', 'text text text', 'text', (_,s,a,b) => a ? s.split(a).join(b) : [...s].join(b));
define('part_count', 'text text', 'int', (h,s,t) => h.parts(s,t).length);
define('part_at', 'text text int', 'text', (h,s,t,i) => index(h.parts(s,t),i));
define('line_count', 'text', 'int', (h,s) => h.parts(s,null).length);
define('line_at', 'text int', 'text', (h,s,i) => index(h.parts(s,null),i));
define('is_number', 'text', 'bool', (_,s) => numeric(s));
define('parse_number', 'text', 'num', (_,s) => {
  if (!numeric(s)) throw Error('Expected a finite decimal number');
  return Number(s);
});
define('number_text', 'num', 'text', (_,v) => {
  if (!Number.isFinite(v)) throw Error('Expected a finite number');
  return String(v);
});

function typed(v,type) {
  const actual = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
  if (type !== actual) throw Error('Expected a JSON ' + type + ', got ' + actual);
  return v;
}
define('json_valid', 'text', 'bool', (h,s) => { try { h.parse(s); return true; } catch { return false; } });
define('json_format', 'text', 'text', (h,s) => JSON.stringify(h.parse(s),null,2));
define('json_quote', 'text', 'text', (_,s) => JSON.stringify(s));
define('json_string', 'text', 'text', (h,s) => typed(h.parse(s),'string'));
define('json_number', 'text', 'num', (h,s) => typed(h.parse(s),'number'));
define('json_bool', 'text', 'bool', (h,s) => typed(h.parse(s),'boolean'));
define('json_array', '', 'text', () => '[]');
define('json_object', '', 'text', () => '{}');
define('json_has', 'text text', 'bool', (h,s,k) => Object.hasOwn(typed(h.parse(s),'object'),k));
define('json_get', 'text text', 'text', (h,s,k) => {
  const obj = typed(h.parse(s),'object');
  if (!Object.hasOwn(obj,k)) throw Error('Missing JSON key "' + k + '"');
  return JSON.stringify(obj[k]);
});
define('json_put', 'text text text', 'text', (h,s,k,v) =>
  JSON.stringify({ ...typed(h.parse(s),'object'), [k]: h.parse(v) }));
define('json_keys', 'text', 'text', (h,s) => JSON.stringify(Object.keys(typed(h.parse(s),'object'))));
define('json_push', 'text text', 'text', (h,s,v) => JSON.stringify([...typed(h.parse(s),'array'),h.parse(v)]));
define('json_count', 'text', 'int', (h,s) => typed(h.parse(s),'array').length);
define('json_at', 'text int', 'text', (h,s,i) => JSON.stringify(index(typed(h.parse(s),'array'),i)));

// Double-precision scientific kernels. Use JSON numbers for bulk inputs
// so ordinary f32 expressions only round at a requested scalar boundary.
{
  function math(word,labels,params,result,fn){
    const name='math_'+word;
    define(name,params,result,(h,...args)=>{
      if(args.some(q=>typeof q==='number'&&!Number.isFinite(q)))throw Error('Nonfinite argument');
      const value=fn(...args);
      if(result==='num'){
        if(!Number.isFinite(Math.fround(value)))throw Error('Result outside the scalar range');
        return value;
      }
      return JSON.stringify(value,(_,v)=>{
        if(typeof v==='number'&&!Number.isFinite(v))throw Error('Nonfinite result');
        return v;
      });
    });
    api[name].labels=labels.split(' ');
  }
  function vector(v){
    if(!Array.isArray(v)||!v.length||!v.every(Number.isFinite))throw Error('Expected a nonempty vector of finite numbers');
    return v;
  }
  function matrix(v){
    if(!Array.isArray(v)||!v.length||!v.every(row=>vector(row).length===v[0].length))
      throw Error('Expected a rectangular matrix');
    return v;
  }
  function limit(work){if(work>128000000)throw Error('Split the matrix into smaller problems');}
  function positive(...args){if(args.some(v=>!(v>0)))throw Error('Expected positive values');}
  math('stats','data','text','text',data=>{
    const v=vector(JSON.parse(data));
    let n=0,mu=0,m2=0,sum=0,loss=0,min=v[0],max=v[0];
    for(const x of v){
      const d=x-mu;mu+=d/(++n);m2+=d*(x-mu);
      const s=sum+x;loss+=Math.abs(sum)>=Math.abs(x)?(sum-s)+x:(x-s)+sum;sum=s;
      min=Math.min(min,x);max=Math.max(max,x);
    }
    return {count:n,min,max,sum:sum+loss,mean:(sum+loss)/n,variance:Math.max(0,m2/n)};
  });
  math('product','left right','text text','text',(left,right)=>{
    const a=matrix(JSON.parse(left)),b=matrix(JSON.parse(right));
    if(a[0].length!==b.length)throw Error('Column count must match row count');
    limit(a.length*b.length*b[0].length);
    return a.map(row=>{
      const c=new Float64Array(b[0].length);
      for(let k=0;k<b.length;k++)for(let j=0;j<c.length;j++)c[j]+=row[k]*b[k][j];
      return Array.from(c);
    });
  });
  // Pivoted Householder QR for both square systems and tall least squares.
  math('solve','matrix observations','text text','text',(left,right)=>{
    const a=matrix(JSON.parse(left)),b=vector(JSON.parse(right)),m=a.length,n=a[0].length;
    if(m<n||b.length!==m)throw Error('Need at least as many rows as unknowns and one observation per row');
    limit(m*n*n);
    const order=Array.from({length:n},(_,i)=>i);
    let threshold=0;
    for(let k=0;k<n;k++){
      let pivot=k,largest=0;
      for(let j=k;j<n;j++){
        let norm=0;
        for(let i=k;i<m;i++)norm=Math.hypot(norm,a[i][j]);
        if(norm>largest){largest=norm;pivot=j;}
      }
      if(!k)threshold=largest*Number.EPSILON*Math.max(n,m);
      if(!(largest>threshold))throw Error('Matrix is singular or numerically rank deficient');
      if(pivot!==k){
        for(const row of a)[row[k],row[pivot]]=[row[pivot],row[k]];
        [order[k],order[pivot]]=[order[pivot],order[k]];
      }
      const alpha=a[k][k]>=0?-largest:largest;
      const v0=a[k][k]-alpha,tau=-v0/alpha;
      for(let i=k+1;i<m;i++)a[i][k]/=v0;
      a[k][k]=alpha;
      for(let j=k+1;j<n;j++){
        let dot=a[k][j];
        for(let i=k+1;i<m;i++)dot+=a[i][k]*a[i][j];
        dot*=tau;
        a[k][j]-=dot;
        for(let i=k+1;i<m;i++)a[i][j]-=dot*a[i][k];
      }
      let dot=b[k];
      for(let i=k+1;i<m;i++)dot+=a[i][k]*b[i];
      dot*=tau;b[k]-=dot;
      for(let i=k+1;i<m;i++)b[i]-=dot*a[i][k];
    }
    const result=Array(n);
    for(let i=n-1;i>=0;i--){
      for(let j=i+1;j<n;j++)b[i]-=a[i][j]*b[j];
      result[order[i]]=b[i]/=a[i][i];
    }
    return result;
  });
  function transform(s,inverse){
    const data=JSON.parse(s),n=data?.length;
    if(!Array.isArray(data)||!n||(n&(n-1)))throw Error('FFT size must be a positive power of two');
    const re=new Float64Array(n),im=new Float64Array(n);
    for(let i=0,j=0;i<n;i++){
      const v=data[i];
      if(Number.isFinite(v))re[j]=v;
      else if(Array.isArray(v)&&v.length===2&&v.every(Number.isFinite))[re[j],im[j]]=v;
      else throw Error('Expected numbers or [real, imaginary] pairs');
      let bit=n>>1;while(j&bit){j^=bit;bit>>=1;}j^=bit;
    }
    for(let size=2;size<=n;size*=2){
      const angle=(inverse?2:-2)*Math.PI/size;
      for(let k=0;k<size/2;k++){
        const c=Math.cos(k*angle),s=Math.sin(k*angle);
        for(let i=k;i<n;i+=size){
          const j=i+size/2,x=c*re[j]-s*im[j],y=c*im[j]+s*re[j];
          re[j]=re[i]-x;im[j]=im[i]-y;re[i]+=x;im[i]+=y;
        }
      }
    }
    const scale=inverse?1/n:1;
    return Array.from(re,(x,i)=>[x*scale,im[i]*scale]);
  }
  math('fft','samples','text','text',s=>transform(s,false));
  math('ifft','bins','text','text',s=>transform(s,true));
  math('wave','wavelength depth gravity','num num num','num',(length,h,g)=>{
    positive(length,h,g);
    const k=2*Math.PI/length;
    return Math.sqrt(g*k*Math.tanh(h*k));
  });
  math('vibration','seconds hertz decaySeconds','num num num','num',(t,f,tau)=>{
    positive(tau,f);return t<0?0:Math.exp(-t/tau)*Math.sin(2*Math.PI*f*t);
  });
  math('fresnel','cosine fromIndex toIndex','num num num','num',(ci,n1,n2)=>{
    positive(n1,n2);
    if(ci<0||ci>1)throw Error('Cosine must be between 0 and 1');
    if(n1===n2)return 0;
    const c2=1-(n1/n2)**2*(1-ci*ci);
    if(c2<=0)return 1;
    const ct=Math.sqrt(c2);
    return .5*(((n1*ci-n2*ct)/(n1*ci+n2*ct))**2+((n2*ci-n1*ct)/(n2*ci+n1*ct))**2);
  });
  math('delay','metres metresPerSecond','num num','num',(d,speed)=>{
    positive(speed);if(d<0)throw Error('Distance cannot be negative');return d/speed;
  });
}

// Commas, CRLF, embedded newlines and doubled quotes in quoted fields.
function csv(s) {
  const rows = [];
  let row = [], field = '', quoted = false, closed = false;
  for (let i=0; i<s.length; i++) {
    const c=s[i];
    if (quoted) {
      if (c!=='"') field+=c;
      else if (s[i+1]==='"') { field+='"'; i++; }
      else { quoted=false; closed=true; }
    } else if (c===',' || c==='\n' || c==='\r') {
      row.push(field); field=''; closed=false;
      if (c!==',') {
        rows.push(row); row=[];
        if (c==='\r' && s[i+1]==='\n') i++;
      }
    } else if (closed) throw Error('Unexpected text after a quoted CSV field');
    else if (c==='"' && !field) quoted=true;
    else if (c==='"') throw Error('Unexpected quote inside a CSV field');
    else field+=c;
  }
  if (quoted) throw Error('Unclosed CSV field');
  if (closed || field || row.length) rows.push([...row,field]);
  return rows;
}
define('csv_rows','text','text',(_,s)=>JSON.stringify(csv(s)));
// Inspect a mapped table without interning its entire source or serialising
// rows. Numeric values go straight to Wasm as f64, including on large files.
function cell(h,name,row,column){
  const cells=h.table(name);
  if(row<0||row>=cells.length)throw Error('Missing CSV row '+row+' in '+name);
  if(column<0||column>=cells[row].length)throw Error('Missing CSV column '+column+' on row '+row+' in '+name);
  return cells[row][column];
}
define('table_rows','text','int',(h,k)=>h.table(k).length,'files');
define('table_cols','text int','int',(h,k,i)=>index(h.table(k),i).length,'files');
define('table_text','text int int','text',cell,'files');
define('table_numeric','text int int','bool',(h,k,i,j)=>numeric(cell(h,k,i,j)),'files');
define('table_number','text int int','num',(h,k,i,j)=>{
  const raw=cell(h,k,i,j);
  if(!numeric(raw))throw Error('Expected a finite number in '+k+' at row '+i+', column '+j);
  return Number(raw);
},'files');
define('csv_text','text','text',(h,s)=>typed(h.parse(s),'array').map(row =>
  typed(row,'array').map(value => {
    const v=typed(value,'string');
    return /[",\r\n]/.test(v) || !v ? '"' + v.replaceAll('"','""') + '"' : v;
  }).join(',')).join('\r\n'));

// A film program records typed edits. Only the film tool opens media files.
// A 3D program shares the film effect and the existing --set controls.
const studio = {
  fighter:'text num num int text text', strike:'text text text int', rooftop:'int int', rig:'text num int',
  shore:'int', ronin:'text int text text', exchange:'int text int', splash:'text int text num int',
  area:'num num num num num num num num num num num', section:'num num',
  arc:'num num num num num num', lathe:'num num num int', cove:'num num num num num',
  facet:'num num num num num num num num num', wave:'num num num num', sea:'num num num num num int',
  tide:'num num', buoy:'num num num',
  glass:'num num', iridescence:'num num',
  knock:'num num num num num num num',
  glaze:'num num num', surface:'text', linear:'num num num num num num num',
  grade:'num num num num num', atmosphere:'num num', horizon:'text num num', starburst:'num num',
  nave:'int', fencer:'text num num text text', clash:'text text int int',
  begin:'int int int int', sky:'text num num int int', lamp:'num num num num num num num',
  camera:'num num num num num num num num num num', lens:'num num num num num num num num num num num',
  paint:'text num num num num',
  box:'num num num num num num num', ball:'num num num num', turn:'num num num',
  body:'num num num', velocity:'num num num', spin:'num num num',
  track:'text num num num', guard:'text int int num num', focus:'text int int', curve:'text',
  key:'num num num num num num num num', lettering:'text text num num num num',
  globe:'num num num num int', meteor:'num num num num int', stars:'num int int',
  fracture:'num num num num int num num int',
  plasma:'num num num num num int', ring:'num num num num num', bike:'num num num num text text', boulevard:'int int'
};
for (const [kind, args] of Object.entries(studio)) {
  define('studio_' + kind, args, 'void', (h,...values) => {
    if (!h.film?.studio) throw Error('Run this program with eid studio');
    h.film.edits.push({kind, values, line:h.line});
  }, 'film');
}
const edits = {
  begin:'int int int num', disc:'text num num int int int num', card:'text num num int int int int',
  clip:'text num num num int int int int', title:'text num num int int int text',
  scene:'text num num num int int int int', control:'text text', param:'text num', shutter:'num int',
  fade:'num num', opacity:'num', move:'int int', mask:'text', speed:'num num',
  key:'num int int', follow:'entity', audio:'text text num num num num', master:'num num', grade:'text'
};
for (const [kind, args] of Object.entries(edits)) {
  define('film_' + kind, args, 'void', (h,...values) => {
    if (h.film?.studio) throw Error('Use studio operations for 3D and eid film for timeline edits');
    if (!h.film) throw Error('Run this program with eid film');
    h.film.edits.push({kind, values, line:h.line});
  }, 'film');
}
for (const t of ['num','text']) define('film_' + t,'text ' + t,t,(h,k,v)=>{
  if (!h.film) throw Error('Run this program with eid film');
  const { params, used } = h.film;
  if (h.film.controls) {
    const old=h.film.controls.get(k);
    if (old && (old.type!==t || old.default!==v)) throw Error('Inconsistent control '+k);
    h.film.controls.set(k,{name:k,type:t,default:v});
  }
  const value = params.get(k) ?? v;
  if (t === 'num' && !numeric(String(value))) throw Error(k + ' needs a finite number');
  used.add(k);
  return t === 'num' ? Number(value) : value;
},'film');
// Only the two film blocks opt into concise calls. The parser lowers them
// before type checking, so no additional runtime dispatch or Wasm is needed.
E.filmWords = {film:Object.create(null),edit:Object.create(null)};
{
const common='x y z radius';
const eye='seconds eyeX eyeY eyeZ targetX targetY targetZ';
const timing='atSeconds durationSeconds';
const rect='x y width height';
const clip='file '+timing+' offsetSeconds '+rect;
const shot={
  fighter:'name x z facing armourHex trimHex',strike:'source target kind contactFrame',rooftop:'seed rainDrops',rig:'mode amount seed',
  shore:'seed',ronin:'name facing robeHex trimHex',exchange:'leadSide kind contactFrame',splash:'actor frame colourHex amount seed',
  area:'x y z targetX targetY targetZ width height redWatts greenWatts blueWatts',
  section:'radius height',arc:'handle1Radius handle1Height handle2Radius handle2Height radius height',
  lathe:'x y z sides',cove:'width frontZ backZ radius height',
  facet:'ax ay az bx by bz cx cy cz',wave:'amplitude wavelength headingDeg phaseDeg',sea:'x y z width depth divisions',
  tide:'depth gravity',buoy:'length beam responseSeconds',
  glass:'indexOfRefraction tintDistance',iridescence:'nanometres indexOfRefraction',
  knock:'seconds x y z hertz decaySeconds gain',
  glaze:'coatRoughness baseIor coatIor',surface:'name',linear:'red green blue roughness metallic coat emission',
  grade:'contrast saturation warmth vignette grain',atmosphere:'haze wear',horizon:'name rotation strength',starburst:'strength angleDegrees',
  nave:'seed',fencer:'name enterSeconds bearingDegrees coatHex liningHex',clash:'name move contactFrame side',
  begin:'width height fps frames',sky:'hex exposure bloom spp bounces',
  lamp:'x y z radius red green blue',camera:eye+' verticalDegrees focusMetres apertureRadiusMetres',
  lens:eye+' focalMm focusMetres fNumber sensorHeightMm',
  paint:'hex roughness metalness clearcoat emission',box:'x y z width height depth bevel',
  ball:common,turn:'degreesX degreesY degreesZ',body:'density friction restitution',
  velocity:'metresPerSecX metresPerSecY metresPerSecZ',spin:'radPerSecX radPerSecY radPerSecZ',
  track:'name localX localY localZ',guard:'name firstFrame endExclusive marginFraction maxPixelsPerFrame',
  focus:'name firstFrame endExclusive',curve:'mode',key:'seconds x y z degreesX degreesY degreesZ scale',
  lettering:'text hex centerX centerY width height',globe:common+' seed',meteor:common+' seed',
  stars:'radius count seed',fracture:common+' seed impactSeconds ejectSpeed plates',
  plasma:common+' width seed',ring:common+' tubeRadius',bike:'x y z leanDegrees paintHex trimHex',
  boulevard:'count seed'
};
const timeline={
  begin:'width height fps durationSeconds',scene:clip,clip,
  disc:'hex '+timing+' x y diameter stroke',card:'hex '+timing+' '+rect,title:'text '+timing+' x y size hex',
  control:'name value',param:'name value',shutter:'angleDegrees timeSamples',fade:'inSeconds outSeconds',
  opacity:'alpha',move:'x y',mask:'file',speed:'startRate endRate',key:'seconds x y',follow:'entity',
  audio:'bus file '+timing+' offsetSeconds gain',master:'lufs peak',grade:'file',
  text:'name defaultText',num:'name defaultNumber'
};
const trailing = {
  studio_tide:[20,9.81],studio_buoy:[.075],
  studio_glass:[1.52,1],studio_iridescence:[1.36],
  studio_knock:[370,.12,.32],
  studio_sky:['1b263b',1.14,.08,32,5], studio_horizon:['dusk',0,1], studio_lamp:[.45,12,11,10],
  studio_camera:[0,0,0,35,4,0],studio_lens:[49,4,5.6,24],
  studio_paint:[.35,0,.2,0],studio_box:[0],studio_key:[0,0,0,1],
  studio_body:[.5,.18],studio_wave:[0,0],studio_sea:[240],studio_lathe:[160],
  studio_glaze:[1.46,1.49],studio_stars:[60,3000,42],studio_meteor:[42],
  studio_globe:[42],studio_boulevard:[12,42],studio_guard:[.05,100],
  studio_grade:[1,1,0,0,0],studio_atmosphere:[0,0],studio_starburst:[1,12],studio_track:[0,0,0],
  film_audio:[0,1],film_disc:[0],film_title:[48,'ffffff'],film_master:[-18,-1.5],
  film_fade:[0],film_shutter:[180,6]
};
for(const [kind,catalog] of [['studio',shot],['film',timeline]]){
  for(const [name,labels] of Object.entries(catalog)){
    const full=kind+'_'+name,fn=api[full];
    const fields=labels.split(' '),defaults=trailing[full]||[];
    if(!fn||fields.length!==fn.params.length||defaults.length>fields.length)
      throw Error('Invalid parameter list for '+full);
    fn.labels=fields;
    if(name==='begin')continue;
    const info={full,fields,defaults,required:fields.length-defaults.length};
    if(full==='film_num'||full==='film_text'){
      const word=name==='num'?'option':'word';
      E.filmWords.film[word]=E.filmWords.edit[word]=info;
    }else E.filmWords[kind==='studio'?'film':'edit'][name]=info;
  }
}
}
E.standard = api;
E.standardEnv = (game, opt) => {
  const env = Object.create(null);
  if (!game.c.standard.length) return env;
  let previous, separator, pieces;
  const documents = new Map(), tables = new Map();
  const host = {
    film: opt.film, args: opt.args || [], stdin: opt.stdin ?? '', files: opt.files || new Map(),
    outputs: opt.outputs, written: opt.written || new Set(),
    table(key) {
      if(!this.files.has(key))throw Error('Missing input "'+key+'"');
      const source=this.files.get(key),old=tables.get(key);
      if(old?.source===source && old)return old.rows;
      const rows=csv(source);
      if(tables.size>=4)tables.delete(tables.keys().next().value);
      tables.set(key,{source,rows});
      return rows;
    },
    parts(s,t) {
      if (previous !== s || t !== separator) {
        pieces = t === null ? s.split(/\r\n|\n|\r/) : t === '' ? [...s] : s.split(t);
        if (t === null && pieces.at(-1)==='') pieces.pop();
        previous=s; separator=t;
      }
      return pieces;
    },
    parse(s) {
      if (documents.has(s)) return documents.get(s);
      const value = JSON.parse(s, (_,v) => {
        if (typeof v === 'number' && !Number.isFinite(v)) throw Error('Non-finite JSON number');
        return v;
      });
      if (documents.size >= 16) documents.delete(documents.keys().next().value);
      documents.set(s,value);
      return value;
    }
  };
  for (const name of game.c.standard) {
    const { run, params, result } = api[name];
    env['std_' + name] = (line,...values) => {
      try {
        const args = values.map((v,i) => params[i] === 'text' ? E.textAt(game,v) : v);
        host.line = E.where?.(game.c,line) || line;
        const value = run(host,...args);
        return result === 'text' ? E.storeText(game,value) : value;
      } catch (e) {
        const file = game.c.files[Math.floor(line/1e6)]?.name;
        throw Object.assign(new Error(name + ' — ' + e.message), { line: line%1e6, file, text: game.c.sourceFiles[file || ''] });
      }
    };
  }
  return env;
};
})(globalThis.EID ??= {});
