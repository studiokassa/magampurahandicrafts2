(function(){
"use strict";
/* Website editor (admin.html). Sign in with Supabase; only approved emails can save. */
const MH=window.MH;if(!MH)return;
const esc=MH.esc,$=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const LS='mh_draft_v2';
let SB=null,PUB=null,draft=null,tab='business',openProd=null,dirty=false,saving=false;
const clone=o=>JSON.parse(JSON.stringify(o));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const BUCKET='site-images';

/* ---------- sign in ---------- */
MH.ready.then(async()=>{
  PUB=clone(MH.data);
  if(!window.supabase||!MH.CFG.url){gate('The editor could not start. Check your internet connection and refresh.');return}
  SB=window.supabase.createClient(MH.CFG.url,MH.CFG.key,{auth:{persistSession:true,detectSessionInUrl:true}});
  const {data:{session}}=await SB.auth.getSession();
  if(session)afterLogin(session.user);else gate();
  SB.auth.onAuthStateChange((ev,ses)=>{if(ev==='SIGNED_IN'&&ses&&!$('#admOpen'))afterLogin(ses.user)});
});
function gate(msg,mode){
  let g=$('#admGate');
  if(!g){document.body.insertAdjacentHTML('beforeend',`<div id="admGate" class="adm-ask"><form class="adm-ask-box" id="gForm" novalidate>
    <div class="adm-title"><span class="badge"><svg class="logo"><use href="#mk"/></svg></span><div><b>Website editor</b><small>Sign in to change the website</small></div></div>
    <div class="fld"><label for="gEmail">Email</label><input id="gEmail" type="email" autocomplete="username" required></div>
    <div class="fld"><label for="gPass">Password</label><input id="gPass" type="password" autocomplete="current-password" minlength="8" required><small id="gHint">At least 8 characters.</small></div>
    <p id="gMsg" class="gmsg" role="status"></p>
    <div class="adm-ask-btns" style="justify-content:space-between;flex-wrap:wrap"><button type="button" class="ab ghost" id="gSwitch">First time? Create your login</button><button type="submit" class="ab gold" id="gGo">Sign in</button></div>
    <a href="/" class="gback">← Back to the website</a></form></div>`);
    g=$('#admGate');let signup=false;
    $('#gSwitch').onclick=()=>{signup=!signup;$('#gGo').textContent=signup?'Create login':'Sign in';$('#gSwitch').textContent=signup?'I already have a login':'First time? Create your login';$('#gPass').autocomplete=signup?'new-password':'current-password';$('#gMsg').textContent=''};
    $('#gForm').onsubmit=async e=>{e.preventDefault();const email=$('#gEmail').value.trim(),password=$('#gPass').value;
      if(!email||password.length<8){$('#gMsg').textContent='Enter your email and a password of at least 8 characters.';return}
      $('#gGo').disabled=true;$('#gMsg').textContent=signup?'Creating your login…':'Signing in…';
      try{
        if(signup){const {error}=await SB.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/admin'}});if(error)throw error;
          signup=false;$('#gGo').textContent='Sign in';$('#gSwitch').textContent='First time? Create your login';$('#gPass').value='';$('#gMsg').textContent='Login created. Confirm your email if asked, then type your password again and press Sign in.';}
        else{const {data,error}=await SB.auth.signInWithPassword({email,password});if(error)throw error;afterLogin(data.user)}
      }catch(err){$('#gMsg').textContent=/confirm/i.test(err.message||'')?'Please confirm your email first. Open the link we sent you.':/invalid/i.test(err.message||'')?'Email or password is wrong.':'Could not sign in: '+(err.message||'try again')}
      finally{$('#gGo').disabled=false}};
  }
  g.hidden=false;if(msg)$('#gMsg').textContent=msg;
}
async function afterLogin(user){
  const {data}=await SB.from('site_admins').select('email').limit(1);
  if(!data||!data.length){gate(`You are signed in as ${user.email}, but this email is not approved to edit yet. Ask Kassa Advertising to approve it.`);
    const g=$('#gForm');if(g&&!$('#gOut')){g.insertAdjacentHTML('beforeend','<button type="button" class="ab ghost" id="gOut">Sign out</button>');$('#gOut').onclick=async()=>{await SB.auth.signOut();location.reload()}}return}
  const g=$('#admGate');if(g)g.remove();
  boot(user);
}

function boot(user){
  if($('#admOpen'))return;
  document.body.insertAdjacentHTML('beforeend',`
  <button id="admOpen" class="adm-fab" type="button"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>Edit website</button>
  <div id="admBar" class="adm-bar" hidden><span id="admBarTxt"></span><span class="adm-bar-btns"><button type="button" class="ab ghost" id="admBarA"></button><button type="button" class="ab gold" id="admBarB"></button></span></div>
  <div id="adm" class="adm" hidden role="dialog" aria-label="Website editor">
    <header class="adm-top">
      <div class="adm-title"><span class="badge"><svg class="logo"><use href="#mk"/></svg></span><div><b>Website editor</b><small id="admState">No changes yet</small></div></div>
      <div class="adm-actions"><span class="adm-size" id="admSize"></span>
        <button type="button" class="ab ghost" id="admPreview">Preview</button>
        <button type="button" class="ab gold" id="admPublish">Publish changes</button>
        <button type="button" class="ab ghost" id="admOut" title="${esc(user.email)}">Sign out</button>
        <button type="button" class="ab icon" id="admClose" aria-label="Close editor">✕</button></div>
    </header>
    <div class="adm-body">
      <nav class="adm-tabs" id="admTabs"></nav>
      <main class="adm-main" id="admMain"></main>
    </div>
  </div>
  <div id="admAsk" class="adm-ask" hidden><div class="adm-ask-box" role="alertdialog" aria-modal="true"><p id="admAskTxt"></p><div class="adm-ask-btns"><button type="button" class="ab ghost" id="admNo">Cancel</button><button type="button" class="ab gold" id="admYes">Yes</button></div></div></div>`);
  $('#admOpen').onclick=openEditor;
  $('#admClose').onclick=closeEditor;
  $('#admPreview').onclick=preview;
  $('#admOut').onclick=()=>ask(dirty?'Sign out? Your unpublished edits stay saved on this computer.':'Sign out of the editor?','Sign out',async()=>{await SB.auth.signOut();location.href='/'});
  $('#admPublish').onclick=()=>ask('Publish your changes? Everyone who visits the website will see them.','Publish',publish);
  $('#admNo').onclick=()=>{$('#admAsk').hidden=true};
  $('#admMain').addEventListener('input',onInput);
  $('#admMain').addEventListener('change',onChange);
  $('#admMain').addEventListener('click',onClick);
  let saved=null;try{saved=JSON.parse(localStorage.getItem(LS)||'null')}catch(e){}
  if(saved&&!same(MH.migrate(clone(saved)),PUB)){
    bar('You have unpublished edits from last time.','Discard',()=>{try{localStorage.removeItem(LS)}catch(e){}bar()},'Restore edits',()=>{draft=MH.migrate(saved);dirty=true;bar();openEditor(true)});
  }else{try{localStorage.removeItem(LS)}catch(e){}openEditor()}
}
function bar(txt,a,fa,b,fb){const el=$('#admBar');if(!txt){el.hidden=true;return}$('#admBarTxt').textContent=txt;$('#admBarA').textContent=a;$('#admBarA').onclick=fa;$('#admBarB').textContent=b;$('#admBarB').onclick=fb;el.hidden=false}
function ask(txt,yes,fn){$('#admAskTxt').textContent=txt;$('#admYes').textContent=yes;$('#admYes').onclick=()=>{$('#admAsk').hidden=true;fn()};$('#admAsk').hidden=false;$('#admYes').focus()}

function openEditor(keep){
  if(!draft||keep!==true&&!dirty)draft=clone(PUB);
  bar();$('#adm').hidden=false;$('#admOpen').hidden=true;document.body.style.overflow='hidden';drawTabs();drawTab();status();
}
function closeEditor(){
  $('#adm').hidden=true;$('#admOpen').hidden=false;document.body.style.overflow='';
  MH.render(clone(PUB));
  if(dirty)bar('Your edits are kept but not published yet.','Open editor',()=>openEditor(true),'Publish',()=>ask('Publish your changes? Everyone who visits the website will see them.','Publish',publish));
}
function preview(){
  $('#adm').hidden=true;document.body.style.overflow='';
  MH.render(clone(draft));scrollTo(0,0);
  bar('Preview: this is how the website will look. Visitors still see the old version.','Back to editor',()=>openEditor(true),'Publish',()=>ask('Publish your changes? Everyone who visits the website will see them.','Publish',publish));
}
function touch(){dirty=true;status();clearTimeout(touch.t);touch.t=setTimeout(()=>{try{localStorage.setItem(LS,JSON.stringify(draft))}catch(e){}},800)}
function pending(o,acc=[]){if(typeof o==='string'){if(o.startsWith('data:image/'))acc.push(o)}else if(o&&typeof o==='object')Object.values(o).forEach(v=>pending(v,acc));return acc}
function status(){
  $('#admState').textContent=dirty?'Unsaved changes':'No changes yet';$('#admState').classList.toggle('warn',dirty);
  const n=new Set(pending(draft)).size;$('#admSize').textContent=n?`${n} new photo${n>1?'s':''} will upload when you publish`:'';
}

/* new photos are kept in the draft until Publish, then uploaded to Supabase storage */
async function uploadAll(obj){
  const list=[...new Set(pending(obj))],map={};let k=0;
  for(const uri of list){
    k++;$('#admPublish').textContent=`Uploading photo ${k} of ${list.length}…`;
    const blob=await (await fetch(uri)).blob();
    const path=`img/${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}.jpg`;
    const {error}=await SB.storage.from(BUCKET).upload(path,blob,{contentType:blob.type||'image/jpeg',cacheControl:'31536000',upsert:false});
    if(error)throw error;
    map[uri]=SB.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }
  const swap=o=>{if(typeof o==='string')return map[o]||o;if(Array.isArray(o))return o.map(swap);if(o&&typeof o==='object'){const r={};for(const k in o)r[k]=swap(o[k]);return r}return o};
  return swap(obj);
}
async function publish(){
  if(saving)return;saving=true;const btn=$('#admPublish');btn.disabled=true;btn.textContent='Publishing…';
  try{localStorage.setItem(LS,JSON.stringify(draft))}catch(e){}
  try{
    const out=await uploadAll(clone(draft));
    (out.products||[]).forEach(p=>{p.image=(p.images||[])[0]||''});
    btn.textContent='Saving…';
    const {data,error}=await SB.from('site_content').upsert({id:'main',data:out}).select('id');
    if(error)throw error;
    if(!data||!data.length)throw new Error('not_allowed');
    draft=out;PUB=clone(out);dirty=false;try{localStorage.removeItem(LS)}catch(e){}
    status();drawTab();MH.render(clone(PUB));MH.toast('Published. The website is updated.');
    if($('#adm').hidden)bar();
  }catch(e){
    const m=String(e&&e.message||'');
    const msg=/not_allowed|row-level|permission|policy/i.test(m)?'Your login is not approved to publish. Ask Kassa Advertising to approve your email.':/JWT|session|auth/i.test(m)?'Your sign-in has expired. Sign out and sign in again; your edits are kept.':'Could not publish. Check your connection and try again. Your edits are kept.';
    MH.toast(msg);
    if($('#adm').hidden)bar(msg,'Open editor',()=>openEditor(true),'Try again',publish);
  }finally{saving=false;btn.disabled=false;btn.textContent='Publish changes'}
}

/* ---------- path helpers: data-p="products.2.name" ---------- */
const getP=p=>p.split('.').reduce((o,k)=>o==null?o:o[k],draft);
function setP(p,v){const ks=p.split('.');const last=ks.pop();const o=ks.reduce((o,k)=>o[k],draft);o[last]=v}
const uid=pre=>pre+Math.random().toString(36).slice(2,8);

/* ---------- field builders ---------- */
const val=p=>{const v=getP(p);return v==null?'':v};
function fText(p,label,hint,o={}){const id='f_'+p.replace(/\./g,'_');const v=Array.isArray(getP(p))?getP(p).join('\n'):val(p);
  return `<div class="fld${o.wide?' wide':''}"><label for="${id}">${esc(label)}</label>${o.area?`<textarea id="${id}" data-p="${p}"${o.lines?' data-lines="1"':''} rows="${o.rows||3}">${esc(v)}</textarea>`:`<input id="${id}" data-p="${p}" type="${o.type||'text'}" value="${esc(v)}"${o.ph?` placeholder="${esc(o.ph)}"`:''}${o.type==='number'?' inputmode="numeric" min="0"':''}>`}${hint?`<small>${esc(hint)}</small>`:''}</div>`}
function fToggle(p,label,hint){const on=getP(p)!==false;return `<label class="tog"><input type="checkbox" data-p="${p}" data-bool="1"${on?' checked':''}><span class="sw"></span><span><b>${esc(label)}</b>${hint?`<small>${esc(hint)}</small>`:''}</span></label>`}
function fSelect(p,label,opts,hint){const v=val(p);return `<div class="fld"><label>${esc(label)}</label><select data-p="${p}">${opts.map(o=>{const[k,t]=Array.isArray(o)?o:[o,o];return `<option value="${esc(k)}"${String(v)===String(k)?' selected':''}>${esc(t)}</option>`}).join('')}</select>${hint?`<small>${esc(hint)}</small>`:''}</div>`}
function fImg(p,label,hint){const v=val(p);return `<div class="fld img"><label>${esc(label)}</label><div class="imgbox">${v?`<img src="${esc(v)}" alt="">`:'<span>No photo</span>'}</div><label class="ab ghost file">Replace photo<input type="file" accept="image/*" data-img="${p}" hidden></label>${hint?`<small>${esc(hint)}</small>`:''}</div>`}
function fGallery(p,label,hint){const arr=getP(p)||[];
  return `<div class="fld wide"><label>${esc(label)}</label>${hint?`<small>${esc(hint)}</small>`:''}<div class="gal">${arr.map((s,i)=>`<div class="gi${i===0?' main':''}"><img src="${esc(s)}" alt="">${i===0?'<span class="mainb">Main photo</span>':''}<div class="gbtns">${i>0?`<button type="button" data-act="main" data-p="${p}" data-i="${i}" title="Make main photo">★</button><button type="button" data-act="left" data-p="${p}" data-i="${i}" title="Move left">←</button>`:''}${i<arr.length-1?`<button type="button" data-act="right" data-p="${p}" data-i="${i}" title="Move right">→</button>`:''}<label title="Replace">⟳<input type="file" accept="image/*" data-img="${p}.${i}" hidden></label><button type="button" data-act="delimg" data-p="${p}" data-i="${i}" title="Remove" class="del">✕</button></div></div>`).join('')}
  <label class="gi add"><span>＋</span>Add photos<input type="file" accept="image/*" multiple data-addimgs="${p}" hidden></label></div></div>`}
function listTools(p,i,n){return `<div class="ltools">${i>0?`<button type="button" class="ab mini" data-act="up" data-p="${p}" data-i="${i}">↑ Up</button>`:''}${i<n-1?`<button type="button" class="ab mini" data-act="down" data-p="${p}" data-i="${i}">↓ Down</button>`:''}<button type="button" class="ab mini del" data-act="del" data-p="${p}" data-i="${i}">Delete</button></div>`}
const card=(title,body,sub)=>`<section class="acard"><h3>${title}</h3>${sub?`<p class="sub">${sub}</p>`:''}<div class="grid2">${body}</div></section>`;
const STAR='Tip: put *stars* around words to show them in the accent colour. Press Enter for a new line.';

/* ---------- tabs ---------- */
const TABS=[
 ['business','Business & contact'],['banners','Photo scenes'],['products','Products'],['custom','Customize section'],['sections','Page sections'],
 ['story','Our story'],['features','Four promises'],['experience','Visit & weave'],['runway','Runway'],['eco','Eco message'],['reviews','Reviews']];
function drawTabs(){$('#admTabs').innerHTML=TABS.map(([k,t])=>`<button type="button" data-tab="${k}" class="${k===tab?'on':''}">${esc(t)}${k==='custom'?`<i class="pill ${draft.custom.enabled!==false?'ok':'off'}">${draft.custom.enabled!==false?'On':'Off'}</i>`:''}</button>`).join('');
  $$('#admTabs button').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;drawTabs();drawTab();$('#admMain').scrollTop=0})}
