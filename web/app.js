'use strict';
const $=(selector,root=document)=>root.querySelector(selector);
const $$=(selector,root=document)=>Array.from(root.querySelectorAll(selector));
const panel=$('#panel');
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const option=(value,label,current)=>`<option value="${esc(value)}" ${value===current?'selected':''}>${esc(label)}</option>`;
const btn=(label,action,cls='primary',attributes='')=>`<button type="button" class="btn ${cls}" data-do="${action}" ${attributes}>${label}</button>`;
const modeName=()=>({local:'Local demo',aws:'Public · AWS'}[mode]);
let books=[], saved=[], page='home', active, tab='selling', busy=false, draft=null, noticeTimer;
const defaults=()=>({q:'',kind:'',listingType:'',college:'',condition:'',course:'',semester:'',max:'',sort:'Newest first'});
let filters=defaults();
const imageUrls=new Map();

function tell(text) {
  const toast=$('#toast');
  toast.textContent=text; toast.classList.add('show');
  clearTimeout(noticeTimer); noticeTimer=setTimeout(()=>toast.classList.remove('show'),3400);
}
function warn(error) {
  const box=$('#error',panel);
  if(panel.open&&box) {
    box.textContent=error.message; box.hidden=false;
    box.scrollIntoView({block:'nearest'});
  } else tell(error.message);
}
function modal(title,body,cls='',back='',{foot='',action='',lead='x'}={}) {
  stopCamera();
  filterLens.disconnect();
  panel.className=cls;
  if(cls.split(' ').includes('book')) action=storefront.paging()+action;
  panel.innerHTML=`<div class="dialog-head">${back?btn(icon('left'),back,'circle','aria-label="Back"'):btn(icon(lead),'close','circle','aria-label="Close"')}
    <h2 id="panelTitle" tabindex="-1">${esc(title)}</h2>
    ${action}${back?btn(icon('x'),'close','circle','aria-label="Close"'):''}</div>
    <div class="dialog-body">${body}<p id="error" class="warning" role="alert" hidden></p></div>
    ${foot?`<div class="dialog-foot">${foot}</div>`:''}`;
  if(!panel.open) panel.showModal();
  if(cls==='glass-filters') filterLens.observe(panel);
  $('#panelTitle').focus({preventScroll:true}); panel.scrollTop=0; hydrate(panel);
}
function closePanel() {
  if(busy) return;
  stopCamera();
  if(draft) tell('Draft kept until you leave this page. Choose List a book to resume.');
  panel.close();
}
panel.addEventListener('cancel',e=>{ e.preventDefault(); closePanel(); });
panel.addEventListener('click',e=>{if(e.target===panel && (e.clientX<panel.getBoundingClientRect().left||e.clientX>panel.getBoundingClientRect().right||e.clientY<panel.getBoundingClientRect().top||e.clientY>panel.getBoundingClientRect().bottom)) closePanel();});
document.addEventListener('load',event=>{
  const image=event.target;
  if(image.matches?.('.book .frame img.demo-cover')) image.classList.add('ready');
},true);
// Keep titles legible when the library is unreachable.
document.addEventListener('error',event=>{
  const image=event.target;
  if(!image.matches?.('img.demo-cover')) return;
  if(image.previousElementSibling?.matches('.preview-jacket')){image.remove();return;}
  const label=document.createElement('span');
  label.className='cover-fallback';
  label.textContent=image.alt;
  image.replaceWith(label);
},true);
function imageFor(b,i=0,cls='') {
  // Never send BookLoop authorization headers to the external cover host.
  if(b.demo) return `<img class="demo-cover ${cls}" loading="lazy" referrerpolicy="no-referrer" alt="${esc(b.title)} cover" src="${esc(b.cover)}">`;
  const alt=views[i][0]+' · '+b.title;
  return `<img class="${cls}" alt="${esc(alt)}" data-src="${esc(b.photos[i])}">`;
}
const observer=new IntersectionObserver(entries=>{
  for(const e of entries) if(e.isIntersecting) {
    const img=e.target, url=img.dataset.src;
    observer.unobserve(img);
    if(!imageUrls.has(url)) imageUrls.set(url,send(url,null,true).then(b=>URL.createObjectURL(b)));
    imageUrls.get(url).then(src=>img.src=src).catch(()=>{
      imageUrls.delete(url); img.alt='Photo unavailable. Refresh to retry.';
    });
  }
},{rootMargin:'300px'});
function hydrate(root=document) { $$('img[data-src]',root).forEach(el=>observer.observe(el)); }
function switchProfile() {
  if(draft) { modal('Draft in progress',`<p>Finish or discard your listing before switching students.</p>${btn('Resume listing','sell','primary full')}`); return; }
  user=1-user; write('student',user); saved=[]; books=[]; alerts=[];
  panel.close(); filters=defaults(); navigate('browse');
  tell('Switched to '+students[user]);
}
function profile() {
  if(mode==='aws'&&!token) return gate();
  const local=mode==='local';
  modal('Account settings',`
    <section class="identity-card">
      <div class="identity-name"><span aria-hidden="true">${local?students[user][0]:icon('shield',23)}</span>
        <div><small>${esc(modeName())}</small><h3>${local?students[user]:'BookLoop'}</h3></div>
      </div>
      ${local?`<p>Switch students to try the other side of a pickup. Listings and photos stay on the local Python server.</p>
        ${btn(icon('switch',17)+' Switch to '+students[1-user],'switch','secondary')}`:
        `<p>Signed in for up to 30 minutes. Bookmarks stay on this browser. Sign out before leaving a shared computer.</p>
        ${btn('Sign out','leave','secondary')}`}
    </section>${accountPanel()}`,'account-sheet');
}
// Capsule adaptation of Bilal Gürşen's liquid-glass refractionMap.ts (MIT, NOTICE.txt).
// Only the lens geometry is rasterized. Chrome samples the moving backdrop live.
function updateLens([entry]){
  const bar=entry.target;
  if(!bar.isConnected||!window.chrome)return;
  const w=bar.offsetWidth,h=bar.offsetHeight;
  if(!w||!h)return;
  const isPanel=bar===panel;
  const profile=bar.classList.contains('profile-options');
  const map=$(profile?'#profile-map':isPanel?'#filter-map':'#lens-map');
  if(map.dataset.size!==w+'x'+h){
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    const image=ctx.createImageData(w,h),radius=profile?24:isPanel?30:h/2;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const px=x+.5-w/2,py=y+.5-h/2;
      const dx=Math.abs(px)-w/2+radius,dy=Math.abs(py)-h/2+radius;
      const d=Math.hypot(Math.max(0,dx),Math.max(0,dy))+Math.min(0,Math.max(dx,dy))-radius;
      const t=Math.min(1,Math.max(0,(1.5-d)/2));
      const edge=Math.max(0,1-Math.abs(d)/radius)**8*t*t*(3-2*t);
      const k=127*edge/Math.max(.001,Math.hypot(px,py));
      const i=(y*w+x)*4;
      image.data[i]=128-px*k;
      image.data[i+1]=128-py*k;
      image.data[i+2]=128;
      image.data[i+3]=255;
    }
    ctx.putImageData(image,0,0);
    map.setAttribute('href',canvas.toDataURL());
    $('feDisplacementMap',map.parentNode).setAttribute('scale',String(radius*1.9));
    map.dataset.size=w+'x'+h;
  }
  bar.classList.add('refracting');
}
const profileLens=new ResizeObserver(updateLens);
const menuLens=new ResizeObserver(updateLens);
const filterLens=new ResizeObserver(updateLens);
const phoneLayout=matchMedia('(max-width:760px)');
function closeNavigation(restoreFocus=false){
  const toggle=$('.nav-toggle[aria-expanded="true"]');
  if(!toggle)return;
  toggle.setAttribute('aria-expanded','false');
  if(restoreFocus)toggle.focus();
}
phoneLayout.addEventListener('change',()=>closeNavigation());
document.addEventListener('focusin',event=>{
  if(!event.target.closest('.nav-toggle,#market-nav'))closeNavigation();
});
document.addEventListener('click',event=>{
  const toggle=event.target.closest('.nav-toggle');
  if(toggle) toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
  else closeNavigation();
  const menu=$('.profile-menu[open]');
  if(menu&&!event.target.closest('.home-account')) menu.open=false;
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape')closeNavigation(true);
  const menu=$('.profile-menu[open]');
  if(menu&&event.key==='Escape'){
    menu.open=false;
    $('summary',menu).focus();
  }
});
function inInbox(){return page==='chats'||page==='notifications';}
const wordmark=$('#launch .wordmark').outerHTML;
function waitMark(){
  return '<svg class="wait-mark" viewBox="-10 -5 280 140" aria-hidden="true" fill="none" stroke-width="20"><use href="#infinity" stroke="currentColor"/><use href="#infinity" class="glint"/></svg>';
}
// Only show feedback for foreground operations that take perceptible time.
function pending(button){
  if(!button) return ()=>{};
  const timer=setTimeout(()=>{
    if(!button.isConnected||button.hasAttribute('aria-busy')) return;
    button.setAttribute('aria-busy','true');
    button.insertAdjacentHTML('beforeend',waitMark());
  },240);
  return ()=>{clearTimeout(timer);button.removeAttribute('aria-busy');button.querySelector(':scope > .wait-mark')?.remove();};
}
// Stretch only the cord. The shade follows the pointer and springs back on release.
function bindLamp(lamp){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let gesture=null,frame=0,pull=0,handledPull=false;
  function position(y){
    pull=y;
    lamp.style.setProperty('--pull',y.toFixed(2)+'px');
  }
  function bounce(velocity){
    cancelAnimationFrame(frame);
    if(reduced.matches){position(0);return;}
    const start=performance.now(),initial=pull;
    // Damped spring in seconds, independent of display refresh rate.
    function tick(now){
      const t=Math.max(0,(now-start)/1000);
      if(t>=.78||reduced.matches){position(0);return;}
      const y=initial*Math.cos(19*t)+(velocity+8*initial)/19*Math.sin(19*t);
      position(y*Math.exp(-8*t));
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  }
  lamp.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||gesture)return;
    cancelAnimationFrame(frame);
    handledPull=false;
    lamp.setPointerCapture(e.pointerId);
    gesture={id:e.pointerId,y:e.clientY,initial:pull,limit:Math.min(52,lamp.offsetWidth*.5)};
  });
  lamp.addEventListener('pointermove',e=>{
    if(gesture?.id!==e.pointerId||reduced.matches)return;
    const {y,initial,limit}=gesture;
    position(limit*Math.tanh(Math.max(0,initial+e.clientY-y)/limit));
  });
  function release(e){
    if(gesture?.id!==e.pointerId)return;
    handledPull=e.type==='pointerup'&&e.clientY-gesture.y>=8;
    gesture=null;
    bounce(0);
    if(handledPull)lamp.click();
  }
  lamp.addEventListener('pointerup',release);
  lamp.addEventListener('pointercancel',release);
  lamp.addEventListener('lostpointercapture',release);
  // Touch browsers can omit the click after a drag. Ignore a duplicate pointer
  // click if release already activated the switch, but keep keyboard clicks.
  lamp.addEventListener('click',e=>{
    if(handledPull&&e.detail>0){e.stopPropagation();return;}
    if(pull<6)bounce(440);
  });
}
bindLamp($('.pendant'));

