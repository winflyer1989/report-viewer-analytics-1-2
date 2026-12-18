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
   applyStudyView();
   syncResearch();
  applyStudyView();
 } catch(error) {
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
