'use strict';
async function decrypt(secret){
  const response=await fetch('reports.bin',{cache:'no-store',redirect:'error',credentials:'omit'});
  if(!response.ok)throw new TypeError('Bundle unavailable');
  const raw=new Uint8Array(await response.arrayBuffer()),text=new TextEncoder(),decoder=new TextDecoder();
  if(decoder.decode(raw.slice(0,4))!=='RPT1')throw new TypeError('Invalid bundle');
  const material=await crypto.subtle.importKey('raw',text.encode(secret),'PBKDF2',false,['deriveKey']);
  const derived=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:raw.slice(4,20),iterations:600000},material,{name:'AES-GCM',length:256},false,['decrypt']);
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.slice(20,32),additionalData:text.encode('report-bundle:v1')},derived,raw.slice(32));
  return JSON.parse(decoder.decode(clear));
}

const el=(q)=>document.querySelector(q);
let busy=false;
el('#unlock').onsubmit=async event=>{
 event.preventDefault();
 if(busy)return;
 busy=true;
 const field=el('#password'),message=el('#message'),secret=field.value.trim();
 const lockNodes=[...document.body.childNodes];
 field.value='';message.textContent='Opening…';
 try {
   const data=await decrypt(secret);
   const template=document.createElement('template');
   template.innerHTML=data.body;
   document.body.replaceChildren(template.content);
   const saved = getResearchLanguage();
   if(saved==='ru') document.querySelector('#lang-ru').checked=true;
   document.documentElement.lang=saved;
   mountResearch();
   initJade();
   applyStudyView();
   syncResearch();
 } catch(error) {
   if(!message.isConnected){document.body.classList.remove('jade-ready');document.body.replaceChildren(...lockNodes);}
   message.textContent=error.name==='OperationError'?'Password did not match.':'Could not open report.';
 } finally {busy=false;}
};
document.addEventListener('change',event=>{
 if(event.target.name==='language'){
  const locale=event.target.id==='lang-ru'?'ru':'en';
  document.documentElement.lang=locale;
  try { localStorage.setItem('mamu-analytics-language',locale); } catch {}
  syncResearch();
  applyStudyView();
 }
});
document.addEventListener('click',e=>{let b=e.target.closest('button[data-tab],button[data-study]');if(!b)return;let k=b.dataset.tab?'tab':'study',v=b.dataset[k],p=k==='tab'?'page':'studyPage';document.querySelectorAll('button[data-'+k+']').forEach(x=>x.classList.toggle('active',x.dataset[k]===v));document.querySelectorAll(k==='tab'?'[data-page]':'[data-study-page]').forEach(x=>x.hidden=x.dataset[p]!==v);});document.addEventListener('click',e=>{for(const k of ['period','mode']){let b=e.target.closest('button[data-'+k+']');if(!b)continue;let v=b.dataset[k];document.querySelectorAll('button[data-'+k+']').forEach(x=>x.classList.toggle('active',x.dataset[k]===v));document.querySelectorAll('[data-'+k+'-page]').forEach(x=>x.hidden=x.getAttribute('data-'+k+'-page')!==v);}});document.addEventListener('change',e=>{if(!e.target.matches('.history'))return;let v=e.target.value;document.querySelectorAll('.history').forEach(x=>x.value=v);document.querySelectorAll('[data-history]').forEach(x=>x.hidden=x.dataset.history!==v);});

const researchViews=new Map();
function getResearchLanguage(){
  try { return localStorage.getItem('mamu-analytics-language')==='ru'?'ru':'en'; }
  catch { return 'en'; }
}
function mountResearch(){
  for(const pane of document.querySelectorAll('main[lang] [data-reading-slot]')){
    const prefix='reader-'+pane.closest('main').lang+'-'+pane.dataset.readingSlot+'-';
    const keys=new Map();
    for(const node of pane.querySelectorAll('[id]')){
      keys.set(node.id,prefix+node.id);
      node.id=keys.get(node.id);
    }
    for(const node of pane.querySelectorAll('[href^="#"],[aria-labelledby],[aria-describedby]')){
      const hash=node.getAttribute('href')?.slice(1);
      if(keys.has(hash))node.setAttribute('href','#'+keys.get(hash));
      for(const key of ['aria-labelledby','aria-describedby']){
        const ids=node.getAttribute(key);
        if(ids)node.setAttribute(key,ids.split(/\s+/).map(id=>keys.get(id)||id).join(' '));
      }
    }
  }
  for(const id of ['ac','fc']){
    const template=document.querySelector('#research-source-'+id);
    if(template) {
      researchViews.set(id,template.content.firstElementChild);
      template.remove();
    }
  }
}
function syncResearch(){
  const locale=document.documentElement.lang;
  for(const [id,view] of researchViews){
    const slot=document.querySelector('.report.'+locale+' [data-research-slot="'+id+'"]');
    if(!slot)continue;
    for(const pane of view.querySelectorAll('[data-research-locale]'))pane.hidden=pane.dataset.researchLocale!==locale;
    if(view.parentElement!==slot)slot.append(view);
  }
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-study]')) { syncResearch(); applyStudyView(); window.scrollTo(0,0); }
  const button=e.target.closest('[data-read-mode]');
  if(button) {
    chosenStudyView=button.dataset.readMode;
    try { localStorage.setItem('mamu-study-view',chosenStudyView); } catch {}
    applyStudyView();
  }
});

