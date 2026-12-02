/* v1.4.5 — precise card trait search, independent of DOM and database. */
(function(root,factory){
  const search=factory();
  if(typeof module==='object'&&module.exports)module.exports=search;
  else root.CardSearch=search;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  function key(value){
    return String(value??'').normalize('NFKC').toLowerCase()
      .replace(/[\u2010-\u2015]/g,'-').replace(/[^a-z0-9]+/g,' ')
      .replace(/\s+/g,' ').trim();
  }
  function traitKey(value){
    return key(value).split(' ').map(word=>{
      // Searching "Animals" should find the Animal tag, never Animal Kingdom Pirates.
      // Also handle other simple plurals like Supernovas without fuzzy substrings.
      if(word.length>4&&word.endsWith('s')&&!/(ss|us)$/.test(word))return word.slice(0,-1);
      return word;
    }).join(' ');
  }
  function traitTerms(query){
    return String(query||'').split(',').map(traitKey).filter(Boolean);
  }
  function matchesTraits(types,query,mode='any'){
    const terms=traitTerms(query);
    if(!terms.length)return true;
    const available=new Set((Array.isArray(types)?types:[]).map(traitKey));
    const present=term=>available.has(term);
    return mode==='all'?terms.every(present):terms.some(present);
  }
  return {key,traitKey,traitTerms,matchesTraits};
});