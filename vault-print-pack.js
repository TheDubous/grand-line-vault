/* v1.4.8 — A4 box divider / cut-label / illustrated sorting-sheet PDFs.
   Browser-only, read-only. Uses pinned jsPDF; no Supabase, scanner or collection writes. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.VaultPrintPack=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const LIBRARY='https://cdnjs.cloudflare.com/ajax/libs/jspdf/3.0.3/jspdf.umd.min.js';
  const FORMATS=['full','dividers','labels','sheets'];
  const STYLES=['small','large'];
  const ORIENTATIONS=['portrait','landscape'];
  const safe=value=>String(value??'').trim();
  const pdfText=value=>safe(value).replace(/[^\x20-\x7E\u00A0-\u00FF]/g,'-');
  const label=value=>pdfText(value).replace(/\s+/g,' ').slice(0,200);
  const filename=(boxName,kind)=>'vault-'+safe(boxName||'box').replace(/[^a-z0-9-]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,55).toLowerCase()+'-'+kind+'-print-pack.pdf';
  function options(input={}){
    return {
      format:FORMATS.includes(input.format)?input.format:'full',
      style:STYLES.includes(input.style)?input.style:'small',
      orientation:ORIENTATIONS.includes(input.orientation)?input.orientation:'portrait',
      section:safe(input.section)||'all',
      images:input.images!==false,
      quantities:input.quantities!==false,
      ranges:input.ranges!==false,
      cutlines:input.cutlines!==false
    };
  }
  function selectedSections(plan,opts){
    if(!plan||!Array.isArray(plan.sections))throw Error('No sorting plan supplied.');
    return (opts.section==='all'?plan.sections:plan.sections.filter(s=>s.id===opts.section))
      .filter(s=>Array.isArray(s.rows)&&s.rows.length);
  }
  function a4Dimensions(orientation){
    return orientation==='landscape'?{w:297,h:210}:{w:210,h:297};
  }
  // Coordinates use millimetres, which are printable at 100% scale on A4.
  function grid(orientation,kind,style){
    const {w,h}=a4Dimensions(orientation),margin=12,top=31,bottom=15,gap=5;
    const block=kind==='labels'?{w:86,h:24}:style==='large'?{w:88,h:112}:{w:78,h:98};
    const columns=Math.max(1,Math.floor((w-2*margin+gap)/(block.w+gap)));
    const rows=Math.max(1,Math.floor((h-top-bottom+gap)/(block.h+gap)));
    const startX=Math.max(margin,(w-(columns*block.w+(columns-1)*gap))/2);
    return {...block,columns,rows,perPage:columns*rows,startX,top,gap,pageWidth:w,pageHeight:h};
  }
  function pagePlan(plan,input={}){
    const opts=options(input),sections=selectedSections(plan,opts);
    const pages=[];
    for(const kind of opts.format==='full'?['dividers','labels','sheets']:[opts.format]){
      if(kind==='sheets'){
        if(sections.length)pages.push({kind,sections:sections.length,rows:sections.reduce((n,s)=>n+s.rows.length,0)});
        continue;
      }
      const g=grid(opts.orientation,kind,opts.style);
      for(let offset=0;offset<sections.length;offset+=g.perPage)
        pages.push({kind,sections:sections.slice(offset,offset+g.perPage).map(s=>s.id),layout:g});
    }
    return pages;
  }
  let loading=null;
  function loadPdfLibrary(){
    if(typeof window==='undefined'||typeof document==='undefined')return Promise.reject(Error('PDF generation requires a browser.'));
    if(window.jspdf?.jsPDF)return Promise.resolve(window.jspdf.jsPDF);
    if(loading)return loading;
    loading=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src=LIBRARY;s.async=true;s.crossOrigin='anonymous';
      const timer=setTimeout(()=>{s.remove();reject(Error('PDF library load timed out. Check your internet connection.'));},15000);
      s.onload=()=>{clearTimeout(timer);const jsPDF=window.jspdf?.jsPDF;
        if(jsPDF)resolve(jsPDF);else reject(Error('PDF library failed to initialize.'));};
      s.onerror=()=>{clearTimeout(timer);reject(Error('Could not load the PDF library. Check your connection.'));};
      document.head.appendChild(s);
    }).catch(err=>{loading=null;throw err;});
    return loading;
  }
  const proxy=url=>'https://images.weserv.nl/?url='+encodeURIComponent(url)+'&w=240&output=jpg';
  function getImage(url,timeoutMs=3400){
    return new Promise(resolve=>{
      if(!/^https:\/\//i.test(url)){resolve(null);return;}
      const image=new Image();let done=false;
      const finish=valid=>{if(done)return;done=true;clearTimeout(timer);image.onload=image.onerror=null;resolve(valid?image:null);};
      const timer=setTimeout(()=>finish(false),timeoutMs);
      image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';
      image.onload=()=>finish(true);image.onerror=()=>finish(false);image.src=url;
    });
  }
  async function thumbnail(url){
    for(const source of [url,proxy(url)]){
      const img=await getImage(source);
      if(!img)continue;
      try{
        const canvas=document.createElement('canvas');canvas.width=112;canvas.height=156;
        const ctx=canvas.getContext('2d');if(!ctx)continue;
        ctx.fillStyle='#fff';ctx.fillRect(0,0,112,156);
        const scale=Math.min(112/img.naturalWidth,156/img.naturalHeight);
        const width=img.naturalWidth*scale,height=img.naturalHeight*scale;
        ctx.drawImage(img,(112-width)/2,(156-height)/2,width,height);
        return canvas.toDataURL('image/jpeg',0.66);
      }catch{}
    }
    return null;
  }
  async function loadArt(sections,opts,progress){
    const images=new Map();
    if(!opts.images||opts.format==='labels')return images;
    const rows=sections.flatMap(s=>s.rows).filter(r=>r.image);
    const unique=[...new Map(rows.map(r=>[r.cardId,r.image])).entries()];
    let next=0,finished=0;
    async function worker(){
      while(next<unique.length){
        const [id,url]=unique[next++];
        images.set(id,await thumbnail(url));
        finished++;
        if(progress)progress({stage:'art',done:finished,total:unique.length});
      }
    }
    await Promise.all(Array.from({length:Math.min(5,unique.length)},worker));
    return images;
  }
  function fit(doc,text,width,size=13){
    let out=label(text);doc.setFontSize(size);
    while(out.length>1&&doc.getTextWidth(out)>width)out=out.slice(0,-2)+'..';
    return out;
  }
  function header(doc,title,subtitle,dim){
    doc.setFillColor(245,244,248);doc.rect(0,0,dim.w,23,'F');
    doc.setFont('helvetica','bold');doc.setTextColor(34,43,59);
    doc.setFontSize(15);doc.text(fit(doc,title,dim.w-24,15),12,11);
    doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(99,106,119);
    doc.text(fit(doc,subtitle,dim.w-24,9),12,18);
  }
  function trim(doc,x,y,w,h,enabled){
    if(!enabled)return;
    doc.setDrawColor(85,92,102);doc.setLineWidth(0.25);
    doc.setLineDashPattern?.([1.8,1.5],0);doc.rect(x,y,w,h,'S');
    doc.setLineDashPattern?.([],0);
  }
  function drawDivider(doc,section,x,y,g,opts,art){
    const w=g.w,h=g.h;doc.setFillColor(252,251,253);doc.rect(x+0.6,y+0.6,w-1.2,h-1.2,'F');
    doc.setFillColor(46,57,79);doc.rect(x+1.5,y+1.5,w-3,17,'F');
    doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');
    doc.setFontSize(16);doc.text(fit(doc,section.id,w-14,16),x+6,y+12.7);
    doc.setTextColor(38,45,57);doc.setFontSize(opts.style==='large'?16:14);
    doc.text(fit(doc,section.label,w-11,opts.style==='large'?16:14),x+5.5,y+26);
    const first=section.rows[0],last=section.rows.at(-1);
    doc.setTextColor(94,103,116);doc.setFont('helvetica','normal');doc.setFontSize(9);
    if(opts.ranges)doc.text(fit(doc,first.baseId+(first.baseId===last.baseId?'':'  -  '+last.baseId),w-11,9),x+5.5,y+33);
    if(opts.quantities)doc.text(section.copies+' physical copies  /  '+section.rows.length+' records',x+5.5,y+41);
    const maxY=y+h-7;
    const thumbnails=opts.images?section.rows.filter(r=>art.get(r.cardId)).slice(0,opts.style==='large'?3:2):[];
    if(thumbnails.length){
      // Never cross a cut line on narrow dividers.
      const ht=Math.min(opts.style==='large'?44:35,maxY-y-48,
        (w-12-(thumbnails.length-1)*3)/thumbnails.length/0.71),tw=ht*0.71;
      thumbnails.forEach((r,i)=>{
        const tx=x+6+i*(tw+3);
        doc.addImage(art.get(r.cardId),'JPEG',tx,y+47,tw,ht,undefined,'FAST');
      });
    }else{
      doc.setTextColor(122,130,140);doc.setFontSize(9);
      doc.text('Cut on outline - insert in box',x+5.5,y+h-10);
    }
    if(opts.images&&section.rows.some(r=>r.artStatus==='representative')){
      doc.setFontSize(7);doc.setTextColor(117,107,117);doc.text('Some artwork is representative only',x+5.5,Math.min(maxY,y+94));
    }
    trim(doc,x,y,w,h,opts.cutlines);
  }
  function drawLabel(doc,section,x,y,g,opts){
    const w=g.w,h=g.h;
    doc.setFillColor(247,246,250);doc.rect(x+0.5,y+0.5,w-1,h-1,'F');
    doc.setFillColor(43,54,76);doc.rect(x+1.5,y+1.5,15,h-3,'F');
    doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(11);
    doc.text(section.id,x+3.1,y+14.2);
    doc.setTextColor(37,44,55);
    doc.setFontSize(11);doc.text(fit(doc,section.label,w-22,11),x+20,y+10);
    doc.setTextColor(93,100,111);doc.setFont('helvetica','normal');doc.setFontSize(8);
    const first=section.rows[0],last=section.rows.at(-1);
    const sub=(opts.ranges?first.baseId+(first.baseId===last.baseId?'':' - '+last.baseId):'')+
      (opts.quantities?(opts.ranges?'  /  ':'')+section.copies+' copies':'');
    doc.text(fit(doc,sub,w-22,8),x+20,y+17);
    trim(doc,x,y,w,h,opts.cutlines);
  }
  function drawSheetRows(doc,sections,box,opts,dim,startPage){
    let pageCount=startPage,docY=0;
    const rowHeight=opts.images?17.8:11.2;
    const addPage=(heading)=>{
      if(pageCount)doc.addPage();
      pageCount++;header(doc,box+' - sorting checklist',heading,dim);docY=30;
    };
    addPage('Tick each row after physically placing its cards. Proposed positions only.');
    for(const section of sections){
      if(docY>dim.h-34)addPage('Sorting checklist - continued');
      doc.setFillColor(234,238,245);doc.rect(12,docY,dim.w-24,9,'F');
      doc.setTextColor(43,51,66);doc.setFont('helvetica','bold');doc.setFontSize(10);
      doc.text(fit(doc,section.id+'  '+section.label,dim.w-49,10),15,docY+6.2);
      docY+=11;
      for(const row of section.rows){
        if(docY+rowHeight>dim.h-13){addPage(section.id+'  '+section.label+' - continued');}
        doc.setDrawColor(166,173,184);doc.setLineWidth(0.2);doc.rect(14,docY+3,4,4);
        const hasArt=opts.images&&Boolean(doc._vaultImages?.get(row.cardId));
        const textX=hasArt?33:23;
        if(hasArt)doc.addImage(doc._vaultImages.get(row.cardId),'JPEG',21,docY+0.4,10.4,14.4,undefined,'FAST');
        doc.setTextColor(43,53,69);doc.setFont('helvetica','bold');doc.setFontSize(9.2);
        doc.text(fit(doc,row.position+'  '+row.cardId,dim.w-textX-26,9.2),textX,docY+5);
        doc.setFont('helvetica','normal');doc.setTextColor(98,105,117);doc.setFontSize(8);
        const qty=opts.quantities?'x'+row.qty+'  ':'';
        doc.text(fit(doc,qty+row.name,dim.w-textX-26,8),textX,docY+(opts.images?10:9));
        if(row.artStatus==='representative'&&hasArt){
          doc.setFontSize(6);doc.text('Base art - exact printing unverified',textX,docY+14.5);
        }
        doc.setTextColor(43,53,69);doc.setFont('helvetica','bold');
        doc.text(fit(doc,opts.quantities?'x'+row.qty:'',18,10),dim.w-27,docY+6);
        doc.setDrawColor(231,233,238);doc.line(12,docY+rowHeight,dim.w-12,docY+rowHeight);
        docY+=rowHeight;
      }
      docY+=3;
    }
    return pageCount;
  }
  async function createPdf(plan,boxName,input={},progress){
    const opts=options(input),sections=selectedSections(plan,opts);
    if(!sections.length)throw Error('No cards in the selected box/section.');
    const PDF=await loadPdfLibrary();
    const images=await loadArt(sections,opts,progress);
    const doc=new PDF({orientation:opts.orientation,unit:'mm',format:'a4',compress:true});
    const dim=a4Dimensions(opts.orientation);
    let pages=0;
    const newPage=(title,sub)=>{
      if(pages)doc.addPage();
      pages++;header(doc,title,sub,dim);
    };
    const types=opts.format==='full'?['dividers','labels','sheets']:[opts.format];
    for(const kind of types){
      if(kind==='sheets'){
        // Draw pages via the same jsPDF document, preserving page numbering.
        doc._vaultImages=images;
        pages=drawSheetRows(doc,sections,boxName,opts,dim,pages);
        delete doc._vaultImages;
        continue;
      }
      const g=grid(opts.orientation,kind,opts.style);
      for(let offset=0;offset<sections.length;offset+=g.perPage){
        newPage(boxName+' - '+(kind==='dividers'?'cut-out dividers':'cut-out labels'),
          'A4 '+opts.orientation+' - print at 100% / actual size, cut dashed edges.');
        sections.slice(offset,offset+g.perPage).forEach((section,i)=>{
          const x=g.startX+(i%g.columns)*(g.w+g.gap);
          const y=g.top+Math.floor(i/g.columns)*(g.h+g.gap);
          if(kind==='dividers')drawDivider(doc,section,x,y,g,opts,images);
          else drawLabel(doc,section,x,y,g,opts);
        });
      }
    }
    const total=doc.internal.getNumberOfPages();
    for(let i=1;i<=total;i++){
      doc.setPage(i);doc.setTextColor(129,134,143);doc.setFont('helvetica','normal');doc.setFontSize(8);
      doc.text('Page '+i+' / '+total+'  |  Digital inventory unchanged',dim.w-12,dim.h-7,{align:'right'});
    }
    const blob=doc.output('blob');
    if(!blob||blob.size<100)throw Error('Generated PDF was empty.');
    const artMissing=opts.images?[...new Set(sections.flatMap(s=>s.rows).map(r=>r.cardId))].filter(id=>!images.get(id)).length:0;
    if(progress)progress({stage:'complete',done:total,total});
    return {blob,pages:total,artMissing,filename:filename(boxName,opts.format),sections:sections.length};
  }
  return {LIBRARY,options,grid,a4Dimensions,pagePlan,selectedSections,filename,loadPdfLibrary,createPdf};
});