(function(){
"use strict";
/* ---------- helpers ---------- */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* *word* becomes the accent colour, a new line becomes a line break */
const rich=s=>esc(s).replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/\n/g,'<br>');
const pad=n=>String(n).padStart(2,'0');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const SECTIONS=['intro','marquee','scenes','story','features','collection','experience','runway','eco','reviews','location'];
const SHAPES=['Tote','Basket','Round','Box'],HANDLES=['Leather straps','Wooden rings','Woven rope'];
const ICON={tag:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12V3h9l9 9-9 9-9-9Z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>'};

/* ---------- data: read + upgrade older saves ---------- */
function migrate(d){
  d=d||{};d.business=d.business||{};d.banners=d.banners||[];d.categories=d.categories||[];d.products=d.products||[];
  d.story=d.story||{chapters:[]};d.story.chapters=d.story.chapters||[];d.eco=d.eco||{stats:[]};d.eco.stats=d.eco.stats||[];d.features=d.features||[];
  d.custom=d.custom||{};d.experience=d.experience||{steps:[]};d.experience.steps=d.experience.steps||[];d.runway=d.runway||{images:[]};d.runway.images=d.runway.images||[];
  d.reviews=d.reviews||[];d.seo=d.seo||{};
  const v1=(d.version||1)<2;
  d.products.forEach(p=>{if(!Array.isArray(p.images)||!p.images.length)p.images=p.image?[p.image]:[];p.image=p.images[0]||'';if(!p.id)p.id='p'+Math.random().toString(36).slice(2,8)});
  d.banners.forEach(b=>{if(!b.id)b.id='b'+Math.random().toString(36).slice(2,8)});
  d.reviews.forEach(r=>{if(!r.id)r.id='r'+Math.random().toString(36).slice(2,8)});
  if(v1){
    if(d.story.title&&!d.story.title.includes('*')){const m=d.story.title.match(/^(.*?\.)\s+(.*)$/);if(m)d.story.title=m[1]+'\n*'+m[2]+'*'}
    if(d.custom.title&&!d.custom.title.includes('*'))d.custom.title=d.custom.title.replace('yours','*yours*');
    if(d.runway.title&&!d.runway.title.includes('*'))d.runway.title=d.runway.title.replace('runway','*runway*');
  }
  if(typeof d.custom.enabled!=='boolean')d.custom.enabled=true;
  d.custom.shapes=(d.custom.shapes||SHAPES).filter(s=>SHAPES.includes(s));if(!d.custom.shapes.length)d.custom.shapes=SHAPES.slice();
  d.custom.handles=(d.custom.handles||HANDLES).filter(s=>HANDLES.includes(s));if(!d.custom.handles.length)d.custom.handles=HANDLES.slice();
  d.custom.colors=d.custom.colors||[{name:'Natural',hex:'#e6d3a8'}];
  const b0=d.banners[0]||{};
  const def={
    hero:{eyebrow:'Handmade in Magama · Since the age of kings',title:'Natural fibres.\nTimeless beauty.',text:b0.text||'Bags, mats and baskets hand-woven from screw-pine and reed by the women of Tissamaharama.',button:'Explore the collection'},
    intro:{show:true,eyebrow:'Magampura · මාගම්පුර',text:'From the ancient city of *Magama,* we weave *screw-pine, reed and rush* into bags and homeware for a new generation, so the oldest craft of the south *walks forward* and the plastic bag stays behind.'},
    marquee:{show:true,words:['Handmade in Magama','Natural fibre','Biodegradable','Supports rural women','Export quality','Sri Lankan heritage','Custom orders welcome']},
    scenes:{show:true,label:'Made by hand'},
    story:{show:true,sources:'Sources: Dept. of Archaeology Sri Lanka & German Archaeological Institute (Tissamaharama excavations 1992–2010); H. Falk, “Owners’ graffiti on pottery from Tissamaharama”; Kamalika Pieris, “Writing and literacy in ancient and medieval Sri Lanka”, Daily News (2008).'},
    features:{show:true,eyebrow:'Why it matters',title:'One weave.\n*Four promises.*',text:'Every Magampura piece carries the same four promises, from the leaf in the field to the bag on your shoulder.'},
    collection:{show:true,eyebrow:'Pieces',title:'The *collection*',text:'Tap any piece for details, then order it on WhatsApp in one message.'},
    experience:{show:true},
    runway:{show:true,eyebrow:'Ceylon Craft Week 2026'},
    eco:{show:true},
    reviews:{show:true,eyebrow:'Kind words',title:'Carried & *loved.*'},
    location:{show:true,eyebrow:'Find us in Magama',mapLabel:'Weerawila · Tissamaharama'},
    footer:{line:'Choose natural · Choose Sri Lanka'}
  };
  d.sections=d.sections||{};
  for(const k in def)d.sections[k]=Object.assign({},def[k],d.sections[k]||{});
  d.version=2;return d;
}
let D=null;

/* ---------- state that lives across renders ---------- */
let still=reduce;try{if(localStorage.getItem('mh_still')==='1')still=true}catch(e){}
let theme=null;try{theme=localStorage.getItem('mh_theme')}catch(e){}
if(theme==='light'||theme==='dark')document.documentElement.setAttribute('data-theme',theme);
let cat='All',io=null,mp=null,mpi=0,q=1,lastFocus=null,pick=5,mx=0,my=0,raf=0,leafT=0,leafRaf=0;
const st={};
const B=()=>D.business;
const money=n=>n||n===0?`${B().currency||'Rs.'} ${Number(n).toLocaleString('en-LK')}`:'Price on request';
const wa=t=>`https://wa.me/${String(B().whatsapp||'').replace(/\D/g,'')}?text=${encodeURIComponent(t)}`;
const MK='<svg class="logo"><use href="#mk"/></svg>';
const customOn=()=>D.custom.enabled!==false;
const secOn=k=>k==='custom'?customOn():(D.sections[k]?D.sections[k].show!==false:true);
const linkFor=l=>{l=l||'#collection';const k=l.replace('#','');if(l.startsWith('#')&&(k==='custom'||SECTIONS.includes(k))&&!secOn(k))return k==='custom'?wa(`Hello ${B().name}! I'd like a custom order.`):'#collection';return l};
const ext=u=>u.startsWith('http')?' target="_blank" rel="noopener"':'';
const toast=t=>{const e=$('#toast');if(!e)return;e.textContent=t;e.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('show'),2800)};
const isDark=()=>{const a=document.documentElement.getAttribute('data-theme');return a?a==='dark':matchMedia('(prefers-color-scheme: dark)').matches};
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
let seed=1;const rnd=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646};

