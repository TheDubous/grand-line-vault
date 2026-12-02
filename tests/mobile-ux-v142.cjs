'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
let source=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
source=source.replace('  render();loadCatalog();updateCloudBadge();',
 '  globalThis.T={scanner,state,normalizeCatalog,variantOptions,renderScanEditor,syncScanCard,scanView,setMenuOpen,intelShortageLabel,stopCamera,restoreScanViewport,updateScanButtons,openCardDetail,exactPrinting,miniImg};');
assert(source.includes('globalThis.T='));
const elements=new Map(),listeners={},store={};
function createNode(key){
  const classSet=new Set();
  return {id:key,dataset:{},classList:{add(x){classSet.add(x)},remove(x){classSet.delete(x)},contains(x){return classSet.has(x)},toggle(x,force){if(force===false)classSet.delete(x);else if(force===true||!classSet.has(x))classSet.add(x);else classSet.delete(x);}},
    style:{},value:'',innerHTML:'',textContent:'',src:'',alt:'',disabled:false,hidden:false,childElementCount:0,
    setAttribute(k,v){this[k]=v},getBoundingClientRect(){return{width:340,height:430}},
    addEventListener(){},focus(){},blur(){},getContext(){return{drawImage(){}}},
    querySelector(){return null},querySelectorAll(){return[]}};
}
function get(k){if(!elements.has(k))elements.set(k,createNode(k));return elements.get(k)}
get('#scanMatchImage').parentElement={querySelector:()=>get('#artFallback')};
let isHidden=false;
const doc={get hidden(){return isHidden},querySelector:get,querySelectorAll(){return[]},
  addEventListener(event,handler){(listeners[event]??=[]).push(handler)},
  createElement(tag){return createNode('created:'+tag)},documentElement:{scrollTop:0},activeElement:{blur(){}}};
const streamTracks=[];
const nav={onLine:true,mediaDevices:{
 async getUserMedia(){
  const track={label:'Back Camera',stop(){this.stopped=true},getCapabilities(){return{}},
   getSettings(){return{facingMode:'environment',width:1920,height:1080,deviceId:'back'}}};
  streamTracks.push(track);
  return {getTracks(){return[track]},getVideoTracks(){return[track]}};
 },async enumerateDevices(){return[{kind:'videoinput',deviceId:'back',label:'Back Camera'}]}
}};
const ctx={document:doc,navigator:nav,console,crypto:require('node:crypto').webcrypto,
 window:{scrollY:173,innerWidth:390,innerHeight:845,addEventListener(){},scrollTo(){},matchMedia(){return{matches:false}}},
 localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v},
 setTimeout,clearTimeout,setInterval(){},Date,Intl,Map,Set,URL,JSON,Math,Number,String,Object,Array,Blob};
