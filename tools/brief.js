'use strict';
const {signature}=require('./editor');
const groups=[
  [/eclipse|orrery|clockwork|meridian|brass|starburst/i,'starburst glass turn ring arc lathe section knock'],
  [/paper|origami|lighthouse|boat|ocean|\bsea\b|wave|water/i,'facet wave sea tide buoy section arc lathe meteor'],
  [/optic|glass|light wave|prism|refraction|coating|interference/i,'glass iridescence'],
  [/sound|impact|contact|knock/i,'knock'],
  [/fft|math|matrix|linear system|signal|frequency|statistics|least squares|calculation/i,'math_solve math_fft math_ifft math_stats math_product math_fresnel math_wave math_vibration math_delay'],
  [/glass|bowl|ceramic|vase|lathe|cup|glaze|porcelain|bottle|pottery|product|ring|metal/i,'section arc lathe glaze linear cove ring'],
  [/sword|duel|warrior|fight|melee|knight|chapel|parry/i,'nave fencer clash fighter strike rooftop'],
  [/ronin|samurai|shore/i,'ronin shore exchange splash'],
  [/globe|world|planet|crash|break|burst|explode|fracture/i,'fracture globe meteor ring plasma stars'],
  [/traffic|bike|motorcycle|street|boulevard/i,'bike boulevard'],
  [/dynamics|physics|collide|velocity|bounce|drop/i,'body velocity spin key'],
  [/text|titles|lettering|typography/i,'letters text font'],
  [/csv|row|column|table|report/i,'table_rows table_cols table_numeric table_number table_text csv_rows csv_text is_number parse_number trim'],
  [/json|report/i,'json_valid json_number json_string json_get json_has json_count json_format json_at json_put json_object json_quote number_text'],
  [/words|split|search|text/i,'trim char_count starts_with ends_with contains part_count part_at line_count line_at substring replace_all']
];
module.exports=function brief(E,mode,...input){
  const task=input.join(' ').trim();
  if(!['code','studio'].includes(mode)||!task)throw Error('Use brief studio|code followed by a topic');
  const studio=mode==='studio';
  const keep=new Set((studio?'begin sky area lamp camera lens surface paint grade atmosphere track guard key curve rig box ball':'argument arg_count read_stdin has_file read_text write_text').split(' '));
  for(const [condition,names] of groups)if(condition.test(task))for(const name of names.split(' '))keep.add(name);
  const api=require('./schema')(E.standard).functions.filter(fn=>{
    if(studio&&['film_num','film_text'].includes(fn.name))return true;
    if(studio!==fn.name.startsWith('studio_')||fn.name.startsWith('film_'))return false;
    return keep.has(fn.name.replace(/^studio_/,''))||task.includes(fn.name);
  });
  const scene=keep.has('starburst')?'examples/eclipse.eid':keep.has('fencer')?'examples/chapel.eid':keep.has('fracture')?'examples/breakthrough.eid':
    keep.has('bike')?'examples/sundown.eid':keep.has('ronin')?'examples/ferry.eid':keep.has('sea')?'examples/tide.eid':'examples/still_life.eid';
  const source=studio?scene:keep.has('table_rows')?'examples/table.eid':'examples/report.eid';
  return [
    task,'',
    'Example   '+source,
    'Check     node tools/eid.js check '+source,
    studio?'Preview   node tools/eid.js board '+source+' --size 640x360':'Tests     node tools/eid.js test '+source,
    '',
    'Functions',
    ...api.map(signature)
  ].join('\n');
};
