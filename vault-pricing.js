/* Read-only price analytics. No inventory persistence, auth, or cloud writes. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.VaultPricing=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const id=v=>String(v||'').trim().toUpperCase();
const base=v=>id(v).replace(/(?:_P\d+|_R\d+)+$/g,'');
const norm=v=>String(v||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function productUrl(raw,code){if(typeof raw!=='string')return null;const m=raw.match(/^https:\/\/www\.cardmarket\.com\/en\/OnePiece\/Products\/Singles\/([A-Za-z0-9_%.-]+)\/([A-Za-z0-9_%.-]+)$/);return m&&!/(?:Japanese|Non-English|Korean|Chinese)/i.test(m[1])&&m[2].toUpperCase().split(base(code)).length===2?raw:null;}
function prepare(summary,history,catalog,identity){
 if(!summary||!date(summary.updatedAt)||!summary.cards||!history||!Array.isArray(history.dates)||!history.cards||!catalog||typeof catalog!=='object')throw Error('Invalid public price data');
 const dates=history.dates;
 if(!dates.length||dates.length>400||dates.some((d,i)=>!date(d)||(i>0&&d<=dates[i-1]))||dates.at(-1)!==summary.updatedAt)throw Error('Price summary and history have different dates; retry after source refresh');
 const cards=new Map(),prices=new Map(),urls=new Map(),ambiguous=new Set();
 for(const [key,c] of Object.entries(catalog)){
  if(!c||typeof c.name!=='string')continue;
  const code=id(c.id||key);if(!code||id(key)!==code)continue;
  const locked=identity?.lockedName(code);if(locked&&norm(locked)!==norm(c.name))continue;
  if(identity){const image=String(c.image||'');const art=image.match(/\/([^/]+)_EN\.webp$/i);if(!art||id(art[1])!==code)continue;}
  if(cards.has(code)){ambiguous.add(code);continue;}
  cards.set(code,{id:code,name:c.name,image:typeof c.image==='string'?c.image:'',rarity:String(c.rarity||''),set:String(c.set||'')});
 }
 for(const [key,p] of Object.entries(summary.cards)){
  const code=id(key),url=productUrl(p?.cm,code);
  if(!cards.has(code)||!valid(p?.eur)||!url)continue;
  if(prices.has(code))ambiguous.add(code);
  if(urls.has(url)&&urls.get(url)!==code){ambiguous.add(code);ambiguous.add(urls.get(url));}
  urls.set(url,code);
  const series=history.cards[key];
  const points=Array.isArray(series)&&series.length===dates.length&&series.at(-1)===p.eur?dates.map((d,i)=>({date:d,price:valid(series[i])?series[i]:null})):[];
  prices.set(code,{id:code,price:p.eur,url,points});
 }
 for(const code of ambiguous)prices.delete(code);
 if(!prices.size)throw Error('No matching prices available');
 return {updatedAt:summary.updatedAt,cards,prices};
}
function match(feed,row){
 const code=id(row?.cardId),card=feed?.cards.get(code),p=feed?.prices.get(code);
 if(!card||!p)return null;
 const saved=String(row.name||'').trim();
 if(saved&&id(saved)!==code&&id(saved)!==base(code)&&norm(saved)!==norm(card.name))return null;
 return p;
}
function median14(p,asOf){
 if(!p||!date(asOf))return {value:null,count:0};
 const end=Date.parse(asOf),start=end-13*86400000;
 const a=p.points.filter(x=>valid(x.price)&&Date.parse(x.date)>=start&&Date.parse(x.date)<=end).map(x=>x.price).sort((a,b)=>a-b);
 return {value:a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:null,count:a.length};
}
function change14(p,asOf){
 if(!p||!date(asOf))return null;
 const target=new Date(Date.parse(asOf)-14*86400000).toISOString().slice(0,10);
 const previous=p.points.find(x=>x.date===target)?.price;
 return valid(previous)?(p.price/previous-1)*100:null;
}
function valuation(feed,entries){
 let cents=0,priced=0,total=0;
 const rows=new Map();
 for(const row of entries||[]){
  const qty=Number(row.qty);
  if(!Number.isSafeInteger(qty)||qty<1)continue;
  total+=qty;
  const p=match(feed,row),code=id(row.cardId),key=code+'|'+(p?'matched':'unmatched');
  const current=rows.get(key)||{id:code,name:row.name||code,qty:0,p,amount:0};
  current.qty+=qty;
  if(p){priced+=qty;const v=Math.round(p.price*100)*qty;cents+=v;current.amount+=v/100;}
  rows.set(key,current);
 }
 return {value:priced?cents/100:null,priced,total,rows:[...rows.values()]};
}
function deckRows(deck){return [...(deck.leaderId?[{cardId:base(deck.leaderId),qty:1}]:[]),...(deck.cards||[]).map(c=>({cardId:base(c.cardId),qty:c.qty}))];}
const hosts=['https://cdn.jsdelivr.net/gh/michalkiral/optcg-data-limitless@main/data/','https://raw.githubusercontent.com/michalkiral/optcg-data-limitless/main/data/'];
let feed=null,fx=null,busy=false,error='',attempt=0,context=null,printingLookup=null,query='',onlyOwned=true,sort='value',selected='',currency='EUR';
async function json(url){const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),30000);try{const r=await fetch(url,{signal:ac.signal,cache:'no-cache',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('HTTP '+r.status);return await r.json();}finally{clearTimeout(timer);}}
async function refresh(force=false){
 if(busy||(!force&&Date.now()-attempt<3600000))return;
 busy=true;attempt=Date.now();error='';paint();
 try{
  let next,last;
  for(const host of hosts){try{const [s,h,c]=await Promise.all(['prices/summary.json','prices/history.json','index/cards_by_id.json'].map(path=>json(host+path)));next=prepare(s,h,c,globalThis.CardIdentity);break;}catch(e){last=e;}}
  if(!next)throw last||Error('Price feed unavailable');
  if(feed&&next.updatedAt<feed.updatedAt)throw Error('Older snapshot refused');
  feed=next;
 }catch(e){error=e.message||String(e);}
 try{const r=await json('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=CZK');if(valid(r.rates?.CZK)&&date(r.date))fx={rate:r.rates.CZK,date:r.date};}catch{}
 busy=false;paint();
}
function money(n){if(n==null)return '—';const cz=currency==='CZK'&&fx;return new Intl.NumberFormat(cz?'cs-CZ':'en-IE',{style:'currency',currency:cz?'CZK':'EUR',maximumFractionDigits:2}).format(n*(cz?fx.rate:1));}
function status(v){return esc(money(v.value))+' <small>('+v.priced.toLocaleString()+'/'+v.total.toLocaleString()+' copies priced)</small>';}
function spark(p){
 const pts=p?.points||[];const values=pts.filter(x=>valid(x.price)).map(x=>x.price);
 if(values.length<2)return '<p class="hint">Not enough reliable history.</p>';
 const min=Math.min(...values),max=Math.max(...values),range=max-min||1;
 const start=Date.parse(pts[0].date),span=Math.max(1,Date.parse(pts.at(-1).date)-start);
 let path='',previous=null;
 for(const x of pts){if(!valid(x.price)){previous=null;continue;}const t=Date.parse(x.date),xy=(12+276*(t-start)/span).toFixed(2)+' '+(108-96*(x.price-min)/range).toFixed(2);path+=(previous!==null&&t-previous===86400000?'L':'M')+xy+' ';previous=t;}
 return '<svg viewBox="0 0 300 120" width="100%" role="img" aria-label="Daily EUR price history" style="max-height:220px;color:var(--text,currentColor)"><path d="'+path+'" stroke="currentColor" stroke-width="2" fill="none"/></svg><p class="hint">'+esc(pts[0].date)+' – '+esc(pts.at(-1).date)+' · range '+esc(money(min))+' – '+esc(money(max))+'</p>';
}
function artworkFor(code,lookup,priceFeed){
 const key=id(code),local=typeof lookup==='function'?lookup(key):null;
 if(local&&id(local.id)===key)return local;
 const card=priceFeed?.cards.get(key);
 return card&&id(card.id)===key?card:null;
}
function preview(code,large=false){
 const key=id(code),card=artworkFor(key,printingLookup,feed),art=card?.image;
 return '<button type="button" class="visual-card-preview'+(large?' visual-card-large':'')+'" data-action="card-detail" data-id="'+esc(key)+'" aria-label="View '+esc((card?.name||key)+' · '+key)+'">'+
 (typeof art==='string'&&/^https:\/\//i.test(art)?'<img loading="lazy" decoding="async" src="'+esc(art)+'" alt="'+esc((card?.name||key)+' · '+key)+'">':'<span class="visual-card-placeholder">Art unavailable</span>')+'</button>';
}
function table(rows){return '<div style="overflow:auto"><table style="width:100%;text-align:left"><thead><tr><th>Exact printing</th><th>Copies</th><th>Each</th><th>14d median</th><th>14d change</th><th>Total</th></tr></thead><tbody>'+rows.map(r=>{
 const m=median14(r.p,feed.updatedAt),ch=change14(r.p,feed.updatedAt);
 const card=artworkFor(r.id,printingLookup,feed);
 return '<tr><td><div class="visual-card-cell">'+preview(r.id)+'<div>'+(r.p?'<button class="text-button" type="button" data-price-card="'+esc(r.id)+'">'+esc(r.id)+'</button>':esc(r.id))+'<br>'+esc(r.name)+(card?.rarity||card?.set?'<br><small>'+esc([card.rarity,card.set].filter(Boolean).join(' · '))+'</small>':'')+'</div></div></td><td>'+r.qty+'</td><td>'+esc(money(r.p?.price))+'</td><td>'+esc(money(m.value))+(m.count?' <small>'+m.count+'/14</small>':'')+'</td><td>'+(ch==null?'—':esc((ch>0?'+':'')+ch.toFixed(1)+'%'))+'</td><td>'+esc(money(r.p?r.amount:null))+'</td></tr>';
 }).join('')+'</tbody></table></div>';}
function paint(){
 const el=typeof document!=='undefined'&&document.getElementById('vaultPriceAnalytics');if(!el||!context)return;
 const data=context();
 if(!feed){el.innerHTML='<section class="panel"><h2>Cardmarket price analytics</h2><p role="status">'+esc(busy?'Loading public price files…':error||'Prices not loaded. Select Load prices to use the external beta feed.')+'</p><button class="button btn-outline" type="button" data-price-refresh>'+(attempt?'Retry':'Load prices')+'</button><p class="hint">No inventory records are changed.</p></section>';return;}
 const v=valuation(feed,data.entries);
 const owned=new Map(v.rows.filter(r=>r.p).map(r=>[r.id,r]));
 const rows=onlyOwned?v.rows:[...feed.cards.values()].map(c=>owned.get(c.id)||{id:c.id,name:c.name,qty:0,p:feed.prices.get(c.id),amount:null});
 const q=query.trim().toLowerCase();
 const filtered=rows.filter(r=>!q||(r.id+' '+r.name).toLowerCase().includes(q));
 const rank=r=>sort==='rise'?(change14(r.p,feed.updatedAt)??-Infinity):sort==='fall'?-(change14(r.p,feed.updatedAt)??Infinity):sort==='each'?(r.p?.price??-Infinity):(r.p?r.amount??0:-Infinity);
 filtered.sort((a,b)=>rank(b)-rank(a)||a.id.localeCompare(b.id));
 const card=feed.cards.get(selected),p=feed.prices.get(selected),m=median14(p,feed.updatedAt);
 const stale=Date.now()-Date.parse(feed.updatedAt)>3*86400000;
 el.innerHTML='<section class="panel"><h2>Collection valuation</h2><div class="stat-number">'+esc(money(v.value))+'</div><p>'+v.priced.toLocaleString()+' / '+v.total.toLocaleString()+' copies priced · '+(v.total-v.priced).toLocaleString()+' unpriced</p><p class="hint">Partial estimate, not guaranteed sale proceeds. Source: Cardmarket-linked EUR estimates via Limitless / optcg-data-limitless (beta; not a direct API). Snapshot '+esc(feed.updatedAt)+(stale?' · STALE':'')+(busy?' · refreshing…':'')+'</p>'+
 '<p class="hint">Exact English artwork filename, locked card name where available, and distinct product links only. Cardmarket artwork mapping remains provisional; compare the product picture. No substitute prices for missing arts. Currency conversion: '+(fx?esc(fx.date+' · '+fx.rate+' CZK/EUR'):'unavailable')+'.</p>'+
 (error?'<p role="alert">'+esc(error)+' · showing last successful data</p>':'')+'<div class="actions"><button type="button" class="button btn-outline" data-price-refresh>Refresh prices</button><button type="button" class="button btn-outline" data-price-currency '+(!fx?'disabled':'')+'>'+currency+' · switch currency</button></div></section>'+
 '<section class="panel"><h2>Box values</h2>'+data.locations.map(l=>'<p><strong>'+esc(l.name)+'</strong> · '+status(valuation(feed,data.entries.filter(e=>e.locationId===l.id)))+'</p>').join('')+'</section>'+
 '<section class="panel"><h2>Saved deck estimates</h2><p class="hint">Standard printing replacement estimates (Leader + main deck). Not added to physical inventory value.</p>'+data.decks.map(d=>'<p><strong>'+esc(d.name)+'</strong> · '+status(valuation(feed,deckRows(d)))+'</p>').join('')+'</section>'+
 '<section class="panel"><h2>Card prices &amp; trends</h2><form id="vaultPriceFilter"><label>Search card name or exact ID <input class="input" name="query" value="'+esc(query)+'" maxlength="120"></label> <label><input name="owned" type="checkbox" '+(onlyOwned?'checked':'')+'> Owned only</label> <label>Sort <select class="select" name="sort">'+[['value','Total value'],['each','Unit price'],['rise','14-day rise'],['fall','14-day fall']].map(([k,t])=>'<option value="'+k+'" '+(sort===k?'selected':'')+'>'+t+'</option>').join('')+'</select></label> <button class="button btn-primary" type="submit">Apply</button></form><p class="hint">Showing '+Math.min(filtered.length,100)+' of '+filtered.length+' matches. Search for additional cards.</p>'+table(filtered.slice(0,100))+'</section>'+
 (selected?'<section class="panel" id="vaultPriceDetail"><div class="visual-card-cell">'+preview(selected,true)+'<div><h2>'+esc(card?.name||selected)+' · '+esc(selected)+'</h2><p>Current '+esc(money(p?.price))+' · 14-day median '+esc(money(m.value))+' ('+m.count+'/14 daily observations)</p></div></div>'+spark(p)+(p?'<a href="'+esc(p.url)+'" target="_blank" rel="noopener noreferrer">Verify printing on Cardmarket ↗</a>':'<p>No verified source match.</p>')+'</section>':'');
}
function mount(getData,getPrinting){context=getData;printingLookup=getPrinting||null;paint();if(attempt)refresh();}
if(typeof document!=='undefined'){
 document.addEventListener('click',e=>{const b=e.target.closest('[data-price-refresh],[data-price-currency],[data-price-card]');if(!b||!b.closest('#vaultPriceAnalytics'))return;if(b.hasAttribute('data-price-refresh'))refresh(true);else if(b.hasAttribute('data-price-currency')){currency=currency==='EUR'?'CZK':'EUR';paint();}else{selected=b.dataset.priceCard;paint();document.getElementById('vaultPriceDetail')?.scrollIntoView({block:'start'});}});
 document.addEventListener('submit',e=>{if(e.target.id!=='vaultPriceFilter')return;e.preventDefault();const f=new FormData(e.target);query=String(f.get('query')||'');onlyOwned=f.has('owned');sort=String(f.get('sort')||'value');paint();});
 setInterval(()=>{if(attempt&&document.getElementById('vaultPriceAnalytics')&&!document.hidden)refresh();},3600000);
}
function deckPrice(cardId){if(!feed)return null;const p=match(feed,{cardId:base(cardId)}),m=median14(p,feed.updatedAt);return m.value===null?null:{value:m.value,date:feed.updatedAt,count:m.count};}
return {prepare,match,median14,change14,valuation,deckRows,mount,deckPrice,artworkFor};
});
