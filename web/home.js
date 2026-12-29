'use strict';
// Activity, pickup and inbox panels.
const genuine=b=>!b.demo&&!b.sample;
const plural=(n,word)=>n+' '+word+(n===1?'':'s');
const guest=()=>mode==='aws'&&!token;
const role=()=>tab==='selling'?'seller':'buyer';
const requestsFor=(kind,test)=>books.filter(b=>!!b.mine===(kind==='seller')).flatMap(b=>b.requests.filter(r=>r.date&&test(r)).map(r=>({b,r})));
const waiting=kind=>requestsFor(kind,r=>r.status==='pending'&&future(r)).sort((x,y)=>(x.r.date+x.r.time).localeCompare(y.r.date+y.r.time));
const booked=kind=>requestsFor(kind,r=>r.status==='accepted');
const panelHead=(title,note,side='')=>`<div class="panel-head"><div><h3>${title}</h3><p>${note}</p></div>${side}</div>`;
function nextPickup() {
  const kind=role(),mine=[...booked(kind).filter(({r})=>future(r)),...(kind==='buyer'?waiting(kind):[])];
  mine.sort((x,y)=>(x.r.status==='accepted'?0:1)-(y.r.status==='accepted'?0:1)||(x.r.date+x.r.time).localeCompare(y.r.date+y.r.time));
  if(!mine.length) return `<section class="glass panel">${panelHead(kind==='seller'?'Your next handover':'Your next pickup','Nothing booked yet')}
    <p class="quiet-note">${kind==='seller'?'When you accept a request, the meeting details will show here.':'Request a book and your meeting details will show here.'}</p>
    <div class="panel-actions">${btn('How pickup works','pickup-help','ghost')}</div></section>`;
  const {b,r}=mine[0],ok=r.status==='accepted';
  return `<section class="glass panel">${panelHead(esc(requestLabel(b,r)),b.mine?'Selling':'Buying',`<span class="pill">${ok?'Confirmed':'Waiting'}</span>`)}
    <button class="book-row" data-do="detail" data-id="${b.id}">${imageFor(b)}<span><strong class="title">${esc(b.title)} · ${priceLabel(b)}</strong><small>${esc(b.college)}</small></span></button>
    <div class="where"><span>${icon('pin',15)}<span>${esc(r.place)} · ${esc(b.college)}</span></span><span>${icon('cal',15)}<span>${when(r)}</span></span></div>
    <div class="panel-actions">${(ok&&handoverButton(b,r))||btn('View book','detail','primary',`data-id="${b.id}"`)}${chatButton(b,r)}</div></section>`;
}
const bookRow=(b,note,side='')=>`<button class="book-row" data-do="detail" data-id="${b.id}">${imageFor(b)}<span><strong class="title">${esc(b.title)}</strong><small>${note}</small></span>${side}</button>`;
function requestInbox() {
  const list=waiting('seller');
  return `<section class="glass panel">${panelHead('Requests to answer','Students who want your books',list.length?`<span class="pill solid">${list.length} new</span>`:'')}
    ${list.length?list.slice(0,3).map(({b,r})=>bookRow(b,`${esc(r.place)} · ${when(r)}`,icon('right',17))).join('')+`<div class="panel-actions">${btn('Answer requests','activity-filter','primary','data-filter="pending"')}</div>`:
      '<p class="quiet-note">No one is waiting for your answer.</p>'}</section>`;
}
function savedPanel() {
  const list=books.filter(b=>saved.includes(b.id)&&b.status!=='withdrawn');
  return `<section class="glass panel">${panelHead('Saved for later','Books on your list',list.length?btn('View all','saved','text'):'')}
    ${list.length?list.slice(0,3).map(b=>bookRow(b,`${priceLabel(b)} · ${esc(b.college)}`,
      b.status==='available'?icon('right',17):`<span class="pill">${b.status==='reserved'?'Reserved':'Handed over'}</span>`)).join(''):
      '<p class="quiet-note">Tap the bookmark on a book to keep it here.</p>'}</section>`;
}
function conversations(kind) {
  return books.filter(b=>!kind||!!b.mine===(kind==='seller')).flatMap(b=>b.requests.filter(r=>chatButton(b,r)).map(r=>({b,r})))
    .sort((x,y)=>(y.r.unread||0)-(x.r.unread||0)||(y.r.messageCount||0)-(x.r.messageCount||0));
}
function chatRow({b,r}) {
  return `<button class="chat-row" data-do="chat" data-id="${b.id}" data-request="${r.id}"><span class="avatar">${esc(b.title.slice(0,2).toUpperCase())}</span>
    <span><strong class="title">${esc(b.title)}</strong><small>${b.mine?'Buyer':'Seller'} · ${plural(r.messageCount||0,'message')}</small></span>${r.unread?`<span class="pill">${r.unread} new</span>`:icon('right',17)}</button>`;
}
function recentChats() {
  const kind=role(),list=conversations(kind);
  return `<section class="glass panel">${panelHead('Recent messages',kind==='seller'?'Chats with buyers':'Chats with sellers',list.length?btn('View all','chats','text'):'')}
    ${list.length?list.slice(0,2).map(chatRow).join('')+`<button class="reply" data-do="chat" data-id="${list[0].b.id}" data-request="${list[0].r.id}"><span>Ask about the book or meeting point</span>${icon('send',16)}</button>`:
      `<p class="quiet-note">${kind==='seller'?'A chat opens when a student requests your book.':'A chat opens when you request a book.'}</p>`}</section>`;
}
function inbox(){
  const chat=page==='chats',threads=conversations();
  const unread=threads.filter(({r})=>r.unread);
  const updates=[];
  for(const b of books.filter(genuine)){
    for(const r of b.requests){
      const proposal=r.proposal&&r.proposal.by!==roleOf(b);
      const pending=b.mine&&r.status==='pending'&&future(r);
      updates.push({b,r,priority:proposal||pending,label:proposal?'New pickup time suggested':requestLabel(b,r)});
    }
  }
  updates.sort((a,b)=>Number(b.priority)-Number(a.priority)||String(b.r.date).localeCompare(String(a.r.date)));
  const matches=newMatches();
  const row=(b,action,label,caption,request='',badge='')=>`
    <button class="inbox-row" data-do="${action}" data-id="${esc(b.id)}" data-request="${esc(request)}">
      ${imageFor(b)}<span><small>${esc(label)}</small><strong>${esc(b.title)}</strong><span>${esc(caption)}</span></span>
      ${badge?`<b>${esc(badge)}</b>`:''}${icon('right',17)}
    </button>`;
  const messages=(chat?threads:unread).map(({b,r})=>row(b,'chat',b.mine?'Buyer':'Seller',
    plural(r.messageCount||0,'message')+' · '+when(r),r.id,r.unread?r.unread+' new':''));
  const notices=chat?[]:[
    ...updates.map(({b,r,label,priority})=>row(b,'pickup-update',label,when(r)+' · '+r.place,r.id,priority?'Review':'')),
    ...books.filter(b=>matches.has(b.id)).map(b=>row(b,'shelf-alerts','Wishlist match',b.college))
  ];
  const rows=messages.concat(notices);
  return `<section class="activity inbox">
    <div class="desk-heading"><h1>${chat?'Chat':'Notifications'}</h1>
      <div class="tabs">${[['chats','Chat','send'],['notifications','Notifications','bell']].map(([id,label,glyph])=>
        btn(icon(glyph,17)+label,id,page===id?'selected':'',page===id?'aria-current="page"':'')).join('')}</div>
    </div>
    <section class="ledger">
      <div class="inbox-top"><span>${icon(chat?'send':'bell',23)}</span><div>
        <h2>${chat?'Conversations':'Your updates'}</h2>
        <p>${chat?'Messages about books and campus pickups':'Pickup requests, unread chats and wishlist matches'}</p>
      </div>${btn(icon('refresh',17),'refresh','circle','aria-label="Refresh inbox"')}</div>
      ${rows.length?rows.join(''):`<div class="desk-empty">
        <div class="shelf-still" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <h3>${chat?'No chats yet':'You’re all caught up'}</h3>
        <p>${chat?'A conversation opens when you request a book or someone requests yours.':'Set a wishlist alert to hear when a book you want becomes available.'}</p>
        ${chat||mode==='offline'?btn('Browse books','browse'):btn(icon('plus',17)+'New alert','new-alert')}
      </div>`}
    </section>
  </section>`;
}
function pickupHelp() {
  modal('How pickup works',`<ol class="how">${[
    ['Request a book','Choose a meeting point on campus, a date and a time.'],
    ['Wait for the seller','The seller accepts, and the copy is reserved for you.'],
    ['Meet and inspect','Meet in a public place and check the book before you pay.'],
    ['Show your pickup QR','The seller scans it to confirm the book was handed over.']
  ].map(([a,b])=>`<li><div><h3>${a}</h3><p>${b}</p></div></li>`).join('')}</ol>`,'','',{foot:btn('Browse books','browse')});
}