function storedStudyView(){
  try {
    const stored=localStorage.getItem('mamu-study-view');
    return stored==='original'||stored==='reading'?stored:null;
  } catch { return null; }
}
let chosenStudyView=storedStudyView();
const phoneStudyView=matchMedia('(max-width: 600px)');
phoneStudyView.addEventListener('change',()=>{if(!chosenStudyView)applyStudyView();});
function applyStudyView(){
  const mode=chosenStudyView||(phoneStudyView.matches?'reading':'original');
  document.querySelectorAll('[data-research-slot]').forEach(el=>el.hidden=mode!=='original');
  document.querySelectorAll('[data-reading-slot]').forEach(el=>el.hidden=mode!=='reading');
  document.querySelectorAll('[data-read-mode]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.readMode===mode)));
}
let pageTap=null;
document.addEventListener('pointerdown',e=>{
  pageTap=e.isPrimary && e.target.closest('.rs-paper') ? {x:e.clientX,y:e.clientY} : null;
});
document.addEventListener('pointercancel',()=>{pageTap=null;});
document.addEventListener('click',e=>{
  const paper=e.target.closest('.rs-paper');
  const start=pageTap;
  pageTap=null;
  if(!paper||!start||e.target.closest('a,button')||Math.hypot(e.clientX-start.x,e.clientY-start.y)>10)return;
  const report=paper.closest('.mamu-source-report');
  const fit=report.querySelector('.rs-zoom1');
  const next=fit.checked?report.querySelector('.rs-zoom2'):fit;
  next.click();
  if(next===fit)report.querySelectorAll('.rs-page').forEach(page=>{page.scrollLeft=0;});
});

const JadeStyle="body.jade-ready{background:#090f0d;color-scheme:dark}\nbody.jade-ready .report{color:#f4f6f2;background:#111917;max-width:520px;padding-inline:clamp(11px,4vw,19px);overflow-wrap:anywhere}\nbody.jade-ready .report header{background:radial-gradient(ellipse 90% 70% at 9% 0%,#2a4938,transparent)}\nbody.jade-ready .report .topnav,body.jade-ready .report .topnav button{background:none;color:#c4d3cc}\nbody.jade-ready .report .topnav{border-bottom:1px solid #394d46;border-radius:0}\nbody.jade-ready .report .topnav button.active{color:#f4f6f2;border-bottom:2px solid #ddebe4;border-radius:0}\nbody.jade-ready .language label{border-color:#94b6a5;color:#c7e4d5}\nbody.jade-ready #lang-en:checked~.language label[for=lang-en],body.jade-ready #lang-ru:checked~.language label[for=lang-ru]{background:#92dbb5;color:#11211b}\n.jade{font:14px/1.42 system-ui,sans-serif;font-variant-numeric:tabular-nums}\n.jade *{box-sizing:border-box;min-width:0}.jade [hidden]{display:none!important}\n.jade button,.jade select,.jade input,.jade summary{font:inherit;color:inherit}\n.jade button{cursor:pointer;min-height:43px;border:1px solid #456158;background:#1c2a27;border-radius:9px;padding:6px 8px;touch-action:manipulation;white-space:normal}\n.jade button:disabled{opacity:.36;cursor:default}\n.jade :is(button,summary,input,select,[role=button]):focus-visible{outline:2px solid #9fe0bd;outline-offset:2px}\n.j-period{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:12px 0}\n.j-period button{border-radius:24px;text-align:center;color:#bdcfc6;padding-inline:4px;min-height:35px}\n.j-period button[aria-pressed=true],.j-cal-grid button[aria-pressed=true],.j-month-grid button[aria-pressed=true]{background:#354f44;color:#f4f6f2;border-color:#ddebe4;font-weight:700}\n.j-date-frame{text-align:center;background:#20382f;border:1px solid #456158;border-radius:13px;padding:4px 5px;margin:8px 0 10px}\n.j-date-flat{background:transparent;border-color:#31493f}\n.j-date-row{display:flex;align-items:center;justify-content:space-between;gap:5px}\n.j-date-row .j-date-pick{flex:1;background:none;border:0;font-weight:700;font-size:clamp(13px,4.6vw,19px)}\n.j-date-row .j-arrow{color:#92dbb5;border:0;background:none;font-size:23px;min-width:40px}\n.j-basis{margin:0 4px 7px;color:#bdd0c7;font-size:12px}\n.j-calendar{padding:8px;background:#1c2a27;border-radius:10px}\n.j-cal-grid,.j-month-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));text-align:center;gap:3px}\n.j-month-grid{grid-template-columns:repeat(3,minmax(0,1fr))}\n.j-cal-grid>.j-cal-week{grid-column:span 7}\n.j-cal-grid button{position:relative;padding:6px 1px 9px;border:0;font-size:12px}\n.j-cal-grid [data-j-state=ready]:after,.j-cal-grid [data-j-state=partial]:after,.j-cal-grid [data-j-state=error]:after{content:'';position:absolute;bottom:3px;left:calc(50% - 2px);width:5px;height:5px;border-radius:50%;background:#92dbb5}\n.j-cal-grid [data-j-state=partial]:after{background:#efc681}.j-cal-grid [data-j-state=error]:after{background:#ff9b94}\n.j-alert{background:#393327;color:#efc681;margin:10px 0;padding:10px 12px;border-radius:10px}\n.j-hero{background:#20382f;border:1px solid #456158;border-radius:16px;padding:10px 12px;margin:14px 0}\n.j-hero>strong{display:block;font-size:clamp(24px,7vw,32px);font-weight:700}\n.j-hero p{font-size:12px;color:#d4e6df;margin:8px 0}\n.j-tree{padding:0 8px 15px}.j-pair,.j-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}\n.j-branch{position:relative;margin-top:12px}\n.j-branch:before{position:absolute;content:'';top:-8px;left:25%;width:50%;height:7px;border:1px solid #85a497;border-bottom:none}\n.j-tile,.j-factor-card{background:#1c2a27;border:1px solid #394d46;border-radius:10px;padding:7px 8px;display:grid}\n.j-tile>span{color:#b3c5bd;font-size:12px}.j-tile>strong{font-size:clamp(16px,5vw,22px)}\n.j-positive{color:#92dbb5!important}.j-negative{color:#ff9b94!important}.j-muted{color:#bfd0c7;font-size:12px}\n.jade section{padding:6px 7px 13px;margin:9px 0;border-top:1px solid #394d46}\n.jade section h2{font-size:clamp(17px,5vw,22px);border-left:4px solid #90c9b2;padding-left:8px}\n.j-tint{background:radial-gradient(ellipse at top left,#223f35,#172722 76%,#16221e);border-radius:11px}\n.j-row{display:flex;align-items:baseline;justify-content:space-between;gap:3px 12px;padding:8px 0;flex-wrap:wrap;border-bottom:1px solid #394d46}\n.j-row>span{flex:1 1 8rem}.j-row>small{flex-basis:100%;color:#bdd0c7}\n.jade .j-fold,[data-jade-originals] .j-fold{border:1px solid #3a564c;background:#162722;border-radius:10px;padding:4px 8px;margin:6px 0}\n.jade .j-fold summary,[data-jade-originals] .j-fold summary{cursor:pointer;min-height:38px;padding:6px 0;line-height:1.4}\n.jade .j-fold .j-fold{background:#1b3029}\n.jade .j-factor-card{padding:6px;border-color:#4a6459;background:#223a32}\n.j-factor-card p{margin:3px 0;font-size:12px;color:#d4e6df}\n.j-factor-card>*{inline-size:100%;overflow-wrap:anywhere}\n.j-nested{margin:10px 0;border-left:2px solid #81bea5;padding-left:8px}\n.j-top-item{padding-block:5px;border-bottom:1px solid #3a564c;font-size:12px}\n.j-top-item>b,.j-two small{display:block}\n.jade button.j-pill{width:100%;border:1px solid #729a86;border-radius:15px;margin:5px 0;text-align:center}\n.j-plot{min-height:80px;margin:10px 0}.j-plot svg{width:100%;height:auto;display:block}\n.j-metrics{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,1fr));gap:4px;font-size:clamp(10px,2.9vw,13px);align-items:center;overflow-wrap:anywhere}\n.j-metrics>*:not(:first-child){text-align:right}\n.j-category button{width:100%;display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,.75fr) minmax(0,.8fr);gap:5px;text-align:left;background:#1c2a27;color:#f4f6f2;margin:4px 0;font-size:clamp(11px,3.4vw,14px)}\n.j-category button>strong,.j-category button>b{text-align:right}\n.j-category-panel{padding:4px 9px;margin:0 0 7px;background:#20352e;border-radius:8px}\n.j-filter{display:grid;gap:4px}.j-filter input,.j-filter select{width:100%;font-size:16px;background:#1d352e;border:1px solid #57796d;padding:7px;color:#def3e9;border-radius:8px}\n.j-filter label{color:#bdd0c7;font-size:12px;margin-top:5px}\n.j-original{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;max-width:100%}\n@media(max-width:360px){.jade{font-size:13px}.j-chart{margin-inline:0}.j-category button{padding-inline:4px}.j-pair,.j-two{gap:5px}}\n.j-before{display:grid;gap:2px;padding:2px 4px 4px}.j-before small{color:#bdd0c7}.j-factor-card summary{font-weight:650}\n";
/* Jade accounting and calendar arithmetic. Currency is held in integer IDR cents. */
const Skin33=".j33{margin:auto;max-width:404px;container-type:inline-size;background:#111917;color:#f4f6f2;font:14px/1.4 MamuInter,system-ui,sans-serif;overflow:hidden;border-radius:12px;font-variant-numeric:tabular-nums}\n.j33 *{box-sizing:border-box}\n.j33 button{background:none;border:0;color:inherit;font:inherit;padding:0;text-align:inherit;cursor:pointer;touch-action:manipulation}\n.j33 button:active{opacity:.72}\n.j33 button:focus-visible{outline:2px solid #92dbb5;outline-offset:-2px}\n.j33 header{padding:10px 4% 19px;background:radial-gradient(ellipse 90% 40% at 9% 0%,#2a4938,transparent)}\n.j33 .flex,.j33 .row,.j33 .title{display:flex;align-items:center;justify-content:space-between;gap:6px}\n.j33 .brand{font-size:21px;font-weight:700}\n.j33 .brand span{font-size:18px;color:#b3c5bd;font-weight:400}\n.j33 .langs button{min-width:36px;text-align:center;height:42px}\n.j33 .langs,.j33 nav,.j33 .muted,.j33 .row{color:#b3c5bd}\n.j33 [aria-pressed=true]{font-weight:700;color:#f4f6f2}\n.j33 nav{display:flex;justify-content:space-between;border-bottom:1px solid #394d46;font-size:clamp(13px,3.74cqw,15px)}\n.j33 nav button{height:40px;border-bottom:2px solid transparent}\n.j33 nav button[aria-pressed=true]{border-color:#ddebe4}\n.j33 .period{display:flex;gap:5px;margin:10px 3px 12px}\n.j33 .period button{flex:1;background:#1c2a27;color:#b3c5bd;text-align:center;border-radius:24px;height:35px;margin:5px 0;font-size:clamp(12px,3.5cqw,14px)}\n.j33 .period button[aria-pressed=true]{background:#354f44;color:#f4f6f2;border:1px solid #ddebe4;font-weight:700}\n.j33 .date{font-size:clamp(15px,4.73cqw,19px);font-weight:700}\n.j33 .badge{font-size:clamp(11px,3.22cqw,13px);padding:6px 10px;color:#efc681;background:#393327;border-radius:22px}\n.j33 .box,.j33 .tile,.j33 .hero{background:#1c2a27;border:1px solid #394d46;border-radius:13px;padding:4px 14px;width:100%}\n.j33 .hero{background:#20382f;border-radius:16px;padding:11px 14px 5px;margin-top:14px;display:block}\n.j33 .amount{font-size:clamp(24px,8.45cqw,34px);font-weight:700}\n.j33 .big{font-size:clamp(18px,5.5cqw,22px);font-weight:700}\n.j33 .pos{color:#92dbb5}.j33 .neg{color:#ff9b94}.j33 .warn{color:#efc681}\n.j33 .hero .muted{display:block;margin:3px 0 9px}\n.j33 .hero .foot{border-top:1px solid #456158;padding:8px 0;font-size:clamp(11px,3.46cqw,14px)}\n.j33 header{--mamu-gap:20px}\n.j33 .branch{height:32px;position:relative;width:calc(50% + var(--mamu-gap) / 2);margin:0 auto;background:none}\n.j33 .branch:before{content:\"\";position:absolute;top:0;left:50%;height:16px;width:1px;background:#85a497}\n.j33 .branch.right:before{left:auto;right:0}\n.j33 .branch:after{content:\"\";position:absolute;inset:16px 0 0;border:1px solid #85a497;border-bottom:none}\n.j33 .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--mamu-gap)}\n.j33 .tile{border-radius:8px;min-height:92px;padding:8px 10px;display:grid;align-content:space-between;gap:3px}\n.j33 .tile .flex{font-size:clamp(11px,3.1cqw,12.5px);color:#b3c5bd;gap:3px}\n@container (max-width:370px){.j33 .tile{padding-inline:7px}}\n.j33 .tile[aria-expanded=true]{border-color:#92dbb5}\n.j33 .band{padding:0 4%}\n.j33 .tint{background:radial-gradient(ellipse at top left,#223f35,#172722 78%,#16221e)}\n.j33 .title{width:100%;min-height:64px;font-size:clamp(17px,5.44cqw,22px);font-weight:700;gap:10px}\n.j33 .title:before{content:\"\";width:4px;height:21px;background:#90c9b2;border-radius:3px;flex:none}\n.j33 .title i{flex:1;height:1px;background:#476057}\n.j33 .title:after{content:\"+\";font-size:17px;color:#a4c9ba}\n.j33 .title[aria-expanded=true]:after{content:\"−\"}\n.j33 .body{padding-bottom:20px}\n.j33 .row{width:100%;min-height:46px;padding:9px 0;font-size:clamp(12px,3.46cqw,14px)}\n.j33 .row+.row{border-top:1px solid #394d46}\n.j33 .row b{white-space:nowrap;color:#f4f6f2}\n.j33 .more{padding:12px 0;color:#bdd0c7;font-size:13px}\n.j33 .pill{width:100%;border:1px solid #ddebe4;color:#ddebe4;font-weight:700;border-radius:24px;text-align:center;min-height:43px;margin-top:13px}\n.j33 .rail{height:8px;border-radius:6px;margin:9px 0 16px}\n.j33 .grid{display:grid;grid-template-columns:1.35fr 1fr 1fr 1fr;align-items:center;gap:3px;min-height:46px;border-bottom:1px solid #394d46;font-size:clamp(11px,3.2cqw,13px)}\n.j33 .grid>*:not(:first-child){text-align:right}\n.j33 .chart{display:flex;justify-content:space-between;align-items:end;height:128px;background:repeating-linear-gradient(#394d46 0 1px,transparent 1px 45px);margin:8px 0}\n.j33 .chart button{display:grid;text-align:center;gap:5px;font-size:12px}\n.j33 .chart i{width:8px;height:8px;border-radius:50%;background:#92dbb5;margin:auto}\n.j33 footer{padding:18px 4%;color:#b3c5bd;font-size:13px;border-top:1px solid #394d46}\n.j33 .calendarHead{display:flex;align-items:center;gap:3px;justify-content:space-between}\n.j33 .calendarHead button{min-height:44px;min-width:42px;text-align:center;font-weight:700}\n.j33 .calendarHead .pick{flex:1;font-size:clamp(15px,4.7cqw,19px)}\n.j33 .arrow{color:#92dbb5;font-size:22px}\n.j33 button:disabled{opacity:.38;cursor:default}\n.j33 .calgrid{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;align-items:center;margin-top:8px}\n.j33 .calgrid button{height:44px;text-align:center;border-radius:12px}\n.j33 .calgrid button[aria-pressed=true]{background:#354f44;box-shadow:inset 0 0 0 1px #ddebe4}\n.j33 .datesheet{padding:12px 6px;background:#1c2a27;border-radius:12px}\n.j33 .chart{position:relative;display:block;height:149px;background:none;margin:0}\n.j33 .chart svg{display:block;position:absolute;top:0;left:0;width:100%;height:90px;overflow:visible}\n.j33 .chart button{position:absolute;display:block;top:0;width:26%;height:145px;text-align:center;font-size:clamp(11px,3.2cqw,13px)}\n.j33 .chart button>*{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap}\n.j33 .chart button .stamp{color:#b3c5bd;top:113px}\n.j33 .chart button i{height:8px;width:8px;border-radius:50%;background:#92dbb5}\n.j33 .chart button[aria-pressed=true] i{box-shadow:0 0 0 4px #92dbb54d}\n.j33 .chart button[aria-pressed=true] .stamp{color:#92dbb5;font-weight:700}\n.j33 .gain{color:#92dbb5;margin-top:14px}\n.j33 .grid{grid-template-columns:1.74fr 1fr 1fr 1.13fr;min-height:44px;padding:9px 0}\n.j33 .grid:nth-last-child(-n+2){min-height:60px}\n.j33 .drv{height:1px;background:#394d46;margin:-5px 0 17px;position:relative}\n.j33 .drv:after{content:\"\";position:absolute;left:50%;height:15px;top:-7px;width:1px;background:#b3c5bd}\n.j33 .drv i{position:absolute;top:-3px;height:7px}\n.j33 .hero{min-height:152px}\n.j33 .hero>.flex>b{font-size:16px}\n.j33 .hero .foot b{font-size:inherit}\n.j33 .body>.box>.row{min-height:46px}\n.j33 .body .total{font-size:16px;font-weight:700;color:#f4f6f2;padding-top:16px}\n.j33 .body .sig{padding:12px 15px 15px;font-size:16px;font-weight:700}\n.j33 .sig .more{font-size:14px;line-height:1.55;font-weight:400;padding:10px 0 0}\n.j33 .body .tvalue{font-size:clamp(21px,6.2cqw,25px);font-weight:700}\n.j33 .row span:first-child{flex:1}\n.j33 .body .split{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:8px;width:100%;min-height:46px;border-bottom:1px solid #394d46}\n.j33 .split small{font-size:13px;color:#b3c5bd}\n.j33 .split b{white-space:nowrap}\n@container (max-width:365px){.j33 .hero>.flex>b{font-size:13px}.j33 .hero .foot b{font-size:11px}.j33 .body .split{font-size:12px}.j33 .grid{grid-template-columns:1.44fr 1fr 1fr 1.2fr}.j33 .body .box{padding-inline:10px}}\n.j33 .calendarHead .badge{font-size:clamp(11px,3.15cqw,13px);padding:5px 8px;font-weight:400;min-height:29px;white-space:nowrap}\n.j33 .calendarHead .pick{font-size:clamp(14px,4.1cqw,17px);white-space:nowrap}\n.j33 .calendarHead .arrow{min-width:29px}\n.j33 .calendarHead{gap:1px}\n.j33 .calendarHead+.hero{margin-top:7px}\n@container (max-width:365px){.j33 .calendarHead{flex-wrap:wrap}.j33 .calendarHead .badge{flex-basis:100%}.j33 .calendarHead .arrow{min-width:44px}}\n.j33 .calendarHead .arrow{min-width:44px}\n.j33 .calendarHead .pick{white-space:normal;font-size:clamp(15px,4.45cqw,18px)}\n.j33 .basis{font-size:13px;text-align:center;color:#bdd1c8;margin:0 0 13px;line-height:1.65}\n.j33 .datesheet{margin:0 0 14px;padding:10px}\n.j33 .calgrid button{position:relative}\n.j33 .calgrid button i,.j33 .legend i{display:inline-block;width:6px;height:6px;border-radius:50%;background:currentColor}\n.j33 .calgrid button i{position:absolute;bottom:4px;left:calc(50% - 3px)}\n.j33 .legend{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;color:#bdd1c8;padding:8px 0}\n.j33 .legend i{margin-right:4px}\n.j33 .choices{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}\n.j33 .choices button,.j33 .weekOption{border:1px solid #394d46;border-radius:10px;min-height:44px;text-align:center;width:100%}\n.j33 .weekOption{margin:3px 0}\n.j33 .datesheet [aria-pressed=true]{background:#354f44;border-color:#92dbb5}\n.j33 .weekPlot{position:relative;height:168px;margin:18px 0 0}\n.j33 .weekPlot svg{width:100%;height:100px;position:absolute;top:20px;left:0}\n.j33 .weekPlot button{position:absolute;top:0;height:100%;width:20%;text-align:center;font-size:clamp(11px,3.2cqw,13px)}\n.j33 .weekPlot button>*{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap}\n.j33 .weekPlot button i{border-radius:50%;width:8px;height:8px;background:#92dbb5}\n.j33 .weekPlot button[aria-pressed=true] i{box-shadow:0 0 0 5px #92dbb540}\n.j33 .weekPlot button span{bottom:7px;color:#b3c5bd}\n.j33 .weekPlot button[aria-pressed=true] span{color:#92dbb5}\n.j33 .hero .badge{font-size:11px;white-space:normal;text-align:center;max-width:92px;padding:4px 7px}\n.j33 .demo{color:#efc681;font-size:12px;padding:8px 0}\n.j33 summary{cursor:pointer}\n.j33 .plain{padding:15px 0;color:#bdd1c8;text-align:center}\n.j33 .pair .tile{min-width:0}\n.j33 .pair .tile .flex{overflow-wrap:anywhere}\n.j33 .m4grid{display:grid;grid-template-columns:1.4fr 1fr 1fr 1.06fr;align-items:center;gap:3px;width:100%;font-size:clamp(11px,3.12cqw,13px);padding:12px 0;min-height:46px;border-bottom:1px solid #394d46}\n.j33 .m4grid>*:not(:first-child){text-align:right;white-space:nowrap}\n.j33 .m4grid[aria-expanded=true]{color:#92dbb5}\n.j33 .m4grid em{font-style:normal;color:#92dbb5;padding-left:4px}\n.j33 .detail4{padding:12px 10px;background:#1c2a27;border-radius:10px}\n.j33 .hist4{display:grid;grid-template-columns:1.2fr 1.2fr 1fr;gap:8px;align-items:center;font-size:13px;padding:8px 0}\n.j33 .hist4 b{text-align:right}\n.j33 .hist4 i{display:block;height:5px;border-radius:4px;background:#81b39e}\n.j33 .hist4:last-child{color:#92dbb5;border-top:1px solid #456158}\n.j33 .hist4:last-child i{background:#92dbb5}\n.j33 .plot4{height:181px;position:relative;margin:8px -8px 0}\n.j33 .plot4 svg{width:100%;height:100px;position:absolute;top:26px;left:0;overflow:visible}\n.j33 .plot4 button{position:absolute;height:100%;top:0;text-align:center;font-size:clamp(11px,3.05cqw,12px)}\n.j33 .plot4 button>*{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap}\n.j33 .plot4 i{height:8px;width:8px;background:#92dbb5;border-radius:50%}\n.j33 .plot4 button[aria-pressed=true] i{box-shadow:0 0 0 5px #92dbb542}\n.j33 .plot4 button[aria-pressed=true] b,.j33 .plot4 button:last-child span{color:#92dbb5}\n.j33 .plot4 span{bottom:8px;color:#bfd1c9}\n.j33 .dash4{display:inline-block;width:22px;border-top:2px dashed #efc681;vertical-align:middle;margin-right:7px}\n.j33 .trend4{margin-top:12px}\n.j33 .trend4 input{width:100%;accent-color:#92dbb5;min-height:32px;margin:0}\n.j33 .body .call4{margin-top:14px;color:#d7e8e0;font-size:14px}\n.j33 .body .more{padding-top:4px}\n.j33 .m4row{display:flex;justify-content:space-between;text-align:left;gap:8px;align-items:center;width:100%;min-height:48px;border-bottom:1px solid #394d46}\n.j33 .m4row b{white-space:nowrap}\n.j33 .tile .flex{line-height:1.24}\n.j33 .m4grid span:first-child{overflow-wrap:anywhere}\n@container(max-width:365px){.j33 .m4grid{grid-template-columns:1.33fr .98fr .98fr 1.14fr;gap:2px}.j33 .plot4 button b{font-weight:500}.j33 .tile .flex{font-size:11px}}\n.j33 .m4row span:first-child{flex:1}\n.j33 .m4grid{grid-template-columns:1.6fr .96fr .96fr 1.12fr}\n.j33 .m4grid span:first-child{line-height:1.32}\n.j33 .m4grid b{white-space:normal}\n.j33 .title{line-height:1.22}\n.j33 .body .row{gap:8px}\n.j33 .detail4 .flex b{white-space:normal}\n@container(max-width:365px){.j33 .m4grid{font-size:11px;grid-template-columns:1.45fr 1fr 1fr 1.1fr}.j33 .m4grid span:first-child{hyphens:auto}.j33 .tvalue{font-size:19px}}\n.j33 .dateFrame{background:linear-gradient(115deg,#203b32,#192d27);border:1px solid #456158;border-radius:15px;padding:3px 6px 12px;margin:0 0 8px}\n.j33 .dateFrame .pick{font-size:20px;font-weight:700;text-align:center}\n.j33 .dateFrame .basis{margin:0 auto;line-height:1.4;font-size:clamp(12px,3.5cqw,14px);color:#c4d9cf}\n.j33 .dateFrame .arrow{min-height:44px;min-width:44px}\n.j33 .selectedFull{text-align:center;color:#92dbb5;padding:4px 0}\n.j33 .dateFrame .calendarHead{flex-wrap:nowrap}\n.j33 .catSeven{display:grid;grid-template-columns:minmax(0,1fr) 24% 27% 14px;align-items:center;gap:6px;width:100%;min-height:57px;padding:10px 0;border-bottom:1px solid #394d46;text-align:right;font-size:clamp(12px,3.35cqw,13.5px);color:#f4f6f2}\n.j33 .catSeven>:first-child{text-align:left}\n.j33 .catName{font-weight:600;overflow-wrap:anywhere}\n.j33 .catValue{font-weight:400;white-space:nowrap}\n.j33 .catDiff{font-weight:700;white-space:nowrap}\n.j33 .catIcon{color:#92dbb5;font-size:17px}\n.j33 .catSeven.capSeven{color:#b3c5bd;font-size:12px;min-height:38px;margin-top:10px}\n.j33 .catSeven[aria-expanded=true] .catName{color:#92dbb5}\n.j33 .ma9{--mint:#99e1bb;--dim:#b9cbc3;--edge:#395348;--red:#ffa09c;max-width:404px;margin:auto;min-height:685px;padding:19px 15px;background:radial-gradient(ellipse at left top,#24443a,#111b18 74%);border-radius:16px;color:#f5f7f4;font:14px/1.43 MamuInter,system-ui,sans-serif;font-variant-numeric:tabular-nums;container-type:inline-size}\n.j33 .ma9 *{box-sizing:border-box}\n.j33 .heading{display:flex;align-items:center;gap:10px;font-size:21px;font-weight:700}\n.j33 .heading:before{content:\"\";width:4px;height:22px;background:#90c9b2;border-radius:4px}\n.j33 .heading:after{content:\"\";height:1px;flex:1;background:#517063}\n.j33 .meta{color:var(--dim);margin:7px 0 14px;font-size:12px}\n.j33 .stat{display:flex;align-items:center;justify-content:space-between;gap:5px;font-weight:700;font-size:16px}\n.j33 .stat strong{font-size:clamp(21px,6.8cqw,26px)}\n.j33 .pos{color:var(--mint)}\n.j33 .neg{color:var(--red)}\n.j33 .brief{background:#1b302a;border:1px solid #466959;border-radius:14px;padding:13px 14px;margin-bottom:15px}\n.j33 .brief p{margin:8px 0 0;font:inherit;color:#e1ebe5}\n.j33 .brief strong{color:var(--mint)}\n.j33 .brief .focus{border-top:1px solid var(--edge);padding-top:9px;color:var(--dim);font-size:13px}\n.j33 .ma9 summary{cursor:pointer;list-style:none;min-height:45px;display:flex;align-items:center;gap:8px;font-weight:600;padding:10px 0}\n.j33 summary::-webkit-details-marker{display:none}\n.j33 summary:after{content:\"\";width:7px;height:7px;display:inline-block;border-right:1.7px solid #aec9bb;border-bottom:1.7px solid #aec9bb;transform:rotate(-45deg);margin:0 3px;flex:none}\n.j33 details[open]>summary:after{transform:rotate(45deg)}\n.j33 summary>span:first-child{flex:1}\n.j33 .ma9 b{white-space:nowrap}\n.j33 .ma9 details{border-top:1px solid var(--edge)}\n.j33 .ma9 summary small{display:block;color:var(--dim);font:400 12px/1.45 MamuInter,system-ui;margin-top:3px}\n.j33 .under{margin:0 0 8px 4px;padding-left:13px;border-left:2px solid #79b99c}\n.j33 .under>details>summary{font-size:13px;font-weight:500}\n.j33 .caption{font-size:12px;color:var(--dim);padding:6px 0}\n.j33 .inside{background:#101b18;border:1px solid #365046;border-radius:11px;padding:9px 10px;margin-bottom:12px;font-size:13px}\n.j33 .inside .inside{padding:0 0 4px 9px;border:0;border-left:2px solid #476e5c;border-radius:0}\n.j33 .inside .inside .inside{padding-left:4px;border:none}\n.j33 .inside summary{font-weight:500}\n.j33 .line9{display:flex;justify-content:space-between;align-items:center;gap:5px;padding:7px 0}\n.j33 .line9+.line9{border-top:1px solid #253c33}\n.j33 .fine{font-size:12px;color:var(--dim);padding:7px 0}\n.j33 .ma9 .mix{border:1px solid #5d8775;border-radius:11px;padding:0 9px;margin-top:11px}\n.j33 .mix>.inside{border:none;padding:0}\n.j33 .ledger .brief{background:none;border:0;padding:0}\n.j33 .ledger .under{padding-left:0;border:0;margin:0}\n.j33 .matrix{display:grid;grid-template-columns:1.65fr 1fr 1fr;gap:4px;align-items:center;width:100%;font-size:clamp(11.5px,3.7cqw,13px)}\n.j33 .matrix>*:not(:first-child){text-align:right}\n.j33 .ledger .under .matrix>span:first-child{border-left:2px solid #628c78;padding-left:8px;font-weight:400}\n.j33 .track{display:block;height:6px;background:#324b40;margin:8px 0 3px;border-radius:6px;overflow:hidden}\n.j33 .track i{display:block;background:var(--mint);height:100%;border-radius:6px}\n.j33 .bars .under .track i{background:#74ad98}\n.j33 .bars .brief{padding:0;border:0;background:none}\n.j33 .bars summary .entry{width:100%}\n.j33 .ma9 .bands{margin-left:0;padding:0 12px;border:1px solid #426153;border-radius:12px;background:#192e27}\n.j33 .stack{display:flex;gap:4px;margin:14px 0 8px}\n.j33 .stack span{background:#293f37;padding:10px 4px;flex:1;border-radius:9px;text-align:center;font-size:12px;color:var(--dim)}\n.j33 .stack b{display:block;font-size:15px;margin-top:3px;color:var(--mint)}\n.j33 .unit{font-size:12px;color:var(--dim);padding:2px 0 9px}\n@container(max-width:325px){.j33 .ma9 summary{gap:5px;font-size:13px}.j33 .inside{padding-inline:7px}.j33 .under{padding-left:8px}.j33 .matrix{font-size:11.5px}}\n.j33 .ma9{min-height:0}\n.j33 .pair9{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:13px 0}\n.j33 .pair9 button{font:inherit;font-variant-numeric:tabular-nums;cursor:pointer;background:#223a32;text-align:left;border:1px solid #425e53;border-radius:13px;padding:12px 10px;color:#f4f6f2;min-width:0}\n.j33 .pair9 button[aria-expanded=true]{border-color:#92dbb5;background:#2b473d}\n.j33 .pair9 .label9{display:flex;justify-content:space-between;align-items:center;color:#d4e6df;font-size:clamp(12px,3.65cqw,14px);font-weight:600}\n.j33 .label9:after{content:\"\";height:6px;width:6px;border-bottom:1.6px solid #a0cbb9;border-right:1.6px solid #a0cbb9;transform:rotate(45deg);margin:0 2px 4px 4px}\n.j33 [aria-expanded=true] .label9:after{transform:rotate(225deg);margin-top:6px}\n.j33 .pair9 strong{display:block;font-size:clamp(19px,6cqw,23px);margin:5px 0 0}\n.j33 .before9{display:block;font-size:clamp(11px,3.6cqw,13px);color:#c2d4cc}\n.j33 .diff9{font-size:clamp(11px,3.5cqw,13px);display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-top:5px}\n.j33 .impact9{border-top:1px solid #466759;margin-top:11px;padding-top:10px;display:block;color:#bfd3cb;font-size:12px}\n.j33 .impact9 b{display:block;color:#99e1bb;font-size:clamp(14px,4.35cqw,17px)}\n.j33 .intro9{margin:13px 0;font-size:14px;line-height:1.5}\n.j33 .intro9 b{color:#99e1bb}\n.j33 .caption{padding:12px 0 9px}\n.j33 .explain9{margin:4px 0 10px;color:#bdd0c7;font-size:13px}\n@container(max-width:310px){.j33 .pair9 button{padding:10px 7px}.j33 .pair9{gap:6px}}\n.j33 .pair9 strong{font-size:clamp(16px,5.7cqw,22px);margin:9px 0 6px;color:#99e1bb;white-space:nowrap}\n.j33 .pair9 strong{margin-bottom:0} .j33 .growth-label{display:block;color:#b9cec5;font-size:12px;margin:2px 0 10px}\n.j33 .pair9 .before9{white-space:nowrap;letter-spacing:-.02em}\n.j33 .pair9 .diff9{display:block;margin:12px 0 3px;font-weight:600;font-size:15px;color:#99e1bb}\n.j33 .pair9 .growth-label{margin:0;line-height:1.25} .j33 .pair9 strong{margin:10px 0 1px;line-height:1.15} .j33 .pair9 .diff9{margin:15px 0 1px;line-height:1.2} .j33 .pair9 .before9{margin:0;line-height:1.25}\n.j33 .pair9 .before9{font-size:11px;font-weight:400;color:#a5bcb3;margin-top:2px} .j33 .entry .line9 b{white-space:nowrap} .j33 .entry .line9 span{min-width:0;flex:1} .j33 .under .caption{font-weight:600;font-size:14px;color:#e3eee8}\n.j33 .split10{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:7px 0 12px;font-size:12px}\n.j33 .split10>div{min-width:0;overflow-wrap:anywhere}\n.j33 .split10 .side10{font-weight:600;background:#20352e;padding:8px;border-radius:7px}\n.j33 .split10 b{display:block;font-size:13px;margin-top:2px}\n.j33 .split10 .dish10{border-bottom:1px solid #34493f;padding:8px 0;line-height:1.4}\n.j33 .split10 .dish10 small{display:block;color:#aec4ba;font-size:11px}\n.j33 .ma9 .split10+details summary{font-size:12px;color:#b8d7ca}\n.j33 .ma9 .bcglink,.j33 .bcg select,.j33 .bcg input{display:block;width:100%;min-height:44px;border:1px solid #57796d;background:#1d352e;color:#def3e9;border-radius:10px;padding:10px;font:inherit;margin:8px 0;text-align:left;box-sizing:border-box}\n.j33 .bcg input{font-size:16px}\n.j33 .bcg input::placeholder{color:#b7cec3}\n.j33 .bcg summary span,.j33 .split10 .dish10{overflow-wrap:anywhere;min-width:0}\n.j33 .bcg .line9{flex-wrap:wrap}\n.j33 .bcg summary b{white-space:nowrap}\n.j33 [hidden]{display:none!important}\n.j33 .split10 .side10{font-size:11px;padding:6px}\n.j33 .split10 .side10 b{font-size:12px}\n\n.j33{max-width:510px;border-radius:0}\n.j33 .ma9.bars{max-width:none;background:none;padding:0 0 12px}\n.j33 .bcg{max-width:510px;border-radius:0;min-height:100vh}\n.j33 .bcg button{cursor:pointer}\n.j33 .pair9 button{display:block}\n.j33 .pair9 strong.neg,.j33 .pair9 .diff9.neg{color:var(--red)}\n.j33 .pair9 .diff9{font-weight:600}\n.j33 .bcg .heading{font-size:19px}\n.j33 .bcg :is(input,select){font-size:16px}\n.j33 .split10 .dish10{overflow-wrap:anywhere}\n.j33 .stat strong{font-size:clamp(17px,6cqw,24px)}\n.j33 .stat strong.neg{color:var(--red)}\n.j33 .bcg .fine{margin-block:8px}\n.j33 details[open]+.bcglink{display:none}.j33 .finance11{padding-bottom:10px;--line11:#3a564c;--dim11:#b9ccc5}\n.finance11 .f-note{font-size:12px;line-height:1.5;margin:5px 0 11px;color:var(--dim11)}\n.finance11 .f-demo{color:#f2cb8d;background:#2f3026;border-radius:10px;font-size:12px;padding:10px 12px;margin-bottom:15px}\n.finance11 .f-major{margin-top:10px;background:#162722;border:1px solid var(--line11);border-radius:13px;padding:0 12px}\n.finance11 .f-fold:not(.f-major){border-top:1px solid var(--line11)}\n.finance11 .f-fold summary,.finance11 .f-row{display:flex;align-items:center;gap:8px;min-height:45px;padding:9px 0;font-size:13px}\n.finance11 .f-fold summary{cursor:pointer;list-style:none;font-weight:600}\n.finance11 summary::-webkit-details-marker{display:none}\n.finance11 summary:after{content:'';flex:none;height:6px;width:6px;transform:rotate(-45deg);border-right:2px solid #99cbb5;border-bottom:2px solid #99cbb5;margin:0 2px 0 1px}\n.finance11 details[open]>summary:after{transform:rotate(45deg)}\n.j33 .finance11 .f-major>summary{font-size:clamp(13px,3.9cqw,16px);min-height:56px}\n.finance11 .f-major>summary>b{color:#96dfba}\n.finance11 .f-fold summary>span,.finance11 .f-row>span{flex:1;overflow-wrap:anywhere}\n.finance11 b{text-align:right;max-width:55%;font-weight:600}\n.finance11 .f-row+.f-row,.finance11 .f-tr,.finance11 .f-major[open]>summary{border-top:1px solid #30493f}\n.finance11 .f-major[open]>summary{border-top:0;border-bottom:1px solid var(--line11)}\n.finance11 .f-row.f-subtotal{font-weight:600;color:#c7dcd4}\n.finance11 .f-row.f-final{color:#9be1bc;font-weight:600;font-size:14px}\n.finance11 .f-content{padding:3px 0 9px}\n.finance11 .f-content .f-content{border-left:2px solid #547a69;padding:0 0 0 10px;margin:3px 0 9px}\n.finance11 .f-content .f-content .f-content{background:#101d19;border:0;border-radius:9px;padding:3px 8px}\n.finance11 .f-content .f-content .f-content .f-content{padding:0}\n.finance11 small{display:block;font-weight:400;font-size:11px;color:var(--dim11);margin-top:3px}\n.finance11 .f-pair{display:grid;grid-template-columns:1fr 1fr;gap:9px;padding-top:10px}\n.finance11 .f-pair>div{padding:9px 7px;background:#243b33;border-radius:9px;min-width:0;font-size:clamp(11px,3.25cqw,13px)}\n.finance11 .f-pair strong{display:block;font-size:clamp(14px,4.45cqw,18px);margin:5px 0}\n.finance11 .f-tr{display:grid;grid-template-columns:1.7fr 1fr 1fr;gap:4px;align-items:center;min-height:42px;padding:6px 0;font-size:clamp(12px,3.45cqw,14px)}\n.finance11 .f-tr b{max-width:none}\n.finance11 .f-th span:not(:first-child){text-align:right}\n.finance11 .f-th{color:var(--dim11);font-size:12px}\n\nbody.jade-ready .report{max-width:510px;padding:0;font-family:MamuInter,system-ui,sans-serif;container-type:inline-size}\nbody.jade-ready .report>header{padding:10px 4% 0;background:none}\nbody.jade-ready .report{background:radial-gradient(ellipse 95% 185px at 9% 0%,#2a4938,transparent),#111917}\nbody.jade-ready .report .topnav{display:flex;justify-content:space-between;gap:2px;margin:0 4%;padding:0;border-radius:0}\nbody.jade-ready .report header .topnav{margin:0}\nbody.jade-ready .report .topnav button{padding:0;min-height:40px;font-size:clamp(13px,3.74cqw,15px);border-radius:0;background:none}\nbody.jade-ready .report .topnav button.active{background:none}\nbody.jade-ready .report :is([data-page=research],[data-page=reports]){padding-inline:4%}\nbody.jade-ready.inlineLang33 .language,body.jade-ready .report header:has(.brand33)>:is(p,small){display:none}\n.brand33{font-weight:700;font-size:21px;display:flex;align-items:center;min-height:42px}\n.brand33 span{font-size:18px;font-weight:400;color:#b3c5bd;margin-right:auto;padding-left:5px}\n.brand33 button{font-size:14px;background:none;padding:5px 7px;color:#b3c5bd}\n.brand33 button[aria-pressed=true]{color:white;font-weight:700}\n.j33 .band{margin:0;border:none;border-radius:0}\n.j33 .head33{padding:0 4% 19px;--mamu-gap:20px}\n.j33 button{font:inherit;min-height:0;border:0;background:none;text-align:left;padding:0;border-radius:0;color:inherit}\n.j33 .pair button.tile{line-height:1.4;font-weight:400}\n.j33 .branch{border:none;max-width:none}\n.j33 .hero .amount{font-size:clamp(21px,7.3cqw,31px)}\n.j33 .j-calendar button,.j33 button.j-pill{min-height:42px;border-radius:11px;text-align:center}\n.j33 .j-calendar button[aria-pressed=true],.j33 .j-pill{background:#354f44;border:1px solid #92dbb5}\n.j33 .j-calendar button.j-cal-week{grid-column:1/-1;width:100%;margin:2px 0}\n.j33 .j-calendar{background:#1c2a27}\n.j33 .title{text-align:left}\n.j33 .ma9 .j-fold,.j33 .finance11 .f-fold{margin:0;padding:0;border-radius:0;background:none;border:0}\n.j33 .ma9 .j-fold{border-top:1px solid #395348}\n.j33 .finance11 details.f-major{margin:10px 0;background:#162722;border:1px solid #3a564c;border-radius:13px;padding:0 12px}\n.j33 .j-row{font-size:13px}\n.j33 .ma9.bars{min-height:0}\n.j33 .ma9 .pair9 strong.neg,.j33 .ma9 .pair9 .diff9.neg,.j33 .ma9 .intro9 b.neg{color:#ffa09c}\n.j33 .ma9 .pair9 strong{font-size:clamp(15px,5.45cqw,22px);white-space:normal}\n.j33 .ma9 .pair9 .before9{font-size:clamp(9px,2.85cqw,11px);white-space:normal}\n.j33 .ma9 .pair9 button{display:flex;flex-direction:column;align-items:stretch}\n.j33 .ma9 .pair9 .label9{flex:1}\n.j33 .ma9 .pair9 .growth-label{font-size:12px}\n.j33 [hidden]{display:none!important}\n.j33 .plot4 svg,.j33 .plot4 button>*,.j33 .pin{pointer-events:none}\n.j33 .plot4 button span{white-space:pre;text-align:center}\n.j33 .plot4 .pin{position:absolute;transform:translateX(-50%);font-size:12px;white-space:nowrap;color:#92dbb5}\n.j33 .plot4 button[aria-pressed=true] span{color:#92dbb5}\n.j33 .plot4 button[disabled]{opacity:1}\n.j33 .hist4{grid-template-columns:1.4fr 1fr 1.2fr}\n.j33 .m4grid{font-size:clamp(10px,3.03cqw,13px);min-height:46px;grid-template-columns:1.45fr 1fr 1fr 1.13fr}\n.j33 .m4grid>span:not(:first-child){white-space:normal;overflow-wrap:normal}\n.j33 .catSeven{grid-template-columns:minmax(0,1fr) 24% 27% 14px}\n.j33 .catSeven>:not(:first-child){text-align:right}\n.j33 .j-top-item b{white-space:normal}\n.j33 .j-filter button{min-height:44px;border:1px solid #456158;text-align:center;border-radius:12px}\n.j33 .j-fold summary{cursor:pointer}\n.j33 .j-fold summary::marker{color:#92dbb5}\n.j33 .ma9 .inside .inside{padding-left:6px}\n.j33 .j-positive{color:#92dbb5}.j33 .j-negative{color:#ff9b94}\n@container(max-width:365px){.j33 .ma9 .pair9 button{padding-inline:6px}.j33 .ma9 .pair9 .before9{font-size:9px}.j33 .ma9 .line9{flex-wrap:wrap}.j33 .ma9 .split10 b{white-space:normal}.j33 .m4grid{font-size:10px}}\n";
const JadeCalc=(()=>{
 const t=86400000;
 const iso=n=>new Date(n*t).toISOString().slice(0,10);
 const key=s=>Math.round(Date.parse(s+'T00:00:00Z')/t);
 const date=n=>new Date(n*t);
 const seq=(a,b)=>Array.from({length:Math.max(0,b-a+1)},(_,i)=>a+i);
 const idx=n=>(date(n).getUTCDay()+6)%7;
 const first=n=>key(iso(n).slice(0,7)+'-01');
 const shift=(n,m)=>{const d=date(first(n));d.setUTCMonth(d.getUTCMonth()+m);return d.getTime()/t};
 const div=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&b!==0?a/b:null;
 const equal=(a,b,what)=>{if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>.02)throw new Error('Jade validation: '+what)};
 const mean=x=>x.length&&x.every(v=>v!==null)?x.reduce((a,b)=>a+b,0)/x.length:null;
 function plan(mode,n,last){
   const start=first(n),prior=shift(n,-1);
   if(mode==='day'){
     const reference=seq(1,5).map(i=>[n-7*i]).reverse();
     return {current:[n],reference,chart:[...reference,[n]]};
   }
   if(mode==='week'){
     const begin=n-idx(n),span=Math.max(0,Math.min(7,last-begin+1));
     const c=seq(begin,begin+span-1), chart=seq(0,4).map(i=>c.map(x=>x-(4-i)*7));
     return {current:c,reference:[chart[3]],chart};
   }
   if(mode==='mtd'){
     const cur=seq(start,n);
     const exists=prior+cur.length-1<start;
     const b=exists?seq(prior,prior+cur.length-1):[];
     return {current:cur,reference:[b],chart:cur.map(x=>seq(start,x)),monthlyBase:b.map(x=>seq(prior,x)),exact:exists};
   }
   if(mode==='mom'){
     const chart=seq(0,4).map(i=>seq(shift(n,i-4),shift(n,i-3)-1));
     return {current:chart[4],reference:[chart[3]],chart};
   }
   throw new Error('Invalid Jade period');
 }
 function aggregate(db,days){
   const use=days.filter(d=>db.receipts[iso(d)]);
   if(!use.length)return null;
   const m=Array(Object.keys(db.idx).length).fill(0),sku=new Map(),clock={},channels={},payment={},slips=[];
   const add=(to,from)=>{for(const [k,v] of Object.entries(from))to[k]=(to[k]||0)+v};
   for(const d of use){
     const [track,items,h,ch,p,rows]=db.receipts[iso(d)];
     track.forEach((v,i)=>m[i]+=v);
     for(const [id,stats] of Object.entries(items)){
       if(!sku.has(id))sku.set(id,Array(stats.length).fill(0));
       const out=sku.get(id);stats.forEach((x,i)=>out[i]+=x);
     }
     add(clock,h);add(channels,ch);add(payment,p);
     for(const row of rows)slips.push([iso(d),...row]);
   }
   const v=Object.fromEntries(Object.entries(db.idx).map(([k,i])=>[k,m[i]]));
   v.qty/=1e7;v.positive_qty/=1e7;
   v.net=v.gross-v.tax-v.service;
   v.margin=v.net-v.fc;v.tax_service=v.tax+v.service;
   v.avg=div(v.gross,v.closed);v.avg_positive=div(v.positive_money,v.positive);
   v.units=div(v.qty,v.closed);v.unit=div(v.gross,v.qty);v.fc_share=div(v.fc,v.gross);
   v.zero_share=div(v.zero,v.closed);
   v.item_gap=v.line_tax_unknown||v.missing_lines?null:v.line_net-v.net;
   equal(v.gross,v.positive_money+v.negative_money,'check money');
   equal(v.fc,v.positive_fc+v.zero_fc+v.negative_fc,'cost groups');
   equal(v.closed,v.positive+v.zero+v.negative,'check count');
   equal(v.zero,v.zero_items+v.zero_empty,'zero check count');
   equal(v.gross,v.tax_service+v.fc+v.margin,'margin');
   equal(v.qty,[...sku.values()].reduce((a,b)=>a+b[0],0)/1e7,'units');
   return {v,sku,clock,channels,payment,slips,days:use,missing:days.filter(d=>!use.includes(d)),
           complete:use.length===days.length&&!v.missing_lines};
 }
 function compare(db,mode,day){
   const p=plan(mode,day,key(db.last)), cur=aggregate(db,p.current), previous=p.reference.map(x=>aggregate(db,x));
   const comparable=cur?.complete&&previous.every(x=>x?.complete)&&p.reference.every(x=>x.length);
   const baseline=comparable?Object.fromEntries(Object.keys(cur.v).map(k=>[k,mean(previous.map(b=>b.v[k]))])):null;
   const categories=(now,base)=>{
     if(!now)return [];
     const cells=Object.fromEntries(Object.keys(db.categories).map(id=>[id,[0,0,0]]));
     for(const id of new Set([...now.sku.keys(),...base.flatMap(x=>[...x.sku.keys()])])){
       const category=db.sku[id][2], a=cells[category];
       a[2]++;
       a[0]+=now.sku.get(id)?.[1]||0;
       if(base.length)a[1]+=mean(base.map(b=>b.sku.get(id)?.[1]||0));
       cells[category]=a;
     }
     return Object.entries(cells).map(([id,[current,prior,variants]])=>({id,current,variants,prior:base.length?prior:null,
          delta:base.length?current-prior:null})).sort((a,b)=>Math.abs(b.delta??b.current)-Math.abs(a.delta??a.current));
   };
   const cats=categories(cur,comparable?previous:[]);
   if(cur)equal(cats.reduce((a,b)=>a+b.current,0),cur.v.line_sales,'categories');
   if(!comparable||!cur.v.closed||!cur.v.qty||previous.some(b=>!b.v.closed||!b.v.qty))return {...p,cur,previous,baseline,cats,f:null};
   function pair(b){
     const now=cur.v,old=b.v;
     const check=(now.closed-old.closed)*old.avg;
     const quantity=now.closed*(now.units-old.units)*old.unit;
     const price=now.qty*(now.unit-old.unit);
     const by={};
     const empty=Array(12).fill(0);
     for(const id of new Set([...cur.sku.keys(),...b.sku.keys()])){
       const s=cur.sku.get(id)||empty,ref=b.sku.get(id)||empty;
       const q=s[0]/1e7,q0=ref[0]/1e7;
       const u=div(q,now.qty),u0=div(q0,old.qty);
       const itemP=div(s[1],q),p0=div(ref[1],q0);
       const row={qty:(q-now.closed*q0/old.closed)*old.unit,mix:0,menu:0,discount:0,entry:0,residual:0};
       if(itemP!==null&&p0!==null&&q>=0&&q0>=0){
         row.mix=now.qty*(u-u0)*(p0-old.unit);
         const realized=now.qty*u*(itemP-p0);
         if(s[7]===s[0]&&ref[7]===ref[0]&&s[0]&&ref[0]){
           row.menu=now.qty*u*(s[8]/q-ref[8]/q0);
           row.discount=-now.qty*u*(s[9]/q-ref[9]/q0);
         }
         row.residual=realized-row.menu-row.discount;
       }else if(q>=0&&q0>=0&&(!q?s[1]===0:true)&&(!q0?ref[1]===0:true)){
         row.entry=now.qty*((q?u*(itemP-old.unit):0)-(q0?u0*(p0-old.unit):0));
       }else{
         // A zero or signed quantity cannot establish a price. Keep its IDR effect in residual.
         row.residual=s[1]-now.qty*ref[1]/old.qty-now.qty*(u-u0)*old.unit;
       }
       row.unit=row.mix+row.menu+row.discount+row.entry+row.residual;
       by[id]=row;
     }
     const vals=(f)=>Object.values(by).reduce((a,x)=>a+x[f],0);
     const known=vals('unit');
     equal(vals('qty'),quantity,'basket components');
     const remainder=price-known;
     const bridge=(now.gross-now.line_sales)-now.qty*(old.gross-old.line_sales)/old.qty;
     equal(remainder,bridge,'item-to-Gross remainder');
     equal(check+quantity+price,now.gross-old.gross,'Gross bridge');
     return {check,quantity,price,by,remainder};
   }
   const pairs=previous.map(pair),f={};
   for(const k of ['check','quantity','price','remainder'])f[k]=mean(pairs.map(x=>x[k]));
   f.by={};
   for(const id of new Set(pairs.flatMap(x=>Object.keys(x.by)))){
     f.by[id]=Object.fromEntries(['qty','mix','menu','discount','entry','residual','unit'].map(k=>[k,mean(pairs.map(p=>p.by[id]?.[k]||0))]));
   }
   f.average=f.quantity+f.price;
   f.change=cur.v.gross-baseline.gross;
   equal(f.change,f.check+f.average,'average bridge');
   return {...p,cur,previous,baseline,cats,f};
 }
 function bcg(db,now){
   const each=new Map();
   for(const [id,s] of now.sku){
     if(s[3]<=0)continue;
     const cat=db.sku[id][2];
     if(!each.has(cat))each.set(cat,[]);
     each.get(cat).push([id,s]);
   }
   const ret={};
   for(const rows of each.values()){
     const q=rows.reduce((a,[,b])=>a+b[3],0);
     const margin=rows.reduce((a,[,b])=>a+b[4]-b[5],0);
     for(const [id,x] of rows){
       const popular=x[3]*rows.length>=q*.7, strong=(x[4]-x[5])*q>=margin*x[3];
       ret[id]=popular?(strong?'Star':'Plowhorse'):(strong?'Puzzle':'Dog');
     }
   }
   return ret;
 }
 return {iso,key,date,seq,idx,first,shift,plan,aggregate,compare,bcg,div,equal};
})();
if(typeof module!=='undefined')module.exports=JadeCalc;
/* Jade static client. Encrypted records are read as JSON and inserted as text. */
let jadeDB;
const jd={mode:'day',calendar:false,selected:null,view:null,point:null,metric:null,bcg:null,studyReturn:null,fold:{},selections:{}};
const jp=['day','week','mtd','mom'];
const jb=JadeCalc;
const jr=(p,tag,text,attrs={})=>{
 const n=document.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;
 for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
 p.append(n);return n;
};
const ja=(p,text,fn,attrs={})=>{const b=jr(p,'button',text,{type:'button',...attrs});b.onclick=fn;return b};
const jroot=p=>p.closest('main[lang]')||p;
const jt=(p,e,r)=>jroot(p).lang==='ru'?r:e;
const jnum=(p,n,d=0,signed=false)=>n==null||!Number.isFinite(n)?'—':(signed&&n>0?'+':'')+
 new Intl.NumberFormat(jroot(p).lang,{minimumFractionDigits:d,maximumFractionDigits:d}).format(n).replace('-', '−');