/* ---------- render everything from D ---------- */
function render(data){
  if(data)D=data;
  const y=scrollY;
  $('#app').innerHTML=document.getElementById('site-tpl').textContent;
  const b=B();
  document.title=(D.seo&&D.seo.title)||b.name||'Magampura Handicrafts';
  const parts=String(b.name||'Magampura Handicrafts').split(' ');
  const word=(parts[0]||'').toUpperCase();
  $('#brandName').textContent=word;$('#brandSub').textContent=parts.slice(1).join(' ').toUpperCase();
  const cut=Math.ceil(word.length/2);$('#ftA').textContent=word.slice(0,cut);$('#ftB').textContent=word.slice(cut);

  SECTIONS.concat('custom').forEach(k=>{const el=document.getElementById(k);if(el)el.hidden=!secOn(k)});
  $$('[data-sec]').forEach(a=>a.hidden=!secOn(a.dataset.sec));
  if(!D.banners.length)$('#scenes').hidden=true;

  /* motion + theme */
  document.body.classList.toggle('still',still);
  $('#motionBtn').innerHTML=still?'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>':'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
  $('#motionBtn').setAttribute('aria-label',still?'Play motion':'Pause motion');$('#motionBtn').setAttribute('aria-pressed',still);
  $('#motionBtn').onclick=()=>{still=!still;try{localStorage.setItem('mh_still',still?'1':'0')}catch(e){}render()};
  const dark=isDark();
  $$('.daynight button').forEach(bt=>{const on=(bt.dataset.th==='dark')===dark;bt.classList.toggle('on',on);bt.setAttribute('aria-pressed',on);
    bt.onclick=()=>{document.documentElement.setAttribute('data-theme',bt.dataset.th);try{localStorage.setItem('mh_theme',bt.dataset.th)}catch(e){}$$('.daynight button').forEach(x=>{const o=x===bt;x.classList.toggle('on',o);x.setAttribute('aria-pressed',o)});drawLeaves();drawBand()}});

  /* nav */
  const nav=$('#nav');
  const menu=o=>{$('#links').classList.toggle('open',o);nav.classList.toggle('menu-open',o);$('#burger').setAttribute('aria-expanded',o)};
  $('#burger').onclick=()=>menu(!$('#links').classList.contains('open'));
  $$('#links a').forEach(a=>a.addEventListener('click',()=>menu(false)));

  renderHero();renderIntro();renderScenes();renderStory();renderFeatures();renderCollection();renderCustom();renderExperience();renderRunway();renderEco();renderReviews();renderLocation();renderFooter();
  bindModal();
  reveal();onScroll();
  scrollTo(0,y);
}

/* HERO: product constellation + calm line + screw-pine foliage */
let floaters=[];
function renderHero(){
  const h=D.sections.hero;
  $('#heroEye').textContent=h.eyebrow||'';
  $('#heroTitle').innerHTML=String(h.title||'').split('\n').map(l=>`<span class="ln"><span>${rich(l)}</span></span>`).join('');
  $('#heroText').textContent=h.text||'';$('#heroText').hidden=!h.text;
  $('#heroCtaTx').textContent=h.button||'Explore the collection';$('#heroCta').href=linkFor('#collection');
  const imgs=[];D.products.forEach(p=>(p.images||[]).forEach(s=>imgs.push(s)));
  const W=innerWidth,phone=W<700,N=Math.min(imgs.length,phone?7:14);
  seed=7;floaters=[];let html='';
  for(let i=0;i<N;i++){
    const ang=i%2?0:Math.PI;
    const w=Math.round((phone?(i<4?44:52):64)+rnd()*(phone?(i<4?14:30):90));
    let fx,fy;
    /* keep the middle column free for the title: photos sit in the side columns (phone: top and bottom strips) */
    if(phone){fx=.09+(i%4)*.27+rnd()*.05;fy=i<4?-1:.76+rnd()*.06}
    else{const row=Math.floor(i/2),rows=Math.ceil(N/2);fx=i%2?.78+rnd()*.17:.05+rnd()*.17;fy=.14+row/Math.max(1,rows-1)*.72+(rnd()-.5)*.06}
    floaters.push({fx,fy,w,dep:w/150,dir:ang});
    html+=`<div class="f" style="--w:${w}px;--d:${(5+rnd()*5).toFixed(1)}s"><div class="cut${1+i%3}"><img src="${esc(imgs[i])}" alt=""></div></div>`;
  }
  $('#float').innerHTML=html;
  const hero=$('#hero');
  hero.onmousemove=e=>{mx=e.clientX/innerWidth*2-1;my=e.clientY/innerHeight*2-1;queue()};
  placeFloaters();drawLeaves();startSway();
}
function placeFloaters(){
  const hero=$('#hero');if(!hero)return;const W=hero.clientWidth,H=hero.clientHeight;const k=clamp(scrollY/H,0,1);
  $$('#float .f').forEach((el,i)=>{const f=floaters[i];if(!f)return;
    let x=f.fx*W-f.w/2,y=f.fy<0?82+(i%2)*14:Math.max(84,f.fy*H-f.w*.6);
    const ox=still?0:(f.fx-.5)*W*k*.9*f.dep,oy=still?0:(f.fy-.45)*H*k*.9*f.dep-scrollY*.15*f.dep;
    const px=still?0:mx*f.dep*26,py=still?0:my*f.dep*18;
    el.style.transform=`translate3d(${x+ox+px}px,${y+oy+py}px,0)`;el.style.opacity=String(1-k*.85)})}
