#!/usr/bin/env node
/**
 * Refresh a public, provenance-rich sample of real One Piece tournament decklists.
 * Uses Limitless' documented tournament API (no access token). Strict validation:
 * never produce incomplete/fictional decks and never overwrite good data with
 * a failed or empty sync.
 * Docs: https://docs.limitlesstcg.com/developer/tournaments.html
 */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';

const ROOT='https://play.limitlesstcg.com/api';
const OUT=resolve('data/recommended-decks.json');
const ID=/^(?:OP|EB|ST|PRB)\d{1,3}-\d{2,4}$|^P-\d{2,4}$/;
const now=new Date();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const asId=s=>String(s||'').trim().toUpperCase().replace(/(?:_[PR]\d+)+$/g,'');
function cardId(c){
 if(!c||typeof c!=='object')return '';
 const id=asId(c.cardId||c.id||(c.set&&c.number!=null?String(c.set)+'-'+String(c.number):''));
 return ID.test(id)?id:'';
}
function parseDecklist(raw){
 if(!raw)return null;
 let leader='',cards=[];
 if(typeof raw==='object'&&!Array.isArray(raw)){
   leader=cardId(raw.leader);
   for(const group of ['character','event','stage']){
     for(const item of Array.isArray(raw[group])?raw[group]:[]){
       const id=cardId(item),qty=Number(item.count??item.qty??1);
       if(!id)return null;cards.push({cardId:id,qty});
     }
   }
 }else if(typeof raw==='string'){
   const lines=raw.replaceAll(';','\n').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
   const ids=[];
   for(const line of lines){
     const match=/^(\d{1,2})\s*[xX×]?\s*((?:OP|EB|ST|PRB)\d{1,3}-\d{2,4}|P-\d{2,4})$/i.exec(line);
     if(!match)return null;
     ids.push({cardId:asId(match[2]),qty:Number(match[1])});
   }
   if(ids[0]?.qty===1){leader=ids[0].cardId;cards=ids.slice(1);}
 }else return null;
 if(!leader||!cards.length)return null;
 const byId=new Map();
 for(const row of cards){
   if(!ID.test(row.cardId)||!Number.isInteger(row.qty)||row.qty<1||row.qty>4)return null;
   byId.set(row.cardId,(byId.get(row.cardId)||0)+row.qty);
 }
 if([...byId.values()].some(qty=>qty>4))return null;
 if([...byId.values()].reduce((n,q)=>n+q,0)!==50)return null;
 return {leaderId:leader,cards:[...byId].map(([cardId,qty])=>({cardId,qty}))};
}
async function getJson(path){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),19000);
 try{
   const response=await fetch(ROOT+path,{headers:{'Accept':'application/json','User-Agent':'GrandLineVault/1.4-deck-recommender'} ,signal:controller.signal});
   if(!response.ok)throw Error(path+' HTTP '+response.status);
   const remaining=response.headers.get('x-ratelimit-remaining');if(remaining!==null&&Number(remaining)<=1)throw Error('Rate limit nearly exhausted; retain archive and retry next scheduled run');
   return await response.json();
 }finally{clearTimeout(timeout);}
}
export function mergeArchive(oldRows,newRows){
 const groups=new Map();
 for(const d of [...oldRows,...newRows]){
  if(!d||!ID.test(d.leaderId)||!Array.isArray(d.cards))continue;
  const counts=new Map();let valid=true;
  for(const r of d.cards){if(!ID.test(r.cardId)||!Number.isInteger(r.qty)||r.qty<1||r.qty>4||r.cardId===d.leaderId){valid=false;break;}counts.set(r.cardId,(counts.get(r.cardId)||0)+r.qty);}
  if(!valid||[...counts.values()].some(n=>n>4)||[...counts.values()].reduce((a,b)=>a+b,0)!==50)continue;
  const key=d.leaderId+'|'+[...counts].sort((a,b)=>a[0].localeCompare(b[0])).map(([id,n])=>id+':'+n).join('|');
  const previous=groups.get(key),appearances=new Map();
  const appearance={id:d.id,source:d.source,url:d.url,event:d.event,eventDate:d.eventDate,placing:d.placing,format:d.format,player:d.player,players:d.players};
  for(const a of [...(previous?.appearances||[]),...(d.appearances||[]),appearance])if(a?.id)appearances.set(a.id,a);
  const recent=!previous||String(d.eventDate)>String(previous.eventDate)?d:previous;
  groups.set(key,{...recent,cards:[...counts].map(([cardId,qty])=>({cardId,qty})),formats:[...new Set([...(previous?.formats||[]),...(d.formats||[]),d.format||'unknown'])],appearances:[...appearances.values()]});
 }
 return [...groups.values()].sort((a,b)=>String(b.eventDate).localeCompare(String(a.eventDate))||a.id.localeCompare(b.id));
}
export async function collect({get=getJson,wait=sleep,old={},pages=4,eventLimit=40}={}){
 const pageSize=50,events=new Map(),historyPage=Math.max(2,Number(old.nextHistoryPage)||2);
 let nextHistoryPage=historyPage;
 // Always scan the newest page; progressively backfill older events without a date cutoff.
 for(const page of [1,...Array.from({length:pages-1},(_,i)=>historyPage+i)]){
  await wait(1000);
  let rows;try{rows=await get('/tournaments?game=OP&limit='+pageSize+'&page='+page);}catch(err){console.warn('Page failed',page,String(err));break;}
  if(!Array.isArray(rows))throw Error('Unexpected tournament response');
  for(const e of rows)if(e?.id&&e.game==='OP'&&Number(e.players)>=4&&Number.isFinite(Date.parse(e.date)))events.set(e.id,e);
  if(page>1){nextHistoryPage=rows.length<pageSize?2:page+1;if(rows.length<pageSize)break;}
 }
 const seen=new Set(old.processedEvents||[]),decks=[],processed=new Set(seen);
 // Keep a rotating backlog of discovered events; do not skip unprocessed pages.
 const pending=new Map((old.pendingEvents||[]).filter(e=>e?.id).map(e=>[e.id,e]));
 for(const e of events.values())if(!seen.has(e.id))pending.set(e.id,e);
 const queue=[...pending.values()].filter(e=>!seen.has(e.id)).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 for(const event of queue.slice(0,eventLimit)){
  await wait(1000);
  let standings;try{standings=await get('/tournaments/'+encodeURIComponent(event.id)+'/standings');}catch(e){console.warn('Skipping',event.id,String(e));continue;}
  if(!Array.isArray(standings)||!standings.length)continue;
  let found=0;
  for(const row of standings){
   const placing=Number(row.placing);if(!Number.isInteger(placing)||placing<1)continue;
   const list=parseDecklist(row.decklist);if(!list)continue;
   const player=String(row.player||'unknown').slice(0,120);if(player==='unknown')continue;
   found++;decks.push({id:String(event.id)+':'+player,leaderId:list.leaderId,cards:list.cards,name:String(row.deck?.name||row.decklist?.leader?.name||list.leaderId).slice(0,100),player:String(row.name||player).slice(0,100),placing,event:String(event.name||'Limitless event').slice(0,130),eventDate:String(event.date||'').slice(0,40),players:Number(event.players),source:'Limitless TCG',sourceType:'tournament',url:'https://play.limitlesstcg.com/tournament/'+encodeURIComponent(event.id)+'/player/'+encodeURIComponent(player)+'/decklist',format:String(event.format||'unknown'),legality:'not-verified',collectedAt:now.toISOString()});
  }
  // Old finished events with no public lists are recorded as inspected; recent ones retried.
  if(found||Date.now()-Date.parse(event.date)>14*86400000){processed.add(event.id);pending.delete(event.id);}
 }
 return {decks,processedEvents:[...processed],pendingEvents:[...pending.values()].filter(e=>!processed.has(e.id)),nextHistoryPage};
}
async function main(){
 const old=JSON.parse(await readFile(OUT,'utf8').catch(()=>'{ "decks":[] }'));
 const result=await collect({old});
 // Optional curator-supplied references; never scrape unapproved websites or assert their tournament performance.
 const curated=JSON.parse(await readFile(resolve('data/approved-deck-references.json'),'utf8').catch(()=>'{ "decks":[] }'));
 const allowedSources=new Set(['Bandai recommended decks','One Piece Top Decks','Egman Events','OPTCG.ONE','OPTCG.GG','GumGum.gg','User contributed']);
 const extra=(curated.decks||[]).filter(d=>d.approvedForReuse===true&&allowedSources.has(d.source)&&/^https:\/\//.test(d.url||'')).map(d=>({...d,sourceType:'manual',legality:'not-verified'}));
 const decks=mergeArchive(old.decks||[],[...result.decks,...extra]);
 if(!decks.length)throw Error('No validated lists; existing archive retained');
 const output={version:2,generatedAt:now.toISOString(),source:'Limitless tournament API + approved curated references',note:'Historical lists retained. Identical builds grouped with all distinct source appearances. Current legality not certified.',processedEvents:result.processedEvents,pendingEvents:result.pendingEvents,nextHistoryPage:result.nextHistoryPage,decks};
 await mkdir(dirname(OUT),{recursive:true});await writeFile(OUT,JSON.stringify(output,null,2)+'\n');
 console.log('Archive:',decks.length,'unique lists;',new Set(decks.map(d=>d.leaderId)).size,'Leaders;',result.decks.length,'new source appearances;',result.pendingEvents.length,'pending events');
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(new URL(import.meta.url).pathname))main().catch(e=>{console.error(e);process.exitCode=1;});
