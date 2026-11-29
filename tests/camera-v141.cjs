'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
let source=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
source=source.replace('  render();loadCatalog();updateCloudBadge();',
 '  globalThis.TEST={scanner,state,scanView,cameraLensLabel,rearCameraChoices,zoomOptions,requestCameraStream,refreshCameraControls,startCamera,stopCamera};');
assert(source.includes('globalThis.TEST='));
const store={},elements=new Map(),mediaCalls=[];
let lastTrack=null;
function makeNode(){
 return {innerHTML:'',value:'',textContent:'',disabled:false,hidden:false,style:{},dataset:{},childElementCount:0,
   classList:{add(){},remove(){},toggle(){},contains(){return true}},setAttribute(){},getBoundingClientRect(){return {width:300,height:400}},
   addEventListener(){},play:async()=>{},focus(){}};
}
const doc={hidden:false,querySelector(k){if(!elements.has(k))elements.set(k,makeNode());return elements.get(k);},
 querySelectorAll(){return[]},addEventListener(){},createElement(){return makeNode();},body:{appendChild(){}}};
const navigator={onLine:true,mediaDevices:{
 async getUserMedia(request){
   mediaCalls.push(request);
   if(request.video.deviceId?.exact==='disconnected'){const e=new Error('device not available');e.name='NotFoundError';throw e;}
   lastTrack={label:'Back Camera',stop(){this.stopped=true;},
     getSettings(){return {facingMode:'environment',width:1920,height:1080,deviceId:'main'}},
     getCapabilities(){return {zoom:{min:1,max:2},focusMode:['continuous']}},
     async applyConstraints(settings){this.lastConstraints=settings;}};
   return {getTracks(){return[lastTrack]},getVideoTracks(){return[lastTrack]}};
 },
 async enumerateDevices(){return [{kind:'videoinput',deviceId:'front',label:'Front Camera'},
 {kind:'videoinput',deviceId:'main',label:'Back Camera'},
 {kind:'videoinput',deviceId:'multi',label:'Back Dual Wide Camera'},
 {kind:'videoinput',deviceId:'ultra',label:'Back Ultra Wide Camera'}]}
}};
const ctx={console,crypto:require('node:crypto').webcrypto,navigator,document:doc,
 window:{addEventListener(){},scrollTo(){},innerWidth:390,innerHeight:844,matchMedia(){return{matches:false}}},
 localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v},
 setTimeout,clearTimeout,setInterval(){},Intl,Date,Map,Set,URL,JSON,Math,Number,String,Object,Array,Blob};
vm.createContext(ctx);vm.runInContext(source,ctx);
const T=ctx.TEST;
const candidates=T.rearCameraChoices([
 {kind:'videoinput',deviceId:'a',label:'Back Camera'},
 {kind:'videoinput',deviceId:'b',label:'Back Ultra Wide Camera'},
 {kind:'videoinput',deviceId:'c',label:'Front Camera'},
 {kind:'audioinput',deviceId:'d',label:'Back Microphone'}]);
assert.deepEqual(Array.from(candidates,x=>x.id),['a','b']);
assert(T.cameraLensLabel('Back Camera').includes('physical main'));
assert(T.cameraLensLabel('Back Triple Camera').includes('multi-lens'));
assert.equal(T.rearCameraChoices([{kind:'videoinput',deviceId:'hidden',label:''}]).length,0,'do not guess lens from hidden labels');
assert.equal(T.zoomOptions({},{}).length,0,'older phones have no zoom UI');
assert(T.zoomOptions({zoom:{min:1,max:1.5}},{zoom:1}).some(x=>x===1.25));
assert(T.scanView().includes('scanCameraChoice')&&T.scanView().includes('refocus-camera'));
(async()=>{
 T.scanner.cameraDeviceId='main';
 await T.requestCameraStream();
 assert.equal(mediaCalls.at(-1).video.deviceId.exact,'main','explicitly choose real physical lens');
 T.scanner.cameraDeviceId='disconnected';
 await T.requestCameraStream();
 assert.equal(T.scanner.cameraDeviceId,'','fallback clears stale camera');
 assert.equal(mediaCalls.at(-1).video.facingMode.exact,'environment','fallback to automatic rear');
 T.state.view='scan';
 T.scanner.cameraDeviceId='';
 await T.startCamera();
 await new Promise(r=>setImmediate(r));
 assert(T.scanner.stream,'camera starts on iPhone 12 default path');
 assert(elements.get('#scanCameraChoice').innerHTML.includes('Back Camera'),'show physical lens choices after permission');
 assert(!elements.get('#scanCameraZoomLabel').hidden,'zoom only exposed if supported');
 assert(elements.get('#scanCameraDetail').textContent.includes('1920×1080'),'show real camera stream size');
 T.stopCamera();
 assert.equal(T.scanner.stream,null);
 assert(lastTrack.stopped,'stop releases camera hardware');
 console.log('PASS v1.4.1: physical rear lens selection, iOS fallback, focus/zoom guards, original camera default and stream cleanup');
})().catch(e=>{console.error(e);process.exitCode=1});
