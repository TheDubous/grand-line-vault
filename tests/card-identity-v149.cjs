/* v1.4.9: verified names, canonical families, and immutable stored collection metadata. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const Identity=require('../card-identity.js');
const Vault=require('../vault-box-organizer.js');
const DeckJpg=require('../deck-image-export.js');
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const readme=fs.readFileSync(path.join(__dirname,'..','README.md'),'utf8');

assert.equal(Identity.lockedCount,2980,'verified baseline must cover 2,980 distinct public base-card names');
assert.equal(Identity.lockedName('OP01-001'),'Roronoa Zoro');
assert.equal(Identity.lockedName('EB02-036'),'Nico Robin');
assert.equal(Identity.baseId('EB01-006_p2_r1'),'EB01-006');
assert.equal(Identity.baseId('OP06-118_P2_R1'),'OP06-118');
assert.equal(Identity.baseId('OP01-001_P1'),'OP01-001');
assert.equal(Identity.baseId('OP01-001_R2'),'OP01-001');
assert.equal(Identity.baseId('OP01-001'),'OP01-001');
assert.equal(Identity.baseId('P-069'),'P-069');
assert.equal(Identity.baseId('unknown_character_P2_R1'),'UNKNOWN_CHARACTER');
assert.equal(Identity.catalogName('OP01-001','Nico Robin'),'Roronoa Zoro','upstream cannot rename Zoro to Robin');
assert.equal(Identity.catalogName('EB02-036','Roronoa Zoro'),'Nico Robin','upstream cannot rename Robin to Zoro');
assert.equal(Identity.catalogName('OP99-999','Future New Card'),'Future New Card','unknown future cards not silently replaced');
assert.equal(Identity.auditNames([{id:'OP01-001_p1',name:'Nico Robin'},{id:'EB02-036',name:'Nico Robin'}]).mismatched,1);

const fetchFake=async()=>({ok:true,json:async()=>fakePublicCatalog});
const legacyBaseCardId=value=>String(value||'').trim().toUpperCase().replace(/_(?:P|R)\d+$/i,'');
const safeId=value=>String(value??'').trim().toUpperCase().replace(/\s/g,'').replace(/_P(\d+)$/,(_,n)=>'_p'+n);
const validId=value=>/^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/.test(value);
const qtyValue=value=>{const n=Number(value);return Number.isSafeInteger(n)&&n>=1&&n<=999999?n:null;};
const noop=()=>{};
let persistCalls=0,renderCalls=0;
const ctx={
  window:{CardIdentity:Identity},
  SOURCE:'https://test.local/source.json',SOURCE_BACKUP:'https://test.local/backup.json',SOURCE_FALLBACK:'https://test.local/fallback.json',
  state:{data:null,catalog:[],catalogVariants:[],loaded:false,catalogError:'',catalogIdentityWarnings:0},
  safeId,validId,qtyValue,uid:()=> 'generated-id',
  MAX_QTY:999999,DEFAULT_LOCATION_ID:'unsorted',
  baseCardId:Identity.baseId,legacyBaseCardId,
  dateNow:()=> '2026-12-02T00:00:00.000Z',
  catalogStatus:{textContent:'',className:''},
  fetch:fetchFake,AbortController:class{abort(){} get signal(){return {};}},
  setTimeout:()=> 123,clearTimeout:noop,
  fmt:x=>String(x),toast:noop,console:{warn:noop},
  render:()=>{renderCalls++;},sync:{config:null,user:null},
  fallbackCards:[],persist:()=>{persistCalls++;throw new Error('catalog must NOT mutate or save inventory')}
};
function codeRange(start,end){
  const i=app.indexOf(start),j=app.indexOf(end,i);
  assert.ok(i>=0&&j>i,'Could not extract '+start);
  return app.slice(i,j);
}
const normalizeData=vm.runInNewContext('(function(){'+
  codeRange('  function normalizeData(input) {','  function loadData() {')+
  ';return normalizeData;})()',ctx);
const original={
  version:1,
  locations:[
    {id:'unsorted',name:'Unsorted',kind:'Box',note:'No cards yet'},
    {id:'box-1',name:'Box 1',kind:'Box',note:'Keep these exact physical positions'}
  ],
  entries:[
    {id:'zoro',cardId:'OP01-001',name:'Roronoa Zoro',qty:4,locationId:'box-1',
      slot:'A-1',rarity:'Leader',colors:'Red',note:'Original Zoro, do not rename',updatedAt:'2026-11-02T11:00:00.000Z'},
    {id:'custom',cardId:'OP01-001_p1',name:'My signed Zoro',qty:1,locationId:'box-1',
      slot:'B-1',rarity:'Parallel',colors:'Red',note:'Custom name',updatedAt:'2026-11-03T11:00:00.000Z'},
    {id:'chopper',cardId:'EB01-006_P2_R1',name:'EB01-006_P2_R1',qty:2,locationId:'box-1',
      slot:'B-2',rarity:'Rare',colors:'Green',note:'Stored placeholder is intentional',updatedAt:'2026-11-04T11:00:00.000Z'},
    {id:'robin',cardId:'EB02-036',name:'Nico Robin',qty:3,locationId:'unsorted',
      slot:'',rarity:'Common',colors:'Blue',note:'Real Robin',updatedAt:'2026-11-05T11:00:00.000Z'}
  ],
  decks:[
    {id:'old-deck',name:'Favorite Zoro Deck',leaderId:'OP01-001',cards:[
      {cardId:'EB01-006_P2_R1',qty:2},{cardId:'EB02-036',qty:3}],
      reserved:true,createdAt:'2026-10-10T00:00:00.000Z',updatedAt:'2026-10-10T00:00:00.000Z'}
  ],
  presets:[]
};
const beforeInput=JSON.stringify(original);
ctx.state.data=normalizeData(original);
const before=JSON.stringify(ctx.state.data);
assert.equal(JSON.stringify(original),beforeInput,'initial read must not mutate supplied snapshot');
assert.equal(ctx.state.data.decks[0].cards[0].cardId,'EB01-006_P2',
  'legacy deck parser must retain its prior version behavior rather than new canonical rewrite');
assert.deepEqual(Array.from(ctx.state.data.entries,e=>e.name),[
  'Roronoa Zoro','My signed Zoro','EB01-006_P2_R1','Nico Robin'
]);

// Deliberately corrupted upstream feed to prove "Zoro -> Robin" is impossible.
// >200 detailed records are needed to pass the real loadCatalog guard.
const fakePublicCatalog=Array.from({length:210},(_,i)=>({
 id:'OP88-'+String(i+1).padStart(3,'0'),name:'Future Card '+(i+1),
 types:['Navy'],colors:['Red'],cost:1,category:'Character'
}));
fakePublicCatalog.push(
 {id:'OP01-001',name:'Nico Robin',types:['Navy'],colors:['Red'],cost:null,category:'Leader'},
 {id:'OP01-001_p1',name:'Nico Robin',types:['Navy'],colors:['Red'],cost:null,category:'Leader'},
 {id:'EB02-036',name:'Nico Robin',types:['Alabasta'],colors:['Blue'],cost:3,category:'Character'},
 {id:'EB01-006_p2_r1',name:'Robin (wrong)',types:['Animal'],colors:['Green'],cost:2,category:'Character'},
 {id:'EB01-006',name:'Tony Tony.Chopper',types:['Animal'],colors:['Green'],cost:2,category:'Character'}
);
const {normalizeCatalog,loadCatalog}=vm.runInNewContext('(function(){'+
  codeRange('  function normalizeCatalog(source) {',"  document.addEventListener('visibilitychange',()=>{")+
  ';return {normalizeCatalog,loadCatalog};})()',ctx);
const visible=normalizeCatalog(fakePublicCatalog);
assert.equal(visible.find(c=>c.id==='OP01-001').name,'Roronoa Zoro');
assert.equal(visible.find(c=>c.id==='EB01-006').name,'Tony Tony.Chopper');
assert.equal(visible.filter(c=>c.id.startsWith('EB01-006')).length,1,'nested printing must not be a phantom base ID');
assert.equal(JSON.stringify(ctx.state.data),before,'search/index preparation never writes inventory');

const vPlan=Vault.buildPlan(ctx.state.data.entries,visible,{group:'set',sort:'code'});
assert.equal(vPlan.rows.find(r=>r.cardId==='EB01-006_P2_R1').baseId,'EB01-006');
assert.equal(vPlan.rows.find(r=>r.cardId==='OP01-001').name,'Roronoa Zoro');
assert.equal(vPlan.rows.find(r=>r.cardId==='OP01-001_P1').name,'My signed Zoro');
const image=DeckJpg.buildModel(ctx.state.data.decks[0],ctx.state.data.entries,visible,'full');
assert.equal(image.leader.name,'Roronoa Zoro');
assert.equal(image.leader.id,'OP01-001');
assert.ok(image.cards.some(x=>x.id==='EB01-006'),'Deck JPG groups nested printing correctly');
assert.equal(JSON.stringify(ctx.state.data),before,'read-only Vault and JPG cannot change saved data');

const upsert=vm.runInNewContext('(function(){'+
  codeRange('  function upsert(entry, renderAfter=true) {','  function catalogCard(id) {')+
  ';return upsert;})()',ctx);

(async()=>{
  await loadCatalog();
  assert.equal(persistCalls,0,'opening catalog never calls persist()');
  assert.equal(ctx.state.loaded,true,'Catalog fixture must load before checking identity warnings: '+String(ctx.state.catalogError||''));
  assert.equal(ctx.state.catalogIdentityWarnings,3,
    'misnamed printings are detected and protected as independent source warnings');
  assert.equal(ctx.state.catalog.find(c=>c.id==='OP01-001').name,'Roronoa Zoro');
  assert.equal(ctx.state.catalog.find(c=>c.id==='EB02-036').name,'Nico Robin');
  assert.equal(JSON.stringify(ctx.state.data),before,
    'all existing card IDs, names, printings, quantities, slots, notes and decks unchanged after catalog load');

  // Intentional addition of a copy must update quantity, NEVER the older name.
  const item=ctx.state.data.entries.find(e=>e.id==='zoro');
  const incoming={...item,id:'newly-scanned-zoro',name:'Nico Robin',qty:1,updatedAt:'new'};
  ctx.persist=()=>{persistCalls++;return true;};
  upsert(incoming,false);
  assert.equal(item.qty,5);
  assert.equal(item.name,'Roronoa Zoro','duplicate scan cannot rename the saved card');
  assert.equal(item.slot,'A-1');
  assert.equal(item.note,'Original Zoro, do not rename');
  assert.equal(ctx.state.data.entries.filter(e=>e.cardId==='OP01-001'&&e.slot==='A-1').length,1);
  assert.equal(persistCalls,1,'explicitly adding a physical copy is the only persisted mutation in this test');

  const posIdentity=index.indexOf('<script src="card-identity.js?v=');
  assert.ok(posIdentity>=0,'identity module loaded on the page');
  for(const name of ['app.js','vault-box-organizer.js','deck-image-export.js']){
    const pos=index.indexOf('<script src="'+name+'?v=');
    assert.ok(pos>posIdentity,'identity module loads before '+name);
  }
  assert.ok(app.includes('const legacyBaseCardId ='));
  const loadCatalogBlock=codeRange('  async function loadCatalog() {','  document.addEventListener('+"'visibilitychange'"+',()=>{');
  assert.ok(!/\bentry\.name\s*=/.test(loadCatalogBlock),'catalog refresh never modifies saved names');
  assert.ok(!/\bpersist\s*\(/.test(loadCatalogBlock),'catalog refresh never saves anything to cloud');
  assert.ok(readme.includes('Saved names are authoritative'));
  console.log('PASS v1.4.9 locked Zoro/Robin identities, all stored names and metadata unchanged, nested printings, read-only catalog/JPG/Vault, duplicate-copy names preserved');
})().catch(err=>{console.error(err);process.exitCode=1;});
