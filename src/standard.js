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

define('byte_count','text','int',(_,s)=>new TextEncoder().encode(s).length);
let segmenter;
function graphemes(s){
  segmenter??=new Intl.Segmenter('und',{granularity:'grapheme'});
  return Array.from(segmenter.segment(s),x=>x.segment);
}
define('grapheme_count','text','int',(_,s)=>graphemes(s).length);
define('grapheme_slice','text int int','text',(_,s,a,b)=>graphemes(s).slice(a,b).join(''));
define('backspace_text','text','text',(_,s)=>graphemes(s).slice(0,-1).join(''));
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
  outline:'num num int', plate:'num num num num num', machined:'text num num',
  facet:'num num num num num num num num num', wave:'num num num num', sea:'num num num num num int',
  tide:'num num', buoy:'num num num', float:'num', spray:'num num num', masonry:'num num num num num num num num text',
  fade:'num num text', beam:'num num num num', mist:'text', rain:'num', dust:'num', clouds:'num num num num int', chop:'num num', afloat:'num',
  cloth:'num num num num num int int num num num num num text', soft:'num num num num int num num num num',
  wake:'num int num num',
  splat:'text num num num num num num num', crag:'num num num num int', bolt:'num num num num num num num int', sound:'text num num num num num',
  glass:'num num', dispersion:'num', iridescence:'num num',
  knock:'num num num num num num num',
  glaze:'num num num', surface:'text', linear:'num num num num num num num',
  grade:'num num num num num', detail:'num', style:'text num num num int', atmosphere:'num num', horizon:'text num num', day:'num num num num', starburst:'num num',
  nave:'int', fencer:'text num num text text', clash:'text text int int',
  fur:'int num num num num int', pigment:'num num',
  actor:'text num num num num num', act:'text num num', joint:'text num num num num', plant:'text num num', creature:'text text', bone:'text num num num num num num text', end_creature:'', melt:'num num', follow:'text text num num', limit:'text num', face:'text num num', skin:'num num num num num', eyes:'text num', look:'num num num num num', alive:'num', breeze:'num num num', groom:'text num num num num num int',
  form:'text num', sculpt:'text',
  begin:'int int int int', sky:'text num num int int', lamp:'num num num num num num num',
  camera:'num num num num num num num num num num', lens:'num num num num num num num num num num num',
  paint:'text num num num num',
  box:'num num num num num num num', ball:'num num num num', turn:'num num num',
  body:'num num num', velocity:'num num num', spin:'num num num',
  track:'text num num num', guard:'text int int num num', focus:'text int int', curve:'text',
  key:'num num num num num num num num', lettering:'text text num num num num',
  globe:'num num num num int', meteor:'num num num num int', stars:'num int int',
  fracture:'num num num num int num num int',
  plasma:'num num num num num int', ring:'num num num num num', bike:'num num num num text text', boulevard:'int int',
  land:'num num num num num int', hill:'num num num num num', ridge:'num num num num num num num', level:'num num num num num', rough:'num num int num',
  terrace:'num num', erode:'num int', brush:'text num num text', cover:'text num num num num', blades:'int num num', stand:'num',
  // Light and darkness: film/tools/studio/lights.js
  spot:'num num num num num num num num num num num num', kelvin:'num', flicker:'num num int', candle:'num num num num int', night:'num num num int num',
  flag:'num num num num num num num num', unseen:'text', darkness:'num num num num num', fog:'num num num num num num num text', tag:'text', lights:'text text'
};
for (const [kind, args] of Object.entries(studio)) {
  define('studio_' + kind, args, 'void', (h,...values) => {
    if (!h.film?.studio) throw Error('Run this program with eid studio');
    h.film.edits.push({kind, values, line:h.line, ...(h.site&&{site:h.site})});
  }, 'film');
}
// The land made so far answers while the film is still being written.
define('studio_ground','num num','num',(h,x,z)=>{
  if(!h.film?.studio)throw Error('Run this program with eid studio');
  return (h.film.ground??=E.groundOf(h.film.edits))(x,z);
},'film');
const edits = {
  begin:'int int int num', disc:'text num num int int int num', card:'text num num int int int int',
  clip:'text num num num int int int int', title:'text num num int int int text',
  scene:'text num num num int int int int', control:'text text', param:'text num', shutter:'num int',
  drawn:'text num num text num num num', shape:'text num num text num', rate:'num', walk:'num', flip:'num', ink:'num',
  mood:'text num num', blink:'num', gaze:'num num num num', say:'text num num', breath:'num', act:'text num', wind:'num', light:'text num num', shadow:'num num num', gradient:'text num num int int int int',
  fade:'num num', opacity:'num', move:'int int', mask:'text', speed:'num num',
  key:'num int int', follow:'entity', audio:'text text num num num num', master:'num num', grade:'text'
};
for (const [kind, args] of Object.entries(edits)) {
  define('film_' + kind, args, 'void', (h,...values) => {
    if (h.film?.studio) throw Error('Use studio operations for 3D and eid film for timeline edits');
    if (!h.film) throw Error('Run this program with eid film');
    h.film.edits.push({kind, values, line:h.line, ...(h.site&&{site:h.site})});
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
  outline:'x z loop',plate:'x y z thickness bevel',machined:'tool pitch slope',
  facet:'ax ay az bx by bz cx cy cz',wave:'amplitude wavelength headingDeg phaseDeg',sea:'x y z width depth divisions',
  tide:'depth gravity',buoy:'length beam responseSeconds',float:'drag',spray:'amount windX windZ',masonry:'x y z width height depth brickLength brickHeight material',
  fade:'second level target',beam:'headingDeg degreesPerSecond pitchDeg widthDeg',mist:'color',rain:'amount',dust:'amount',clouds:'cover base wind headingDeg seed',
  cloth:'x y z width height nx nz density stiffness bend windX windZ pin',soft:'x y z radius detail density youngs poisson damping',
  wake:'spanMetres resolution depthMetres damping',fur:'strands length widthMillimetres lean mess seed',pigment:'melanin red',
  actor:'file x y z height headingDeg',act:'clip startSeconds speed',joint:'name second pitchDeg yawDeg rollDeg',plant:'name fromSecond untilSecond',creature:'name hold',bone:'name x y z toX toY toZ parent',end_creature:'',melt:'width net',follow:'bone points radius amount',limit:'name degrees',face:'shape second weight',skin:'melanin blood oil freckles depth',eyes:'irisHex pupilMillimetres',look:'second x y z hurry',alive:'amount',breeze:'metresPerSecond headingDeg gusts',groom:'cut melanin red beardMillimetres length mess seed',
  form:'name amount',sculpt:'file',
  chop:'sharpness foam',afloat:'clearance',splat:'file x y z rotateX rotateY rotateZ scale',crag:'x y z radius seed',bolt:'x y z x2 y2 z2 width seed',
  sound:'kind second length hertz gain pan',
  glass:'indexOfRefraction tintDistance',dispersion:'abbeNumber',iridescence:'nanometres indexOfRefraction',
  knock:'seconds x y z hertz decaySeconds gain',
  glaze:'coatRoughness baseIor coatIor',surface:'name',linear:'red green blue roughness metallic coat emission',
  grade:'contrast saturation warmth vignette grain',detail:'strength',style:'look strength line stroke stillFrames',atmosphere:'haze wear',horizon:'name rotation strength',day:'sunHeightDeg headingDeg haze strength',starburst:'strength angleDegrees',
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
  boulevard:'count seed',
  land:'x y z width depth divisions',hill:'x z radius height shape',ridge:'x1 z1 x2 z2 width height shape',
  level:'x z radius height soft',rough:'height size seed sharp',terrace:'step sharp',erode:'amount seed',
  brush:'kind radius strength points',cover:'kind snowLine greenLine layers stones',blades:'count height reach',stand:'sink',
  spot:'x y z targetX targetY targetZ widthDeg soft red green blue radius',kelvin:'degrees',flicker:'amount speed seed',candle:'x y z strength seed',night:'moonHeightDeg headingDeg phase stars strength',
  flag:'x y z targetX targetY targetZ width height',unseen:'how',darkness:common+' amount',fog:'x y z width height depth density hex',tag:'name',lights:'how name'
};
const timeline={
  begin:'width height fps durationSeconds',scene:clip,clip,
  disc:'hex '+timing+' x y diameter stroke',card:'hex '+timing+' '+rect,title:'text '+timing+' x y size hex',
  control:'name value',param:'name value',shutter:'angleDegrees timeSamples',fade:'inSeconds outSeconds',
  drawn:'file '+timing+' drawing x y height',shape:'hex '+timing+' points round',rate:'drawingsPerSecond',walk:'speed',flip:'on',ink:'thickness',
  mood:'name atSeconds overSeconds',blink:'atSeconds',gaze:'right up atSeconds overSeconds',say:'text atSeconds durationSeconds',breath:'amount',act:'movement atSeconds',wind:'amount',light:'hex amount fromDegrees',shadow:'length lean darkness',gradient:'colours '+timing+' '+rect,
  opacity:'alpha',move:'x y',mask:'file',speed:'startRate endRate',key:'seconds x y',follow:'entity',
  audio:'bus file '+timing+' offsetSeconds gain',master:'lufs peak',grade:'file',
  text:'name defaultText',num:'name defaultNumber'
};
const trailing = {
  studio_spot:[40,.4,30,27,22,.05],studio_kelvin:[2700],studio_flicker:[.35,2,7],studio_candle:[1,7],studio_night:[35,-30,.45,8000,1],studio_flag:[1,.7],studio_unseen:['camera'],studio_darkness:[1,.98],studio_fog:[.35,'dfe6ee'],
  studio_tide:[20,9.81],studio_buoy:[.075],studio_float:[1],studio_spray:[1,0,0],studio_masonry:['brick'],
  studio_fur:[.06,.4,.25,42],studio_pigment:[0],studio_actor:[0,0,0,1.75,0],studio_act:[0,1],studio_joint:[0,0,0],studio_creature:['soft'],studio_bone:[''],studio_melt:[.04,0],studio_follow:[1],studio_skin:[0,.35,0,1],studio_eyes:[3.4],studio_look:[1],studio_alive:[1],studio_style:[1,1,1,0],studio_breeze:[0,.6],studio_groom:[.6,.1,0,1,1,7],
  studio_fade:[''],studio_beam:[0,0,5],studio_chop:[1,.5],studio_afloat:[0],studio_sound:[0,1,0],
  studio_glass:[1.52,1],studio_dispersion:[64.17],studio_iridescence:[1.36],
  studio_knock:[370,.12,.32],
  studio_sky:['1b263b',1.14,.08,32,5], studio_horizon:['dusk',0,1], studio_day:[0,.1,1], studio_clouds:[1000,6,90,42], studio_lamp:[.45,12,11,10],
  studio_camera:[0,0,0,35,4,0],studio_lens:[49,4,5.6,24],
  studio_paint:[.35,0,.2,0],studio_box:[0],studio_key:[0,0,0,1],
  studio_body:[.5,.18],studio_wave:[0,0],studio_sea:[240],studio_lathe:[160],
  studio_outline:[0],studio_plate:[0],studio_machined:[.0005,.08],
  studio_glaze:[1.46,1.49],studio_stars:[60,3000,42],studio_meteor:[42],
  studio_globe:[42],studio_boulevard:[12,42],studio_guard:[.05,100],
  studio_grade:[1,1,0,0,0],studio_atmosphere:[0,0],studio_starburst:[1,12],studio_track:[0,0,0],
  studio_land:[60,60,256],studio_hill:[0],studio_ridge:[0],studio_level:[.5],studio_rough:[12,1,.3],
  studio_terrace:[.7],studio_erode:[.5,1],studio_cover:[0,0,.5,.5],studio_blades:[300000,.3,40],studio_stand:[0],
  film_audio:[0,1],film_disc:[0],film_title:[48,'ffffff'],film_master:[-18,-1.5],
  film_fade:[0],film_shutter:[180,6],film_shape:[0],film_walk:[1],film_flip:[1],film_mood:[0,.3],film_gaze:[0,.2],film_say:[0,0],film_act:[0],film_light:[.5,45],film_shadow:[.5,0,.3]
};
for(const [kind,catalog] of [['studio',shot],['film',timeline]]){
  for(const [name,labels] of Object.entries(catalog)){
    const full=kind+'_'+name,fn=api[full];
    const fields=labels?labels.split(' '):[],defaults=trailing[full]||[];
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
// A word that gives a number, for formulas: box(3, ground(3,4)+0.25, 4, 1,0.5,1).
api.studio_ground.labels=['x','z'];
E.filmWords.film.ground={full:'studio_ground',fields:['x','z'],defaults:[],required:2,value:true};
// A photo program records edits of one picture, each one statement. Only the photo engine opens
// files. Every edit ends with the same five: where (mask), how much (opacity), how it is laid
// over what was there (blend), whether it counts (on), and a name that stays when it is moved.
// name: [types, names of the arguments, usual values from the end]. EDIT marks an edit.
{
  const EDIT=[['text','num','text','bool','text'],['mask','opacity','blend','on','name'],['',100,'normal',true,'']];
  const MASK=[['text','bool'],['how','invert'],['add',false]];
  const list={
    open:['text text int int','file profile frame samples',['auto',0,64]],
    canvas:['num num text','width height hex',['none']],
    crop:['num num num num num text','x y width height turn flip',[0,0,0,0,0,'none']],
    size:['num num','width height',[0]],
    display:['text num','curve contrast',['auto',0]],
    exposure:['num','stops',[],EDIT],white:['num num','kelvin tint',[0],EDIT],contrast:['num num','amount pivot',[18],EDIT],
    curve:['text text','points channel',['all'],EDIT],levels:['num num num num num text','black white gamma low high channel',[0,100,1,0,100,'all'],EDIT],
    tone:['num num num num','highlights shadows whites blacks',[0,0,0,0],EDIT],
    saturation:['num','amount',[],EDIT],vibrance:['num','amount',[],EDIT],
    hsl:['text num num num num','hex hue saturation lightness width',[0,0,0,60],EDIT],recolor:['text text','fromHex toHex',[],EDIT],
    monochrome:['num num num','red green blue',[26,68,6],EDIT],
    sharpen:['num num num','amount radius threshold',[1,0],EDIT],blur:['num','radius',[],EDIT],
    grain:['num num num int','amount size color seed',[1.5,0,1],EDIT],vignette:['num num num num','amount size softness roundness',[35,60,0],EDIT],
    layer:['text num num num num num text','file x y width height turn profile',[0,0,0,0,0,'auto'],EDIT],
    fill:['text','hex',[],EDIT],gradient:['text text num num num num text','fromHex toHex x1 y1 x2 y2 shape',['linear'],EDIT],
    rect:['num num num num text num num','x y width height hex round turn',[0,0],EDIT],ellipse:['num num num num text num','centerX centerY width height hex turn',[0],EDIT],
    polygon:['text text','points hex',[],EDIT],line:['text num text','points width hex',[],EDIT],
    text:['text num num num text text text num num num','text x y size hex font align tracking leading turn',['000000','','left',0,1.2,0],EDIT],
    group:['','',[],EDIT],end_group:['','',[]],
    heal:['text num num num num','stroke radius fromX fromY hardness',[60],EDIT],clone:['text num num num num','stroke radius fromX fromY hardness',[60],EDIT],
    remove:['text num num','stroke radius hardness',[60],EDIT],patch:['text num num','stroke radius hardness',[60],EDIT],
    mask_rect:['text num num num num num num num','mask x y width height round turn feather',[0,0,0],MASK],
    mask_ellipse:['text num num num num num num','mask centerX centerY width height turn feather',[0,0],MASK],
    mask_linear:['text num num num num','mask x1 y1 x2 y2',[],MASK],mask_radial:['text num num num num','mask centerX centerY radius inner',[0],MASK],
    mask_brush:['text text num num num','mask stroke radius hardness flow',[40,50,100],MASK],
    mask_color:['text text num num num num','mask hex range soft light sample',[4,3,10,0],MASK],mask_light:['text num num num num','mask from to soft sample',[10,0],MASK],
    mask_use:['text text','mask other',[],MASK],
    mask_feather:['text num','mask radius',[]],mask_grow:['text num','mask radius',[]],mask_invert:['text','mask',[]],
    export:['text num num int text num num text num text num','file width height depth profile quality sharpen metadata dpi backgroundHex dither',[0,0,0,'auto',92,0,'basic',0,'ffffff',1]],
  };
  const words=E.filmWords.photo=Object.create(null);
  define('photo_begin','text','void',(h,title)=>{
    if(!h.film?.photo)throw Error('This is a photo. Run it with eid photo');
    h.film.edits.push({photo:true,kind:'begin',values:[title],line:h.line});
  },'film');
  api.photo_begin.labels=['title'];
  for(const [name,[types,labels,usual,extra]] of Object.entries(list)){
    const own=types?types.split(' '):[],fields=(labels?labels.split(' '):[]).concat(extra?extra[1]:[]),defaults=usual.concat(extra?extra[2]:[]);
    define('photo_'+name,own.concat(extra?extra[0]:[]).join(' '),'void',(h,...values)=>{
      if(!h.film?.photo)throw Error('This is a photo. Run it with eid photo');
      h.film.edits.push({photo:true,kind:name,values,line:h.line,...(h.site&&{site:h.site})});
    },'film');
    api['photo_'+name].labels=fields;
    words[name]={full:'photo_'+name,fields,defaults,required:fields.length-defaults.length};
  }
  // The size of a picture in its own folder, so that places can be written as a part of it.
  for(const [i,side] of ['width','height'].entries()){
    define('photo_'+side,'text','int',(h,file)=>{if(!h.film?.photo)throw Error('This is a photo. Run it with eid photo');return h.film.photo.size(file)[i];},'film');
    api['photo_'+side].labels=['file'];words[side+'_of']={full:'photo_'+side,fields:['file'],defaults:[],required:1};
  }
  words.option=E.filmWords.film.option;words.word=E.filmWords.film.word;
}
// Live native desktop 3D Vulkan engine, PBR asset pipeline, XInput gamepad, and 48 kHz audio bus APIs.
// When running under `eid play` or a standalone desktop build, `host.live` handles these directly;
// in pure Node/test runs they safely record/stub without touching Vulkan.
const liveNoop = () => {};
const liveState = h => h.live || (h.live = {
  cmds: [], pads: new Map(), keys: new Set(), pressed: new Set(),
  mouse: { dx: 0, dy: 0, x: 0, y: 0, down: new Set(), pressed: new Set() },
  dt: 1 / 60, fps: 60, buses: new Map()
});
function defLive(name, params, result, effect, fn) {
  define(name, params, result, fn, effect);
}
// Gamepad (XInput: 0..3 players, axes 0..5 = LX,LY,RX,RY,LT,RT)
defLive('pad_connected', 'int', 'bool', 'input', (h, i) => !!liveState(h).pads.get(i)?.connected);
defLive('pad_axis', 'int int', 'num', 'input', (h, i, ax) => liveState(h).pads.get(i)?.axes?.[ax] ?? 0);
defLive('pad_down', 'int int', 'bool', 'input', (h, i, btn) => !!((liveState(h).pads.get(i)?.buttons ?? 0) & (1 << btn)));
defLive('pad_pressed', 'int int', 'bool', 'input', (h, i, btn) => !!((liveState(h).pads.get(i)?.pressed ?? 0) & (1 << btn)));
defLive('pad_rumble', 'int num num num', 'void', 'input', (h, i, low, high, sec) => {
  liveState(h).cmds.push(['rumble', i, Math.max(0, Math.min(1, low)), Math.max(0, Math.min(1, high)), Math.max(0, sec)]);
});
// Audio Bus Mixer (Master <- Music <- MusicDuck / SFX / Ambience / UI / Voice)
defLive('audio_bus_volume', 'text num', 'void', 'audio', (h, bus, slider01) => {
  const s = Math.max(0, Math.min(1, slider01));
  const db = s <= 0 ? -120 : 20 * Math.log10(s * s);
  liveState(h).buses.set(bus, { slider: s, db });
  liveState(h).cmds.push(['audio_bus', bus, s]);
});
defLive('audio_duck', 'text num num', 'void', 'audio', (h, bus, targetDb, releaseSec) => {
  liveState(h).cmds.push(['audio_duck', bus, targetDb, Math.max(0.05, releaseSec)]);
});
defLive('audio_load_wav', 'int text', 'void', 'audio', (h, slot, p) => liveState(h).cmds.push(['audio_wav', slot, p]));
defLive('audio_play_3d', 'int num num num num num', 'void', 'audio', (h, id, x, y, z, vol, pitchVar) =>
  liveState(h).cmds.push(['audio_3d', id, x, y, z, vol, pitchVar]));
defLive('audio_listener', 'num num num num num num', 'void', 'audio', (h, x, y, z, fx, fy, fz) =>
  liveState(h).cmds.push(['audio_listener', x, y, z, fx, fy, fz]));
defLive('audio_music', 'int num', 'void', 'audio', (h, track, intensity) =>
  liveState(h).cmds.push(['audio_music', track, Math.max(0, Math.min(1, intensity))]));
// Live Desktop 3D Scene & PBR Asset Pipeline
defLive('live_begin', 'int int text int', 'void', 'film', (h, w, hh, title, spp) =>
  liveState(h).cmds.push(['begin', w, hh, title, Math.max(1, Math.min(4, spp | 0))]));
defLive('live_sky', 'num num num num num num text', 'void', 'film', (h, sx, sy, sz, elev, cloud, expo, hdr) =>
  liveState(h).cmds.push(['sky', sx, sy, sz, elev, cloud, expo, hdr]));
defLive('live_ocean', 'num num num num num num', 'void', 'film', (h, levelY, waveH, wind, angle, foam, chop) =>
  liveState(h).cmds.push(['ocean', levelY, waveH, wind, angle, foam, chop]));
defLive('live_wake', 'int num num num num num', 'void', 'film', (h, slot, x, z, yaw, speed, beam) =>
  liveState(h).cmds.push(['wake', slot, x, z, yaw, speed, beam]));
const syncMeshBox = (live, id, meshId, px, py, pz, rx, ry, rz, sx, sy, sz) => {
  const m = live.meshes?.get(meshId);
  if (!m) return;
  const hx = m.hx * Math.abs(sx), hy = m.hy * Math.abs(sy), hz = m.hz * Math.abs(sz);
  const rad = ry * (Math.PI / 180), c = Math.abs(Math.cos(rad)), s = Math.abs(Math.sin(rad));
  const ehx = hx * c + hz * s, ehz = hx * s + hz * c;
  const cy = py + m.oy * sy;
  if (!live.boxMap) live.boxMap = new Map();
  const prev = live.boxMap.get(id);
  const box = { minX: px - ehx, maxX: px + ehx, minY: cy - hy, maxY: cy + hy, minZ: pz - ehz, maxZ: pz + ehz, meshId, sx, sy, sz, hidden: prev ? prev.hidden : false };
  live.boxMap.set(id, box);
  live.boxes = Array.from(live.boxMap.values());
};
defLive('live_glb', 'int text num', 'void', 'film', (h, meshId, p, tall) => {
  const ls = liveState(h);
  if (!ls.meshes) ls.meshes = new Map();
  ls.meshes.set(meshId, { hx: 0.35, hy: Math.abs(tall) * 0.5, hz: 0.35, oy: Math.abs(tall) * 0.5 });
  ls.cmds.push(['glb', meshId, p, tall]);
});
defLive('live_mesh_preset', 'int text num num num', 'void', 'film', (h, meshId, kind, a, b, c) => {
  const ls = liveState(h);
  if (!ls.meshes) ls.meshes = new Map();
  const meta = kind === 'box' ? { hx: Math.abs(a) * 0.5, hy: Math.abs(b) * 0.5, hz: Math.abs(c) * 0.5, oy: 0 }
    : kind === 'sphere' ? { hx: Math.abs(a), hy: Math.abs(a), hz: Math.abs(a), oy: 0 }
    : kind === 'cylinder' ? { hx: Math.abs(a), hy: Math.abs(b) * 0.5, hz: Math.abs(a), oy: 0 }
    : kind === 'human' ? { hx: 0.35, hy: Math.abs(a) * 0.5, hz: 0.35, oy: Math.abs(a) * 0.5 }
    : { hx: 0.5, hy: 0.5, hz: 0.5, oy: 0 };
  ls.meshes.set(meshId, meta);
  ls.cmds.push(['mesh_preset', meshId, kind, a, b, c]);
});
defLive('live_material', 'int text num num num num text text text', 'void', 'film',
  (h, matId, hex, rough, metal, coat, emit, preset, albedo, normal) =>
    liveState(h).cmds.push(['mat', matId, hex, rough, metal, coat, emit, preset, albedo, normal]));
defLive('live_instance', 'int int int num num num num num num num num num', 'void', 'film',
  (h, id, meshId, matId, px, py, pz, rx, ry, rz, sx, sy, sz) => {
    const ls = liveState(h);
    syncMeshBox(ls, id, meshId, px, py, pz, rx, ry, rz, sx, sy, sz);
    ls.profiles?.delete(id);
    ls.cmds.push(['inst', id, meshId, matId, px, py, pz, rx, ry, rz, sx, sy, sz]);
  });
defLive('live_move', 'int num num num num num num num num num', 'void', 'film',
  (h, id, px, py, pz, rx, ry, rz, sx, sy, sz) => {
    const ls = liveState(h);
    const prev = ls.boxMap?.get(id);
    if (prev) syncMeshBox(ls, id, prev.meshId, px, py, pz, rx, ry, rz, sx, sy, sz);
    ls.cmds.push(['move', id, px, py, pz, rx, ry, rz, sx, sy, sz]);
  });
defLive('live_hide', 'int bool', 'void', 'film', (h, id, hidden) => {
  const ls = liveState(h);
  const prev = ls.boxMap?.get(id);
  if (prev) { prev.hidden = !!hidden; ls.boxes = Array.from(ls.boxMap.values()); }
  ls.cmds.push(['hide', id, hidden ? 1 : 0]);
});
defLive('live_camera', 'num num num num num num num num num', 'void', 'film',
  (h, px, py, pz, lx, ly, lz, fov, ap, focus) =>
    liveState(h).cmds.push(['cam', px, py, pz, lx, ly, lz, fov, ap, focus]));
defLive('live_camera_lens', 'num num num num', 'void', 'film',
  (h, fisheye, vignette, chroma, grain) =>
    liveState(h).cmds.push(['cam_lens', fisheye, vignette, chroma, grain]));
defLive('live_camera_collide', 'num num num num num num num', 'void', 'film',
  (h, px, py, pz, ex, ey, ez, margin) =>
    liveState(h).cmds.push(['cam_collide', px, py, pz, ex, ey, ez, margin]));
defLive('live_debug_wireframe', 'bool', 'void', 'film',
  (h, on) => liveState(h).cmds.push(['wireframe', on ? 1 : 0]));
defLive('live_light', 'int num num num num num num num num num num num', 'void', 'film',
  (h, slot, px, py, pz, radius, cr, cg, cb, dx, dy, dz, coneDeg) =>
    liveState(h).cmds.push(['light', slot, px, py, pz, radius, cr, cg, cb, dx, dy, dz, coneDeg]));
defLive('live_hud_rect', 'num num num num text num num', 'void', 'film',
  (h, x, y, w, hh, hex, alpha, r) => liveState(h).cmds.push(['hud_rect', x, y, w, hh, hex, alpha, r]));
defLive('live_hud_bar', 'num num num num num text text', 'void', 'film',
  (h, x, y, w, hh, ratio, fg, bg) => liveState(h).cmds.push(['hud_bar', x, y, w, hh, ratio, fg, bg]));
defLive('live_hud_text', 'text num num num text num int', 'void', 'film',
  // Every line of a text is its own row, 1.3 letters high, so that all screens show the same.
  (h, text, x, y, size, hex, alpha, align) => text.split('\n').forEach((row, i, all) => { if (row || all.length === 1) liveState(h).cmds.push(['hud_text', row, x, y + i * size * 1.3, size, hex, alpha, align]); }));
defLive('live_hud_line', 'num num num num num text num', 'void', 'film',
  (h, x0, y0, x1, y1, w, hex, alpha) => liveState(h).cmds.push(['hud_line', x0, y0, x1, y1, w, hex, alpha]));
defLive('live_key_down', 'int', 'bool', 'input', (h, vk) => liveState(h).keys.has(vk));
defLive('live_key_pressed', 'int', 'bool', 'input', (h, vk) => liveState(h).pressed.has(vk));
defLive('live_mouse_dx', '', 'num', 'input', h => liveState(h).mouse.dx);
defLive('live_mouse_dy', '', 'num', 'input', h => liveState(h).mouse.dy);
defLive('live_mouse_x', '', 'num', 'input', h => liveState(h).mouse.x);
defLive('live_mouse_y', '', 'num', 'input', h => liveState(h).mouse.y);
defLive('live_mouse_down', 'int', 'bool', 'input', (h, btn) => liveState(h).mouse.down.has(btn));
defLive('live_mouse_pressed', 'int', 'bool', 'input', (h, btn) => liveState(h).mouse.pressed.has(btn));
defLive('live_dt', '', 'num', 'clock', h => liveState(h).dt);
defLive('live_fps', '', 'num', 'clock', h => liveState(h).fps);
defLive('live_frame', '', 'void', 'film', h => liveState(h).cmds.push(['frame']));
// Skeletal animation, GPU VFX particles, anchored HUD & raycast query
defLive('live_anim', 'int text num bool', 'void', 'film', (h, instId, clip, t, loop) =>
  liveState(h).cmds.push(['anim', instId, clip, t, loop ? 1 : 0]));
// Anatomical profile, per-tick physiology, reach target, support frame and external impulse.
defLive('live_human','int int','void','film',(h,instance,id)=>{
  const ls=liveState(h), {c,mem}=h.game;
  const used=c.arrays.hm_used;
  if(!used || id<0 || id>=used.n || !new Int32Array(mem.buffer,used.a,used.n)[id])
    throw Error('Call human_create and human_drive before live_human');
  const values=(name,n)=>new Float64Array(mem.buffer,c.arrays[name].a+8*n*id,n);
  const profiles=ls.profiles??=new Map();
  if(profiles.get(instance)!==id){
    ls.cmds.push(['profile',instance,...values('hm_seg_l',13),...values('hm_seg_m',13),...values('hm_seg_i',13)]);
    profiles.set(instance,id);
  }
  ls.cmds.push(['biology',instance,...values('hm_output',16)]);
});
for (const [command,signature] of [
  ['contact','int text num num num num num num num'],
  ['support','int num num num num num num'],
  ['impulse','int num num num']
]) defLive('live_'+command,signature,'void','film',(h,...args)=>liveState(h).cmds.push([command,...args]));
defLive('live_particle', 'int num num num num num num num num', 'void', 'film',
  (h, kind, x, y, z, vx, vy, vz, size, life) =>
    liveState(h).cmds.push(['particle', kind | 0, x, y, z, vx, vy, vz, size, life]));
defLive('live_hud_anchor', 'num num num num num num text num num', 'void', 'film',
  (h, ax, ay, ox, oy, w, hh, hex, alpha, r) =>
    liveState(h).cmds.push(['hud_anchor', ax, ay, ox, oy, w, hh, hex, alpha, r]));
defLive('live_raycast', 'num num num num num num num', 'num', 'film',
  (h, ox, oy, oz, dx, dy, dz, maxDist) => {
    const boxes = liveState(h).boxes;
    if (!boxes || !boxes.length) return -1;
    const len = Math.hypot(dx, dy, dz) || 1;
    const rdx = dx / len, rdy = dy / len, rdz = dz / len;
    const ix = rdx ? 1 / rdx : 1e30, iy = rdy ? 1 / rdy : 1e30, iz = rdz ? 1 / rdz : 1e30;
    let best = maxDist;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b || b.hidden) continue;
      const t1 = (b.minX - ox) * ix, t2 = (b.maxX - ox) * ix;
      const t3 = (b.minY - oy) * iy, t4 = (b.maxY - oy) * iy;
      const t5 = (b.minZ - oz) * iz, t6 = (b.maxZ - oz) * iz;
      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));
      if (tmax >= 0 && tmin <= tmax && tmin < best && tmin >= 0) best = tmin;
    }
    return best < maxDist ? best : -1;
  });
}
// Nominal types share an ABI with the positional host interface.
E.nominal=Object.assign(Object.create(null),{CameraId:'int',MeshId:'int',MaterialId:'int',
  WallTime:'num',Tick:'int',AudioSample:'int',RenderTime:'num'});
