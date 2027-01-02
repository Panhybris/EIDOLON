'use strict';
// Pair the compiler's live types with semantic names for editors and the CLI.
module.exports=function schema(api,group='all'){
  if(!['studio','film','photo','all'].includes(group)) throw Error('Use schema [studio|film|photo|all]');
  const functions=[];
  for(const [name,{params,result,effect}] of Object.entries(api)){
    const [kind]=name.split('_');
    const control=name==='film_num'||name==='film_text';
    if(group!=='all' && kind!==group && !control)continue;
    const label=api[name].labels;
    if((kind==='studio'||kind==='film'||kind==='photo') && label?.length!==params.length)throw Error('Missing parameter names for '+name);
    functions.push({name,parameters:params.map((type,i)=>({name:label?.[i]??'arg'+(i+1),type:api[name].ids?.[i]||type})),result,effect});
  }
  return {version:1,group,functions};
};