const jmoney=(p,v,d=0,sign=false)=>jnum(p,v==null?null:v/100,d,sign);
const jmillion=(p,v)=>v==null?'—':jnum(p,v/100000000,2,true)+jt(p,' M IDR',' млн IDR');
const jratio=(a,b)=>a==null||b==null||b<=0?null:100*(a-b)/b;
const jdate=(p,n,options={day:'numeric',month:'short'})=>new Intl.DateTimeFormat(jroot(p).lang,{...options,timeZone:'UTC'}).format(jb.date(n));
const jrange=(p,x)=>!x?.length?'—':jdate(p,x[0],{day:'numeric',month:'short',year:'numeric'})+(x.length===1?'':' → '+jdate(p,x.at(-1),{day:'numeric',month:'short',year:'numeric'}));
const jday=(p,n)=>jt(p,['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],['Пн','Вт','Ср','Чт','Пт','Сб','Вс'])[jb.idx(n)];
function jstate(d){const k=jb.iso(d);return jadeDB.statuses[k]?.[0]||(
 k===jadeDB.stamp.slice(0,10)&&k>jadeDB.last?'open':'missing')}
function jstateText(p,s){
 return {ready:jt(p,'Data loaded','Данные загружены'),partial:jt(p,'Partial data load','Частичная загрузка'),
 error:jt(p,'Data refresh failed','Ошибка обновления данных'),missing:jt(p,'No data for the selected date','Данные за выбранную дату отсутствуют'),
 open:jt(p,'The business day is still open','Операционный день ещё не завершён')}[s]
}
const jrow=(p,k,x)=>{const r=jr(p,'div',null,{class:'j-row'});jr(r,'span',k);jr(r,'b',x);return r};
function jdetails(p,k,id){
 const major=id.startsWith('fin-');
 const d=jr(p,'details',null,{'data-j-fold':id,class:major?'j-fold f-fold f-major':'j-fold f-fold'});
 if(major){const [title,...value]=k.split(' · '),head=jr(d,'summary');jr(head,'span',title);if(value.length)jr(head,'b',value.join(' · '))}
 else jr(d,'summary',k);
 if(jd.fold[id]??['fin-gross','fin-cost'].includes(id))d.open=true;return d;
}
const box33=(p,c,tag='div',txt=null)=>jr(p,tag,txt,{class:c});
const sign33=x=>x==null||!x?'muted':x>0?'pos':'neg';
const mil33=(p,x,signed=true)=>x==null?'—':jnum(p,x/1e8,2,signed)+jt(p,'M',' млн');
function short33(p,x,year=false){
 if(!x.length)return '—';
 const a=x[0],b=x.at(-1),month=jb.first(a)===jb.first(b),same=jb.date(a).getUTCFullYear()===jb.date(b).getUTCFullYear();
 if(month&&a!==b&&jroot(p).lang==='en')return jb.date(a).getUTCDate()+'–'+jb.date(b).getUTCDate()+' '+jdate(p,b,{month:'long',...(year?{year:'numeric'}:{})});
 const fmt=(d,y)=>jdate(p,d,{day:'numeric',month:'long',...(y?{year:'numeric'}:{})}).replace(/ г\.$/,'');
 return (a===b?'':month?jb.date(a).getUTCDate()+'–':fmt(a,!same)+' – ')+fmt(b,year);
}
const mon33=(p,d,year=true)=>jdate(p,d,{month:'long',...(year?{year:'numeric'}:{})}).replace(/ г\.$/,'').replace(/^./,c=>c.toUpperCase());
const label33=(p,x)=>jd.mode==='mom'&&x.length?mon33(p,x[0]):short33(p,x);
function basis33(p,s){
 if(jd.mode!=='day')return label33(p,s.reference[0]);
 return jt(p,'Mean of 5 '+jdate(p,jd.selected,{weekday:'long'})+'s','Среднее за 5 '+['понедельников','вторников','сред','четвергов','пятниц','суббот','воскресений'][jb.idx(jd.selected)]);
}
function jsection(p,k,id,tint=false){
 const n=jr(p,'section',null,{'data-j-section':id,class:'band'+(tint?' tint':'')});
 if(id==='bcg'){jr(n,'h2',k);return n}
 const key='closed-'+id;
 const b=ja(n,k,()=>{jd.fold[key]=!jd.fold[key];d.hidden=jd.fold[key];b.setAttribute('aria-expanded',!d.hidden)},{class:'title','aria-expanded':!jd.fold[key]});
 jr(b,'i',null);const d=box33(n,'body'+(id==='finance'?' finance11':''));d.hidden=!!jd.fold[key];return d;
}
function switch33(p,b,panel,key){
 const apply=()=>{panel.hidden=!jd.fold[key];b.setAttribute('aria-expanded',!panel.hidden)};
 b.onclick=()=>{jd.fold[key]=!jd.fold[key];apply()};apply()
}
function history33(p,s,id,type){
 const rows=jd.mode==='mtd'?[s.reference[0],s.current]:s.chart;
 const values=rows.map(d=>{const a=jb.aggregate(jadeDB,d);return a?.complete?a.v[id]:null});
 const max=Math.max(1,...values.map(v=>Math.abs(v||0)));
 for(const [i,x] of rows.entries()){
   const row=box33(p,'hist4');jr(row,'span',label33(p,x));
   const bar=jr(jr(row,'div'),'i');bar.style.width=100*Math.abs(values[i]||0)/max+'%';
   jr(row,'b',jmetric(p,values[i],type))
 }
}
function jtree(p,s){
 const v=s.cur.v,b=s.baseline,day=jd.mode==='day',t=(e,r)=>jt(p,e,r);
 const hero=ja(p,t('Gross revenue · IDR','Полная выручка · IDR'),()=>{},{class:'hero'});
 const head=box33(hero,'flex');jr(head,'span',day?jmoney(p,v.gross):mil33(p,v.gross,false),{class:'amount','data-j-gross':''});
 if(b)jchange(head,jratio(v.gross,b.gross),'%');
 box33(hero,'muted','span',b?basis33(p,s)+' · '+jmoney(p,b.gross):t('Comparison unavailable','Сопоставимой базы нет'));
 function foot(label,x,y,pct=false){
 const r=box33(hero,'foot flex','span');jr(r,'span',label);const diff=jratio(x,y);
 box33(r,sign33(x-y),'b',mil33(p,x-y)+(pct&&diff!=null?' · '+jnum(p,diff,2,true)+'%':''))
 }
 if(b)foot(t('Change','Изменение'),v.gross,b.gross);
 if(day){
 const a=jb.plan('mtd',jd.selected,jb.key(jadeDB.last)),cur=jb.aggregate(jadeDB,a.current),base=jb.aggregate(jadeDB,a.reference[0]);
 if(cur?.complete&&base?.complete)foot(short33(p,a.current),cur.v.gross,base.v.gross,true)
 }
 const info=box33(p,'detail4');history33(info,s,'gross','money');switch33(p,hero,info,'heroInfo');
 const tree=jr(p,'div',null,{'data-j-section':'tree'}),tiles=[];
 const labels=t(['All checks','Avg · all checks','Items per check','Average item price'],['Все чеки','Средний чек','Позиций на чек','Средняя стоимость позиции']);
 const values=[['closed','count'],['avg','money'],['units','num'],['unit','money']];
 for(let i=0;i<4;i++){
  if(i%2===0){box33(tree,i?'branch right':'branch');tiles.push(box33(tree,'pair'))}
  const [id,type]=values[i],tile=ja(tiles.at(-1),null,()=>{},{class:'tile','data-j-metric':id});
  jr(box33(tile,'flex','span',labels[i]),'span','›');box33(tile,'big','span',jmetric(p,v[id],type));jchange(tile,b?jratio(v[id],b[id]):null,'%');
 }
 const descriptions=[t('All closed checks, including zero checks','Все закрытые чеки, включая нулевые'),jmoney(p,v.gross)+' IDR / '+jnum(p,v.closed),jmetric(p,v.qty,'count')+' / '+jnum(p,v.closed),jmoney(p,v.gross)+' IDR / '+jmetric(p,v.qty,'count')];
 const details=box33(tree,'box');details.hidden=true;
 const buttons=tiles.flatMap(n=>Array.from(n.children));
 const show=i=>{details.replaceChildren();details.hidden=i<0;buttons.forEach((el,j)=>el.setAttribute('aria-expanded',i===j));if(i>=0){box33(details,'more','div',descriptions[i]);history33(details,s,...values[i])}};
 buttons.forEach((el,i)=>el.onclick=()=>{jd.metric=jd.metric===i?null:i;show(jd.metric??-1)});show(jd.metric??-1);
}

function jchange(p,n,u='',positive=true){
 if(n==null)return jr(p,'span','—',{class:'j-muted'});
 return jr(p,'b',jnum(p,n,2,true)+u,
   {class:n===0?'j-muted':(n>0)===positive?'j-positive':'j-negative'});
}
function jpick(mode,d){
 const last=jb.key(jadeDB.last);
 jd.mode=mode;
 jd.selected=mode==='mom'?Math.min(jb.shift(d,1)-1,jb.first(last)-1):
             Math.min(d,mode==='day'?last+1:last);
 jd.selections[mode]=jd.selected;jd.view=jb.first(jd.selected);jd.calendar=false;jd.point=null;jd.metric=null;jd.factor=null;jd.bcg=null;
 jrenderAll();
}
function jheader(p,s){
 const mode=jd.mode,n=jd.selected;
 const menu=jr(p,'div',null,{class:'period','aria-label':jt(p,'Report period','Период отчёта')});
 const names=jt(p,['Day','Week','MTD','MoM'],['День','Неделя','MTD','MoM']);
 for(const [i,k] of jp.entries())ja(menu,names[i],()=>jpick(k,jd.selections[k]??jb.key(jadeDB.last)),{'aria-pressed':mode===k,'data-j-period':k});
 const main=jr(p,'div',null,{class:mode==='day'?'dateFrame':'dateFlat'});
 const bar=jr(main,'div',null,{class:'calendarHead'});
 const target=direction=>mode==='day'||mode==='mtd'?n+direction:mode==='week'?n+direction*7:jb.shift(n,direction+1)-1;
 const max=jb.key(jadeDB.last),min=jb.key(jadeDB.first);
 const go=(dir,text)=>{
   const x=target(dir),b=ja(bar,text,()=>jpick(mode,x),{'aria-label':dir<0?jt(p,'Previous period','Предыдущий период'):jt(p,'Next period','Следующий период'),'data-j-arrow':dir,class:'arrow'});
   b.disabled=mode==='week'?x-jb.idx(x)>max||x+6-jb.idx(x)<min:
       x<min||x>(mode==='day'?max+1:mode==='mom'?jb.first(max)-1:max);
 };
 go(-1,'‹');
 const current=mode==='day'?jdate(p,n).replaceAll('.','')+' · '+jday(p,n):mode==='mom'?mon33(p,n):short33(p,s.current,true);
 ja(bar,current+(jd.calendar?' ▴':' ▾'),()=>{jd.calendar=!jd.calendar;jrenderAll()},{'aria-expanded':jd.calendar,'data-j-calendar':'',class:'pick'});
 go(1,'›');
 let base;
 if(mode==='day'){
  const words=jt(p,['Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays','Sundays'],
    ['понедельников','вторников','сред','четвергов','пятниц','суббот','воскресений']);
  base=jt(p,'Vs the previous 5 ','К среднему за 5 предыдущих ')+words[jb.idx(n)];
 }else{
  const prev=s.reference[0],days=s.current;
  if(mode==='week')base=jday(p,days[0])+(days.length>1?'–'+jday(p,days.at(-1)):'')+' · '+(days.length===7?jt(p,'Full week','Полная неделя'):jt(p,'Partial week','Неполная неделя'))+'\n'+jt(p,'Previous week · ','К предыдущей неделе · ')+short33(p,prev);
  else base=(mode==='mtd'?jt(p,'Month to date · vs ','Динамика месяца · К '):jt(p,'Month over month · vs ','Месяц к месяцу · К '))+label33(p,prev);
 }
 jr(main,'div',base,{class:'basis',style:'white-space:pre-line'});
 if(!jd.calendar)return;
 const cal=jr(p,'div',null,{class:'j-calendar'});
 jr(cal,'b',jdate(p,n,{day:'numeric',month:'long',year:'numeric'}));
 const view=jd.view??jb.first(n),prev=jb.shift(view,-1),next=jb.shift(view,1);
 const controls=jr(cal,'div',null,{class:'j-date-row'});
 ja(controls,'‹',()=>{jd.view=prev;jrenderAll()},{'aria-label':jt(p,'Previous calendar month','Предыдущий месяц календаря')});
 jr(controls,'strong',jdate(p,view,{month:'long',year:'numeric'}));
 const step=ja(controls,'›',()=>{jd.view=next;jrenderAll()},{'aria-label':jt(p,'Next calendar month','Следующий месяц календаря')});step.disabled=next>jb.first(max+1);
 const cells=jr(cal,'div',null,{class:mode==='mom'?'j-month-grid':'j-cal-grid'});
 if(mode==='mom'){
   const year=jb.date(view).getUTCFullYear();
   for(let i=0;i<12;i++){
     const f=jb.key(String(year)+'-'+String(i+1).padStart(2,'0')+'-01'),e=jb.shift(f,1)-1;
     const c=ja(cells,jdate(p,f,{month:'short'}),()=>jpick(mode,e),{'aria-pressed':e===n,'data-j-date':jb.iso(e)});
     c.disabled=e>=jb.first(max)||e<min;
   }
 }else if(mode==='week'){
   for(let x=view-jb.idx(view);x<jb.shift(view,1)&&x<=max;x+=7){
     const stop=Math.min(x+6,max); if(stop<min)continue;
     ja(cells,jrange(p,jb.seq(x,stop)),()=>jpick(mode,stop),{'aria-pressed':n>=x&&n<=stop,'data-j-date':jb.iso(stop),class:'j-cal-week'});
   }
 }else{
   for(let i=0;i<7;i++)jr(cells,'span',jday(p,4+i));
   for(let i=0;i<jb.idx(view);i++)jr(cells,'span','');
   for(const x of jb.seq(view,jb.shift(view,1)-1)){
     const state=jstate(x),b=ja(cells,String(jb.date(x).getUTCDate()),()=>jpick(mode,x),
       {'aria-pressed':x===n,'aria-label':jdate(p,x,{day:'numeric',month:'long',year:'numeric'})+' · '+jstateText(p,state),
        'data-j-state':state,'data-j-date':jb.iso(x)});
     b.disabled=x>(mode==='day'?max+1:max)||x<min;
   }
 }
 jr(cal,'p',['ready','partial','error'].map(s=>jstateText(p,s)).join(' · '),{class:'j-muted'});
}
function jalert(p,s){
 const box=jr(p,'div',null,{role:'status',class:'j-alert','data-j-data-status':s});
 jr(box,'strong',jstateText(p,s));
}

function jvalueRow(p,label,v){return jrow(p,label,jmoney(p,v,2)+' IDR')}
function jpart(p,title,rows,field,key,category=null,group=null){
 const dims=jr(p,'div',null,{class:'split10','data-j-top':key});
 const sorted=rows.slice().sort((a,b)=>Math.abs(b[1][field])-Math.abs(a[1][field]));
 for(const sign of [1,-1]){
   const cell=jr(dims,'div'), selected=sorted.filter(([,x])=>sign*x[field]>0);
   jr(cell,'b',jt(p,sign===1?'Positive':'Negative',sign===1?'Положительные':'Отрицательные')+' · '+selected.length,{class:sign===1?'j-positive':'j-negative'});
   jr(cell,'small',jmillion(p,selected.reduce((a,x)=>a+x[1][field],0)));
   for(const [id,x] of selected.slice(0,10)){
     const q=jr(cell,'div',null,{class:'j-top-item dish10'});
     jr(q,'span',jadeDB.sku[id].slice(0,2).filter(Boolean).join(' · '));box33(q,sign33(x[field]),'b',mil33(p,x[field]));
   }
 }
 const go=ja(p,jt(p,'All BCG items','Все позиции BCG'),()=>{
   for(const panel of p.closest('[data-jade]').querySelectorAll('details[data-j-fold]'))jd.fold[panel.dataset.jFold]=panel.open;
   jd.bcg={g:group||'',c:category||'',show:true,field,
          title,query:'',class:'',scroll:window.scrollY};jrenderAll();window.scrollTo(0,0)},
          {'data-j-open-bcg':'',class:'j-pill'});
 return go;
}
function jdistribution(p,title,map,other,count,id){
 const d=jdetails(p,title,'dist-'+id);
 const all=new Set([...Object.keys(map),...other.flatMap(Object.keys)]);
 for(const x of [...all].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))){
  const baseline=other.length?other.reduce((v,z)=>v+(z[x]||0),0)/other.length:null;
  if(!map[x]&&!baseline)continue;
  const label=id==='clock'&&/^[oc][0-9]+$/.test(x)?(x[0]==='o'?jt(p,'Opened ','Открытие '):jt(p,'Closed ','Закрытие '))+String(x.slice(1)).padStart(2,'0')+':00':x;
  jrow(d,label,jnum(p,baseline,1)+' → '+jnum(p,map[x]||0));
 }
 jrow(d,jt(p,'Confirmed current coverage','Подтверждённый охват'),jnum(p,Object.values(map).reduce((a,b)=>a+b,0))+' / '+count);
}
function jfactors(p,s){
 const f=s.f,b=s.baseline,v=s.cur.v,t=(e,r)=>jt(p,e,r);
 const host=jsection(p,t('Revenue drivers','Факторы выручки'),'drivers',true);
 const n=box33(host,'ma9 bars');
 if(!f){box33(n,'meta','p',t('A complete comparison and positive denominators are needed.','Нужна полная сопоставимая база и ненулевые знаменатели.'));return}
 const amount=x=>mil33(p,x)+' IDR';
 box33(n,'meta','div',label33(p,s.current)+(jd.mode==='day'?' · '+jday(p,jd.selected):'')+' · '+basis33(p,s));
 const stat=box33(n,'stat');box33(stat,sign33(f.change),'strong',amount(f.change));jchange(stat,jratio(v.gross,b.gross),'%');
 const lead=box33(n,'intro9');
 jr(lead,'span',t('Check count contributed ','Вклад числа чеков '));box33(lead,sign33(f.check),'b',mil33(p,f.check));
 jr(lead,'span',t(', average check ',', среднего чека '));box33(lead,sign33(f.average),'b',mil33(p,f.average));
 jr(lead,'span',t('. Within the average check, items per check contributed ','. Из них за счёт числа позиций в чеке ')+mil33(p,f.quantity)+t(', average item price ',', за счёт средней стоимости позиции ')+amount(f.price)+'.');
 const cards=box33(n,'pair9'),panels=[],buttons=[];
 for(const [key,name,value,x,y] of [
  ['checks',t('Check count','Число чеков'),f.check,b.closed,v.closed],
  ['average',t('Average check','Средний чек'),f.average,b.avg,v.avg]]){
   const small=key==='checks',fmt=z=>small?jnum(p,z,Number.isInteger(z)?0:1):jmoney(p,z);
   const button=ja(cards,null,()=>{},{'data-j-factor':key});buttons.push(button);
   box33(button,'label9','span',name);box33(button,sign33(value),'strong',mil33(p,value));
   box33(button,'growth-label','span',f.change>0?t('Growth impact','Вклад в рост'):t('Revenue impact','Вклад в изменение'));
   const diff=jratio(y,x);box33(button,'diff9 '+sign33(diff),'span',diff==null?'—':jnum(p,diff,2,true)+'%');
   box33(button,'before9','span',fmt(x)+' → '+fmt(y));
   const d=box33(n,'inside');panels.push(d);
   jrow(d,name,(y>x?'+':'')+fmt(y-x)+(small?'':' IDR'));
   jvalueRow(d,t('Exact contribution','Точный вклад'),value);
   if(small){
    jdistribution(d,t('Opening and closing · Bali','Открытие и закрытие · Бали'),s.cur.clock,s.previous.map(x=>x.clock),v.closed*2,'clock');
    jdistribution(d,t('Service mode','Канал обслуживания'),s.cur.channels,s.previous.map(x=>x.channels),v.closed,'channel');
    jdistribution(d,t('Payment method','Способ оплаты'),s.cur.payment,s.previous.map(x=>x.payment),v.closed,'payment');
   }else{
    jvalueRow(d,t('Items per check','Позиций на чек'),f.quantity);
    jvalueRow(d,t('Average item price','Средняя стоимость позиции'),f.price);
    history33(d,s,'avg','money')
   }
 }
 const select=k=>{jd.factor=k;buttons.forEach((b,i)=>{b.setAttribute('aria-expanded',k===i);panels[i].hidden=k!==i})};
 buttons.forEach((e,i)=>e.onclick=()=>select(jd.factor===i?null:i));select(jd.factor);
 const children=jr(n,'div',null,{class:'under bands','data-j-nesting':''});
 box33(children,'caption','div',t('Average check · what drove ','Средний чек · откуда ')+amount(f.average)+'?');
 const component=(key,name,a,z,value,fmt)=>{
  const d=jdetails(children,null,key),entry=box33(d.firstElementChild,'entry','span');
  const l=box33(entry,'line9','span');jr(l,'span',name);box33(l,sign33(value),'b',mil33(p,value));
  const bar=jr(box33(entry,'track','span'),'i');bar.style.width=100*Math.abs(value)/Math.max(1,Math.abs(f.quantity)+Math.abs(f.price))+'%';
  if(value<0)bar.style.background='var(--red)';
  const small=jr(entry,'small',fmt(a)+' → '+fmt(z)+' · ');jchange(small,jratio(z,a),'%');
  return box33(d,'inside')
 };
 const quantity=component('quantity',t('Items per check','Позиций на чек'),b.units,v.units,f.quantity,x=>jnum(p,x,2));
 const unit=component('value',t('Average item price','Средняя стоимость позиции'),b.unit,v.unit,f.price,x=>jmoney(p,x));
 const all=Object.entries(f.by);
 function breakdown(parent,label,rows,key){
  const d=jdetails(parent,null,key),sum=d.firstElementChild;
  const count=r=>rows.reduce((q,[id])=>q+(r.sku.get(id)?.[0]||0)/1e7,0)/r.v.closed;
  const base=s.previous.reduce((a,z)=>a+count(z),0)/s.previous.length;
  const value=rows.reduce((a,[,z])=>a+z.qty,0);
  const nm=jr(sum,'span',label);jr(nm,'small',rows.length?jnum(p,base,2)+' → '+jnum(p,count(s.cur),2):t('No sales in either period','Нет строк в обоих периодах'));
  box33(sum,sign33(value),'b',mil33(p,value));return box33(d,'inside')
 }
 for(const g of [...new Set(['Kitchen','Bar','Shisha',...Object.values(jadeDB.categories).map(a=>a[1])])]){
  const rows=all.filter(([id])=>jadeDB.categories[jadeDB.sku[id][2]][1]===g);
  const name=direction33(p,g);
  const stream=breakdown(quantity,name,rows,'direction-'+g);
  const cats=Object.entries(jadeDB.categories).filter(([,cat])=>cat[1]===g).map(([id,cat])=>[id,cat[0],rows.filter(([item])=>String(jadeDB.sku[item][2])===id)]);
  const impact=r=>Math.abs(r.reduce((a,[,x])=>a+x.qty,0));
  for(const [id,nm,list] of cats.sort((a,b)=>impact(b[2])-impact(a[2]))){
   const d=breakdown(stream,nm,list,'category-'+id);
   jpart(d,nm,list,'qty','qty-'+id,id,g);
  }
  jpart(stream,name,rows,'qty','qty-'+g,null,g);
 }
 jpart(quantity,t('Items per check','Позиций на чек'),all,'qty','qty-all');

 const rows=[
  ['mix',jt(p,'Sales mix','Структура продаж')],
  ['menu',jt(p,'Verified nominal price movement','Подтверждённая динамика номинальной цены')],
  ['discount',jt(p,'Verified discount movement','Подтверждённая динамика скидки')],
  ['entry',jt(p,'Items appearing or disappearing in sales','Появление и исчезновение позиций из продаж')],
  ['residual',jt(p,'Item attribution pending','Неразнесённое изменение по позициям')]];
 for(const [field,title] of rows){
   const d=jdetails(unit,title+' · '+jmillion(p,all.reduce((x,y)=>x+y[1][field],0)),'unit-'+field);
   jpart(d,title,all,field,'unit-'+field);
 }
 jvalueRow(unit,jt(p,'Item sales to Gross Revenue reconciliation','Сверка товарных строк до общей выручки'),f.remainder);
 jr(unit,'p',jt(p,'Zero or unverified quantities and incomplete list-price evidence stay in the residual. No claim about menu removals.',
  'Нулевые или неподтверждённые количества и неполная история цен остаются в остатке. Отсутствие продаж не доказывает удаление из меню.'),{class:'j-muted'});
 jpart(unit,jt(p,'Average item value','Средняя стоимость позиции'),all,'unit','unit-all');
 const expl=jdetails(n,t('How it is calculated','Как рассчитано'),'formula');
 jvalueRow(expl,t('Check count','Число чеков'),f.check);jvalueRow(expl,t('Average check','Средний чек'),f.average);
 jvalueRow(expl,t('Total change','Изменение выручки'),f.change);
 jr(expl,'p',t('We change closed check count first, then items per check and average item price. The last two are already part of the average check.','Сначала меняем число закрытых чеков, затем количество позиций на чек и среднюю стоимость позиции. Последние два вклада уже учтены в среднем чеке.')+(jd.mode==='day'?t(' Contributions are averaged across five comparisons.',' Усредняем вклады по пяти сравнениям.'):'')+t(' Totals use unrounded values.',' Итоги рассчитаны до округления.'));
}
function direction33(p,g){return jt(p,g,({Kitchen:'Кухня',Bar:'Бар',Shisha:'Кальяны',Other:'Прочее'})[g]||g)}

