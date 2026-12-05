/* Deck JPG export regression tests: read-only, draft-safe, alternate printings count together. */
'use strict';
const assert=require('node:assert/strict');
const JPG=require('../deck-image-export.js');
const catalog=[
  {id:'OP05-002',name:'Belo Betty',image:''},
  {id:'OP05-015',name:'Revolutionary Army',image:''},
  {id:'ST21-002',name:'Another card',image:''},
  {id:'OP14-048',name:'Shiryu',image:''}
];
const deck={id:'d',name:'Belo Betty Draft',leaderId:'OP05-002',cards:[
  {cardId:'ST21-002',qty:4},{cardId:'OP05-015',qty:4},{cardId:'OP14-048',qty:2}
]};
const inventory=[
  {cardId:'ST21-002',qty:2},{cardId:'ST21-002_p1',qty:1},
  {cardId:'OP05-015',qty:4},{cardId:'OP14-048',qty:1}
];
const before=JSON.stringify({deck,inventory});
const full=JPG.buildModel(deck,inventory,catalog,'full');
assert.equal(full.planned,10);
assert.equal(full.unfilled,40);
assert.equal(full.missingCopies,2);
assert.equal(full.missingLeader,1);
assert.equal(full.missingTotal,3);
assert.deepEqual(full.cards.map(x=>x.id),['ST21-002','OP05-015','OP14-048']);
assert.deepEqual(full.cards.map(x=>x.qty),[4,4,2]);
const missing=JPG.buildModel(deck,inventory,catalog,'missing');
assert.equal(missing.mode,'missing');
assert.equal(missing.planned,10);
assert.equal(missing.unfilled,40);
assert.equal(missing.missingTotal,3);
assert.deepEqual(missing.cards.map(x=>[x.id,x.qty]),[['ST21-002',1],['OP14-048',1]]);
assert.equal(missing.leader.id,'OP05-002');
assert.equal(JPG.filename(full),'grand-line-vault-belo-betty-draft-deck.jpg');
assert.equal(JPG.filename(missing),'grand-line-vault-belo-betty-draft-missing-cards.jpg');
assert.equal(JPG.baseId('ST21-002_p3'),'ST21-002');
assert.equal(JPG.baseId('OP05-002_r2'),'OP05-002');
assert.equal(JSON.stringify({deck,inventory}),before,'export calculation must never mutate decks or inventory');
// Scenario requested: physical collection has 30 of the 50 fully planned main-deck copies.
const fifty={name:'Full virtual plan',leaderId:'OP05-002',cards:Array.from({length:13},(_,i)=>({cardId:'OP01-'+String(i+1).padStart(3,'0'),qty:i===12?2:4}))};
const have30=fifty.cards.slice(0,7).map(c=>({...c})).concat([{cardId:fifty.cards[7].cardId,qty:2}]);
const planned=JPG.buildModel(fifty,have30,[],'full');
const wanted=JPG.buildModel(fifty,have30,[],'missing');
assert.equal(planned.planned,50);
assert.equal(planned.unfilled,0);
assert.equal(wanted.missingCopies,20);
assert.equal(wanted.cards.reduce((sum,c)=>sum+c.qty,0),20);
const partial=JPG.buildModel({name:'30 selected',leaderId:'',cards:fifty.cards.slice(0,7).concat([{cardId:fifty.cards[7].cardId,qty:2}])},have30,[],'missing');
assert.equal(partial.planned,30);
assert.equal(partial.unfilled,20);
assert.equal(partial.missingCopies,0);
assert.equal(partial.leader,null);
assert.deepEqual(partial.cards,[]);
assert.equal(JPG.buildModel({name:'Empty',cards:[]},[],[]).planned,0);
// Exercise Canvas/JPG creation without network or real browser; missing artwork must not break export.
const paintedLabels=[];
const fakeContext={
  beginPath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},closePath(){},fill(){},fillRect(){},
  drawImage(){},fillText(text,x,y){paintedLabels.push({text,x,y});},measureText(s){return {width:String(s).length*12};}
};
global.document={createElement(type){
  assert.equal(type,'canvas');
  return {width:0,height:0,getContext(){return fakeContext;},
    toBlob(fn,type){assert.equal(type,'image/jpeg');fn(new Blob(['simulated-jpg'],{type}));}};
}};
global.Image=class{set src(_url){queueMicrotask(()=>this.onerror?.());}};
(async()=>{
 const result=await JPG.renderJpeg(missing);
 assert.equal(result.blob.type,'image/jpeg');
 assert.equal(result.missingArt,3);
 assert.equal(result.width,1920);
 assert.ok(result.height>700);
 // Explicit regression: exported raster must contain neither top nor footer branding.
 assert.ok(!paintedLabels.some(item=>/grand line vault/i.test(item.text)),'No product branding should be painted into JPG');
 assert.ok(paintedLabels.some(item=>item.text==='Belo Betty Draft'),'Deck name should remain');
 const leaderCode=paintedLabels.filter(item=>item.text==='OP05-002').at(-1);
 const section=paintedLabels.find(item=>item.text==='MISSING CARDS');
 const mainCardCode=paintedLabels.filter(item=>item.text==='ST21-002').at(-1);
 assert.ok(leaderCode&&section&&mainCardCode,'Leader code, section and main-card code should be drawn');
 assert.ok(section.y-leaderCode.y>=75,'Section heading must not overlap Leader card code');
 assert.ok(mainCardCode.y>section.y+100,'Cards must start below the section heading');
 // The pictured Koby issue was in FULL export mode: explicitly test MAIN DECK too.
 const beforeOwned=paintedLabels.length;
 const ownedLeader=JPG.buildModel(deck,[...inventory,{cardId:'OP05-002_p1',qty:1}],catalog,'missing');
 assert.equal(ownedLeader.missingTotal,2);
 const compact=await JPG.renderJpeg(ownedLeader);
 const compactLabels=paintedLabels.slice(beforeOwned);
 assert.equal(compact.missingArt,2,'owned Leader must not be loaded or counted as missing art');
 assert.ok(compact.height<result.height,'missing-only layout is compact when the Leader is owned');
 assert.ok(!compactLabels.some(item=>item.text==='OP05-002'||item.text==='LEADER'),'owned Leader must not appear in shopping JPG');
 assert.ok(compactLabels.some(item=>item.text==='MISSING CARDS'));
 assert.ok(!compactLabels.some(item=>item.text==='OP05-015'),'fully owned main-deck card must not appear');
 const beforeFull=paintedLabels.length;
 await JPG.renderJpeg(full);
 const fullLabels=paintedLabels.slice(beforeFull);
 assert.ok(!fullLabels.some(item=>/grand line vault/i.test(item.text)),'Full deck JPG must also be unbranded');
 const fullLeaderCode=fullLabels.filter(item=>item.text==='OP05-002').at(-1);
 const mainHeading=fullLabels.find(item=>item.text==='MAIN DECK');
 assert.ok(fullLeaderCode&&mainHeading&&mainHeading.y-fullLeaderCode.y>=75,'MAIN DECK heading must not overlap Leader code');
 console.log('Deck JPG export v1.4.4 layout tests passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