function queue(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;placeFloaters()})}

/* generative screw-pine (pandanus) leaves, drawn on canvas */
function blade(c,x,y,ang,len,w,bend,col,hi){
  const dx=Math.cos(ang),dy=Math.sin(ang),nx=-dy,ny=dx;
  const tx=x+dx*len+nx*bend*len,ty=y+dy*len+ny*bend*len+Math.abs(bend)*len*.35;
  const cx=x+dx*len*.55+nx*bend*len*.15,cy=y+dy*len*.55+ny*bend*len*.15;
  c.beginPath();c.moveTo(x+nx*w,y+ny*w);c.quadraticCurveTo(cx+nx*w*.8,cy+ny*w*.8,tx,ty);c.quadraticCurveTo(cx-nx*w*.8,cy-ny*w*.8,x-nx*w,y-ny*w);c.closePath();c.fillStyle=col;c.fill();
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(cx+nx*w*.8,cy+ny*w*.8,tx,ty);c.quadraticCurveTo(cx,cy,x,y);c.closePath();c.fillStyle=hi;c.fill();
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(cx,cy,tx,ty);c.strokeStyle='rgba(255,255,240,.18)';c.lineWidth=Math.max(.8,w*.12);c.stroke();
}
function shadeHex(h,a){h=h.replace('#','');if(h.length===3)h=h.split('').map(x=>x+x).join('');const n=parseInt(h,16)||0;let r=n>>16,g=n>>8&255,b=n&255;r=clamp(r+a,0,255);g=clamp(g+a,0,255);b=clamp(b+a,0,255);return`rgb(${r},${g},${b})`}
function sizeCanvas(cv){const r=cv.getBoundingClientRect();const dpr=Math.min(2,devicePixelRatio||1);if(cv.width!==Math.round(r.width*dpr)||cv.height!==Math.round(r.height*dpr)){cv.width=Math.round(r.width*dpr);cv.height=Math.round(r.height*dpr)}const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);return{c,w:r.width,h:r.height}}
function drawLeaves(){
  const cv=$('#leaves');if(!cv)return;const{c,w,h}=sizeCanvas(cv);if(!w)return;c.clearRect(0,0,w,h);
  const L=[css('--leaf1'),css('--leaf2'),css('--leaf3')],dye=[css('--sun'),css('--accent')];
  seed=11;const n=Math.max(5,Math.round(w/150));
  for(let i=0;i<=n;i++){
    const fx=i/n,edge=Math.abs(fx-.5)*2,x=fx*w+(rnd()-.5)*40,y=h+8;
    const big=h*(.32+Math.pow(edge,1.6)*.75);const blades=7+Math.round(rnd()*4);
    for(let k=0;k<blades;k++){
      const t=k/(blades-1)-.5;const sway=still?0:Math.sin(leafT*.0012+i*1.7+k)*.035;
      const ang=-Math.PI/2+t*1.9+(fx<.5?-.12:.12)*edge+sway;
      const len=big*(.62+rnd()*.42);const bw=Math.max(4,len*.045);
      const isDye=rnd()<.07;const base=isDye?dye[k%2]:L[(k+i)%3];
      blade(c,x,y,ang,len,bw,(t<0?-1:1)*(.08+rnd()*.12),base,isDye?shadeHex(base.startsWith('#')?base:'#c4522a',18):shadeHex(base.startsWith('#')?base:'#3f6b2e',22));
    }
  }
}
function drawBand(){
  const cv=$('#band');if(!cv)return;const{c,w,h}=sizeCanvas(cv);if(!w)return;c.clearRect(0,0,w,h);
  const L=[css('--leaf1'),css('--leaf2'),css('--leaf3')];
  const dyes=(D.custom.colors||[]).map(x=>x.hex).filter(x=>/^#[0-9a-f]{6}$/i.test(x));
  c.beginPath();for(let x=0;x<=w;x+=8){const y=h/2+Math.sin(x/120)*h*.08;x?c.lineTo(x,y):c.moveTo(x,y)}c.strokeStyle=css('--stem');c.lineWidth=4;c.stroke();
  seed=23;const n=Math.round(w/70);
  for(let i=0;i<=n;i++){const x=i/n*w,y=h/2+Math.sin(x/120)*h*.08;const blades=5+Math.round(rnd()*3);
    for(let k=0;k<blades;k++){const up=k%2===0;const sway=still?0:Math.sin(leafT*.001+i+k)*.04;
      const ang=(up?-Math.PI/2:Math.PI/2)+(rnd()-.5)*1.6+sway;const len=h*(.3+rnd()*.32);
      const isDye=dyes.length&&rnd()<.3;const col=isDye?dyes[Math.floor(rnd()*dyes.length)]:L[Math.floor(rnd()*3)];
      blade(c,x,y,ang,len,Math.max(3,len*.06),(rnd()-.5)*.3,col,shadeHex(col.startsWith('#')?col:'#3f6b2e',20))}}
}
function startSway(){cancelAnimationFrame(leafRaf);if(still)return;let last=0;
  const tick=t=>{leafRaf=requestAnimationFrame(tick);if(t-last<50)return;last=t;leafT=t;
    const hero=$('#hero'),band=$('#band');
    if(hero&&hero.getBoundingClientRect().bottom>0)drawLeaves();
    if(band){const r=band.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight)drawBand()}};
  leafRaf=requestAnimationFrame(tick)}

