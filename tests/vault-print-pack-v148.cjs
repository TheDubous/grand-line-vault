/* v1.4.8.1: text-only cut dividers, meaningful titles, illustrated sorting list. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Vault=require('../vault-box-organizer.js');
const PDF=require('../vault-print-pack.js');

const catalog=[
  {id:'OP01-002',name:'Zoro',cost:3,colors:'Red',category:'Character',rarity:'Rare',types:['Straw Hat Crew'],image:'https://cards.example.org/OP01-002.webp'},
  {id:'OP02-003',name:'Luffy',cost:8,colors:'Black',category:'Character',rarity:'Super Rare',types:['Straw Hat Crew'],image:'https://cards.example.org/OP02-003.webp'},
  {id:'ST21-001',name:'Leader Test',cost:null,colors:'Red',category:'Leader',rarity:'Leader',types:['Navy'],image:'https://cards.example.org/ST21-001.webp'}
];
const entries=[
  {id:'a',cardId:'OP02-003',name:'Luffy',qty:3,slot:'C-2'},
  {id:'b',cardId:'ST21-001',name:'Leader Test',qty:1,slot:'A-1'},
  {id:'c',cardId:'OP01-002',name:'Zoro',qty:2,slot:'B-1'},
  {id:'d',cardId:'OP01-002_p1',name:'Zoro',qty:1,slot:'D-1'}
];
const before=JSON.stringify(entries);
const artVariants=[{id:'OP01-002_p1',image:'https://cards.example.org/OP01-002_p1.webp'}];
const plan=Vault.buildPlan(entries,catalog,{group:'set',sort:'code',variants:artVariants});
assert.equal(plan.sections.length,3);
assert.equal(plan.count,4);
assert.equal(plan.copies,7);
// An entire physical cost category must fit behind one text-only divider,
// regardless of how many copies it contains (the checklist may span pages).
const oversized=Vault.buildPlan([
 {id:'zero',cardId:'OP01-002',name:'Zoro',qty:420},
 {id:'one',cardId:'OP02-003',name:'Luffy',qty:275},
 {id:'other',cardId:'ST21-001',name:'Leader Test',qty:13}
],catalog,{sort:'cost-asc',group:'none',capacity:25});
assert.deepEqual(oversized.sections.map(s=>s.label),
 ['DON!! COST 3','DON!! COST 8','DON!! COST Unknown']);
assert.equal(oversized.sections[0].copies,420,'A 420-copy cost group must not split');
assert.equal(PDF.pagePlan(oversized,{format:'dividers'}).length,1,'Print one divider per category, not per 200 cards');
assert.equal(plan.rows.find(r=>r.cardId==='OP01-002_P1').artStatus,'exact','exact alternative art used when listed');
const unknown=Vault.buildPlan([{id:'e',cardId:'OP01-002_p2_r1',name:'Zoro',qty:1}],catalog);
assert.equal(unknown.rows[0].artStatus,'representative');
assert.equal(unknown.rows[0].image,catalog[0].image);
assert.equal(JSON.stringify(entries),before,'Vault card art mapping must not change inventory entries');

for(const orientation of ['portrait','landscape']){
 const d=PDF.a4Dimensions(orientation);
 assert.deepEqual(d,orientation==='portrait'?{w:210,h:297}:{w:297,h:210});
 for(const style of ['small','large']){
  for(const kind of ['dividers','labels']){
   const g=PDF.grid(orientation,kind,style);
   assert.ok(g.perPage>=1);
   const maxX=g.startX+(g.columns-1)*(g.w+g.gap)+g.w;
   const maxY=g.top+(g.rows-1)*(g.h+g.gap)+g.h;
   assert.ok(g.startX>=10&&maxX<d.w-9,kind+' printable within paper width');
   assert.ok(maxY<d.h-9,kind+' printable within page height');
  }
 }
}
assert.equal(PDF.options({format:'not-real',orientation:'nope',style:'nope'}).format,'full');
assert.equal(PDF.options({format:'not-real',orientation:'nope',style:'nope'}).orientation,'portrait');
assert.equal(PDF.options({images:false}).images,false);
assert.equal(PDF.selectedSections(plan,PDF.options({section:'S02'})).length,1);
assert.equal(PDF.selectedSections(plan,PDF.options({section:'no-match'})).length,0);
const p=PDF.pagePlan(plan,{format:'full',style:'small'});
assert.deepEqual(p.map(x=>x.kind),['dividers','labels','sheets']);
assert.equal(PDF.pagePlan(plan,{format:'labels'}).length,1);
assert.equal(PDF.pagePlan(plan,{format:'sheets'}).length,1);
assert.equal(PDF.pagePlan(plan,{format:'dividers',section:'S01'}).length,1);
assert.ok(PDF.filename('Box 1','full').endsWith('.pdf'));
assert.doesNotMatch(PDF.filename('Box 1','full'),/\s/);

const made=[];
class FakeJsPDF{
 constructor(opts){
  this.opts=opts;this.pages=[[]];this.current=0;made.push(this);
  this.internal={getNumberOfPages:()=>this.pages.length};
 }
 addPage(){this.pages.push([]);this.current=this.pages.length-1;}
 setPage(page){this.current=page-1;}
 op(name,args){this.pages[this.current].push({name,args});return this;}
 setFillColor(...a){return this.op('fill',a);}
 rect(...a){return this.op('rect',a);}
 setFont(...a){return this.op('font',a);}
 setTextColor(...a){return this.op('color',a);}
 setFontSize(...a){this.size=a[0];return this.op('size',a);}
 text(...a){return this.op('text',a);}
 setDrawColor(...a){return this.op('drawColor',a);}
 setLineWidth(...a){return this.op('lineWidth',a);}
 setLineDashPattern(...a){return this.op('dash',a);}
 line(...a){return this.op('line',a);}
 addImage(...a){return this.op('image',a);}
 getTextWidth(s){return String(s).length*(this.size||11)*0.20;}
 output(kind){assert.equal(kind,'blob');return new Blob(['%PDF-1.6\nFAKE-TEST'+'.'.repeat(250)],{type:'application/pdf'});}
}
global.window={jspdf:{jsPDF:FakeJsPDF}};
global.document={createElement(type){
 assert.equal(type,'canvas');
 return {width:0,height:0,getContext(){return {fillRect(){},drawImage(){},set fillStyle(v) {}};},toDataURL:()=> 'data:image/jpeg;base64,ZmFrZQ=='};
}};
async function go(){
 const result=await PDF.createPdf(plan,'Box 1',{format:'full',images:false});
 assert.ok(result.blob instanceof Blob);
 assert.equal(result.blob.type,'application/pdf');
 assert.equal(result.pages,3);
 assert.equal(result.sections,3);
 assert.equal(made[0].pages.length,3);
 const textCalls=made[0].pages.flat().filter(x=>x.name==='text').map(x=>String(x.args[0]));
 assert.ok(textCalls.includes('S01'));
 assert.ok(textCalls.includes('SET OP01'),'Section uses actual sorting category, not Section 1');
 assert.ok(!textCalls.includes('Section 1'),'No generic sorting title');
 assert.ok(textCalls.some(x=>x.includes('sorting checklist')));
 assert.ok(textCalls.some(x=>x.includes('OP01-002')));
 assert.ok(textCalls.some(x=>x.includes('Digital inventory unchanged')));
 assert.ok(made[0].pages.flat().some(x=>x.name==='dash'),'Cut lines drawn');
 assert.ok(made[0].pages.flat().some(x=>x.name==='rect'),'Physical cut cards drawn');
 assert.ok(!made[0].pages.flat().some(x=>x.name==='image'),'Images off must not embed artwork');
 for(const page of made[0].pages.slice(0,2)){
   const dividerPageText=page.filter(x=>x.name==='text').map(x=>String(x.args[0]));
   assert.ok(!dividerPageText.some(x=>/physical copies|records|representative art/i.test(x)),
     'Physical dividers and labels have no quantity or image metadata');
 }

 const labels=await PDF.createPdf(plan,'Box 1',{format:'labels',images:true,cutlines:false,section:'S01'});
 assert.equal(labels.pages,1);
 assert.ok(!made[1].pages.flat().some(x=>x.name==='image'),'Labels only do not fetch artworks');
 assert.ok(!made[1].pages.flat().some(x=>x.name==='dash'),'Cut lines off omits dashed trim');

 let imagesDownloaded=0;
 global.Image=class{
   set src(url){this.naturalWidth=140;this.naturalHeight=195;
     queueMicrotask(()=>{imagesDownloaded++;this.onload?.();});
   }
 };
 const dividers=await PDF.createPdf(plan,'Box 1',{format:'dividers',images:true});
 assert.equal(dividers.artMissing,0);
 assert.equal(imagesDownloaded,0,'Never load images for dividers-only PDFs');
 assert.ok(!made.at(-1).pages.flat().some(x=>x.name==='image'),'Divider PDF contains no artwork');
 const dividerWords=made.at(-1).pages.flat().filter(x=>x.name==='text').map(x=>String(x.args[0]));
 assert.ok(dividerWords.includes('SET OP01'),'Actual category is printed prominently');

 const withArt=await PDF.createPdf(plan,'Box 1',{format:'full',images:true});
 assert.equal(withArt.artMissing,0);
 assert.ok(imagesDownloaded>0,'Sorting sheets still load card art when selected');
 const fullPages=made.at(-1).pages;
 assert.ok(!fullPages[0].some(x=>x.name==='image'),'Full pack divider pages contain no images');
 assert.ok(!fullPages[1].some(x=>x.name==='image'),'Full pack label pages contain no images');
 const imgCalls=fullPages.slice(2).flat().filter(x=>x.name==='image');
 assert.ok(imgCalls.length>0,'Detailed sorting sheets still embed card artwork');
 for(const item of imgCalls){
   const [, ,x,,w] = item.args;
   assert.ok(x>0 && x+w<210,'Image must remain within A4 page');
 }
 assert.equal(JSON.stringify(entries),before,'PDF export must not mutate inventory');
 const moduleSource=fs.readFileSync(path.join(__dirname,'..','vault-print-pack.js'),'utf8');
 const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
 const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.ok(index.includes('<script src="vault-print-pack.js?v='),'PDF exporter must be included on every release');
 assert.match(app,/data-action="vault-pdf"/);
 assert.match(app,/data-action="vault-pdf-create"/);
 assert.match(app,/function createVaultPdf\(/);
 assert.match(app,/data-vault-art/);
 assert.match(app,/Base art shown.*exact printing/);
 const vault=app.slice(app.indexOf('  function vaultBox(){'),app.indexOf('  function modal(body,wide=false)',app.indexOf('  function vaultBox(){')));
 assert.doesNotMatch(vault,/\bpersist\s*\(|\baddCopies\s*\(|\.rpc\s*\(/);
 assert.doesNotMatch(vault,/scanner\.(?:stream|worker|matchId)\s*=/);
 assert.doesNotMatch(moduleSource,/\bfetch\s*\(\s*['"]https?:\/\/(?:supabase|api)/);
 console.log('PASS v1.4.8.1 text-only physical dividers, sorting headings, and illustrated sorting sheets');
}
go().catch(err=>{console.error(err);process.exitCode=1;});