function drawTab(){const m=$('#admMain');const st=m.scrollTop;m.innerHTML=(VIEWS[tab]||(()=>''))();m.scrollTop=st}
function redraw(){drawTabs();drawTab();status()}

const LINKS=[['#collection','Collection'],['#custom','Customize section'],['#experience','Visit & weave'],['#runway','Runway'],['#story','Our story'],['#reviews','Reviews'],['#location','Location']];
const VIEWS={
 business:()=>card('Business details',
   fText('business.name','Business name')+fText('business.tagline','Short tagline','Shown in the footer.')+
   fText('business.phone','Phone number')+fText('business.whatsapp','WhatsApp number','Country code first, no + or spaces. Example: 94703995322')+
   fText('business.email','Email')+fText('business.hours','Opening hours')+
   fText('business.address','Address','',{area:true,rows:2,wide:true})+fText('business.mapQuery','Google Maps search words','What to search in Google Maps to find you.',{wide:true})+
   fText('business.facebook','Facebook page link','Must start with https://')+fText('business.instagram','Instagram link','Leave empty to hide it.')+
   fText('business.currency','Currency','Example: Rs.'))+
   card('Google search',fText('seo.title','Title in Google and the browser tab','',{wide:true})+fText('seo.description','Short description for Google','',{area:true,wide:true})),
 banners:()=>`<section class="acard"><h3>Photo scenes</h3><p class="sub">Each banner becomes one full-screen photo scene, shown one after another as visitors scroll. Use wide (landscape) photos.</p></section>`+
   draft.banners.map((b,i)=>card(`Banner ${i+1}`,fImg(`banners.${i}.image`,'Photo','A wide (landscape) photo looks best.')+'<div class="stack">'+
     fText(`banners.${i}.eyebrow`,'Small line above the title')+fText(`banners.${i}.title`,'Big title',STAR,{area:true,rows:2})+
     fText(`banners.${i}.text`,'Text','',{area:true})+fText(`banners.${i}.button`,'Button text')+fSelect(`banners.${i}.link`,'Button goes to',LINKS)+
     listTools('banners',i,draft.banners.length)+'</div>')).join('')+
   `<button type="button" class="ab gold big" data-act="add" data-p="banners">＋ Add a banner</button>`,
 products:()=>{
   const cats=draft.categories;
   let h=`<section class="acard"><h3>Categories</h3><p class="sub">The filter buttons above the products.</p><div class="chiprow">${cats.map((c,i)=>`<span class="chip"><input data-cat="${i}" value="${esc(c)}" aria-label="Category name"><button type="button" data-act="delcat" data-i="${i}" aria-label="Delete category">✕</button></span>`).join('')}<button type="button" class="ab ghost" data-act="addcat">＋ Add category</button></div></section>`;
   h+=`<section class="acard"><div class="phead"><div><h3>Products (${draft.products.length})</h3><p class="sub">Tap a product to edit it. Featured products show first.</p></div><button type="button" class="ab gold" data-act="addprod">＋ Add product</button></div><div class="plist">`;
   h+=draft.products.map((p,i)=>{const o=openProd===p.id;return `<div class="prow${o?' open':''}"><button type="button" class="psum" data-act="toggleprod" data-id="${esc(p.id)}"><span class="pth">${p.images&&p.images[0]?`<img src="${esc(p.images[0])}" alt="">`:''}</span><span class="pnm"><b>${esc(p.name||'New product')}</b><small>${esc(p.category||'No category')} · ${p.price||p.price===0?esc(draft.business.currency||'Rs.')+' '+Number(p.price).toLocaleString('en-LK'):'Price on request'} · ${(p.images||[]).length} photo${(p.images||[]).length===1?'':'s'}</small></span><span class="pills">${p.featured?'<i class="pill ok">Featured</i>':''}${p.inStock===false?'<i class="pill off">Sold out</i>':''}</span><span class="chev">${o?'▲':'▼'}</span></button>${o?`<div class="pedit">`+
     fGallery(`products.${i}.images`,'Photos','Add as many photos as you like. The first one is the main photo shown on the website.')+
     `<div class="grid2">`+fText(`products.${i}.name`,'Product name')+fSelect(`products.${i}.category`,'Category',cats.length?cats:['(add a category first)'])+
     fText(`products.${i}.price`,'Price','Numbers only. Leave empty for "Price on request".',{type:'number'})+fText(`products.${i}.oldPrice`,'Old price (optional)','Shown crossed out, for a sale.',{type:'number'})+
     fText(`products.${i}.badge`,'Small label (optional)','Example: New, Bestseller, Limited')+'<div></div>'+
     fText(`products.${i}.desc`,'Description','',{area:true,rows:4,wide:true})+`</div><div class="togs">`+
     fToggle(`products.${i}.inStock`,'In stock','Turn off to show "Sold out".')+fToggle(`products.${i}.featured`,'Featured','Shown first in the collection.')+`</div>`+listTools('products',i,draft.products.length)+`</div>`:''}</div>`}).join('');
   return h+`</div></section>`},
 custom:()=>{const C=draft.custom;return `<section class="acard hero-tog">${fToggle('custom.enabled','Show the Customize section on the website','When this is off, the section, its menu link and every "Make your own" button are hidden from visitors.')}</section>`+
   card('Text',fText('custom.title','Title',STAR,{area:true,rows:2})+fText('custom.text','Text','',{area:true})+fText('custom.note','Small note under the form','',{wide:true}))+
   `<section class="acard"><h3>Shapes and handles offered</h3><div class="togs">${MH.SHAPES.map(s=>`<label class="tog"><input type="checkbox" data-opt="shapes" value="${s}"${C.shapes.includes(s)?' checked':''}><span class="sw"></span><span><b>${s}</b></span></label>`).join('')}</div><div class="togs">${MH.HANDLES.map(s=>`<label class="tog"><input type="checkbox" data-opt="handles" value="${s}"${C.handles.includes(s)?' checked':''}><span class="sw"></span><span><b>${s}</b></span></label>`).join('')}</div></section>`+
   `<section class="acard"><h3>Weave colours</h3><div class="colors">${C.colors.map((c,i)=>`<div class="crow"><input type="color" data-p="custom.colors.${i}.hex" value="${/^#[0-9a-f]{6}$/i.test(c.hex)?c.hex:'#e6d3a8'}" aria-label="Colour"><input data-p="custom.colors.${i}.name" value="${esc(c.name)}" aria-label="Colour name"><button type="button" class="ab mini del" data-act="del" data-p="custom.colors" data-i="${i}">✕</button></div>`).join('')}</div><button type="button" class="ab ghost" data-act="add" data-p="custom.colors">＋ Add colour</button></section>`},
 sections:()=>{const S='sections.';return `<section class="acard"><h3>Show or hide sections</h3><p class="sub">Hidden sections disappear from the website and the menu. Nothing is deleted.</p><div class="togs col">`+
   [['intro','Intro sentence'],['scenes','Photo scenes'],['marquee','Moving word strip'],['story','Our story'],['features','Four promises'],['collection','Products'],['experience','Visit & weave'],['runway','Runway'],['eco','Eco message'],['reviews','Reviews'],['location','Location']].map(([k,t])=>fToggle(S+k+'.show',t)).join('')+fToggle('custom.enabled','Customize section')+`</div></section>`+
   card('Top of the page',fText(S+'hero.eyebrow','Small line above the title')+fText(S+'hero.button','Button text')+fText(S+'hero.title','Big title','The second line is shown in the accent colour. '+STAR,{area:true,rows:2})+fText(S+'hero.text','Text under the title','The floating photos around the title come from your products automatically.',{area:true}))+
   card('Photo scenes',fText(S+'scenes.label','Label on the scene line','Example: Made by hand'))+
   card('Intro sentence',fText(S+'intro.eyebrow','Small line above')+fText(S+'intro.text','Sentence',STAR,{area:true,rows:4,wide:true}))+
   card('Moving word strip',fText(S+'marquee.words','Words','One per line.',{area:true,rows:7,lines:true,wide:true}))+
   card('Products heading',fText(S+'collection.eyebrow','Small line above')+fText(S+'collection.title','Title',STAR,{area:true,rows:2})+fText(S+'collection.text','Text','',{area:true,wide:true}))+
   card('Four promises heading',fText(S+'features.eyebrow','Small line above')+fText(S+'features.title','Title',STAR,{area:true,rows:2})+fText(S+'features.text','Text','',{area:true,wide:true}))+
   card('Reviews heading',fText(S+'reviews.eyebrow','Small line above')+fText(S+'reviews.title','Title',STAR,{area:true,rows:2}))+
   card('Location and footer',fText(S+'location.eyebrow','Location small line')+fText(S+'location.mapLabel','Label on the map')+fText(S+'footer.line','Footer line','',{wide:true}))},
 story:()=>card('Story',fText('story.eyebrow','Small line above')+fText('story.title','Title',STAR,{area:true,rows:2})+fText('story.intro','Intro text','',{area:true,rows:4,wide:true})+fText('sections.story.sources','Sources (small print)','',{area:true,wide:true}))+
   draft.story.chapters.map((c,i)=>card(`Chapter ${i+1}`,fText(`story.chapters.${i}.year`,'Year or period')+fText(`story.chapters.${i}.title`,'Title')+fText(`story.chapters.${i}.text`,'Text','',{area:true,wide:true})+listTools('story.chapters',i,draft.story.chapters.length))).join('')+
   `<button type="button" class="ab gold big" data-act="add" data-p="story.chapters">＋ Add a chapter</button>`,
 features:()=>draft.features.map((f,i)=>card(`Promise ${i+1}`,fText(`features.${i}.zone`,'Small label')+fText(`features.${i}.title`,'Title')+fText(`features.${i}.text`,'Text','',{area:true,wide:true})+listTools('features',i,draft.features.length))).join('')+
   `<button type="button" class="ab gold big" data-act="add" data-p="features">＋ Add a promise</button>`,
 experience:()=>card('Visit & weave',fImg('experience.image','Photo')+'<div class="stack">'+fText('experience.eyebrow','Small line above')+fText('experience.title','Title',STAR,{area:true,rows:2})+fText('experience.duration','Duration','Example: About 2 hours')+fText('experience.price','Price note')+'</div>'+fText('experience.text','Text','',{area:true,rows:4,wide:true}))+
   draft.experience.steps.map((s,i)=>card(`Step ${i+1}`,fText(`experience.steps.${i}.title`,'Title')+fText(`experience.steps.${i}.text`,'Text','',{area:true})+listTools('experience.steps',i,draft.experience.steps.length))).join('')+
   `<button type="button" class="ab gold big" data-act="add" data-p="experience.steps">＋ Add a step</button>`,
 runway:()=>card('Runway',fText('sections.runway.eyebrow','Small line above')+fText('runway.title','Title',STAR,{area:true,rows:2})+fText('runway.text','Text','',{area:true,wide:true})+fGallery('runway.images','Photos','Two photos look best: one wide, one tall.')),
 eco:()=>card('Eco message',fText('eco.eyebrow','Small line above')+fText('eco.title','Big quote',STAR,{area:true,rows:2})+fText('eco.text','Text','',{area:true,wide:true})+fText('eco.closing','Closing message','',{area:true,wide:true})+fText('eco.closingSi','Closing line in Sinhala','',{wide:true}))+
   `<section class="acard"><h3>Numbers</h3><div class="colors">${draft.eco.stats.map((s,i)=>`<div class="crow"><input data-p="eco.stats.${i}.value" value="${esc(s.value)}" aria-label="Number" style="max-width:110px"><input data-p="eco.stats.${i}.label" value="${esc(s.label)}" aria-label="Label"><button type="button" class="ab mini del" data-act="del" data-p="eco.stats" data-i="${i}">✕</button></div>`).join('')}</div><button type="button" class="ab ghost" data-act="add" data-p="eco.stats">＋ Add a number</button></section>`,
 reviews:()=>`<section class="acard"><h3>Reviews</h3><p class="sub">Reviews that customers send on WhatsApp do not appear by themselves. Copy the good ones in here.</p></section>`+
   draft.reviews.map((r,i)=>card(`Review ${i+1}`,fText(`reviews.${i}.name`,'Name')+fText(`reviews.${i}.place`,'Place (optional)')+fSelect(`reviews.${i}.rating`,'Stars',[['5','★★★★★'],['4','★★★★'],['3','★★★'],['2','★★'],['1','★']])+'<div></div>'+fText(`reviews.${i}.text`,'Review','',{area:true,wide:true})+`<div class="togs">${fToggle(`reviews.${i}.visible`,'Show on website')}</div>`+listTools('reviews',i,draft.reviews.length))).join('')+
   `<button type="button" class="ab gold big" data-act="add" data-p="reviews">＋ Add a review</button>`
};
const NEW={
 banners:()=>({id:uid('b'),eyebrow:'',title:'New banner\n*second line*',text:'',button:'Explore the collection',link:'#collection',image:''}),
 'story.chapters':()=>({year:'',title:'',text:''}),
 features:()=>({zone:'',title:'',text:''}),
 'experience.steps':()=>({title:'',text:''}),
 reviews:()=>({id:uid('r'),name:'',place:'',rating:5,text:'',visible:true}),
 'custom.colors':()=>({name:'New colour',hex:'#c49a4a'}),
 'eco.stats':()=>({value:'',label:''})
};