/* statement */
function renderIntro(){
  const s=D.sections;
  $('#mq').innerHTML=[...s.marquee.words,...s.marquee.words].map(w=>`<span>${esc(w)}</span>`).join('');
  $('#inEye').textContent=s.intro.eyebrow;
  let on=false;
  const ws=String(s.intro.text||'').split(/\s+/).filter(Boolean).map(w=>{if(w.startsWith('*'))on=true;const hl=on;if(/\*[,.;:!?]?$/.test(w))on=false;return `<span class="w${hl?' hl':''}">${esc(w.replace(/\*/g,''))}</span>`});
  $('#introBig').innerHTML=ws.length?`<span class="first">${ws[0]}</span><span class="rest">${ws.slice(1).join(' ')}</span>`:'';
  litWords();
}
function litWords(){const el=$('#introBig');if(!el)return;const words=el.querySelectorAll('.w');const r=el.getBoundingClientRect();const k=clamp((innerHeight*.85-r.top)/(r.height+innerHeight*.25),0,1);const n=Math.round(k*words.length);words.forEach((w,i)=>w.classList.toggle('lit',still||i<n))}

/* SCENES: one sticky full-bleed slide per banner */
function renderScenes(){
  const bs=D.banners,lab=D.sections.scenes.label||'';
  $('#scenes').innerHTML=bs.map((b,i)=>{const l=linkFor(b.link);return `<div class="scene">${b.image?`<img src="${esc(b.image)}" alt="">`:''}<div class="rail"><span class="idx">${pad(i+1)}</span><span class="nm">${esc(lab)}</span><span class="bar"></span></div><div class="body">${b.eyebrow?`<span class="tag">${esc(b.eyebrow)}</span>`:''}<h2>${rich(String(b.title||'').replace(/\n/g,' '))}</h2>${b.text?`<p>${esc(b.text)}</p>`:''}</div><div class="go"><a class="pillbtn" href="${esc(l)}"${ext(l)}><span>${esc(b.button||'Explore')}</span><i>→</i></a></div>${i<bs.length-1?'<span class="scroll">Scroll to explore ↓</span>':''}</div>`}).join('');
}

function renderStory(){
  const S=D.story;$('#stEye').textContent=S.eyebrow||'';$('#stTitle').innerHTML=rich(S.title);$('#stIntro').textContent=S.intro||'';$('#stSrc').textContent=D.sections.story.sources||'';
  $('#chapters').insertAdjacentHTML('beforeend',S.chapters.map(c=>`<div class="chap"><div class="yr">${esc(c.year)}</div><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p></div>`).join(''));
  const maP=$('#maPath');maP.style.strokeDasharray=maP.getTotalLength();storyScroll();
}
function storyScroll(){const sec=$('#story');if(!sec||sec.hidden)return;const maP=$('#maPath'),L=maP.getTotalLength();const r=sec.getBoundingClientRect();const k=clamp((-r.top+innerHeight*.5)/(r.height*.6),0,1);
  maP.style.strokeDashoffset=still?0:L*(1-k);$('#maFill').style.opacity=k>.85||still?1:0;$('#maSw').style.opacity=k>.92||still?1:0;
  const ch=$('#chapters').getBoundingClientRect();$('#chFill').style.transform=`scaleY(${still?1:clamp((innerHeight*.6-ch.top)/ch.height,0,1)})`;
  $$('.chap').forEach(c=>{const r=c.getBoundingClientRect();c.classList.toggle('act',still||r.top<innerHeight*.7)})}

function renderFeatures(){
  const s=D.sections.features;$('#ftEye').textContent=s.eyebrow;$('#ftTitle').innerHTML=rich(s.title);$('#ftText').textContent=s.text;
  const fCols=['#d9c391','#e2c24c','#6f9a4a','#1f8a9a'];
  const icons=['<path d="M5 19C5 10 10 5 19 5c0 9-5 14-14 14Zm0 0 9-9"/>','<path d="M4 8h16M4 12h16M4 16h16M8 4v16M12 4v16M16 4v16"/>','<path d="M12 21V9M12 9c0-3 2-5 6-6 0 4-2 6-6 6Zm0 4c0-3-2-5-6-6 0 4 2 6 6 6Z"/>','<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M15 20c0-2.6 1.6-4.4 4-4.4 1 0 2 .3 2 .3"/>'];
  $('#featGrid').innerHTML=D.features.map((f,i)=>`<div class="feat rv d${i%4}"><div class="sw cut${1+i%3}" style="--c:${fCols[i%4]}"><span><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">${icons[i%4]}</svg></span></div><h3>${esc(f.title)}</h3><div class="zone">${esc(f.zone)}</div><p>${esc(f.text)}</p></div>`).join('');
}