get('#scanVideo').play=async()=>{};
get('#modalLayer').querySelector=()=>get('#scan-submit');
vm.createContext(ctx);vm.runInContext(source,ctx);
const T=ctx.T;
assert(!T.scanView().includes('id="scanFlip"'),'front-camera button is gone');
assert(!source.includes("action==='flip-camera'"),'front-camera handler is gone');
assert(T.scanView().includes('id="scanCameraChoice"'),'rear camera controls preserved');
T.state.view='scan';
T.state.catalog=T.normalizeCatalog([
 {id:'OP05-015',name:'Known Card',category:'Character',colors:['Red'],rarity:'C',image:'https://example.com/base.png'},
 {id:'OP05-015_p1',name:'Known Card',category:'Character',colors:['Red'],rarity:'SEC',image:'https://example.com/alt.png'},
 {id:'OP05-015_p2',name:'Known Card',category:'Character',colors:['Red'],rarity:'R',image:'https://example.com/alt2.png'},
 {id:'OP05-016',name:'Normal Only',category:'Character',colors:['Red'],rarity:'C'}
]);
assert.equal(T.state.catalog.length,2,'base catalog remains deduplicated');
assert.equal(T.state.catalogVariants.length,2,'alternate art records retained for scanning');
assert.equal(T.variantOptions('OP05-015').length,3);
T.renderScanEditor('OP05-015');
const markup=get('#modalLayer').innerHTML;
assert(markup.includes('Rare / alternate artwork'));
assert(markup.includes('name="variantId"'));
assert(markup.includes('name="qty" type="text" inputmode="numeric"'));
assert.equal(T.scanner.beforeModalScroll,173,'remember camera scroll position before modal opens');
assert(markup.includes('data-card="OP05-015"'),'picker is initialized for this card in the actual HTML');
get('#scanVariantSelect').dataset.card='OP05-015';
let optionRebuilds=0;Object.defineProperty(get('#scanVariantSelect'),'innerHTML',{set(v){optionRebuilds++;this.value='';},get(){return '';}});
get('#scanCardId').value='OP05-015';
get('#scanRareArtwork').checked=true;
get('#scanVariantSelect').value='OP05-015_p2';
T.syncScanCard();
assert.equal(get('#scanVariantWrap').hidden,false);
assert.equal(optionRebuilds,0,'selection must not rebuild options or reset the selected value');
assert.equal(get('#scanVariantSelect').required,true);
assert.equal(get('#scanMatchImage').src,'https://example.com/alt2.png');
assert(get('#scanMatchMeta').textContent.includes('OP05-015_p2'));
get('#scanRareArtwork').checked=false;T.syncScanCard();
assert.equal(get('#scanVariantWrap').hidden,true);
assert.equal(get('#scanMatchImage').src,'https://example.com/base.png');
get('#scanCardId').value='OP05-016';T.syncScanCard();
assert.equal(get('#scanRareArtwork').disabled,true);
T.state.catalog=T.normalizeCatalog([
 {id:'OP06-086',name:'Gecko Moria',set:'OP06',rarity:'Super Rare',image:'https://example.com/moria.png'},
 {id:'OP06-086_p1',name:'Gecko Moria',set:'OP06',rarity:'Alternate Art',image:'https://example.com/moria-p1.png'},
 {id:'OP06-086_p2',name:'Gecko Moria',set:'PRB01',rarity:'Alternate Art',image:'https://example.com/moria-p2.png'},
 {id:'OP06-086_r1',name:'Gecko Moria',set:'PRB01',rarity:'Super Rare',image:'https://example.com/moria.png'},
 {id:'OP06-086_p2_r1',name:'Gecko Moria',set:'PRB02',rarity:'Alternate Art',image:'https://example.com/moria-p2.png'}
]);
assert.equal(T.variantOptions('OP06-086').length,5);
T.renderScanEditor('OP06-086');
assert(get('#modalLayer').innerHTML.includes('OP06-086_R1 · PRB01'));
get('#scanCardId').value='OP06-086';get('#scanVariantSelect').dataset.card='OP06-086';
get('#scanRareArtwork').checked=true;get('#scanVariantSelect').value='OP06-086_p2';T.syncScanCard();
assert.equal(get('#scanMatchImage').src,'https://example.com/moria-p2.png');
assert(get('#scanMatchMeta').textContent.includes('PRB01'));
get('#scanVariantSelect').value='OP06-086_R1';T.syncScanCard();
assert(get('#scanMatchMeta').textContent.includes('OP06-086_R1'));
T.scanner.dialogOpen=false;T.scanner.busy=true;T.scanner.stream={};
T.updateScanButtons();assert(get('#scanCapture').disabled);assert(get('#scanCapture').textContent.includes('Scanning'));assert.equal(get('#scanCapture')['aria-busy'],'true');
T.scanner.busy=false;T.scanner.dialogOpen=true;T.updateScanButtons();assert(get('#scanCapture').textContent.includes('Confirm'));
T.scanner.dialogOpen=false;T.updateScanButtons();assert(!get('#scanCapture').disabled);
T.scanner.stream=null;
// The physical printing must survive the thumbnail and detail route.
T.state.catalog=T.normalizeCatalog([
 {id:'OP14-104',name:'Gecko Moria',set:'OP14',rarity:'Super Rare',category:'Character',colors:['Yellow'],cost:8,power:10000,image:'https://example.com/standard.png'},
 {id:'OP14-104_p1',name:'Gecko Moria',set:'OP14',rarity:'Alternate Art',category:'Character',colors:['Yellow'],cost:8,power:10000,image:'https://example.com/parallel.png'}
]);
T.state.data.entries=[{id:'moria',cardId:'OP14-104_p1',name:'Gecko Moria',qty:1,locationId:'unsorted',slot:''}];
const beforeDetail=JSON.stringify(T.state.data);
assert.equal(T.exactPrinting('OP14-104_P1').image,'https://example.com/parallel.png');
assert(T.miniImg('OP14-104_p1').includes('data-id="OP14-104_p1"'));
assert(T.miniImg('OP14-104_p1').includes('https://example.com/parallel.png'));
assert(!T.miniImg('OP14-104_p9').includes('standard.png'));
T.openCardDetail('OP14-104_p1');
const detail=get('#modalLayer').innerHTML;
assert(detail.includes('CARD DETAILS · OP14-104_p1'));
assert(detail.includes('src="https://example.com/parallel.png"'));
assert(detail.includes('1 copies of this printing'));
assert(detail.includes('data-action="detail-add-copy" data-id="OP14-104_p1"'));
assert(detail.includes('data-id="OP14-104_p1" aria-pressed="true"'));
assert(detail.includes('data-id="OP14-104" aria-pressed="false"'));
T.openCardDetail('OP14-104');
assert(get('#modalLayer').innerHTML.includes('0 copies of this printing'));
assert(get('#modalLayer').innerHTML.includes('1×</strong> family owned'));
assert.equal(JSON.stringify(T.state.data),beforeDetail,'viewing printings must not alter stored card records');
assert(source.includes('appVersion:APP_VERSION'));
T.setMenuOpen(true);
assert(get('.sidebar').classList.contains('open'));
assert.equal(get('#menuToggle')['aria-expanded'],'true');
assert.equal(get('#sidebarBackdrop').hidden,false);
T.setMenuOpen(false);
assert(!get('.sidebar').classList.contains('open'));
assert.equal(get('#sidebarBackdrop').hidden,true);
assert.equal(T.intelShortageLabel({leaderOwned:0,missingCopies:0}),'Only the Leader is missing');
assert.equal(T.intelShortageLabel({leaderOwned:0,missingCopies:3}),'Leader + 3 main-deck copies missing');
assert.equal(T.intelShortageLabel({leaderOwned:1,missingCopies:0}),'Ready to assemble');
assert.equal(T.state.intel.leaderFilter,'all','missing-leader decks visible by default');
T.scanner.dialogOpen=true;T.scanner.autoPaused=true;
T.scanner.stream={getTracks(){return [{stop(){}}]},getVideoTracks(){return[]}};
isHidden=true;
for(const h of listeners.visibilitychange||[])h();
assert.equal(T.scanner.stream,null,'camera hardware released while switching apps');
assert.equal(T.scanner.resumeAfterVisibility,true);
assert.equal(T.scanner.autoPaused,true,'confirmation dialog stays paused');
(async()=>{
 isHidden=false;
 for(const h of listeners.visibilitychange||[])h();
 await new Promise(resolve=>setTimeout(resolve,800));
 assert(T.scanner.stream,'rear camera recovered when iOS app returned');
 assert.equal(T.scanner.autoPaused,true,'OCR does not resume behind open confirmation');
 T.stopCamera();
 console.log('PASS v1.4.2: front camera removed, rare-art selection, quantity UX, menu close, missing Leader and iOS background resume');
})().catch(e=>{console.error(e);process.exitCode=1});