function header() {
  const inbound=books.some(b=>b.requests.some(r=>r.unread||(r.proposal&&r.proposal.by!==roleOf(b))||(b.mine&&r.status==='pending'&&future(r))));
  const fresh=newMatches().size,guest=mode==='aws'&&!token,account=mode==='aws'?(token?'Account':'Sign in'):students[user];
  const brand=`<button data-do="home" class="brand" aria-label="BookLoop home">${wordmark}</button>`;
  $('#header').innerHTML=`<div class="home-bar">
    ${brand}
    <button type="button" class="nav-toggle" aria-label="Navigation menu" aria-controls="market-nav" aria-expanded="false">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <path d="M3 9h18"/><path d="M3 15h18"/>
      </svg>
    </button>
    <nav id="market-nav" aria-label="Marketplace">
      <button data-do="browse" ${page==='browse'?'aria-current="page"':''}>${icon('book',19)}Browse</button>
      <button data-do="saved" ${page==='saved'?'aria-current="page"':''}>${icon('save',19)}My Shelf${fresh?'<span class="dot" aria-label="New matches"></span>':''}</button>
      <button data-do="activity" ${page==='activity'?'aria-current="page"':''}>${icon('clock',19)}Activity</button>
    </nav>
    <details class="profile-menu">
      <summary class="home-account" aria-label="Profile menu · ${account}">${guest?icon('shield',20):esc(account[0])}</summary>
      <div class="profile-options">
        ${btn(icon('sun',18)+'Switch to Light','light-theme','')}
        ${btn(icon('moon',18)+'Switch to Obsidian','dark-theme','')}
        ${btn(icon('plus',18)+'List a book','sell','')}
        ${btn(icon('bell',18)+'Notifications'+(inbound||fresh?'<span class="dot"></span>':''),'notifications','')}
        ${guest?'':btn(icon('send',18)+'Chat','chats','')}
        ${btn(icon('shield',18)+(guest?'Sign in':'Account settings'),'profile','')}
      </div>
    </details>
  </div>`;
  profileLens.disconnect();
  profileLens.observe($('.profile-options'));
  menuLens.disconnect();
  menuLens.observe($('.home-bar'));
  $('#footer').innerHTML=page==='activity'?
    `<button data-do="home" aria-label="BookLoop home">${wordmark}</button>
     <span>${icon('pin',16)}Campus pickup only</span>`:'';
}
function campuses(includeDemo=true){return [...new Set(books.filter(b=>b.status!=='withdrawn'&&(includeDemo||!b.demo)).map(b=>b.college))].sort();}
function searchBar() {
  return `<form id="search" role="search"><label class="query">${icon('search',17)}<input type="search" enterkeyhint="search" aria-label="Search by title, author, subject, edition or college" placeholder="${page==='saved'?'Search your shelf':'Search books, authors, campuses'}" value="${esc(filters.q)}"><kbd>/</kbd></label>${page!=='home'?`<button type="button" id="shelfFilters" data-do="filters" aria-label="Filter books" title="Filters and sorting">${icon('funnel',16)}</button>`:''}</form>`;
}
function render() {
  storefront.stop(); observer.disconnect(); header();
  document.title=({home:'BookLoop',browse:'Browse books · BookLoop',saved:'My Shelf · BookLoop',activity:'Activity · BookLoop',chats:'Chat · BookLoop',notifications:'Notifications · BookLoop'})[page];
  document.body.dataset.page=page; document.body.classList.remove('searching');
  $('#main').innerHTML=inInbox()?inbox():page==='activity'?activity()
    :storefront.hero();
  if(!inInbox()&&page!=='activity') grid();
  hydrate();
}
function grid() {
  const keyword=filters.q.trim(),terms=searchWords(keyword);
  let filtered=books.filter(b=>(page==='saved'?saved.includes(b.id)&&b.status!=='withdrawn':b.status==='available'&&!b.hidden)
    &&(!filters.listingType||(b.listingType||'sale')===filters.listingType)
    &&(!filters.kind||(filters.kind==='demo')===!!b.demo)
    &&matchesBook(b,terms)
    &&(!filters.college||b.college===filters.college)
    &&(!filters.condition||b.condition===filters.condition)
    &&(!filters.course||(b.course||'').toLowerCase()===filters.course.toLowerCase())
    &&(!filters.semester||b.semester===Number(filters.semester))
    &&(!filters.max||b.price<=Number(filters.max)));
  if(filters.sort!=='Newest first') filtered.sort((a,b)=>(a.price-b.price)*(filters.sort==='Lowest price'?1:-1));
  if(page==='saved'&&filters.sort==='Newest first'){
    const order=new Map(saved.map((id,i)=>[id,i]));
    filtered.sort((a,b)=>order.get(b.id)-order.get(a.id));
  }
  storefront.sync(filtered);
}
function badge(b) {
  if(b.demo) return '<span class="condition demo-tag">Practice only</span>';
  return `<span class="condition c${conditions.indexOf(b.condition)}">${esc(b.condition)}</span>`;
}
function priceTag(b) {
  return `<strong class="price-tag ${b.listingType||'sale'}">${priceLabel(b)}</strong>`;
}
function bookmark(b) {
  const on=saved.includes(b.id);
  return btn(icon('save',19),'save','circle bookmark'+(on?' on':''),`data-id="${b.id}" aria-pressed="${on}" aria-label="${on?'Unsave':'Save'} ${esc(b.title)}"`);
}
function card(b) {
  return `<article class="card">
    <button class="detail" data-do="detail" data-id="${b.id}">
      <span class="mat ${b.demo?'library':'real'}">${imageFor(b)}
      ${b.demo?'<span class="demo-stamp">DEMO</span>':''}
      ${b.mine?'<span class="owner-label">Yours</span>':''}
      </span>
      <span class="info">${b.status==='available'||b.demo?badge(b):statusChip(b.status==='completed'?'Handed over':'Reserved')}
        <strong class="title">${esc(b.title)}</strong>
        <span class="author">${esc(b.author)} · ${esc(edition(b))}</span>
        ${tags(b)}<span class="card-foot">${priceTag(b)}<span class="location">${icon('pin',13)}<span>${esc(b.college)}</span></span></span>
      </span>
    </button>${bookmark(b)}</article>`;
}
function edition(b) {if(b.demo) return b.branch; return /edition|\bed\.?$/i.test(b.edition)?b.edition:b.edition+' ed.';}
function showFilters() {
  modal('Filter books',`<form id="filters" class="stack">
    ${page!=='home'?`<label>College<select name="college">${option('','All colleges',filters.college)}${campuses().map(c=>option(c,c,filters.college)).join('')}</select></label>
    <label>Sort by<select name="sort">${['Newest first','Lowest price','Highest price'].map(v=>option(v,v,filters.sort)).join('')}</select></label>
    ${demoCatalog.length?`<label>Listing type<select name="kind">${option('','All listings',filters.kind)}${option('real','Real listings only',filters.kind)}${option('demo','Demo books only',filters.kind)}</select></label>`:''}`:''}
    <label>Condition<select name="condition">${option('','Any condition',filters.condition)}
    ${conditions.map(c=>option(c,c,filters.condition)).join('')}</select></label>
    <label>Offer type<select name="listingType">${option('','All offers',filters.listingType)}
    ${Object.entries(listingTypes).map(([k,v])=>option(k,v,filters.listingType)).join('')}</select></label>
    <label>Course<select name="course">${option('','Any course',filters.course)}${courseList().map(c=>option(c,c,filters.course)).join('')}</select></label>
    <label>Semester<select name="semester">${semesterOptions(filters.semester,'Any semester')}</select></label>
    <label>Maximum price (₹)<input name="max" type="number" inputmode="numeric" placeholder="Any price" min="1" max="99999" value="${esc(filters.max)}"></label>
    <div class="actions">${btn('Reset','reset','text')}<button class="btn primary">Apply filters</button></div>
  </form>`,'glass-filters');
}
async function refresh() {
  saved=read('saved:'+identity(),[]);
  ({books,alerts}=await loadBooks());
  if(filters.college&&!campuses().includes(filters.college)) filters.college='';
  render();
}
let navVersion=0;
function route(){
  const key=location.hash.slice(1);
  return ['browse','saved','activity','chats','notifications'].includes(key)&&(!guest()||['browse','saved'].includes(key))?key:'home';
}
window.addEventListener('popstate',()=>navigate(route(),false));
async function navigate(to,push=true,query='') {
  if(push&&to!==route()) history.pushState(null,'',location.pathname+location.search+(to==='home'?'':'#'+to));
  const token=++navVersion;
  activityFilter='all';
  page=to; filters={...defaults(),q:query}; panel.close(); render();
  window.scrollTo(0,0);
  try {
    const result=await loadBooks();
    if(token===navVersion&&!panel.open&&JSON.stringify([books,alerts])!==JSON.stringify([result.books,result.alerts])) {
      ({books,alerts}=result); saved=read('saved:'+identity(),[]); render();
    }
  } catch(e) { if(e.code===401) location.reload(); else warn(e); }
}
// A request blocks another one only while it can still lead to a pickup.
function activeRequest(r) { return ['accepted','completed'].includes(r.status)||(r.status==='pending'&&future(r)); }
function requestStatus(r) {
  if(r.status==='cancelled') return 'Cancelled by '+(r.cancelledBy||'seller');
  if(r.status==='pending'&&!future(r)) return 'Expired';
  return {completed:'Handed over',accepted:'Pickup confirmed',pending:'Awaiting seller',declined:'Another request accepted'}[r.status];
}
function meetingBox(b,r) {
  return `<div class="meeting"><span>${icon('clock',17)}<strong>${when(r)}</strong></span>
    <span>${icon('pin',17)}<span>${esc(r.place)} · ${esc(b.college)}</span></span></div>`;
}
function requestLabel(b,r) {
  if(b.demo&&!sharedDemo) return 'DEMO · Simulated pickup';
  return (b.demo?'DEMO · ':'')+(b.mine&&r.status==='pending'&&future(r)?'Pickup requested':requestStatus(r));
}
function statusChip(label,good) { return `<span class="status ${good?'good':''}">${esc(label)}</span>`; }
// "named" leaves out the status when the card above already shows it.
function requestBlock(b,r,named=false) {
  const chip=named?'':statusChip(requestLabel(b,r),['accepted','completed'].includes(r.status));
  if(b.demo&&!sharedDemo) return `<div class="request">${chip}${meetingBox(b,r)}
    <p>No meeting is scheduled. Reload to clear this practice request.</p>
    ${btn('Clear practice request','clear-demo','text',`data-id="${b.id}"`)}</div>`;
  const pending=r.status==='pending'&&future(r),ids=`data-id="${b.id}" data-request="${r.id}"`;
  const time=rescheduleBlock(b,r);
  const small=[r.proposal?'':time,
    !b.demo&&b.status!=='withdrawn'&&(r.status==='accepted'||(!b.mine&&pending))?btn(r.status==='accepted'?'Cancel pickup':'Cancel request','cancel','text',ids):'',
    serverBook(b)&&r.status!=='declined'&&(!pending||b.mine)?btn('Report '+(b.mine?'buyer':'seller'),'report','text',ids):''].filter(Boolean);
  return `<div class="request">${chip}${meetingBox(b,r)}
    ${b.demo?'<p>Practice only. No in-person meeting.</p>':''}
    ${r.offered?offerTerms(b,r):''}
    ${b.mine?collegeBadge(r.collegeEmail,'Buyer')+reputation('Buyer',r.buyerRating):''}
    ${askedPrice(b,r)}
    ${r.proposal?time:''}
    ${handoverButton(b,r)}
    ${b.mine&&pending?btn(b.demo?'Accept demo request':'Accept pickup','accept','primary',ids):''}
    ${chatButton(b,r)}
    ${ratingControl(b,r)}
    ${!b.demo&&!b.mine&&b.status==='available'&&!activeRequest(r)?'<p class="help">This copy is available to request again.</p>':''}
    ${small.length?`<div class="quiet">${small.join('')}</div>`:''}
  </div>`;
}
function offerCard(b) {
  const single=!b.mine&&b.requests.length===1&&b.status!=='withdrawn',r=b.requests[0];
  const label=single?requestLabel(b,r):(b.demo?'Demo · Practice only':b.status==='withdrawn'?'Withdrawn by seller':b.status==='completed'?'Handed over':b.status==='reserved'?'Reserved':'Available');
  const info=`<span class="offer-info">${statusChip(label,single?['accepted','completed'].includes(r.status):['available','completed'].includes(b.status)&&!b.demo)}
    <strong class="title">${esc(b.title)}</strong><strong class="price">${priceLabel(b)}</strong></span>`;
  return `<article class="offer" data-book="${b.id}">
    ${b.status==='withdrawn'?`<div class="offer-head">${info}</div>`:
      `<button class="offer-head" data-do="detail" data-id="${b.id}">${imageFor(b)}${info}${icon('right')}</button>`}
    ${hiddenNote(b)}${b.requests.length?b.requests.map(r=>requestBlock(b,r,single)).join(''):'<p class="help">No pickup requests yet.</p>'}
  </article>`;
}
function activity() {
  const sell=tab==='selling';
  const priority=b=>needsReply(b)?2:b.requests.length?1:0;
  const items=books.filter(b=>sell?b.mine:!b.mine&&b.requests.length)
    .sort((a,b)=>priority(b)-priority(a));
  const dashboard=activityOverview(items,sell);
  const empty=items.length
    ? `<h3>No books in this view</h3>${btn('Show all','activity-filter','secondary','data-filter="all"')}`
    : `<div class="shelf-still" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
       <h3>${sell?'List your first book':'Find your next textbook'}</h3>
       <p>${sell?'Add photos and a price to offer a book to another student.':'Request a book to track the seller’s reply and arrange a pickup.'}</p>
       ${sell?btn(icon('plus',17)+'List a book','sell'):btn('Browse books '+icon('ne',16),'browse')}`;
  return `<section class="activity ${tab}">
    <div class="desk-heading"><h1>My activity</h1>
      <div class="tabs" role="group" aria-label="Activity view">${[['buying','Buying','bag'],['selling','Selling','tome']].map(([id,label,glyph])=>
        btn(icon(glyph,17)+label,id,tab===id?'selected':'',`aria-pressed="${tab===id}"`)).join('')}</div>
    </div>
    ${accountInfo?.blocked?'<p class="warning">This account is blocked after a review. You can still cancel pickups or delete the account.</p>':''}
    ${dashboard.html}
    <div class="desk-layout">
      <section class="ledger">
        <div class="ledger-head"><h2>${sell?'Your listings':'Your requests'}</h2>
          ${items.length?btn(sell?'List a book':'Browse books',sell?'sell':'browse','text'):''}
          ${btn(icon('refresh',17),'refresh','circle','aria-label="Refresh activity"')}</div>
        ${dashboard.items.length?dashboard.items.map(offerCard).join(''):`<div class="desk-empty">${empty}</div>`}
      </section>
      <aside class="desk-side">
        ${nextPickup()}
        ${sell?requestInbox():savedPanel()}
        ${recentChats()}
      </aside>
    </div>
    ${impactSummary()}
    <p class="help">Updates every 15 seconds while this page is active. ${mode==='aws'?'Sign in with the same account to return.':'Keep this browser’s data to retain access.'}</p>
  </section>`;
}
const zoomMark=()=>`<span class="circle zoom-mark">${icon('zoom')}</span>`;
function buyBar(b,button) {
  return `<strong class="price">${priceLabel(b)}${b.demo?'<small>Sample price</small>':''}</strong>${button}`;
}
function facts(b) {
  return `<div class="facts">${badge(b)}<span class="location">${icon('pin',17)}<span>${esc(b.college)}</span></span></div>`;
}
function previewCover(b) {
  if(!b.demo) return imageFor(b);
  return `<div class="preview-jacket">${storefront.jacket(b)}</div>`;
}
function detail(b,i=0) {
  active=b;
  if(b.demo) {
    const asked=b.requests.some(r=>future(r));
    modal('Book details',`<div class="details"><div class="gallery">
      <div class="frame">${previewCover(b)}${imageFor(b)}</div>
    </div><div class="description">
      <h2>${esc(b.title)}</h2><p class="author">${esc(b.author)} · ${esc(b.branch)}</p>
      ${facts(b)}
      <p class="note">No physical copy is for sale. ${sharedDemo?'Only the buyer and demo seller can see a request. No meeting will take place.':'Practice stays on this page until reload or sign-out.'}</p>
      ${b.requests.map(r=>requestBlock(b,r)).join('')}
      ${b.mine?'<p>Your demo listing. Use another account to request it.</p>':''}
      <details class="book-credit"><summary>Source and licence</summary>
        <a href="${esc(b.source)}" target="_blank" rel="noreferrer">Open Textbook Library ↗</a>
        <p>${esc(b.credits)}</p></details>
    </div></div>`,'wide screen book','',{lead:'left',action:bookmark(b),
      foot:buyBar(b,b.mine||asked?btn('View my activity',b.mine?'selling':'buying','secondary'):btn(mode==='aws'&&!token?'Sign in to try pickup':'Try demo pickup','request'))});
    return;
  }
  const canBuy=!b.mine&&!b.hidden&&b.status==='available'&&!b.requests.some(activeRequest);
  const sale=(b.listingType||'sale')==='sale';
  modal('Book details',`<div class="details">
    <div class="gallery"><button class="frame " data-do="zoom" data-n="${i}" aria-label="Enlarge photo">${imageFor(b,i)}${zoomMark()}</button>
    <div class="thumbs">${b.photos.map((_,n)=>`<button class="${i===n?'chosen':''}" data-do="photo" data-n="${n}" aria-label="${views[n][0]}"><span class="shot">${imageFor(b,n)}</span><small>${shortViews[n]}</small></button>`).join('')}</div>
    </div><div class="description">
    <h2>${esc(b.title)}</h2><p class="author">${esc(b.author)} · ${esc(edition(b))}</p>
    ${facts(b)}
    ${tags(b)}${collegeBadge(b.collegeEmail,'Seller')}${reputation('Seller',b.sellerRating)}${hiddenNote(b)}
    ${b.requests.some(r=>r.offered)?'':offerTerms(b)}
    ${setList(b)}
    ${b.notes?`<div class="seller-notes"><h4>Seller’s notes</h4><p class="notes">${esc(b.notes)}</p></div>`:''}
    ${b.requests.map(r=>requestBlock(b,r)).join('')}
    ${canBuy&&sale?`<p class="advice">${icon('check',15)}<span>Inspect the book and pay in person.</span></p>`:''}
    ${!b.mine||mode!=='aws'?'':b.status==='reserved'?'<p class="help">Cancel the confirmed pickup before withdrawing this listing.</p>':b.status!=='withdrawn'?btn('Withdraw listing','withdraw','text'):''}
    ${listingTools(b)}
    </div></div>`,'wide screen book','',{lead:'left',action:bookmark(b),
      foot:buyBar(b,canBuy?btn('Request campus pickup','request'):b.mine?btn('View my listings','selling','secondary'):
        b.requests.length?btn('View my activity','buying','secondary'):`<strong class="taken">${b.status==='completed'?'Handed over':'Reserved'}</strong>`)});
}
function pickupCopy(b) {
  return `<div class="pickup-copy">
      ${previewCover(b)}
      <div><h3>${esc(b.title)}</h3>
        <span class="location">${icon('pin',15)}${esc(b.college)}</span>
      </div>
      <strong class="price">${priceLabel(b)}</strong>
    </div>`;
}
function pickupSchedule(r) {
  return `<div class="pickup-schedule">
    <div>${icon('pin',18)}<span>${esc(r.place)}</span></div>
    <div>${icon('cal',18)}<span>${when(r)}</span></div>
  </div>`;
}
function requestForm() {
  modal(active.demo?'Simulate pickup':'Request campus pickup',`${pickupCopy(active)}
    ${offerTerms(active)}
    <form class="stack" id="request">
      ${active.listingType==='exchange'?'<label>Book you offer in return<input name="offered" required maxlength="120" placeholder="Title, edition and condition"></label><p class="help">Leave out contact details. Only the listing owner sees your offer.</p>':''}
      <label>Meeting point<select name="place">${places.map(p=>option(p,p)).join('')}</select></label>
      <div class="pickup-slot">
      <label>Pickup date<input type="date" name="date" min="${today()}" max="${today(30)}" value="${today(1)}" required></label>
      <label>Time (IST)<select name="time">${slots.map((s,i)=>option(s,['10 am','1 pm','4 pm'][i])).join('')}</select></label>
      </div>
      <p class="muted">${active.demo?(sharedDemo?'Your proposed slot will be sent to the demo seller. No real meeting will be scheduled.':'Practice only. No seller will be contacted and no meeting will be scheduled.'):'Only the seller sees your request. Meet in public and inspect the book before confirming pickup.'}</p>
      <button class="btn primary">${active.demo?(sharedDemo?'Send demo request':'Simulate request'):'Send request'}</button>
    </form>`,'pickup','detail');
}
function confirmAccept(b,r) {
  active=b;
  modal(b.demo?'Confirm demo request':'Confirm pickup',`${pickupCopy(b)}
    ${offerTerms(b,r)}
    ${pickupSchedule(r)}
    <p class="note">${b.demo?'The buyer will see a demo confirmation. No book is reserved or meeting scheduled.':'Accepting reserves this copy for one student and closes all other requests for it.'}</p>
    ${btn(b.demo?'Confirm demo request':'Confirm pickup','confirm','primary full',`data-request="${r.id}"`)}`,'pickup decision');
}
function confirmCancel(b,r) {
  active=b;
  const accepted=r.status==='accepted';
  modal(accepted?'Cancel pickup?':'Cancel request?',`${pickupCopy(b)}
    ${pickupSchedule(r)}
    <p class="note">${accepted?`The ${b.mine?'buyer':'seller'} will see that you cancelled. The book becomes available for new requests.`:'The seller will see that you cancelled. You can send a new request while the book is available.'}</p>
    ${btn(accepted?'Cancel pickup':'Cancel request','cancel-confirm','primary full',`data-request="${r.id}"`)}
    ${btn('Keep it','close','secondary full')}`,'pickup decision cancelling');
}
async function transact(button,action,title,info,destination) {
  if(busy) return;
  const old=button.innerHTML;
  button.disabled=busy=true;
  button.textContent='Saving…';
  try {
    await action();
    if(button.dataset.do==='publish') draft=null;
    activityFilter='all';
    tab=destination;
    page='activity';
    let stale=false;
    try { await refresh(); } catch { stale=true; }
    window.scrollTo(0,0);
    modal(title,`<div class="success"><span class="tick">${icon('check',32)}</span>
      <h3>${esc(active.title)}</h3><p>${esc(info)}</p>
      ${stale?'<p class="warning">Saved. Refresh My activity to load your changes.</p>':''}
      ${btn('View my activity','activity','primary full')}
      ${mode!=='aws'?btn(icon('switch')+' Switch to '+students[1-user],'switch','secondary full'):''}</div>`,'pickup receipt');
  } catch(e){warn(e);}
  finally { busy=false; button.disabled=false; button.innerHTML=old; }
}
function gate(step='login',email='',notice='') {
  const names={login:'Sign in',signup:'Create account',verify:'Verify email',forgot:'Send reset code',reset:'Reset password'};
  const needsPassword=['login','signup','reset'].includes(step);
  modal(names[step],`<p>${esc(notice||'Browse freely. Verify your email to sell or request a pickup.')}</p>
    <form id="account" data-step="${step}" class="stack" method="post">
      <label>Email<input type="email" autocomplete="email" required name="email" maxlength="254" value="${esc(email)}"></label>
      ${['verify','reset'].includes(step)?'<label>Email code<input required name="code" inputmode="numeric" autocomplete="one-time-code"></label>':''}
      ${needsPassword?`<label>Password<input type="password" required name="password" autocomplete="${step==='login'?'current-password':'new-password'}" minlength="12" maxlength="128"></label>
      <small>Use 12+ characters including uppercase, lowercase, a digit and a symbol.</small>`:''}
      <button class="btn primary">${names[step]}</button>
    </form>
    ${step==='login'?btn('Create account','signup','secondary full')+btn('Forgot password','forgot','text full'):btn('Back to sign in','login','text full')}
    ${step==='verify'?btn('Resend code','resend','text full'):''}`);
}
async function cognito(operation,data) {
  const res=await fetch('https://cognito-idp.ap-southeast-2.amazonaws.com/',{
    method:'POST',redirect:'error',credentials:'omit',
    headers:{'Content-Type':'application/x-amz-json-1.1','X-Amz-Target':'AWSCognitoIdentityProviderService.'+operation},
    body:JSON.stringify(operation==='DeleteUser'?data:{ClientId:clientId,...data})
  });
  const output=await res.json().catch(()=>({})); // DeleteUser returns no body.
  if(!res.ok) throw Object.assign(new Error('Check your email, password or code. If needed, wait before retrying.'),{kind:output.__type});
  return output;
}
async function accountForm(step,{email,password,code}){
  const Username=email.trim();
  busy=true;
  try {
    if(step==='signup'){
      await cognito('SignUp',{Username,Password:password,UserAttributes:[{Name:'email',Value:Username}]});
      return gate('verify',Username,'Enter the code sent to your email.');
    }
    if(step==='verify'){
      await cognito('ConfirmSignUp',{Username,ConfirmationCode:code});
      return gate('login',Username,'Email verified. Sign in to continue.');
    }
    if(step==='forgot'){
      await cognito('ForgotPassword',{Username});
      return gate('reset',Username,'If eligible, check your email for a reset code.');
    }
    if(step==='reset'){
      await cognito('ConfirmForgotPassword',{Username,Password:password,ConfirmationCode:code});
      return gate('login',Username,'Password updated. Sign in to continue.');
    }
    if(step==='resend'){
      await cognito('ResendConfirmationCode',{Username});
      return gate('verify',Username,'Check your email for a new code.');
    }
    const data=await cognito('InitiateAuth',{AuthFlow:'USER_PASSWORD_AUTH',AuthParameters:{USERNAME:Username,PASSWORD:password}});
    const value=data.AuthenticationResult?.IdToken;
    if(!value) throw new Error('Sign-in needs additional verification.');
    sessionStorage.setItem('bookloop-token',value);
    token=value;
    try {await refresh();} catch(e){token='';sessionStorage.removeItem('bookloop-token');throw e;}
    panel.close();tell('Signed in');
  }catch(e){
    if(e.kind==='UserNotConfirmedException') return gate('verify',Username,'Confirm your email to sign in.');
    throw e;
  }finally{busy=false;}
}
document.addEventListener('submit',async e=>{
  e.preventDefault();
  if(busy) return;
  const finish=pending(e.submitter);
  const form=e.target, data=Object.fromEntries(new FormData(form));
  try {
    switch(form.id){
      case 'account': await accountForm(form.dataset.step,data); break;
      case 'filters':
        Object.assign(filters,data); panel.close(); grid(); break;
      case 'search': document.activeElement?.blur(); $('#orbit, #books')?.scrollIntoView(); break; // Results update while typing.
      case 'wishlist': await saveAlert({...data,action:'add',maximum:Number(data.maximum)}); break;
      case 'chat': await syncChat(form,data.message); break;
      case 'rating':
        await transact(e.submitter,()=>send('/api/books/'+active.id+'/requests/'+form.dataset.request+'/rate',{stars:Number(data.stars)}),
          'Rating saved','Thank you for rating this pickup.',active.mine?'selling':'buying');
        break;
      case 'transfer': {
        const code=$('#handover-code').value.toLowerCase().replace(/\s/g,'');
        await transact(e.submitter,()=>send(transferPath(active,form.dataset.request)+'/complete',{code}),
          active.demo?'Demo completed':'Book handed over',
          active.demo?'Practice handover completed. Impact totals are unchanged.':'Both accounts can see the completed handover.','selling');
        break;
      }
      case 'details': reviewForm(data); break;
      case 'request':
        if(!future(data)) throw new Error('Choose a future pickup time in India.');
        if(active.demo&&sharedDemo) {
          await transact(e.submitter,()=>requestBook(active,data),'Demo request sent',
            'The demo seller can now respond. Check Buying for a reply. No real meeting is scheduled.','buying');
          break;
        }
        if(active.demo) {
          const book=active;
          busy=true;
          try {
            await requestBook(book,data);
            book.requests=[practice.get(practiceKey(book))];
            tab='buying'; page='activity'; render(); window.scrollTo(0,0);
            modal('Demo pickup simulated',`${pickupCopy(book)}${pickupSchedule(data)}
              <p>No real pickup was requested. Reload to clear practice requests.</p>
              ${btn('View my activity','activity','primary full')}`,'pickup decision');
          } finally { busy=false; }
          break;
        }
        await transact(e.submitter,()=>requestBook(active,data),'Request sent',
          'Check My activity for the seller’s response. Your proposed pickup is '+when(data)+'.','buying'); break;
      default: await extraSubmit(form,data,e.submitter);
    }
  } catch(error) { warn(error); } finally {finish();}
});
document.addEventListener('input',e=>{
  if(e.target.matches('#details [name=listingType],#details [name=bundle]')) updateListingType();
  if(e.target.closest('#details')&&['price','newPrice','condition','title','author','college','edition'].includes(e.target.name)) priceHint();
  if(e.target.type==='search'){filters.q=e.target.value; grid();}
  if(e.target.closest('#details')&&draft) draft.fields=Object.fromEntries(new FormData($('#details')));
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='kind'){filters.kind=el.value;grid();}
  if(el.id==='campus'){filters.college=el.value;grid();}
  if(el.id==='sort'){filters.sort=el.value;grid();}
  if(el.id==='isbn') draft.isbn=el.value;
  if(el.type==='file'&&el.files[0]) {
    if(el.id==='upload') receiveFile(el.files[0]);
    else {scanPhoto(el.files[0],el.id==='barcode-file'); el.value='';}
  }
  if(el.name==='date'){
    const select=$('select[name=time]');
    for(const opt of select.options) opt.disabled=!future({date:el.value,time:opt.value});
    if(select.selectedOptions[0]?.disabled) select.value=Array.from(select.options).find(o=>!o.disabled)?.value||'';
    if(!select.value) warn(new Error('No times left today. Choose a later date.'));
    else $('#error').hidden=true;
  }
});
document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-do]');
  if(!button||busy) return;
  const finish=pending(button);
  const {do:action,id,n,request}=button.dataset;
  const b=id?books.find(b=>b.id===id):active;
  try {
    if(mode==='aws'&&!token&&['sell','request','activity','accept','confirm','cancel','cancel-confirm','publish','withdraw','edit','report','reschedule','chats','notifications'].includes(action)) return gate();
    switch(action) {
      case 'login': case 'signup': case 'forgot': gate(action); break;
      case 'resend': await accountForm('resend',{email:$('#account [name=email]').value}); break;
      case 'withdraw':
        if(confirm('Withdraw this listing? Its photos will be hidden. Students who requested it will see that you withdrew it.')){
          await send('/api/books/'+b.id+'/withdraw',{});
          location.reload();
        }
        break;
      case 'lamp':
        prefs.set('theme',document.documentElement.dataset.theme==='dark'?'light':'dark');
        break;
      case 'light-theme': case 'dark-theme':
        prefs.set('theme',action==='light-theme'?'light':'dark');
        $('.home-account').focus({preventScroll:true});
        break;
      case 'close': closePanel(); break;
      case 'chats': case 'notifications': case 'home': case 'browse': case 'saved': case 'activity':
        if(action==='activity'&&!books.some(b=>b.mine)&&books.some(b=>b.requests.length)) tab='buying';
        await navigate(action); break;
      case 'selling': case 'buying': tab=action; await navigate('activity'); break;
      case 'pickup-update':
        tab=b.mine?'selling':'buying';
        await navigate('activity');
        document.querySelector('.offer[data-book="'+CSS.escape(id)+'"]')?.scrollIntoView({block:'center'});
        break;
      case 'activity-filter':
        activityFilter=button.dataset.filter;
        render();
        $('.metric[aria-pressed=true]')?.focus({preventScroll:true});
        break;
      case 'use-price': {
        const input=$('#details [name=price]');
        input.value=n;
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.focus();
        break;
      }
      case 'refresh': await refresh(); tell('Activity updated'); break;
      case 'shelf-alerts': modal('Wishlist alerts',wishlistPanel(),'shelf-alert-panel'); break;
      case 'profile': profile(); break;
      case 'switch': switchProfile(); break;
      case 'leave': sessionStorage.removeItem('bookloop-token'); sessionStorage.removeItem('bookloop-view:'+identity()); location.reload(); break;
      case 'filters': showFilters(); break;
      case 'offer':
        filters.listingType=button.dataset.offer;
        grid();
        $('#offers [aria-pressed=true]')?.focus({preventScroll:true});
        break;
      case 'reset': filters=defaults(); panel.close(); render(); break;
      case 'detail': case 'photo': detail(b,Number(n)||0); break;
      case 'zoom':
        modal(views[n][0],imageFor(b,n,'enlarged')+btn('Back to details','photo','secondary full',`data-n="${n}"`),'wide','detail'); break;
      case 'save':
        saved=saved.includes(id)?saved.filter(x=>x!==id):[...saved,id];
        write('saved:'+identity(),saved);
        if(!panel.open&&saved.includes(id))storefront.flyToShelf(b);
        if(!inInbox()&&page!=='activity') grid();
        if(panel.open) button.outerHTML=bookmark(b);
        else $(`.bookmark[data-id="${id}"]`)?.focus({preventScroll:true});
        tell(saved.includes(id)?'Book saved':'Removed from saved books'); break;
      case 'clear-demo':
        if(b.demo){ practice.delete(practiceKey(b)); b.requests=[]; panel.close(); render(); }
        break;
      case 'new-alert': newAlert(); break;
      case 'test-alert': await saveAlert({action:'test',id}); break;
      case 'end-test': await saveAlert({action:'end-test',id}); break;
      case 'view-alert': await viewAlert(id); break;
      case 'remove-alert': await saveAlert({action:'remove',id}); break;
      case 'chat': await openChat(b,request); break;
      case 'rate': ratePickup(b,request); break;
      case 'handover': await openTransfer(b,request,button); break;
      case 'lookup': await lookupISBN(button); break;
      case 'scan-back': {
        const bytes=Uint8Array.from(atob(draft.photos[1].data.split(',')[1]),c=>c.charCodeAt(0));
        await scanPhoto(new Blob([bytes],{type:'image/jpeg'}),true);
        break;
      }
      case 'request': requestForm(); break;
      case 'cancel': confirmCancel(b,b.requests.find(r=>r.id===request)); break;
      case 'cancel-confirm':
        await transact(button,()=>cancelRequest(active,request),'Cancelled',
          active.mine?'The book is available for new requests.':'You can send a new request while the book is available.',
          active.mine?'selling':'buying'); break;
      case 'accept': confirmAccept(b,b.requests.find(r=>r.id===request)); break;
      case 'confirm':
        if(active.demo) {
          await transact(button,()=>acceptRequest(active,request),'Demo pickup confirmed',
            'The buyer can see the confirmation under Buying. No real meeting is scheduled.','selling');
          break;
        }
        await transact(button,()=>acceptRequest(active,request),'Pickup confirmed',
        'This copy is reserved. You and the buyer can find the meeting details in My activity.','selling'); break;
      case 'pickup-help': pickupHelp(); break;
      default: if(!await extraAction(action,button,b,request)) await sellAction(action,button,Number(n));
    }
  } catch(error){warn(error);}
  finally {finish();}
});
async function start(retryAuth=true) {
  const launch=$('#launch'),error=$('#launch-error');
  error.hidden=true;
  launch.setAttribute('aria-label','Opening BookLoop');
  try {
    await configure();
    page=route();
    await refresh();
    openLinkedBook();
    enableOfflineShell();
  } catch(e) {
    if(e.code===401&&retryAuth) return start(false);
    launch.removeAttribute('aria-label');
    $('p',error).textContent=e.message;
    error.hidden=false;
    $('#retry').onclick=()=>start();
    return;
  }
  launch.inert=true;
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    // Wait for the actual stroke, even if the first paint was delayed.
    const stroke=launch.getAnimations({subtree:true}).find(a=>a.animationName==='ink-loop');
    if(stroke) await stroke.finished.catch(()=>{}); // Motion preferences can change mid-draw.
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      await launch.animate([{opacity:1},{opacity:0}],{
        delay:320,duration:700,easing:'ease-in-out'
      }).finished;
    }
  }
  launch.remove();
}
window.addEventListener('DOMContentLoaded',()=>start());