function renderCollection(){
  const s=D.sections.collection;$('#coEye').textContent=s.eyebrow;$('#coTitle').innerHTML=rich(s.title);$('#coText').textContent=s.text;$('#coCount').textContent=D.products.length;
  const cats=['All',...D.categories.filter(c=>D.products.some(p=>p.category===c))];if(!cats.includes(cat))cat='All';
  const count=c=>c==='All'?D.products.length:D.products.filter(p=>p.category===c).length;
  $('#filters').innerHTML=cats.map(c=>`<button data-c="${esc(c)}" aria-pressed="false">${esc(c)}<span class="n">${count(c)}</span></button>`).join('');
  $$('#filters button').forEach(b=>b.onclick=()=>{cat=b.dataset.c;renderGrid(!still)});
  renderGrid(false);
}
function renderGrid(anim){
  $$('#filters button').forEach(b=>{const on=b.dataset.c===cat;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  const list=D.products.filter(p=>cat==='All'||p.category===cat).sort((a,b)=>(b.featured?1:0)-(a.featured?1:0));
  $('#grid').innerHTML=list.length?list.map((p,i)=>{const im=p.images||[];return `<article class="card${anim?' enter':''}" style="animation-delay:${i*50}ms" data-id="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.name)}, ${esc(money(p.price))}"><div class="frame cut${1+i%3}">${im[0]?`<img src="${esc(im[0])}" alt="${esc(p.name)}">`:'<span class="noimg">No photo yet</span>'}${im[1]?`<img class="alt" src="${esc(im[1])}" alt="">`:''}${p.badge?`<span class="tag badge-t">${esc(p.badge)}</span>`:''}${im.length>1?`<span class="tag pc">${im.length} photos</span>`:''}<span class="stamp">${MK}</span>${p.inStock===false?'<div class="sold">SOLD OUT</div>':''}</div><h3>${esc(p.name)}</h3><div class="row"><span class="price">${p.oldPrice?`<s>${money(p.oldPrice)}</s>`:''}${money(p.price)}</span><span class="cat">${ICON.tag}${esc(p.category)}</span><span class="go" aria-hidden="true">→</span></div></article>`}).join(''):'<p class="empty">No products here yet.</p>';
  $$('.card').forEach(c=>{c.onclick=()=>openP(c.dataset.id);c.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openP(c.dataset.id)}}});
}

/* product pop-up with photo gallery */
function bindModal(){
  $('#qm').onclick=()=>{q=Math.max(1,q-1);upd()};$('#qp').onclick=()=>{q++;upd()};
  $('#mclose').onclick=closeM;$('#modal').onclick=e=>{if(e.target.id==='modal')closeM()};$('#mcustom').onclick=()=>{closeM()};
  $('#gPrev').onclick=()=>showImg(mpi-1);$('#gNext').onclick=()=>showImg(mpi+1);
  $('#mimg').onmousemove=e=>{if(still)return;const r=e.currentTarget.getBoundingClientRect();$('#mimgI').style.transformOrigin=`${(e.clientX-r.left)/r.width*100}% ${(e.clientY-r.top)/r.height*100}%`;$('#mimgI').style.transform='scale(1.6)'};
  $('#mimg').onmouseleave=()=>$('#mimgI').style.transform='';
  let tx=0;$('#mimg').addEventListener('touchstart',e=>tx=e.touches[0].clientX,{passive:true});$('#mimg').addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-tx;if(Math.abs(dx)>40)showImg(mpi+(dx<0?1:-1))},{passive:true});
}
function openP(id){mp=D.products.find(p=>p.id===id);if(!mp)return;lastFocus=document.activeElement;q=1;mpi=0;
  $('#mcat').textContent=mp.category;$('#mname').textContent=mp.name;$('#mprice').innerHTML=(mp.oldPrice?`<s>${money(mp.oldPrice)}</s>`:'')+money(mp.price);$('#mdesc').textContent=mp.desc||'';
  const im=mp.images||[];$('#thumbs').innerHTML=im.length>1?im.map((s,i)=>`<button data-i="${i}" aria-label="Photo ${i+1}"><img src="${esc(s)}" alt=""></button>`).join(''):'';
  $$('#thumbs button').forEach(b=>b.onclick=()=>showImg(+b.dataset.i));
  $('#gPrev').hidden=$('#gNext').hidden=im.length<2;
  showImg(0);upd();$('#modal').classList.add('open');document.body.style.overflow='hidden';$('#mclose').focus()}
function showImg(i){const im=mp.images||[];if(!im.length){$('#mimgI').removeAttribute('src');return}mpi=(i+im.length)%im.length;const el=$('#mimgI');el.style.opacity=0;setTimeout(()=>{el.src=im[mpi];el.alt=mp.name;el.style.opacity=1},still?0:120);$$('#thumbs button').forEach(b=>b.classList.toggle('on',+b.dataset.i===mpi))}
function upd(){$('#qv').textContent=q;$('#morder').href=wa(`Hello ${B().name}! I'd like to order:\n• ${mp.name} × ${q}\nPrice: ${money(mp.price)} each\nPlease let me know availability and delivery.`);$('#morder').hidden=mp.inStock===false}
function closeM(){const m=$('#modal');if(!m||!m.classList.contains('open'))return;m.classList.remove('open');document.body.style.overflow='';lastFocus&&lastFocus.focus&&lastFocus.focus()}

