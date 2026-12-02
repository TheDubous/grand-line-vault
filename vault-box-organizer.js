/* Grand Line Vault v1.4.9.1 - category-based, read-only physical sorting plans.
   NO persistent storage, Supabase calls, scanner access or inventory mutations. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.VaultBoxOrganizer=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
  const SORTS=[
    ['code','Card code (natural order)'],
    ['name','Card name (A–Z)'],
    ['cost-asc','DON!! cost (low to high)'],
    ['cost-desc','DON!! cost (high to low)'],
    ['set','Set / expansion'],
    ['color','Card color'],
    ['rarity','Card rarity'],
    ['category','Card type (Leader, Character, etc.)'],
    ['trait','First printed Trait / Crew'],
    ['qty-desc','Number of copies (most first)'],
    ['slot','Current box position'],
    ['printing','Exact printing / artwork ID']
  ];
  const GROUPS=[
    ['none','Automatic — use the selected sorting method'],
    ['initial','First letter of card name (A–Z)'],
    ['qty','Number of copies'],
    ['set','Set / expansion'],
    ['color','Color'],
    ['cost','DON!! cost'],
    ['rarity','Rarity'],
    ['category','Card type'],
    ['trait','First Trait / Crew']
  ];
  const SORT_IDS=new Set(SORTS.map(x=>x[0]));
  const GROUP_IDS=new Set(GROUPS.map(x=>x[0]));
  // Share the same read-only canonical printing lookup as Catalog and Inventory.
  const identity=typeof window!=='undefined'?window.CardIdentity:
    (typeof require==='function'?require('./card-identity.js'):null);
  const baseId=value=>identity?.baseId(value)||
    String(value||'').trim().toUpperCase().replace(/(?:_P\d+|_R\d+)+$/g,'');
  const positive=value=>Number.isSafeInteger(Number(value))&&Number(value)>0?Number(value):0;
  const text=value=>String(value??'').trim();
  const numberOf=value=>{if(value===null||value===undefined||value==='')return null;const n=Number(value);return Number.isFinite(n)&&n>=0?n:null;};
  const cmp=(a,b)=>collator.compare(text(a),text(b));
  const csvEscape=value=>{
    let s=text(value);
    // Defuse spreadsheet formulas in user-editable names/slots/notes.
    if(/^[=+\-@\t\r]/.test(s))s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  };
  function prepareRecords(entries,catalog,variants=[]){
    const cards=new Map(),printings=new Map();
    for(const printing of variants||[]){
      if(printing&&printing.id)printings.set(text(printing.id).toUpperCase(),printing);
    }
    for(const card of catalog||[]){
      const id=baseId(card.id);
      if(!cards.has(id)||card.id===id)cards.set(id,card);
    }
    return (entries||[]).filter(e=>e&&positive(e.qty)).map((e,index)=>{
      const base=baseId(e.cardId),card=cards.get(base)||{};
      const cost=numberOf(card.cost),id=text(e.cardId).toUpperCase();
      const exact=printings.get(id)||(id===base?card:null);
      const artwork=/^https:\/\//i.test(exact?.image||'')?exact.image:
        /^https:\/\//i.test(card.image||'')?card.image:'';
      // Show representative base artwork for an unindexed variant, clearly labeled.
      const artStatus=exact?.image?'exact':artwork?'representative':'unavailable';
      return {
        id:text(e.id)||'local-'+index,cardId:id,baseId:base,
        name:(text(e.name)&&text(e.name)!==id)?text(e.name):text(card.name)||base,
        set:base.includes('-')?base.split('-')[0]:'Other',
        cost, color:text(card.colors||e.colors)||'Unknown',
        rarity:text(card.rarity||e.rarity)||'Unknown',
        category:text(card.category)||'Unknown',
        trait:Array.isArray(card.types)&&card.types.length?text(card.types[0]):'Unknown',
        qty:positive(e.qty),slot:text(e.slot),image:artwork,artStatus,originalIndex:index
      };
    });
  }
  function valueOf(item,field){
    switch(field){
      case 'code':return item.baseId;
      case 'name':return item.name;
      case 'cost':return item.cost===null?'Unknown':String(item.cost);
      case 'set':return item.set;
      case 'color':return item.color;
      case 'rarity':return item.rarity;
      case 'category':return item.category;
      case 'trait':return item.trait;
      case 'printing':return item.cardId;
      case 'slot':return item.slot||'Unassigned';
      default:return '';
    }
  }
  function comparator(sort){
    return (a,b)=>{
      let result=0;
      if(sort==='cost-asc'||sort==='cost-desc'){
        const av=a.cost===null?Infinity:a.cost,bv=b.cost===null?Infinity:b.cost;
        // Put unknown costs last in either direction.
        result=a.cost===null?1:b.cost===null?-1:sort==='cost-desc'?bv-av:av-bv;
      }else if(sort==='qty-desc')result=b.qty-a.qty;
      else if(sort==='code')result=cmp(a.baseId,b.baseId);
      else if(sort==='slot')result=cmp(a.slot||'~',b.slot||'~');
      else result=cmp(valueOf(a,sort),valueOf(b,sort));
      return result||cmp(a.baseId,b.baseId)||cmp(a.cardId,b.cardId)||a.originalIndex-b.originalIndex;
    };
  }

  // Short, meaningful physical divider heading. Never use generic
  // "Section 1" as the only description of what cards a divider contains.
  function sectionHeading(section,sort,group){
    const first=section.rows[0],last=section.rows[section.rows.length-1];
    if(!first||!last)return section.id;
    const range=(a,b)=>a===b?String(a):String(a)+' - '+String(b);
    const groupLabel=String(section.groupKey||'Unknown');
    if(group!=='none'){
      if(group==='cost')return 'DON!! COST '+groupLabel;
      if(group==='set')return 'SET '+groupLabel;
      if(group==='initial')return 'NAME '+groupLabel.toUpperCase();
      if(group==='qty')return 'COPIES '+groupLabel;
      if(group==='trait')return 'TRAIT '+groupLabel;
      return groupLabel.toUpperCase(); // e.g. RED, RARE, CHARACTER
    }
    switch(sort){
      case 'code':return 'CODE '+range(first.baseId,last.baseId);
      case 'printing':return 'PRINT '+range(first.cardId,last.cardId);
      case 'name':return 'NAME '+range(first.name.slice(0,1).toUpperCase(),last.name.slice(0,1).toUpperCase());
      case 'cost-asc':case 'cost-desc':
        return 'DON!! COST '+range(first.cost??'Unknown',last.cost??'Unknown');
      case 'set':return 'SET '+range(first.set,last.set);
      case 'color':return 'COLOR '+range(first.color,last.color).toUpperCase();
      case 'rarity':return 'RARITY '+range(first.rarity,last.rarity).toUpperCase();
      case 'category':return 'TYPE '+range(first.category,last.category).toUpperCase();
      case 'trait':return 'TRAIT '+range(first.trait,last.trait);
      case 'qty-desc':return 'COPIES '+range(first.qty,last.qty);
      case 'slot':return 'CURRENT POSITION ORDER';
      default:return 'CODE '+range(first.baseId,last.baseId);
    }
  }


  // Without an explicit grouping choice, group by the actual sorting category.
  // Never split a DON!! cost (or color/set/name group) merely because it has
  // 50, 100, 200 or more physical copies.
  function automaticGroup(sort){
    if(sort==='cost-asc'||sort==='cost-desc')return 'cost';
    if(sort==='name')return 'initial';
    if(sort==='code'||sort==='printing'||sort==='set')return 'set';
    if(sort==='qty-desc')return 'qty';
    if(['color','rarity','category','trait'].includes(sort))return sort;
    return 'none';
  }
  function groupValue(row,group){
    if(group==='initial')return row.name.trim().slice(0,1).toUpperCase()||'#';
    if(group==='qty')return String(row.qty);
    return group==='none'?'':valueOf(row,group);
  }
  function buildPlan(entries,catalog,options={}){
    const sort=SORT_IDS.has(options.sort)?options.sort:'code';
    const group=GROUP_IDS.has(options.group)?options.group:'none';
    const effectiveGroup=group==='none'?automaticGroup(sort):group;
    const descending=options.descending===true;
    const rows=prepareRecords(entries,catalog,options.variants);
    const compareSorted=comparator(sort);
    rows.sort((a,b)=>{
      if(effectiveGroup!=='none'){
        let groupOrder=0;
        if(effectiveGroup==='cost'){
          groupOrder=a.cost===null&&b.cost===null?0:a.cost===null?1:b.cost===null?-1:
            (sort==='cost-desc'?b.cost-a.cost:a.cost-b.cost);
          // Keep the unknown-cost section at the end in both directions.
          if(descending&&a.cost!==null&&b.cost!==null)groupOrder=-groupOrder;
        }else if(effectiveGroup==='qty'){
          groupOrder=a.qty-b.qty;
          if(sort==='qty-desc')groupOrder=-groupOrder;
          if(descending)groupOrder=-groupOrder;
        }else{
          groupOrder=cmp(groupValue(a,effectiveGroup),groupValue(b,effectiveGroup));
          if(descending)groupOrder=-groupOrder;
        }
        if(groupOrder)return groupOrder;
      }
      const order=compareSorted(a,b);
      // Preserve unknown-cost-last even when reversing within a group.
      if(descending&&sort.startsWith('cost-')&&(a.cost===null)!==(b.cost===null))return order;
      return descending?-order:order;
    });
    const sections=[];
    let section=null;
    for(const row of rows){
      const label=groupValue(row,effectiveGroup);
      // Sections are based on category, NEVER on copy count.
      if(!section||section.groupKey!==label){
        section={number:sections.length+1,id:'S'+String(sections.length+1).padStart(2,'0'),
          groupKey:label,label:'',copies:0,rows:[]};
        sections.push(section);
      }
      const position=section.id+'-'+String(section.rows.length+1).padStart(3,'0');
      section.rows.push({...row,section:section.id,position,sectionLabel:''});
      section.copies+=row.qty;
    }
    for(const s of sections){
      s.label=sectionHeading(s,sort,effectiveGroup);
      s.rows.forEach(row=>row.sectionLabel=s.label);
    }
    return {
      sort,group,effectiveGroup,descending,
      count:rows.length,copies:rows.reduce((n,r)=>n+r.qty,0),
      sections,rows:sections.flatMap(s=>s.rows),
      unknownCost:rows.filter(r=>r.cost===null).length
    };
  }
  function csv(plan,boxName='Selected box'){
    const headings=['Box','Section','Section label','Suggested position','Current position','Printed card code','Base card code','Card name','Copies','Set','DON!! cost','Color','Rarity','Card type','Trait'];
    const data=plan.rows.map(r=>[
      boxName,r.section,r.sectionLabel,r.position,r.slot,r.cardId,r.baseId,r.name,
      r.qty,r.set,r.cost===null?'':r.cost,r.color,r.rarity,r.category,r.trait
    ]);
    return '\ufeff'+[headings,...data].map(line=>line.map(csvEscape).join(',')).join('\r\n')+'\r\n';
  }
  function codes(plan){
    return plan.rows.map(row=>row.qty+'x'+row.cardId+'  '+row.position).join('\n');
  }
  return {SORTS,GROUPS,baseId,prepareRecords,buildPlan,csv,codes};
});