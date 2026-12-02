/* v1.4.6 — regressions for independent Catalog fields and visible filter state. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const Search=require('../card-search.js');
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','styles.css'),'utf8');
const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');

const catalog=[
  {id:'OP18-001',name:'Karoo',types:['Animal','Alabasta'],colors:'Red / Blue',category:'Leader',rarity:'Leader',attributes:[],counter:null,power:5000,cost:4,effect:'All Alabasta Characters gain Rush.',trigger:''},
  {id:'EB02-001',name:'Karoo',types:['Animal','Alabasta'],colors:'Red',category:'Character',rarity:'Common',attributes:[],counter:1000,power:3000,cost:1,effect:'',trigger:''},
  {id:'OP04-010',name:'Tony Tony.Chopper',types:['Animal','Alabasta','Straw Hat Crew'],colors:'Red',category:'Character',rarity:'Rare',attributes:[],counter:1000,power:4000,cost:3,effect:'[On Play] Play an Animal card.',trigger:''},
  {id:'EB02-026',name:'Nefeltari Vivi',types:['Alabasta'],colors:'Blue',category:'Character',rarity:'Common',attributes:[],counter:1000,power:5000,cost:4,effect:'[On Play] Draw 2 cards.',trigger:''},
  {id:'OP05-001',name:'Kaido',types:['Animal Kingdom Pirates'],colors:'Purple',category:'Leader',rarity:'Leader',attributes:[],counter:null,power:5000,cost:4,effect:'[On Play] Gain a DON!!',trigger:''}
];
const f={
  trait:'Alabasta',traitMode:'any',effect:'',effectMode:'all',effectTarget:'both',
  category:'all',rarity:'all',attribute:'all',counter:'all',powerMin:'',powerMax:'',
  costs:new Set(),ownedOnly:false,sort:'id',hideVariants:false
};
const state={
  catalog,data:{entries:[{cardId:'EB02-001_p1',qty:1}],presets:[]},view:'catalog',
  query:'',set:'all',colors:new Set(),perPage:2,filters:f,bulkCatalogIds:new Set(),
  loaded:true,catalogLoadedAt:'now',catalogError:''
};
const nodes=new Map();
for(const id of ['#catalogCount','#catalogFilterSummary','#catalogSelectionTools','#catalogGrid','#catalogMore']){
  nodes.set(id,{textContent:'',innerHTML:''});
}
const ctx={
  window:{CardSearch:Search},state,document:{querySelector:selector=>nodes.get(selector)||null},
  baseCardId:id=>String(id).replace(/_(?:p|r)\d+$/i,''),
  setFrom:id=>id.split('-')[0],
  ownedBaseQty:id=>state.data.entries.reduce((n,e)=>n+(e.cardId.replace(/_(?:p|r)\d+$/i,'')===id?e.qty:0),0),
  escapeHtml:val=>String(val??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch])),
  fmt:val=>Number(val||0).toLocaleString('en-US'),
  allTraits:()=>[...new Set(catalog.flatMap(c=>c.types))],
  costsInCatalog:()=>[...new Set(catalog.map(c=>c.cost))],
  selectedOption:(v,c)=>v===c?'selected':'',
  selectOptions:(values,current,label='Any')=>'<option value="all">'+label+'</option>'+values.map(v=>'<option value="'+v+'" '+(v===current?'selected':'')+'>'+v+'</option>').join(''),
  colorFilterHtml:()=>'<div class="color-filter"></div>',
  pageHeading:()=>'',
  bulkSelectionTools:()=>'',cardMeta:()=>'',imageUrl:()=>'',empty:()=>'No matching cards'
};
const first=app.indexOf('  function advancedFilters() {'),last=app.indexOf('  function physicalLocations(id)',first);
assert.ok(first>0&&last>first,'Catalog implementation section available');
const fns=vm.runInNewContext('(function(){'+app.slice(first,last)+';return {advancedFilters,catalogView,filteredCatalog,catalogActiveFiltersHtml,paintCatalog};})()',ctx);
const html=fns.catalogView();
for(const id of ['catalogSearch','catalogTrait','catalogEffect','catalogTraitMode','catalogEffectMode','catalogEffectTarget','catalogCategory','catalogSet','catalogOwned']){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id+' should occur exactly once');
}
assert.ok(html.indexOf('id="catalogSearch"')<html.indexOf('id="catalogTrait"'));
assert.ok(html.indexOf('id="catalogTrait"')<html.indexOf('id="catalogEffect"'));
assert.match(html,/class="catalog-extra-filters"/);
assert.match(html,/Active catalog filters/);
assert.match(html,/Alabasta trait without mentioning it in its effect/);
assert.ok(!html.includes('catalogNoVariants'),'Do not show redundant alternate-art grouping toggle');

assert.deepEqual(Array.from(fns.filteredCatalog()).map(c=>c.id),['EB02-001','EB02-026','OP04-010','OP18-001'],'Alabasta trait returns all combinations');
f.effect='Alabasta';
assert.deepEqual(Array.from(fns.filteredCatalog()).map(c=>c.id),['OP18-001'],'effect is independent and combines with trait');
f.effect='';
f.trait='Animal';
assert.deepEqual(Array.from(fns.filteredCatalog()).map(c=>c.id),['EB02-001','OP04-010','OP18-001'],'Animal Kingdom Pirates does not fuzzy match Animal');
f.trait='Alabasta';state.colors=new Set(['Red','Blue']);
state.perPage=2;
fns.paintCatalog();
assert.equal(nodes.get('#catalogCount').textContent,'Showing 2 of 4 matching card IDs');
assert.match(nodes.get('#catalogFilterSummary').innerHTML,/data-filter="trait"/);
assert.match(nodes.get('#catalogFilterSummary').innerHTML,/data-filter="color"/);
assert.match(nodes.get('#catalogMore').innerHTML,/2 remaining/);
assert.match(nodes.get('#catalogGrid').innerHTML,/1 owned \(all printings\)/,'Catalog displays alternate-art owned copies under base card');
state.perPage=48;fns.paintCatalog();
assert.equal(nodes.get('#catalogCount').textContent,'Showing 4 of 4 matching card IDs');
assert.match(nodes.get('#catalogMore').innerHTML,/All 4 matching cards shown/);
assert.match(app,/if\(action==='remove-catalog-filter'\)/);
assert.match(app,/function catalogActiveFiltersHtml\(/);
assert.match(app,/const allCatalogMatches=state.catalog.length\?filteredCatalog\(\):\[\]/);
assert.match(css,/\.catalog-search-fields\{display:grid/);
assert.match(css,/\.catalog-active-chip\{/);
assert.match(css,/\.sidebar\{overflow-y:auto;overscroll-behavior:contain\}/);
assert.match(index,/card-search\.js\?v=1\.\d+\.\d+(?:\.\d+)?"/,'Card search must remain loaded across v1 releases');
console.log('Catalog v1.4.6 search/filter/UI regression tests passed');
