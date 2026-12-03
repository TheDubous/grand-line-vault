/* Advanced recommendations: pure, local, no writes. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./deck-intelligence.js'):root.DeckIntelligence);if(typeof module==='object'&&module.exports)module.exports=api;else root.AdvancedIntel=api;})(typeof globalThis!=='undefined'?globalThis:this,function(I){
'use strict';
const base=s=>String(s||'').trim().toUpperCase().replace(/(?:_[PR]\d+)+$/g,'');
const BANNED=new Set(['OP06-047','OP03-040','OP06-086','ST10-001','OP06-116','OP14-020']);
const PAIRS=[['OP07-115','EB04-058'],['OP11-040','OP11-067'],['OP11-040','OP08-069'],['EB05-001','OP13-001'],['EB05-001','OP01-002']];
const restrictionDate='2026-11-27',restrictionSource='https://en.onepiece-cardgame.com/news/restriction.html';
const fingerprint=d=>base(d.leaderId)+'|'+d.cards.map(c=>base(c.cardId)+':'+c.qty).sort().join('|');
function leaders(catalog,refs=[]){const m=new Map();for(const c of catalog||[])if(c.category==='Leader'&&base(c.id)===c.id.toUpperCase())m.set(base(c.id),c);for(const r of refs)if(!m.has(r.leaderId))m.set(r.leaderId,{id:r.leaderId,name:r.name||r.leaderId,colors:'',unknown:true});return [...m.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));}
function formatOf(s){s=String(s||'').toLowerCase();return /extra/.test(s)?'extra':/standard/.test(s)?'standard':/casual|experimental|manual/.test(s)?'casual':'unknown';}
function conflicts(ids,id){return BANNED.has(id)||PAIRS.some(([a,b])=>(id===a&&ids.has(b))||(id===b&&ids.has(a)));}
function restrictions(d){const ids=new Set([base(d.leaderId),...d.cards.map(c=>base(c.cardId))]);return [...ids].filter(id=>BANNED.has(id)).map(id=>'Banned: '+id).concat(PAIRS.filter(([a,b])=>ids.has(a)&&ids.has(b)).map(([a,b])=>'Banned pair: '+a+' + '+b));}
function legality(d,catalog){const check=I.guard(d,catalog,true),errors=[...new Set([...check.errors,...restrictions(d)])];return {errors,state:errors.length?'conflict':check.warnings.some(w=>/Unknown card|not present/.test(w))?'unknown':'screened',note:'Checks structure, colors and the '+restrictionDate+' ban snapshot only; rotation, release and event eligibility not certified.'};}
function dedupe(refs){const map=new Map();for(const r of refs){const d=I.normalize(r);if(!d)continue;const key=fingerprint(d),prior=map.get(key);const appearances=Array.isArray(r.appearances)?r.appearances:[];const formats=new Set([d.format,...(r.formats||[])]);const sources=new Map();for(const a of [...(prior?.appearances||[]),...appearances,{id:d.id,source:d.source,url:d.url,event:d.event,eventDate:d.eventDate,placing:d.placing,format:d.format,player:d.player,players:d.players}])if(a&&a.id)sources.set(a.id,a);
const recent=!prior||String(d.eventDate)>String(prior.eventDate)?d:prior;map.set(key,{...recent,formats:[...new Set([...(prior?.formats||[]),...formats])],appearances:[...sources.values()]});}return [...map.values()];}
const weights={balanced:{'Searcher':3,'Card draw':3,'Blocker':2,'2000 counter':2,'Removal':2,'Early play':2,'Finisher':1},aggressive:{'Rush':5,'Early play':4,'Power/pressure':3,'Searcher':2,'Card draw':2,'2000 counter':1},control:{'Removal':5,'Rest control':3,'Blocker':3,'Cost reduction':3,'Card draw':2,'2000 counter':2,'Finisher':2}};
function profile(c,leader,style){const roles=I.roles(c),w=weights[style]||weights.balanced,traits=(c.types||[]).map(x=>x.toLowerCase()),fx=String(leader.effect||'').toLowerCase(),shared=(leader.types||[]).filter(x=>traits.includes(x.toLowerCase()));const mentions=traits.filter(x=>fx.includes(x));const name=String(leader.name||'').toLowerCase();const explicit=name&&String(c.effect||'').toLowerCase().includes(name);return {score:[...roles].reduce((n,r)=>n+(w[r]||0),0)+shared.length*3+mentions.length*5+(explicit?5:0),roles:[...roles],shared,mentions};}
function styleScore(d,map,style){return d.cards.reduce((n,r)=>{const c=map.get(base(r.cardId));return n+(c?profile(c,map.get(d.leaderId)||{},style).score*r.qty:0);},0);}
function rank(refs,{catalog=[],inventory=[],price=()=>null,mode='collection',style='balanced',format='all',legal='all',leader='all',maxMissing=99}={}){
 const own=I.ownedMap(inventory),map=I.catalogMap(catalog),priceCache=new Map(),profileCache=new Map(),rows=[];
 for(const ref of refs){
  if(leader==='owned'&&!own.get(ref.leaderId)||leader==='missing-leader'&&own.get(ref.leaderId)||!['all','owned','missing-leader'].includes(leader)&&leader!==ref.leaderId)continue;
  if(format!=='all'&&!(ref.formats||[ref.format]).some(f=>formatOf(f)===format))continue;
  const check=legal==='all'?null:legality(ref,catalog);if(check&&check.state!==legal)continue;
  const missing=[];let ownedCopies=0;for(const c of ref.cards){const have=Math.min(c.qty,own.get(c.cardId)||0);ownedCopies+=have;if(have<c.qty)missing.push({id:c.cardId,qty:c.qty-have});}
  const leaderOwned=own.get(ref.leaderId)||0;if(!leaderOwned)missing.push({id:ref.leaderId,qty:1});
  const shortage=missing.reduce((n,x)=>n+x.qty,0);if(shortage>maxMissing)continue;
  let cost=0,unpriced=0;for(const x of missing){if(!priceCache.has(x.id))priceCache.set(x.id,price(x.id));const v=priceCache.get(x.id)?.value;if(typeof v==='number'&&Number.isFinite(v)&&v>0)cost+=v*x.qty;else unpriced+=x.qty;}
  rows.push({ref,coverage:{ownedCopies,leaderOwned,missingCopies:50-ownedCopies,coverage:ownedCopies*2},shortage,cost,unpriced,style:ref.cards.reduce((sum,r)=>{const key=ref.leaderId+'|'+r.cardId;if(!profileCache.has(key)){const card=map.get(r.cardId);profileCache.set(key,card?profile(card,map.get(ref.leaderId)||{},style).score:0);}return sum+profileCache.get(key)*r.qty;},0)});
 }
 const newest=(a,b)=>String(b.ref.eventDate).localeCompare(String(a.ref.eventDate));
 return rows.sort((a,b)=>{if(mode==='budget'){const x=Number(a.unpriced>0)-Number(b.unpriced>0);if(x)return x;if(!a.unpriced&&!b.unpriced&&a.cost!==b.cost)return a.cost-b.cost;}if(mode==='recent'){const x=newest(a,b);if(x)return x;}if(mode==='style'&&a.style!==b.style)return b.style-a.style;return a.shortage-b.shortage||b.style-a.style||newest(a,b)||a.ref.id.localeCompare(b.ref.id);});
}
function generate(leaderId,{catalog=[],inventory=[],style='balanced',ownedOnly=true,price=()=>null}={}){
 const map=I.catalogMap(catalog),leader=map.get(base(leaderId)),own=I.ownedMap(inventory);
 if(!leader||leader.category!=='Leader')throw Error('Choose a known catalog Leader');
 if(BANNED.has(base(leaderId)))throw Error('Leader is banned under the current restriction snapshot; browse historical references instead.');
 const candidates=[];for(const c of map.values()){const id=base(c.id);if(!['Character','Event','Stage'].includes(c.category)||!I.matchesLeader(c,leader)||conflicts(new Set([base(leaderId)]),id))continue;const cap=ownedOnly?Math.min(4,own.get(id)||0):4;if(!cap)continue;const f=profile(c,leader,style);candidates.push({id,c,cap,...f,owned:own.get(id)||0});}
 const picked=new Map(),ids=new Set([base(leaderId)]),roles=new Map(),curve=new Map();let total=0;
 while(total<50){let best=null,bestScore=-Infinity;for(const c of candidates){const n=picked.get(c.id)||0;if(n>=c.cap||conflicts(ids,c.id))continue;const cost=Number(c.c.cost),bucket=cost<=3?'early':cost<=6?'mid':'late';const target=bucket==='early'?(style==='aggressive'?25:20):bucket==='mid'?20:(style==='aggressive'?5:10);const scarcity=c.roles.reduce((a,r)=>a+((roles.get(r)||0)<8?0.65:0),0);const score=c.score+scarcity+Math.max(0,target-(curve.get(bucket)||0))*.18+(n<Math.min(c.owned,4)?3:0)-n*.4;if(score>bestScore||(score===bestScore&&c.id<best?.id)){best=c;bestScore=score;}}
 if(!best)break;const cost=Number(best.c.cost),bucket=cost<=3?'early':cost<=6?'mid':'late';picked.set(best.id,(picked.get(best.id)||0)+1);ids.add(best.id);for(const r of best.roles)roles.set(r,(roles.get(r)||0)+1);curve.set(bucket,(curve.get(bucket)||0)+1);total++;}
 const cards=[...picked].map(([cardId,qty])=>({cardId,qty}));
 return {id:'experimental-'+base(leaderId)+'-'+style,leaderId:base(leaderId),name:leader.name+' · '+style+' experiment',cards,source:'Local heuristic generator',sourceType:'experimental',format:'casual',eventDate:'',placing:null,explanation:'Uses compatible colors, Leader trait/effect text, heuristic role weights, cost curve and counter roles. Not a tested combo or tournament result.',unfilled:50-total};
}
return {leaders,formatOf,restrictions,legality,dedupe,fingerprint,rank,generate,restrictionDate,restrictionSource};
});
