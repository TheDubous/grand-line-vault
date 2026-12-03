/* 1.5.5: pure read-only deck planning. Physical printings remain unchanged. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DeckPlanning=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const base=v=>String(v||'').trim().toUpperCase().replace(/(?:_P\d+|_R\d+)+$/g,'');
const qty=v=>Number.isSafeInteger(Number(v))&&Number(v)>0?Number(v):0;
function requirements(deck){
 const map=new Map();
 for(const row of deck?.cards||[]){const id=base(row.cardId),n=qty(row.qty);if(id&&n)map.set(id,(map.get(id)||0)+n);}
 return [...(deck?.leaderId?[{cardId:base(deck.leaderId),qty:1,leader:true}]:[]),...[...map].map(([cardId,qty])=>({cardId,qty,leader:false}))];
}
function reserved(decks,excludeId){
 const result=new Map();
 for(const d of decks||[]){if(!d.reserved||(excludeId&&d.id===excludeId))continue;for(const r of requirements(d))result.set(r.cardId,(result.get(r.cardId)||0)+r.qty);}
 return result;
}
function inventoryMap(entries){
 const result=new Map();
 for(const e of entries||[]){const id=base(e.cardId),n=qty(e.qty);if(id&&n)result.set(id,(result.get(id)||0)+n);}
 return result;
}
function freeInventory(entries,decks,excludeId){
 const locks=reserved(decks,excludeId),own=inventoryMap(entries);
 return [...own].map(([cardId,qty])=>({cardId,qty:Math.max(0,qty-(locks.get(cardId)||0))})).filter(e=>e.qty>0);
}
function analyze(deck,entries,decks,{excludeId=deck?.id,price=()=>null}={}){
 const own=inventoryMap(entries),locks=reserved(decks,excludeId),used=new Map(),rows=[];
 for(const r of requirements(deck)){
  const already=used.get(r.cardId)||0,have=Math.max(0,(own.get(r.cardId)||0)-already),free=Math.max(0,have-(locks.get(r.cardId)||0));
  const owned=Math.min(r.qty,have),available=Math.min(r.qty,free),missing=r.qty-owned,shortage=r.qty-available;
  used.set(r.cardId,already+r.qty);
  const p=shortage?price(r.cardId):null,unit=typeof p?.value==='number'&&Number.isFinite(p.value)&&p.value>0?p.value:null;
  rows.push({...r,owned,available,missing,shortage,reservedConflict:shortage-missing,unitPrice:unit,sourceDate:p?.date||'',priceDays:p?.count||0,estimated:shortage&&unit!==null?unit*shortage:null});
 }
 const main=rows.filter(r=>!r.leader),leader=rows.find(r=>r.leader)||null;
 const sum=(rs,k)=>rs.reduce((n,r)=>n+r[k],0);
 const total=sum(main,'qty'),missing=sum(rows,'missing'),shortage=sum(rows,'shortage'),unpriced=sum(rows.filter(r=>r.shortage&&r.unitPrice===null),'shortage');
 return {rows,leader,total,unfilled:Math.max(0,50-total),ownedMain:sum(main,'owned'),freeMain:sum(main,'available'),missing,shortage,conflicts:shortage-missing,unpriced,priced:shortage-unpriced,estimate:shortage===0?0:shortage===unpriced?null:sum(rows.map(r=>({...r,estimated:r.estimated||0})),'estimated'),ready:Boolean(leader&&total===50&&shortage===0)};
}
function pick(deck,entries,decks,locations){
 const locks=reserved(decks,deck?.id),byBase=new Map(),loc=new Map((locations||[]).map(l=>[l.id,l.name])),groups=new Map(),missing=[];
 for(const e of entries||[]){if(!qty(e.qty))continue;const id=base(e.cardId);if(!byBase.has(id))byBase.set(id,[]);byBase.get(id).push({...e,left:qty(e.qty)});}
 for(const rows of byBase.values())rows.sort((a,b)=>(loc.get(a.locationId)||'').localeCompare(loc.get(b.locationId)||'',undefined,{numeric:true})||String(a.slot||'').localeCompare(String(b.slot||''))||String(a.id).localeCompare(String(b.id)));
 for(const [id,rows] of byBase){let lock=locks.get(id)||0;for(const e of rows){const n=Math.min(lock,e.left);e.left-=n;lock-=n;}}
 for(const r of requirements(deck)){
  let remaining=r.qty;
  for(const e of byBase.get(r.cardId)||[]){if(!remaining)break;const n=Math.min(remaining,e.left);if(!n)continue;e.left-=n;remaining-=n;if(!groups.has(e.locationId))groups.set(e.locationId,{id:e.locationId,name:loc.get(e.locationId)||'Unsorted',rows:[]});groups.get(e.locationId).rows.push({key:r.cardId+':'+e.id+':'+(r.leader?'leader':'main'),cardId:r.cardId,printingId:e.cardId,name:e.name||r.cardId,count:n,slot:e.slot||''});}
  if(remaining)missing.push({cardId:r.cardId,name:r.cardId,count:remaining});
 }
 const sorted=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
 return {groups:sorted,rows:sorted.flatMap(g=>g.rows),missing};
}
function wantedText(plan){return plan.rows.filter(r=>r.shortage).map(r=>r.shortage+'x'+r.cardId).join('\n')+(plan.shortage?'\n':'');}
return {base,requirements,reserved,inventoryMap,freeInventory,analyze,pick,wantedText};
});