function jmetricList(p){
 return [
  ['gross',jt(p,'Gross Revenue','Общая выручка'),'money'],['closed',jt(p,'Closed checks','Закрытые чеки'),'count'],
  ['avg',jt(p,'Average check · all closed','Средний чек · все закрытые'),'money'],['qty',jt(p,'Items','Позиций'),'count'],
  ['units',jt(p,'Items per check','Позиций на чек'),'num'],['unit',jt(p,'Average item value','Средняя стоимость позиции'),'money'],
  ['fc_share',jt(p,'Food Cost · % of Gross','Себестоимость · % общей выручки'),'pct']];
}
function jmetric(p,v,type){
 if(type==='money')return jmoney(p,v,0);
 if(type==='pct')return v==null?'—':jnum(p,v*100,2)+'%';
 return jnum(p,v,type==='num'?2:(v&&!Number.isInteger(v)?1:0));
}
function jcharts(p,s){
 const mode=jd.mode,day=mode==='day',m=mode==='mtd',t=(e,r)=>jt(p,e,r);
 const n=jsection(p,day?t('Trend · ','Динамика ')+jday(p,jd.selected):mode==='week'?t('5-week trend','Динамика за 5 недель'):m?t('Month-to-date trend','Динамика месяца'):t('5-month trend','Динамика за 5 месяцев'),'trend');
 const gross=days=>{const a=jb.aggregate(jadeDB,days);return a?.complete?a.v.gross:null};
 const cur=s.chart.map(gross),base=m?s.monthlyBase.map(gross):[],len=cur.length;
 const gap=cur.map((x,i)=>x==null||base[i]==null?null:x-base[i]);
 const series=m?cur.map((x,i)=>jratio(x,base[i])):cur,mean=day?s.baseline?.gross:null;
 const valid=[...series,mean].filter(v=>v!=null),low=Math.min(...valid),high=Math.max(...valid);
 const x=i=>100*(i+.5)/len,y=v=>high===low?50:88-74*(v-low)/(high-low);
 const dayLabel=i=>mode==='mom'?jdate(p,s.chart[i][0],{month:'short'}).replaceAll('.',''):jdate(p,s.chart[i][0]).replaceAll('.','').replace(' ','\n');
 const panel=box33(n,'box'),top=box33(panel,'row'),name=jr(top,'span'),number=jr(top,'b');
 const plot=jr(panel,'div',null,{class:'plot4','data-j-points':len});
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');plot.append(svg);
 function line(a,b,c,d,color,w=1,dash=''){
  const e=document.createElementNS(ns,'line');
  for(const [k,v] of Object.entries({x1:a,y1:b,x2:c,y2:d,stroke:color,'stroke-width':w,'vector-effect':'non-scaling-stroke','stroke-dasharray':dash||'none'}))e.setAttribute(k,v);
  svg.append(e)
 }
 for(const h of [0,50,100])line(0,h,100,h,'#394d46');
 if(mean!=null){line(0,y(mean),100,y(mean),'#efc681',1.5,'5 4');svg.setAttribute('data-j-mean',mean)}
 const buttons=[],long=m&&len>6;
 const pin=box33(plot,'pin','b');
 series.forEach((v,i)=>{
  if(v!=null&&i&&series[i-1]!=null)line(x(i-1),y(series[i-1]),x(i),y(v),'#92dbb5',2);
  const b=ja(plot,null,()=>update(i),{'data-j-point':i,'aria-label':label33(p,s.chart[i])+' · '+(v==null?'—':m?jnum(p,v,2,true)+'%':jmoney(p,v)+' IDR')});
  buttons.push(b);b.style.width=100/len+'%';b.style.left=i*100/len+'%';
  if(v!=null){const dot=jr(b,'i');dot.style.top=(22+y(v))+'px'}
  if(!long){const num=jr(b,'b',v==null?'—':m?jnum(p,v,1,true)+'%':jnum(p,v/1e8,1));num.style.top=(v==null?40:y(v))+'px'}
  if(!long)jr(b,'span',m?'1–'+(i+1):dayLabel(i));
  else if(i%Math.ceil(len/5)===0&&len-1-i>len/8||i===len-1){
   const date=jr(plot,'span','1–'+(i+1),{class:'plot-month-label','aria-hidden':'true'});
   date.style.left=Math.max(5,Math.min(94,x(i)))+'%';
  }
 });
 if(mean!=null){const legend=box33(panel,'muted');box33(legend,'dash4','i');jr(legend,'span',basis33(p,s)+' · '+mil33(p,mean,false))}
 const slider=m&&len>1?jr(box33(panel,'trend4'),'input',null,{type:'range',min:1,max:len,step:1,'aria-label':t('Day of month','День месяца')}):null;
 if(slider)slider.oninput=()=>update(Number(slider.value)-1);
 const current=box33(panel,'row'),date=jr(current,'span'),value=jr(current,'b');
 const extra=box33(n,'call4');
 function update(i){
  jd.point=i;buttons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  if(slider)slider.value=i+1;
  const v=series[i];pin.hidden=!long||v==null;
  if(!pin.hidden){pin.style.left=Math.max(14,Math.min(86,x(i)))+'%';pin.style.top=y(v)+'px';pin.textContent=jnum(p,v,2,true)+'%'}
  name.textContent=m?t('Gap vs prior month','Разрыв с прошлым месяцем'):t('Revenue, M IDR','Выручка, млн IDR');
  number.textContent=v==null?'—':m?jnum(p,v,2,true)+'%':mil33(p,v,false);
  date.textContent=label33(p,s.chart[i]);value.textContent=cur[i]==null?'—':jmoney(p,cur[i])+' IDR';
  extra.replaceChildren();
  if(m){
   const amount=gap[i];
   if(amount==null){jr(extra,'p',t('No exact comparison for these dates','Нет точной базы за эти даты'));return}
   box33(extra,'muted','div',short33(p,s.chart[i])+t(' vs ',' · к ')+short33(p,s.monthlyBase[i]));
   box33(extra,'tvalue '+sign33(amount),'strong',mil33(p,amount)+' IDR');
   for(const step of [1,2])if(i+1>=step&&(i+1===step||gap[i-step]!=null)){
    const delta=amount-(i+1===step?0:gap[i-step]);
    jrow(extra,step===1?t('One-day change in gap','Изменение разрыва за день'):t('Two-day change in gap','Изменение разрыва за два дня'),mil33(p,delta)+' IDR')
   }
  }
 }
 update(Math.min(jd.point??len-1,len-1));
 const title=day?t('Daily comparison','Сравнение показателей дня'):mode==='week'?t('Week comparison','Сравнение недель'):m?t('Days ','Сравнение за ')+(len===1?'1':'1–'+len)+t('',' число'):t('Month comparison','Сравнение месяцев');
 const table=jsection(p,title,'comparison',true);
 
 const col=a=>!a.length?'—':day?jdate(p,a[0]):mode==='week'?jb.date(a[0]).getUTCDate()+'–'+jb.date(a.at(-1)).getUTCDate():jdate(p,a[0],{month:'short'});
 if(!day)box33(table,'muted','p',label33(p,s.current)+' · '+basis33(p,s));
 const head=box33(table,'m4grid muted');for(const text of [t('Metric','Показатель'),col(s.current),day?t('Avg of 5','Среднее за 5'):col(s.reference[0]),'Δ'])jr(head,'span',text);
 const labels=t(['Revenue, M','All checks','Avg check','Items','Items per check','Average item price','Cost share'],['Выручка, млн','Все чеки','Средний чек','Позиции','Позиций на чек','Средняя стоимость позиции','Доля себестоимости']);
 for(const [i,[id,label,type]] of jmetricList(p).entries()){
  const a=s.cur.v[id],b=s.baseline?.[id],fmt=x=>x==null?'—':id==='gross'?jnum(p,x/1e8,2):jmetric(p,x,type);
  const button=ja(table,null,()=>{},{class:'m4grid','data-j-fold':'metric-'+id});
  const icon=jr(jr(button,'span',labels[i]),'em');jr(button,'span',fmt(a));jr(button,'span',fmt(b));
  jchange(button,id==='fc_share'?(a==null||b==null?null:100*(a-b)):jratio(a,b),id==='fc_share'?t(' pp',' п.п.'):'%',id!=='fc_share');
  const d=box33(table,'detail4');
  const show=()=>{d.hidden=!jd.fold['metric-'+id];icon.textContent=d.hidden?'+':'−';button.setAttribute('aria-expanded',!d.hidden);
   if(!d.hidden&&!d.children.length){box33(d,'muted','div',label+' · '+basis33(p,s)+' · '+jmetric(p,b,type));history33(d,s,id,type)}};
  button.onclick=()=>{jd.fold['metric-'+id]=d.hidden;show()};show()
 }
}

