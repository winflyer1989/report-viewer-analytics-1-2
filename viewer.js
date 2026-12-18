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
  applyStudyView();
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
     const cells={};
     for(const id of new Set([...now.sku.keys(),...base.flatMap(x=>[...x.sku.keys()])])){
       const category=db.sku[id][2], a=cells[category]||[0,0];
       a[0]+=now.sku.get(id)?.[1]||0;
       if(base.length)a[1]+=mean(base.map(b=>b.sku.get(id)?.[1]||0));
       cells[category]=a;
     }
     return Object.entries(cells).map(([id,[current,prior]])=>({id,current,prior:base.length?prior:null,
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
 const d=jr(p,'details',null,{'data-j-fold':id,class:'j-fold'});jr(d,'summary',k);
 if(jd.fold[id])d.open=true;return d;
}
function jsection(p,k,id,tint=false){
 const n=jr(p,'section',null,{'data-j-section':id,class:tint?'j-tint':''});jr(n,'h2',k);return n;
}
function jchange(p,n,u='',positive=true){
 if(n==null)return jr(p,'span','—',{class:'j-muted'});
 return jr(p,'b',(n>0?'↑ ':n<0?'↓ ':'')+jnum(p,n,2,true)+u,
   {class:n===0?'j-muted':(n>0)===positive?'j-positive':'j-negative'});
}
function jpick(mode,d){
 const last=jb.key(jadeDB.last);
 jd.mode=mode;
 jd.selected=mode==='mom'?Math.min(jb.shift(d,1)-1,jb.first(last)-1):
             Math.min(d,mode==='day'?last+1:last);
 jd.selections[mode]=jd.selected;jd.view=jb.first(jd.selected);jd.calendar=false;jd.point=null;jd.metric=null;jd.bcg=null;
 jrenderAll();
}
function jheader(p,s){
 const mode=jd.mode,n=jd.selected;
 const menu=jr(p,'div',null,{class:'j-period','aria-label':jt(p,'Report period','Период отчёта')});
 const names=jt(p,['Day','Week','MTD','MoM'],['День','Неделя','MTD','MoM']);
 for(const [i,k] of jp.entries())ja(menu,names[i],()=>jpick(k,jd.selections[k]??jb.key(jadeDB.last)),{'aria-pressed':mode===k,'data-j-period':k});
 const main=jr(p,'div',null,{class:mode==='day'?'j-date-frame':'j-date-frame j-date-flat'});
 const bar=jr(main,'div',null,{class:'j-date-row'});
 const target=direction=>mode==='day'||mode==='mtd'?n+direction:mode==='week'?n+direction*7:jb.shift(n,direction+1)-1;
 const max=jb.key(jadeDB.last),min=jb.key(jadeDB.first);
 const go=(dir,text)=>{
   const x=target(dir),b=ja(bar,text,()=>jpick(mode,x),{'aria-label':dir<0?jt(p,'Previous period','Предыдущий период'):jt(p,'Next period','Следующий период'),'data-j-arrow':dir,class:'j-arrow'});
   b.disabled=mode==='week'?x-jb.idx(x)>max||x+6-jb.idx(x)<min:
       x<min||x>(mode==='day'?max+1:mode==='mom'?jb.first(max)-1:max);
 };
 go(-1,'‹');
 const current=mode==='day'?jdate(p,n)+' · '+jday(p,n):jrange(p,s.current);
 ja(bar,current+(jd.calendar?' ▴':' ▾'),()=>{jd.calendar=!jd.calendar;jrenderAll()},{'aria-expanded':jd.calendar,'data-j-calendar':'',class:'j-date-pick'});
 go(1,'›');
 let base;
 if(mode==='day'){
  const words=jt(p,['Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays','Sundays'],
    ['понедельников','вторников','сред','четвергов','пятниц','суббот','воскресений']);
  base=jt(p,'Vs the previous 5 ','К среднему за 5 предыдущих ')+words[jb.idx(n)];
 }else{
  base=jt(p,'Comparison · ','Период сравнения · ')+jrange(p,s.reference[0]);
  if(mode==='week')base=jt(p,s.current.length===7?'Full week · ':'Comparable days · ',s.current.length===7?'Полная неделя · ':'Сопоставимые дни · ')+base;
 }
 jr(main,'p',base,{class:'j-basis'});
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
function jcard(p,label,value,diff=null,unit='%',id=null){
 const e=jr(p,'div',null,{class:'j-tile',...(id?{'data-j-metric':id}:{})});
 jr(e,'span',label);jr(e,'strong',value);if(diff!==null)jchange(e,diff,unit);return e;
}
function jtree(p,s){
 const v=s.cur.v,b=s.baseline,f=s.f;
 const hero=jr(p,'div',null,{class:'j-hero'});
 jr(hero,'span',jt(p,'Gross Revenue','Общая выручка'));
 jr(hero,'strong',jmoney(p,v.gross)+' IDR',{'data-j-gross':''});
 const h=jr(hero,'div',null,{class:'j-row'});
 jr(h,'span',b?jmillion(p,v.gross-b.gross):jt(p,'Comparison unavailable','Сопоставимой базы нет'));
 if(b)jchange(h,jratio(v.gross,b.gross),'%');
 if(f){
  const note=jr(hero,'p',null);
  note.textContent=jt(p,'Closed checks ','Закрытые чеки ')+jmillion(p,f.check)+' · '+jt(p,'average check ','средний чек ')+jmillion(p,f.average);
  jr(hero,'p',jt(p,'Within the average: items per check ','В среднем чеке: позиций на чек ')+jmillion(p,f.quantity)+' · '+
    jt(p,'average item value ','средняя стоимость позиции ')+jmillion(p,f.price)+'.');
  if(f.check*f.average<0){
    const loss=Math.abs(Math.min(f.check,f.average)),gain=Math.max(f.check,f.average);
    jr(hero,'p',jt(p,'Offsetting effects: ','Встречные эффекты: ')+jmillion(p,gain)+' / '+jmillion(p,-loss));
  }
 }else{
    const missing=s.reference.flat().filter(x=>!jadeDB.receipts[jb.iso(x)]);
    jr(hero,'p',missing.length?jt(p,'Missing comparison dates: ','Нет дат базы: ')+missing.map(jb.iso).join(', '):
           jt(p,'The available period is shown. A comparable factor bridge needs a complete non-zero base.',
                'Показана подтверждённая часть. Для факторов нужна сопоставимая ненулевая база.'));
 }
 const tree=jr(p,'div',null,{class:'j-tree','data-j-section':'tree'});
 jr(tree,'p',jt(p,'Metric tree · all closed checks','Дерево показателей · все закрытые чеки'),{class:'j-muted'});
 const root=jr(tree,'div',null,{class:'j-pair j-branch'});
 jcard(root,jt(p,'Closed checks','Закрытые чеки'),jnum(p,v.closed),b?jratio(v.closed,b.closed):null,'%', 'closed');
 jcard(root,jt(p,'Average check · all closed','Средний чек · все закрытые'),jmoney(p,v.avg),b?jratio(v.avg,b.avg):null,'%', 'average');
 const pair=jr(tree,'div',null,{class:'j-pair j-branch'});
 jcard(pair,jt(p,'Items per check','Позиций на чек'),jnum(p,v.units,2),b?jratio(v.units,b.units):null,'%', 'units');
 jcard(pair,jt(p,'Average item value','Средняя стоимость позиции'),jmoney(p,v.unit),b?jratio(v.unit,b.unit):null,'%', 'unit');
}
function jvalueRow(p,label,v){return jrow(p,label,jmoney(p,v,2)+' IDR')}
function jpart(p,title,rows,field,key,category=null,group=null){
 const dims=jr(p,'div',null,{class:'j-two','data-j-top':key});
 const sorted=rows.slice().sort((a,b)=>Math.abs(b[1][field])-Math.abs(a[1][field]));
 for(const sign of [1,-1]){
   const cell=jr(dims,'div'), selected=sorted.filter(([,x])=>sign*x[field]>0);
   jr(cell,'b',jt(p,sign===1?'Positive':'Negative',sign===1?'Положительные':'Отрицательные')+' · '+selected.length,{class:sign===1?'j-positive':'j-negative'});
   jr(cell,'small',jmillion(p,selected.reduce((a,x)=>a+x[1][field],0)));
   for(const [id,x] of selected.slice(0,10)){
     const q=jr(cell,'div',null,{class:'j-top-item'});
     jr(q,'span',jadeDB.sku[id].slice(0,2).filter(Boolean).join(' · '));jr(q,'b',jmillion(p,x[field]));
   }
 }
 const go=ja(p,jt(p,'All BCG items','Все позиции BCG'),()=>{jd.bcg={g:group||'',c:category||'',show:true,field,
          title,query:'',class:'',scroll:window.scrollY};jrenderAll();window.scrollTo(0,0)},
          {'data-j-open-bcg':'',class:'j-pill'});
 return go;
}
function jdistribution(p,title,map,other,count){
 const d=jdetails(p,title,'dist-'+title);
 const all=new Set([...Object.keys(map),...other.flatMap(Object.keys)]);
 for(const x of [...all].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))){
  const baseline=other.length?other.reduce((v,z)=>v+(z[x]||0),0)/other.length:null;
  if(!map[x]&&!baseline)continue;
  const label=x[0]==='o'||x[0]==='c'?(x[0]==='o'?jt(p,'Opened ','Открытие '):jt(p,'Closed ','Закрытие '))+String(x.slice(1)).padStart(2,'0')+':00':x;
  jrow(d,label,jnum(p,baseline,1)+' → '+jnum(p,map[x]||0));
 }
 jrow(d,jt(p,'Confirmed current coverage','Подтверждённый охват'),jnum(p,Object.values(map).reduce((a,b)=>a+b,0))+' / '+count);
}
function jfactors(p,s){
 const f=s.f,b=s.baseline, now=s.cur.v;
 const n=jsection(p,!f?jt(p,'Revenue drivers','Факторы выручки'):
         f.change>0?jt(p,'What grew revenue','За счёт чего выросла выручка'):
         f.change<0?jt(p,'What reduced revenue','Почему снизилась выручка'):jt(p,'What moved revenue','Что изменило выручку'),'drivers',true);
 if(!f){jr(n,'p',jt(p,'A complete comparison and valid denominators are needed.','Нужна полная сопоставимая база и ненулевые знаменатели.'));return}
 const gap=jrow(n,jt(p,'Total change · Gross Revenue','Изменение общей выручки'),jmillion(p,f.change));jchange(gap,jratio(now.gross,b.gross),'%');
 const cards=jr(n,'div',null,{class:'j-two j-factor-cards'});
 for(const [key,name,value,x,y] of [
  ['checks',jt(p,'Closed checks','Закрытые чеки'),f.check,b.closed,now.closed],
  ['average',jt(p,'Average check','Средний чек'),f.average,b.avg,now.avg]]){
   const container=jr(cards,'article',null,{class:'j-factor-card'});
   const d=jdetails(container,name+' · '+jmillion(p,value),'factor-'+key);
   d.setAttribute('data-j-factor',key);

   const visible=jr(container,'div',null,{class:'j-before'});
   container.insertBefore(visible,d);
   jr(visible,'small',jt(p,value>=0?'Contribution to growth':'Contribution to change',value>=0?'Вклад в рост':'Вклад в изменение'));
   jchange(visible,jratio(y,x),'%');
   jr(visible,'small',key==='checks'?jnum(p,x,1)+' → '+jnum(p,y,1):jmoney(p,x,2)+' → '+jmoney(p,y,2));
   jvalueRow(d,jt(p,'Exact contribution','Точный вклад'),value);
   if(key==='checks'){
    jdistribution(d,jt(p,'Opening and closing times · Bali','Время открытия и закрытия · Бали'),s.cur.clock,s.previous.map(x=>x.clock),now.closed*2);
    jdistribution(d,jt(p,'Service mode · source code','Канал обслуживания · код источника'),s.cur.channels,s.previous.map(x=>x.channels),now.closed);
    jdistribution(d,jt(p,'Payment method · source code','Способ оплаты · код источника'),s.cur.payment,s.previous.map(x=>x.payment),now.closed);
    jr(d,'p',jt(p,'Guest-count reliability is unverified. Time, channel, and payment are parallel views.',
                  'Надёжность счётчика гостей не подтверждена. Время, канал и оплата являются отдельными разрезами.'));
   }
 }
 jr(n,'h3',jt(p,'Average check · where did ','Средний чек · откуда ')+jmillion(p,f.average)+'?');
 const children=jr(n,'div',null,{class:'j-nested','data-j-nesting':''});
 const quantity=jdetails(children,jt(p,'Items per check','Позиций на чек')+' · '+jmillion(p,f.quantity),'quantity');
 const unit=jdetails(children,jt(p,'Average item value','Средняя стоимость позиции')+' · '+jmillion(p,f.price),'value');
 const all=Object.entries(f.by);
 for(const g of ['Kitchen','Bar','Shisha','Other']){
   const rows=all.filter(([id])=>jadeDB.categories[jadeDB.sku[id][2]][1]===g);
   const name=jt(p,{Kitchen:'Kitchen',Bar:'Bar',Shisha:'Shisha',Other:'Other'}[g],{Kitchen:'Кухня',Bar:'Бар',Shisha:'Кальяны',Other:'Прочее'}[g]);
   const total=rows.reduce((a,[,v])=>a+v.qty,0);
   if(g==='Other'&&!rows.length)continue;
   const stream=jdetails(quantity,name+' · '+jmillion(p,total),'direction-'+g);
   const categories=[...new Set(rows.map(([id])=>jadeDB.sku[id][2]))].map(id=>[id,rows.filter(([item])=>jadeDB.sku[item][2]===id)])
        .sort((a,b)=>Math.abs(b[1].reduce((x,y)=>x+y[1].qty,0))-Math.abs(a[1].reduce((x,y)=>x+y[1].qty,0)));
   for(const [id,list] of categories){
     const nm=jadeDB.categories[id][0],total0=list.reduce((x,y)=>x+y[1].qty,0);
     const d=jdetails(stream,nm+' · '+jmillion(p,total0),'category-'+id);
     jpart(d,nm,list,'qty','qty-'+id,id,g);
   }
   jpart(stream,name,rows,'qty','qty-'+g,null,g);
 }
 jpart(quantity,jt(p,'Items per check','Позиций на чек'),all,'qty','qty-all');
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
}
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
 const mode=jd.mode;
 const n=jsection(p,mode==='day'?jt(p,'Trend · ','Динамика ')+jday(p,jd.selected):mode==='week'?jt(p,'Five weeks','Пять недель'):
    mode==='mtd'?jt(p,'Month-to-date trend','Динамика месяца'):jt(p,'Five completed months','Пять завершённых месяцев'),'trend');
 const modeStats=s.chart.map(x=>jb.aggregate(jadeDB,x));
 const parts=modeStats.map(z=>z?.complete?z.v.gross:null);
 const alt=mode==='mtd'?(s.monthlyBase||[]).map(x=>jb.aggregate(jadeDB,x)):null;
 const values=[...parts,...(alt||[]).map(x=>x?.complete?x.v.gross:null)].filter(x=>x!==null);
 if(values.length){
   let plot=jr(n,'div',null,{class:'j-plot','data-j-points':parts.length});
   const ns='http://www.w3.org/2000/svg';
   const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 400 125');svg.setAttribute('role','img');svg.setAttribute('aria-label',n.querySelector('h2').textContent);plot.append(svg);
   const min=Math.min(...values,0),max=Math.max(...values,1),x=i=>18+i*364/Math.max(1,parts.length-1);
   const ypos=v=>112-(v-min)*98/(max-min||1);
   const draw=(tag,attrs)=>{
    const a=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))a.setAttribute(k,v);svg.append(a);return a
   };
   const line=(list,col,interactive)=>{
    for(let i=0;i<list.length;i++){
     const v=list[i];if(v===null)continue;
     if(i&&list[i-1]!==null)draw('line',{x1:x(i-1),x2:x(i),y1:ypos(list[i-1]),y2:ypos(v),stroke:col,'stroke-width':2});
     if(interactive&&(mode!=='mtd'||i===list.length-1||i%4===0)){
       const c=draw('circle',{cx:x(i),cy:ypos(v),r:i===list.length-1?6:4,fill:col,tabindex:0,role:'button','aria-label':jrange(p,s.chart[i]),'data-j-point':i});
       const apply=()=>{jd.point=i;jrenderAll()};c.onclick=apply;c.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();apply()}};
     }
    }
   };
   if(mode==='day'&&s.baseline){
     const y0=ypos(s.baseline.gross);draw('line',{x1:11,x2:390,y1:y0,y2:y0,stroke:'#a0b0a7','stroke-dasharray':'5 4','data-j-mean':s.baseline.gross});
     jr(n,'p',jt(p,'Dashed: prior five-day average','Пунктир: среднее пяти предыдущих дней'),{class:'j-muted'});
   }
   if(alt?.length)line(alt.map(a=>a?.complete?a.v.gross:null),'#899c91',false);
   line(parts,'#92dbb5',true);
   const i=jd.point==null?parts.length-1:Math.min(jd.point,parts.length-1);
   jrow(n,jrange(p,s.chart[i]),parts[i]===null?jt(p,'Missing coverage','Нет полного охвата'):jmoney(p,parts[i])+' IDR');
   const list=jdetails(n,jt(p,'All timeline points','Все точки графика'),'points');
   for(const [i,vals] of s.chart.entries())jrow(list,jrange(p,vals),parts[i]===null?'—':jmoney(p,parts[i])+' IDR');
 }
 if(mode==='mtd'){
   if(s.baseline){
     const delta=s.cur.v.gross-s.baseline.gross;
     const latest=s.current.at(-1),lastRef=s.reference[0].at(-1);
     const a=jb.aggregate(jadeDB,[latest]),b=jb.aggregate(jadeDB,[lastRef]);
     jvalueRow(n,jt(p,'Cumulative revenue gap','Накопленный разрыв выручки'),delta);
     if(a&&b)jvalueRow(n,jt(p,'Change in the gap for the selected day','Изменение разрыва за выбранный день'),a.v.gross-b.v.gross);
   }else jr(n,'p',jt(p,'Exact same dates last month are unavailable.','Точные сопоставимые даты прошлого месяца недоступны.'));
 }
 const table=jsection(p,mode==='day'?jt(p,'Daily metric comparison','Сравнение показателей дня'):jt(p,'Period comparison','Сравнение периодов'),'comparison');
 const head=jr(table,'div',null,{class:'j-metrics j-muted'});
 for(const x of [jt(p,'Metric','Показатель'),jt(p,'Current','Период'),mode==='day'?jt(p,'Average of 5','Среднее за 5'):jt(p,'Prior','База'),'Δ'])jr(head,'span',x);
 for(const [id,label,type] of jmetricList(p)){
   const a=s.cur.v[id],b=s.baseline?s.baseline[id]:null;
   const d=jdetails(table,null,'metric-'+id),sum=d.firstElementChild;
   sum.className='j-metrics';
   for(const value of [label,jmetric(p,a,type),jmetric(p,b,type)])jr(sum,'span',value);
   jchange(sum,id==='fc_share'?(a==null||b==null?null:100*(a-b)):jratio(a,b),id==='fc_share'?jt(p,' pp',' п.п.'):'%',id!=='fc_share');
   for(const [i,z] of (mode==='day'?[...s.previous,s.cur]:[...s.previous,s.cur]).entries())
      jrow(d,jrange(p,i<s.reference.length?s.reference[i]:s.current),!z?.complete?'—':jmetric(p,z.v[id],type));
 }
}
function jcategories(p,s){
 const n=jsection(p,jt(p,'Sales by category','Продажи по категориям'),'categories');
 jr(n,'p',jt(p,'Item sales · amounts and changes in millions of IDR','Продажи по позициям · суммы и изменения в млн IDR'),{class:'j-muted'});
 for(const x of s.cats){
   const [label,group]=jadeDB.categories[x.id];
   const line=jr(n,'div',null,{class:'j-category'});
   const pane=jr(line,'div',null,{class:'j-category-panel',hidden:''});
   const key='cat-'+x.id;
   const button=ja(line,label,()=>{pane.hidden=!pane.hidden;button.setAttribute('aria-expanded',String(!pane.hidden));jd.fold[key]=!pane.hidden},
        {'aria-expanded':false,'data-j-category':x.id});
   line.insertBefore(button,pane);
   jr(button,'strong',jnum(p,x.current/100000000,2));
   const span=jr(button,'b',x.delta==null?'—':jnum(p,x.delta/100000000,2,true),{class:x.delta>0?'j-positive':x.delta<0?'j-negative':''});
   if(jd.fold[key]){pane.hidden=false;button.setAttribute('aria-expanded','true')}
   jvalueRow(pane,jt(p,'Item sales','Продажи по позициям'),x.current);
   jvalueRow(pane,jt(p,'Comparison','Период сравнения'),x.prior);
   jrow(pane,jt(p,'Share of Gross Revenue','Доля общей выручки'),(s.cur.v.gross===0?'—':jnum(p,100*x.current/s.cur.v.gross,2)+'%'));
   const q=jrow(pane,jt(p,'Change','Изменение'),jmillion(p,x.delta));jchange(q,jratio(x.current,x.prior),'%');
   jr(pane,'p',group+' · '+jrange(p,s.current),{class:'j-muted'});
 }
 const sig=jsection(p,jt(p,'Key signal','Ключевой сигнал'),'signal');
 const x=s.cats.find(a=>a.delta);
 if(x){
    const title=jadeDB.categories[x.id][0];
    jr(sig,'p',title+' · '+jmillion(p,x.delta)+' · '+jt(p,'largest change in category sales. Check item volumes, availability and validated discounts.',
       'наибольшее изменение продаж категории. Проверить объём по позициям, доступность и подтверждённые скидки.'));
 }else jr(sig,'p',jt(p,'No confirmed category shift with the available comparison.','Подтверждённого изменения категорий по имеющейся базе нет.'));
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
   const [day,id,time,closer,reason,approved,recipient,rate,paid,fc,before,discount,lines]=row;
   const slip=jdetails(container,'#'+id+' · '+day+(time?' · '+time+' Bali':''),prefix+'-check-'+branch+'-'+id);
   jrow(slip,jt(p,'Reason','Причина'),reason||'—');
   jrow(slip,jt(p,'Closed by','Чек закрыл'),closer||'—');
   jrow(slip,jt(p,'Approved by','Согласовал'),approved||'—');
   jrow(slip,jt(p,'Recipient','Получатель'),recipient||'—');
   jrow(slip,jt(p,'Recorded rate','Зафиксированная ставка'),jnum(p,Number(rate),1)+'%');
   jvalueRow(slip,jt(p,'Before discounts · covered lines','До скидок · покрытые строки'),before);
   jvalueRow(slip,jt(p,'Verified amount discounted','Подтверждённая скидка'),discount);
   jvalueRow(slip,jt(p,'Paid amount','Оплата по чеку'),paid);
   jvalueRow(slip,jt(p,'Food Cost','Себестоимость'),fc);
   for(const [sku,q,paidLine,cost,prior] of lines){
     const name=(jadeDB.sku[sku]||[sku]).slice(0,2).filter(Boolean).join(' · ');
     jrow(slip,name,jnum(p,Number(q),1)+' · '+jmoney(p,prior,2)+' → '+jmoney(p,paidLine,2)+' IDR');
   }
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
 const f=jsection(p,jt(p,'Finance','Финансы'),'finance',true);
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
 const fc=jdetails(f,jt(p,'Food Cost','Себестоимость продаж')+' · '+jnum(p,a.fc_share==null?null:a.fc_share*100,2)+'%','fin-cost');
 for(const [label,k] of [[jt(p,'Poster Food Cost','Себестоимость по Poster'),'fc'],
     [jt(p,'Paid-check Food Cost','Себестоимость чеков с оплатой'),'positive_fc'],
     [jt(p,'Zero-check Food Cost','Себестоимость нулевых чеков'),'zero_fc'],
     [jt(p,'Negative-payment checks','Чеки с отрицательной оплатой'),'negative_fc']]){
    const row=jvalueRow(fc,label,a[k]);
    const base=jr(row,'small',jt(p,'Gross ','Общая ')+jnum(p,jb.div(100*a[k],a.gross),2)+'% · Net '+jnum(p,jb.div(100*a[k],a.net),2)+'%');
 }
 jrow(fc,jt(p,'Theoretical cost from dated recipes','Расчётный расход по версиям техкарт'),'—');
 jrow(fc,jt(p,'Actual cost from stock reconciliation','Фактический расход по складской сверке'),'—');
 jrow(fc,jt(p,'Actual less theoretical on identical coverage','Факт минус теория на сопоставимом охвате'),'—');
 jr(fc,'p',jt(p,'No verified full-stock and dated-recipe tie-out for the selected period. Poster cost, recipes and actual inventory usage remain separate.',
     'Нет подтверждённой складской и рецептурной сверки на весь период. Себестоимость Poster, расчёт по техкартам и фактический расход разделены.'),{class:'j-muted'});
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
 const discounts=jdetails(f,jt(p,'All discounts','Все скидки')+' · '+jmoney(p,a.disc_paid,2)+' IDR','fin-discounts');
 jrow(discounts,jt(p,'Verified paid-check discounts','Подтверждённые скидки чеков с оплатой'),a.disc_paid_count+' · '+jmoney(p,a.disc_paid,2));
 jrow(discounts,jt(p,'Paid-check discount arithmetic pending','Скидки с незакрытой сверкой'),a.disc_paid_review);
 jvalueRow(discounts,jt(p,'Verified 100% zero-check discount','Подтверждённые скидки 100% в нулевых'),a.zero_discount_verified);
 jr(discounts,'p',jt(p,'Other rates are shown in the register. Unreconciled operations are excluded from confirmed totals.',
   'Другие ставки показаны в реестре. Неподтверждённые операции исключены из подтверждённой суммы.'));
 jregister(discounts,s.cur.slips.filter(x=>x[12].length&&Number(x[7])>0),false);
 const z=jdetails(f,jt(p,'Zero-payment checks','Чеки без оплаты')+' · '+a.zero,'fin-zero');
 jrow(z,jt(p,'With items / empty','С позициями / пустые'),a.zero_items+' / '+a.zero_empty);
 jrow(z,jt(p,'Recorded 100% rate','Ставка 100% в системе'),a.zero_100);
 jrow(z,jt(p,'Share of closed checks','Доля всех закрытых чеков'),jnum(p,a.zero_share===null?null:a.zero_share*100,2)+'%');
 if(b)jrow(z,jt(p,'Count and share vs. the comparison','Число и доля к периоду сравнения'),jnum(p,b.zero,1)+' → '+a.zero+' · '+jnum(p,
   a.zero_share==null||b.zero_share==null?null:100*(a.zero_share-b.zero_share),2,true)+jt(p,' pp',' п.п.'));
 jvalueRow(z,jt(p,'Covered value before discounts','Покрытая стоимость до скидок'),a.pre_zero);
 jrow(z,jt(p,'Items missing a before-discount price','Строки без цены до скидки'),a.pre_missing);
 jvalueRow(z,jt(p,'Food Cost, already included in total','Себестоимость, уже учтённая в итоге'),a.zero_fc);
 jregister(z,s.cur.slips.filter(x=>x[13]==='zero'),true);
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
   }
 }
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
 filter(jt(p,'Direction','Направление'),['Kitchen','Bar','Shisha','Other'].map(x=>[x,x]),'g');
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
 for(const p of document.querySelectorAll('main[lang]')){
   const root=p.querySelector('[data-jade]');
   const side=p.querySelector('[data-jade-originals]');
   const research=p.querySelector('[data-page=research]');
   let bar=research.querySelector('[data-jade-research-period]');
   if(!bar){bar=jr(research,'div',null,{'data-jade-research-period':'',class:'j-muted'});research.insertBefore(bar,research.children[1])}
   bar.textContent=jt(p,'Report selection: ','Период кабинета: ')+jrange(p,s.current)+' · '+jt(p,'Studies retain their original dates.','У исследований сохранены собственные даты.');
   joriginals(side,s);
   root.replaceChildren();
   if(jd.bcg&&s.cur){jbcg(root,s);continue}
   jheader(root,s);
   if(!s.cur){jalert(root,jstate(jd.selected));continue}
   if(!s.cur.complete)jalert(root,'partial');
   jtree(root,s);jfactors(root,s);jcharts(root,s);jcategories(root,s);jfinance(root,s);
 }
}
document.addEventListener('change',event=>{
 if(jadeDB&&event.target.name==='language'&&jd.bcg)jrenderAll();
});
function initJade(){
 const template=document.querySelector('#jade-model');
 jadeDB=JSON.parse(template.content.textContent);template.remove();
 jd.selected=jb.key(jadeDB.last);jd.selections.day=jd.selected;jd.view=jb.first(jd.selected);
 document.body.classList.add('jade-ready');
 const css=document.createElement('style');css.textContent=JadeStyle;document.head.append(css);
 jrenderAll();
}
document.addEventListener('toggle',e=>{
 const node=e.target;
 if(node.matches?.('[data-j-fold]'))jd.fold[node.dataset.jFold]=node.open;
},true);
