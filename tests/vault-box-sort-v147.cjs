/* v1.4.7 regression — read-only physical sorting and source stability. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const V=require('../vault-box-organizer.js');
const catalog=[
  {id:'OP01-002',name:'Zoro',cost:3,colors:'Red',category:'Character',rarity:'Rare',types:['Straw Hat Crew']},
  {id:'OP01-010',name:'Usopp',cost:1,colors:'Red',category:'Character',rarity:'Common',types:['Straw Hat Crew']},
  {id:'OP02-003',name:'Luffy',cost:8,colors:'Black',category:'Character',rarity:'Super Rare',types:['Straw Hat Crew']},
  {id:'EB01-006',name:'Tony Tony.Chopper',cost:2,colors:'Green',category:'Character',rarity:'Rare',types:['Animal','Straw Hat Crew']},
  {id:'ST21-001',name:'Leader Test',cost:null,colors:'Red / Blue',category:'Leader',rarity:'Leader',types:['Navy']}
];
const original=[
  {id:'e3',cardId:'OP02-003',name:'Luffy',qty:3,slot:'C-2',locationId:'box-1'},
  {id:'e1',cardId:'OP01-010',name:'Usopp',qty:4,slot:'B-10',locationId:'box-1'},
  {id:'e4',cardId:'EB01-006_p2_r1',name:'Tony Tony.Chopper',qty:2,slot:'A-1',locationId:'box-1'},
  {id:'e5',cardId:'ST21-001',name:'Leader Test',qty:1,slot:'D-4',locationId:'box-1'},
  {id:'e2',cardId:'OP01-002',name:'Zoro',qty:2,slot:'B-2',locationId:'box-1'}
];
const before=JSON.stringify(original);
assert.equal(V.SORTS.length,12);
assert.equal(V.GROUPS.length,9);
assert.equal(V.baseId('EB01-006_p2_r1'),'EB01-006');
assert.equal(V.baseId('EB01-006_r1'),'EB01-006');
const codes=V.buildPlan(original,catalog,{sort:'code'});
assert.deepEqual(codes.rows.map(r=>r.baseId),['EB01-006','OP01-002','OP01-010','OP02-003','ST21-001']);
assert.deepEqual(codes.rows.map(r=>r.position),['S01-001','S02-001','S02-002','S03-001','S04-001']);
assert.equal(codes.copies,12);
assert.equal(codes.count,5);
const name=V.buildPlan(original,catalog,{sort:'name'});
assert.deepEqual(name.rows.map(r=>r.name),['Leader Test','Luffy','Tony Tony.Chopper','Usopp','Zoro']);
const asc=V.buildPlan(original,catalog,{sort:'cost-asc'});
assert.deepEqual(asc.rows.map(r=>r.cost),[1,2,3,8,null]);
const desc=V.buildPlan(original,catalog,{sort:'cost-desc'});
assert.deepEqual(desc.rows.map(r=>r.cost),[8,3,2,1,null]);
assert.equal(desc.unknownCost,1);
const reverseCost=V.buildPlan(original,catalog,{sort:'cost-desc',descending:true});
assert.deepEqual(reverseCost.rows.map(r=>r.cost),[1,2,3,8,null],'Reverse should apply to high-to-low DON!! sort');
const groupedCost=V.buildPlan(original,catalog,{sort:'cost-desc',group:'cost'});
assert.deepEqual(groupedCost.sections.map(s=>s.label),['DON!! COST 8','DON!! COST 3','DON!! COST 2','DON!! COST 1','DON!! COST Unknown'],'Cost grouping must follow descending cost mode');
assert.equal(codes.sections[0].label,'SET EB01','Code ordering automatically creates one divider per set, not arbitrary 200-copy ranges');
const colorPlan=V.buildPlan(original,catalog,{sort:'code',group:'color'});
assert.ok(colorPlan.sections.some(s=>s.label==='RED'),'Color dividers use the actual color name');
const costAscending=V.buildPlan(original,catalog,{sort:'cost-asc',group:'cost'});
assert.ok(costAscending.sections.some(s=>s.label==='DON!! COST 1'),'Cost dividers print the numeric DON!! category');
assert.ok(costAscending.rows.every(row=>row.sectionLabel.startsWith('DON!! COST')),'UI, CSV and PDF share divider labels');
const qty=V.buildPlan(original,catalog,{sort:'qty-desc'});
assert.deepEqual(qty.rows.map(r=>r.qty),[4,3,2,2,1]);
const slot=V.buildPlan(original,catalog,{sort:'slot'});
assert.deepEqual(slot.rows.map(r=>r.slot),['A-1','B-2','B-10','C-2','D-4']);
const reversed=V.buildPlan(original,catalog,{sort:'code',descending:true});
assert.equal(reversed.rows[0].baseId,'ST21-001');
const grouped=V.buildPlan(original,catalog,{sort:'name',group:'set'});
assert.deepEqual(grouped.sections.map(s=>s.label),['SET EB01','SET OP01','SET OP02','SET ST21']);
assert.equal(grouped.sections[1].rows.length,2);
const divided=V.buildPlan(original,catalog,{sort:'code',capacity:5});
assert.equal(divided.sections.length,4,'copy-count thresholds cannot create artificial dividers');
assert.equal(divided.capacity,undefined,'no divider capacity exists in category sorting');
const short=V.buildPlan(original,catalog,{sort:'name'});
assert.deepEqual(short.sections.map(s=>s.label),['NAME L','NAME T','NAME U','NAME Z']);
const many=[
 {id:'zero',cardId:'OP01-010',name:'Usopp',qty:240,slot:'Z',locationId:'box-1'},
 {id:'one',cardId:'OP01-002',name:'Zoro',qty:255,slot:'A',locationId:'box-1'},
 {id:'two',cardId:'EB01-006',name:'Chopper',qty:205,slot:'B',locationId:'box-1'}
];
const largeCategory=V.buildPlan(many,catalog,{sort:'cost-asc',group:'none',capacity:25});
assert.equal(largeCategory.copies,700);
assert.deepEqual(largeCategory.sections.map(s=>s.label),['DON!! COST 1','DON!! COST 2','DON!! COST 3']);
assert.deepEqual(largeCategory.sections.map(s=>s.copies),[240,205,255]);
assert.ok(largeCategory.sections.every(s=>s.rows.every(r=>String(r.cost)===s.groupKey)),
  'a cost section never contains mixed DON!! costs');
const reverseMany=V.buildPlan(many,catalog,{sort:'cost-desc',group:'none',capacity:200,descending:false});
assert.deepEqual(reverseMany.sections.map(s=>s.label),['DON!! COST 3','DON!! COST 2','DON!! COST 1']);
const missingCost=V.buildPlan([...many,{id:'unknown',cardId:'ST21-001',name:'Leader Test',qty:400}],catalog,{sort:'cost-asc'});
assert.deepEqual(missingCost.sections.map(s=>s.label),['DON!! COST 1','DON!! COST 2','DON!! COST 3','DON!! COST Unknown']);
const colorAutomatic=V.buildPlan(many,catalog,{sort:'color'});
assert.deepEqual(colorAutomatic.sections.map(s=>s.label),['GREEN','RED']);
const noGrouping=V.buildPlan(original,catalog,{sort:'slot'});
assert.equal(noGrouping.sections.length,1,'existing positions can remain a single ordered list');
assert.equal(noGrouping.sections[0].label,'CURRENT POSITION ORDER');
assert.ok(!largeCategory.sections.some(s=>/ - /.test(s.label)),'no mixed cost-range dividers');

const row=short.rows.find(x=>x.cardId==='EB01-006_P2_R1');
assert.equal(row.cost,2);
assert.equal(JSON.stringify(original),before,'sorting never mutates inventory entries');
const csv=V.csv(codes,'Box 1');
assert.match(csv,/^\ufeff"Box","Section"/);
assert.match(csv,/EB01-006_P2_R1/);
assert.match(csv,/S01-001/);
assert.match(V.codes(codes),/2xEB01-006_P2_R1  S01-001/);
assert.ok(appHasCapacitySetting(),'app must not expose a divider copy-count limit');
const malicious=[{id:'m',cardId:'OP01-010',name:'=HYPERLINK("evil")',qty:1,slot:'+1+1'}];
const bad=V.csv(V.buildPlan(malicious,[]),'Box');
assert.match(bad,/"'=HYPERLINK\(""evil""\)"/);
assert.match(bad,/"'\+1\+1"/);
function appHasCapacitySetting(){return !fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8').includes('vaultCapacity');}
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','styles.css'),'utf8');
assert.match(html,/data-view="vault"/);
const organizerScript=html.indexOf('<script src="vault-box-organizer.js?v=');
const mainScript=html.indexOf('<script src="app.js?v=');
assert.ok(organizerScript>=0&&mainScript>organizerScript,'Vault sorter must load before app on every release');
assert.match(app,/else if \(state\.view==='vault'\) app\.innerHTML=vaultView\(\)/);
assert.match(app,/function vaultView\(\)/);
assert.match(app,/function vaultPlan\(\)/);
assert.match(app,/function vaultPlanHtml\(\)/);
assert.match(app,/data-action="organize-location"/);
assert.match(app,/function vaultPlan\(\)[\s\S]*?window\.VaultBoxOrganizer\.buildPlan/);
const vaultFunctions=app.slice(app.indexOf('  function vaultBox(){'),app.indexOf('  function modal(body,wide=false)',app.indexOf('  function vaultBox(){')));
assert.doesNotMatch(vaultFunctions,/\bpersist\s*\(|\baddCopies\s*\(|\.rpc\s*\(/);
assert.ok(!vaultFunctions.includes('state.data.entries.push('));
assert.ok(!vaultFunctions.includes('state.data.entries='),'Vault must never mutate physical inventory');
assert.ok(!vaultFunctions.includes('scanView(')&&!vaultFunctions.includes('startCamera('));
assert.equal((app.match(/id="catalogSearch"/g)||[]).length,1,'Deck Builder must not duplicate Name/ID control');
assert.equal((app.match(/id="catalogSet"/g)||[]).length,1,'Deck Builder must not duplicate Set control');
assert.equal((app.match(/data-filter-color="/g)||[]).length,1,'Deck Builder must not duplicate Color controls');
assert.match(css,/@media print/);
console.log('PASS v1.4.9.1: exact DON cost sections (even 200+ copies), no quantity split, set/color/name grouping, read-only sorting');