function jcategories(p,s){
 const t=(en,ru)=>jt(p,en,ru);
 const n=jsection(p,t('Category sales','Продажи по категориям'),'categories');
 box33(n,'muted','p',label33(p,s.current)+' · '+basis33(p,s));
 const groups=new Map();
 for(const item of s.cats){
  const group=jadeDB.categories[item.id][1];
  if(!groups.has(group))groups.set(group,{name:direction33(p,group),items:[],current:0,prior:s.baseline?0:null,delta:s.baseline?0:null});
  const row=groups.get(group);
  row.items.push(item);row.current+=item.current;
  if(s.baseline){row.prior+=item.prior;row.delta+=item.delta}
 }
 const active=[...groups.values()].filter(g=>g.items.some(x=>x.variants));
 const positive=active.filter(g=>g.delta>0);
 const delta=s.baseline?s.cur.v.line_sales-s.baseline.line_sales:null;
 jrow(n,t('Directions growing','Направлений в росте')+' · '+(s.baseline?positive.length+'/'+active.length:'—'),jmillion(p,delta));
 box33(n,'muted','p',t('Item sales and change, million IDR','Продажи по позициям и изменение, млн IDR'));
 function detail(parent,x){
   const [label,group]=jadeDB.categories[x.id];
   const line=jr(parent,'div',null,{class:'category33'});
   const pane=jr(line,'div',null,{class:'j-category-panel',hidden:''});
   const key='cat-'+x.id;
   const button=ja(line,null,()=>{pane.hidden=!pane.hidden;button.setAttribute('aria-expanded',String(!pane.hidden));jd.fold[key]=!pane.hidden},
        {'aria-expanded':false,'data-j-category':x.id,class:'catSeven'});
   line.insertBefore(button,pane);
   box33(button,'catName','span',label);jr(button,'strong',jnum(p,x.current/1e8,2));
   jr(button,'b',x.delta==null?'—':jnum(p,x.delta/1e8,2,true),{class:x.delta>0?'j-positive':x.delta<0?'j-negative':''});
   box33(button,'catIcon','span','›');
   if(jd.fold[key]){pane.hidden=false;button.setAttribute('aria-expanded','true')}
   jvalueRow(pane,t('Item sales','Продажи по позициям'),x.current);
   jvalueRow(pane,t('Comparison','Период сравнения'),x.prior);
   jrow(pane,t('Share of Gross Revenue','Доля общей выручки'),(s.cur.v.gross===0?'—':jnum(p,100*x.current/s.cur.v.gross,2)+'%'));
   const q=jrow(pane,t('Change','Изменение'),jmillion(p,x.delta));jchange(q,jratio(x.current,x.prior),'%');
   jr(pane,'p',direction33(p,group)+' · '+jrange(p,s.current),{class:'j-muted'});
   if(!x.variants)jr(pane,'p',s.cur.complete&&s.baseline?t('No sales in either period','Нет продаж в обоих периодах')
     :t('No entries in the available records','В доступных записях нет позиций'),{class:'j-muted'});
 }
 for(const group of ['Kitchen','Bar','Shisha','Other']){
  const stats=groups.get(group);
  if(!stats)continue;
  const d=jdetails(n,null,'sales-direction-'+group);
  d.setAttribute('data-j-sales-direction',group);
  const sum=d.firstElementChild;
  sum.className='catSeven';
  jr(sum,'span',stats.name);
  jr(sum,'strong',jnum(p,stats.current/1e8,2));
  jr(sum,'b',stats.delta==null?'—':jnum(p,stats.delta/1e8,2,true),{class:stats.delta>0?'j-positive':stats.delta<0?'j-negative':''});
  jr(sum,'span','›');
  for(const item of stats.items)detail(d,item);
 }
 const prompt=jdetails(n,t('What to check','Что проверить'),'sales-check');
 jr(prompt,'p',t('Review unit volumes and recorded discounts for the categories with the largest changes.',
                 'У категорий с наибольшими изменениями сопоставьте объёмы и подтверждённые скидки.'));
 const totals=jdetails(n,t('Reconcile totals','Сверка суммы'),'sales-reconcile');
 jvalueRow(totals,t('Item sales','Продажи по позициям'),s.cur.v.line_sales);
 jvalueRow(totals,t('Bridge from item sales to Gross','Разница товарных строк и общей выручки'),s.cur.v.gross-s.cur.v.line_sales);
 jvalueRow(totals,t('Gross Revenue','Общая выручка'),s.cur.v.gross);
 const sig=jsection(p,t('Key signal','Ключевой сигнал'),'signal');
 box33(sig,'muted','p',label33(p,s.current)+' · '+basis33(p,s));
 const unknown=x=>/без категории|uncategori[sz]ed|unassigned/i.test(jadeDB.categories[x.id][0]);
 const driverGroups=active.map(g=>{
  const items=g.items.filter(x=>!unknown(x));
  return {items,name:g.name,delta:items.reduce((a,x)=>a+(x.delta||0),0),base:items.reduce((a,x)=>a+(x.prior||0),0)};
 }).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
 const driver=driverGroups[0];
 if(s.baseline&&driver?.delta){
  const call=box33(sig,'call4');
  jrow(call,driver.name,jmillion(p,driver.delta));
  const relative=jratio(driver.base+driver.delta,driver.base);
  const category=driver.items.find(x=>x.delta);
  jr(call,'p',(relative==null?'':jnum(p,relative,2,true)+'% · ')+t('Largest classified change in item sales.','Наибольшее изменение по классифицированным продажам.')+
     (category?' '+jadeDB.categories[category.id][0]+' · '+jmillion(p,category.delta)+'.':''));
 }else jr(sig,'p',t('No confirmed category shift with the available comparison.','Подтверждённого изменения категорий по имеющейся базе нет.'));
 if(s.cats.some(x=>unknown(x)&&x.delta))jr(sig,'p',t('Unclassified items remain in the revenue reconciliation.','Позиции без категории сохранены в сверке выручки.'),{class:'j-muted'});
}
function lazy33(panel, render){
 const fill=()=>{if(panel.open&&!panel.dataset.ready){render();panel.dataset.ready='1'}};
 fill();panel.addEventListener('toggle',fill);
}
function opType33(p,type){
 return ({
   recorded_check_rate:jt(p,'Recorded check-level rate','Ставка по чеку'),
   poster_promotion:jt(p,'Poster promotion','Акция Poster'),
 })[type]||jt(p,'Type not verified','Тип не подтверждён');
}
function jregister(p,slips,zero){
 const reasons=new Map(),actors=new Map(),rates=new Map();
 const reasonOf=x=>x[4]||jt(p,'Reason not recorded','Причина не указана');
 const actorOf=x=>x[3]||jt(p,'Closing employee unverified','Закрывший сотрудник не подтверждён');
 const amount=x=>zero?x[9]:(x[11]||0);
 const title=zero?jt(p,'Food Cost','Себестоимость'):jt(p,'Confirmed discount','Подтверждённая скидка');
 for(const check of slips){
    const reason=reasonOf(check),actor=actorOf(check),rate=check[7];
    for(const [m,k] of [[reasons,reason],[actors,actor],[rates,rate]]){
       if(!m.has(k))m.set(k,[]);
       m.get(k).push(check);
    }
 }
 if(!slips.length)return;
 const prefix=zero?'zero':'discount';
 const ratePanel=jdetails(p,jt(p,'Breakdown by rate','Разбивка по ставке'),'rates-'+prefix);
 for(const [rate,list] of [...rates].sort((a,b)=>Number(b[0])-Number(a[0]))){
    jrow(ratePanel,jnum(p,Number(rate),1)+'% · '+list.length,
         title+' · '+jmoney(p,list.reduce((a,b)=>a+amount(b),0),2)+' IDR');
 }
 function detail(container,row,branch){
   const [day,id,time,closer,reason,approved,recipient,rate,paid,fc,before,discount,lines,,type,ops=[],trace={}]=row;
   const slip=jdetails(container,'#'+id+' · '+day+(time?' · '+time+' Bali':''),prefix+'-check-'+branch+'-'+id);
   lazy33(slip, ()=>{
   jrow(slip,jt(p,'Opened / closed · Bali','Открытие / закрытие · Бали'),(trace.open||'—')+' / '+(time||'—'));
   jrow(slip,jt(p,'Service mode / payment method','Канал / способ оплаты'),(trace.channel||'—')+' / '+(trace.pay||'—'));
   jrow(slip,jt(p,'Reason','Причина'),reason||'—');
   jrow(slip,jt(p,'Closed by','Чек закрыл'),closer||'—');
   jrow(slip,jt(p,'Approved by','Согласовал'),approved||'—');
   jrow(slip,jt(p,'Recipient','Получатель'),recipient||'—');
   jrow(slip,jt(p,'Recorded rate','Зафиксированная ставка'),jnum(p,Number(rate),1)+'%');
   jvalueRow(slip,jt(p,'Before discounts · covered lines','До скидок · покрытые строки'),before);
   jvalueRow(slip,jt(p,'Verified amount discounted','Подтверждённая скидка'),discount);
   jvalueRow(slip,jt(p,'Paid amount','Оплата по чеку'),paid);
   jvalueRow(slip,jt(p,'Food Cost','Себестоимость'),fc);
   if(ops.length) for(const op of ops){
     const item=jdetails(slip,opType33(p,op.type)+(op.promotion?' #'+op.promotion:''),prefix+'-op-'+branch+'-'+op.id);
     jrow(item,jt(p,'Operation reference','ID операции'),op.id);
     if(op.rate!=null)jrow(item,jt(p,'Operation rate','Ставка операции'),jnum(p,Number(op.rate),1)+'%');
     jrow(item,jt(p,'Verified before and after','Подтверждённые до и после'),jmoney(p,op.before,2)+' → '+jmoney(p,op.after,2));
     jvalueRow(item,jt(p,'Verified discount amount','Подтверждённая сумма скидки'),op.amount);
   }
   for(const [sku,q,paidLine,cost,prior] of lines){
     const name=(jadeDB.sku[sku]||[sku]).slice(0,2).filter(Boolean).join(' · ');
     jrow(slip,name+' · '+sku,jnum(p,Number(q),1)+' · '+jmoney(p,prior,2)+' → '+jmoney(p,paidLine,2)+' IDR');
   }
   });
 }
 const byReason=jdetails(p,jt(p,'By reason','По причинам'),'reasons-'+prefix);
 for(const [r,rows] of reasons){
   const bin=jdetails(byReason,r+' · '+rows.length,'reason-'+prefix+r);
   jvalueRow(bin,title,rows.reduce((a,x)=>a+amount(x),0));
   const who=new Map();
   for(const x of rows){
     const actor=actorOf(x);
     if(!who.has(actor))who.set(actor,[]);
     who.get(actor).push(x);
   }
   for(const [employee,located] of who){
     const d=jdetails(bin,employee+' · '+located.length,'actor-'+prefix+r+employee);
     for(const x of located)detail(d,x,'reason');
   }
 }
 const byPerson=jdetails(p,jt(p,'All checks by closing employee','Все чеки по закрывшему сотруднику'),'people-'+prefix);
 let populated=false;
 const populate=()=>{
   if(populated)return;populated=true;
   for(const [employee,located] of actors){
     const d=jdetails(byPerson,employee+' · '+located.length,'employee-'+prefix+employee);
     jvalueRow(d,title,located.reduce((a,x)=>a+amount(x),0));
     for(const x of located)detail(d,x,'employee');
   }
 };
 if(byPerson.open)populate();
 byPerson.addEventListener('toggle',()=>{if(byPerson.open)populate()});
}
function jfinance(p,s){
 const f=jsection(p,jt(p,'Finance','Финансы'),'finance',true);box33(f,'f-note','div',label33(p,s.current)+' · IDR');
 const a=s.cur.v,b=s.baseline;
 const gross=jdetails(f,jt(p,'Revenue composition','Состав выручки')+' · '+jmoney(p,a.gross)+' IDR','fin-gross');
 for(const [label,k] of [[jt(p,'Gross Revenue','Общая выручка'),'gross'],[jt(p,'Tax','Налог'),'tax'],
    [jt(p,'Service Charge','Сервисный сбор'),'service'],[jt(p,'Tax & Service Charge','Налог и сервисный сбор'),'tax_service'],
    [jt(p,'Revenue excluding tax','Выручка без налога'),'ex_tax'],
    [jt(p,'Net Revenue (excl. Tax & SC)','Выручка без налога и сервисного сбора'),'net'],
    [jt(p,'Item-level tax reconciliation gap','Разрыв налоговой сверки с товарными строками'),'item_gap'],
    [jt(p,'Margin after Tax, SC and Food Cost','Маржа после налога, сбора и себестоимости'),'margin']])
   jvalueRow(gross,label,k==='ex_tax'?a.gross-a.tax:a[k]);
 if(b){
   jvalueRow(gross,jt(p,'Margin change','Изменение маржи'),a.margin-b.margin);
   jvalueRow(gross,jt(p,'Tax and service change in that bridge','Изменение налога и сбора в мосте'),a.tax_service-b.tax_service);
 }
 jr(gross,'p',jt(p,'Payments already reflect discounts. The difference to item lines remains an open reconciliation.',
   'Скидки уже учтены в оплате. Разница с товарными строками остаётся на сверке.'),{class:'j-muted'});
 const taxEvidence=jdetails(gross,jt(p,'Poster tax reconciliation evidence','Доказательства сверки налогов Poster'),'tax-reconciliation');
 const native=s.cur.days.map(d=>jadeDB.financeEvidence?.[jb.iso(d)]).filter(Boolean);
 const covered=native.reduce((acc,e)=>acc+e.covered,0);
 if(covered){
    const total=k=>native.reduce((acc,e)=>acc+e.totals[k],0);
    jrow(taxEvidence,jt(p,'Raw receipts matched','Сверено исходных чеков'),covered+' / '+a.closed);
    for(const [label,k] of [[jt(p,'Receipt tax','Налог чека'),'tax'],[jt(p,'Item tax type 1','Налог строк типа 1'),'type1'],
       [jt(p,'Item tax type 2 · separate','Налог строк типа 2 · отдельно'),'type2'],[jt(p,'Item sales + SC − Gross','Продажи строк + сбор − общая выручка'),'line_to_gross'],
       [jt(p,'Receipt rounding','Округление чеков'),'round'],[jt(p,'Reconstructed net gap','Воспроизведённый разрыв Net'),'net_gap']])jvalueRow(taxEvidence,label,total(k));
    const serviceMatches=native.reduce((acc,e)=>acc+(e.serviceTaxMatches||0),0);
    jrow(taxEvidence,jt(p,'Service tax identity verified per receipt','Формула налога на сервис сверена по чекам'),serviceMatches+' / '+covered);
    if(serviceMatches===covered&&covered===a.closed){
     jvalueRow(taxEvidence,jt(p,'Service part of receipt tax','Налоговая доля сервисного сбора'),total('service_tax'));
     jr(taxEvidence,'p',jt(p,'On each matched receipt, the gap equals item tax type 2 plus Service Charge × 10/110. Receipt-level Net follows the approved reporting formula.',
       'По каждому сверённому чеку разрыв равен налогу строк типа 2 плюс сервисный сбор × 10/110. Net по чеку следует утверждённой формуле отчёта.'));
    }else jr(taxEvidence,'p',jt(p,'Item tax type 2 stays separate. The service tax identity has partial source coverage for these dates.',
       'Налог строк типа 2 показан отдельно. Формула налога на сервис подтверждена для части исходных чеков.'));
 }
 const fc=jdetails(f,jt(p,'Food Cost','Себестоимость продаж')+' · '+jnum(p,a.fc_share==null?null:a.fc_share*100,2)+'%','fin-cost');
 for(const [label,k] of [[jt(p,'Poster Food Cost','Себестоимость по Poster'),'fc'],
     [jt(p,'Paid-check Food Cost','Себестоимость чеков с оплатой'),'positive_fc'],
     [jt(p,'Zero-check Food Cost','Себестоимость нулевых чеков'),'zero_fc'],
     [jt(p,'Negative-payment checks','Чеки с отрицательной оплатой'),'negative_fc']]){
    const row=jvalueRow(fc,label,a[k]);
    const base=jr(row,'small',jt(p,'Gross ','Общая ')+jnum(p,jb.div(100*a[k],a.gross),2)+'% · Net '+jnum(p,jb.div(100*a[k],a.net),2)+'%');
 }
 const sectors=jdetails(fc,jt(p,'Poster Food Cost by direction','Себестоимость Poster по направлениям'),'cost-directions');
 const costsByDirection=new Map();
 for(const [sku,v] of s.cur.sku){
  const name=jadeDB.categories[jadeDB.sku[sku][2]][1];
  costsByDirection.set(name,(costsByDirection.get(name)||0)+v[2]);
 }
 for(const [name,value] of costsByDirection){
  jrow(sectors,direction33(p,name),jmoney(p,value,2)+' · Gross '+jnum(p,jb.div(100*value,a.gross),2)+'% · Net '+jnum(p,jb.div(100*value,a.net),2)+'%');
 }
 const checkedCosts=[...costsByDirection.values()].reduce((x,y)=>x+y,0);
 jb.equal(checkedCosts,a.fc,'cost by direction');
 const rangeKey=jb.iso(s.current[0])+'/'+jb.iso(s.current.at(-1));
 const costs=jadeDB.costPeriods?.[rangeKey];
 const theory=costs?.theory,actual=costs?.actual;
 const valid=x=>s.cur.complete&&x?.verified===true&&Number.isSafeInteger(x.amount)&&!!x.scope;
 function showCost(label,x){
  const r=jrow(fc,label,valid(x)?jmoney(p,x.amount,2)+' IDR':'—');
  if(valid(x)){
   const share=n=>n?jnum(p,100*x.amount/n,2)+'%':'—';
   jr(r,'small','Gross '+share(a.gross)+' · Net '+share(a.net)+' · '+x.scope);
  }else{
   const message=x?.document==='SALE_DATE_RECIPE_AND_COST'
     ?jt(p,'Missing complete sale-date recipe, modifier and purchase-cost coverage','Нет полного покрытия техкарт, модификаторов и закупочных цен на даты продаж')
     :jt(p,'Missing reconciled opening and closing counts and movements','Нет согласованных начальной и конечной инвентаризаций и движений');
   jr(r,'small',message+(x?.through?' · '+x.through:''));
   if(x?.saleLines!=null)jr(r,'small',jt(p,'Sale lines to cover: ','Строк продаж для сверки: ')+x.saleLines);
  }
 }
 showCost(jt(p,'Theoretical cost from dated recipes','Теоретическая себестоимость'),theory);
 showCost(jt(p,'Actual cost from stock reconciliation','Фактическая себестоимость'),actual);
 const match=valid(theory)&&valid(actual)&&theory.scope===actual.scope;
 jrow(fc,jt(p,'Actual less theoretical','Факт минус теория'),match?jmoney(p,actual.amount-theory.amount,2,true)+' IDR':'—');
 if(!match)jr(fc,'p',jt(p,'The comparison requires dated recipes and a stock count for the same interval and scope.','Для сравнения нужны техкарты на даты продаж и складская сверка за тот же период с тем же охватом.'),{class:'j-muted'});

 if(b){
    jvalueRow(fc,jt(p,'Poster cost change','Изменение себестоимости по Poster'),a.fc-b.fc);
    const costShare=jrow(fc,jt(fc,'Change in Gross share','Изменение доли в общей выручке'),jnum(fc,b.fc_share===null?null:b.fc_share*100,2)+'% → '+jnum(fc,a.fc_share===null?null:a.fc_share*100,2)+'%');
    jchange(costShare,a.fc_share==null||b.fc_share==null?null:100*(a.fc_share-b.fc_share),jt(fc,' pp',' п.п.'),false);
 }
 const checks=jdetails(f,jt(p,'Checks and payments','Чеки и оплата')+' · '+a.closed,'fin-checks');
 for(const [label,k] of [[jt(p,'Closed checks','Закрытые чеки'),'closed'],[jt(p,'Checks with payment','Чеки с оплатой'),'positive'],
    [jt(p,'Zero-payment checks','Чеки без оплаты'),'zero'],[jt(p,'Negative payments','Отрицательная оплата'),'negative'],
    [jt(p,'Fiscal return flags','Признаки фискального возврата'),'returns'],[jt(p,'Items in checks with payment','Позиции в чеках с оплатой'),'positive_qty'],
    [jt(p,'Items · all closed','Позиции · все закрытые'),'qty']])
    jrow(checks,label,jnum(p,a[k],Number.isInteger(a[k])?0:1));
 jvalueRow(checks,jt(p,'Average check · paid only','Средний чек · только с оплатой'),a.avg_positive);
 jvalueRow(checks,jt(p,'Average check · all closed','Средний чек · все закрытые'),a.avg);
 const discounts=jdetails(f,jt(p,'Discounts · confirmed total','Скидки · подтверждённый итог')+' · '+jmoney(p,a.disc_paid+a.zero_discount_verified,2)+' IDR','fin-discounts');
 jrow(discounts,jt(p,'Verified paid-check discounts','Подтверждённые скидки чеков с оплатой'),a.disc_paid_count+' · '+jmoney(p,a.disc_paid,2));
 jrow(discounts,jt(p,'Paid-check discount arithmetic pending','Скидки с незакрытой сверкой'),a.disc_paid_review);
 jvalueRow(discounts,jt(p,'Verified 100% zero-check discount','Подтверждённые скидки 100% в нулевых'),a.zero_discount_verified);
 jr(discounts,'p',jt(p,'Other rates are shown in the register. Unreconciled operations are excluded from confirmed totals.',
   'Другие ставки показаны в реестре. Неподтверждённые операции исключены из подтверждённой суммы.'));
 const discounted=s.cur.slips.filter(x=>Number(x[7])>0||x[11]>0||x[14]);
 const types=jdetails(discounts,jt(p,'By type','По типам'),'discount-types');
 const groups=new Map();
 for(const x of discounted){
  const operations=x[15]||[];
  for(const op of operations.length?operations:[{type:null,id:x[1]+':unverified',amount:null}]){
   if(!groups.has(op.type))groups.set(op.type,new Map());
   groups.get(op.type).set(op.id,op);
  }
 }
 for(const [type,ids] of groups){
   const rows=[...ids.values()],confirmed=rows.filter(r=>r.amount!=null);
   jrow(types,opType33(p,type)+' · '+rows.length,
        (confirmed.length?jmoney(p,confirmed.reduce((a,x)=>a+x.amount,0),2)+' IDR':'—')+
        ' · '+confirmed.length+'/'+rows.length);
 }
 const commercial=discounted.filter(x=>x[13]==='positive'),zeroDiscounted=discounted.filter(x=>x[13]==='zero');
 for(const [name,key,rows] of [
  [jt(p,'Paid-check discount register','Реестр скидок оплаченных чеков'),'paid-discount-register',commercial],
  [jt(p,'Zero-check discount register','Реестр скидок нулевых чеков'),'zero-discount-register',zeroDiscounted],
  [jt(p,'Other discount register','Реестр прочих скидок'),'other-discount-register',discounted.filter(x=>!['positive','zero'].includes(x[13]))],
 ]){
  if(rows.length){const detail=jdetails(discounts,name,key);lazy33(detail,()=>jregister(detail,rows,false))}
 }
 const z=jdetails(f,jt(p,'Zero checks','Нулевые чеки')+' · '+a.zero,'fin-zero');
 jrow(z,jt(p,'With items / empty','С позициями / пустые'),a.zero_items+' / '+a.zero_empty);
 jrow(z,jt(p,'Recorded 100% rate','Ставка 100% в системе'),a.zero_100);
 jrow(z,jt(p,'Share of closed checks','Доля всех закрытых чеков'),jnum(p,a.zero_share===null?null:a.zero_share*100,2)+'%');
 if(b)jrow(z,jt(p,'Count and share vs. the comparison','Число и доля к периоду сравнения'),jnum(p,b.zero,1)+' → '+a.zero+' · '+jnum(p,
   a.zero_share==null||b.zero_share==null?null:100*(a.zero_share-b.zero_share),2,true)+jt(p,' pp',' п.п.'));
 jvalueRow(z,jt(p,'Covered value before discounts','Покрытая стоимость до скидок'),a.pre_zero);
 jrow(z,jt(p,'Items missing a before-discount price','Строки без цены до скидки'),a.pre_missing);
 jvalueRow(z,jt(p,'Food Cost, already included in total','Себестоимость, уже учтённая в итоге'),a.zero_fc);
 lazy33(z,()=>jregister(z,s.cur.slips.filter(x=>x[13]==='zero'),true));
 const meta=jdetails(f,jt(p,'Sources and verification status','Источники и статус сверки'),'fin-status');
 jrow(meta,jt(p,'Data through · Jakarta','Данные по · Джакарта'),jadeDB.last);
 jrow(meta,jt(p,'Updated · Bali','Обновление · Бали'),jadeDB.stamp);
 jrow(meta,jt(p,'Dates covered','Дат в источнике'),s.cur.days.length+' / '+s.current.length);
 const salesChecked=s.cur.days.filter(day=>jadeDB.statuses[jb.iso(day)][5]==='reconciled').length;
 jrow(meta,jt(p,'Sales archive cross-check','Сверка с архивом продаж'),salesChecked+' / '+s.cur.days.length);
 if(salesChecked!==s.cur.days.length)jr(meta,'p',jt(p,'Verified ledger figures are available while delivery of the separate Sales Mix archive is pending.',
     'Показаны проверенные суммы реестра. Доставка отдельного архива Sales Mix ещё ожидается.'));
 jrow(meta,jt(p,'Report revisions and finance status','Ревизии и статус финансов'),
       s.cur.days.map(day=>jadeDB.statuses[jb.iso(day)].slice(1,4)).filter(row=>row[0]!==null).length+' '+jt(p,'dated daily reports','датированных дневных отчётов'));
 const revised=s.cur.days.map(jb.iso).filter(day=>jadeDB.differences[day]);
 if(revised.length){
   const notes=jdetails(meta,jt(p,'Differences from archived Daily reports','Отличия от датированных Daily'),'fin-revisions');
   jr(notes,'p',jt(p,'The screen uses the latest reconciled ledger. Archived originals retain historical revisions; their values are shown beside the latest values.',
     'На экране последний сверенный реестр. Архивные оригиналы сохраняют исходные ревизии, их суммы показаны рядом с актуальными.'));
   for(const day of revised){
     const [revision,fields]=jadeDB.differences[day];
     for(const [k,[before,after]] of Object.entries(fields)){
       const label={gross:jt(p,'Gross Revenue','Общая выручка'),fc:jt(p,'Food Cost','Себестоимость'),zero_fc:jt(p,'Zero-check cost','Себестоимость нулевых')}[k];
       jrow(notes,day+' · R'+revision+' · '+label,jmoney(p,before,2)+' → '+jmoney(p,after,2)+' IDR');
     }
     const evidence=jadeDB.fcRevisions?.[day];
     if(evidence?.sameSaleKeys)jr(notes,'p',jt(p,'Poster changed line costs on the next capture while sales keys and quantities were unchanged. The operation causing the revaluation has not been established.',
        'При следующем чтении Poster изменил себестоимость строк при тех же ключах и количествах продаж. Операция, вызвавшая переоценку, не установлена.')+' · '+evidence.changedRows);
   }
 }
 if(jadeDB.catalogueThrough)jrow(meta,jt(p,'Poster catalogue snapshot','Снимок справочника Poster'),jadeDB.catalogueThrough);
 jr(meta,'p',jt(p,'Loading and tax reconciliation are tracked separately. Raw check roles are displayed only when verified.',
                'Полнота загрузки и финансовая сверка учитываются отдельно. Имена и роли показаны только при подтверждении.'));
}
function jbcg(p,s){
 const state=jd.bcg,n=jsection(p,jt(p,'All BCG items','Все позиции BCG'),'bcg',true);
 ja(n,jt(p,'Back to revenue factors','Назад к факторам выручки'),()=>{
   const y=state.scroll;jd.bcg=null;jrenderAll();window.scrollTo(0,y);
 },{'data-j-bcg-back':'',class:'j-pill'});
 jr(n,'p',state.title+' · '+jrange(p,s.current)+' · '+jt(p,'Comparison','База')+' · '+
      (jd.mode==='day'?s.reference.flat().map(jb.iso).join(', '):jrange(p,s.reference[0])));
 const options=jr(n,'div',null,{class:'j-filter'});
 const filter=(text,values,key)=>{
   jr(options,'label',text,{for:'jade-filter-'+jroot(p).lang+'-'+key});
   const select=jr(options,'select',null,{id:'jade-filter-'+jroot(p).lang+'-'+key,'data-j-filter':key});
   jr(select,'option',jt(p,'All','Все'),{value:''});
   for(const [k,v] of values)jr(select,'option',v,{value:k});
   select.value=state[key];select.onchange=()=>{state[key]=select.value;if(key==='g')state.c='';refresh()};
 };
 const inp=jr(options,'input',null,{type:'search','aria-label':jt(p,'Search items and variants','Поиск позиций и вариантов'),
                                    placeholder:jt(p,'Search','Поиск'),'data-j-filter':'query'});
 inp.value=state.query;inp.oninput=()=>{state.query=inp.value;update()};
 filter(jt(p,'Direction','Направление'),['Kitchen','Bar','Shisha','Other'].map(x=>[x,direction33(p,x)]),'g');
 filter(jt(p,'Category','Категория'),Object.entries(jadeDB.categories).filter(([,x])=>!state.g||x[1]===state.g).map(([id,x])=>[id,x[0]]),'c');
 filter(jt(p,'BCG class','Класс BCG'),['Star','Plowhorse','Puzzle','Dog','Unclassified'].map(x=>[x,x]),'class');
 ja(options,jt(p,'Reset filters','Сбросить фильтры'),()=>{state.query=state.class=state.g=state.c='';refresh()},{'data-j-reset':''});
 const list=jr(n,'div',null,{'data-j-bcg-list':''});
 const cls=jb.bcg(jadeDB,s.cur);
 const ids=new Set([...s.cur.sku.keys(),...s.previous.flatMap(x=>x?[...x.sku.keys()]:[])]);
 const refresh=()=>{jrenderAll()};
 function update(){
   list.replaceChildren();
   const available=[...ids].filter(id=>{
      const [label,mod,category]=jadeDB.sku[id],group=jadeDB.categories[category][1];
      if(state.g&&state.g!==group||state.c&&state.c!==category||state.class&&state.class!==(cls[id]||'Unclassified'))return false;
      return (label+' '+mod+' '+id).toLowerCase().includes(state.query.trim().toLowerCase());
   });
   available.sort((a,b)=>(s.cur.sku.get(b)?.[4]||0)-(s.cur.sku.get(a)?.[4]||0));
   jr(list,'p',available.length+' / '+ids.size+' '+jt(p,'item variants','вариантов позиций'),
       {'data-j-bcg-count':''});
   const fields=[
    [jt(p,'Items · all closed','Единицы · все закрытые'),0,1e7],
    [jt(p,'Paid sold units, excluding zero-price rows','Платные единицы без нулевых строк'),3,1e7],
    [jt(p,'Item sales · all closed','Продажи по позициям · все закрытые'),1,100],
    [jt(p,'Item sales · paid rows only','Продажи · платные строки'),4,100],
    [jt(p,'Paid-row cost','Себестоимость платных строк'),5,100],
    [jt(p,'Item cost · all closed','Себестоимость · все закрытые'),2,100],
    [jt(p,'Zero-check units','Единицы в нулевых чеках'),6,1e7]];
   const empty=Array(12).fill(0);
   for(const id of available){
     const [label,mod,cat]=jadeDB.sku[id];const now=s.cur.sku.get(id)||empty;
     const pane=jdetails(list,label+(mod?' · '+mod:'')+' · '+(cls[id]||jt(p,'Unclassified','Без класса'))+
          ' · '+jmoney(p,now[4])+' IDR','bcg-'+id);
     pane.setAttribute('data-j-item',id);
     jrow(pane,jt(p,'Item variant and category','Вариант позиции и категория'),id+' · '+jadeDB.categories[cat][0]);
     for(const [title,i,den] of fields){
       const base=s.baseline?s.previous.reduce((a,b)=>a+(b.sku.get(id)?.[i]||0),0)/s.previous.length:null;
       jrow(pane,title,jnum(p,base==null?null:base/den,2)+' → '+jnum(p,now[i]/den,2));
     }
     jrow(pane,jt(p,'Average item revenue on paid rows','Средняя выручка единицы по платным строкам'),
           now[3]?jmoney(p,now[4]/(now[3]/1e7),2)+' IDR':'—');
     jrow(pane,jt(p,'Gross margin of paid item rows','Маржа платных товарных строк'),
           jmoney(p,now[4]-now[5],2)+' IDR · '+(now[4]?jnum(p,100*(now[4]-now[5])/now[4],2)+'%':'—'));
     jrow(pane,jt(p,'Selected factor contribution','Вклад выбранного фактора'),
          s.f?.by[id]?jmillion(p,s.f.by[id][state.field]):'—');
   }
 }
 jr(n,'p',jt(p,'BCG class uses positive sold units and margin per unit in the selected period, by category. Product and modifier IDs form one variant key. Zero-price rows and zero-payment checks do not enter the class.',
    'Класс BCG рассчитан по платным единицам и марже на единицу выбранного периода внутри категории. Ключ включает товар и модификатор. Строки с нулевой ценой и чеки без оплаты исключены из классификации.'),{class:'j-muted'});
 update();
}
function joriginals(host,s){
 const p=jroot(host);host.replaceChildren();
 jr(host,'p',jt(p,'Selected period · ','Выбранный период · ')+jrange(p,s.current));
 const names=[];
 if(jd.mode==='day')names.push('DAILY_'+jb.iso(jd.selected));
 if(jd.mode==='week')names.push('WEEKLY_'+jb.iso(s.current[0])+'_to_'+jb.iso(s.current.at(-1)));
 for(const k of names){
   const raw=jadeDB.originals[k];if(!raw)continue;
   const d=jdetails(host,jt(p,'Original report · ','Оригинал отчёта · ')+k,'original-'+k);
   d.addEventListener('toggle',()=>{
      if(!d.open||d.querySelector('pre'))return;
      jr(d,'pre',raw,{class:'j-original'});
      ja(d,jt(p,'Download original Markdown','Скачать оригинальный Markdown'),()=>{
       const a=document.createElement('a'),url=URL.createObjectURL(new Blob([raw],{type:'text/markdown;charset=utf-8'}));
       a.href=url;a.download=k+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
      });
   });
 }
 if(!names.some(k=>jadeDB.originals[k]))jr(host,'p',jt(p,'No separate archived document for this selection. The historical report remains available in Performance.',
   'Для выбора нет отдельного архивного документа. Историческая сводка доступна в показателях.'),{class:'j-muted'});
}
function jrenderAll(){
 if(!jadeDB)return;
 const s=jb.compare(jadeDB,jd.mode,jd.selected);
 const locale=document.documentElement.lang==='ru'?'ru':'en';
 for(const p of document.querySelectorAll('main[lang='+locale+']')){
   const root=p.querySelector('[data-jade]');
   const side=p.querySelector('[data-jade-originals]');
   const research=p.querySelector('[data-page=research]');
   let bar=research.querySelector('[data-jade-research-period]');
   if(!bar){bar=jr(research,'div',null,{'data-jade-research-period':'',class:'j-muted'});research.insertBefore(bar,research.children[1])}
   bar.textContent=jt(p,'Report selection: ','Период кабинета: ')+jrange(p,s.current)+' · '+jt(p,'Studies retain their original dates.','У исследований сохранены собственные даты.');
   joriginals(side,s);
   root.replaceChildren();root.className='jade j33';
   if(jd.bcg&&s.cur){jbcg(root,s);continue}
   const header=box33(root,'head33');
   jheader(header,s);
   if(!s.cur){jalert(header,jstate(jd.selected));continue}
   const states=s.current.map(d=>jstate(d));
   if(!s.cur.complete||states.includes('partial')||states.includes('error'))jalert(header,states.includes('error')?'error':'partial');
   jtree(header,s);jfactors(root,s);jcharts(root,s);jcategories(root,s);jfinance(root,s);
   jr(root,'footer','MAMU Analytics · '+short33(root,s.current,true)+' · IDR · '+jadeDB.stamp);
 }
}
document.addEventListener('change',event=>{
 if(jadeDB&&event.target.name==='language')jrenderAll();
});
function initJade(){
 const template=document.querySelector('#jade-model');
 jadeDB=JSON.parse(template.content.textContent);template.remove();
 jd.selected=jb.key(jadeDB.last);jd.selections.day=jd.selected;jd.view=jb.first(jd.selected);
 document.body.classList.add('jade-ready');
 const css=document.createElement('style');css.textContent=JadeStyle+'\n'+Skin33+'\n'+
  '.j33 [data-j-sales-direction]>.catSeven{display:grid;grid-template-columns:minmax(0,1fr) minmax(48px,.42fr) minmax(56px,.5fr) 12px;align-items:center;gap:4px}.j33 [data-j-sales-direction]>.catSeven:after{display:none}.j33 [data-j-sales-direction]>.catSeven>strong,.j33 [data-j-sales-direction]>.catSeven>b{text-align:right}.plot-month-label{position:absolute;bottom:0;transform:translateX(-50%);pointer-events:none;white-space:nowrap;font-size:10px;color:#bdd0c7}.brand33 button{min-height:44px;min-width:38px}.jade-legend33{max-width:404px;margin:10px auto;padding:0 16px 16px}.j33 .j-row small{min-width:0;overflow-wrap:anywhere}.j33 .hero .foot .neg{color:#ffa39a}.j33 .hero .foot .pos{color:#94d3b7}';document.head.append(css);
 loadInter33();setup33();
 jrenderAll();
}
document.addEventListener('toggle',e=>{
 const node=e.target;
 if(node.isConnected&&node.matches?.('details[data-j-fold]'))jd.fold[node.dataset.jFold]=node.open;
},true);