for(const space of ['Local','World','Screen'])for(const kind of ['Point','Vector','Direction'])
  E.nominal[space+kind]=space==='Screen'?'vec':'vec3';
for(const [name,labels,ids] of [
  ['live_instance','id mesh material px py pz rx ry rz sx sy sz',{1:'MeshId',2:'MaterialId'}],
  ['live_glb','mesh file height',{0:'MeshId'}],
  ['live_mesh_preset','mesh kind a b c',{0:'MeshId'}],
  ['live_material','material hex rough metal coat emit preset albedo normal',{0:'MaterialId'}],
  ['live_move','id px py pz rx ry rz sx sy sz'],
  ['live_camera','px py pz lx ly lz fov aperture focus'],
  ['live_light','slot px py pz radius r g b dx dy dz cone'],
  ['live_anim','id clip time loop'],['live_raycast','ox oy oz dx dy dz distance']
]) Object.assign(api[name],{labels:labels.split(' '),ids});
E.standard = api;
E.standardEnv = (game, opt) => {
  const env = Object.create(null);
  if (!game.c.standard.length) return env;
  let previous, separator, pieces;
  const documents = new Map(), tables = new Map();
  const host = {
    game,
    live: opt.live,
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
      const site=line>=E.CALL_SITE?game.c.callSites[line-E.CALL_SITE]:null;
      if(site)line=site.line;
      try {
        if(game.presenting && name==='write_text')throw Error('Cannot write files during presentation');
        const args = values.map((v,i) => params[i] === 'text' ? E.textAt(game,v) : v);
        host.line = E.where?.(game.c,line) || line;host.site=site;
        game.observe?.(name,line,args);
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
