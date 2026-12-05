/* Grand Line Vault v1.5.6.2 — scanner feedback and exact artwork picker; iPhone scanning, verified variants and navigation fixes.
   Existing collections migrated by 01-CREATE-AND-MIGRATE.sql. */
(() => {
  'use strict';

  const APP_VERSION = '1.5.6.2';
  const KEY = 'grand-line-vault-v1';
  const SOURCE = 'https://cdn.jsdelivr.net/gh/michalkiral/optcg-data-limitless@main/data/index/cards_by_id.json';
  const SOURCE_BACKUP = 'https://raw.githubusercontent.com/michalkiral/optcg-data-limitless/main/data/index/cards_by_id.json';
  const SOURCE_FALLBACK = 'https://raw.githubusercontent.com/michalkiral/optcg-data/main/data/index/cards_by_id.json';
  const IMG_BASE = 'https://en.onepiece-cardgame.com/images/cardlist/card/';
  const app = document.querySelector('#app');
  const modalLayer = document.querySelector('#modalLayer');
  const catalogStatus = document.querySelector('#catalogStatus');
  const toasts = document.querySelector('#toast');
  const views = new Set(['dashboard', 'catalog', 'inventory', 'locations', 'vault', 'scan', 'decks', 'intelligence', 'cloud', 'pricing']);
  const DEFAULT_LOCATION_ID = 'unsorted';
  const MAX_QTY = 999999;
  const dateNow = () => new Date().toISOString();
  // Match printing families without rewriting the physical printing ID.
  // Keep the historical normalizer ONLY while decoding existing saved decks:
  // a different interpretation must not silently rewrite old deck records.
  const legacyBaseCardId = value => String(value || '').trim().toUpperCase().replace(/_(?:P|R)\d+$/i, '');
  const baseCardId = value => window.CardIdentity?.baseId(value)||
    String(value || '').trim().toUpperCase().replace(/(?:_P\d+|_R\d+)+$/g,'');
  const uid = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const safeId = value => String(value ?? '').trim().toUpperCase().replace(/\s/g, '').replace(/_P(\d+)$/, (_,n) => `_p${n}`);
  const validId = value => /^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/.test(value);
  const qtyValue = value => { const n = Number(value); return Number.isSafeInteger(n) && n >= 1 && n <= MAX_QTY ? n : null; };
  const imageUrl = id => validId(id) ? IMG_BASE + encodeURIComponent(id) + '.png' : '';
  const fmt = value => Number(value || 0).toLocaleString('en-US');

  function initialData() {
    return {
      version: 1,
      decks: [],
      presets: [],
      locations: [
        {id: 'unsorted', name: 'Unsorted', kind: 'Box', note: 'Cards waiting to be organized.'},
        {id: 'box-1', name: 'Box 1', kind: 'Box', note: ''},
        {id: 'box-2', name: 'Box 2', kind: 'Box', note: ''},
        {id: 'box-3', name: 'Box 3', kind: 'Box', note: ''},
      ],
      entries: []
    };
  }

  function normalizeData(input) {
    if (!input || typeof input !== 'object' || !Array.isArray(input.locations) || !Array.isArray(input.entries)) {
      throw new Error('This is not a Grand Line Vault backup.');
    }
    if (input.locations.length > 5000 || input.entries.length > 100000) throw new Error('Backup is too large.');
    const locs = []; const seenLocs = new Set();
    for (const l of input.locations) {
      if (!l || typeof l !== 'object' || !String(l.id || '').trim()) continue;
      const id = String(l.id).slice(0, 100);
      if (seenLocs.has(id)) continue;
      seenLocs.add(id);
      locs.push({ id, name: String(l.name || 'Unnamed location').slice(0, 100), kind: String(l.kind || 'Box').slice(0, 40), note: String(l.note || '').slice(0, 500) });
    }
    if (!seenLocs.has(DEFAULT_LOCATION_ID)) locs.unshift({id:'unsorted', name:'Unsorted', kind:'Box', note:'Cards waiting to be organized.'});
    const entries = []; const unique = new Map();
    for (const e of input.entries) {
      if (!e || typeof e !== 'object') continue;
      const cardId = safeId(e.cardId); const qty = qtyValue(e.qty);
      if (!validId(cardId) || qty === null) continue;
      const locationId = seenLocs.has(String(e.locationId)) ? String(e.locationId) : DEFAULT_LOCATION_ID;
      const slot = String(e.slot || '').slice(0, 100).trim();
      const name = String(e.name || cardId).slice(0, 150);
      const rarity = String(e.rarity || '').slice(0, 45);
      const colors = String(e.colors || '').slice(0, 100);
      const note = String(e.note || '').slice(0, 1000);
      const key = `${cardId}\u0000${locationId}\u0000${slot.toLowerCase()}`;
      if (unique.has(key)) {
        const existing = unique.get(key);
        existing.qty = Math.min(MAX_QTY, existing.qty + qty);
      } else {
        const entry = {id: String(e.id || uid()).slice(0, 100), cardId, name, rarity, colors, qty, locationId, slot, note, updatedAt:String(e.updatedAt || dateNow()).slice(0, 60)};
        entries.push(entry); unique.set(key, entry);
      }
    }
    // A deck is a saved list of base card IDs, separate from the physical printing and position.
    // Keep the localStorage key stable across future app upgrades to preserve collections.
    const decks=[]; const seenDecks=new Set();
    for(const d of (Array.isArray(input.decks)?input.decks:[]).slice(0,1000)) {
      if(!d || typeof d!=='object')continue;
      const id=String(d.id||uid()).slice(0,100); if(seenDecks.has(id))continue;seenDecks.add(id);
      const cards=[];const byBase=new Map();
      for(const c of (Array.isArray(d.cards)?d.cards:[]).slice(0,100)){
        const cardId=legacyBaseCardId(c.cardId);const qty=Number(c.qty);
        if(!validId(cardId)||!Number.isInteger(qty)||qty<1||qty>4)continue;
        byBase.set(cardId,Math.min(4,(byBase.get(cardId)||0)+qty));
      }
      for(const [cardId,qty] of byBase)cards.push({cardId,qty});
      const leaderId=legacyBaseCardId(d.leaderId||'');
      decks.push({id,name:String(d.name||'Unnamed deck').slice(0,100),leaderId:validId(leaderId)?leaderId:'',cards,reserved:Boolean(d.reserved),createdAt:String(d.createdAt||dateNow()).slice(0,60),updatedAt:String(d.updatedAt||dateNow()).slice(0,60)});
    }
    const presets=[];const seenPresets=new Set();
    for(const p of (Array.isArray(input.presets)?input.presets:[]).slice(0,100)){
      if(!p||typeof p!=='object')continue;
      const id=String(p.id||uid()).slice(0,100);
      if(seenPresets.has(id))continue;seenPresets.add(id);
      const f=p.filters||{};
      const safeFilters={effect:String(f.effect||'').slice(0,300),effectMode:['all','any','phrase'].includes(f.effectMode)?f.effectMode:'all',effectTarget:['both','effect','trigger'].includes(f.effectTarget)?f.effectTarget:'both',trait:String(f.trait||'').slice(0,300),traitMode:f.traitMode==='all'?'all':'any',category:String(f.category||'all').slice(0,50),rarity:String(f.rarity||'all').slice(0,50),attribute:String(f.attribute||'all').slice(0,50),counter:String(f.counter||'all').slice(0,50),powerMin:String(f.powerMin||'').slice(0,15),powerMax:String(f.powerMax||'').slice(0,15),costs:Array.isArray(f.costs)?f.costs.map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<100):[],ownedOnly:Boolean(f.ownedOnly),sort:String(f.sort||'id'),hideVariants:Boolean(f.hideVariants)};
      presets.push({id,name:String(p.name||'Unnamed preset').slice(0,80),query:String(p.query||'').slice(0,100),color:String(p.color||'all').slice(0,20),colors:Array.isArray(p.colors)?p.colors.filter(x=>['Red','Green','Blue','Purple','Black','Yellow'].includes(x)).slice(0,6):[],set:String(p.set||'all').slice(0,25),filters:safeFilters});
    }
    return {version:1,locations:locs,entries,decks,presets};
  }

  function loadData() {
    try { const raw=localStorage.getItem(KEY); return raw ? normalizeData(JSON.parse(raw)) : initialData(); }
    catch (err) { console.warn('Cannot load saved collection:', err); return initialData(); }
  }
  const SCANNER_BOX_KEY = 'grand-line-vault-last-box-v1';
  const SCANNER_AUTO_KEY = 'grand-line-vault-auto-enabled';
  const scanner = {stream:null,worker:null,workerLoading:null,scriptLoading:null,busy:false,session:0,lastLocationId:(localStorage.getItem(SCANNER_BOX_KEY)||'box-1'),lastSlot:'',saved:0,lastSavedLabel:'', autoEnabled:localStorage.getItem(SCANNER_AUTO_KEY)!=='off', autoPaused:false, autoTimer:null, scanToken:0, autoHistory:[], autoCandidateKey:'', autoCandidateSeenAt:0, autoCandidateHits:0, autoAttempt:0, autoIgnoreId:'', autoClearFrames:0, facing:'environment', resumeAfterVisibility:false, resumingCamera:false, cameraStarting:false, beforeModalScroll:0, cameraDeviceId:'', cameraDevices:[], cameraGeneration:0, cameraInfo:'', focusInfo:'', zoomSupport:null, zoomValue:1, dialogOpen:false, matchId:'', nameCandidates:[], detectedName:''};
  const state = {view:'dashboard', data:loadData(), catalog:[], catalogVariants:[], loaded:false, catalogError:'', catalogLoadedAt:null, catalogIdentityWarnings:0, query:'', color:'all', colors:new Set(), set:'all', perPage:48, inventoryQuery:'', inventoryLocation:'all', bulkInventoryIds:new Set(), bulkCatalogIds:new Set(), deckAvailability:'all', deckValidOnly:false, vaultBoxId:'', vaultSort:'code', vaultGroup:'none', vaultDescending:false, vaultPageSize:60, vaultChecked:new Set(), deckMobileTab:'pool', deckPickOpen:false, deckPick:{deckId:'',checked:new Set()}, activeDeckId:'', intel:{feed:[],loaded:false,error:'',ref:null,draft:null,changes:[],mode:'exact',leaderFilter:'all',maxMissing:99,playstyle:'balanced',display:20,rankMode:'collection',formatFilter:'all',legalFilter:'all',leaderQuery:'',manualRefs:[],ownedOnlyBuild:true,standardOnlyBuild:false}, filters: {effect:'',effectMode:'all',effectTarget:'both',trait:'',traitMode:'any',category:'all',rarity:'all',attribute:'all',counter:'all',powerMin:'',powerMax:'',costs:new Set(),ownedOnly:false,sort:'id',hideVariants:false}};
  const CLOUD_KEY = 'grand-line-vault-cloud-settings-v1';

  // v1.2: Supabase is the only editable source; localStorage is read-only cache.
  const sync={client:null,user:null,ready:false,busy:false,connecting:false,config:null,lastStatus:'Sign in to edit',lastSuccess:null,diagnostic:'Not connected',pendingEmail:'',baseline:null,optimistic:null,queue:[],writing:false,loading:false,dirty:false,refreshTimer:null,channel:null,lastWrite:Promise.resolve(),writeError:null};
  const copyData=d=>JSON.parse(JSON.stringify(d));
  function syncStatus(message){sync.lastStatus=message;const el=document.querySelector('#cloudState');if(el)el.textContent=message;updateCloudBadge();}
  function updateCloudBadge(){
    const el=document.querySelector('#globalCloudStatus');if(!el)return;
    const label=sync.writing?'Saving to cloud…':sync.ready?'Cloud live · synced':sync.user?'Cloud unavailable':'Sign in · read only';
    el.textContent=label;el.dataset.state=sync.ready?(sync.writing?'warning':'synced'):'warning';el.title=sync.lastStatus;
  }
  function entryKey(e){return `${String(e.cardId).toUpperCase()}\u0000${String(e.locationId)}\u0000${String(e.slot||'').trim().toLowerCase()}`;}
  function objectPatches(before,after,kind){
    const a=new Map(before.map(x=>[x.id,x])),b=new Map(after.map(x=>[x.id,x]));const patches=[];
    for(const id of new Set([...a.keys(),...b.keys()])){
      const old=a.get(id)||null,now=b.get(id)||null;
      if(JSON.stringify(old)!==JSON.stringify(now))patches.push({kind,id,before:old,after:now});
    }
    return patches;
  }
  function diffData(before,after){
    const early=[],later=[];
    for(const op of objectPatches(before.locations,after.locations,'locations'))(op.after?early:later).push(op);
    const a=new Map(before.entries.map(x=>[entryKey(x),x])),b=new Map(after.entries.map(x=>[entryKey(x),x]));
    const changes=[];
    for(const key of new Set([...a.keys(),...b.keys()])){
      const old=a.get(key),now=b.get(key);const delta=(now?.qty||0)-(old?.qty||0);
      if(delta){const e=now||old;changes.push({kind:'inventory',cardId:e.cardId,locationId:e.locationId,slot:String(e.slot||'').trim().toLowerCase(),delta,name:e.name||e.cardId,rarity:e.rarity||'',colors:e.colors||'',note:e.note||''});}
      if(old&&now&&['name','note','rarity','colors'].some(k=>(old[k]||'')!==(now[k]||''))){
        const fields=e=>({name:e.name||'',note:e.note||'',rarity:e.rarity||'',colors:e.colors||''});
        changes.push({kind:'inventory_meta',cardId:now.cardId,locationId:now.locationId,slot:String(now.slot||'').trim().toLowerCase(),before:fields(old),after:fields(now)});
      }
    }
    return [...early,...changes,...later,...objectPatches(before.decks,after.decks,'decks'),...objectPatches(before.presets,after.presets,'presets')];
  }
  function restoreCloudSnapshot(message){
    state.data=copyData(sync.baseline||loadData());sync.optimistic=copyData(state.data);
    if(state.view!=='scan')render();syncStatus(message);toast(message,true);
  }
  function canEditNow(){return !!(sync.ready&&sync.user&&navigator.onLine);}
  function requireCloudEdit(){if(canEditNow())return true;toast('Sign in and connect to the shared cloud before changing cards or decks.',true);return false;}
  function persist(){
    if(!sync.ready||!sync.user||!navigator.onLine){
      restoreCloudSnapshot('Cloud unavailable: this change was NOT saved. Reconnect before editing.');return false;
    }
    const before=sync.optimistic||sync.baseline||state.data,after=copyData(state.data);
    const ops=diffData(before,after);
    if(!ops.length)return true;
    sync.optimistic=after;
    for(let i=0;i<ops.length;i+=200){sync.queue.push({id:uid(),ops:ops.slice(i,i+200)});}
    syncStatus('Saving to the shared cloud…');
    sync.lastWrite=flushCloudQueue();
    return true;
  }
  async function flushCloudQueue(){
    if(sync.writing)return sync.currentFlush||Promise.resolve();
    sync.writing=true;
    sync.currentFlush=(async()=>{
      try{
        while(sync.queue.length){
          const item=sync.queue[0];
          // Supabase RPC runs the entire batch in one Postgres transaction.
          const {error}=await sync.client.rpc('vault_v12_apply',{p_request_id:item.id,p_ops:item.ops});
          if(error)throw error;
          sync.queue.shift();sync.lastSuccess=new Date();
        }
        sync.baseline=copyData(sync.optimistic);syncStatus('All changes saved to shared cloud');sync.writeError=null;
      }catch(err){
        sync.writeError=err;
        sync.ready=false;sync.queue.length=0;
        restoreCloudSnapshot('Cloud save failed: '+(err.message||String(err))+'. Refresh before editing.');
      }finally{
        sync.writing=false;sync.currentFlush=null;updateCloudBadge();
        if(sync.user)await establishCloud({silent:true});
      }
    })();
    return sync.currentFlush;
  }
  async function waitForCloudSave(){const pending=sync.currentFlush||sync.lastWrite;await pending;return Boolean(sync.ready&&!sync.writeError);}
  function toast(message, error = false) {
    toasts.textContent=message; toasts.className=error ? 'show error' : 'show';
    clearTimeout(toast.timeout); toast.timeout=setTimeout(()=>{toasts.className='';},3900);
  }
  const locationById = id => state.data.locations.find(l=>l.id===id);
  const allQty = () => state.data.entries.reduce((n,e)=>n+e.qty,0);
  const uniqueCards = () => new Set(state.data.entries.map(e=>e.cardId)).size;
  const qtyFor = cardId => state.data.entries.reduce((n,e)=>n+(e.cardId===cardId?e.qty:0),0);
  const entryCounts = id => state.data.entries.filter(e=>e.locationId===id).reduce((n,e)=>n+e.qty,0);
  const locationOptions = (selected = '') => state.data.locations.map(l=>`<option value="${escapeHtml(l.id)}" ${l.id===selected?'selected':''}>${escapeHtml(l.name)}</option>`).join('');
  const friendlyDate = value => { try {return new Intl.DateTimeFormat('en', {month:'short',day:'numeric',year:'numeric'}).format(new Date(value));} catch { return '—'; } };
  const setFrom = id => id.replace(/_p\d+$/i,'').split('-')[0] || 'Other';
  const cardName = card => (card && card.name) || (card && card.id) || 'Unknown card';
  const badgeColor = str => `<span class="badge">${escapeHtml(str || 'Unknown')}</span>`;
  const fallbackCards = [
    {id:'OP05-002', name:'Belo Betty', rarity:'Leader', colors:'Red / Yellow', category:'Leader', types:['Revolutionary Army'],effect:'',cost:null,counter:null,attributes:[]},
    {id:'OP01-001', name:'Roronoa Zoro', rarity:'Leader', colors:'Red', category:'Leader', types:['Supernovas','Straw Hat Crew'],effect:'',cost:null,counter:null,attributes:[]}
  ];

  function render() {
    document.querySelectorAll('[data-view]').forEach(btn=>btn.classList.toggle('active',btn.dataset.view===state.view));
    if (state.view==='scan') app.innerHTML=scanView();
    else if (state.view==='catalog') app.innerHTML = catalogView();
    else if (state.view==='inventory') app.innerHTML=inventoryView();
    else if (state.view==='locations') app.innerHTML=locationsView();
    else if (state.view==='vault') app.innerHTML=vaultView();
    else if (state.view==='decks') app.innerHTML=decksView();
    else if (state.view==='intelligence') app.innerHTML=intelligenceView();
    else if (state.view==='cloud') app.innerHTML=cloudView();
    else if (state.view==='pricing') app.innerHTML=pageHeading('MARKET ANALYTICS','Cardmarket prices','Read-only valuation estimates for exact card printings.')+'<div id="vaultPriceAnalytics"></div>'; 
    else app.innerHTML=dashboardView();
    if(state.view==='pricing')window.VaultPricing?.mount(()=>state.data,exactPrinting);
    if(state.view==='catalog')paintCatalog();
    if(state.view==='decks')paintDeckPool();
  }
  const pageHeading = (label,title,description,button='') => `<div class="headerline"><div><div class="overline">${escapeHtml(label)}</div><h1>${escapeHtml(title)}</h1><p class="subhead">${escapeHtml(description)}</p></div>${button}</div>`;
  const empty = (icon,title,description,button='') => `<div class="empty"><div class="empty-icon">${icon}</div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(description)}</p>${button}</div>`;
  const pill = (id) => `<span class="location-pill">${escapeHtml(locationById(id)?.name || 'Unsorted')}</span>`;
  function exactPrinting(id){
    const key=safeId(id).toUpperCase(),family=baseCardId(key);
    return key===family?state.catalog.find(c=>c.id.toUpperCase()===key):state.catalogVariants.find(c=>c.id.toUpperCase()===key);
  }
  const exactArt=id=>exactPrinting(id)?.image||imageUrl(safeId(id));
  const miniImg = (id) => `<img class="card-mini preview-trigger" data-card-preview="${escapeHtml(safeId(id))}" data-action="card-detail" data-id="${escapeHtml(safeId(id))}" role="button" tabindex="0" loading="lazy" src="${escapeHtml(exactArt(id))}" alt=""/>`;
  const cardMeta = card => [card.rarity,card.colors || ''].filter(Boolean).join(' · ') || card.category || 'One Piece TCG';


  // Camera access requires HTTPS (such as GitHub Pages) or localhost; photo import is the fallback.
  function scanView() {
    return pageHeading('FAST CARD ENTRY','Scan your cards','Keep the name inside the pink window and the printed code inside the blue window. Use automatic recognition, or turn Auto OFF to use only Capture card.',`<button class="button btn-outline" data-view="inventory" type="button">View inventory →</button>`)+
    `<div class="scanner-layout"><section class="panel scanner-panel">
      <div class="scan-preview" id="scanPreview"><video id="scanVideo" autoplay playsinline muted></video><div class="scan-placeholder" id="scanPlaceholder"><span class="scan-camera-icon">◎</span><strong>Point your camera at one card</strong><small>Align its printed name and ID with the two colored windows.</small></div><div class="scan-name-target scan-ocr-target" aria-hidden="true"><span>NAME</span></div><div class="scan-id-target scan-ocr-target" aria-hidden="true"><span>ID</span></div></div>
      <div class="scan-guide-legend" aria-hidden="true"><span><i></i>Card name</span><span><i class="id-swatch"></i>Printed ID</span></div><p class="scan-hint">Only the name and ID need to be readable. The whole card does not have to fit inside an outline.</p><div class="scanner-controls"><button class="button btn-primary" type="button" id="scanStart" data-action="start-camera">◎ Start camera</button><button class="button btn-primary" type="button" id="scanCapture" data-action="capture-card" disabled>▣ Capture card</button><button class="button btn-outline scan-auto-state" id="scanAuto" data-action="toggle-auto" type="button" aria-pressed="${scanner.autoEnabled}">Automatic scan: ${scanner.autoEnabled?'ON':'OFF'}</button><button class="button btn-ghost" type="button" id="scanStop" data-action="stop-camera" disabled>Stop</button></div>
      <div class="scan-camera-settings" id="scanCameraSettings"><label class="scan-camera-choice" id="scanCameraChoiceLabel" hidden>Camera lens <select class="select" id="scanCameraChoice" aria-label="Choose camera lens"><option value="">Auto rear (default)</option></select></label><label class="scan-camera-zoom" id="scanCameraZoomLabel" hidden>Supported zoom <select class="select" id="scanCameraZoom" aria-label="Choose supported camera zoom"></select></label><button class="button btn-outline small" type="button" data-action="refocus-camera" id="scanRefocus" disabled>↻ Refocus / restart</button></div><p class="scan-camera-detail" id="scanCameraDetail" aria-live="polite">Camera details will appear after permission. If card text is blurry, hold the phone about 20–30 cm away and use bright, even lighting.</p><label class="photo-import button btn-outline">↥ Use photo instead<input id="scanPhoto" type="file" accept="image/*" capture="environment" /></label>
      <p class="scan-status" id="scanStatus" role="status" aria-live="polite">Start the camera. Detection will suggest a card automatically, or tap Capture card.</p><p id="scanLastSaved" class="scan-last-saved" role="status" ${scanner.lastSavedLabel?'':'hidden'}>${escapeHtml(scanner.lastSavedLabel)}</p>
      <div class="scan-session"><strong>Cards saved in this session: <span id="scanSaved">${fmt(scanner.saved)}</span></strong><span id="scanResult"></span></div>
      <details class="scan-diagnostics"><summary>Having trouble? Open OCR diagnostics</summary><p id="scanDiagnostics">No recognition attempted yet.</p><canvas id="scanCropPreview" aria-label="Latest close-up used for OCR"></canvas></details>
      <p class="hint">Frames are analyzed on your device. The popup uses English card catalog images. Camera frames are processed temporarily and discarded.</p>
    </section></div>`;
  }

  const isCardCode = id => /^(?:(?:OP|ST|EB|PRB)\d{1,3}-\d{2,4}|P-\d{2,4})(?:_p\d+)?$/i.test(id);
  function detectPrintedIds(text) {
    const found=[];
    const input=String(text||'').toUpperCase().replace(/[‐‑–—−]/g,'-').replace(/[\r\n]+/g,' ');
    const normalizeNum=x=>String(x).replace(/[OQD]/g,'0').replace(/[IL|]/g,'1').replace(/Z/g,'2').replace(/S/g,'5').replace(/G/g,'6').replace(/B/g,'8');
    const add=id=>{if(isCardCode(id)&&!found.includes(id))found.push(id);};
    // First, prefer ordinary IDs. The digits after the three-digit card number
    // can be a rarity indicator or DON count recognized as more digits.
    let match;
    const standard=/(?:^|[^A-Z0-9])((?:[O0]P|ST|EB|PRB))\s*[- ]?\s*([0-9OQDILSBZG]{1,3})\s*[- .:_,~]\s*([0-9OQDILSBZG]{3})/g;
    while((match=standard.exec(input))!==null){
      const prefix=match[1].replace(/^0P/,'OP');
      add(`${prefix}${normalizeNum(match[2]).padStart(2,'0')}-${normalizeNum(match[3])}`);
    }
    const compact=/(?:^|[^A-Z0-9])((?:[O0]P|ST|EB|PRB))\s*([0-9OQDILSBZG]{2})([0-9OQDILSBZG]{3})/g;
    while((match=compact.exec(input))!==null){
      add(`${match[1].replace(/^0P/,'OP')}${normalizeNum(match[2])}-${normalizeNum(match[3])}`);
    }
    const promo=/(?:^|[^A-Z0-9])P\s*-\s*([0-9OQDILSBZG]{2,4})(?![A-Z0-9])/g;
    while((match=promo.exec(input))!==null)add(`P-${normalizeNum(match[1]).padStart(3,'0')}`);
    // The tiny O in OP16-113 is occasionally lost at the edge of the OCR crop.
    // This fallback only triggers for a two-digit numbered set plus 3 digits.
    const missingO=/(?:^|[^A-Z0-9])P\s*([0-9OQDILSBZG]{2})\s*-\s*([0-9OQDILSBZG]{3})/g;
    while((match=missingO.exec(input))!==null)add(`OP${normalizeNum(match[1])}-${normalizeNum(match[2])}`);
    return found;
  }
  function setScanStatus(message) {const el=document.querySelector('#scanStatus');if(el)el.textContent=message;}
  function setScanDiagnostics(message){const el=document.querySelector('#scanDiagnostics');if(el)el.textContent=String(message||'No text recognized').slice(0,450);}
  function setScanResult(markup) {const el=document.querySelector('#scanResult');if(el)el.innerHTML=markup||empty('▤','Ready for the next card','Present the next card to the live camera. The app will identify it automatically.');}
  function updateScanButtons() {
    if(state.view!=='scan')return;
    const ready=Boolean(scanner.stream)&&!scanner.busy;
    const capture=document.querySelector('#scanCapture'),start=document.querySelector('#scanStart'),stop=document.querySelector('#scanStop'),auto=document.querySelector('#scanAuto');
    if(capture){capture.disabled=!ready||scanner.dialogOpen;capture.textContent=scanner.dialogOpen?'Confirm card in popup':scanner.busy?'Scanning… hold steady':scanner.stream?'▣ Capture card':'Start camera first';capture.classList.toggle('is-scanning',scanner.busy&&!scanner.dialogOpen);capture.setAttribute('aria-busy',String(scanner.busy&&!scanner.dialogOpen));}
    if(start){start.disabled=scanner.busy||!!scanner.stream;start.textContent=scanner.stream?'Camera running':'◎ Start rear camera';}
    if(stop)stop.disabled=!scanner.stream;
    const refocus=document.querySelector('#scanRefocus');if(refocus)refocus.disabled=!scanner.stream||scanner.busy;
    const device=document.querySelector('#scanCameraChoice');if(device)device.disabled=scanner.busy;
    const zoom=document.querySelector('#scanCameraZoom');if(zoom)zoom.disabled=!scanner.stream||scanner.busy;
    if(auto){auto.textContent=scanner.autoEnabled?'● Automatic scan ON':'○ Automatic scan OFF';auto.classList.toggle('is-on',scanner.autoEnabled);auto.setAttribute('aria-pressed',String(scanner.autoEnabled));}
    const picker=document.querySelector('#scanPhoto');if(picker)picker.disabled=scanner.busy;
  }

  // Camera capability handling is deliberately optional. Safari can expose
  // different rear lenses and may omit zoom/focus constraints on some iPhones.
  function cameraLensLabel(label){
    const name=String(label||'').trim();
    if(!name)return 'Camera (label unavailable)';
    if(/ultra[\s-]*wide/i.test(name))return name+' · ultra-wide / close range';
    if(/(?:dual|triple)\s+(?:wide\s+)?camera/i.test(name))return name+' · virtual multi-lens';
    if(/^back camera$/i.test(name))return name+' · physical main camera';
    return name;
  }
  function rearCameraChoices(devices){
    const videos=(devices||[]).filter(d=>d.kind==='videoinput'&&d.deviceId);
    const rear=videos.filter(d=>/\b(back|rear|environment)\b/i.test(d.label||''));
    // On browsers that hide labels, do not guess which physical lens is rear.
    return rear.map(d=>({id:d.deviceId,label:cameraLensLabel(d.label)}));
  }
  function activeCameraTrack(){return scanner.stream?.getVideoTracks?.()[0]||null;}
  function cameraTrackCapabilities(track){
    try{return track?.getCapabilities?.()||{};}catch{return {};}
  }
  function zoomOptions(capabilities,settings){
    const z=capabilities?.zoom,minimum=Number(z?.min),maximum=Number(z?.max);
    if(!z||!Number.isFinite(minimum)||!Number.isFinite(maximum)||maximum-minimum<.05)return [];
    const current=Number(settings?.zoom);
    const sample=[.5,.75,1,1.25,1.5,2,3];
    return [...new Set([...sample.filter(v=>v>=minimum-.001&&v<=maximum+.001),
       ...[Number.isFinite(current)?current:Math.max(minimum,Math.min(1,maximum))]])]
       .filter(v=>v>=minimum-.001&&v<=maximum+.001)
       .sort((a,b)=>a-b);
  }
  async function refreshCameraControls(){
    const track=activeCameraTrack();
    if(!track||state.view!=='scan')return;
    const media=navigator.mediaDevices;
    try{
      const list=typeof media?.enumerateDevices==='function'?await media.enumerateDevices():[];
      if(!track || track!==activeCameraTrack()||state.view!=='scan')return;
      scanner.cameraDevices=rearCameraChoices(list);
    }catch{
      scanner.cameraDevices=[];
    }
    const picker=document.querySelector('#scanCameraChoice'),holder=document.querySelector('#scanCameraChoiceLabel');
    if(picker&&holder){
      const settings=track.getSettings?.()||{};
      const values=scanner.cameraDevices;
      picker.innerHTML='<option value="">Auto rear (default)</option>'+
        values.map(d=>'<option value="'+escapeHtml(d.id)+'">'+escapeHtml(d.label)+'</option>').join('');
      const selected=values.some(d=>d.id===scanner.cameraDeviceId)?scanner.cameraDeviceId:'';
      picker.value=selected;
      holder.hidden=values.length<1;
    }
    const caps=cameraTrackCapabilities(track),settings=track.getSettings?.()||{};
    const options=zoomOptions(caps,settings);
    scanner.zoomSupport=options.length?{min:caps.zoom.min,max:caps.zoom.max}:null;
    scanner.zoomValue=Number(settings.zoom)||1;
    const zoom=document.querySelector('#scanCameraZoom'),zoomHolder=document.querySelector('#scanCameraZoomLabel');
    if(zoom&&zoomHolder){
      zoomHolder.hidden=options.length===0;
      zoom.innerHTML=options.map(v=>'<option value="'+v+'">'+v.toFixed(v%1===0?0:2).replace(/0$/,'')+'×</option>').join('');
      zoom.value=String(options.reduce((a,b)=>Math.abs(b-scanner.zoomValue)<Math.abs(a-scanner.zoomValue)?b:a,options[0]||1));
    }
    const focusModes=Array.isArray(caps.focusMode)?caps.focusMode:[];
    scanner.focusInfo=focusModes.includes('continuous')?'Continuous autofocus available':'Focus controlled by the iPhone';
    if(focusModes.includes('continuous')&&typeof track.applyConstraints==='function'){
      try{await track.applyConstraints({advanced:[{focusMode:'continuous'}]});}
      catch{scanner.focusInfo='Focus controlled by the iPhone';}
    }
    if(track!==activeCameraTrack()||state.view!=='scan')return;
    const actual=(track.getSettings?.()||{}),selected= scanner.cameraDevices.find(d=>d.id===actual.deviceId);
    const detail=document.querySelector('#scanCameraDetail');
    if(detail){
      detail.textContent=(selected?.label||track.label||'Camera')+' · '+
        (actual.width||'?')+'×'+(actual.height||'?')+' stream · '+
        scanner.focusInfo+
        '. If NAME or ID is blurry, move the iPhone back about 20–30 cm; try a different rear lens.';
    }
  }
  async function selectCameraDevice(id){
    if(scanner.busy)return;
    if(id&&!scanner.cameraDevices.some(d=>d.id===id)){setScanStatus('This camera is no longer available.');return;}
    scanner.cameraDeviceId=id;
    scanner.facing='environment';
    scanner.zoomValue=1;
    if(scanner.stream){stopCamera();updateScanButtons();await startCamera();}
  }
  async function changeCameraZoom(value){
    const track=activeCameraTrack(),zoom=scanner.zoomSupport;
    if(!track||!zoom||scanner.busy)return;
    const amount=Number(value);
    if(!Number.isFinite(amount)||amount<zoom.min||amount>zoom.max)return;
    try{
      clearAutoTimer();
      await track.applyConstraints({advanced:[{zoom:amount}]});
      scanner.zoomValue=Number(track.getSettings?.().zoom)||amount;
      setScanStatus('Camera zoom adjusted to '+scanner.zoomValue+'×. Hold the card steady for focus.');
      await refreshCameraControls();
    }catch(err){setScanStatus('This lens does not support that zoom setting. Try another rear lens.');}
    finally{scheduleAutoScan(950);}
  }
  async function refocusCamera(){
    if(scanner.busy||!scanner.stream)return;
    const track=activeCameraTrack(),modes=cameraTrackCapabilities(track).focusMode;
    if(Array.isArray(modes)&&modes.includes('single-shot')&&typeof track.applyConstraints==='function'){
      try{
        clearAutoTimer();await track.applyConstraints({advanced:[{focusMode:'single-shot'}]});
        setScanStatus('Requested a new focus pass. Hold the card still and allow the picture to settle.');
        scheduleAutoScan(1100);return;
      }catch{}
    }
    // iOS Safari commonly has no direct tap-to-focus API for web cameras.
    // Restarting the selected stream is only a fallback, not guaranteed focus.
    setScanStatus('Restarting this camera to request fresh autofocus…');
    stopCamera();updateScanButtons();await startCamera();
  }

  function clearAutoTimer(){if(scanner.autoTimer!==null){clearTimeout(scanner.autoTimer);scanner.autoTimer=null;}}
  function clearAutoProgress(){scanner.autoHistory=[];scanner.autoCandidateKey='';scanner.autoCandidateSeenAt=0;scanner.autoCandidateHits=0;scanner.autoAttempt=0;scanner.autoClearFrames=0;}
  function scheduleAutoScan(delay=300){
    clearAutoTimer();
    if(state.view!=='scan'||!scanner.stream||!scanner.autoEnabled||scanner.autoPaused||scanner.busy||document.hidden)return;
    scanner.autoTimer=setTimeout(()=>{scanner.autoTimer=null;runAutoScan();},delay);
  }
  function stopCamera({preserveDialog=false}={}){
    clearAutoTimer();scanner.scanToken++;scanner.cameraGeneration++;clearAutoProgress();scanner.autoPaused=Boolean(preserveDialog&&scanner.dialogOpen);if(!preserveDialog)scanner.autoIgnoreId='';
    const current=scanner.stream;scanner.stream=null;
    if(current)current.getTracks().forEach(track=>track.stop());
    scanner.zoomSupport=null;scanner.cameraDevices=[];
    const video=document.querySelector('#scanVideo');if(video)video.srcObject=null;
    const placeholder=document.querySelector('#scanPlaceholder');if(placeholder)placeholder.hidden=false;
    const preview=document.querySelector('#scanPreview');if(preview)preview.classList.remove('live');
  }
  async function requestCameraStream(){
    const basic={width:{ideal:1920},height:{ideal:1080}};
    if(scanner.cameraDeviceId){
      try{
        return await navigator.mediaDevices.getUserMedia({audio:false,video:{...basic,deviceId:{exact:scanner.cameraDeviceId}}});
      }catch(err){
        if(!['OverconstrainedError','NotFoundError','TypeError'].includes(err.name))throw err;
        // Device IDs can be renewed by iOS and are not stable between sessions.
        scanner.cameraDeviceId='';
      }
    }
    try{
      return await navigator.mediaDevices.getUserMedia({audio:false,
        video:{...basic,facingMode:{exact:scanner.facing}}});
    }catch(err){
      if(!['OverconstrainedError','NotFoundError','TypeError'].includes(err.name))throw err;
      return navigator.mediaDevices.getUserMedia({audio:false,
        video:{...basic,facingMode:{ideal:scanner.facing}}});
    }
  }
  async function startCamera(){
    if(scanner.stream||scanner.busy||scanner.cameraStarting)return;
    scanner.cameraStarting=true;
    if(!navigator.mediaDevices?.getUserMedia){
      scanner.cameraStarting=false;setScanStatus('Live camera is not available here. Open GitHub Pages over HTTPS or use Take / upload photo.');return;
    }
    const session=scanner.session,generation=scanner.cameraGeneration;
    setScanStatus(scanner.cameraDeviceId?'Opening the selected camera lens…':'Requesting permission for the camera…');
    let stream;
    try{
      stream=await requestCameraStream();
      if(generation!==scanner.cameraGeneration||session!==scanner.session||state.view!=='scan'){
        stream.getTracks().forEach(t=>t.stop());return;
      }
      scanner.stream=stream;
      const video=document.querySelector('#scanVideo');if(!video){stopCamera();return;}
      video.srcObject=stream;
      await video.play();
      if(generation!==scanner.cameraGeneration||session!==scanner.session||scanner.stream!==stream){
        stream.getTracks().forEach(t=>t.stop());return;
      }
      document.querySelector('#scanPlaceholder').hidden=true;
      document.querySelector('#scanPreview').classList.add('live');
      const track=stream.getVideoTracks()[0],actualLens=track?.getSettings?.().facingMode;
      if(actualLens==='user'||(/\b(front|facetime)\b/i.test(track?.label||'')&&!/\b(back|rear)\b/i.test(track?.label||''))){
        stopCamera();updateScanButtons();setScanStatus('Front camera was selected unexpectedly. This scanner uses rear cameras only. Choose a rear lens or Use photo instead.');return;
      }
      setScanStatus(scanner.autoEnabled?'Automatic scanning active. Hold NAME and ID in focus.':'Manual Capture mode. Press Capture card when both windows are sharp.');
      updateScanButtons();scheduleAutoScan(scanner.cameraDeviceId?850:550);
      refreshCameraControls().catch(()=>{});
    }catch(err){
      if(stream&&scanner.stream!==stream)stream.getTracks().forEach(t=>t.stop());
      stopCamera();
      setScanStatus('Could not start camera: '+(err.name==='NotAllowedError'?
        'permission denied. Allow access in Safari settings or use Take / upload photo.':
        (err.message||'camera not available')+'. Try another rear lens or use a photo.'));
      updateScanButtons();
    }finally{scanner.cameraStarting=false;}
  }
  function scaledCanvas(source,width,height,maxEdge=1800) {
    if(!width||!height)throw new Error('Image could not be decoded.');
    const scale=Math.min(1,maxEdge/Math.max(width,height));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
    canvas.getContext('2d',{willReadFrequently:true}).drawImage(source,0,0,canvas.width,canvas.height);
    return canvas;
  }
  function visibleCameraCanvas(video,maxEdge=2100){
    // object-fit:cover means the displayed portrait preview is a CROP of the
    // intrinsic camera stream (often landscape on iPhones). Analyze that crop,
    // not the full frame: the printed code is otherwise dramatically smaller.
    const w=video.videoWidth,h=video.videoHeight;
    if(!w||!h)throw new Error('Camera not ready.');
    const rect=video.getBoundingClientRect();
    const aspect=(rect.width>0&&rect.height>0)?rect.width/rect.height:w/h;
    let sx=0,sy=0,sw=w,sh=h;
    if(w/h>aspect){sw=Math.min(w,h*aspect);sx=(w-sw)/2;}
    else {sh=Math.min(h,w/aspect);sy=(h-sh)/2;}
    const factor=Math.min(1,maxEdge/Math.max(sw,sh));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(sw*factor));canvas.height=Math.max(1,Math.round(sh*factor));
    canvas.getContext('2d',{willReadFrequently:true}).drawImage(video,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
    return canvas;
  }
  async function captureCard(){
    if(scanner.busy||!scanner.stream)return;
    const video=document.querySelector('#scanVideo');
    if(!video||!video.videoWidth){setScanStatus('Camera is still warming up. Try again.');return;}
    clearAutoTimer();scanner.autoPaused=true;scanner.autoIgnoreId='';clearAutoProgress();scanner.nameCandidates=[];scanner.detectedName='';
    try{await recognizeCanvas(visibleCameraCanvas(video,2100),{fromCamera:true});}catch(err){scanner.autoPaused=false;setScanStatus('Capture failed — no card saved. '+(err.message||err));updateScanButtons();scheduleAutoScan(650);}
  }
  async function recognizePhoto(file){
    if(!file||scanner.busy)return;
    if(!file.type.startsWith('image/')){setScanStatus('Choose an image file.');return;}
    if(file.size>25*1024*1024){setScanStatus('Image is too large; please choose one smaller than 25 MB.');return;}
    const session=scanner.session;
    clearAutoTimer();scanner.autoPaused=true;scanner.autoIgnoreId='';clearAutoProgress();scanner.nameCandidates=[];scanner.detectedName='';
    setScanStatus('Reading your photo…');
    let bitmap=null,objectUrl='';
    try {
      if(typeof createImageBitmap==='function') {
        // Some iOS photo formats cannot be decoded via createImageBitmap, but do
        // work as regular <img> elements. Fall back instead of rejecting them.
        try {bitmap=await createImageBitmap(file);} catch {bitmap=null;}
      }
      if(bitmap){
        if(session!==scanner.session)return;
        await recognizeCanvas(scaledCanvas(bitmap,bitmap.width,bitmap.height));
      } else {
        objectUrl=URL.createObjectURL(file);
        const img=new Image();img.src=objectUrl;
        if(img.decode) await img.decode();
        else await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('Cannot decode this photo format.'));});
        if(session!==scanner.session)return;
        await recognizeCanvas(scaledCanvas(img,img.naturalWidth,img.naturalHeight));
      }
    }catch(err){setScanStatus('Could not read image: '+err.message);}
    finally{bitmap?.close?.();if(objectUrl)URL.revokeObjectURL(objectUrl);}
  }
  function loadOcrScript(){
    if(window.Tesseract)return Promise.resolve();
    if(!scanner.scriptLoading)scanner.scriptLoading=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';script.async=true;
      script.onload=()=>resolve();script.onerror=()=>reject(new Error('Cannot download text-recognition library. Check your connection.'));
      document.head.appendChild(script);
    }).catch(err=>{scanner.scriptLoading=null;throw err;});
    return scanner.scriptLoading;
  }
  async function getOcrWorker(){
    if(scanner.worker)return scanner.worker;
    if(!scanner.workerLoading)scanner.workerLoading=(async()=>{
      await loadOcrScript();
      // Tesseract.js uses WebAssembly in your browser and downloads its English model once.
      const worker=await window.Tesseract.createWorker('eng',1,{logger:message=>{
        if(state.view==='scan'&&scanner.busy&&message.status==='loading language traineddata')setScanStatus('Loading language data for first scan…');
      }});
      await worker.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'});
      scanner.worker=worker;return worker;
    })().catch(err=>{scanner.workerLoading=null;throw err;});
    return scanner.workerLoading;
  }
  function ocrCrop(source,{left=0,top=.5,width=1,height=.5,scale=3,highContrast=false}={}){
    const x=Math.max(0,Math.floor(source.width*left)),y=Math.max(0,Math.floor(source.height*top));
    const sw=Math.max(1,Math.min(source.width-x,Math.floor(source.width*width)));
    const sh=Math.max(1,Math.min(source.height-y,Math.floor(source.height*height)));
    const factor=Math.min(scale,2200/sw,1600/sh);
    const crop=document.createElement('canvas');
    crop.width=Math.max(1,Math.round(sw*factor));crop.height=Math.max(1,Math.round(sh*factor));
    const ctx=crop.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    // Keep grayscale smooth: harsh thresholding can destroy thin 1 or 3 glyphs.
    ctx.filter=highContrast?'grayscale(1) contrast(2.2) brightness(1.05)':'grayscale(1) contrast(1.55) brightness(1.06)';
    ctx.drawImage(source,x,y,sw,sh,0,0,crop.width,crop.height);
    return crop;
  }
  function showOcrCrop(canvas, label=''){
    const el=document.querySelector('#scanCropPreview');
    if(!el)return;
    el.width=canvas.width;el.height=canvas.height;
    el.getContext('2d').drawImage(canvas,0,0);
    el.setAttribute('aria-label',`OCR crop: ${label}`);
  }
  function bestCandidate(ids){
    // Favor known card IDs; names/artwork must still be manually confirmed.
    return [...ids].sort((a,b)=>Number(Boolean(catalogCard(b)))-Number(Boolean(catalogCard(a))))[0]||'';
  }
  // The blue overlay and OCR primary crop use the SAME live camera rectangle.
  // Both getBoundingClientRect coordinates refer to the object-fit:cover preview;
  // visibleCameraCanvas() captures those exact pixels from the video stream.
  function scannerGuideRect(selector){
    const frame=document.querySelector('#scanPreview'), element=document.querySelector(selector);
    if(!frame||!element||!frame.classList?.contains('live')||!frame.getBoundingClientRect||!element.getBoundingClientRect)return null;
    const a=frame.getBoundingClientRect(), b=element.getBoundingClientRect();
    if(a.width<=0||a.height<=0||b.width<=0||b.height<=0)return null;
    const left=Math.max(0,Math.min(1,(b.left-a.left)/a.width));
    const top=Math.max(0,Math.min(1,(b.top-a.top)/a.height));
    return {left,top,width:Math.max(.01,Math.min(1-left,b.width/a.width)),height:Math.max(.01,Math.min(1-top,b.height/a.height))};
  }
  function expandedScanRegion(rect,dx,dy,label,scale){
    const left=Math.max(0,rect.left-dx),top=Math.max(0,rect.top-dy);
    return {label,left,top,width:Math.min(1-left,rect.left+rect.width+dx-left),height:Math.min(1-top,rect.top+rect.height+dy-top),scale};
  }
  function scanIdRegions(fromCamera){
    // Both OCR targets are direct children of the preview. This avoids the
    // old nested card frame, which did not match cards held close to a phone.
    const focus=fromCamera&&scannerGuideRect('.scan-id-target');
    if(focus)return [
      {...focus,label:'BLUE · printed ID',scale:4.4},
      expandedScanRegion(focus,.05,.035,'ID · expanded',3.6),
      expandedScanRegion(focus,.10,.07,'ID · wide',3),
      {label:'lower-right safety scan',left:.52,top:.73,width:.45,height:.23,scale:2.6}
    ];
    return [
      {label:'photo bottom right',left:.51,top:.75,width:.40,height:.15,scale:3.5},
      {label:'photo bottom-right expanded',left:.44,top:.67,width:.50,height:.24,scale:2.8},
      {label:'photo lower',left:.43,top:.80,width:.53,height:.18,scale:3},
      {label:'photo whole lower edge',left:.15,top:.63,width:.80,height:.34,scale:2.2}
    ];
  }
  function scanNameRegions(fromCamera){
    const focus=fromCamera&&scannerGuideRect('.scan-name-target');
    if(focus)return [
      {...focus,label:'PINK · printed name',scale:3.5},
      expandedScanRegion(focus,.07,.025,'name · expanded',3),
      {label:'name · lower card fallback',left:.17,top:.68,width:.70,height:.20,scale:2.5}
    ];
    return [
      {label:'photo name band',left:.16,top:.71,width:.70,height:.17,scale:3.3},
      {label:'photo name fallback',left:.10,top:.64,width:.80,height:.25,scale:2.5}
    ];
  }
  async function recognizeIdFrame(canvas,worker,{quick=false,attempt=0,fromCamera=false}={}){
    const regions=scanIdRegions(fromCamera);
    // Automatic mode also tries a wider, higher-contrast crop on failure.
    // Successful focused reads still finish after the first region.
    const order=quick?[0,1,2]:[0,1,2,3];
    let text='', candidates=[], lastRegion='',confirmedInFrame=false;
    for(const idx of order){
      const opts=regions[idx];
      const crop=ocrCrop(canvas,{...opts,highContrast:idx===2});
      showOcrCrop(crop,opts.label);
      // 7 = one line, more suitable for card codes than sparse-text mode 11.
      await worker.setParameters({tessedit_pageseg_mode:idx===3?'11':'7',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'});
      const response=await worker.recognize(crop);
      const line=String(response?.data?.text||'').trim();
      lastRegion=opts.label;
      text+=`${opts.label}: ${line||'(none)'}\n`;
      candidates=detectPrintedIds(line);
      if(candidates.length){
        if(quick&&idx<2){
          // Verify the candidate in a second OCR crop of this same frame.
          const verify=ocrCrop(canvas,{...regions[idx+1],highContrast:idx+1===2});
          const second=await worker.recognize(verify);
          const secondText=String(second?.data?.text||'').trim();
          const secondIds=detectPrintedIds(secondText);
          text+=`verify: ${secondText||'(none)'}\n`;
          confirmedInFrame=secondIds.some(v=>candidates.includes(v));
        }
        break;
      }
    }
    // Manual Capture can afford a fallback that searches more of the frame.
    if(!candidates.length&&!quick){
      await worker.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'});
      const resp=await worker.recognize(canvas);
      const line=String(resp?.data?.text||'').trim();
      text+=`whole image: ${line||'(none)'}\n`;
      candidates=detectPrintedIds(line);
    }
    return {ids:candidates,text:text.trim(),lastRegion,confirmedInFrame};
  }
  // Keep a candidate briefly after an unreadable frame. On phones, the same
  // small code may alternate between crisp and blurry on consecutive readings.
  // A different recognized card resets the candidate immediately. Never auto-save.
  function recordAutoEvidence(key,now=Date.now()){
    const windowMs=8000;
    if(!key){
      if(now-scanner.autoCandidateSeenAt>windowMs){
        scanner.autoCandidateKey='';scanner.autoCandidateHits=0;scanner.autoHistory=[];
      }
      return 0;
    }
    if(scanner.autoCandidateKey!==key||now-scanner.autoCandidateSeenAt>windowMs){
      scanner.autoCandidateKey=key;scanner.autoCandidateHits=1;scanner.autoHistory=[key];
    }else{
      scanner.autoCandidateHits=Math.min(3,scanner.autoCandidateHits+1);
      scanner.autoHistory.push(key);scanner.autoHistory=scanner.autoHistory.slice(-5);
    }
    scanner.autoCandidateSeenAt=now;
    return scanner.autoCandidateHits;
  }
  // One automatic recognition mode. OCR runs on the fixed lower-text windows;
  // the user can still press Capture to trigger a full manual fallback.
  async function runAutoScan(){
    if(scanner.busy||!scanner.stream||scanner.autoPaused||!scanner.autoEnabled||state.view!=='scan'||document.hidden)return;
    const video=document.querySelector('#scanVideo');
    if(!video||!video.videoWidth){scheduleAutoScan(500);return;}
    const session=scanner.session,token=scanner.scanToken;
    scanner.busy=true;scanner.autoAttempt++;
    updateScanButtons();setScanStatus('Reading the printed ID…');
    let nextDelay=650;
    try{
      const canvas=visibleCameraCanvas(video,2100);
      const worker=await getOcrWorker();
      if(token!==scanner.scanToken||session!==scanner.session||!scanner.stream)return;
      const result=await recognizeIdFrame(canvas,worker,{quick:true,attempt:scanner.autoAttempt,fromCamera:true});
      if(token!==scanner.scanToken||session!==scanner.session||!scanner.stream||state.view!=='scan'||!scanner.autoEnabled)return;
      let diagnostic=`Image analyzed: ${canvas.width}×${canvas.height}px.\n`+(result.text.trim()||'(no ID recognized)');
      let found=bestCandidate(result.ids),nameKey='';
      if(found){scanner.nameCandidates=[];scanner.detectedName='';}
      if(!found&&state.loaded){
        setScanStatus('ID unclear. Checking the card name…');
        const fallback=await recognizeNameFallback(canvas,worker,{fromCamera:true,quick:true});
        if(token!==scanner.scanToken||session!==scanner.session||!scanner.stream||state.view!=='scan'||!scanner.autoEnabled)return;
        found=fallback.id;
        scanner.nameCandidates=fallback.candidates||[];
        scanner.detectedName=fallback.name||'';
        diagnostic+='\nNAME: '+(fallback.text||'(none)');
        if(!found&&fallback.candidates?.length>1)nameKey='name:'+fallback.name;
      }
      setScanDiagnostics(diagnostic);
      const key=found||nameKey;
      if(found===scanner.autoIgnoreId && found){
        // No duplicate addition while the card just saved is still held still.
        scanner.autoClearFrames=0;scanner.autoHistory=[];scanner.autoCandidateKey='';scanner.autoCandidateHits=0;
        setScanStatus(`${found} was just saved. Remove it and present the next card.`);
        nextDelay=700;
      }else if(!key){
        recordAutoEvidence('');
        if(scanner.autoIgnoreId&&++scanner.autoClearFrames>=2)scanner.autoIgnoreId='';
        setScanStatus(scanner.autoCandidateHits?'Checking the previous reading — hold card steady…':'Searching for ID or name… Keep the card steady in the two windows.');
        nextDelay=650;
      }else{
        scanner.autoClearFrames=0;
        const hits=recordAutoEvidence(key);
        const confirmed=Boolean(found&&result.confirmedInFrame&&catalogCard(found));
        // Require two successful matches within the recent window, even if an
        // unreadable frame occurred between them. A different ID resets votes.
        // Never save without confirmation, even after a strong OCR match.
        if(hits>=2||confirmed){
          scanner.autoPaused=true;clearAutoTimer();
          renderScanMatch(found,!found);
          setScanStatus(found?`Recognized ${found}. Confirm the card and storage box.`:`Recognized ${scanner.detectedName}. Select its card ID to confirm.`);
        }else{
          setScanStatus(found?`Checking ${found} (1/2)…`:`Checking ${scanner.detectedName} (1/2)…`);
          nextDelay=350;
        }
      }
    }catch(err){
      if(token===scanner.scanToken&&state.view==='scan'){
        scanner.autoEnabled=false;clearAutoTimer();
        setScanStatus(`Automatic OCR unavailable: ${err.message||err}. Use Capture or restart camera to retry.`);
      }
    }finally{
      scanner.busy=false;updateScanButtons();scheduleAutoScan(nextDelay);
    }
  }
  function normalizeCardName(s){return String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
  function editDistance(a,b){
    let previous=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
      const next=[i];
      for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,previous[j]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));
      previous=next;
    }
    return previous[b.length];
  }
  function findCardsByName(raw){
    const normalized=normalizeCardName(raw);
    if(normalized.length<4||!/^[a-z]/.test(normalized))return [];
    const exact=state.catalog.filter(c=>normalizeCardName(c.name)===normalized);
    if(exact.length)return [...new Map(exact.map(c=>[baseCardId(c.id),c])).values()];
    // OCR sometimes confuses a letter in large card names. Fuzzy matching only
    // returns a name when there is a *clear*, unique best name, not a guess.
    if(normalized.length<6)return [];
    const uniqueNames=new Map();
    for(const c of state.catalog){const name=normalizeCardName(c.name);if(name.length>=5 && !uniqueNames.has(name))uniqueNames.set(name,[]);if(uniqueNames.has(name))uniqueNames.get(name).push(c);}
    let bestName='',bestScore=0,secondScore=0;
    for(const name of uniqueNames.keys()){
      if(Math.abs(name.length-normalized.length)>Math.max(2,normalized.length*.2))continue;
      const score=1-editDistance(normalized,name)/Math.max(name.length,normalized.length);
      if(score>bestScore){secondScore=bestScore;bestScore=score;bestName=name;}
      else if(score>secondScore)secondScore=score;
    }
    if(bestScore<.86||bestScore-secondScore<.09)return [];
    return [...new Map(uniqueNames.get(bestName).map(c=>[baseCardId(c.id),c])).values()];
  }
  function findCardByName(raw){const matches=findCardsByName(raw);return matches.length===1?baseCardId(matches[0].id):'';}
  async function recognizeNameFallback(canvas,worker,{fromCamera=false,quick=false}={}){
    const regions=scanNameRegions(fromCamera),texts=[];
    let matches=[];
    try{
      // Restore spaces and mixed case: the ID-only whitelist blocks real names.
      await worker.setParameters({tessedit_char_whitelist:'',tessedit_pageseg_mode:'7'});
      for(const opts of (quick?regions.slice(0,2):regions)){
        const crop=ocrCrop(canvas,opts);
        showOcrCrop(crop,opts.label);
        await worker.setParameters({tessedit_pageseg_mode:opts.label.includes('fallback')?'11':'7'});
        const result=await worker.recognize(crop);
        const lines=String(result?.data?.text||'').split(/[\r\n]+/).map(s=>s.trim()).filter(Boolean);
        texts.push(`${opts.label}: ${lines.join(' | ')||'(none)'}`);
        for(const line of lines){
          matches=findCardsByName(line);
          if(matches.length)return {id:matches.length===1?baseCardId(matches[0].id):'',text:texts.join('\n'),name:matches[0].name,candidates:matches};
        }
      }
    }finally{
      await worker.setParameters({tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'});
    }
    return {id:'',text:texts.join('\n'),name:'',candidates:[]};
  }
  async function recognizeCanvas(canvas,{fromCamera=false}={}){
    if(scanner.busy)return;
    clearAutoTimer();scanner.autoPaused=true;
    scanner.busy=true;const session=scanner.session,token=scanner.scanToken;updateScanButtons();
    setScanResult(`<div class="scan-working"><span class="scan-spinner"></span><h3>Recognizing card number…</h3><p>This can take longer on the first scan.</p></div>`);
    setScanStatus('Scanning captured image — hold steady. Nothing saved until you confirm.');
    try {
      const worker=await getOcrWorker();
      if(token!==scanner.scanToken||session!==scanner.session||state.view!=='scan')return;
      const result=await recognizeIdFrame(canvas,worker,{fromCamera});
      if(token!==scanner.scanToken||session!==scanner.session||state.view!=='scan')return;
      setScanDiagnostics(`Image analyzed: ${canvas.width}×${canvas.height}px.\n`+(result.text.trim()||'(no readable text)'));
      let id=bestCandidate(result.ids);
      if(id){scanner.nameCandidates=[];scanner.detectedName='';}
      if(!id && state.loaded){
        const alt=await recognizeNameFallback(canvas,worker,{fromCamera});id=alt.id;
        scanner.nameCandidates=alt.candidates||[];scanner.detectedName=alt.name||'';
        setScanDiagnostics((result.text||'')+'\nCard-name fallback: '+(alt.text||'(none)'));
      }
      renderScanMatch(id,!id);
      setScanStatus(id?'Possible ID found — confirm the standard English card before saving.':scanner.nameCandidates.length>1?'Name recognized, but more than one card has this name. Choose the correct ID in the popup.':'No ID found. Check the blue number window and pink name window, or enter the ID manually.');
    }catch(err){if(session===scanner.session&&state.view==='scan'){renderScanMatch('',true);setScanStatus(`Recognition failed: ${err.message}. You can type the printed ID manually.`);}}
    finally{scanner.busy=false;updateScanButtons();}
  }
  function variantOptions(baseId) {
    if(!baseId)return [];
    const base=baseCardId(baseId);
    return [...state.catalog.filter(c=>c.id===base),...state.catalogVariants.filter(c=>baseCardId(c.id)===base)]
      .sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
  }
  // Scan confirmations live in the modal layer above the camera, not in the
  // below-camera result column. Camera remains open but automatic OCR pauses.
  function scanImageHtml(id, known){
    const src=known?.image||imageUrl(baseCardId(id));
    return `<div class="scan-popup-art"><img class="scan-confirm-image" id="scanMatchImage" data-fallback-src="${escapeHtml(imageUrl(id))}" data-attempt="0" src="${escapeHtml(src)}" alt="Catalog image of ${escapeHtml(known?.name||id||'card')}"/><div class="scan-art-fallback" hidden>Card image unavailable</div></div>`;
  }
  function scanModal(content,step){
    if(!scanner.dialogOpen)scanner.beforeModalScroll=Math.max(0,Number(window.scrollY)||0);
    scanner.dialogOpen=true;scanner.autoPaused=true;clearAutoTimer();
    modalLayer.innerHTML=`<div class="modal-overlay scan-modal-overlay" id="modalOverlay"><section class="modal scan-modal" role="dialog" aria-modal="true" aria-label="${step==='confirm'?'Confirm detected card':'Add scanned card'}"><button class="modal-close" type="button" data-action="scan-reject" aria-label="Close card scanner dialog">×</button>${content}</section></div>`;
    const first=modalLayer.querySelector(step==='edit'?'.scan-save-buttons [type="submit"]':'[data-action="scan-reject"]');
    first?.focus({preventScroll:true});
  }
  function restoreScanViewport(){
    if(state.view!=='scan')return;
    document.activeElement?.blur?.();
    const y=scanner.beforeModalScroll;
    setTimeout(()=>{
      if(state.view!=='scan'||modalLayer.childElementCount)return;
      try{window.scrollTo?.({top:y,behavior:'instant'});}
      catch{window.scrollTo?.(0,y);}
    },180);
  }
  function resumeScanning({ignoreId='',message='Ready for the next card.'}={}){
    scanner.dialogOpen=false;scanner.matchId='';closeModal();restoreScanViewport();
    scanner.autoPaused=false;scanner.autoIgnoreId=ignoreId;scanner.autoClearFrames=0;
    scanner.scanToken++;clearAutoProgress();
    setScanResult('');setScanStatus(message);updateScanButtons();scheduleAutoScan(380);
  }
  function renderScanMatch(detectedId,manual=false){
    if(state.view!=='scan')return;
    const id=baseCardId(safeId(detectedId));
    scanner.matchId=id;
    renderScanEditor(id,manual);
    setScanResult('');updateScanButtons();
  }
function scanVariantOptionHtml(alternate){return '<option value="">Choose exact artwork / printing…</option>'+alternate.map(c=>`<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)} · ${escapeHtml(c.set||'Unknown set')} · ${escapeHtml(c.rarity||'Printing')}</option>`).join('');}
function scanVariantControls(id,options){
  const alternate=options.filter(c=>c.id!==id);
  const opts=scanVariantOptionHtml(alternate);
  return `<div class="scan-variant-panel"><label class="scan-special-toggle">
    <input type="checkbox" id="scanRareArtwork" name="rareArtwork" value="yes" ${alternate.length?'':'disabled'}>
    <span>Rare / alternate artwork or reprint</span></label>
    <div id="scanVariantWrap" class="scan-variant-options" hidden>
      <label>Select artwork version
        <select class="select" name="variantId" id="scanVariantSelect" data-card="${escapeHtml(id)}">${opts}</select>
      </label><small id="scanVariantHelp">Check that the artwork in the preview matches your physical card.</small>
    </div>${alternate.length?'':'<small class="scan-variant-unavailable">No alternate artwork or reprint versions in the current English catalog.</small>'}</div>`;
}
  function renderScanEditor(detectedId='',manual=false){
    const id=baseCardId(safeId(detectedId)),known=catalogCard(id),variants=variantOptions(id);
    scanner.matchId=id;
    const nameChoices=!id&&scanner.nameCandidates.length?`<label class="scan-candidate-label">Detected name: ${escapeHtml(scanner.detectedName)} — choose the matching card ID<select id="scanCandidateSelect" class="select"><option value="">Choose card ID…</option>${scanner.nameCandidates.slice(0,50).map(c=>`<option value="${escapeHtml(baseCardId(c.id))}">${escapeHtml(baseCardId(c.id))} · ${escapeHtml(c.name)} · ${escapeHtml(c.colors||'')}</option>`).join('')}</select></label>`:'';
    const pic=scanImageHtml(id,known);
    const ambiguous=!known || !known.image;
    scanModal(`<div class="scan-popup-eyebrow">${manual?'MANUAL CARD MATCH':'CARD FOUND'}</div><h2>${manual?'Enter the card number':'Is this your card?'}</h2>
      <form data-form="scan-add" class="scan-add-form">
      <div class="scan-match-card scan-popup-match">${pic}<div><strong id="scanMatchName">${escapeHtml(known?.name||'Card not in catalog')}</strong><span id="scanMatchMeta">${escapeHtml((id||'Unknown ID')+(known?.colors?' · '+known.colors:''))}</span><small id="scanOwnedCount">${fmt(qtyFor(id))} already owned</small>${ambiguous?'<small class="scan-art-warning">Catalog picture unavailable. Confirm the ID before saving.</small>':''}</div></div>
      ${nameChoices}${scanVariantControls(id,variants)}<div class="scan-fields-two"><label>Copies<input class="field scan-qty-input" name="qty" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" enterkeyhint="done" value="1" required aria-label="Number of copies" /></label><label>Box<select class="select" name="locationId">${locationOptions(scanner.lastLocationId)}</select></label></div>
      <details class="scan-advanced"><summary>Wrong ID or name? Correct it</summary><div class="form-fields"><label>Printed card ID<input id="scanCardId" class="field" name="cardId" maxlength="40" required spellcheck="false" autocapitalize="characters" placeholder="OP05-015" value="${escapeHtml(id)}" /></label>
      <label>Card name<input class="field" id="scanCardName" name="name" maxlength="150" value="${escapeHtml(known?.name||id)}" placeholder="Card name" /></label><label>Optional box slot<input class="field" name="slot" maxlength="100" value="${escapeHtml(scanner.lastSlot)}" placeholder="Optional" /></label></div></details>
      <div class="scan-confirm-buttons scan-save-buttons"><button class="button btn-outline" type="button" data-action="scan-reject">No · scan again</button><button class="button btn-primary" type="submit">✓ Add & next card</button></div>
      </form>`, 'edit');
    // Hidden detail controls stay in the same FORM for a one-tap positive path.
  }
  function syncScanCard(){
  const input=document.querySelector('#scanCardId');if(!input)return;
  const id=baseCardId(safeId(input.value)),known=catalogCard(id);
  const variants=variantOptions(id).filter(c=>c.id!==id);
  const toggle=document.querySelector('#scanRareArtwork');
  const wrap=document.querySelector('#scanVariantWrap'),select=document.querySelector('#scanVariantSelect');
  if(toggle){
    toggle.disabled=!variants.length;
    if(!variants.length)toggle.checked=false;
  }
  if(wrap&&select){
    if(select.dataset.card!==id){
      select.innerHTML=scanVariantOptionHtml(variants);select.value='';
      select.dataset.card=id;
    }
    wrap.hidden=!toggle?.checked||!variants.length;select.required=Boolean(toggle?.checked&&variants.length);
  }
  const selected=toggle?.checked?variants.find(c=>c.id===select?.value):null;
  const actualId=selected?.id||id;
  const name=document.querySelector('#scanCardName');
  if(name&&(!name.dataset.custom||name.value===name.dataset.previous)){
    name.value=known?.name||id;name.dataset.previous=name.value;
  }
  const matchName=document.querySelector('#scanMatchName'),
    matchMeta=document.querySelector('#scanMatchMeta'),
    owned=document.querySelector('#scanOwnedCount'),
    img=document.querySelector('#scanMatchImage'),
    help=document.querySelector('#scanVariantHelp');
  if(matchName)matchName.textContent=known?.name||id||'Enter card ID';
  if(matchMeta)matchMeta.textContent=(actualId||'Unknown ID')+
    (known?.colors?' · '+known.colors:'')+(selected?' · '+(selected.set||'')+' · '+(selected.rarity||'Printing'):'');
  if(owned)owned.textContent=`${fmt(qtyFor(actualId))} copies of this version owned`;
  if(help)help.textContent=!selected?'Choose the exact printing before saving.':selected.image?'Compare this picture with your card; reprints can share artwork.':
    'Artwork unavailable for this printing. Confirm the version ID carefully.';
  if(img){
    img.dataset.fallbackSrc=imageUrl(actualId);
    img.dataset.attempt='0';
    img.src=selected?(selected.image||imageUrl(actualId)):(known?.image||imageUrl(id));
    img.alt='Catalog image of '+(known?.name||id||'card')+(selected?' alternate version':'');
    img.hidden=false;
    const fallback=img.parentElement?.querySelector('.scan-art-fallback');
    if(fallback)fallback.hidden=true;
  }
}

  function dashboardView() {
    const total=allQty(), locations=state.data.locations;
    const sortedLocs=[...locations].sort((a,b)=>entryCounts(b.id)-entryCounts(a.id)).slice(0,5);
    const latest=[...state.data.entries].sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0,6);
    const locMarkup=sortedLocs.map(l=>`<div class="storage-row"><div class="storage-icon">${l.kind==='Binder'?'▦':l.kind==='Deck'?'♠':'▣'}</div><div class="storage-info"><strong>${escapeHtml(l.name)}</strong><small>${escapeHtml(l.kind)} · ${fmt(state.data.entries.filter(e=>e.locationId===l.id).length)} entries</small><div class="progress-track"><div class="progress-fill" style="width:${total?Math.round(100*entryCounts(l.id)/total):0}%"></div></div></div><div class="qty-tag">${fmt(entryCounts(l.id))}</div></div>`).join('');
    return pageHeading('YOUR COLLECTION','Dashboard','One shared, cloud-saved collection.',`<div class="actions"><button class="button btn-primary" data-view="scan" type="button">◎ Scan cards</button><button class="button btn-outline" data-action="import-inventory-csv" type="button">↑ Import CSV</button></div>`)+
    `<div class="hero"><div><div class="overline">READY TO ORGANIZE?</div><h2>Know exactly where every card lives.</h2><p>Search cards by ID or name, track duplicates, and record binder pages or box slots.</p></div><button class="button btn-primary" data-view="catalog" type="button">＋ Add cards</button></div>
    <div class="stats"><div class="stat"><div class="stat-label">Total cards</div><div class="stat-number">${fmt(total)}</div><div class="stat-hint">Across all locations</div></div><div class="stat"><div class="stat-label">Unique card IDs</div><div class="stat-number">${fmt(uniqueCards())}</div><div class="stat-hint">Standard English card numbers</div></div><div class="stat"><div class="stat-label">Storage locations</div><div class="stat-number">${fmt(locations.length)}</div><div class="stat-hint">Binders, boxes and decks</div></div><div class="stat"><div class="stat-label">Inventory records</div><div class="stat-number">${fmt(state.data.entries.length)}</div><div class="stat-hint">Individual card/slot entries</div></div></div>
    <div class="section-heading"><h2>Collection overview</h2><button class="text-button" data-view="inventory" type="button">View all cards →</button></div><div class="columns"><section class="panel"><h3>Latest inventory changes</h3>${latest.length?inventoryTable(latest,true):empty('▤','No cards yet','Use the catalog or import a decklist to add your first cards.',`<button class="button btn-primary" data-action="open-bulk">Import card list</button>`)}</section><section class="panel"><h3>Where your cards are stored</h3><div class="storage-list">${locMarkup}</div><p class="hint">Use Storage locations to create a binder, deck box, trade box, or shelf.</p><div class="actions"><button class="button btn-outline small" data-view="locations" type="button">Manage locations</button><button class="button btn-outline small" data-action="open-bulk" type="button">Import card list</button><button class="button btn-outline small" data-action="import-inventory-csv" type="button">Import CSV</button></div></section></div>`;
  }

  const planner=()=>window.DeckPlanning;
  const planningInventory=()=>planner().freeInventory(state.data.entries,state.data.decks);
  const deckPlan=(deck,excludeId=deck?.id)=>planner().analyze(deck,state.data.entries,state.data.decks,{excludeId,price:id=>window.VaultPricing?.deckPrice(id)});
  function deckCardPreview(id){
    const code=safeId(id),card=exactPrinting(code);
    const art=card?.image;
    return '<button type="button" class="visual-card-preview" data-action="card-detail" data-id="'+escapeHtml(code)+'" aria-label="View '+escapeHtml((card?.name||code)+' · '+code)+'">'+
      (art?'<img loading="lazy" decoding="async" src="'+escapeHtml(art)+'" alt="'+escapeHtml(card.name+' · '+code)+'">':'<span class="visual-card-placeholder">Art unavailable</span>')+'</button>';
  }
  function completionHtml(deck,allowExport=false){
    const p=deckPlan(deck),price=p.estimate===null?'Unavailable':new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(p.estimate);
    const dated=p.rows.find(r=>r.sourceDate)?.sourceDate;
    const items=p.rows.filter(r=>r.shortage).map(r=>'<tr><td><div class="visual-card-cell">'+deckCardPreview(r.cardId)+'<div>'+escapeHtml(baseCatalogCard(r.cardId)?.name||r.cardId)+'<br><small>'+escapeHtml(r.cardId)+(r.leader?' · Leader':'')+'</small></div></div></td><td>'+r.qty+'</td><td>'+r.owned+'</td><td>'+r.available+'</td><td>'+r.shortage+'</td><td>'+(r.estimated===null?'—':escapeHtml(r.estimated.toFixed(2)+' €'))+'</td></tr>').join('');
    return '<section class="deck-completion"><h3>Collection & completion</h3><div class="deck-completion-stats"><span><strong>'+p.ownedMain+'/'+p.total+'</strong> owned main</span><span><strong>'+p.freeMain+'/'+p.total+'</strong> available main</span><span><strong>'+p.missing+'</strong> physically missing</span><span><strong>'+p.conflicts+'</strong> reserved elsewhere</span></div>'+
      '<p class="hint">Leader: '+(!p.leader?'not selected':p.leader.available?'available':p.leader.owned?'reserved elsewhere':'missing')+' · '+p.unfilled+' unfilled main-deck slots.</p>'+
      '<p><strong>Estimated completion: '+escapeHtml(price)+'</strong> '+(p.unpriced?' · '+p.unpriced+' needed copies without prices (partial estimate)':'')+'</p>'+
      '<p class="hint">14-day median of standard printings, including any needed Leader. Reservation conflicts can be resolved by releasing other decks instead of buying copies. '+(dated?'Source date '+escapeHtml(dated)+'.':'Load prices in Cardmarket prices for estimates.')+' Unfilled slots and shipping excluded.</p>'+
      (items?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Card</th><th>Need</th><th>Own</th><th>Free</th><th>Short</th><th>EUR</th></tr></thead><tbody>'+items+'</tbody></table></div>':'<p class="hint">No shortage among the selected cards.</p>')+
      '<div class="actions"><button type="button" class="button btn-outline small" data-view="pricing">Cardmarket prices</button>'+(allowExport&&p.shortage?'<button type="button" class="button btn-outline small" data-action="deck-wanted-export">↓ Wanted list</button>':'')+(allowExport?'<button type="button" class="button btn-outline small" data-action="deck-missing-jpg">↓ Missing cards JPG ('+p.missing+')</button>':'')+'</div></section>';
  }
  const deckTotal = d => (d?.cards||[]).reduce((n,c)=>n+c.qty,0);
  const ownedBaseQty = id => state.data.entries.reduce((n,e)=>n+(baseCardId(e.cardId)===baseCardId(id)?e.qty:0),0);
  const selectedDeck = () => state.data.decks.find(d=>d.id===state.activeDeckId) || state.data.decks[0] || null;
  const baseCatalogCard = id => state.catalog.find(c=>c.id===baseCardId(id)) || state.catalog.find(c=>baseCardId(c.id)===baseCardId(id));

  const COLOR_OPTIONS=['Red','Green','Blue','Purple','Black','Yellow'];
  function colorFilterHtml(){
    return `<div class="color-filter" role="group" aria-label="Filter by card colors">
      <div class="color-filter-heading"><strong>Colors</strong><small>Choose several — shows cards with any selected color</small></div>
      <div class="color-filter-options">${COLOR_OPTIONS.map(c=>`<label class="color-chip" data-color="${c}"><input type="checkbox" data-filter-color="${c}" ${state.colors.has(c)?'checked':''}><span>${c}</span></label>`).join('')}
      <button type="button" class="button btn-ghost tiny" data-action="clear-colors">All colors</button></div></div>`;
  }
  const selectedOption = (value,current) => value===current?'selected':'';
  const selectOptions=(values,current,allLabel='Any')=>`<option value="all">${allLabel}</option>${values.map(v=>`<option value="${escapeHtml(v)}" ${selectedOption(v,current)}>${escapeHtml(v)}</option>`).join('')}`;
  const allTraits = () => [...new Set(state.catalog.flatMap(c=>c.types))].filter(Boolean).sort((a,b)=>a.localeCompare(b));
  const costsInCatalog = () => [...new Set(state.catalog.map(c=>c.cost).filter(n=>Number.isInteger(n)&&n>=0))].sort((a,b)=>a-b);


  function advancedFilters() {
    const f=state.filters;
    const costs=costsInCatalog();
    const attributes=[...new Set(state.catalog.flatMap(c=>c.attributes))].sort();
    const rarities=[...new Set(state.catalog.map(c=>c.rarity).filter(Boolean))].sort();
    const traits=allTraits();
    const moreActive=state.set!=='all'||f.category!=='all'||f.rarity!=='all'||f.attribute!=='all'||f.counter!=='all'||f.powerMin!==''||f.powerMax!==''||f.ownedOnly||f.sort!=='id';
    const sets=[...new Set(state.catalog.map(c=>setFrom(c.id)))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
    return `<section class="advanced-filters catalog-search-panel" aria-label="Search and filter the card catalog">
      <div class="catalog-filter-header">
        <div><span class="catalog-filter-eyebrow">${state.view==='decks'?'DECK CARD POOL':'CARD CATALOG'}</span><h2>Search &amp; filters</h2>
          <p>Each search field checks only its own information. Active filters work together.</p></div>
        <div class="actions"><button class="button btn-outline small" data-action="save-filter" type="button">☆ Save preset</button>
          <button class="button btn-ghost small" data-action="clear-filters" type="button">Reset all filters</button></div>
      </div>
      <div class="catalog-search-fields">
        <label class="catalog-search-field"><span>Card name or ID</span>
          <input class="field" id="catalogSearch" type="search" placeholder="e.g. Karoo or OP18-001" value="${escapeHtml(state.query)}" aria-label="Search card name or ID"></label>
        <label class="catalog-search-field"><span>Traits / Crews <small>Exact printed tags</small></span>
          <input class="field" id="catalogTrait" list="traitHints" placeholder="e.g. Alabasta or Animal" value="${escapeHtml(f.trait)}" autocomplete="off">
          <datalist id="traitHints">${traits.map(t=>`<option value="${escapeHtml(t)}"></option>`).join('')}</datalist></label>
        <label class="catalog-search-field catalog-effect-field"><span>Card effect or Trigger text</span>
          <input class="field" type="search" id="catalogEffect" placeholder="e.g. Give 1 rested DON!! or On K.O." value="${escapeHtml(f.effect)}">
          <small>Searches printed abilities, not the card's traits. A card can have the Alabasta trait without mentioning it in its effect.</small></label>
      </div>
      <div class="catalog-search-modes">
        <label>Traits separated by commas
          <select class="select" id="catalogTraitMode"><option value="any" ${selectedOption('any',f.traitMode)}>Any selected trait</option><option value="all" ${selectedOption('all',f.traitMode)}>All selected traits</option></select></label>
        <label>Effect text matching
          <select class="select" id="catalogEffectMode"><option value="all" ${selectedOption('all',f.effectMode)}>All words</option><option value="any" ${selectedOption('any',f.effectMode)}>Any word</option><option value="phrase" ${selectedOption('phrase',f.effectMode)}>Exact phrase</option></select></label>
        <label>Effect text location
          <select class="select" id="catalogEffectTarget"><option value="both" ${selectedOption('both',f.effectTarget)}>Effects + Triggers</option><option value="effect" ${selectedOption('effect',f.effectTarget)}>Effects only</option><option value="trigger" ${selectedOption('trigger',f.effectTarget)}>Triggers only</option></select></label>
      </div>
      <div class="catalog-effect-presets" aria-label="Quick effect keywords">
        <span>Quick effect search</span>
        ${['[On Play]','[On K.O.]','[When Attacking]','[Blocker]','[Rush]','[Activate: Main]','rested DON!!'].map(v=>`<button type="button" class="filter-preset" data-action="effect-preset" data-value="${escapeHtml(v)}">${escapeHtml(v)}</button>`).join('')}
      </div>
      <div class="catalog-colors-cost">
        ${colorFilterHtml()}
        <div class="cost-filter"><div class="filter-mini-title"><strong>Exact DON!! cost</strong><small>Pick multiple costs, or leave all unselected.</small><button type="button" data-action="clear-costs" class="text-button">All costs</button></div>
          <div class="cost-options">${(costs.length?costs:Array.from({length:11},(_,i)=>i)).map(n=>`<label class="cost-chip"><input type="checkbox" data-filter-cost="${n}" ${f.costs.has(n)?'checked':''}><span>${n}</span></label>`).join('')}</div></div>
      </div>
      <details class="catalog-extra-filters" ${moreActive?'open':''}>
        <summary><span>More filters</span><small>Set, card type, rarity, power, counter, ownership and sorting</small></summary>
        <div class="filter-grid">
          <label>Card set<select class="select" id="catalogSet">${selectOptions(sets,state.set,'All sets')}</select></label>
          <label>Card type<select class="select" id="catalogCategory">${selectOptions(['Leader','Character','Event','Stage'],f.category,'All card types')}</select></label>
          <label>Card rarity<select class="select" id="catalogRarity">${selectOptions(rarities,f.rarity,'All rarities')}</select></label>
          <label>Attribute<select class="select" id="catalogAttribute">${selectOptions(attributes,f.attribute,'All attributes')}</select></label>
          <label>Counter<select class="select" id="catalogCounter">${[['all','Any counter'],['none','No counter'],['0','0'],['1000','+1000'],['2000','+2000']].map(([v,label])=>`<option value="${v}" ${selectedOption(v,f.counter)}>${label}</option>`).join('')}</select></label>
          <label>Sort results<select class="select" id="catalogSort">${[['id','Set / card ID'],['name','Name A–Z'],['cost','Cost low–high'],['power','Power high–low'],['owned','Most owned']].map(([v,label])=>`<option value="${v}" ${selectedOption(v,f.sort)}>${label}</option>`).join('')}</select></label>
          <label>Min. power<input class="field" type="number" id="catalogPowerMin" min="0" step="1000" placeholder="Any" value="${escapeHtml(f.powerMin)}"></label>
          <label>Max. power<input class="field" type="number" id="catalogPowerMax" min="0" step="1000" placeholder="Any" value="${escapeHtml(f.powerMax)}"></label>
        </div>
        <div class="filter-options"><label><input type="checkbox" id="catalogOwned" ${f.ownedOnly?'checked':''}> Show only cards owned in the shared collection</label></div>
        <div class="catalog-filter-note">One entry per base card ID. Normal and alternate-art printings count together for ownership; you can choose individual art when storing physical copies.</div>
      </details>
      <div class="catalog-preset-row"><label>Saved filter presets<select class="select" id="savedFilterPreset"><option value="">Choose saved preset…</option>${(state.data.presets||[]).map(p=>`<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')}</select></label><button class="button btn-ghost tiny" data-action="delete-filter" type="button">Delete selected</button></div>
    </section>`;
  }

  function catalogView() {
    return pageHeading('EXPLORE','Card catalog',
      'Find English One Piece TCG cards using independent name, trait and ability searches.',
      '<div class="actions"><button class="button btn-primary" data-view="scan" type="button">◎ Scan card</button><button class="button btn-outline" data-action="open-custom">＋ Manual card</button></div>')+
    advancedFilters()+
    '<div id="catalogFilterSummary" class="catalog-filter-summary" aria-label="Active catalog filters"></div>'+
    '<div class="catalog-result-header"><strong id="catalogCount" aria-live="polite"></strong>'+
    '<span>One result per card number · alternate art grouped</span></div>'+
    '<div id="catalogSelectionTools"></div><div class="catalog-grid" id="catalogGrid"></div>'+
    '<div id="catalogMore" class="text-center" style="padding:24px"></div>'+
    `<details class="catalog-health"><summary>English catalog details</summary>
      <p class="hint">${state.loaded?fmt(state.catalog.length)+' distinct English card IDs loaded · '+fmt(state.catalog.filter(c=>!!c.image).length)+' image links supplied · Checked '+escapeHtml(state.catalogLoadedAt||'now'):'Catalog unavailable / loading. '+escapeHtml(state.catalogError||'')}. Completeness depends on the community English card catalog.</p>
      <p class="hint">Source: community-maintained English card catalog. Artwork belongs to its owners.</p></details>`;
  }

  function normalizeEffect(value) {return String(value??'').toLowerCase().replace(/\b(one|two|three|four)\b/g,w=>({one:'1',two:'2',three:'3',four:'4'}[w])).replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');}
  function matchesEffect(c,term,mode,target='both') {
    if(!term.trim())return true;
    const content=normalizeEffect((target==='effect'?[c.effect]:target==='trigger'?[c.trigger]:[c.effect,c.trigger]).filter(Boolean).join(' '));
    const query=normalizeEffect(term);
    const words=query.split(' ').filter(Boolean);const hay=content.split(' ');return mode==='phrase'?content.includes(query):mode==='any'?words.some(w=>hay.includes(w)):words.every(w=>hay.includes(w));
  }
  function filteredCatalog() {
    const f=state.filters;
    const q=state.query.trim().toLowerCase().replaceAll(' ','');
    // Build ownership totals once per search, rather than scanning thousands of
    // physical entries once per catalog result or once per sort comparison.
    const ownedCounts=(f.ownedOnly||f.sort==='owned')?new Map():null;
    if(ownedCounts)for(const e of state.data.entries){
      const id=baseCardId(e.cardId);
      ownedCounts.set(id,(ownedCounts.get(id)||0)+e.qty);
    }
    let cards=state.catalog.filter(c=>{
      if(q && !`${c.id} ${c.name}`.toLowerCase().replaceAll(' ','').includes(q))return false;
      if(state.colors.size&&!c.colors.toLowerCase().split(/\s*\/\s*/).some(color=>state.colors.has(color[0].toUpperCase()+color.slice(1))))return false;
      if(state.set!=='all'&&setFrom(c.id)!==state.set)return false;
      if(f.category!=='all'&&c.category.toLowerCase()!==f.category.toLowerCase())return false;
      if(f.rarity!=='all'&&c.rarity!==f.rarity)return false;
      if(f.attribute!=='all'&&!c.attributes.includes(f.attribute))return false;
      if(f.trait && !(window.CardSearch ? window.CardSearch.matchesTraits(c.types,f.trait,f.traitMode) : c.types.some(t=>t.trim().toLowerCase()===f.trait.trim().toLowerCase())))return false;
      if(f.costs.size && !f.costs.has(c.cost))return false;
      if(f.counter==='none'&&c.counter!==null)return false;
      if(f.counter!=='all'&&f.counter!=='none'&&c.counter!==Number(f.counter))return false;
      if(f.powerMin!==''&&(!Number.isFinite(c.power)||c.power<Number(f.powerMin)))return false;
      if(f.powerMax!==''&&(!Number.isFinite(c.power)||c.power>Number(f.powerMax)))return false;
      if(f.ownedOnly&&!(ownedCounts.get(baseCardId(c.id))||0))return false;
      return matchesEffect(c,f.effect,f.effectMode,f.effectTarget);
    });
    if(f.hideVariants){const byBase=new Map(); for(const c of cards){const id=baseCardId(c.id);if(!byBase.has(id)||c.id===id)byBase.set(id,c);} cards=[...byBase.values()];}
    if(f.sort==='name')cards.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
    else if(f.sort==='cost')cards.sort((a,b)=>(a.cost??999)-(b.cost??999)||a.id.localeCompare(b.id));
    else if(f.sort==='power')cards.sort((a,b)=>(b.power??-1)-(a.power??-1)||a.id.localeCompare(b.id));
    else if(f.sort==='owned')cards.sort((a,b)=>(ownedCounts.get(baseCardId(b.id))||0)-(ownedCounts.get(baseCardId(a.id))||0)||a.id.localeCompare(b.id));
    else cards.sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
    return cards;
  }

  function catalogActiveFiltersHtml(){
    const f=state.filters,chips=[];
    const add=(key,value,label)=>chips.push({key,value,label});
    if(state.query.trim())add('query','','Name / ID: '+state.query.trim());
    if(f.trait.trim())add('trait','','Trait: '+f.trait.trim()+(f.traitMode==='all'?' (all)':''));
    if(f.effect.trim())add('effect','','Effect: '+f.effect.trim());
    if(state.set!=='all')add('set','', 'Set: '+state.set);
    for(const color of state.colors)add('color',color,color);
    for(const cost of [...f.costs].sort((a,b)=>a-b))add('cost',String(cost),'Cost '+cost);
    for(const [key,label] of [['category','Type'],['rarity','Rarity'],['attribute','Attribute'],['counter','Counter']]){
      if(f[key]!=='all')add(key,'',label+': '+f[key]);
    }
    if(f.powerMin!=='')add('powerMin','','Power ≥ '+f.powerMin);
    if(f.powerMax!=='')add('powerMax','','Power ≤ '+f.powerMax);
    if(f.ownedOnly)add('ownedOnly','','Owned only');
    if(f.sort!=='id')add('sort','','Sort: '+f.sort);
    if(!chips.length)return '<div class="catalog-filter-empty">No filters applied — all base card IDs are eligible.</div>';
    return '<div class="catalog-active-heading"><strong>Active filters ('+chips.length+')</strong>'+
      '<button class="text-button" type="button" data-action="clear-filters">Clear all</button></div>'+
      '<div class="catalog-active-chips">'+chips.map(chip=>
        '<button class="catalog-active-chip" type="button" data-action="remove-catalog-filter" data-filter="'+
        escapeHtml(chip.key)+'" data-value="'+escapeHtml(chip.value)+'" title="Remove this filter">'+
        escapeHtml(chip.label)+' <span aria-hidden="true">×</span></button>').join('')+'</div>';
  }

  function paintCatalog() {
    if(state.view!=='catalog')return;
    const results=filteredCatalog(),shown=results.slice(0,state.perPage);
    const count=document.querySelector('#catalogCount');
    if(count)count.textContent='Showing '+fmt(shown.length)+' of '+fmt(results.length)+' matching card IDs';
    const chips=document.querySelector('#catalogFilterSummary');
    if(chips)chips.innerHTML=catalogActiveFiltersHtml();
    document.querySelector('#catalogSelectionTools').innerHTML=bulkSelectionTools('catalog');
    document.querySelector('#catalogGrid').innerHTML=shown.length?shown.map(c=>{
      const owned=ownedBaseQty(c.id);
      return `<article class="card-tile"><label class="catalog-select-label"><input type="checkbox" data-select-catalog="${escapeHtml(baseCardId(c.id))}" ${state.bulkCatalogIds.has(baseCardId(c.id))?'checked':''}> Select</label><div class="card-art"><img class="preview-trigger" data-card-preview="${escapeHtml(baseCardId(c.id))}" data-action="card-detail" data-id="${escapeHtml(baseCardId(c.id))}" role="button" tabindex="0" loading="lazy" src="${escapeHtml(c.image || imageUrl(c.id))}" alt="Artwork for ${escapeHtml(c.name)}"/><span class="art-id">${escapeHtml(c.id)}</span></div><div class="card-body"><strong title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</strong><div class="meta">${escapeHtml(cardMeta(c))}<div>Cost ${c.cost??'—'} · Power ${c.power??'—'} · Counter ${c.counter===null?'—':c.counter}</div>${c.types.length?`<div title="${escapeHtml(c.types.join(', '))}">${escapeHtml(c.types.join(' · '))}</div>`:''}</div><button type="button" class="button btn-primary small" data-action="add-card" data-id="${escapeHtml(c.id)}">＋ Add to collection</button><div class="owned">${owned?`${fmt(owned)} owned (all printings)`:'Not yet in your collection'}</div></div></article>`;
    }).join('') : empty('⌕','No matching cards','Try removing an active filter. Traits search checks the printed crew tag, while Effect search checks ability text.',`<button class="button btn-outline" data-action="clear-filters">Clear filters</button>`);
    const remaining=results.length-shown.length;
    document.querySelector('#catalogMore').innerHTML=remaining>0?
      `<div class="catalog-more-status">Showing ${fmt(shown.length)} of ${fmt(results.length)} matching cards</div><button class="button btn-outline" type="button" data-action="more-cards">Show next ${fmt(Math.min(48,remaining))} · ${fmt(remaining)} remaining</button>`:
      (results.length>0?'<span class="catalog-more-complete">All '+fmt(results.length)+' matching cards shown</span>':'');
  }

  function physicalLocations(id) {
    const matches=state.data.entries.filter(e=>baseCardId(e.cardId)===baseCardId(id));
    return matches.length?matches.slice(0,3).map(e=>`${e.qty}× ${locationById(e.locationId)?.name||'Unsorted'}${e.slot?` (${e.slot})`:''}`).join(' · ')+(matches.length>3?` · +${matches.length-3} more`:''):'Not owned';
  }
  const reservedByDeck = (cardId,excludeDeckId='')=>state.data.decks.filter(d=>d.reserved&&d.id!==excludeDeckId).map(d=>({deck:d,qty:(baseCardId(d.leaderId)===baseCardId(cardId)?1:0)+d.cards.filter(c=>baseCardId(c.cardId)===baseCardId(cardId)).reduce((n,c)=>n+c.qty,0)})).filter(x=>x.qty>0);
  const reservedTotal = cardId => reservedByDeck(cardId).reduce((n,x)=>n+x.qty,0);
  const freeQty = cardId => Math.max(0,ownedBaseQty(cardId)-reservedTotal(cardId));
  const availableForDeck=(id,deckId)=>Math.max(0,ownedBaseQty(id)-reservedByDeck(id,deckId).reduce((n,x)=>n+x.qty,0));
  function reservedSummary(cardId){const uses=reservedByDeck(cardId);return uses.length?uses.map(x=>`${x.qty}× ${x.deck.name}`).join(' · '):'No reservations';}
  function deckListHtml(d) {
    if(!d)return '';
    const entries=[...d.cards].sort((a,b)=>(baseCatalogCard(a.cardId)?.cost??100)-(baseCatalogCard(b.cardId)?.cost??100)||a.cardId.localeCompare(b.cardId));
    return entries.length?`<div class="deck-entries">${entries.map(c=>{
      const card=baseCatalogCard(c.cardId);const owned=ownedBaseQty(c.cardId),available=availableForDeck(c.cardId,d.id);
      return `<div class="deck-row"><img class="preview-trigger" data-card-preview="${escapeHtml(c.cardId)}" data-action="card-detail" data-id="${escapeHtml(c.cardId)}" role="button" tabindex="0" loading="lazy" src="${escapeHtml(card?.image||imageUrl(c.cardId))}" alt=""/><div class="deck-card-name"><strong>${escapeHtml(card?.name||c.cardId)}</strong><small>${escapeHtml(c.cardId)} · Cost ${card?.cost??'—'} · <span class="${available<c.qty?'deck-missing':''}">${owned} owned / ${available} available / ${c.qty} needed</span><br/><span title="${escapeHtml(physicalLocations(c.cardId))}">${escapeHtml(physicalLocations(c.cardId))}</span>${reservedTotal(c.cardId)?`<br/><span title="${escapeHtml(reservedSummary(c.cardId))}">Reserved: ${reservedTotal(c.cardId)} · Free: ${freeQty(c.cardId)}</span>`:''}</small></div><div class="quantity-ctrl"><button data-action="deck-minus" data-id="${escapeHtml(c.cardId)}" title="Remove one">−</button><strong>${c.qty}</strong><button data-action="deck-plus" data-id="${escapeHtml(c.cardId)}" title="Add one" ${c.qty>=4?'disabled':''}>+</button></div></div>`;
    }).join('')}</div>`:empty('♠','No cards in this deck yet','Choose a Leader, then add Characters, Events and Stages from the filtered card pool.');
  }
  function reservationWarnings(d){
    if(!d.reserved)return '';
    const warnings=planner().requirements(d).map(c=>({id:c.cardId,requested:reservedTotal(c.cardId),owned:ownedBaseQty(c.cardId)})).filter(x=>x.requested>x.owned);
    return warnings.length?`<div class="deck-draft">Reservation conflicts: ${warnings.map(x=>`${escapeHtml(x.id)} (${x.requested} reserved, ${x.owned} owned)`).join(' · ')}. This is a warning, not a block.</div>`:`<div class="deck-valid">Reservations fit your current inventory. Copies remain in their numbered boxes.</div>`;
  }

  function deckCostCurve(deck){
    const counts=new Map();
    for(const line of deck.cards){
      const cost=baseCatalogCard(line.cardId)?.cost;
      const key=Number.isFinite(cost)&&cost>=0?String(cost):'?';
      counts.set(key,(counts.get(key)||0)+line.qty);
    }
    const labels=[...counts.keys()].sort((a,b)=>a==='?'?1:b==='?'?-1:Number(a)-Number(b));
    const high=Math.max(1,...counts.values());
    return '<section class="deck-curve" aria-label="DON cost curve"><div class="deck-curve-heading"><strong>DON!! cost curve</strong><small>Number of cards at each cost</small></div>'+
      (labels.length?'<div class="deck-curve-bars">'+labels.map(cost=>{
        const n=counts.get(cost);
        return '<div class="deck-curve-column" title="Cost '+escapeHtml(cost)+': '+n+' cards">'+
          '<strong>'+n+'</strong><div class="deck-curve-track"><div class="deck-curve-bar" style="height:'+Math.round(100*n/high)+'%"></div></div><small>'+escapeHtml(cost)+'</small></div>';
      }).join('')+'</div>':'<p class="hint">Add cards to see your curve.</p>')+'</section>';
  }
  function deckAvailabilityHtml(){
    const selected=state.deckAvailability;
    return '<div class="deck-availability"><label>Show cards <select class="select" id="deckAvailability">'+
      [['all','All cards'],['owned','Only owned'],['available','Available for this deck']].map(item=>
        '<option value="'+item[0]+'" '+(selected===item[0]?'selected':'')+'>'+item[1]+'</option>').join('')+
      '</select></label><label class="deck-valid-filter"><input type="checkbox" id="deckValidColors" '+(state.deckValidOnly?'checked':'')+'> Compatible with Leader</label></div>';
  }
  // A pick list is a read-only allocation of deck requirements to physical records.
  // No changes to shared inventory, box locations or reservations.
  function buildDeckPickPlan(deck){
    if(!deck)return {groups:[],missing:[],rows:[]};
    return planner().pick(deck,state.data.entries,state.data.decks,state.data.locations);
  }
  function prepareDeckPanel(deck){
    if(!state.deckPickOpen||!deck)return '';
    const fingerprint=JSON.stringify({leader:deck.leaderId,cards:[...deck.cards].sort((a,b)=>a.cardId.localeCompare(b.cardId))});
    if(state.deckPick.deckId!==deck.id||state.deckPick.fingerprint!==fingerprint)state.deckPick={deckId:deck.id,fingerprint,checked:new Set()};
    const plan=buildDeckPickPlan(deck),picked=plan.rows.filter(r=>state.deckPick.checked.has(r.key)).length;
    const percent=plan.rows.length?Math.round(100*picked/plan.rows.length):0;
    const groups=plan.groups.map(g=>'<section class="pick-box"><h3>▣ '+escapeHtml(g.name)+' <small>'+g.rows.reduce((n,r)=>n+r.count,0)+' copies</small></h3>'+
      g.rows.map(r=>'<label class="pick-row"><input type="checkbox" data-pick-key="'+escapeHtml(r.key)+'" '+(state.deckPick.checked.has(r.key)?'checked':'')+'>'+
      '<span class="pick-row-name"><strong>'+escapeHtml(r.name)+'</strong><small>'+escapeHtml(r.printingId||r.cardId)+(r.slot?' · '+escapeHtml(r.slot):'')+'</small></span>'+
      '<strong>'+r.count+'×</strong></label>').join('')+'</section>').join('');
    const missing=plan.missing.length?'<div class="pick-missing"><strong>Missing physical cards</strong>'+
      plan.missing.map(m=>'<p>'+m.count+'× '+escapeHtml(m.cardId)+' · '+escapeHtml(m.name)+'</p>').join('')+'</div>':'';
    return '<section class="panel prepare-deck-panel" id="prepareDeckPanel"><div class="prepare-heading"><div><div class="overline">PHYSICAL PICK LIST</div><h2>Prepare '+escapeHtml(deck.name)+'</h2>'+
      '<p class="hint">Take cards from each box and tick them off. This checklist does not move, reserve or delete inventory.</p></div>'+
      '<div class="actions"><button class="button btn-outline small" type="button" data-action="deck-pick-reset">Reset checks</button>'+
      '<button class="button btn-ghost small" type="button" data-action="deck-pick-close">Close</button></div></div>'+
      '<div class="pick-progress"><strong id="pickProgressText">'+picked+'/'+plan.rows.length+' locations picked</strong>'+
      '<div class="pick-progress-track"><div id="pickProgressFill" style="width:'+percent+'%"></div></div></div>'+
      '<p class="hint">Other reserved decks are deducted by card family. Box allocation is a suggested pick order, not a physical reservation of a particular copy.</p>'+
      (groups||'<p class="hint">No owned cards for this deck yet.</p>')+missing+'</section>';
  }
  function updatePickProgress(){
    const deck=selectedDeck();if(!deck||!state.deckPickOpen)return;
    const rows=buildDeckPickPlan(deck).rows;
    const picked=rows.filter(r=>state.deckPick.checked.has(r.key)).length;
    const label=document.querySelector('#pickProgressText'),bar=document.querySelector('#pickProgressFill');
    if(label)label.textContent=picked+'/'+rows.length+' locations picked';
    if(bar)bar.style.width=(rows.length?Math.round(100*picked/rows.length):0)+'%';
  }

  function decksView() {
    const d=selectedDeck();if(d)state.activeDeckId=d.id;
    const leader=d?baseCatalogCard(d.leaderId):null;
    const sum=deckTotal(d),missing=d?.cards.reduce((n,c)=>n+Math.max(0,c.qty-ownedBaseQty(c.cardId)),0)||0;
    const invalidColors=d?.leaderId?d.cards.filter(c=>{const card=baseCatalogCard(c.cardId);return card&&!validForLeader(card,d.leaderId);}).length:0;
    const sets=[...new Set(state.catalog.map(c=>setFrom(c.id)))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
    const colors=['Red','Green','Blue','Purple','Black','Yellow'];
    const deckPanel=d?`<section class="panel deck-workspace"><div class="deck-toolbar"><label class="deck-select-label">Current deck<select class="select" id="activeDeck">${state.data.decks.map(x=>`<option value="${escapeHtml(x.id)}" ${selectedOption(x.id,d.id)}>${escapeHtml(x.name)}</option>`).join('')}</select></label><div class="actions"><button class="button btn-outline small" data-action="rename-deck">Rename</button><button class="button btn-outline small" data-action="import-deck">↑ Import plan</button><button class="button btn-outline small" data-action="clone-deck">Duplicate</button><button class="button btn-outline small" data-action="export-deck">↓ OPTCGSim</button><button class="button btn-outline small" data-action="deck-image-export">↓ Deck JPG</button><button type="button" class="button btn-outline small" data-action="deck-missing-jpg">↓ Missing cards JPG</button><button class="button btn-outline small" data-action="export-deck-json">↓ Plan JSON</button><button class="button btn-outline small" data-action="deck-prepare">▣ Prepare deck</button><button class="button btn-danger small" data-action="delete-deck">Delete</button></div></div>
      <div class="deck-overview"><div class="deck-leader">${leader?`<img class="preview-trigger" data-card-preview="${escapeHtml(leader.id)}" data-action="card-detail" data-id="${escapeHtml(leader.id)}" role="button" tabindex="0" src="${escapeHtml(leader.image||imageUrl(leader.id))}" alt=""/>`:''}<div><small>LEADER</small><strong>${escapeHtml(leader?.name||'Choose a Leader below')}</strong><span>${escapeHtml(d.leaderId||'Not selected')}</span></div></div><div class="deck-stat"><strong>${sum}/50</strong><small>main deck cards</small></div><div class="deck-stat"><strong>${missing}</strong><small>missing copies</small></div></div>
      ${sum===50&&leader&&!invalidColors?`<div class="deck-valid">✓ Deck has 50 cards and a Leader (check current restrictions before tournaments)</div>`:`<div class="deck-draft">Draft deck · ${leader?'':'Leader needed · '}${sum<50?`${50-sum} cards to fill`:sum>50?`${sum-50} cards over 50`:'50 cards'}${invalidColors?` · ${invalidColors} color-incompatible card types`:''} · Check official bans/restrictions separately</div>`}
      <label class="reservation-switch"><input type="checkbox" id="reserveDeck" ${d.reserved?'checked':''}><strong>Reserve physical copies for this deck</strong><small>Virtual plans do not reserve cards unless enabled. See conflicts below.</small></label>
      ${reservationWarnings(d)}
      ${completionHtml(d,true)}
      ${deckCostCurve(d)}
      <h3>Main deck <span class="muted">(${sum})</span></h3>${deckListHtml(d)}</section>`:empty('♠','Create your first deck','Decks are saved independently of your collection. Your inventory is never consumed when you add a card to a deck.',`<div class="actions"><button class="button btn-primary" data-action="new-deck">＋ Create deck</button><button class="button btn-outline" data-action="import-deck">↑ Import a plan</button></div>`);
    return pageHeading('DECK WORKSHOP','Deck builder','Build from your collection or the English card catalog. Your decks survive app updates and backups.',`<div class="actions"><button class="button btn-outline" type="button" data-action="import-deck">↑ Import plan</button><button class="button btn-primary" type="button" data-action="new-deck">＋ New deck</button></div>`)+
      (d&&state.deckPickOpen?prepareDeckPanel(d):'')+
      (d?'<div class="deck-studio-layout" data-mobile-tab="'+state.deckMobileTab+'"><div class="deck-studio-switch"><button class="button btn-outline small" data-action="deck-tab-pool">Browse cards</button><button class="button btn-outline small" data-action="deck-tab-deck">My deck</button></div>':'')+
      deckPanel+(d?`<section class="panel deck-card-pool"><div class="section-heading"><h2>Find cards for this deck</h2><span class="hint">Leader: click Set leader · Other cards: click + Add</span></div>
      ${deckAvailabilityHtml()}${advancedFilters()}<div class="catalog-info"><span id="deckPoolCount"></span><span>Cards sharing a number count toward the same four-copy limit.</span></div><div class="deck-pool-grid" id="deckPool"></div><div id="deckPoolMore" class="text-center" style="padding:20px"></div></section>`:'')+(d?'</div>':'');
  }
  function paintDeckPool() {
    if(state.view!=='decks')return;
    const d=selectedDeck();if(!d)return;
    const base=new Map();for(const c of filteredCatalog()){
      const id=baseCardId(c.id);
      if(state.deckAvailability==='owned'&&ownedBaseQty(id)===0)continue;
      if(state.deckAvailability==='available'&&availableForDeck(id,d.id)===0)continue;
      if(state.deckValidOnly&&d.leaderId&&c.category!=='Leader'&&!validForLeader(c,d.leaderId))continue;
      if(!base.has(id)||c.id===id)base.set(id,c);
    }
    const cards=[...base.values()];const list=cards.slice(0,state.perPage);
    document.querySelector('#deckPoolCount').textContent=`${fmt(cards.length)} unique card numbers found`;
    document.querySelector('#deckPool').innerHTML=list.length?list.map(c=>{
      const leader=c.category.toLowerCase()==='leader';const qty=d.cards.find(x=>x.cardId===baseCardId(c.id))?.qty||0;
      const allowed=leader?true:validForLeader(c,d.leaderId);
      return `<div class="deck-pool-card"><img class="preview-trigger" data-card-preview="${escapeHtml(baseCardId(c.id))}" data-action="card-detail" data-id="${escapeHtml(baseCardId(c.id))}" role="button" tabindex="0" loading="lazy" src="${escapeHtml(c.image||imageUrl(c.id))}" alt=""/><div><strong>${escapeHtml(c.name)}</strong><small>${escapeHtml(baseCardId(c.id))} · ${escapeHtml(c.colors)} · ${leader?'Leader':`Cost ${c.cost??'—'}`}<br/>${escapeHtml(c.types.join(' · '))}</small><div class="deck-pool-tools">${leader?`<button class="button btn-outline tiny" data-action="deck-set-leader" data-id="${escapeHtml(baseCardId(c.id))}">${d.leaderId===baseCardId(c.id)?'✓ Leader':'Set leader'}</button>`:`<button class="button btn-primary tiny" data-action="deck-add" data-id="${escapeHtml(baseCardId(c.id))}" ${qty>=4?'disabled':''}>＋ Add (${qty}/4)</button>`}<span title="${escapeHtml(reservedSummary(c.id))}">${ownedBaseQty(c.id)} owned · ${availableForDeck(c.id,d.id)} available for this deck${!allowed?' · ⚠ Color warning':''}</span></div></div></div>`;
    }).join(''):empty('⌕','No matching cards','Try adjusting your card filters.');
    document.querySelector('#deckPoolMore').innerHTML=cards.length>list.length?`<button class="button btn-outline" data-action="more-cards">Show more (${cards.length-list.length} remaining)</button>`:'';
  }
  function validForLeader(card,leaderId) {
    if(!leaderId)return false;
    const l=baseCatalogCard(leaderId);
    if(!l)return true; // unavailable catalog: do not delete or block historical deck contents
    const allowed=l.colors.split(' / '), colors=card.colors.split(' / ');
    return colors.every(c=>allowed.includes(c));
  }
  function addDeckCard(id,delta) {
    const d=selectedDeck();if(!d)return;
    const card=baseCatalogCard(id);
    if(delta>0){
      if(card&&!['Character','Event','Stage'].includes(card.category)){toast('Only Character, Event and Stage cards belong in the main deck.',true);return;}
          }
    const existing=d.cards.find(c=>c.cardId===id);
    if(delta>0){if(existing){if(existing.qty>=4){toast('Maximum four copies per card number.',true);return;}existing.qty++;}else d.cards.push({cardId:id,qty:1});}
    else if(existing){existing.qty--;if(existing.qty<=0)d.cards=d.cards.filter(c=>c!==existing);}
    d.updatedAt=dateNow();persist();render();
  }

  // Images are rendered locally. Read-only: never persists or reserves anything.
  let deckImageRequest=0,deckImageUrl='',deckImageFilename='',deckImageMode='full';
  function releaseDeckImage(){
    deckImageRequest++;
    if(deckImageUrl){URL.revokeObjectURL(deckImageUrl);deckImageUrl='';}
    deckImageFilename='';
  }
  function openDeckImageDialog(initialMode='full'){
    const deck=selectedDeck();if(!deck)return;
    if(!window.DeckImageExport){toast('JPG exporter is unavailable. Reload the latest app version.',true);return;}
    releaseDeckImage();deckImageMode=initialMode==='missing'?'missing':'full';
    modal('<h2>Share deck as JPG</h2><p class="subhead">A clean card image with quantities and card codes. Incomplete decks are welcome.</p>'+
      '<div class="deck-image-options" role="group" aria-label="Choose JPG content">'+
      '<button class="button '+(deckImageMode==='full'?'btn-primary':'btn-outline')+' small" type="button" data-action="deck-image-full" aria-pressed="'+String(deckImageMode==='full')+'">Entire deck</button>'+
      '<button class="button '+(deckImageMode==='missing'?'btn-primary':'btn-outline')+' small" type="button" data-action="deck-image-missing" aria-pressed="'+String(deckImageMode==='missing')+'">Missing physical copies</button></div>'+
      '<div class="deck-image-preview-wrap"><p id="deckImageStatus" role="status">Creating JPG preview…</p>'+
      '<img id="deckImagePreview" alt="JPG preview of the deck cards" hidden/></div>'+
      '<p class="hint">Missing copies are compared with the shared physical inventory, including alternate artwork. Copies reserved in other decks are not included in this shopping JPG because you already own them. Unfilled draft slots have no known card IDs and are shown separately. No collection data is changed.</p>'+
      '<div class="modal-actions"><button class="button btn-ghost" type="button" data-action="close-modal">Close</button>'+
      '<button class="button btn-outline" type="button" data-action="deck-image-open" id="deckImageOpen" disabled>Open JPG</button>'+
      '<button class="button btn-primary" type="button" data-action="deck-image-download" id="deckImageDownload" disabled>Download JPG</button></div>',true);
    refreshDeckImagePreview();
  }
  async function refreshDeckImagePreview(){
    const request=++deckImageRequest;
    if(deckImageUrl){URL.revokeObjectURL(deckImageUrl);deckImageUrl='';}
    const preview=document.querySelector('#deckImagePreview'),status=document.querySelector('#deckImageStatus');
    const download=document.querySelector('#deckImageDownload'),open=document.querySelector('#deckImageOpen');
    if(!preview||!status)return;
    preview.hidden=true;if(download)download.disabled=true;if(open)open.disabled=true;
    status.textContent='Creating JPG preview…';
    try{
      const deck=selectedDeck();
      if(!deck)throw new Error('No deck selected.');
      // Match the exact order already used by the Deck Builder list, not the catalog sort.
      const displayOrder=[...deck.cards].sort((a,b)=>
        (baseCatalogCard(a.cardId)?.cost??100)-(baseCatalogCard(b.cardId)?.cost??100)||
        a.cardId.localeCompare(b.cardId));
      const model=window.DeckImageExport.buildModel(
        {...deck,cards:displayOrder},state.data.entries,state.catalog,deckImageMode);
      const result=await window.DeckImageExport.renderJpeg(model);
      if(request!==deckImageRequest||!document.querySelector('#deckImagePreview'))return;
      deckImageUrl=URL.createObjectURL(result.blob);
      deckImageFilename=window.DeckImageExport.filename(model);
      preview.src=deckImageUrl;preview.hidden=false;
      status.textContent=deckImageMode==='missing'?
        model.missingTotal+' physical copies missing · '+model.unfilled+' unfilled draft slots':
        model.planned+'/50 main-deck cards · '+model.unfilled+' unfilled slots';
      if(result.missingArt)status.textContent+=' · '+result.missingArt+' card images unavailable (IDs still included)';
      if(download)download.disabled=false;if(open)open.disabled=false;
    }catch(err){
      if(request!==deckImageRequest)return;
      status.textContent='Could not create JPG: '+(err.message||String(err));
      toast('JPG export failed. '+(err.message||String(err)),true);
    }
  }
  function setDeckImageMode(mode){
    if(mode===deckImageMode)return;
    deckImageMode=mode;
    for(const [action,selected] of [['deck-image-full',mode==='full'],['deck-image-missing',mode==='missing']]){
      const button=document.querySelector('[data-action="'+action+'"]');
      if(!button)continue;
      button.setAttribute('aria-pressed',String(selected));
      button.classList.toggle('btn-primary',selected);
      button.classList.toggle('btn-outline',!selected);
    }
    refreshDeckImagePreview();
  }
  function downloadDeckImage(){
    if(!deckImageUrl){toast('JPG preview has not finished.',true);return;}
    const link=document.createElement('a');link.href=deckImageUrl;link.download=deckImageFilename;
    document.body.appendChild(link);link.click();link.remove();
    toast('JPG ready. On iPhone, use Open JPG if Save/Download is not offered.');
  }

  function exportDeck() {
    const d=selectedDeck();if(!d||!d.leaderId){toast('Choose a Leader before exporting.',true);return;}
    const lines=[`1x${d.leaderId}`,...[...d.cards].sort((a,b)=>a.cardId.localeCompare(b.cardId,undefined,{numeric:true})).map(c=>`${c.qty}x${c.cardId}`)];
    const blob=new Blob([lines.join('\n')+'\n'],{type:'text/plain;charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;
    a.download=`${d.name.toLowerCase().replace(/[^a-z0-9-]+/g,'-').slice(0,60)||'deck'}.txt`;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
    toast(deckTotal(d)===50?'OPTCGSim decklist exported.':'Draft deck exported (not yet 50 cards).');
  }


  // Selection is UI-only: never saved to the collection or Supabase.
  const MAX_BULK_RECORDS=100;
  function inventoryFilteredRecords(){
    const q=state.inventoryQuery.trim().toLowerCase();
    return state.data.entries.filter(e=>(state.inventoryLocation==='all'||e.locationId===state.inventoryLocation)
      &&(!q||`${e.cardId} ${e.name} ${e.slot} ${e.note}`.toLowerCase().includes(q)))
      .sort((a,b)=>a.cardId.localeCompare(b.cardId,undefined,{numeric:true}));
  }
  function selectedPhysicalRecords(source){
    const ids=source==='catalog'?state.bulkCatalogIds:state.bulkInventoryIds;
    return state.data.entries.filter(e=>source==='catalog'?ids.has(baseCardId(e.cardId)):ids.has(e.id));
  }
  function bulkSelectionTools(source){
    const selected=source==='catalog'?state.bulkCatalogIds:state.bulkInventoryIds;
    const count=selected.size,qty=selectedPhysicalRecords(source).reduce((n,e)=>n+e.qty,0);
    return `<div class="bulk-selection-bar" role="region" aria-label="Bulk card actions">
      <strong>${fmt(count)} ${source==='catalog'?'card IDs':'inventory records'} selected</strong>
      <span class="hint">${fmt(qty)} owned copies</span>
      <button class="button btn-outline small" data-action="bulk-select-visible-${source}" type="button">Select visible (max ${MAX_BULK_RECORDS})</button>
      <button class="button btn-ghost small" data-action="bulk-clear-${source}" type="button" ${count?'':'disabled'}>Clear</button>
      ${source==='catalog'?'<button class="button btn-primary small" data-action="bulk-catalog-add" type="button" '+(count?'':'disabled')+'>Add selected to box</button>':''}
      <button class="button btn-outline small" data-action="bulk-${source}-move" type="button" ${count&&qty?'':'disabled'}>Move owned copies</button>
      <button class="button btn-danger small" data-action="bulk-${source}-delete" type="button" ${count&&qty?'':'disabled'}>Delete owned copies</button>
    </div>`;
  }
  function openBulkSelection(source,action){
    if(!requireCloudEdit())return;
    const selected=source==='catalog'?state.bulkCatalogIds:state.bulkInventoryIds;
    if(!selected.size){toast('Select cards first.',true);return;}
    const entries=selectedPhysicalRecords(source);
    if(action==='add'){
      if(source!=='catalog'||selected.size>MAX_BULK_RECORDS){toast('Select at most 100 card IDs.',true);return;}
      modal(`<h2>Add selected cards</h2><p class="subhead">${fmt(selected.size)} card IDs · each ID receives the chosen quantity in one box.</p>
        <form data-form="bulk-selected-add"><div class="form-fields"><label>Copies per selected ID<input class="field" name="qty" type="number" min="1" max="999" value="1" required></label>
        <label>Destination box<select class="select" name="locationId">${locationOptions(scanner.lastLocationId)}</select></label></div>
        <div class="modal-actions"><button type="button" class="button btn-ghost" data-action="close-modal">Cancel</button><button class="button btn-primary" type="submit">Add selected</button></div></form>`);
      return;
    }
    if(!entries.length){toast('No owned copies match the selection.',true);return;}
    if(entries.length>MAX_BULK_RECORDS){toast(`This selection affects ${fmt(entries.length)} records. Filter or select at most ${MAX_BULK_RECORDS} records per action.`,true);return;}
    const copies=entries.reduce((n,e)=>n+e.qty,0);
    const desc=source==='catalog'?'All owned copies of the selected card IDs, across every box, will be affected.':'Only the checked inventory records will be affected.';
    if(action==='move'){
      modal(`<h2>Move selected cards</h2><p class="subhead">${fmt(entries.length)} records · ${fmt(copies)} copies. ${desc}</p>
      <form data-form="bulk-selected-move" data-source="${source}"><div class="form-fields">
      <label>Move to box<select class="select" name="locationId" required>${locationOptions('')}</select></label>
      <label><input type="checkbox" name="keepSlot" value="yes" checked> Keep existing position labels</label>
      </div><p class="hint">All quantities move; decks and reservations remain unchanged. One database transaction per selection (up to 100 records).</p>
      <div class="modal-actions"><button type="button" class="button btn-ghost" data-action="close-modal">Cancel</button><button class="button btn-primary" type="submit">Move ${fmt(copies)} copies</button></div></form>`);
    }else if(action==='delete'){
      modal(`<h2>Delete selected cards</h2><p class="subhead">${fmt(entries.length)} records · <strong>${fmt(copies)} physical copies</strong>. ${desc}</p>
      <form data-form="bulk-selected-delete" data-source="${source}"><div class="form-fields"><p class="help-note">This deletes the selected owned copies from the shared cloud. Deck plans are not deleted. Download a backup beforehand.</p>
      <label>Type DELETE to confirm<input class="field" name="confirmation" autocomplete="off" placeholder="DELETE" required></label></div>
      <div class="modal-actions"><button type="button" class="button btn-ghost" data-action="close-modal">Cancel</button><button class="button btn-danger" type="submit">Delete ${fmt(copies)} copies</button></div></form>`);
    }
  }
  async function applySelectedBulk(form){
    const type=form.dataset.form,source=form.dataset.source||'catalog';
    const selected=source==='catalog'?state.bulkCatalogIds:state.bulkInventoryIds;
    if(!requireCloudEdit()||sync.writing){toast('Wait for the previous cloud save to finish.',true);return;}
    const snapshot=copyData(state.data),next=copyData(snapshot);
    let affected=0;
    if(type==='bulk-selected-add'){
      if(!selected.size||selected.size>MAX_BULK_RECORDS)return;
      const f=new FormData(form),qty=qtyValue(f.get('qty')),loc=String(f.get('locationId')||'');
      if(!qty||qty>999||!locationById(loc)){toast('Check quantity and box.',true);return;}
      for(const id of selected){
        const card=baseCatalogCard(id);
        if(!card){toast('Missing catalog card '+id,true);return;}
        const existing=next.entries.find(e=>baseCardId(e.cardId)===id&&e.locationId===loc&&!(e.slot||''));
        if(existing){if(existing.qty+qty>MAX_QTY){toast('Maximum copies reached for '+id,true);return;}existing.qty+=qty;existing.updatedAt=dateNow();}
        else next.entries.push({id:uid(),cardId:id,name:card.name,qty,locationId:loc,slot:'',note:'',rarity:card.rarity||'',colors:card.colors||'',updatedAt:dateNow()});
        affected+=qty;
      }
    }else{
      const records=selectedPhysicalRecords(source);
      if(!records.length||records.length>MAX_BULK_RECORDS){toast('Choose up to 100 owned records.',true);return;}
      const ids=new Set(records.map(e=>e.id));
      const copies=records.reduce((n,e)=>n+e.qty,0);
      if(type==='bulk-selected-delete'){
        if(String(new FormData(form).get('confirmation')||'')!=='DELETE'){toast('Type DELETE exactly to confirm.',true);return;}
        next.entries=next.entries.filter(e=>!ids.has(e.id));affected=copies;
      }else if(type==='bulk-selected-move'){
        const f=new FormData(form),loc=String(f.get('locationId')||''),keepSlot=f.get('keepSlot')==='yes';
        if(!locationById(loc)){toast('Choose a destination box.',true);return;}
        const moving=records.filter(e=>e.locationId!==loc);
        const movingIds=new Set(moving.map(e=>e.id));
        next.entries=next.entries.filter(e=>!movingIds.has(e.id));
        for(const en of moving){
          const slot=keepSlot?String(en.slot||''):'';
          const existing=next.entries.find(e=>e.cardId===en.cardId&&e.locationId===loc&&String(e.slot||'').toLowerCase()===slot.toLowerCase());
          if(existing){if(existing.qty+en.qty>MAX_QTY){toast('Maximum copies reached for '+en.cardId,true);return;}existing.qty+=en.qty;existing.updatedAt=dateNow();}
          else next.entries.push({...en,id:uid(),locationId:loc,slot,updatedAt:dateNow()});
          affected+=en.qty;
        }
      }else return;
    }
    if(!affected){toast('Nothing to change. Selected cards are already in this box.');return;}
    const ops=diffData(snapshot,next);
    if(ops.length>200){toast('Too many records to update together. Narrow the selection.',true);return;}
    state.data=next;selected.clear();persist();closeModal();render();
    toast('Saving '+fmt(affected)+' copies to shared cloud…');
    const ok=await waitForCloudSave();
    if(ok)toast('Cloud saved '+fmt(affected)+' copies.');
    else toast('Cloud save failed. Reload the shared collection before trying again.',true);
  }

  // Deck Intelligence: local matching of the user's private collection against
  // public, explicitly attributed source lists. No inventory is uploaded.
  const engine=()=>window.DeckIntelligence;
  async function loadDeckIntelligence(){
    state.intel.error='';
    try{
      const response=await fetch('data/recommended-decks.json?v=1.5.6',{cache:'no-store'});
      if(!response.ok)throw Error('Feed HTTP '+response.status);
      const data=await response.json();
      if(!Array.isArray(data.decks))throw Error('Invalid deck feed');
      state.intel.feed=window.AdvancedIntel.dedupe(data.decks);
      state.intel.generatedAt=data.generatedAt||'';
    }catch(err){state.intel.error=String(err.message||err);}
    finally{state.intel.loaded=true;if(state.view==='intelligence')render();}
  }
  function intelAllRefs(){
    const saved=state.data.decks.map(d=>({...d,id:'saved-ref-'+d.id,source:'Your saved decks',sourceType:'manual',format:'casual',eventDate:''}));
    return window.AdvancedIntel.dedupe([...state.intel.feed,...state.intel.manualRefs,...saved]);
  }
  function intelLeaders(){
    const t=state.intel,q=t.leaderQuery.trim().toLowerCase();
    return window.AdvancedIntel.leaders(state.catalog,intelAllRefs()).filter(c=>!q||(c.id+' '+c.name+' '+c.colors).toLowerCase().includes(q)||c.id===t.leaderFilter);
  }
  function intelRanked(){
    const t=state.intel;
    return window.AdvancedIntel.rank(intelAllRefs(),{catalog:state.catalog,inventory:planningInventory(),price:id=>window.VaultPricing?.deckPrice(id),mode:t.rankMode,style:t.playstyle,format:t.formatFilter,legal:t.legalFilter,leader:t.leaderFilter,maxMissing:t.maxMissing});
  }
  function intelTotals(ref){
    const counts=engine().availability(ref,planningInventory());
    const status=engine().guard(ref,state.catalog);
    return {counts,status};
  }
  function intelShortageLabel(coverage){
    const missing=Number(coverage.missingCopies)||0;
    if(coverage.leaderOwned)return missing===0?'Ready to assemble':missing+' main-deck '+(missing===1?'copy':'copies')+' missing';
    return missing===0?'Only the Leader is missing':
      'Leader + '+missing+' main-deck '+(missing===1?'copy':'copies')+' missing';
  }
  function intelAdvancedControls(t){
    const select=(id,label,values,current)=>'<label>'+label+'<select class="select" id="'+id+'">'+values.map(([k,v])=>'<option value="'+k+'" '+(current===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label>';
    return select('intelRankMode','Rank by',[['collection','Collection fit'],['budget','Completion cost (EUR)'],['recent','Newest references'],['style','Playstyle fit']],t.rankMode)+
      select('intelFormat','Source format',[['all','All formats / historical'],['standard','Standard (source tag)'],['extra','Extra (source tag)'],['casual','Casual / personal'],['unknown','Unknown']],t.formatFilter)+
      select('intelLegal','Restriction screening',[['all','All'],['screened','No known ban / structure conflicts'],['standard-screened','Standard pool screened (2026–27)'],['rotation-conflict','Rotated Standard cards'],['conflict','Known ban / structure conflicts'],['unknown','Unknown cards']],t.legalFilter)+
      select('intelPlaystyle','Playstyle',[['balanced','Balanced'],['aggressive','Aggressive'],['control','Control']],t.playstyle)+
      '<button class="button btn-outline small" data-action="intel-reload" type="button">Refresh local feed</button>'+
      '<button class="button btn-outline small" data-view="pricing" type="button">Load prices for budget ranking</button>'+
      '<p class="hint">Budget ranking puts complete price estimates first; unknown prices are not zero. Restriction snapshot '+window.AdvancedIntel.restrictionDate+'; Standard screening uses catalog block numbers and exceptions; release and event eligibility still require checking. <a href="'+window.AdvancedIntel.restrictionSource+'" target="_blank" rel="noopener noreferrer">Official restrictions</a> · <a href="'+window.AdvancedIntel.blockSource+'" target="_blank" rel="noopener noreferrer">Block updates</a></p>'+
      '<button type="button" class="button btn-primary small" data-action="intel-generate" '+(!/^(?:OP|ST|EB|PRB|P-)/.test(t.leaderFilter)?'disabled':'')+'>Generate experimental deck for selected Leader</button>'+
      '<label><input id="intelOwnedBuild" type="checkbox" '+(t.ownedOnlyBuild?'checked':'')+'> Use only available copies when generating</label><label><input id="intelStandardBuild" type="checkbox" '+(t.standardOnlyBuild?'checked':'')+'> Generate for screened Standard pool (2026–27)</label>';
  }
  function intelReferenceList(){
    const t=state.intel,ranked=intelRanked(),list=ranked.slice(0,t.display);
    const results=list.map(({ref,coverage,cost,unpriced})=>{
      const leader=baseCatalogCard(ref.leaderId);
      return '<article class="intel-source-card"><img class="preview-trigger" data-card-preview="'+escapeHtml(ref.leaderId)+'" data-action="card-detail" data-id="'+escapeHtml(ref.leaderId)+'" loading="lazy" src="'+escapeHtml(leader?.image||imageUrl(ref.leaderId))+'" alt="">'+
        '<div class="intel-source-info"><strong>'+escapeHtml(leader?.name||ref.name||ref.leaderId)+'</strong>'+
        '<small>'+escapeHtml(ref.leaderId)+' · '+escapeHtml(ref.event||ref.source)+'</small>'+
        '<small>'+escapeHtml(ref.eventDate?friendlyDate(ref.eventDate):'Date unknown')+
        (ref.placing?' · Place #'+ref.placing:'')+' · '+escapeHtml((ref.formats||[ref.format]).join(', '))+' · '+(ref.appearances?.length||1)+' source appearance(s)</small>'+
        '<div class="intel-progress" role="meter" aria-valuenow="'+coverage.coverage+'" aria-valuemin="0" aria-valuemax="100"><span style="width:'+coverage.coverage+'%"></span></div>'+
        '<small>'+coverage.ownedCopies+'/50 main cards available · '+escapeHtml(intelShortageLabel(coverage))+'</small><small>'+((unpriced&&unpriced===50-coverage.ownedCopies+(coverage.leaderOwned?0:1))?'Cost unavailable':(unpriced?'Partial €':'Estimated €')+cost.toFixed(2)+(unpriced?' · '+unpriced+' unpriced':'') )+'</small></div>'+
        '<button type="button" class="button btn-outline tiny" data-action="intel-open" data-id="'+escapeHtml(ref.id)+'">Analyze</button></article>';
    }).join('');
    return '<section class="panel intel-sources"><div class="section-heading"><h2>Deck reference library</h2><span class="hint">'+ranked.length+' matching lists</span></div>'+
      '<form data-form="intel-leader-search" class="toolbar"><label>Find any Leader<input class="field" name="leaderQuery" value="'+escapeHtml(t.leaderQuery)+'" placeholder="Name, ID or color"></label><button class="button btn-outline small" type="submit">Search Leaders</button></form><div class="toolbar"><label>Leader <select class="select" id="intelLeaderFilter">'+
        '<option value="owned" '+(t.leaderFilter==='owned'?'selected':'')+'>Leaders available</option>'+ 
        '<option value="missing-leader" '+(t.leaderFilter==='missing-leader'?'selected':'')+'>Leader unavailable (near buildable)</option>'+
        '<option value="all" '+(t.leaderFilter==='all'?'selected':'')+'>All Leaders</option>'+
        intelLeaders().map(c=>'<option value="'+escapeHtml(c.id)+'" '+(t.leaderFilter===c.id?'selected':'')+'>'+escapeHtml(c.name)+' · '+escapeHtml(c.id)+' · '+escapeHtml(c.colors||'')+'</option>').join('')+
        '</select></label>'+
        '<label>Missing available copies (incl. Leader) <select class="select" id="intelMissingFilter">'+
        [0,5,10,25,99].map(n=>'<option value="'+n+'" '+(t.maxMissing===n?'selected':'')+'>'+(n===99?'Any':n===0?'0 (fully available)':'Up to '+n)+'</option>').join('')+
        '</select></label>'+intelAdvancedControls(t)+'</div>'+
        '<p class="hint">'+(t.generatedAt?'Feed updated '+escapeHtml(friendlyDate(t.generatedAt))+'. ':'')+
        'Historical results, approved imports and saved complete decks. Format tags are source-reported. No win-rate or tournament legality guarantee.</p>'+
        (results?'<div class="intel-source-list">'+results+'</div>':
          empty('♠','No matching tournament lists','Change filters or choose a catalog Leader and generate an experimental draft.'))+
        (ranked.length>list.length?'<button class="button btn-ghost small" type="button" data-action="intel-more">Show more</button>':'')+
        (t.error?'<p class="intel-warning">Feed unavailable: '+escapeHtml(t.error)+'</p>':'')+'</section>';
  }
  function intelMissingHtml(ref){
    const I=engine(),inventory=planningInventory(),references=intelAllRefs(),missing=I.availability(ref,inventory).missing;
    if(!missing.length)return '<p class="intel-success">All selected main-deck copies are available after other reservations.</p>';
    const parts=missing.map(item=>{
      const original=baseCatalogCard(item.cardId);
      const candidates=I.alternatives(item.cardId,ref,{catalog:state.catalog,inventory,cap:3,references});
      return '<div class="intel-missing"><div class="intel-missing-head visual-card-cell">'+deckCardPreview(item.cardId)+'<div><strong>'+
        item.missing+'× '+escapeHtml(original?.name||item.cardId)+'</strong><small>'+escapeHtml(item.cardId)+' · Available '+item.owned+'/'+item.required+'</small></div></div>'+
        (candidates.length?candidates.map(x=>'<div class="intel-suggestion">'+deckCardPreview(x.cardId)+'<div><strong>'+escapeHtml(x.name)+'</strong>'+
          '<small>'+escapeHtml(x.cardId)+' · '+x.available+' owned copies free for this reference · '+x.score+'/100 fit · '+escapeHtml(x.confidence)+'</small>'+
          '<small>'+escapeHtml(x.why.slice(0,3).join(' · '))+'</small></div>'+
          '<button class="button btn-outline tiny" data-action="intel-swap" data-from="'+escapeHtml(item.cardId)+'" data-to="'+escapeHtml(x.cardId)+'" type="button" '+((state.intel.draft||ref).cards.some(c=>c.cardId===item.cardId)?'':'disabled title="Switch to Exact reference first"')+'>Try swap</button></div>').join(''):
          '<p class="hint">No legal-color alternative with spare owned copies found. This card may be essential.</p>')+'</div>';
    }).join('');
    return '<div class="intel-missing-list">'+parts+'</div>';
  }
  function intelDraftPanel(){
    const I=engine(),t=state.intel,ref=t.ref;
    if(!ref)return '<section class="panel intel-analysis">'+empty('♠','Choose a deck','Select a tournament list to see owned cards, missing copies and possible substitutions.')+'</section>';
    const exact=intelTotals(ref);
    const draft=t.draft||ref;
    const leaderNotice=!exact.counts.leaderOwned?'<div class="intel-warning visual-card-cell">'+deckCardPreview(ref.leaderId)+'<div><strong>Leader unavailable: '+escapeHtml(baseCatalogCard(ref.leaderId)?.name||ref.leaderId)+'</strong><p>'+escapeHtml(ref.leaderId)+' · '+escapeHtml(intelShortageLabel(exact.counts))+'. You can still save a virtual deck now and obtain a Leader or release its reservation later.</p></div></div>':'';
    const inventory=planningInventory(),status=I.guard(draft,state.catalog),draftCheck=I.guard(draft,state.catalog,false),available=I.availability(draft,inventory);
    const total=draft.cards.reduce((sum,c)=>sum+c.qty,0);
    const restrictionErrors=window.AdvancedIntel.restrictions(draft);if(ref.targetFormat==='standard'){const r=window.AdvancedIntel.rotation(draft,I.catalogMap(state.catalog));if(r.rotated.length||r.unknown.length)restrictionErrors.push('Standard block conflict or unknown: '+[...r.rotated,...r.unknown].join(', '));}draftCheck.errors=[...new Set([...draftCheck.errors,...restrictionErrors])];status.errors=[...new Set([...status.errors,...restrictionErrors])];
    const sourceLabel=ref.sourceType==='experimental'?'EXPERIMENTAL · heuristic, not tournament-tested':ref.sourceType==='tournament'?'Tournament reference':'Personal / approved reference (performance unverified)';
    const changes=t.changes||[];
    const reservedOverlap=draft.cards.filter(c=>reservedTotal(c.cardId)>0).length;
    const leader=baseCatalogCard(ref.leaderId);
    const referenceSource=ref.url?'<a href="'+escapeHtml(ref.url)+'" target="_blank" rel="noopener noreferrer">View source decklist</a>':'';
    const changeText=changes.length?'<div class="intel-changes"><h3>Proposed substitutions</h3>'+
      changes.map(x=>'<p><strong>'+x.qty+'× '+escapeHtml(x.from)+' → '+escapeHtml(x.to)+'</strong> · '+x.score+'/100 fit · '+escapeHtml(x.confidence||'Experimental')+
      '<br><small>'+escapeHtml((x.why||[]).join('; '))+'</small></p>').join('')+'</div>':'';
    const upgrades=I.upgradeIdeas(draft,{catalog:state.catalog,inventory,cap:5,references:intelAllRefs()});
    const upgradesHtml=upgrades.length?'<div class="intel-upgrades"><h3>Try a flex-slot experiment</h3>'+
      '<p class="hint">Heuristic ideas, not demonstrated tournament improvements. One owned card is substituted at a time.</p>'+
      upgrades.map(x=>'<div class="intel-suggestion">'+deckCardPreview(x.to)+'<div><strong>'+escapeHtml(baseCatalogCard(x.from)?.name||x.from)+' → '+escapeHtml(baseCatalogCard(x.to)?.name||x.to)+'</strong><small>'+escapeHtml(x.from)+' → '+escapeHtml(x.to)+'</small>'+
        '<small>'+x.score+'/100 similarity · '+escapeHtml(x.confidence)+'</small>'+
        '<small>'+escapeHtml(x.why.slice(0,2).join(' · '))+'</small></div>'+
        '<button class="button btn-outline tiny" type="button" data-action="intel-swap" data-from="'+escapeHtml(x.from)+'" data-to="'+escapeHtml(x.to)+'">Try swap</button></div>').join('')+'</div>':'';
    const summary='<div class="intel-summary"><span><strong>'+exact.counts.ownedCopies+'/'+exact.counts.needed+'</strong>reference available</span>'+
      '<span><strong>'+exact.counts.missingCopies+'</strong>missing copies</span>'+
      '<span><strong>'+available.ownedCopies+'/'+total+'</strong>preview available</span>'+
      '<span><strong>'+draftCheck.errors.length+'</strong>validation errors</span></div>';
    return '<section class="panel intel-analysis"><div class="overline">'+escapeHtml(sourceLabel)+'</div>'+
      '<div class="intel-heading"><div><h2>'+escapeHtml(leader?.name||ref.name)+'</h2>'+
      '<p class="hint">'+escapeHtml(ref.leaderId)+' · '+escapeHtml(ref.event||ref.source)+
      (ref.placing?' · Place #'+ref.placing:'')+' '+referenceSource+'</p></div>'+
      '<button class="button btn-ghost small" type="button" data-action="intel-clear">Close</button></div>'+summary+
      leaderNotice+(ref.explanation?'<p class="hint">'+escapeHtml(ref.explanation)+(ref.targetFormat==='standard'?' · Screened Standard pool (2026–27)':'')+'</p>':'')+(ref.appearances?.length?'<details><summary>'+ref.appearances.length+' source appearances</summary>'+ref.appearances.map(a=>'<p>'+escapeHtml(a.source||'')+' · '+escapeHtml(a.event||'')+' · '+escapeHtml(a.eventDate||'')+((a.url||'').startsWith('https://')?' <a href="'+escapeHtml(a.url)+'" target="_blank" rel="noopener noreferrer">Source</a>':'')+'</p>').join('')+'</details>':'')+
      '<div class="intel-actions"><button class="button btn-outline small" type="button" data-action="intel-exact">Exact reference</button>'+
      '<button class="button btn-primary small" type="button" data-action="intel-owned">Build from owned cards</button>'+
      '<button class="button btn-outline small" type="button" data-action="intel-experiment">Experimental owned build</button></div>'+
      '<h3>Current preview: '+escapeHtml(t.mode==='exact'?'Original reference':t.mode==='owned'?'Owned-card adaptation':t.mode==='experimental'?'Experimental adaptation':'Custom edited draft')+'</h3>'+
      '<p class="hint">Leader: '+escapeHtml(draft.leaderId)+' · Main deck '+total+'/50 · '+escapeHtml(ref.format==='unknown'?'Format not verified':ref.format)+
      '. No cards are removed from inventory.</p>'+
      (draftCheck.errors.length?'<div class="intel-error">'+draftCheck.errors.map(escapeHtml).join(' · ')+'</div>':'')+
      '<p class="intel-warning">'+escapeHtml(status.warnings.slice(-1)[0]||'Official legality requires separate verification')+'</p>'+
      (reservedOverlap?'<p class="intel-warning">Some cards are reserved in existing decks ('+reservedOverlap+' card IDs). Recommendations deduct reservations from other decks. Physical ownership is shown separately below.</p>':'')+
      completionHtml(draft,false)+
      '<div class="intel-draft-actions"><button class="button btn-primary small" data-action="intel-save" type="button" '+(total>50||draftCheck.errors.length?'disabled':'')+'>'+(total===50?'Save as new deck':'Save as draft ('+total+'/50)')+'</button>'+
      '<button class="button btn-outline small" data-action="intel-export" type="button" '+(total!==50||status.errors.length?'disabled':'')+'>Export OPTCGSim</button>'+
      '<button class="button btn-ghost small" data-action="intel-reset-preview" type="button">Reset preview</button></div>'+
      changeText+
      '<h3>Reference: missing selected cards & alternatives</h3>'+intelMissingHtml(ref)+
      '<h3>Other potential upgrades</h3>'+upgradesHtml+
      '<details class="intel-full-list"><summary>Show '+total+'-card preview list</summary><div class="intel-list">'+
      draft.cards.slice().sort((a,b)=>a.cardId.localeCompare(b.cardId)).map(x=>{
        const card=baseCatalogCard(x.cardId);
        const have=I.ownedMap(inventory).get(x.cardId)||0;
        return '<div><div class="visual-card-cell">'+deckCardPreview(x.cardId)+'<span>'+x.qty+'× '+escapeHtml(card?.name||x.cardId)+' <small>'+escapeHtml(x.cardId)+'</small></span></div><small>'+Math.min(x.qty,have)+'/'+x.qty+' available</small></div>';
      }).join('')+'</div></details>'+
      '</section>';
  }
  function intelligenceView(){
    const t=state.intel;
    return pageHeading('DECK INTELLIGENCE','Deck Recommender',
      'Compare sourced tournament builds against your owned cards, replace missing copies and experiment with transparent suggestions.')+
      '<div class="intel-layout">'+intelReferenceList()+intelDraftPanel()+'</div>'+
      '<section class="panel intel-import"><h2>Import a reference deck</h2>'+
      '<p class="hint">Paste an OPTCGSim / Limitless text list (Leader + exactly 50 main-deck cards). A manually imported list is not labeled tournament-proven, even when you enter a link.</p>'+
      '<form data-form="intel-import"><div class="form-fields">'+
      '<label>Deck title<input class="field" name="name" maxlength="100" placeholder="My reference build"></label>'+
      '<p class="hint">Browse <a href="https://onepiecetopdecks.com/" target="_blank" rel="noopener noreferrer">One Piece Top Decks</a>, <a href="https://egmanevents.com/one-piece" target="_blank" rel="noopener noreferrer">Egman Events</a>, <a href="https://www.optcg.one/" target="_blank" rel="noopener noreferrer">OPTCG.ONE</a> or <a href="https://gumgum.gg/" target="_blank" rel="noopener noreferrer">GumGum</a> and paste a list you are permitted to use. Imported references remain in this session unless explicitly saved as a deck.</p>'+
      '<label>Source URL (optional)<input class="field" name="sourceUrl" type="url" placeholder="https://..."></label>'+
      '<label>Decklist<textarea name="list" rows="6" required placeholder="1xOP05-002&#10;4xOP05-015&#10;... (50 main-deck cards)"></textarea></label>'+
      '<button class="button btn-primary" type="submit">Analyze imported deck</button></div></form>'+
      '<p class="hint">Cards and storage data remain in your shared Supabase collection. This recommender only reads quantities until you explicitly save a new virtual deck.</p></section>';
  }

  function inventoryTable(entries, compact=false) {
    const all=entries.length>0&&entries.every(e=>state.bulkInventoryIds.has(e.id));
    return `<div class="table-wrap"><table class="data-table"><thead><tr>${compact?'':`<th><input type="checkbox" data-select-inventory-all aria-label="Select all filtered inventory records" ${all?'checked':''}></th>`}<th>Card</th><th>Location / position</th><th>Copies</th>${compact?'':'<th>Actions</th>'}</tr></thead><tbody>${entries.map(e=>`<tr>${compact?'':`<td><input type="checkbox" data-select-inventory="${escapeHtml(e.id)}" aria-label="Select ${escapeHtml(e.cardId)} in ${escapeHtml(locationById(e.locationId)?.name||'Unsorted')}" ${state.bulkInventoryIds.has(e.id)?'checked':''}></td>`}<td><div class="card-cell">${miniImg(e.cardId)}<div><strong>${escapeHtml(e.name)}</strong><small>${escapeHtml(e.cardId)} · ${escapeHtml(e.rarity||'Card')}${reservedTotal(e.cardId)?` · Reserved ${reservedTotal(e.cardId)} across decks`:''}</small></div></div></td><td>${pill(e.locationId)}${e.slot?`<div class="hint">${escapeHtml(e.slot)}</div>`:''}</td><td>${compact?`<strong>${fmt(e.qty)}</strong>`:`<div class="quantity-ctrl"><button aria-label="Remove one copy" data-action="minus" data-id="${escapeHtml(e.id)}" type="button">−</button><strong>${fmt(e.qty)}</strong><button aria-label="Add one copy" data-action="plus" data-id="${escapeHtml(e.id)}" type="button">＋</button></div>`}</td>${compact?'':`<td><button class="button btn-outline tiny" data-action="edit-entry" data-id="${escapeHtml(e.id)}" type="button">Edit</button></td>`}</tr>`).join('')}</tbody></table></div>`;
  }
  function inventoryResultsHtml(){
    const entries=inventoryFilteredRecords();
    return '<div class="catalog-info"><span>'+fmt(entries.length)+' records · '+
      fmt(entries.reduce((n,e)=>n+e.qty,0))+' copies</span>'+
      '<span>Tap Edit to move a card or update its binder position.</span></div>'+
      bulkSelectionTools('inventory')+
      (entries.length?inventoryTable(entries):empty('▤',state.data.entries.length?'No results':'Your inventory is empty',
      state.data.entries.length?'Try a different search or storage location.':'Search the catalog or import an OPTCGSim decklist.',
      '<button class="button btn-primary" data-view="catalog">Browse cards</button>'));
  }
  function paintInventory(){
    if(state.view!=='inventory')return;
    const target=document.querySelector('#inventoryResults');
    if(target)target.innerHTML=inventoryResultsHtml();
  }
  function inventoryView() {
    return pageHeading('WHAT YOU OWN','My inventory','Every physical copy stays in its numbered box; deck reservations are shown as virtual claims.',
      '<div class="actions"><button class="button btn-primary" type="button" data-view="scan">◎ Scan card</button><button class="button btn-outline" type="button" data-action="open-custom">＋ Add card</button></div>')+
      '<div class="toolbar"><label class="search-box"><span>⌕</span><input id="inventorySearch" type="search" placeholder="Find a card, position or note" value="'+escapeHtml(state.inventoryQuery)+'" aria-label="Search inventory" /></label>'+
      '<select id="inventoryLocation" class="select" aria-label="Filter by location"><option value="all">All locations</option>'+locationOptions(state.inventoryLocation)+'</select>'+
      '<button class="button btn-outline" data-action="open-bulk" type="button">↑ Import list</button>'+
      '<button class="button btn-outline" data-action="import-inventory-csv" type="button">↑ Import CSV</button>'+
      '<button class="button btn-outline" data-action="export-inventory-csv" type="button">↓ Export CSV</button></div>'+
      '<div id="inventoryResults">'+inventoryResultsHtml()+'</div>';
  }
  function locationsView() {
    const types={Binder:'▦',Box:'▣',Deck:'♠',Shelf:'▤',Other:'✦'};
    return pageHeading('KEEP IT ORGANIZED','Storage locations','Use numbered boxes to organize your cards. Cards always stay in their physical box, even when reserved in a deck.',`<div class="actions"><button class="button btn-primary" data-action="add-numbered-box" type="button">＋ Next numbered box</button><button class="button btn-outline" data-action="add-location" type="button">Other location</button></div>`)+
    `<div class="location-cards">${state.data.locations.map(l=>`<article class="location-card"><div class="storage-icon">${types[l.kind]||types.Other}</div><h3>${escapeHtml(l.name)}</h3><div class="location-caption">${escapeHtml(l.note||'No description yet.')}</div><div class="location-count">${fmt(entryCounts(l.id))} <span class="muted" style="font:12px system-ui">copies</span></div><div class="actions"><button class="button btn-outline tiny" data-action="filter-location" data-id="${escapeHtml(l.id)}">View cards</button><button class="button btn-outline tiny" data-action="organize-location" data-id="${escapeHtml(l.id)}">Organize</button><button class="button btn-ghost tiny" data-action="edit-location" data-id="${escapeHtml(l.id)}">Edit</button>${l.id!==DEFAULT_LOCATION_ID?`<button class="button btn-danger tiny" data-action="remove-location" data-id="${escapeHtml(l.id)}">Delete</button>`:''}</div></article>`).join('')}</div><p class="help-note">Tip: Box numbers are automatically assigned when you press Next numbered box. Previous binder/slot information is preserved during upgrades.</p>`;
  }


  // Vault Box Organizer only reads inventory snapshots. Checkmarks, sort order and
  // suggested positions live in memory and never call persist() or Supabase.
  function vaultBox(){
    const boxes=state.data.locations;
    const selected=boxes.find(l=>l.id===state.vaultBoxId)||
      boxes.find(l=>l.id!==DEFAULT_LOCATION_ID)||boxes[0]||null;
    return selected;
  }
  function vaultPlan(){
    const box=vaultBox();
    if(!box||!window.VaultBoxOrganizer)return {sections:[],rows:[],count:0,copies:0,unknownCost:0};
    const entries=state.data.entries.filter(e=>e.locationId===box.id);
    return window.VaultBoxOrganizer.buildPlan(entries,state.catalog,{
      sort:state.vaultSort,group:state.vaultGroup,
      descending:state.vaultDescending,variants:state.catalogVariants
    });
  }
  function vaultPlanHtml(){
    const plan=vaultPlan(),box=vaultBox();
    const done=plan.rows.filter(x=>state.vaultChecked.has(x.id)).length;
    const maxRows=state.vaultPageSize;
    let shown=0;
    const sections=plan.sections.map(section=>{
      if(shown>=maxRows)return '';
      const slice=section.rows.slice(0,maxRows-shown);
      shown+=slice.length;
      return `<section class="vault-section"><header><span class="vault-section-key">${section.id}</span>
        <div><h3>${escapeHtml(section.label)}</h3><small>${fmt(section.copies)} physical copies · ${section.rows.length} inventory records</small></div></header>
        <div class="vault-rows">${slice.map(item=>
          `<label class="vault-row ${state.vaultChecked.has(item.id)?'is-sorted':''}">
             <input type="checkbox" data-vault-mark="${escapeHtml(item.id)}" ${state.vaultChecked.has(item.id)?'checked':''} aria-label="Physically sorted ${escapeHtml(item.cardId)}">
             <span class="vault-position">${escapeHtml(item.position)}</span>
             <span class="vault-art"><img data-vault-art loading="lazy" decoding="async" src="${escapeHtml(item.image||(item.cardId===item.baseId?imageUrl(item.baseId):''))}" alt="Artwork preview for ${escapeHtml(item.name)}" ${item.image||(item.cardId===item.baseId?imageUrl(item.baseId):'')?'':'hidden'}><span class="vault-art-placeholder" ${item.image||(item.cardId===item.baseId?imageUrl(item.baseId):'')?'hidden':''}>No art</span></span>
             <span class="vault-card-info"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.cardId)} · ${item.cost===null?'DON!! cost unknown':'DON!! '+item.cost} · ${escapeHtml(item.color)}</small>
             <small>Existing position: ${escapeHtml(item.slot||'Not assigned')}</small>
             ${item.artStatus==='representative'?'<small class="vault-art-note">Base art shown — exact printing not verified</small>':''}</span>
             <span class="vault-qty">×${fmt(item.qty)}</span>
           </label>`).join('')}</div></section>`;
    }).join('');
    return `<div class="vault-print-area" id="vaultPrintArea">
      <div class="vault-print-heading"><h2>${escapeHtml(box?.name||'Selected box')} — Sorting guide</h2>
      <p>${fmt(plan.copies)} physical copies in ${fmt(plan.count)} records · ${fmt(plan.sections.length)} suggested sections</p>
      <p>These are suggested positions only. No saved card positions have been changed.</p></div>
      <div class="vault-progress" role="status"><strong id="vaultSortedCount">${fmt(done)} / ${fmt(plan.count)} records checked</strong>
        <span>Check a row after physically placing its cards. Checks are temporary on this device.</span></div>
      ${sections || '<div class="empty"><h3>This box has no inventory records</h3><p>Choose another box, or scan cards into this location first.</p></div>'}
      ${plan.count>maxRows?`<div class="vault-more"><p>Showing ${fmt(Math.min(maxRows,plan.count))} of ${fmt(plan.count)} records. The CSV includes all records.</p><button class="button btn-outline" type="button" data-action="vault-more">Show next 60 records</button></div>`:''}
    </div>`;
  }
  function paintVaultPlan(){
    if(state.view!=='vault')return;
    const target=document.querySelector('#vaultPlan');
    if(target)target.innerHTML=vaultPlanHtml();
  }
  function vaultView(){
    const box=vaultBox();
    const choices=window.VaultBoxOrganizer?.SORTS||[];
    const groups=window.VaultBoxOrganizer?.GROUPS||[];
    const select=(options,current)=>options.map(([value,name])=>'<option value="'+escapeHtml(value)+'" '+(value===current?'selected':'')+'>'+escapeHtml(name)+'</option>').join('');
    return pageHeading('PHYSICAL ORGANIZATION','Vault — Box Organizer',
        'Sort your physical boxes by card code, name, DON!! cost and more. Build a plan without changing stored inventory.',
        '<div class="actions"><button type="button" class="button btn-outline" data-view="locations">See all boxes</button></div>')+
      '<section class="panel vault-guide"><div><div class="overline">BOX ORGANIZATION</div><h2>Plan the order of your cards</h2>'+
      '<p class="hint">Each sorting category gets its own section, regardless of how many cards it contains. DON!! Cost 0, Cost 1 and Cost 2 will never be mixed. Only after physically moving cards should you manually update saved positions in Inventory.</p></div>'+
      '<div class="vault-summary"><strong>'+fmt(state.data.entries.filter(e=>e.locationId===box?.id).reduce((n,e)=>n+e.qty,0))+'</strong><span>copies in '+escapeHtml(box?.name||'this box')+'</span></div></section>'+
      '<section class="panel vault-controls"><div class="vault-control-grid">'+
      '<label>Physical box<select class="select" id="vaultBox">'+state.data.locations.map(l=>'<option value="'+escapeHtml(l.id)+'" '+(l.id===box?.id?'selected':'')+'>'+escapeHtml(l.name)+'</option>').join('')+'</select></label>'+
      '<label>Sort cards by<select class="select" id="vaultSort">'+select(choices,state.vaultSort)+'</select></label>'+
      '<label>Separate into sections by<select class="select" id="vaultGroup">'+select(groups,state.vaultGroup)+'</select></label>'+
      
      '</div><div class="vault-control-bottom"><label><input id="vaultDescending" type="checkbox" '+(state.vaultDescending?'checked':'')+'> Reverse selected sort order</label>'+
      '<div class="actions"><button class="button btn-outline small" data-action="vault-export" type="button">↓ Download CSV sorting plan</button>'+
      '<button class="button btn-outline small" data-action="vault-copy" type="button">Copy codes & positions</button>'+
      '<button class="button btn-primary small" data-action="vault-pdf" type="button">↓ PDF dividers & labels</button>'+
      '<button class="button btn-outline small" data-action="vault-print" type="button">Print sorting guide</button></div></div></section>'+
      '<div id="vaultPlan">'+vaultPlanHtml()+'</div>'+
      '<details class="panel vault-pricing"><summary>Cardmarket price analytics</summary>'+
      '<p class="hint">See read-only estimates and daily history in <button class="text-button" type="button" data-view="pricing">Cardmarket prices</button>. Unknown or ambiguous printings remain unpriced.</p></details>';
  }


  // PDF generation uses only a read-only sorting-plan snapshot in memory.
  let vaultPdfUrl='',vaultPdfBusy=false,vaultPdfToken=0;
  function releaseVaultPdf(){
    vaultPdfToken++; // prevent a previously started PDF from populating a new dialog
    if(vaultPdfUrl){URL.revokeObjectURL(vaultPdfUrl);vaultPdfUrl='';}
  }
  function vaultPdfDialog(){
    const plan=vaultPlan(),box=vaultBox();
    if(!box||!plan.count){toast('Choose a box containing cards first.',true);return;}
    if(!window.VaultPrintPack){toast('PDF export module unavailable. Reload the latest app.',true);return;}
    releaseVaultPdf();
    const sections='<option value="all">Entire box ('+fmt(plan.sections.length)+' sections)</option>'+
      plan.sections.map(s=>'<option value="'+escapeHtml(s.id)+'">'+escapeHtml(s.id+' - '+s.label)+' ('+fmt(s.copies)+' copies)</option>').join('');
    modal('<h2>Printable box divider pack</h2><p class="subhead">Generate clean text-only A4 dividers and labels, plus optional illustrated sorting sheets. Print at 100% (actual size), not Fit to Page.</p>'+
      '<div class="vault-pdf-grid">'+
      '<label>Include in PDF<select class="select" id="vaultPdfFormat">'+
      '<option value="full">Complete pack: dividers + labels + sorting list</option>'+
      '<option value="dividers">Cut-out divider cards only</option>'+
      '<option value="labels">Small insert labels only</option>'+
      '<option value="sheets">Detailed sorting sheets only</option></select></label>'+
      '<label>Sections<select class="select" id="vaultPdfSection">'+sections+'</select></label>'+
      '<label>Divider size<select class="select" id="vaultPdfStyle"><option value="small">Standard (78 × 98 mm)</option><option value="large">Large (88 × 112 mm)</option></select></label>'+
      '<label>Paper orientation<select class="select" id="vaultPdfOrientation"><option value="portrait">A4 portrait</option><option value="landscape">A4 landscape</option></select></label>'+
      '</div><div class="vault-pdf-toggles">'+
      '<label><input id="vaultPdfImages" type="checkbox" checked> Card pictures on sorting sheets only</label>'+
      '<label><input id="vaultPdfQuantities" type="checkbox" checked> Quantities on sorting sheets only</label>'+

      '<label><input id="vaultPdfCutlines" type="checkbox" checked> Dashed cutting outlines</label>'+
      '</div><p class="hint">Divider sizes are in millimetres. Check your physical box before cutting; printers may scale pages unless you select 100%. Printed dividers and insert labels contain only a section code and sorting category. Artwork appears on detailed sorting sheets only.</p>'+
      '<div class="vault-pdf-result"><p id="vaultPdfProgress" role="status">Choose options, then generate the PDF.</p>'+
      '<div class="actions"><a id="vaultPdfDownload" class="button btn-primary" hidden>Download PDF</a>'+
      '<a id="vaultPdfOpen" class="button btn-outline" target="_blank" rel="noopener" hidden>Open PDF on iPhone</a></div></div>'+
      '<div class="modal-actions"><button class="button btn-ghost" data-action="close-modal" type="button">Close</button>'+
      '<button class="button btn-primary" id="vaultPdfCreate" data-action="vault-pdf-create" type="button">Generate A4 PDF</button></div>',true);
  }
  async function createVaultPdf(){
    if(vaultPdfBusy)return;
    const plan=vaultPlan(),box=vaultBox();
    if(!window.VaultPrintPack||!plan.count||!box){toast('Box sorting plan unavailable.',true);return;}
    const get=id=>document.getElementById(id);
    const opts={
      format:get('vaultPdfFormat')?.value,
      section:get('vaultPdfSection')?.value,
      style:get('vaultPdfStyle')?.value,
      orientation:get('vaultPdfOrientation')?.value,
      images:Boolean(get('vaultPdfImages')?.checked),
      quantities:Boolean(get('vaultPdfQuantities')?.checked),
      cutlines:Boolean(get('vaultPdfCutlines')?.checked)
    };
    const status=get('vaultPdfProgress'),button=get('vaultPdfCreate');
    vaultPdfBusy=true;if(button)button.disabled=true;
    releaseVaultPdf();
    const request=vaultPdfToken;
    for(const id of ['vaultPdfDownload','vaultPdfOpen']){const link=get(id);if(link)link.hidden=true;}
    if(status)status.textContent='Preparing PDF pages…';
    try{
      const result=await window.VaultPrintPack.createPdf(plan,box.name,opts,progress=>{
        const target=document.getElementById('vaultPdfProgress');
        if(!target||request!==vaultPdfToken)return;
        if(progress.stage==='art')target.textContent='Preparing artwork '+progress.done+'/'+progress.total+'…';
        if(progress.stage==='complete')target.textContent='Finishing PDF…';
      });
      if(request!==vaultPdfToken||!document.getElementById('vaultPdfDownload'))return; // dialog changed while generating
      vaultPdfUrl=URL.createObjectURL(result.blob);
      for(const id of ['vaultPdfDownload','vaultPdfOpen']){
        const link=get(id);if(!link)continue;
        link.href=vaultPdfUrl;link.hidden=false;
        if(id==='vaultPdfDownload')link.download=result.filename;
      }
      if(status)status.textContent=result.pages+' A4 pages ready · '+result.sections+' sections · '+(result.blob.size/1024/1024).toFixed(2)+' MB'+
        (result.artMissing?' · '+result.artMissing+' artworks unavailable (card codes remain visible)':'');
      toast('PDF generated. Use Download PDF or Open PDF on iPhone.');
    }catch(error){
      if(request!==vaultPdfToken)return;
      if(status)status.textContent='PDF creation failed: '+(error.message||String(error));
      toast('PDF creation failed: '+(error.message||String(error)),true);
    }finally{
      vaultPdfBusy=false;
      if(button)button.disabled=false;
    }
  }

  function modal(body,wide=false) { hideCardHover(); modalLayer.innerHTML=`<div class="modal-overlay" id="modalOverlay"><section class="modal ${wide?'modal-wide':''}" role="dialog" aria-modal="true" aria-label="Collection dialog"><button type="button" class="modal-close" data-action="close-modal" aria-label="Close dialog">×</button>${body}</section></div>`; const focus=modalLayer.querySelector('input:not([type=hidden]),textarea,select'); if (focus&&window.matchMedia?.('(pointer:fine)').matches)focus.focus({preventScroll:true}); }
  const closeModal=()=>{releaseDeckImage();releaseVaultPdf();modalLayer.innerHTML='';};

  // Read-only card detail shared by catalog, inventory and deck builder.
  function openCardDetail(cardId){
    const printingId=safeId(cardId),id=baseCardId(printingId),card=baseCatalogCard(id),printing=exactPrinting(printingId);
    const rows=state.data.entries.filter(e=>baseCardId(e.cardId)===id);
    const owned=rows.reduce((sum,e)=>sum+e.qty,0),reserved=reservedTotal(id);
    const deck=selectedDeck(),included=deck?.cards.find(e=>e.cardId===id)?.qty||0;
    const name=card?.name||rows[0]?.name||id, art=exactArt(printingId);
    const versions=variantOptions(id),exactOwned=rows.filter(e=>safeId(e.cardId).toUpperCase()===printingId.toUpperCase()).reduce((sum,e)=>sum+e.qty,0);
    const picker=versions.length>1?'<div class="card-printing-choices"><h3>Artwork / printing</h3><div class="card-printing-grid">'+versions.map(v=>{const qty=rows.filter(e=>safeId(e.cardId).toUpperCase()===v.id.toUpperCase()).reduce((n,e)=>n+e.qty,0);return '<button type="button" class="card-printing-choice" data-action="card-detail" data-id="'+escapeHtml(v.id)+'" aria-pressed="'+String(v.id.toUpperCase()===printingId.toUpperCase())+'"><img loading="lazy" src="'+escapeHtml(exactArt(v.id))+'" alt=""><strong>'+escapeHtml(v.id)+'</strong><small>'+escapeHtml(v.set||'')+' · '+escapeHtml(v.rarity||'Printing')+'</small><small>'+fmt(qty)+' owned</small></button>';}).join('')+'</div></div>':'';
    const props=card?[
      ['Type',card.category],['Colors',card.colors],['Cost',card.cost??'—'],
      ['Power',card.power??'—'],['Counter',card.counter??'—'],
      ['Attribute',card.attributes.join(' / ')],['Crew / traits',card.types.join(' / ')]
    ]:[];
    const meta=props.map(pair=>'<div><dt>'+escapeHtml(pair[0])+'</dt><dd>'+escapeHtml(pair[1]||'—')+'</dd></div>').join('');
    const locations=rows.length?rows.map(row=>
      '<div><strong>'+escapeHtml(locationById(row.locationId)?.name||'Unsorted')+'</strong>'+
      '<small>'+escapeHtml(row.cardId)+(row.slot?' · '+escapeHtml(row.slot):'')+'</small>'+
      '<span>'+fmt(row.qty)+'×</span></div>').join(''):'<p class="hint">Not in your physical inventory.</p>';
    const deckAction=deck?'<button class="button btn-primary small" type="button" data-action="detail-add-deck" data-id="'+escapeHtml(id)+'"'+
      (card?.category!=='Leader'&&included>=4?' disabled':'')+'>'+
      (card?.category==='Leader'?'Set as Leader':'＋ Add to deck ('+included+'/4)')+'</button>':'';
    modal('<div class="card-detail"><div class="card-detail-art"><img loading="lazy" src="'+escapeHtml(art)+'" alt="Artwork for '+escapeHtml(name)+'"></div>'+
      '<div class="card-detail-info"><div class="overline">CARD DETAILS · '+escapeHtml(printingId)+'</div><h2>'+escapeHtml(name)+'</h2><p class="hint">'+escapeHtml(printing?.rarity||'Printing not in catalog')+' · '+escapeHtml(printing?.set||'')+' · '+fmt(exactOwned)+' copies of this printing</p>'+
      '<div class="card-detail-totals"><span><strong>'+fmt(owned)+'×</strong> family owned</span><span><strong>'+fmt(reserved)+'×</strong> reserved</span><span><strong>'+fmt(Math.max(0,owned-reserved))+'×</strong> free</span></div>'+
      picker+(meta?'<dl class="card-detail-metadata">'+meta+'</dl>':'')+
      (card?.effect?'<div class="card-detail-effect"><strong>Effect</strong><p>'+escapeHtml(card.effect)+'</p></div>':'')+
      (card?.trigger?'<div class="card-detail-effect"><strong>Trigger</strong><p>'+escapeHtml(card.trigger)+'</p></div>':'')+
      '<h3>Physical storage</h3><div class="card-detail-locations">'+locations+'</div>'+
      '<div class="card-detail-actions">'+deckAction+
      '<button type="button" class="button btn-outline small" data-action="detail-add-copy" data-id="'+escapeHtml(printingId)+'">＋ Add copies</button>'+
      '<button type="button" class="button btn-outline small" data-action="detail-show-inventory" data-id="'+escapeHtml(id)+'">View / move copies</button></div></div></div>',true);
  }
  let hoverCardEl=null;
  function hideCardHover(){if(hoverCardEl)hoverCardEl.hidden=true;}
  function positionCardHover(x,y){
    if(!hoverCardEl)return;
    hoverCardEl.style.left=Math.max(8,Math.min(window.innerWidth-290,x+18))+'px';
    hoverCardEl.style.top=Math.max(8,Math.min(window.innerHeight-440,y+16))+'px';
  }
  function showCardHover(id,x,y){
    if(!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches||modalLayer.childElementCount)return;
    const c=exactPrinting(id),img=exactArt(id);
    if(!hoverCardEl){hoverCardEl=document.createElement('div');hoverCardEl.className='card-hover-preview';hoverCardEl.setAttribute('aria-hidden','true');document.body.appendChild(hoverCardEl);}
    if(hoverCardEl.dataset.card!==id){
      hoverCardEl.innerHTML='<img src="'+escapeHtml(img)+'" alt=""><div><strong>'+escapeHtml(c?.name||id)+'</strong><small>'+escapeHtml(id)+' · Click for details</small></div>';
      hoverCardEl.dataset.card=id;
    }
    hoverCardEl.hidden=false;positionCardHover(x,y);
  }
  document.addEventListener('pointerover',e=>{
    if(e.pointerType!=='mouse')return;
    const target=e.target.closest?.('[data-card-preview]');
    if(target)showCardHover(target.dataset.cardPreview,e.clientX,e.clientY);
  });
  document.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'&&hoverCardEl&&!hoverCardEl.hidden)positionCardHover(e.clientX,e.clientY);
  });
  document.addEventListener('pointerout',e=>{
    const target=e.target.closest?.('[data-card-preview]');
    if(target&&!target.contains(e.relatedTarget))hideCardHover();
  });
  document.addEventListener('scroll',hideCardHover,true);
  document.addEventListener('keydown',e=>{
    if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('[data-card-preview]')){
      e.preventDefault();openCardDetail(e.target.dataset.cardPreview);
    }
  });

  function openAdd(card) {
    const existing = card || {};
    modal(`<h2>Add to collection</h2><p class="subhead">Save copies of a card and the precise place you keep them.</p><form data-form="add-entry"><div class="form-fields"><label>Card ID<input class="field" name="cardId" maxlength="40" required placeholder="OP05-002" value="${escapeHtml(existing.id||'')}" /></label><label>Card name<input class="field" name="name" maxlength="150" required placeholder="Character name" value="${escapeHtml(existing.name||'')}" /></label><div class="quick-stats">${badgeColor(existing.rarity||'Manual entry')} ${escapeHtml(existing.colors||'')}</div><label>Number of copies<input class="field" name="qty" type="number" min="1" max="${MAX_QTY}" value="1" required /></label><label>Storage location<select class="select" name="locationId">${locationOptions('unsorted')}</select></label><label>Exact position (optional)<input class="field" name="slot" maxlength="100" placeholder="Page 2 / Pocket 7 or Row B" /></label><label>Notes (optional)<textarea name="note" maxlength="1000" placeholder="Condition, language, sleeves, etc."></textarea></label><input name="rarity" type="hidden" value="${escapeHtml(existing.rarity||'')}" /><input name="colors" type="hidden" value="${escapeHtml(existing.colors||'')}" /></div><div class="modal-actions"><button class="button btn-ghost" type="button" data-action="close-modal">Cancel</button><button class="button btn-primary" type="submit">Save cards</button></div></form>`);
  }
  function openEdit(entry) {
    modal(`<h2>Edit stored card</h2><p class="subhead">${escapeHtml(entry.name)} · ${escapeHtml(entry.cardId)}</p><form data-form="edit-entry" data-id="${escapeHtml(entry.id)}"><div class="form-fields"><label>Number of copies<input class="field" name="qty" type="number" min="1" max="${MAX_QTY}" value="${entry.qty}" required /></label><label>Storage location<select class="select" name="locationId">${locationOptions(entry.locationId)}</select></label><label>Exact position<input class="field" name="slot" maxlength="100" value="${escapeHtml(entry.slot||'')}" placeholder="Binder page / pocket" /></label><label>Card name<input class="field" name="name" maxlength="150" required value="${escapeHtml(entry.name)}" /></label><label>Notes<textarea name="note" maxlength="1000">${escapeHtml(entry.note)}</textarea></label></div><div class="modal-actions" style="justify-content:space-between"><button class="button btn-danger" data-action="delete-entry" data-id="${escapeHtml(entry.id)}" type="button">Delete record</button><div class="actions"><button class="button btn-ghost" data-action="close-modal" type="button">Cancel</button><button class="button btn-primary" type="submit">Save changes</button></div></div></form>`);
  }
  function openLocation(loc) {
    const item=loc||{id:'',name:'',kind:'Binder',note:''};
    modal(`<h2>${loc?'Edit location':'Create storage location'}</h2><p class="subhead">Use a recognizable name so you can quickly find the physical cards.</p><form data-form="location" data-id="${escapeHtml(item.id)}"><div class="form-fields"><label>Location name<input class="field" name="name" maxlength="100" required placeholder="Binder A · Blue" value="${escapeHtml(item.name)}" /></label><label>Type<select class="select" name="kind">${['Binder','Box','Deck','Shelf','Other'].map(k=>`<option value="${k}" ${k===item.kind?'selected':''}>${k}</option>`).join('')}</select></label><label>Notes<textarea name="note" maxlength="500" placeholder="Where this is stored; what is inside">${escapeHtml(item.note)}</textarea></label></div><div class="modal-actions"><button class="button btn-ghost" type="button" data-action="close-modal">Cancel</button><button class="button btn-primary" type="submit">Save location</button></div></form>`);
  }
  function openBulk() {
    modal(`<h2>Import OPTCGSim decklist</h2><p class="subhead">Paste one card per line. Quantities will be added to your existing inventory.</p><form data-form="bulk"><div class="form-fields"><label>Card list<textarea name="list" required rows="9" placeholder="1xOP05-002&#10;4xOP05-015&#10;4xST21-002"></textarea></label><label>Save into<select class="select" name="locationId">${locationOptions('unsorted')}</select></label><label>Optional position / label<input class="field" name="slot" maxlength="100" placeholder="Deck: Belo Betty" /></label></div><p class="help-note">Supports 4xOP05-015, 4 OP05-015 and OP05-015. Cards absent from the downloaded catalog are saved by their IDs; you can edit their names afterward.</p><div class="modal-actions"><button class="button btn-ghost" type="button" data-action="close-modal">Cancel</button><button class="button btn-primary" type="submit">Import cards</button></div></form>`);
  }
  function openRestore() {
    modal(`<h2>Restore collection backup</h2><p class="subhead">Select a JSON file previously exported from Grand Line Vault.</p><div class="form-fields"><label>Backup file<input class="file-input" id="restoreFile" type="file" accept="application/json,.json"/></label></div><p class="help-note"><strong>Warning:</strong> Restoring replaces your current inventory and storage locations. Export a backup first if you want to keep them.</p><div class="modal-actions"><button class="button btn-ghost" type="button" data-action="close-modal">Cancel</button><button class="button btn-primary" data-action="confirm-restore" type="button">Restore file</button></div>`);
  }

  function upsert(entry, renderAfter=true) {
    const key=e=>`${e.cardId}\u0000${e.locationId}\u0000${e.slot.toLowerCase()}`;
    const target=state.data.entries.find(e=>key(e)===key(entry) && e.id!==entry.id);
    if (target) {
      const total=target.qty+entry.qty;
      if(total>MAX_QTY) {toast('Too many copies in one record.',true); return false;}
      // Existing physical record names are authoritative. Adding more copies
      // must never silently replace a saved Zoro with another catalog name.
      target.qty=total; target.updatedAt=dateNow(); // Existing name stays exactly unchanged.
      state.data.entries=state.data.entries.filter(e=>e.id!==entry.id);
    } else {
      const idx=state.data.entries.findIndex(e=>e.id===entry.id);
      if (idx>=0) state.data.entries[idx]=entry; else state.data.entries.push(entry);
    }
    persist(); if(renderAfter)render(); return true;
  }
  function catalogCard(id) {return state.catalog.find(c=>c.id===baseCardId(id));}
  function addCopies(cardId, name, qty, locationId, slot='', note='',rarity='',colors='',renderAfter=true) {
    const c=catalogCard(cardId);
    return upsert({id:uid(),cardId,name:name || c?.name || cardId,qty,locationId,slot,note,rarity:rarity||c?.rarity||'',colors:colors||c?.colors||'',updatedAt:dateNow()},renderAfter);
  }
  function parseDecklist(raw) {
    const parsed=new Map(); const errors=[];
    const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(lines.length>1000) throw new Error('A maximum of 1,000 lines is supported.');
    for (let i=0;i<lines.length;i++) {
      const line=lines[i]; if (/^#|^\/\//.test(line)) continue;
      const m=line.match(/^(?:(\d+)\s*[xX×]?\s*)?((?:(?:OP|ST|EB|PRB)-?\d{1,3}-\d{2,4}|P-\d{2,4})(?:_p\d+)?)\s*$/i);
      if(!m){errors.push(`${i+1}: ${line.slice(0,55)}`);continue;}
      const id=safeId(m[2]);const count=Number(m[1]||1);
      if (!validId(id) || !qtyValue(count)) {errors.push(`${i+1}: invalid card/quantity`);continue;}
      parsed.set(id,(parsed.get(id)||0)+count);
      if(parsed.get(id)>MAX_QTY) errors.push(`${i+1}: too many copies of ${id}`);
    }
    return {parsed,errors};
  }

  function downloadText(name,body,mime='text/plain;charset=utf-8'){
    const blob=new Blob([body],{type:mime});const href=URL.createObjectURL(blob);const a=document.createElement('a');a.href=href;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(href),3000);
  }
  function exportInventoryCsv(){
    const esc=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
    const rows=['card_id,qty,box,name',...state.data.entries.map(e=>[e.cardId,e.qty,locationById(e.locationId)?.name||'Unsorted',e.name].map(esc).join(','))];
    downloadText(`grand-line-vault-inventory-${dateNow().slice(0,10)}.csv`,rows.join('\n')+'\n','text/csv;charset=utf-8');toast('Inventory CSV exported.');
  }
  function exportDeckJson(){
    const d=selectedDeck();if(!d)return;
    downloadText(`${d.name.replace(/[^A-Za-z0-9-]+/g,'-')||'deck'}.grandline-deck.json`,JSON.stringify({format:'grand-line-vault-deck',version:1,deck:d,exportedAt:dateNow()},null,2),'application/json');toast('Deck plan exported.');
  }
  function importDeckDialog(){
    modal(`<h2>Import virtual deck plan</h2><p class="subhead">Paste an OPTCGSim decklist or import a previously exported Grand Line Vault deck JSON. This does not add cards to your physical collection.</p><form data-form="import-deck"><div class="form-fields"><label>Deck name<input class="field" name="name" maxlength="100" value="Imported deck" required></label><label>Leader ID (optional, auto-detected from catalog)<input class="field" name="leaderId" placeholder="OP05-002"></label><label>Paste OPTCGSim list<textarea class="field" name="list" rows="10" placeholder="1xOP05-002&#10;4xOP05-015"></textarea></label><label>Or select Grand Line Vault deck JSON<input class="file-input" type="file" id="deckImportFile" accept=".json,application/json"></label></div><p class="hint">Imported decks are virtual and unreserved. Invalid or excess copies show warnings, not silent deletions.</p><button class="button btn-primary" type="submit">Import plan</button></form>`);
  }
  async function readDeckImport(form){
    const f=new FormData(form),file=document.querySelector('#deckImportFile')?.files?.[0];
    let name=String(f.get('name')||'Imported deck').trim().slice(0,100),leaderId=baseCardId(f.get('leaderId')||''),cards=[];
    if(file){if(file.size>2*1024*1024)throw new Error('JSON deck file too large.');const obj=JSON.parse(await file.text());const d=obj.deck||obj;
      if(!Array.isArray(d.cards))throw new Error('Invalid Grand Line Vault deck JSON.');
      name=String(d.name||name).slice(0,100);leaderId=baseCardId(d.leaderId||leaderId);
      cards=d.cards.map(x=>({cardId:baseCardId(x.cardId),qty:Number(x.qty)}));
    }else{
      const parsed=parseDecklist(String(f.get('list')||''));if(parsed.errors.length)throw new Error('Decklist errors: '+parsed.errors.slice(0,3).join('; '));
      if(!leaderId){for(const [id,qty] of parsed.parsed){if(qty===1&&baseCatalogCard(id)?.category==='Leader'){leaderId=baseCardId(id);parsed.parsed.delete(id);break;}}}
      if(leaderId)parsed.parsed.delete(leaderId);
      cards=[...parsed.parsed].map(([id,qty])=>({cardId:baseCardId(id),qty}));
    }
    if(!name)throw new Error('Enter deck name.');
    const combined=new Map();for(const c of cards){if(!validId(c.cardId)||!Number.isInteger(c.qty)||c.qty<1||c.qty>4)throw new Error('Invalid card quantity or ID in deck: '+c.cardId);combined.set(c.cardId,(combined.get(c.cardId)||0)+c.qty);}
    if([...combined.values()].some(q=>q>4))throw new Error('More than four copies of the same card number.');
    const d={id:uid(),name,leaderId:validId(leaderId)?leaderId:'',cards:[...combined].map(([cardId,qty])=>({cardId,qty})),reserved:false,createdAt:dateNow(),updatedAt:dateNow()};
    state.data.decks.push(d);state.activeDeckId=d.id;persist();closeModal();setView('decks');render();toast(`Imported virtual deck plan: ${name}.`);
  }
  // Quoted CSV parser supports commas, semicolons, CRLF, embedded quotes and line breaks.
  function parseCsv(raw,delimiter=','){
    const rows=[];let row=[],field='',quoted=false;
    for(let i=0;i<raw.length;i++){
      const c=raw[i];if(quoted){if(c==='"'&&raw[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;}
      else if(c==='"')quoted=true;else if(c===delimiter){row.push(field);field='';}else if(c==='\n'){row.push(field.replace(/\r$/,''));if(row.some(x=>x.trim()))rows.push(row);row=[];field='';}else field+=c;
    }
    if(quoted)throw new Error('Unclosed quoted field in CSV.');row.push(field.replace(/\r$/,''));if(row.some(x=>x.trim()))rows.push(row);return rows;
  }
  function csvColumn(h,...names){return h.findIndex(x=>names.includes(x));}
  function importInventoryCsv(raw,defaultLocationId){
    if(raw.length>6*1024*1024)throw new Error('CSV too large (6 MB max).');
    const first=raw.split(/\r?\n/,1)[0],delim=(first.match(/;/g)||[]).length>(first.match(/,/g)||[]).length?';':',';
    const rows=parseCsv(raw.replace(/^\uFEFF/,''),delim);if(rows.length<2)throw new Error('CSV needs header and data rows.');
    if(rows.length>50000)throw new Error('Too many CSV rows.');
    const header=rows[0].map(x=>x.toLowerCase().trim().replace(/[\s_-]+/g,''));
    const idcol=csvColumn(header,'cardid','cardnumber','cardcode','code','id','card');
    const qtycol=csvColumn(header,'qty','quantity','copies','count','amount');
    const loccol=csvColumn(header,'box','location','storage','boxnumber');
    const namecol=csvColumn(header,'name','cardname');
    if(idcol<0)throw new Error('Missing card ID column. Expected card_id, card number, code or id.');
    const pending=[];const madeBoxes=new Map();const existing=new Map(state.data.locations.map(l=>[l.name.toLowerCase(),l]));
    for(let i=1;i<rows.length;i++){
      const cols=rows[i],cardId=safeId(cols[idcol]||''),qty=qtycol<0?1:Number(cols[qtycol]);
      if(!validId(cardId)||!Number.isSafeInteger(qty)||qty<1||qty>MAX_QTY)throw new Error(`Invalid card or quantity on CSV row ${i+1}.`);
      const label=loccol>=0?String(cols[loccol]||'').trim().slice(0,100):'';
      const locname=/^\d+$/.test(label)?'Box '+Number(label):label;
      let locationId=defaultLocationId;
      if(locname){let loc=existing.get(locname.toLowerCase())||madeBoxes.get(locname.toLowerCase());
        if(!loc){loc={id:uid(),name:locname,kind:'Box',note:''};madeBoxes.set(locname.toLowerCase(),loc);}locationId=loc.id;}
      pending.push({cardId,qty,locationId,name:String(namecol>=0?cols[namecol]||'':'').slice(0,150)});
    }
    // All validation done before the first inventory mutation.
    const next=JSON.parse(JSON.stringify(state.data));next.locations.push(...madeBoxes.values());
    for(const x of pending){const key=next.entries.find(e=>e.cardId===x.cardId&&e.locationId===x.locationId&&!e.slot);
      if(key){if(key.qty+x.qty>MAX_QTY)throw new Error(`Quantity limit exceeded for ${x.cardId}.`);key.qty+=x.qty;key.updatedAt=dateNow();}
      else{const c=catalogCard(x.cardId);next.entries.push({id:uid(),cardId:x.cardId,name:x.name||c?.name||x.cardId,qty:x.qty,locationId:x.locationId,slot:'',note:'',rarity:c?.rarity||'',colors:c?.colors||'',updatedAt:dateNow()});}
    }
    state.data=normalizeData(next);persist();return pending.reduce((a,x)=>a+x.qty,0);
  }
  function openInventoryCsv(){modal(`<h2>Import inventory from another app</h2><p class="subhead">Upload a CSV containing your existing English cards. This adds physical copies; it does not create a deck.</p><form data-form="import-inventory-csv"><div class="form-fields"><label>CSV file<input type="file" class="file-input" id="externalCsvFile" accept=".csv,text/csv,text/plain" required></label><label>Default numbered box<select class="select" name="locationId">${locationOptions('box-1')}</select></label></div><p class="hint">Recognized headers: card_id / card number / id, qty / quantity / count, box / location, name. CSV can use comma or semicolon. A numeric box value such as 3 creates or uses Box 3. Export a backup before large imports.</p><button class="button btn-primary" type="submit">Import physical cards</button></form>`);}
  async function importExternalCsv(form){const f=new FormData(form),file=document.querySelector('#externalCsvFile')?.files?.[0];if(!file)throw new Error('Choose a CSV file.');const total=importInventoryCsv(await file.text(),String(f.get('locationId')));closeModal();setView('inventory');toast(`Imported ${fmt(total)} physical cards.`);}
  function snapshotFilters(){return {query:state.query,color:'all',colors:[...state.colors],set:state.set,filters:{...state.filters,costs:[...state.filters.costs]}};}
  function applySavedPreset(p){state.query=p.query||'';state.colors=new Set(Array.isArray(p.colors)&&p.colors.length?p.colors:(p.color&&p.color!=='all'?[p.color]:[]));state.color='all';state.set=p.set||'all';state.filters={...p.filters,costs:new Set(p.filters.costs||[])};state.perPage=48;render();}
  function cloudView(){const configured=Boolean(sync.config);const signedIn=Boolean(sync.user);
    const accountPanel=signedIn?`
      <p class="hint"><strong>Signed in as ${escapeHtml(sync.user.email||'your account')}</strong>. Your password and membership are unchanged from v1.1.5.</p>
      <div class="actions"><button class="button btn-outline" data-action="cloud-refresh" type="button">Refresh from cloud</button><button class="button btn-ghost" data-action="cloud-signout" type="button">Sign out of this device</button></div>
      <hr/><h3>Set or change your password</h3><p class="hint">If you previously used an email code, create a password here while signed in. Afterward, use it on both phone and laptop. No login email is sent for normal password sign-ins.</p>
      <form data-form="cloud-set-password" class="auth-password-form">
        <label>New password<input class="field" type="password" name="password" required minlength="12" maxlength="200" autocomplete="new-password" placeholder="At least 12 characters" /></label>
        <label>Repeat new password<input class="field" type="password" name="confirm" required minlength="12" maxlength="200" autocomplete="new-password" placeholder="Repeat new password" /></label>
        <button type="submit" class="button btn-primary">Save my password</button>
      </form>
      <p class="hint">Use a unique password. If Supabase requires additional reauthentication, its error message will tell you. Your decks and collection are not affected.</p>
    `:`
      <hr/><h3>Sign in with email and password</h3>
      <p class="hint">Enter the email approved for this shared vault and your password. No email verification code is needed for normal logins.</p>
      <form data-form="cloud-password-login" class="auth-password-form">
        <label>Email<input class="field" type="email" name="email" required autocomplete="username" placeholder="you@example.com" value="${escapeHtml(sync.pendingEmail||'')}" /></label>
        <label>Password<input class="field" type="password" name="password" required autocomplete="current-password" placeholder="Your password" /></label>
        <button class="button btn-primary" type="submit">Sign in</button>
      </form>
      <details class="auth-legacy"><summary>Existing account without a password? Use an email code once</summary>
        <p class="hint">Only use this to enter an existing account and set its password above. Supabase email rate limits still apply; if emails are blocked, wait for the limit to reset or configure your own SMTP provider. Don't create a duplicate account.</p>
        <form data-form="cloud-login" class="auth-password-form"><label>Approved email<input class="field" type="email" name="email" value="${escapeHtml(sync.pendingEmail||'')}" autocomplete="email" required placeholder="you@example.com" /></label><button type="submit" class="button btn-outline">Send one-time code</button></form>
        <form data-form="cloud-verify" class="auth-password-form"><label>Same email<input class="field" type="email" name="email" value="${escapeHtml(sync.pendingEmail||'')}" autocomplete="email" required placeholder="you@example.com" /></label><label>Code from email<input class="field" name="token" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,8}" minlength="6" maxlength="8" required placeholder="6–8 digit code" /></label><button class="button btn-outline" type="submit">Verify code and sign in</button></form>
      </details>
    `;
    return pageHeading('PRIVATE FRIENDS-ONLY COLLECTION','Live shared cloud','Approved friends use one online inventory and the same deck plans.')+
      `<section class="panel"><h3>Cloud status</h3><p id="cloudState">${escapeHtml(sync.lastStatus)}</p>
       <p class="hint"><strong>Online-only editing:</strong> Supabase is authoritative. Other signed-in devices automatically reload when something changes. Local data is only a read-only cache. Set up the v1.2 SQL migration before logging in.</p>
       <div class="sync-inspector"><strong>Loaded collection:</strong> ${fmt(state.data.entries.reduce((n,e)=>n+e.qty,0))} cards · ${state.data.locations.filter(l=>/^Box\s*\d+$/i.test(l.name)).length} numbered boxes · ${state.data.decks.length} decks<br><strong>Cloud:</strong> ${escapeHtml(sync.diagnostic)}<br><strong>Last saved:</strong> ${escapeHtml(sync.lastSuccess?sync.lastSuccess.toLocaleString():'Not confirmed in this session')}</div>
       ${signedIn?`<button class="button btn-primary" type="button" data-action="cloud-diagnose">Refresh shared collection</button>`:''}
       <form data-form="cloud-config"><div class="form-fields"><label>Supabase project URL<input class="field" type="url" name="url" placeholder="https://yourproject.supabase.co" value="${escapeHtml(sync.config?.url||'')}" required></label><label>Supabase publishable (anon) key<input class="field" name="key" placeholder="sb_publishable_..." value="${escapeHtml(sync.config?.key||'')}" required></label></div><p class="hint">Never paste a Supabase secret or service_role key into this app.</p><button type="submit" class="button btn-outline">${configured?'Update connection':'Connect Supabase'}</button></form>
       ${configured?accountPanel:'<p class="hint">Configure your Supabase connection first, then sign in with your approved email and password.</p>'}
       <p class="hint">${signedIn?`Signed in: ${escapeHtml(sync.user.email||'Account')} · `:''}${sync.ready?'Online-only edits enabled.':'Read-only until connected.'}</p></section>
       <section class="panel ui-diagnostics-panel"><h3>UI support diagnostics</h3>
       <p class="hint">Download a small JSON report to share when a search, scroll or layout issue happens. It records current filters, screen and scrolling measurements, and public card references. No passwords, keys, account details, card quantities or collection records.</p>
       <button class="button btn-outline" type="button" data-action="export-ui-diagnostics">↓ Download UI diagnostics</button></section>`;
  }
  // Page records in batches: PostgREST defaults to 1,000 rows per response.
  async function readTable(name){
    const rows=[];let offset=0;
    do{
      const {data,error}=await sync.client.from(name).select('*').range(offset,offset+999);
      if(error)throw error;
      rows.push(...(data||[]));offset+=data?.length||0;
      if(!data||data.length<1000)break;
      if(offset>150000)throw new Error('Too many rows in '+name);
    }while(true);
    return rows;
  }
  async function establishCloud({fromButton=false,silent=false}={}){
    if(!sync.client||!sync.user||sync.loading||sync.writing||sync.queue.length||scanner.dialogOpen)return;
    if(!navigator.onLine){sync.ready=false;syncStatus('Offline: read-only cache. Reconnect to edit.');return;}
    sync.loading=true;
    try{
      const [boxes,entries,decks,presets]=await Promise.all([
        readTable('vault_v12_locations'),readTable('vault_v12_inventory'),
        readTable('vault_v12_decks'),readTable('vault_v12_presets')
      ]);
      // DB keeps single per-card/box records; local format retains the same IDs
      // and deck structures as the previous 1.1.5 app.
      const normalized=normalizeData({version:1,
        locations:boxes.map(x=>x.payload),
        entries:entries.map(x=>({id:x.id,cardId:x.card_id,locationId:x.location_id,slot:x.slot,qty:x.qty,name:x.name,rarity:x.rarity,colors:x.colors,note:x.note,updatedAt:x.updated_at})),
        decks:decks.map(x=>x.payload),presets:presets.map(x=>x.payload)
      });
      state.data=normalized;sync.baseline=copyData(normalized);sync.optimistic=copyData(normalized);
      try{localStorage.setItem(KEY,JSON.stringify(normalized));}catch{}
      sync.ready=true;sync.writeError=null;sync.lastSuccess=new Date();
      sync.diagnostic=`${fmt(entries.reduce((n,e)=>n+e.qty,0))} copies · ${boxes.length} boxes · ${decks.length} decks`;
      syncStatus('Live cloud ready · '+sync.diagnostic);
      if(state.view!=='scan')render();
      if(fromButton&&!silent)toast('Cloud collection reloaded successfully.');
      subscribeCloud();
    }catch(err){
      sync.ready=false;
      syncStatus('Cloud unavailable or v1.2 migration missing: '+(err.message||String(err)));
      if(!silent||fromButton)toast(sync.lastStatus,true);
    }finally{sync.loading=false;updateCloudBadge();}
  }
  function scheduleCloudRefresh(){
    clearTimeout(sync.refreshTimer);
    if(sync.writing||sync.queue.length){sync.dirty=true;return;}
    sync.refreshTimer=setTimeout(()=>{
      if(scanner.dialogOpen){sync.dirty=true;return;}
      if(sync.user&&!document.hidden)establishCloud({silent:true});
    },550);
  }
  function subscribeCloud(){
    if(sync.channel||!sync.client)return;
    let chan=sync.client.channel('grand-line-v12-live');
    for(const table of ['vault_v12_locations','vault_v12_inventory','vault_v12_decks','vault_v12_presets']){
      chan=chan.on('postgres_changes',{event:'*',schema:'public',table},()=>scheduleCloudRefresh());
    }
    sync.channel=chan.subscribe(status=>{
      if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')syncStatus('Realtime disconnected · refresh when back online');
    });
  }
  async function connectCloud(){
    if(!sync.config?.url||!sync.config.key)return;
    syncStatus('Connecting to Supabase…');
    try{
      if(sync.client&&sync.channel){await sync.client.removeChannel(sync.channel);sync.channel=null;}
      const sdk=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
      sync.client=sdk.createClient(sync.config.url,sync.config.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
      sync.client.auth.onAuthStateChange((event,session)=>{
        if(event==='SIGNED_OUT'){
          sync.ready=false;sync.user=null;sync.baseline=null;sync.optimistic=null;
          if(sync.channel){sync.client.removeChannel(sync.channel);sync.channel=null;}
          syncStatus('Signed out · cached collection is read-only');if(state.view==='cloud')render();return;
        }
        if(session?.user&&session.user.id!==sync.user?.id){sync.user=session.user;setTimeout(()=>establishCloud(),0);}
      });
      const {data:{user},error}=await sync.client.auth.getUser();
      if(error&&error.name!=='AuthSessionMissingError')throw error;
      if(user){sync.user=user;await establishCloud();}
      else syncStatus('Configured. Sign in with your email and password to edit shared cards.');
    }catch(err){sync.ready=false;syncStatus('Cloud client error: '+(err.message||String(err)));}
  }
  function downloadBackup() {
    const blob=new Blob([JSON.stringify({...state.data,exportedAt:dateNow()},null,2)],{type:'application/json'});
    const href=URL.createObjectURL(blob);const a=document.createElement('a');
    a.href=href;a.download=`grand-line-vault-${new Date().toISOString().slice(0,10)}.json`;a.click();
    setTimeout(()=>URL.revokeObjectURL(href),3000);toast('Backup file downloaded.');
  }

  // UI-only support bundle. Never include Supabase credentials, auth, inventory rows,
  // user emails, locations, deck names or private notes.
  function exportUiDiagnostics(){
    const scrollInfo=selector=>{
      const el=document.querySelector(selector);
      if(!el)return null;
      const style=getComputedStyle(el);
      return {element:selector,scrollTop:Math.round(el.scrollTop),
        clientHeight:el.clientHeight,scrollHeight:el.scrollHeight,overflowY:style.overflowY};
    };
    // Include public catalog matches even when the diagnostics are downloaded from Cloud Sync.
    const allCatalogMatches=state.catalog.length?filteredCatalog():[];
    const catalogResults=allCatalogMatches.slice(0,60).map(c=>({id:c.id,name:c.name,types:c.types}));
    const report={
      format:'grand-line-vault-ui-diagnostics',schemaVersion:1,appVersion:APP_VERSION,createdAt:dateNow(),
      view:state.view,
      device:{platform:navigator.userAgentData?.platform||navigator.platform||'unknown',
        viewport:{width:window.innerWidth,height:window.innerHeight,
          scale:window.visualViewport?.scale||1},
        screen:{width:window.screen?.width||null,height:window.screen?.height||null},
        pixelRatio:window.devicePixelRatio||1,touchPoints:navigator.maxTouchPoints||0,
        standalone:window.matchMedia?.('(display-mode:standalone)').matches||false},
      cloud:{connected:Boolean(sync.ready),online:navigator.onLine},
      counts:{catalog:state.catalog.length,catalogMatches:allCatalogMatches.length,inventoryRecords:state.data.entries.length,
        decks:state.data.decks.length,storageLocations:state.data.locations.length},
      filters:{nameOrId:state.query,traits:state.filters.trait,traitMode:state.filters.traitMode,
        effect:state.filters.effect,effectMode:state.filters.effectMode,
        category:state.filters.category,rarity:state.filters.rarity,
        attribute:state.filters.attribute,sort:state.filters.sort,ownedOnly:state.filters.ownedOnly,
        colors:[...state.colors],costs:[...state.filters.costs],
        inventorySearch:state.inventoryQuery,inventoryLocationFiltered:state.inventoryLocation!=='all'},
      publicCatalogResults:catalogResults,
      layout:{pageScrollY:Math.round(window.scrollY||0),pageHeight:document.documentElement.scrollHeight,
        containers:['.sidebar','.deck-studio-layout .deck-card-pool',
          '.deck-studio-layout .deck-workspace','.intel-source-list','.modal'].map(scrollInfo).filter(Boolean)}
    };
    downloadText('grand-line-vault-ui-diagnostics-'+dateNow().slice(0,10)+'.json',
      JSON.stringify(report,null,2),'application/json');
    toast('UI diagnostics downloaded. You can upload the JSON here; it contains no account or inventory data.');
  }
  function updateBackToTop(){
    const btn=document.querySelector('#scrollTopButton');
    if(btn)btn.hidden=state.view==='scan'||window.scrollY<650||modalLayer.childElementCount>0;
  }

  function setMenuOpen(open){
    const sidebar=document.querySelector('.sidebar');
    const toggle=document.querySelector('#menuToggle');
    const backdrop=document.querySelector('#sidebarBackdrop');
    if(!sidebar||!toggle)return;
    const active=Boolean(open);
    sidebar.classList.toggle('open',active);
    toggle.setAttribute('aria-expanded',String(active));
    toggle.setAttribute('aria-label',active?'Close menu':'Open menu');
    if(backdrop)backdrop.hidden=!active;
  }
  function setView(next) {
    if(!views.has(next)) return;
    if(next===state.view){setMenuOpen(false);return;}
    if(state.view==='scan' && next!=='scan'){scanner.resumeAfterVisibility=false;scanner.dialogOpen=false;scanner.matchId='';closeModal();stopCamera();scanner.session++;scanner.busy=false;}
    state.view=next;setMenuOpen(false);
    render();if(next==='intelligence'&&!state.intel.loaded)loadDeckIntelligence();window.scrollTo({top:0,behavior:'auto'});updateBackToTop();
  }

  function paintFilterResults(){if(state.view==='catalog')paintCatalog();if(state.view==='decks')paintDeckPool();}
  let searchPaintFrame=0,inventorySearchTimer=0;
  function scheduleSearchPaint(){
    if(state.view==='inventory'){
      // Inventory can contain 5,000+ physical records; avoid rebuilding a large
      // HTML table after every keystroke, especially while the iPhone keyboard is open.
      if(inventorySearchTimer)clearTimeout(inventorySearchTimer);
      inventorySearchTimer=setTimeout(()=>{
        inventorySearchTimer=0;
        if(state.view==='inventory')paintInventory();
      },110);
      return;
    }
    if(searchPaintFrame)cancelAnimationFrame(searchPaintFrame);
    searchPaintFrame=requestAnimationFrame(()=>{
      searchPaintFrame=0;
      paintFilterResults();
    });
  }
  document.addEventListener('click',e=>{
    const nav=e.target.closest('[data-view]');if(nav){setView(nav.dataset.view);return;}
    const btn=e.target.closest('[data-action]');if(!btn)return;
    const action=btn.dataset.action, id=btn.dataset.id;
    const writes=['detail-add-deck','detail-add-copy','bulk-catalog-add','bulk-catalog-move','bulk-catalog-delete','bulk-inventory-move','bulk-inventory-delete','add-numbered-box','clone-deck','save-filter','delete-filter','new-deck','rename-deck','delete-deck','deck-set-leader','deck-add','deck-plus','deck-minus','add-location','edit-location','remove-location','delete-entry','plus','minus','add-card','open-custom','open-bulk','open-import','edit-entry'];
    if(writes.includes(action)&&!requireCloudEdit())return;
    if(action==='bulk-select-visible-inventory'){
      const rows=inventoryFilteredRecords().slice(0,MAX_BULK_RECORDS);
      rows.forEach(e=>state.bulkInventoryIds.add(e.id));paintInventory();return;
    }
    if(action==='bulk-select-visible-catalog'){
      filteredCatalog().slice(0,state.perPage).slice(0,MAX_BULK_RECORDS).forEach(c=>state.bulkCatalogIds.add(baseCardId(c.id)));
      paintCatalog();return;
    }
    if(action==='bulk-clear-inventory'){state.bulkInventoryIds.clear();paintInventory();return;}
    if(action==='bulk-clear-catalog'){state.bulkCatalogIds.clear();paintCatalog();return;}
    if(action.startsWith('bulk-catalog-')||action.startsWith('bulk-inventory-')){
      const source=action.startsWith('bulk-catalog-')?'catalog':'inventory',kind=action.split('-').at(-1);
      if(['add','move','delete'].includes(kind))openBulkSelection(source,kind);
      return;
    }

    if(action==='intel-open'){
      const ref=intelAllRefs().find(x=>x.id===id);
      if(!ref){toast('This source deck is not currently available.',true);return;}
      state.intel.ref=ref;state.intel.draft=null;state.intel.mode='exact';state.intel.changes=[];render();return;
    }
    if(action==='intel-generate'){try{const t=state.intel,ref=window.AdvancedIntel.generate(t.leaderFilter,{catalog:state.catalog,inventory:planningInventory(),style:t.playstyle,ownedOnly:t.ownedOnlyBuild,standardOnly:t.standardOnlyBuild});t.ref=ref;t.draft=null;t.mode='experimental';t.changes=[];render();}catch(e){toast(e.message,true);}return;}
    if(action==='intel-reload'){loadDeckIntelligence();return;}
    if(action==='intel-more'){state.intel.display+=20;render();return;}
    if(action==='intel-clear'){state.intel.ref=null;state.intel.draft=null;render();return;}
    if(action==='intel-exact'||action==='intel-reset-preview'){
      if(!state.intel.ref)return;
      state.intel.draft=null;state.intel.changes=[];state.intel.mode='exact';render();return;
    }
    if(action==='intel-owned'||action==='intel-experiment'){
      const reference=state.intel.ref;if(!reference)return;
      const mode=action==='intel-owned'?'balanced':'experimental';
      const proposal=engine().generateOwned(reference,{catalog:state.catalog,inventory:planningInventory(),mode,references:intelAllRefs()});
      state.intel.draft=proposal.draft;
      state.intel.mode=action==='intel-owned'?'owned':'experimental';
      state.intel.changes=proposal.changes||[];
      if(proposal.unfilled)toast(proposal.unfilled+' slots remain unfilled; keep refining or obtain missing cards.',true);
      render();return;
    }
    if(action==='intel-swap'){
      if(!state.intel.ref)return;
      const from=btn.dataset.from,to=btn.dataset.to;
      try{
        state.intel.draft=engine().applySwap(state.intel.draft||state.intel.ref,from,to,
          {catalog:state.catalog,inventory:planningInventory(),ownedOnly:true});
        const fit=engine().confidence(baseCatalogCard(from),baseCatalogCard(to));
        state.intel.changes=[...state.intel.changes,{from,to,qty:1,score:fit.score,confidence:fit.exactRole?'Role-supported':'Experimental',why:fit.reasons}];
        state.intel.mode='custom';render();
      }catch(err){toast(err.message||String(err),true);}
      return;
    }
    if(action==='intel-export'||action==='intel-save'){
      if(!state.intel.ref)return;
      const I=engine(),draft=state.intel.draft||state.intel.ref,check=I.guard(draft,state.catalog,action==='intel-export');
      check.errors=[...new Set([...check.errors,...window.AdvancedIntel.restrictions(draft)])];if(state.intel.ref.targetFormat==='standard'){const r=window.AdvancedIntel.rotation(draft,I.catalogMap(state.catalog));if(r.rotated.length||r.unknown.length)check.errors.push('Standard block conflict or unknown: '+[...r.rotated,...r.unknown].join(', '));}
      if(draft.cards.reduce((n,c)=>n+c.qty,0)>50){toast('Main deck exceeds 50 cards.',true);return;}
      if(check.errors.length){toast(check.errors.join(' · '),true);return;}
      if(action==='intel-export'){
        downloadText('grand-line-vault-recommendation-'+draft.leaderId+'.txt',I.exported(draft));
        return;
      }
      if(!requireCloudEdit())return;
      if(state.data.decks.length>=1000){toast('Deck limit reached.',true);return;}
      const suggested=(state.intel.ref.name+' · '+(state.intel.mode==='exact'?'reference':state.intel.mode+' recommendation')).slice(0,100);
      const name=prompt('Save a NEW virtual deck as:',suggested);
      if(!name?.trim())return;
      const d={id:uid(),name:name.trim().slice(0,100),leaderId:draft.leaderId,
        cards:draft.cards.map(c=>({cardId:c.cardId,qty:c.qty})),reserved:false,createdAt:dateNow(),updatedAt:dateNow()};
      state.data.decks.push(d);state.activeDeckId=d.id;
      if(!persist()){state.data.decks=state.data.decks.filter(x=>x.id!==d.id);toast('Cloud unavailable — virtual deck not saved.',true);return;}
      toast('Saving new virtual deck to shared cloud…');
      waitForCloudSave().then(ok=>{
        if(ok){toast('Cloud saved a new virtual deck. Physical inventory unchanged.');setView('decks');}
        else toast('Deck save was not confirmed. Refresh Cloud sync before retrying.',true);
      });return;
    }
    if(action==='add-numbered-box'){
      const used=new Set(state.data.locations.map(l=>{const m=/^box\s+(\d+)$/i.exec(l.name);return m?Number(m[1]):null}));
      let n=1;while(used.has(n))n++;state.data.locations.push({id:uid(),name:'Box '+n,kind:'Box',note:''});persist();render();toast('Created Box '+n);return;
    }
    if(action==='import-inventory-csv'){openInventoryCsv();return;}
    if(action==='export-inventory-csv'){exportInventoryCsv();return;}
    if(action==='export-ui-diagnostics'){exportUiDiagnostics();return;}
    if(action==='import-deck'){importDeckDialog();return;}
    if(action==='export-deck-json'){exportDeckJson();return;}
    if(action==='deck-wanted-export'){const d=selectedDeck();if(d){const plan=deckPlan(d);if(plan.shortage)downloadText('wanted-'+d.leaderId+'.txt',planner().wantedText(plan));}return;}
    if(action==='deck-image-export'){openDeckImageDialog('full');return;}
    if(action==='deck-missing-jpg'){openDeckImageDialog('missing');return;}
    if(action==='deck-image-full'){setDeckImageMode('full');return;}
    if(action==='deck-image-missing'){setDeckImageMode('missing');return;}
    if(action==='deck-image-download'){downloadDeckImage();return;}
    if(action==='deck-image-open'){if(deckImageUrl)window.open(deckImageUrl,'_blank','noopener');return;}
    if(action==='clone-deck'){const d=selectedDeck();if(!d)return;const copy=JSON.parse(JSON.stringify(d));copy.id=uid();copy.name=(copy.name+' copy').slice(0,100);copy.reserved=false;copy.createdAt=dateNow();copy.updatedAt=dateNow();state.data.decks.push(copy);state.activeDeckId=copy.id;persist();render();toast('Created a virtual copy of the deck.');return;}
    if(action==='save-filter'){const name=prompt('Name this saved filter preset:');if(!name?.trim())return;state.data.presets.push({id:uid(),name:name.trim().slice(0,80),...snapshotFilters()});persist();render();toast('Saved filter preset.');return;}
    if(action==='delete-filter'){const sel=document.querySelector('#savedFilterPreset');const p=state.data.presets.find(x=>x.id===sel?.value);if(!p){toast('Select a saved preset first.',true);return;}if(confirm(`Delete filter preset “${p.name}”?`)){state.data.presets=state.data.presets.filter(x=>x.id!==p.id);persist();render();}return;}
    if(action==='export-backup-cloud'){downloadBackup();return;}
    if(action==='cloud-refresh'||action==='cloud-diagnose'){establishCloud({fromButton:true});return;}
    if(action==='cloud-signout'){sync.client?.auth.signOut({scope:'local'}).catch(err=>toast('Sign-out failed: '+err.message,true));return;}
    if(action==='remove-catalog-filter'){
      const key=btn.dataset.filter,value=btn.dataset.value;
      if(key==='query')state.query='';
      else if(key==='set')state.set='all';
      else if(key==='color')state.colors.delete(value);
      else if(key==='cost')state.filters.costs.delete(Number(value));
      else if(key==='ownedOnly')state.filters.ownedOnly=false;
      else if(key==='sort')state.filters.sort='id';
      else if(['trait','effect','powerMin','powerMax'].includes(key))state.filters[key]='';
      else if(['category','rarity','attribute','counter'].includes(key))state.filters[key]='all';
      else return;
      state.perPage=48;render();return;
    }
    if(action==='clear-filters'){
      state.query='';state.set='all';state.color='all';state.colors.clear();state.perPage=48;
      state.filters={effect:'',effectMode:'all',effectTarget:'both',trait:'',traitMode:'any',category:'all',rarity:'all',attribute:'all',counter:'all',powerMin:'',powerMax:'',costs:new Set(),ownedOnly:false,sort:'id',hideVariants:false};render();return;
    }
    if(action==='clear-costs'){state.filters.costs.clear();render();return;}
    if(action==='clear-colors'){state.colors.clear();render();return;}
    if(action==='effect-preset'){state.filters.effect=String(btn.dataset.value||'');state.filters.effectMode='all';render();return;}
    if(action==='deck-tab-pool'||action==='deck-tab-deck'){
      state.deckMobileTab=action==='deck-tab-pool'?'pool':'deck';
      const studio=document.querySelector('.deck-studio-layout');
      if(studio){
        studio.dataset.mobileTab=state.deckMobileTab;
        const active=studio.querySelector('.deck-studio-switch');
        active?.scrollIntoView?.({behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
      }else render();
      return;
    }
    if(action==='deck-prepare'){
      const d=selectedDeck();if(!d)return;
      state.deckPickOpen=true;
      if(state.deckPick.deckId!==d.id)state.deckPick={deckId:d.id,fingerprint:'',checked:new Set()};
      render();return;
    }
    if(action==='deck-pick-close'){state.deckPickOpen=false;render();return;}
    if(action==='deck-pick-reset'){state.deckPick.checked.clear();render();return;}
    if(action==='new-deck'){modal(`<h2>Create a deck</h2><p class="subhead">Your deck is saved independently from your physical collection.</p><form data-form="new-deck"><div class="form-fields"><label>Deck name<input class="field" name="name" maxlength="100" required placeholder="e.g. Belo Betty Aggro"></label></div><div class="modal-actions"><button class="button btn-ghost" data-action="close-modal" type="button">Cancel</button><button class="button btn-primary" type="submit">Create deck</button></div></form>`);return;}
    if(action==='rename-deck'){const d=selectedDeck();if(d)modal(`<h2>Rename deck</h2><form data-form="rename-deck"><div class="form-fields"><label>Deck name<input class="field" name="name" maxlength="100" required value="${escapeHtml(d.name)}"></label></div><div class="modal-actions"><button class="button btn-primary" type="submit">Save name</button></div></form>`);return;}
    if(action==='delete-deck'){const d=selectedDeck();if(d&&confirm(`Delete deck “${d.name}”? Your physical collection will not be affected.`)){state.data.decks=state.data.decks.filter(x=>x.id!==d.id);state.activeDeckId=state.data.decks[0]?.id||'';persist();render();toast('Deck deleted; physical cards unchanged.');}return;}
    if(action==='deck-set-leader'){const d=selectedDeck(),leader=baseCatalogCard(id);if(!d||!leader||leader.category!=='Leader')return;
      const incompatible=d.cards.filter(c=>{const item=baseCatalogCard(c.cardId);return item&&!validForLeader(item,id);});
      if(incompatible.length&&!confirm(`This leader is a different color. ${incompatible.length} existing card types may be ineligible; keep them in the draft?`))return;
      d.leaderId=id;d.updatedAt=dateNow();persist();render();toast(`Leader set: ${leader.name}.`);return;
    }
    if(action==='deck-add'||action==='deck-plus'){addDeckCard(id,1);return;}
    if(action==='deck-minus'){addDeckCard(id,-1);return;}
    if(action==='export-deck'){exportDeck();return;}
    if(action==='close-modal'){if(scanner.dialogOpen){resumeScanning({message:'Confirmation dismissed. Present a card to scan again.'});}else closeModal();return;}
    if(action==='scan-reject'){resumeScanning({message:'Card not added. Hold a card steady to scan again.'});return;}
    if(action==='scan-confirm-yes'){if(scanner.dialogOpen)renderScanEditor(scanner.matchId);return;}
    if(action==='scan-edit-id'){if(scanner.dialogOpen)renderScanEditor(scanner.matchId);return;}
    if(action==='open-custom'){openAdd();return;}
    if(action==='open-bulk'){openBulk();return;}
    if(action==='open-import'){toast('Full backup replacement is disabled. Use CSV import or the migration instructions.',true);return;}

    if(action==='card-detail'){openCardDetail(id);return;}
    if(action==='detail-add-copy'){const printing=exactPrinting(id);if(!printing){toast('Exact printing is unavailable in the catalog. Check the ID before adding copies.',true);return;}openAdd(printing);return;}
    if(action==='detail-show-inventory'){
      hideCardHover();closeModal();state.inventoryQuery=id;state.inventoryLocation='all';setView('inventory');return;
    }
    if(action==='detail-add-deck'){
      const card=baseCatalogCard(id),deck=selectedDeck();
      if(!deck){toast('Create a deck first.',true);return;}
      if(card?.category==='Leader'){
        const conflicts=deck.cards.filter(x=>{const c=baseCatalogCard(x.cardId);return c&&!validForLeader(c,id);});
        if(conflicts.length&&!confirm('New Leader has '+conflicts.length+' incompatible card types. Keep this draft?'))return;
        deck.leaderId=id;deck.updatedAt=dateNow();closeModal();persist();render();toast('Leader updated.');return;
      }
      closeModal();addDeckCard(id,1);return;
    }
    if(action==='add-card'){openAdd(catalogCard(id));return;}
    if(action==='more-cards'){state.perPage+=48;paintFilterResults();return;}
    if(action==='add-location'){openLocation();return;}
    if(action==='edit-location'){const loc=locationById(id);if(loc)openLocation(loc);return;}
    if(action==='remove-location'){
      const loc=locationById(id);if(!loc)return;
      if(state.data.entries.some(en=>en.locationId===id)){toast('Move or delete the cards stored here before deleting this location.',true);return;}
      if(confirm(`Delete empty location “${loc.name}”?`)){state.data.locations=state.data.locations.filter(l=>l.id!==id);persist();render();toast('Location deleted.');}return;
    }

    if(action==='vault-pdf'){vaultPdfDialog();return;}
    if(action==='vault-pdf-create'){createVaultPdf();return;}
    if(action==='vault-more'){state.vaultPageSize+=60;paintVaultPlan();return;}
    if(action==='vault-export'){
      const box=vaultBox(),plan=vaultPlan();
      if(!box||!window.VaultBoxOrganizer||!plan.count){toast('Choose a box with cards to export.',true);return;}
      const name='vault-box-'+String(box.name||'box').replace(/[^a-z0-9-]+/gi,'-').toLowerCase()+'-'+dateNow().slice(0,10)+'.csv';
      downloadText(name,window.VaultBoxOrganizer.csv(plan,box.name),'text/csv;charset=utf-8');
      toast('Sorting plan exported. Nothing was moved in the database.');return;
    }
    if(action==='vault-copy'){
      const plan=vaultPlan();
      if(!plan.count){toast('This box has no cards.',true);return;}
      if(!navigator.clipboard?.writeText){toast('Clipboard unavailable; use Download CSV instead.',true);return;}
      navigator.clipboard.writeText(window.VaultBoxOrganizer.codes(plan))
        .then(()=>toast('Sorted card codes and proposed positions copied.'))
        .catch(()=>toast('Clipboard unavailable; use Download CSV instead.',true));
      return;
    }
    if(action==='vault-print'){
      if(!vaultPlan().count){toast('Choose a box with cards first.',true);return;}
      // Printing uses the complete plan even when preview is paginated.
      state.vaultPageSize=vaultPlan().count;paintVaultPlan();
      window.print();return;
    }
    if(action==='filter-location'){state.inventoryLocation=id;setView('inventory');return;}
    if(action==='organize-location'){state.vaultBoxId=id;state.vaultChecked.clear();state.vaultPageSize=60;setView('vault');return;}
    if(action==='edit-entry'){const item=state.data.entries.find(en=>en.id===id);if(item)openEdit(item);return;}
    if(action==='delete-entry'){
      const item=state.data.entries.find(en=>en.id===id);if(!item)return;
      if(confirm(`Delete all ${item.qty} copies of ${item.cardId} from this record?`)){state.data.entries=state.data.entries.filter(en=>en.id!==id);persist();closeModal();render();toast('Inventory record deleted.');}return;
    }
    if(action==='plus'||action==='minus'){
      const item=state.data.entries.find(en=>en.id===id);if(!item)return;
      if(action==='minus'&&item.qty===1){toast('Use Edit → Delete record to remove the last copy.',true);return;}
      if(action==='plus'&&item.qty>=MAX_QTY){toast('Maximum quantity reached.',true);return;}
      item.qty+=action==='plus'?1:-1;item.updatedAt=dateNow();persist();render();return;
    }
    if(action==='start-camera'){startCamera();return;}
    if(action==='refocus-camera'){refocusCamera().catch(err=>setScanStatus('Refocus unavailable: '+(err.message||err)));return;}
    if(action==='stop-camera'){scanner.resumeAfterVisibility=false;stopCamera();updateScanButtons();setScanStatus('Camera stopped. You can start it again or choose a photo.');return;}
    if(action==='capture-card'){captureCard();return;}
    if(action==='toggle-auto'){
      scanner.autoEnabled=!scanner.autoEnabled;
      localStorage.setItem(SCANNER_AUTO_KEY,scanner.autoEnabled?'on':'off');
      clearAutoTimer();clearAutoProgress();scanner.scanToken++;
      if(scanner.autoEnabled){scanner.autoPaused=false;setScanStatus('Automatic scanning enabled. Hold a card steady.');scheduleAutoScan(350);}
      else {scanner.autoPaused=false;setScanStatus('Automatic scan disabled. Use Capture card for each card.');}
      updateScanButtons();return;
    }
    if(action==='scan-again'){resumeScanning({message:scanner.autoEnabled?'Looking for the next card automatically…':'Ready for another card. Use Capture once.'});return;}
    if(action==='confirm-restore'){toast('Direct backup restore is disabled in cloud-first v1.2.0 to protect the shared inventory. Contact the owner for a reviewed import.',true);return;}
    /* if(action==='confirm-restore'){
      const inp=document.querySelector('#restoreFile');const file=inp?.files?.[0];if(!file){toast('Choose a JSON file first.',true);return;}
      if(file.size>20*1024*1024){toast('File is too large (max 20 MB).',true);return;}
      file.text().then(text=>{
        const data=normalizeData(JSON.parse(text));
        if(!confirm('Replace all current cards and locations with this backup? This cannot be undone.'))return;
        state.data=data;persist();closeModal();render();toast('Collection successfully restored.');
      }).catch(err=>toast(`Could not restore: ${err.message}`,true));return;
    }
    */
  });
  document.addEventListener('submit',e=>{
    const form=e.target.closest('form[data-form]');if(!form)return;e.preventDefault();
    const f=new FormData(form), type=form.dataset.form;
    if(['bulk-selected-add','bulk-selected-move','bulk-selected-delete','import-deck','import-inventory-csv','new-deck','rename-deck','scan-add','add-entry','edit-entry','location','bulk'].includes(type)&&!requireCloudEdit())return;
    if(type.startsWith('bulk-selected-')){applySelectedBulk(form);return;}

    if(type==='intel-leader-search'){state.intel.leaderQuery=String(f.get('leaderQuery')||'').slice(0,100);render();return;}
    if(type==='intel-import'){
      const parsed=engine().parseTextDeck(String(f.get('list')||''));
      if(!parsed){toast('Please paste one Leader plus exactly 50 legal-count main-deck cards in OPTCGSim format.',true);return;}
      const name=String(f.get('name')||'').trim().slice(0,100);
      if(name)parsed.name=name;
      const url=String(f.get('sourceUrl')||'').trim();
      if(url&&/^https:\/\/[^\s]+$/i.test(url))parsed.url=url.slice(0,650);
      parsed.id='personal-'+uid();parsed.source='User imported · unverified';parsed.format='casual';state.intel.manualRefs.push(parsed);
      state.intel.ref=parsed;state.intel.draft=null;state.intel.changes=[];state.intel.mode='exact';
      state.intel.loaded=true;render();toast('Imported list analyzed. No inventory changes made.');return;
    }
    if(type==='import-deck'){readDeckImport(form).catch(err=>toast(err.message||String(err),true));return;}
    if(type==='import-inventory-csv'){importExternalCsv(form).catch(err=>toast(err.message||String(err),true));return;}
    if(type==='cloud-config'){
      const url=String(f.get('url')||'').trim(),key=String(f.get('key')||'').trim();
      if(!/^https:\/\/[a-z0-9.-]+\.supabase\.co\/?$/i.test(url)||!/^(sb_publishable_|eyJ)/.test(key)||/service_role|secret/i.test(key)){
        toast('Use your Supabase project HTTPS URL and PUBLIC publishable / anon key only.',true);return;
      }
      sync.config={url:url.replace(/\/$/,''),key};localStorage.setItem(CLOUD_KEY,JSON.stringify(sync.config));connectCloud();render();return;
    }
    if(type==='cloud-password-login'){
      if(!sync.client){toast('Configure Supabase first.',true);return;}
      const email=String(f.get('email')||'').trim().toLowerCase();
      const password=String(f.get('password')||'');
      if(!email||!password){toast('Enter your email and password.',true);return;}
      sync.pendingEmail=email;
      sync.client.auth.signInWithPassword({email,password}).then(async ({data,error})=>{
        if(error){toast('Sign-in failed: '+error.message,true);return;}
        if(!data?.user){toast('Sign-in did not return a user.',true);return;}
        sync.user=data.user;
        toast('Signed in. Checking the shared collection…');
        await establishCloud({fromButton:true});
        if(state.view==='cloud')render();
      }).catch(err=>toast('Sign-in failed: '+err.message,true));return;
    }
    if(type==='cloud-set-password'){
      if(!sync.client||!sync.user){toast('Sign in first to set a password.',true);return;}
      const password=String(f.get('password')||'');
      const confirmPassword=String(f.get('confirm')||'');
      if(password.length<12||password.length>200){toast('Use a password of at least 12 characters.',true);return;}
      if(password!==confirmPassword){toast('The passwords do not match.',true);return;}
      sync.client.auth.updateUser({password}).then(({error})=>{
        if(error){toast('Could not set password: '+error.message,true);return;}
        form.reset();toast('Password saved. You can use it to sign in on your other devices.');
      }).catch(err=>toast('Could not set password: '+err.message,true));return;
    }
    if(type==='cloud-login'){
      if(!sync.client){toast('Configure Supabase first.',true);return;}
      const email=String(f.get('email')||'').trim().toLowerCase();
      if(!email){toast('Enter your email address.',true);return;}
      sync.pendingEmail=email;
      sync.client.auth.signInWithOtp({email,options:{shouldCreateUser:false}}).then(({error})=>{
        if(error){toast('Could not send login code: '+error.message,true);return;}
        if(state.view==='cloud')render();
        toast('Check your email for the login code. Return here to enter it.');
      }).catch(err=>toast('Sign-in error: '+err.message,true));return;
    }
    if(type==='cloud-verify'){
      if(!sync.client){toast('Configure Supabase first.',true);return;}
      const email=String(f.get('email')||sync.pendingEmail||'').trim().toLowerCase();
      const token=String(f.get('token')||'').trim();
      if(!email || !/^\d{6,8}$/.test(token)){toast('Enter the same email and your 6–8 digit code.',true);return;}
      sync.client.auth.verifyOtp({email,token,type:'email'}).then(async ({data,error})=>{
        if(error){toast('Code not accepted: '+error.message,true);return;}
        if(!data?.user){toast('Supabase did not return a signed-in user.',true);return;}
        sync.pendingEmail='';sync.user=data.user;
        toast('Signed in. Checking the shared vault…');
        await establishCloud({fromButton:true});
        if(state.view==='cloud')render();
      }).catch(err=>toast('Code verification failed: '+err.message,true));return;
    }
    if(type==='new-deck'){
      const name=String(f.get('name')||'').trim();if(!name){toast('Enter a deck name.',true);return;}
      const id=uid();state.data.decks.push({id,name:name.slice(0,100),leaderId:'',cards:[],reserved:false,createdAt:dateNow(),updatedAt:dateNow()});state.activeDeckId=id;persist();closeModal();setView('decks');render();toast('Deck created.');return;
    }
    if(type==='rename-deck'){const d=selectedDeck();if(!d)return;const name=String(f.get('name')||'').trim();if(!name)return;d.name=name.slice(0,100);d.updatedAt=dateNow();persist();closeModal();render();return;}
    if(type==='scan-add'){
      const baseId=baseCardId(safeId(f.get('cardId'))),rawQty=String(f.get('qty')||'').trim(),qty=qtyValue(rawQty||'1'),loc=String(f.get('locationId')),slot=String(f.get('slot')||'').trim();
      if(!isCardCode(baseId)||!qty||!locationById(loc)){toast('Check the printed card ID, quantity and location.',true);return;}
      const isRare=f.get('rareArtwork')==='yes',variantId=safeId(f.get('variantId'));
      const variant=isRare?variantOptions(baseId).find(c=>c.id.toUpperCase()===variantId.toUpperCase()&&c.id!==baseId):null;
      if(isRare&&!variant){toast('Select a verified alternate-art version before saving.',true);return;}
      const id=variant?.id||baseId,known=catalogCard(baseId),name=known?.name||String(f.get('name')||'').trim()||baseId;
      if(addCopies(id,name,qty,loc,slot,'',variant?.rarity||known?.rarity||'',known?.colors||'',false)){
        scanner.lastLocationId=loc;localStorage.setItem(SCANNER_BOX_KEY,loc);scanner.lastSlot=slot;
        setScanStatus('Saving card to shared cloud…');
        const saveButton=form.querySelector('button[type=submit]');if(saveButton){saveButton.disabled=true;saveButton.textContent='Saving to cloud…';}
        waitForCloudSave().then(ok=>{
          if(!ok){if(saveButton){saveButton.disabled=false;saveButton.textContent='✓ Add & next card';}setScanStatus('Card NOT saved — check Cloud sync and retry.');toast('Card was NOT saved. Check Cloud sync and retry.',true);return;}
          scanner.saved+=qty;scanner.dialogOpen=false;scanner.matchId='';closeModal();restoreScanViewport();
          const count=document.querySelector('#scanSaved');if(count)count.textContent=fmt(scanner.saved);
          scanner.lastSavedLabel=`✓ Saved to cloud: ${qty} × ${id} · ${name}`;const lastSaved=document.querySelector('#scanLastSaved');if(lastSaved){lastSaved.textContent=scanner.lastSavedLabel;lastSaved.hidden=false;}
          scanner.autoPaused=false;scanner.autoIgnoreId=baseId;scanner.autoClearFrames=0;scanner.autoHistory=[];
          setScanResult('');setScanStatus(`Cloud saved ${qty} × ${id} (${name}). Remove this card and present the next one.`);updateScanButtons();scheduleAutoScan(450);
          toast(`Cloud saved ${qty} × ${id}.`);establishCloud({silent:true});
        });
      }return;
    }
    if(type==='add-entry'){
      const id=safeId(f.get('cardId'));const qty=qtyValue(f.get('qty'));const locationId=String(f.get('locationId'));
      if(!validId(id)||qty===null||!locationById(locationId)){toast('Enter a valid card ID, quantity and location.',true);return;}
      const name=String(f.get('name')||'').trim();if(!name){toast('Enter the card name.',true);return;}
      if(addCopies(id,name,qty,locationId,String(f.get('slot')||'').trim(),String(f.get('note')||'').trim(),String(f.get('rarity')||''),String(f.get('colors')||''))){closeModal();toast(`Added ${qty} × ${id}.`);}return;
    }
    if(type==='edit-entry'){
      const item=state.data.entries.find(en=>en.id===form.dataset.id);if(!item)return;
      const qty=qtyValue(f.get('qty'));const loc=String(f.get('locationId'));
      if(qty===null||!locationById(loc)){toast('Check quantity and location.',true);return;}
      const name=String(f.get('name')||'').trim();if(!name){toast('Enter the card name.',true);return;}
      const updated={...item,qty,locationId:loc,slot:String(f.get('slot')||'').trim(),name,note:String(f.get('note')||'').trim(),updatedAt:dateNow()};
      if(upsert(updated)){closeModal();toast('Card updated.');}return;
    }
    if(type==='location'){
      const name=String(f.get('name')||'').trim();if(!name){toast('Enter a location name.',true);return;}
      const kind=String(f.get('kind')||'Box');const note=String(f.get('note')||'').trim();
      const exists=locationById(form.dataset.id);
      if(exists){Object.assign(exists,{name,kind,note});}else state.data.locations.push({id:uid(),name,kind,note});
      persist();closeModal();render();toast('Location saved.');return;
    }
    if(type==='bulk'){
      let result;try{result=parseDecklist(String(f.get('list')||''));}catch(err){toast(err.message,true);return;}
      if(result.errors.length){toast(`Invalid lines: ${result.errors.slice(0,3).join('; ')}`,true);return;}
      if(result.parsed.size===0){toast('No cards found in the pasted list.',true);return;}
      const locationId=String(f.get('locationId'));
      if(!locationById(locationId)){toast('Please choose a location.',true);return;}
      const slot=String(f.get('slot')||'').trim();
      // Validate the whole import before writing so the operation is atomic.
      for(const [cardId,qty] of result.parsed){
        const previous=state.data.entries.find(en=>en.cardId===cardId&&en.locationId===locationId&&en.slot.toLowerCase()===slot.toLowerCase());
        if(previous&&previous.qty+qty>MAX_QTY){toast(`Too many copies of ${cardId}.`,true);return;}
      }
      let total=0;
      for(const [cardId,qty] of result.parsed){
        const known=catalogCard(cardId);
        const previous=state.data.entries.find(en=>en.cardId===cardId&&en.locationId===locationId&&en.slot.toLowerCase()===slot.toLowerCase());
        if(previous){previous.qty+=qty;previous.updatedAt=dateNow();}else state.data.entries.push({id:uid(),cardId,name:known?.name||cardId,qty,locationId,slot,note:'',rarity:known?.rarity||'',colors:known?.colors||'',updatedAt:dateNow()});
        total+=qty;
      }
      persist();closeModal();setView('inventory');toast(`Imported ${fmt(total)} cards from ${fmt(result.parsed.size)} IDs.`);return;
    }
  });

  document.addEventListener('error',event=>{
    const img=event.target;
    if(!img?.matches?.('img[data-vault-art]'))return;
    img.hidden=true;
    const fallback=img.nextElementSibling;
    if(fallback)fallback.hidden=false;
  },true);
  document.addEventListener('input',e=>{
    if(e.target.id==='catalogSearch'){state.query=e.target.value;state.perPage=48;scheduleSearchPaint();}
    if(['catalogTrait','catalogEffect','catalogPowerMin','catalogPowerMax'].includes(e.target.id)){
      const map={catalogTrait:'trait',catalogEffect:'effect',catalogPowerMin:'powerMin',catalogPowerMax:'powerMax'};
      state.filters[map[e.target.id]]=e.target.value;state.perPage=48;scheduleSearchPaint();
    }
    if(e.target.id==='inventorySearch'){
      state.inventoryQuery=e.target.value;
      scheduleSearchPaint(); // Do not replace the input or page while typing on iPhone.
    }
  });
  document.addEventListener('change',e=>{

    if(e.target.dataset.vaultMark!==undefined){
      const id=e.target.dataset.vaultMark;
      if(e.target.checked)state.vaultChecked.add(id);else state.vaultChecked.delete(id);
      e.target.closest('.vault-row')?.classList.toggle('is-sorted',e.target.checked);
      const n=vaultPlan().rows.filter(row=>state.vaultChecked.has(row.id)).length;
      const label=document.querySelector('#vaultSortedCount');if(label)label.textContent=n+' / '+vaultPlan().count+' records checked';
      return;
    }
    if(['vaultBox','vaultSort','vaultGroup','vaultDescending'].includes(e.target.id)){
      const id=e.target.id;
      if(id==='vaultBox')state.vaultBoxId=e.target.value;
      // A new physical order invalidates old checkmarks, but never changes stored inventory.
      state.vaultChecked.clear();
      if(id==='vaultSort')state.vaultSort=e.target.value;
      if(id==='vaultGroup')state.vaultGroup=e.target.value;
      if(id==='vaultDescending')state.vaultDescending=e.target.checked;
      state.vaultPageSize=60;render();return;
    }
    if(e.target.dataset.selectInventory!==undefined){
      const id=e.target.dataset.selectInventory;
      if(e.target.checked)state.bulkInventoryIds.add(id);else state.bulkInventoryIds.delete(id);
      paintInventory();return;
    }
    if(e.target.dataset.selectCatalog!==undefined){
      const id=e.target.dataset.selectCatalog;
      if(e.target.checked)state.bulkCatalogIds.add(id);else state.bulkCatalogIds.delete(id);
      paintCatalog();return;
    }
    if(e.target.dataset.selectInventoryAll!==undefined){
      inventoryFilteredRecords().slice(0,MAX_BULK_RECORDS).forEach(r=>e.target.checked?state.bulkInventoryIds.add(r.id):state.bulkInventoryIds.delete(r.id));
      paintInventory();return;
    }
    if(['intelRankMode','intelFormat','intelLegal','intelPlaystyle'].includes(e.target.id)){const keys={intelRankMode:'rankMode',intelFormat:'formatFilter',intelLegal:'legalFilter',intelPlaystyle:'playstyle'};state.intel[keys[e.target.id]]=e.target.value;state.intel.display=20;render();return;}
    if(e.target.id==='intelStandardBuild'){state.intel.standardOnlyBuild=e.target.checked;return;}
    if(e.target.id==='intelOwnedBuild'){state.intel.ownedOnlyBuild=e.target.checked;return;}
    if(e.target.id==='intelLeaderFilter'){state.intel.leaderFilter=e.target.value;state.intel.display=20;render();return;}
    if(e.target.id==='intelMissingFilter'){state.intel.maxMissing=Number(e.target.value);state.intel.display=20;render();return;}
    if(e.target.id==='catalogSet'){state.set=e.target.value;state.perPage=48;paintFilterResults();}
    if(e.target.dataset.filterColor!==undefined){const c=e.target.dataset.filterColor;if(COLOR_OPTIONS.includes(c)){if(e.target.checked)state.colors.add(c);else state.colors.delete(c);state.perPage=48;paintFilterResults();}return;}
    if(e.target.dataset.filterCost!==undefined){const n=Number(e.target.dataset.filterCost);if(e.target.checked)state.filters.costs.add(n);else state.filters.costs.delete(n);state.perPage=48;paintFilterResults();}
    const map={catalogCategory:'category',catalogRarity:'rarity',catalogAttribute:'attribute',catalogCounter:'counter',catalogSort:'sort',catalogEffectMode:'effectMode',catalogEffectTarget:'effectTarget',catalogTraitMode:'traitMode',catalogOwned:'ownedOnly',catalogNoVariants:'hideVariants'};
    if(e.target.id in map){state.filters[map[e.target.id]]=e.target.type==='checkbox'?e.target.checked:e.target.value;state.perPage=48;paintFilterResults();}
    if(e.target.id==='deckAvailability'){
      state.deckAvailability=e.target.value;state.perPage=48;paintDeckPool();return;
    }
    if(e.target.id==='deckValidColors'){
      state.deckValidOnly=e.target.checked;state.perPage=48;paintDeckPool();return;
    }
    if(e.target.dataset.pickKey!==undefined){
      if(e.target.checked)state.deckPick.checked.add(e.target.dataset.pickKey);
      else state.deckPick.checked.delete(e.target.dataset.pickKey);
      updatePickProgress();return;
    }
    if(e.target.id==='activeDeck'){state.activeDeckId=e.target.value;render();}
    if(e.target.id==='reserveDeck'&&!requireCloudEdit()){e.target.checked=!e.target.checked;return;}
    if(e.target.id==='reserveDeck'){const d=selectedDeck();if(d){d.reserved=e.target.checked;d.updatedAt=dateNow();persist();render();}}
    if(e.target.id==='savedFilterPreset'){const p=state.data.presets.find(x=>x.id===e.target.value);if(p)applySavedPreset(p);}
    if(e.target.id==='inventoryLocation'){state.inventoryLocation=e.target.value;paintInventory();}
    if(e.target.id==='scanCameraChoice'){selectCameraDevice(e.target.value).catch(err=>setScanStatus('Camera switch failed: '+(err.message||err)));return;}
    if(e.target.id==='scanCameraZoom'){changeCameraZoom(e.target.value).catch(err=>setScanStatus('Zoom failed: '+(err.message||err)));return;}
    if(e.target.id==='scanPhoto' && e.target.files?.[0]){const file=e.target.files[0];e.target.value='';recognizePhoto(file);}
    if(e.target.id==='scanVariantSelect'||e.target.id==='scanRareArtwork'){syncScanCard();return;}
    if(e.target.id==='scanCandidateSelect'){const input=document.querySelector('#scanCardId');if(input){input.value=e.target.value;syncScanCard();}}
    if(e.target.id==='scanCardId'){syncScanCard();}
  });
  document.addEventListener('focusin',e=>{
    if(e.target.matches?.('.scan-qty-input')&&e.target.value==='1'){
      e.target.value='';e.target.dataset.defaultOne='yes';
    }
  });
  document.addEventListener('focusout',e=>{
    if(e.target.matches?.('.scan-qty-input')&&e.target.dataset.defaultOne==='yes'&&!String(e.target.value).trim()){
      e.target.value='1';
    }
  });
  document.addEventListener('input',e=>{if(e.target.id==='scanCardId')syncScanCard();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modalLayer.childElementCount){if(scanner.dialogOpen)resumeScanning({message:'Confirmation dismissed. Scanning resumes.'});else closeModal();}});
  modalLayer.addEventListener('click',e=>{if(e.target.id==='modalOverlay'){if(scanner.dialogOpen)resumeScanning({message:'Confirmation dismissed. Scanning resumes.'});else closeModal();}});
  document.querySelector('#menuToggle').addEventListener('click',()=>{
    setMenuOpen(!document.querySelector('.sidebar')?.classList.contains('open'));
  });
  document.querySelector('#menuClose')?.addEventListener('click',()=>setMenuOpen(false));
  document.querySelector('#sidebarBackdrop')?.addEventListener('click',()=>setMenuOpen(false));
  window.addEventListener('resize',()=>{if(window.innerWidth>690)setMenuOpen(false);});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!modalLayer.childElementCount)setMenuOpen(false);
  });
  document.querySelector('#backupBtn').addEventListener('click',downloadBackup);
  document.querySelector('#scrollTopButton')?.addEventListener('click',()=>{
    window.scrollTo({top:0,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  });
  window.addEventListener('scroll',updateBackToTop,{passive:true});
  updateBackToTop();
  function resumeCameraIfNeeded(){
    if(scanner.resumingCamera||!scanner.resumeAfterVisibility||document.hidden||state.view!=='scan')return;
    scanner.resumingCamera=true;
    const currentSession=scanner.session;
    let attempts=0;
    const retry=()=>{
      if(!scanner.resumeAfterVisibility||document.hidden||state.view!=='scan'||scanner.session!==currentSession){
        scanner.resumingCamera=false;return;
      }
      if(scanner.cameraStarting||scanner.busy){
        if(++attempts<12){setTimeout(retry,400);return;}
        scanner.resumingCamera=false;
        setScanStatus('Camera was interrupted. Tap Start camera to resume.');return;
      }
      startCamera().then(()=>{
        scanner.resumingCamera=false;scanner.resumeAfterVisibility=false;
        if(scanner.stream&&!scanner.dialogOpen){
          setScanStatus('Camera reconnected. Hold the card in the NAME and ID windows.');
        }
      }).catch(()=>{
        scanner.resumingCamera=false;scanner.resumeAfterVisibility=false;
        setScanStatus('Camera could not resume automatically. Tap Start camera.');
      });
    };
    setTimeout(retry,320); // iOS needs its app/visual viewport to settle.
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      if(state.view==='scan'&&(scanner.stream||scanner.cameraStarting)){
        scanner.resumeAfterVisibility=true;
        stopCamera({preserveDialog:true});
        updateScanButtons();
        setScanStatus('Camera paused while app is in background. It will reconnect on return.');
      }
    }else resumeCameraIfNeeded();
  });
  window.addEventListener('pagehide',()=>{
    if(state.view==='scan'&&(scanner.stream||scanner.cameraStarting))scanner.resumeAfterVisibility=true;
    stopCamera({preserveDialog:true});
    if(scanner.worker){scanner.worker.terminate();scanner.worker=null;scanner.workerLoading=null;}
  });
  window.addEventListener('pageshow',resumeCameraIfNeeded);
  document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement && e.target.matches('.scan-confirm-image')){if(e.target.dataset.attempt==='0'&&e.target.dataset.fallbackSrc&&e.target.src!==e.target.dataset.fallbackSrc){e.target.dataset.attempt='1';e.target.src=e.target.dataset.fallbackSrc;return;}e.target.hidden=true;const fallback=e.target.parentElement?.querySelector('.scan-art-fallback');if(fallback)fallback.hidden=false;}else if(e.target instanceof HTMLImageElement && e.target.closest('.card-art,.card-cell,.modal-card-heading'))e.target.style.visibility='hidden';},true);

  function normalizeCatalog(source) {
    const records=Array.isArray(source)?source:Object.entries(source).map(([id,v])=>({...v,id:v?.id||id}));
    const full=records.map(c=>({
      id:safeId(c.id||c.card_id),name:window.CardIdentity?.catalogName(c.id||c.card_id,c.name)||String(c.name||''),rarity:String(c.rarity||c.category||''),
      colors:Array.isArray(c.colors)?c.colors.join(' / '):String(c.colors||''),
      category:String(c.category||''),set:String(c.set||''),block:c.block??null,
      cost:c.cost===null||c.cost===undefined||c.cost===''?null:Number(c.cost),
      power:c.power===null||c.power===undefined||c.power===''?null:Number(c.power),
      counter:c.counter===null||c.counter===undefined||c.counter===''?null:Number(c.counter),
      attributes:Array.isArray(c.attributes)?c.attributes.map(String):[],
      types:Array.isArray(c.types)?c.types.map(String):[],
      effect:String(c.effect||''),trigger:String(c.trigger||''),
      image:typeof c.image==='string'&&/^https:\/\//.test(c.image)?c.image:''
    })).filter(c=>validId(c.id)&&c.name).sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
    state.catalogVariants=full.filter(c=>c.id!==baseCardId(c.id)&&/(?:_p\d+|_r\d+)+$/i.test(c.id));
    const byBase=new Map();for(const c of full){const base=baseCardId(c.id);if(!byBase.has(base)||c.id===base)byBase.set(base,{...c,id:base});}
    return [...byBase.values()].sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
  }
  async function loadCatalog() {
    const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),20000);
    try{
      let source, lastError;
      for(const url of [SOURCE,SOURCE_BACKUP,SOURCE_FALLBACK]){
        try{const response=await fetch(url,{signal:abort.signal,cache:'default'});if(!response.ok)throw new Error(`HTTP ${response.status}`);source=await response.json();break;}
        catch(err){lastError=err;}
      }
      if(!source)throw lastError||new Error('Catalog unavailable');
      // Audit upstream labels against reviewed names. Never rename inventory,
      // including records whose saved name is only their printed card code.
      const records=Array.isArray(source)?source:Object.entries(source).map(([id,v])=>({...v,id:v?.id||id}));
      const audit=window.CardIdentity?.auditNames(records)||{mismatched:0,examples:[]};
      const cards=normalizeCatalog(source);if(cards.length<200)throw new Error('Incomplete English catalog');
      if(cards.filter(c=>c.types.length||c.effect||c.cost!==null).length<100)throw new Error('Catalog lacks detailed fields');
      state.catalog=cards;state.loaded=true;state.catalogError='';state.catalogLoadedAt=new Date().toLocaleString();
      state.catalogIdentityWarnings=audit.mismatched;
      if(audit.mismatched)console.warn('Catalog names differed from verified identities; retained pinned names:',audit.examples);
      catalogStatus.textContent=`${fmt(cards.length)} English card IDs available`+
        (audit.mismatched?` · ${fmt(audit.mismatched)} source-name warnings (protected)`:'');
      catalogStatus.className=audit.mismatched?'source-status warning':'source-status ready';
      // Catalog processing is read-only and never updates saved collection metadata.
    }catch(err){state.catalog=fallbackCards;state.catalogVariants=[];state.loaded=false;state.catalogIdentityWarnings=0;state.catalogError=err.message;
      catalogStatus.textContent='Catalog offline · limited search';catalogStatus.className='source-status offline';
      toast('Full card catalog unavailable. Saved inventory and decks still work.',true);
    }finally{clearTimeout(timeout);if(state.view!=='scan')render();}
  }
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&sync.user&&!sync.writing)establishCloud({silent:true});
  });
  window.addEventListener('focus',()=>{resumeCameraIfNeeded();if(sync.user&&!sync.writing)establishCloud({silent:true});});
  window.addEventListener('online',()=>{if(sync.user)establishCloud({silent:true});});
  window.addEventListener('offline',()=>{sync.ready=false;syncStatus('Offline · read-only cached collection');});
  setInterval(()=>{if(sync.user&&!document.hidden&&!sync.writing&&!scanner.dialogOpen)establishCloud({silent:true});},90000);
  render();loadCatalog();updateCloudBadge();
  try{sync.config=JSON.parse(localStorage.getItem(CLOUD_KEY)||'null');if(sync.config?.url&&sync.config?.key)connectCloud();}catch(err){console.warn('Cloud config unreadable',err);}
  if(state.view==='catalog')paintCatalog();
})();