function setup33(){
 for(const main of document.querySelectorAll('main[lang]')){
  const heading=main.querySelector('h1'),nav=main.querySelector('.topnav');
  nav?.querySelector('[data-tab=performance]')?.replaceChildren(jt(main,'Metrics','Показатели'));
  if(heading&&nav&&document.getElementById('lang-ru')&&document.getElementById('lang-en')){
   const brand=document.createElement('div');brand.className='brand33';brand.textContent='MAMU';
   jr(brand,'span','Analytics');
   for(const code of ['ru','en']){
    if(code==='en')jr(brand,'small','│');
    ja(brand,code.toUpperCase(),()=>document.getElementById('lang-'+code)?.click(),{'aria-pressed':code===main.lang})
   }
   heading.replaceWith(brand);document.body.classList.add('inlineLang33')
  }
  const root=main.querySelector('[data-jade]');
  const legend=Array.from(main.querySelectorAll('details')).find(el=>!root.contains(el)&&/Цветовые обозначения|Color legend/i.test(el.firstElementChild?.textContent||''));
  if(legend&&root.parentElement&&!legend.contains(root)){
   legend.classList.add('jade-legend33');
   root.parentElement.append(legend);
  }
  const archive=main.querySelector('[data-jade-originals]');
  const research=main.querySelector('[data-page="research"]');
  if(research&&nav){
   const summary=ja(research,jt(main,'Open selected report','Открыть выбранную сводку'),()=>{nav.querySelector('button[data-tab="performance"]')?.click();window.scrollTo(0,0)},{class:'j-pill'});
   research.insertBefore(summary,research.children[1]);
  }
  if(archive&&archive.parentElement){
   const back=ja(archive.parentElement,jt(main,'Open summary','Открыть сводку'),()=>{main.querySelector('.topnav button[data-tab]')?.click();window.scrollTo(0,0)},{class:'j-pill'});
   archive.parentElement.insertBefore(back,archive)
  }
 }
}

/* Inter subset. Copyright 2016 The Inter Project Authors.
Copyright 2020 The Inter Project Authors (https://github.com/rsms/inter)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.

*/
function loadInter33(){
 if(typeof FontFace==='undefined'||!document.fonts)return;
 try {
  const bytes=Uint8Array.from(atob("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"),c=>c.charCodeAt(0));
  const face=new FontFace("MamuInter",bytes,{weight:"100 900",style:"normal"});
  face.load().then(f=>document.fonts.add(f)).catch(()=>{});
 }catch{}
}