/* customizer */
function renderCustom(){
  if(!customOn())return;
  const C=D.custom;$('#cuTitle').innerHTML=rich(C.title);$('#cuText').textContent=C.text||'';$('#cuNoteTxt').textContent=C.note||'';
  if(!C.shapes.includes(st.shape))st.shape=C.shapes[0];if(!C.handles.includes(st.handle))st.handle=C.handles[0];
  st.c1=(st.c1&&C.colors.find(c=>c.name===st.c1.name))||C.colors[0];
  st.c2=(st.c2&&C.colors.find(c=>c.name===st.c2.name))||C.colors[Math.min(5,C.colors.length-1)];
  $('#shapeChips').innerHTML=C.shapes.map(s=>`<button data-v="${esc(s)}">${esc(s)}</button>`).join('');
  $('#handleChips').innerHTML=C.handles.map(s=>`<button data-v="${esc(s)}">${esc(s)}</button>`).join('');
  const sw=id=>$(id).innerHTML=C.colors.map((c,i)=>`<button data-i="${i}" title="${esc(c.name)}" aria-label="${esc(c.name)}" style="background:${/^#[0-9a-f]{3,8}$/i.test(c.hex)?c.hex:'#ccc'}"></button>`).join('');sw('#c1');sw('#c2');
  $$('#shapeChips button').forEach(b=>b.onclick=()=>{st.shape=b.dataset.v;drawBag()});$$('#handleChips button').forEach(b=>b.onclick=()=>{st.handle=b.dataset.v;drawBag()});
  $$('#c1 button').forEach(b=>b.onclick=()=>{st.c1=C.colors[b.dataset.i];drawBag()});$$('#c2 button').forEach(b=>b.onclick=()=>{st.c2=C.colors[b.dataset.i];drawBag()});
  ['#initials','#cuName','#cuQty','#cuNote'].forEach(s=>$(s).addEventListener('input',s==='#initials'?drawBag:cuLink));
  drawBag();
}
function shade(hex,a){return shadeHex(String(hex),a)}
function cuLink(){$('#cuSend').href=wa(`Hello ${B().name}! I'd like a custom piece:\n• Shape: ${st.shape}\n• Main weave: ${st.c1.name}\n• Accent band: ${st.c2.name}\n• Handle: ${st.handle}\n• Initials: ${$('#initials').value.toUpperCase()||'—'}\n• Quantity: ${$('#cuQty').value||1}\n• Name: ${$('#cuName').value||'—'}\n• Notes: ${$('#cuNote').value||'—'}`)}
function drawBag(){
  const C=D.custom;
  $$('#shapeChips button').forEach(b=>b.classList.toggle('on',b.dataset.v===st.shape));$$('#handleChips button').forEach(b=>b.classList.toggle('on',b.dataset.v===st.handle));
  $$('#c1 button').forEach(b=>b.classList.toggle('on',C.colors[b.dataset.i]===st.c1));$$('#c2 button').forEach(b=>b.classList.toggle('on',C.colors[b.dataset.i]===st.c2));
  const ok=h=>/^#[0-9a-f]{3,8}$/i.test(h)?h:'#e6d3a8';
  const a=ok(st.c1.hex),b2=ok(st.c2.hex),ini=($('#initials').value||'').toUpperCase().slice(0,4);
  const shapes={Tote:'M60 115 L240 115 L222 262 Q220 270 212 270 L88 270 Q80 270 78 262 Z',Basket:'M70 112 L230 112 L210 266 Q208 272 200 272 L100 272 Q92 272 90 266 Z',Round:'M150 92 A88 88 0 1 1 149.9 92 Z',Box:'M78 125 L222 125 L222 262 Q222 270 214 270 L86 270 Q78 270 78 262 Z'};
  const d=shapes[st.shape]||shapes.Tote;const band=st.shape==='Round'?`<circle cx="150" cy="180" r="56" fill="url(#w2)"/>`:`<rect x="40" y="205" width="220" height="70" fill="url(#w2)" clip-path="url(#cp)"/>`;
  const hy=st.shape==='Round'?96:st.shape==='Box'?125:113;
  const handle=st.handle==='Wooden rings'?`<circle cx="112" cy="${hy-28}" r="26" fill="none" stroke="#b9874e" stroke-width="9"/><circle cx="188" cy="${hy-28}" r="26" fill="none" stroke="#b9874e" stroke-width="9"/><circle cx="112" cy="${hy-28}" r="26" fill="none" stroke="#e0b27a" stroke-width="2" opacity=".6"/><circle cx="188" cy="${hy-28}" r="26" fill="none" stroke="#e0b27a" stroke-width="2" opacity=".6"/>`
   :st.handle==='Woven rope'?`<path d="M105 ${hy+4} C105 ${hy-80} 195 ${hy-80} 195 ${hy+4}" fill="none" stroke="${shade(a,-30)}" stroke-width="10" stroke-dasharray="6 3" stroke-linecap="round"/>`
   :`<path d="M100 ${hy+6} C100 ${hy-70} 200 ${hy-70} 200 ${hy+6}" fill="none" stroke="#7a4a2a" stroke-width="11" stroke-linecap="round"/><path d="M100 ${hy+6} C100 ${hy-70} 200 ${hy-70} 200 ${hy+6}" fill="none" stroke="#a46a40" stroke-width="3" stroke-linecap="round" opacity=".6"/>`;
  $('#bagSvg').innerHTML=`<defs><pattern id="w1" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${a}"/><path d="M0 3.5h7M7 10.5h7" stroke="${shade(a,-26)}" stroke-width="5"/><path d="M3.5 0v7M10.5 7v7" stroke="${shade(a,22)}" stroke-width="5"/></pattern>
  <pattern id="w2" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${b2}"/><path d="M0 3.5h7M7 10.5h7" stroke="${shade(b2,-26)}" stroke-width="5"/><path d="M3.5 0v7M10.5 7v7" stroke="${shade(b2,22)}" stroke-width="5"/></pattern>
  <clipPath id="cp"><path d="${d}"/></clipPath><linearGradient id="sh" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".45" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
  ${handle}<path d="${d}" fill="url(#w1)"/>${band}<path d="${d}" fill="url(#sh)"/><path d="${d}" fill="none" stroke="#6b3f22" stroke-width="3" opacity=".55"/>
  <g transform="translate(${st.shape==='Round'?200:196} ${st.shape==='Round'?120:150}) scale(.13)"><circle cx="100" cy="100" r="100" fill="#0f2324"/><g transform="translate(30 30) scale(.7)" fill="#fdf5ad"><use href="#mk" width="200" height="200"/></g></g>
  ${ini?`<g transform="translate(150 ${st.shape==='Round'?240:172})"><rect x="-30" y="-13" width="60" height="26" rx="4" fill="#8a5631"/><text text-anchor="middle" y="5.5" font-family="Montserrat,Arial,sans-serif" font-size="13" font-weight="700" fill="#f4e3c3" letter-spacing="2">${esc(ini)}</text></g>`:''}`;
  if(!still){$('#bagSvg').style.transform='scale(.95) rotate(-2deg)';requestAnimationFrame(()=>setTimeout(()=>{const s=$('#bagSvg');if(s)s.style.transform=''},30))}
  $('#stageLbl').textContent=`LIVE PREVIEW · ${String(st.shape).toUpperCase()} · ${String(st.c1.name).toUpperCase()} / ${String(st.c2.name).toUpperCase()}`;cuLink()}

