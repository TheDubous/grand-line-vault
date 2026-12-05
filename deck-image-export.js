/* Grand Line Vault v1.4.4 — clean layout for read-only JPG deck sharing.
   Pure collection math is available in Node tests; drawing runs only in the browser. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.DeckImageExport=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  // Share the same read-only canonical printing lookup as Catalog and Inventory.
  const identity=typeof window!=='undefined'?window.CardIdentity:
    (typeof require==='function'?require('./card-identity.js'):null);
  const baseId=value=>identity?.baseId(value)||
    String(value||'').trim().toUpperCase().replace(/(?:_P\d+|_R\d+)+$/g,'');
  const positive=value=>Number.isFinite(Number(value))?Math.max(0,Math.floor(Number(value))):0;
  const safeName=value=>String(value||'Deck').replace(/[^a-z0-9-]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,55).toLowerCase()||'deck';
  function filename(model){return 'grand-line-vault-'+safeName(model.name)+(model.mode==='missing'?'-missing-cards':'-deck')+'.jpg';}
  function buildModel(deck,inventory,catalog,mode='full'){
    if(!deck||!Array.isArray(deck.cards))throw new Error('Choose a deck first.');
    const cardLookup=new Map();
    for(const card of catalog||[]){
      const id=baseId(card.id);
      if(!cardLookup.has(id)||card.id===id)cardLookup.set(id,card);
    }
    const owned=new Map();
    for(const entry of inventory||[]){
      const id=baseId(entry.cardId);
      owned.set(id,(owned.get(id)||0)+positive(entry.qty));
    }
    const getCard=(id,qty)=>{
      const original=cardLookup.get(id)||{};
      return {id,name:String(original.name||id),image:/^https:\/\//i.test(original.image||'')?original.image:'',
        qty,owned:owned.get(id)||0,missing:Math.max(0,qty-(owned.get(id)||0))};
    };
    const merged=new Map();
    for(const entry of deck.cards){
      const id=baseId(entry.cardId),qty=positive(entry.qty);
      if(!id||!qty)continue;
      if(!merged.has(id))merged.set(id,0);
      merged.set(id,merged.get(id)+qty);
    }
    // Preserve caller-supplied sequence (the same ordering shown in Deck Builder).
    const allCards=[...merged].map(([id,qty])=>getCard(id,qty));
    const planned=allCards.reduce((sum,c)=>sum+c.qty,0);
    const leaderId=baseId(deck.leaderId);
    const leader=leaderId?getCard(leaderId,1):null;
    const missingCopies=allCards.reduce((sum,c)=>sum+c.missing,0);
    const unfilled=Math.max(0,50-planned);
    const selectedMode=mode==='missing'?'missing':'full';
    return {
      name:String(deck.name||'Unnamed deck').slice(0,100),mode:selectedMode,leader,
      cards:selectedMode==='missing'?allCards.filter(c=>c.missing>0).map(c=>({...c,qty:c.missing})):allCards,
      planned,unfilled,missingCopies,missingLeader:leader?.missing||0,
      missingTotal:missingCopies+(leader?.missing||0),
      // A missing physical copy is different from an unfilled draft slot.
      selectedCopies:selectedMode==='missing'?missingCopies:planned
    };
  }
  function roundRect(ctx,x,y,w,h,r){
    const radius=Math.min(r,w/2,h/2);
    ctx.beginPath();ctx.moveTo(x+radius,y);ctx.lineTo(x+w-radius,y);
    ctx.quadraticCurveTo(x+w,y,x+w,y+radius);ctx.lineTo(x+w,y+h-radius);
    ctx.quadraticCurveTo(x+w,y+h,x+w-radius,y+h);ctx.lineTo(x+radius,y+h);
    ctx.quadraticCurveTo(x,y+h,x,y+h-radius);ctx.lineTo(x,y+radius);
    ctx.quadraticCurveTo(x,y,x+radius,y);ctx.closePath();
  }
  function fillRound(ctx,x,y,w,h,r,color){
    ctx.fillStyle=color;roundRect(ctx,x,y,w,h,r);ctx.fill();
  }
  function label(ctx,value,x,y,maxWidth,font,color){
    ctx.font=font;ctx.fillStyle=color;
    let text=String(value||'');
    while(text.length>1&&ctx.measureText(text).width>maxWidth)text=text.slice(0,-2)+'…';
    ctx.fillText(text,x,y);
  }
  function paintArt(ctx,image,x,y,w,h,id){
    fillRound(ctx,x,y,w,h,12,'#e6eaee');
    if(image){
      const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
      if(iw&&ih){
        const scale=Math.min(w/iw,h/ih),sw=iw*scale,sh=ih*scale;
        ctx.drawImage(image,x+(w-sw)/2,y+(h-sh)/2,sw,sh);
        return;
      }
    }
    ctx.textAlign='center';
    label(ctx,id,x+w/2,y+h/2,w-18,'bold 25px system-ui, sans-serif','#506071');
    label(ctx,'Artwork unavailable',x+w/2,y+h/2+33,w-15,'17px system-ui, sans-serif','#718191');
    ctx.textAlign='left';
  }
  const proxy=url=>'https://images.weserv.nl/?url='+encodeURIComponent(url)+'&w=500&output=jpg';
  function imageSources(card){
    const official=/^(?:OP|ST|EB|PRB)\d{1,3}-\d{2,4}$|^P-\d{2,4}$/.test(card.id)?
      'https://en.onepiece-cardgame.com/images/cardlist/card/'+encodeURIComponent(card.id)+'.png':'';
    const raw=[card.image,official].filter(Boolean);
    const list=[];
    for(const url of raw){
      // A crossorigin image cannot be drawn to an exportable Canvas without CORS.
      // Try the source directly except for the official site, then a public art-only proxy.
      if(!/^https:\/\/en\.onepiece-cardgame\.com\//i.test(url))list.push(url);
      list.push(proxy(url));
    }
    return [...new Set(list)];
  }
  function tryImage(url,timeoutMs=6500){
    return new Promise(resolve=>{
      const img=new Image();
      let ended=false;
      const finish=ok=>{if(ended)return;ended=true;clearTimeout(timer);img.onload=null;img.onerror=null;resolve(ok?img:null);};
      const timer=setTimeout(()=>finish(false),timeoutMs);
      img.crossOrigin='anonymous';
      img.referrerPolicy='no-referrer';
      img.onload=()=>finish(true);
      img.onerror=()=>finish(false);
      img.src=url;
    });
  }
  async function loadCardArt(card){
    for(const url of imageSources(card)){
      const image=await tryImage(url);
      if(image)return image;
    }
    return null;
  }
  function visibleLeader(model){return model.mode==='missing'&&!model.leader?.missing?null:model.leader;}
  async function getArtMap(model){
    const items=[visibleLeader(model),...model.cards].filter(Boolean);
    const unique=[...new Map(items.map(item=>[item.id,item])).values()];
    const out=new Map();let next=0;
    async function worker(){
      while(next<unique.length){
        const card=unique[next++];
        out.set(card.id,await loadCardArt(card));
      }
    }
    await Promise.all(Array.from({length:Math.min(7,unique.length)},worker));
    return out;
  }
  function draw(model,images){
    const width=1920,margin=88,gap=24,columns=7;
    const cardW=Math.floor((width-2*margin-gap*(columns-1))/columns);
    const artH=Math.round(cardW*1.395),tileH=artH+89,rowH=tileH+27;
    // Leave ample space between the Leader's code and the MAIN DECK heading.
    const showLeader=model.mode==='full'||Boolean(visibleLeader(model));
    const gridY=showLeader?748:340,rows=Math.ceil(model.cards.length/columns);
    const height=gridY+Math.max(1,rows)*rowH+64;
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw new Error('Your browser cannot create a JPG preview.');
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#d5dce5';ctx.fillRect(0,0,width,4);
    ctx.textBaseline='alphabetic';ctx.textAlign='left';

    // Exported images are unbranded. Only the user's deck name is the title.
    label(ctx,model.name,margin,115,width-2*margin,'bold 64px system-ui, sans-serif','#17202b');
    fillRound(ctx,margin,146,width-2*margin,84,18,'#e8ecf1');
    const status=model.mode==='missing'?'WANTED  ·  '+model.missingTotal+' physical copies missing':
      'MAIN DECK  ·  '+model.planned+'/50 cards';
    label(ctx,status,margin+28,194,width-2*margin-56,'bold 32px system-ui, sans-serif','#17202b');
    const summary=model.unfilled>0?model.unfilled+' unfilled draft slots (cards not chosen yet)':
      model.mode==='missing'?'Based on your shared physical inventory':'Complete 50-card main-deck list';
    label(ctx,summary,margin+28,218,width-2*margin-56,'20px system-ui, sans-serif','#6c7584');

    // Compact Leader card block: artwork and code together on the left,
    // name and physical ownership message grouped beside it.
    if(showLeader){
    label(ctx,'LEADER',margin,275,350,'bold 25px system-ui, sans-serif','#536173');
    const leaderPanelY=296,leaderPanelH=314,leaderPanelW=830;
    const leaderX=margin+20,leaderY=leaderPanelY+17,leaderW=180,leaderH=251;
    fillRound(ctx,margin,leaderPanelY,leaderPanelW,leaderPanelH,18,'#ffffff');
    if(model.leader){
      paintArt(ctx,images.get(model.leader.id),leaderX,leaderY,leaderW,leaderH,model.leader.id);
      // Code baseline is safely below the artwork and inside the Leader panel.
      label(ctx,model.leader.id,leaderX,leaderPanelY+295,leaderW,'bold 24px system-ui, sans-serif','#17202b');
      label(ctx,model.leader.name,leaderX+226,leaderY+82,leaderPanelW-264,'bold 37px system-ui, sans-serif','#17202b');
      const leaderStatus=model.leader.missing?'x1 · Leader missing from physical collection':'Leader in physical collection';
      label(ctx,leaderStatus,leaderX+226,leaderY+130,leaderPanelW-264,'23px system-ui, sans-serif','#657386');
    }else{
      fillRound(ctx,leaderX,leaderY,leaderW,leaderH,12,'#e7ebf0');
      label(ctx,'No Leader',leaderX+15,leaderY+122,leaderW-25,'bold 24px system-ui, sans-serif','#586373');
      label(ctx,'Leader not selected',leaderX+226,leaderY+82,leaderPanelW-264,'bold 37px system-ui, sans-serif','#17202b');
    }

    }
    // Separate section heading and divider; nothing intersects the Leader code.
    const block=model.mode==='missing'?'MISSING CARDS':'MAIN DECK';
    label(ctx,block,margin,gridY-70,width-2*margin,'bold 29px system-ui, sans-serif','#17202b');
    ctx.fillStyle='#d5dce5';ctx.fillRect(margin,gridY-48,width-2*margin,2);
    if(!model.cards.length){
      fillRound(ctx,margin,gridY+28,width-2*margin,158,20,'#fff');
      const msg=model.mode==='missing'?'No missing physical copies among the cards in this draft.':'No main-deck cards selected yet.';
      label(ctx,msg,margin+34,gridY+112,width-2*margin-68,'29px system-ui, sans-serif','#556272');
    }
    for(let i=0;i<model.cards.length;i++){
      const c=model.cards[i],col=i%columns,row=Math.floor(i/columns);
      const x=margin+col*(cardW+gap),y=gridY+row*rowH;
      fillRound(ctx,x,y,cardW,tileH,16,'#ffffff');
      paintArt(ctx,images.get(c.id),x+8,y+8,cardW-16,artH-2,c.id);
      fillRound(ctx,x+cardW-75,y+17,62,43,12,'#17202b');
      ctx.textAlign='center';
      label(ctx,'x'+c.qty,x+cardW-44,y+47,55,'bold 28px system-ui, sans-serif','#ffffff');
      ctx.textAlign='left';
      label(ctx,c.id,x+12,y+artH+35,cardW-24,'bold 25px system-ui, sans-serif','#1d2633');
      label(ctx,c.name,x+12,y+artH+70,cardW-24,'21px system-ui, sans-serif','#667487');
    }
    return canvas;
  }
  async function renderJpeg(model){
    if(!model)throw new Error('No deck was supplied.');
    const images=await getArtMap(model);
    const canvas=draw(model,images);
    const blob=await new Promise((resolve,reject)=>{
      canvas.toBlob(file=>file?resolve(file):reject(new Error('JPG encoding failed.')),'image/jpeg',0.92);
    });
    const referenced=[visibleLeader(model),...model.cards].filter(Boolean);
    return {blob,missingArt:referenced.filter(c=>!images.get(c.id)).length,width:canvas.width,height:canvas.height};
  }
  return {baseId,buildModel,filename,renderJpeg};
});