/* ---------- events ---------- */
function onInput(e){const t=e.target;
  if(t.dataset.cat!=null){const i=+t.dataset.cat,old=draft.categories[i],nv=t.value;draft.categories[i]=nv;draft.products.forEach(p=>{if(p.category===old)p.category=nv});touch();return}
  const p=t.dataset.p;if(!p||t.dataset.bool||t.tagName==='SELECT')return;
  let v=t.value;
  if(t.type==='number')v=v===''?null:Number(v);
  if(t.dataset.lines)v=v.split('\n').map(s=>s.trim()).filter(Boolean);
  if(/^reviews\.\d+\.rating$/.test(p))v=Number(v);
  setP(p,v);touch();
  if(/^products\.\d+\.(name|price)$/.test(p)){const row=t.closest('.prow');if(row){const i=+p.split('.')[1],pr=draft.products[i];row.querySelector('.pnm b').textContent=pr.name||'New product'}}
}
function onChange(e){const t=e.target;
  if(t.dataset.bool){setP(t.dataset.p,t.checked);touch();if(t.dataset.p==='custom.enabled')drawTabs();if(/^products\./.test(t.dataset.p))drawTab();return}
  if(t.tagName==='SELECT'&&t.dataset.p){let v=t.value;if(/rating$/.test(t.dataset.p))v=Number(v);setP(t.dataset.p,v);touch();if(/category$/.test(t.dataset.p))drawTab();return}
  if(t.dataset.opt){const arr=draft.custom[t.dataset.opt];const v=t.value;if(t.checked){if(!arr.includes(v))arr.push(v)}else{if(arr.length<=1){t.checked=true;MH.toast('Keep at least one option.');return}arr.splice(arr.indexOf(v),1)}touch();return}
  if(t.dataset.img&&t.files[0]){const p=t.dataset.img;load(t.files[0],/^banners/.test(p)?1800:1500).then(u=>{setP(p,u);if(/^products\.\d+\.images\.0$/.test(p))syncMain(+p.split('.')[1]);touch();drawTab()}).catch(()=>MH.toast('That file could not be read as a photo.'));return}
  if(t.dataset.addimgs&&t.files.length){const p=t.dataset.addimgs;const files=[...t.files];MH.toast(`Adding ${files.length} photo${files.length>1?'s':''}…`);
    Promise.all(files.map(f=>load(f,1500).catch(()=>null))).then(us=>{const arr=getP(p);us.filter(Boolean).forEach(u=>arr.push(u));const m=p.match(/^products\.(\d+)\.images$/);if(m)syncMain(+m[1]);touch();drawTab();MH.toast('Photos added.')});return}
}
function syncMain(i){const pr=draft.products[i];pr.image=(pr.images||[])[0]||''}
function onClick(e){const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,p=b.dataset.p,i=+b.dataset.i;
  const arr=p?getP(p):null;const mv=(from,to)=>{const[x]=arr.splice(from,1);arr.splice(to,0,x)};
  const after=()=>{const m=p&&p.match(/^products\.(\d+)\.images$/);if(m)syncMain(+m[1]);touch();drawTab()};
  if(a==='toggleprod'){openProd=openProd===b.dataset.id?null:b.dataset.id;drawTab();return}
  if(a==='up'){mv(i,i-1);after();return}
  if(a==='down'){mv(i,i+1);after();return}
  if(a==='left'){mv(i,i-1);after();return}
  if(a==='right'){mv(i,i+1);after();return}
  if(a==='main'){mv(i,0);after();return}
  if(a==='delimg'){ask('Remove this photo?','Remove',()=>{arr.splice(i,1);after()});return}
  if(a==='del'){const what=p==='products'?`the product "${draft.products[i].name||'New product'}"`:'this item';ask(`Delete ${what}? You can't undo this after publishing.`,'Delete',()=>{arr.splice(i,1);after()});return}
  if(a==='add'){arr.push(NEW[p]());touch();drawTab();const m=$('#admMain');m.scrollTop=m.scrollHeight;return}
  if(a==='addprod'){const pr={id:uid('p'),name:'',category:draft.categories[0]||'',price:null,oldPrice:null,badge:'New',desc:'',image:'',images:[],inStock:true,featured:false};draft.products.unshift(pr);openProd=pr.id;touch();drawTab();$('#admMain').scrollTop=0;return}
  if(a==='addcat'){draft.categories.push('New category');touch();drawTab();return}
  if(a==='delcat'){const c=draft.categories[i];const n=draft.products.filter(p=>p.category===c).length;ask(n?`Delete the category "${c}"? ${n} product${n>1?'s use':' uses'} it and will need a new category.`:`Delete the category "${c}"?`,'Delete',()=>{draft.categories.splice(i,1);touch();drawTab()});return}
}

/* ---------- photos: shrink before storing so the page stays fast ---------- */
function load(file,max){return new Promise((res,rej)=>{
  if(!/^image\//.test(file.type))return rej();
  const r=new FileReader();r.onerror=rej;r.onload=()=>{const img=new Image();img.onerror=rej;img.onload=()=>{
    const k=Math.min(1,max/Math.max(img.width,img.height));const w=Math.round(img.width*k),h=Math.round(img.height*k);
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(img,0,0,w,h);
    res(c.toDataURL('image/jpeg',.8))};img.src=r.result};r.readAsDataURL(file)})}
})();