function renderExperience(){
  const E=D.experience;if(E.image)$('#exImg').src=E.image;$('#exEye').textContent=E.eyebrow||'';$('#exTitle').innerHTML=rich(E.title);$('#exText').textContent=E.text||'';
  $('#exDur').textContent=E.duration||'';$('#exDur').hidden=!E.duration;$('#exPlace').textContent=D.sections.location.mapLabel||'';$('#exPlace').hidden=!D.sections.location.mapLabel;$('#exPrice').textContent=E.price||'';
  $('#exSteps').innerHTML=E.steps.map(s=>`<li><div><b>${esc(s.title)}</b><p>${esc(s.text)}</p></div></li>`).join('');
  $('#exBook').href=wa(`Hello! I would like to book a visit / weaving experience at ${B().name}.\nDate:\nNumber of people:`);
}
function renderRunway(){
  const R=D.runway,im=R.images||[];
  $('#rwEye').textContent=D.sections.runway.eyebrow||'';$('#rwCount').textContent=im.length?`${im.length} look${im.length>1?'s':''}`:'';
  $('#rwEd').innerHTML=`<div class="edtx rv">${im[0]?`<span class="inl cut1"><img src="${esc(im[0])}" alt="On the runway"></span>`:''}<h2>${rich(String(R.title||'').replace(/\n/g,' '))}</h2> <p>${esc(R.text)}</p></div>`+
   (im[1]?`<div class="side rv d1"><div class="im cut2"><img src="${esc(im[1])}" alt="On the runway"><span class="tag">Look 02</span></div></div>`:'')+
   (im.length>2?`<div class="more">${im.slice(2).map((s,i)=>`<div class="im cut${1+i%3} rv"><img src="${esc(s)}" alt="On the runway"></div>`).join('')}</div>`:'');
}
function renderEco(){
  const Ec=D.eco;$('#ecoEye').textContent=Ec.eyebrow||'';$('#ecoTitle').innerHTML=rich(Ec.title);$('#ecoText').textContent=Ec.text||'';$('#ecoClose').textContent=Ec.closing||'';$('#ecoSi').textContent=Ec.closingSi||'';
  $('#stats').innerHTML=Ec.stats.map((s,i)=>`<div class="rv d${i%4}"><b data-v="${esc(s.value)}">${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('');
  $('#stats').hidden=!Ec.stats.length;
  drawBand();
}
function countUp(el){const raw=el.dataset.v,m=raw.match(/^(\d+)(.*)$/);if(!m||still||+m[1]===0)return;const end=+m[1],suf=m[2],t0=performance.now();const tick=t=>{const k=Math.min(1,(t-t0)/1400),e=1-Math.pow(1-k,3);el.textContent=Math.round(end*e)+suf;if(k<1)requestAnimationFrame(tick)};requestAnimationFrame(tick)}
function renderReviews(){
  const s=D.sections.reviews;$('#reEye').textContent=s.eyebrow;$('#reTitle').innerHTML=rich(s.title);
  const R=D.reviews.filter(r=>r.visible!==false);
  $('#rvTrack').innerHTML=R.map((r,i)=>{const n=clamp(+r.rating||5,1,5);return `<div class="rcard cut${1+i%3} rv"><div class="stars" aria-label="${n} out of 5">${'★'.repeat(n)}${'☆'.repeat(5-n)}</div><q>${esc(r.text)}</q><div class="who"><b>${esc(r.name)}</b>${r.place?' · '+esc(r.place):''}</div></div>`}).join('')+
  `<div class="rcard add rv"><div class="label">Share your story</div><div class="starpick" id="sp">${[1,2,3,4,5].map(i=>`<button data-s="${i}" aria-label="${i} star${i>1?'s':''}">★</button>`).join('')}</div><input class="txt" id="rvName" placeholder="Your name" aria-label="Your name"><textarea class="txt" id="rvText" rows="3" placeholder="How do you like your piece?" aria-label="Your review"></textarea><a class="btn" id="rvSend" target="_blank" rel="noopener">Send review on WhatsApp →</a><span style="font-size:.74rem;color:var(--muted)">Reviews appear after we approve them.</span></div>`;
  const drawStars=()=>$$('#sp button').forEach(b=>b.classList.toggle('on',+b.dataset.s<=pick));
  const rvLink=()=>{$('#rvSend').href=wa(`New review for ${B().name}\nName: ${$('#rvName').value.trim()||'—'}\nRating: ${'★'.repeat(pick)}\n"${$('#rvText').value.trim()}"`)};
  drawStars();rvLink();$$('#sp button').forEach(b=>b.onclick=()=>{pick=+b.dataset.s;drawStars();rvLink()});
  ['#rvName','#rvText'].forEach(s=>$(s).addEventListener('input',rvLink));
  $('#rvSend').addEventListener('click',e=>{if(!$('#rvText').value.trim()){e.preventDefault();toast('Please write a few words first');$('#rvText').focus()}});
}
function renderLocation(){
  const b=B(),s=D.sections.location;$('#loEye').textContent=s.eyebrow;$('#mapPl').textContent=s.mapLabel||'';
  $('#locAddr').textContent=b.address||'';$('#locTel').textContent=b.phone||'';$('#locMail').textContent=b.email||'';$('#locHours').textContent=b.hours||'';
  const qq=encodeURIComponent(b.mapQuery||b.address||'');
  $('#locDir').href='https://www.google.com/maps/dir/?api=1&destination='+qq;$('#mapCard').href='https://www.google.com/maps/search/?api=1&query='+qq;$('#locWa').href=wa(`Hello ${b.name}! I'd like to visit your workshop.`);
  drawMap();
}
function drawMap(){const cv=$('#mapCv');if(!cv)return;const{c,w,h}=sizeCanvas(cv);if(!w)return;c.clearRect(0,0,w,h);
  c.strokeStyle='rgba(253,245,173,.22)';c.lineWidth=1;
  for(let k=1;k<15;k++){c.beginPath();for(let a=0;a<=Math.PI*2+.01;a+=.05){const rr=k*w*.045*(1+.18*Math.sin(a*3+k*.6)+.08*Math.cos(a*5-k));const x=w*.5+Math.cos(a)*rr*1.1,y=h*.46+Math.sin(a)*rr*.85;a?c.lineTo(x,y):c.moveTo(x,y)}c.stroke()}
  c.fillStyle='rgba(31,138,154,.3)';c.beginPath();c.ellipse(w*.24,h*.26,w*.13,h*.07,-.4,0,Math.PI*2);c.fill();
  c.strokeStyle='rgba(239,230,210,.14)';c.lineWidth=3;c.beginPath();c.moveTo(0,h*.78);c.bezierCurveTo(w*.3,h*.7,w*.45,h*.55,w*.5,h*.46);c.bezierCurveTo(w*.6,h*.3,w*.8,h*.2,w,h*.12);c.stroke()}
function renderFooter(){
  const b=B();
  $('#ftTag').innerHTML=`<b>${esc(b.tagline)}</b><p style="font-weight:300">${esc(b.address)}<br>${esc(b.phone)} · ${esc(b.email)}</p>`;
  const safe=u=>/^https:\/\//.test(u||'');
  if(safe(b.facebook))$('#ftFb').href=b.facebook;else $('#ftFb').remove();
  if(safe(b.instagram))$('#ftIg').href=b.instagram;else $('#ftIg').remove();
  $('#ftCopy').textContent=`© ${new Date().getFullYear()} ${b.name}`;
  $('#ftLine').textContent=D.sections.footer.line||'';
  $('#waFloat').href=wa(`Hello ${b.name}!`);
}

/* reveal: only elements below the first screen start hidden */
function reveal(){
  if(io)io.disconnect();
  if(still||!('IntersectionObserver' in window))return;
  io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.remove('pre');e.target.querySelectorAll('[data-v]').forEach(countUp);io.unobserve(e.target)}}),{threshold:.12});
  $$('.rv').forEach(e=>{if(e.getBoundingClientRect().top>innerHeight){e.classList.add('pre');io.observe(e)}});
}

/* window-level listeners: registered once, look up elements each time */
function onScroll(){const nav=$('#nav');if(!nav)return;const h=document.documentElement.scrollHeight-innerHeight;$('#thread').style.transform=`scaleX(${h>0?scrollY/h:0})`;
  litWords();storyScroll();queue();
  const sc=$('#scenes');if(sc&&!sc.hidden){const r=sc.getBoundingClientRect();const p=clamp(-r.top/Math.max(1,r.height-innerHeight),0,1);$$('.scene').forEach((s,i)=>{s.style.setProperty('--p',p);const sr=s.getBoundingClientRect();s.classList.toggle('in',still||sr.top<innerHeight*.6)})}
  const g=$('#grow');if(g&&!$('#experience').hidden){const r=g.getBoundingClientRect();const k=still?1:clamp(1-(r.top-innerHeight*.05)/(innerHeight*.75),0,1);g.style.setProperty('--gi',(6*(1-k)).toFixed(2)+'%');g.style.setProperty('--gs',(6*(1-k)).toFixed(2)+'%');g.style.setProperty('--gr',Math.round(44*(1-k))+'px');
    const img=$('#exImg');if(img&&!still&&r.bottom>0&&r.top<innerHeight)img.style.transform=`translateY(${(r.top/innerHeight-.5)*-60-50}px)`}
}
addEventListener('scroll',onScroll,{passive:true});
let rz=0;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if($('#float'))renderHero();drawBand();drawMap()},200)});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(!document.documentElement.getAttribute('data-theme')){$$('.daynight button').forEach(bt=>{const on=(bt.dataset.th==='dark')===isDark();bt.classList.toggle('on',on);bt.setAttribute('aria-pressed',on)});drawLeaves();drawBand()}});
addEventListener('keydown',e=>{if(e.key==='Escape')closeM();if($('#modal')&&$('#modal').classList.contains('open')){if(e.key==='ArrowRight')showImg(mpi+1);if(e.key==='ArrowLeft')showImg(mpi-1)}});

/* ---------- load content: Supabase first, then the bundled copy ---------- */
const CFG=window.MH_CONFIG||{};
async function loadData(){
  try{
    const r=await fetch(`${CFG.url}/rest/v1/site_content?id=eq.main&select=data`,{headers:{apikey:CFG.key,Authorization:'Bearer '+CFG.key}});
    if(r.ok){const rows=await r.json();if(rows[0]&&rows[0].data)return rows[0].data}
  }catch(e){}
  const r=await fetch('/seed.json',{cache:'no-cache'});return r.json();
}
window.MH={get data(){return D},render,migrate,esc,rich,toast,SECTIONS,SHAPES,HANDLES,loadData,CFG};
MH.ready=loadData().then(d=>{D=migrate(d);render();document.documentElement.classList.add('loaded');return D}).catch(()=>{const a=document.getElementById('app');if(a)a.innerHTML='<p style="padding:40px;font-family:sans-serif">The website could not load. Please refresh the page.</p>'});
})();
