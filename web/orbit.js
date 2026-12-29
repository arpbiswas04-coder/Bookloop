'use strict';

// The stage and detail pager use the exact same results as the marketplace.
const storefront=(()=>{
  let results=[], dispose=()=>{};
  const hero=()=>`<section id="orbit" class="${page==='saved'?'collection personal':page==='browse'?'collection':''}" aria-label="Book catalogue">
    ${page==='home'?`<details class="quick-shelf">
      <summary>My Shelf <b aria-live="polite">0</b></summary>
      <div class="quick-drop"><h3>Saved to your shelf</h3><div class="quick-list"></div></div>
    </details>`:''}
    <div class="track"></div>
    ${page==='home'?`<div class="intro">
      <h1>Give your <button class="shuffle" aria-label="Shuffle books" title="Shuffle books"></button> books<br>a second semester…</h1>
      <p>Buy, sell and swap textbooks on campus.</p>
      <button class="explore" data-do="browse">View Collections <span>→</span></button>
      <div class="subjects"></div>
    </div>`:`<div class="catalog-title"><h1>${page==='saved'?'My Shelf':'Browse books'}</h1><p aria-live="polite"></p>
        ${page==='saved'&&mode!=='offline'?btn(icon('bell',16)+' Alerts'+(alerts.length?' · '+alerts.length:''),'shelf-alerts','shelf-alerts'):''}
        ${searchBar()}</div>
      <div class="no-match"></div>
      <div class="orbit-foot"><div class="shelf-pages"></div></div>`}
    <aside class="reader" hidden aria-live="polite"></aside>
  </section>`;
  function paging(){
    if(page==='home'||results.length<2||!results.includes(active)) return '';
    return '<button class="turn" aria-label="Previous book" data-turn="-1">‹</button><button class="turn" aria-label="Next book" data-turn="1">›</button>';
  }
  // Leave long text and forms to native scrolling. The cover remains a drag handle.
  function bookSwipe(root,enabled,move,drop,options={},pull=()=>{}){
    let start;
    const reset=()=>{start=null;pull(0);};
    root.addEventListener('pointerdown',e=>{
      reset();
      if(e.pointerType!=='touch'||!e.isPrimary||innerWidth>760||!enabled())return;
      const text=e.target.closest('.synopsis');
      const scrollable=text&&text.scrollHeight>text.clientHeight;
      const canDrop=!scrollable&&!e.target.closest('.actions,.reader-nav,.thumbs,.dialog-foot,summary,a');
      start={id:e.pointerId,x:e.clientX,y:e.clientY,target:e.target,canDrop};
    },options);
    root.addEventListener('pointermove',e=>{
      if(start?.id!==e.pointerId)return;
      const dx=Math.abs(e.clientX-start.x),dy=e.clientY-start.y;
      if(dx>12||(start.canDrop&&dy>12))root.setPointerCapture(e.pointerId);
      if(start.canDrop)pull(dy>dx?Math.min(1,dy/155):0);
    },options);
    root.addEventListener('pointercancel',reset,options);
    root.addEventListener('pointerup',e=>{
      if(start?.id!==e.pointerId)return;
      const {x,y,target,canDrop}=start;
      reset();
      if(!enabled())return;
      const dx=e.clientX-x,dy=e.clientY-y;
      if(canDrop&&dy>=64&&dy>Math.abs(dx)*1.35)drop();
      else if(Math.abs(dx)>=42&&Math.abs(dx)>1.35*Math.abs(dy))move(dx<0?1:-1);
      else if(target.classList.contains('track')&&Math.hypot(dx,dy)<10)
        $('.dismiss',root)?.click();
    },options);
  }
  function turn(dir){
    const i=results.findIndex(b=>b.id===active.id);
    if(i<0||results.length<2)return;
    detail(results[(i+dir+results.length)%results.length]);
    if(innerWidth<=760&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      $('.details',panel).animate([
        {transform:`perspective(900px) translateX(${dir*36}%) rotateY(${dir*32}deg)`,opacity:.2},
        {transform:'perspective(900px) translateX(0) rotateY(0)',opacity:1}
      ],{duration:420,easing:'cubic-bezier(.2,.75,.25,1)'});
    }
  }
  let droppedPanel=false;
  bookSwipe(panel,()=>panel.open&&panel.classList.contains('book'),dir=>{
    if(results.length>1)turn(dir);
  },()=>{
    if(busy)return;
    const dismiss=()=>{droppedPanel=true;closePanel();};
    const cover=$('.gallery',panel);
    if(!cover||matchMedia('(prefers-reduced-motion: reduce)').matches)dismiss();
    else {
      const exit=cover.animate([{transform:'none'},{transform:'perspective(800px) translateY(55px) rotateX(18deg) scale(.88)',opacity:0}],
        {duration:190,easing:'ease-in'});
      exit.onfinish=()=>{if(cover.isConnected&&panel.open)dismiss();};
    }
  });
  panel.addEventListener('click',e=>{if(e.target.dataset.turn) turn(Number(e.target.dataset.turn));});
  document.addEventListener('keydown',e=>{
    if(e.target.matches('#search input')&&page!=='home'&&results.length&&e.key==='ArrowDown'){
      e.preventDefault(); $('.orbit-book')?.focus({preventScroll:true}); return;
    }
    if(e.target.matches('.orbit-book')&&!$('#orbit.reading')&&['ArrowDown','ArrowUp'].includes(e.key)){
      const cards=$$('.orbit-book'), index=cards.indexOf(e.target);
      e.preventDefault();
      (e.key==='ArrowUp'?(cards[index-1]||$('#search input')||e.target):(cards[index+1]||e.target)).focus();
      return;
    }
    if(e.target.matches('input,textarea,select,[contenteditable]')||e.ctrlKey||e.metaKey||e.altKey) return;
    if(e.key==='/'&&!$('#orbit.reading')&&!panel.open&&$('#search input')){
      e.preventDefault(); $('#search input').focus(); window.scrollTo(0,0);
    }
    if(panel.open&&$('.turn',panel)&&['ArrowLeft','ArrowRight'].includes(e.key)) turn(e.key==='ArrowLeft'?-1:1);
  });

  // Original geometric dust jackets for practice books. Real listings always show the seller's photo.
  function jacket(b){
    if(!b.demo) return imageFor(b);
    const i=demoCatalog.findIndex(item=>item.id===b.id);
    const motif=i%4;
    const shapes=Array.from({length:10},(_,j)=>[
      `<circle cx="${38+j*4}" cy="50" r="${37-j*1.8}"/>`,
      `<rect x="17" y="17" width="66" height="66" transform="rotate(${j*7} 50 50)"/>`,
      `<path d="M-5 ${15+j*8} Q35 ${-25+j*10} 55 ${30+j*7} T110 ${5+j*9}"/>`,
      `<ellipse cx="50" cy="50" rx="46" ry="16" transform="rotate(${j*18} 50 50)"/>`
    ][motif]).join('');
    return `<span class="jacket j${i%7}"><small>${esc(b.branch)} / ${String(i+1).padStart(2,'0')}</small>
      <b data-raw>${esc(b.title)}</b><svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="1.2">${shapes}</svg>
      <em data-raw>${esc(b.author)}</em></span>`;
  }

  // Sample a rounded rectangle by distance so the covers keep even spacing on wide screens.
  function path(w,h){
    const points=[];
    let length=0;
    const curve=v=>Math.sign(v)*Math.sqrt(Math.abs(v));
    for(let i=0;i<=360;i++){
      const a=i*Math.PI/180,x=w*curve(Math.cos(a)),y=h*curve(Math.sin(a));
      if(i) length+=Math.hypot(x-points[i-1].x,y-points[i-1].y);
      points.push({x,y,length});
    }
    return phase=>{
      const d=(phase-Math.floor(phase))*length;
      const i=points.findIndex(p=>p.length>=d);
      const a=points[Math.max(0,i-1)], b=points[i];
      const f=(d-a.length)/(b.length-a.length||1);
      return [a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f];
    };
  }

  function shelfButton(item){
    const on=saved.includes(item.id);
    return btn(on?'On your shelf ✓':'Add to shelf','save','shelf-toggle',
      `data-id="${esc(item.id)}" aria-pressed="${on}"`);
  }
  function refreshQuickShelf(){
    const shelf=$('.quick-shelf');
    if(!shelf)return;
    const items=saved.map(id=>books.find(b=>b.id===id&&b.status!=='withdrawn')).filter(Boolean);
    $('summary b',shelf).textContent=items.length;
    $('.quick-list',shelf).innerHTML=items.length?items.map(b=>
      `<button data-book="${esc(b.id)}" title="${esc(b.title)}" aria-label="${esc(b.title)}">${jacket(b)}</button>`
    ).join(''):'<p>Nothing here yet. Open a book and add it.</p>';
    hydrate(shelf);
  }
  function flyToShelf(item){
    const counter=$('.quick-shelf summary b'),cover=$('.reading .orbit-book:not([inert]) .cv');
    if(!counter||!cover||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const start=cover.getBoundingClientRect(),end=counter.getBoundingClientRect();
    const thumb=document.createElement('div');
    thumb.className='flying-cover';
    thumb.innerHTML=jacket(item);
    document.body.append(thumb);hydrate(thumb);
    const x=start.left+start.width/2-43,y=start.top+start.height/2-57;
    const tx=end.left+end.width/2-43,ty=end.top+end.height/2-57;
    const flight=thumb.animate([
      {transform:`translate(${x}px,${y}px) scale(1.3)`},
      {transform:`translate(${(x+tx)/2}px,${(y+ty)/2-75}px) rotate(-14deg) scale(.8)`,offset:.55},
      {transform:`translate(${tx}px,${ty}px) rotate(20deg) scale(.15)`,opacity:.4}
    ],{duration:850,easing:'cubic-bezier(.5,0,.2,1)'});
    flight.onfinish=()=>{
      thumb.remove();
      counter.animate([{transform:'scale(1.3)'},{transform:'scale(1)'}],{duration:300});
    };
  }
  document.addEventListener('pointerdown',e=>{
    const shelf=$('.quick-shelf[open]');
    if(shelf&&!shelf.contains(e.target))shelf.open=false;
  });
  document.addEventListener('keydown',e=>{
    const shelf=$('.quick-shelf[open]');
    if(shelf&&e.key==='Escape'){
      e.preventDefault();shelf.open=false;$('summary',shelf).focus();
    }
  });
  function sync(list){
    refreshQuickShelf();
    results=list;
    if(document.querySelector('#orbit.reading') && list.includes(active)) {
      const mark=$('.reader .shelf-toggle');
      if(mark){
        const on=saved.includes(active.id);
        mark.textContent=on?'On your shelf ✓':'Add to shelf';
        mark.setAttribute('aria-pressed',on);
      }
      return;
    }
    dispose();
    const stage=$('#orbit');
    if(!stage) return;
    const track=$('.track',stage), mini=$('.shuffle',stage);
    const personal=page==='saved';
    const mode=page==='home'?'orbit':'grid';
    if(mode==='orbit'){
      const subjects=[...new Set(list.map(b=>b.branch||b.course).filter(Boolean))];
      const chip=s=>`<button type="button">${esc(s)}</button>`;
      const shortcuts=$('.subjects',stage);
      shortcuts.innerHTML=subjects.slice(0,4).map(chip).join('')+
        (subjects.length>4?'<button class="all-subjects">All subjects</button>':'');
      shortcuts.onclick=e=>{
        if(e.target.classList.contains('all-subjects')){
          const rows=subjects.map(subject=>{
            const matches=list.filter(b=>(b.branch||b.course)===subject);
            return `<button type="button" data-subject="${esc(subject)}">
              <span class="subject-cover" aria-hidden="true">${jacket(matches[0])}</span>
              <span>${esc(subject)}</span><small>${plural(matches.length,'book')}</small>${icon('right',16)}
            </button>`;
          });
          modal('All subjects',`<div class="subject-list">${rows.join('')}</div>`,'pickup subject-panel');
          $('.subject-list',panel).onclick=event=>{
            const choice=event.target.closest('[data-subject]');
            if(choice)navigate('browse',true,choice.dataset.subject);
          };
        }else if(e.target.tagName==='BUTTON')navigate('browse',true,e.target.textContent);
      };
    } else {
      const narrowed=Object.entries(defaults()).some(([key,value])=>filters[key]!==value);
      $('#shelfFilters').classList.toggle('filtered',narrowed);
      $('.catalog-title p',stage).textContent=plural(list.length,'book');
      $('.shelf-pages',stage).replaceChildren();
      $$('.ledge',stage).forEach(el=>el.remove());
      $('.no-match',stage).innerHTML=list.length?'':personal&&!narrowed?
        `<div class="shelf-still" aria-hidden="true">
          <i></i><i></i><i></i><i></i><i></i><i></i><span></span>
        </div><h2>Your shelf is waiting</h2>
        <p>Open a book and tap the bookmark to keep it here.</p>
        ${btn('Browse books →','browse','explore')}`:narrowed?
        `<p>No books match your search or filters.</p>${btn('Clear search and filters','reset')}${filters.q.trim()?btn('Alert me about this search','new-alert','text'):''}`:
        `<p>No books listed yet.</p>${btn('List a book','sell')}`;
    }
    stage.classList.toggle('vacant',!list.length);
    const quick=$('.quick-shelf',stage);
    if(quick)quick.onclick=e=>{
      const button=e.target.closest('[data-book]');
      if(!button)return;
      quick.open=false;
      const id=button.dataset.book;
      const index=list.findIndex(b=>b.id===id);
      if(index<0){detail(books.find(b=>b.id===id));return;}
      if(index<offset||index>=offset+BOOKS.length){
        offset=Math.floor(index/size)*size;
        populate();
      }
      openBook(BOOKS[index-offset]);
    };
    if(!list.length){track.replaceChildren();return;}

    const controller=new AbortController(), options={signal:controller.signal};
    const reader=$('.reader',stage), pages=$('.shelf-pages',stage);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W,H,MOB,BW,BH,BOOKS=[],focusB=null,drag=null,stageDrag=null;
    let mx=.5,my=.5,px=0,py=0,phase=-.35,phaseV=0,frame,last=0,visible=false;
    let point,offset=0,timer,elapsed=0;
    // Both mobile grids show two rows of two.
    const capacityFor=mobile=>mode==='grid'&&mobile?4:personal?10:12;
    let size=capacityFor(stage.clientWidth<=760);
    let shelf;
    function arrangeShelf(){
      if(!personal)return;
      $$('.ledge',stage).forEach(el=>el.remove());
      if(!BOOKS.length)return;
      const cols=MOB?2:5, rows=Math.ceil(BOOKS.length/cols);
      const room=H-gridTop-76;
      const width=MOB?Math.min(W*.405,(room/2-32)/1.327):Math.min((W*.9)/(cols+1),(room/rows-48)/1.327,rows===1?206:178);
      const pitch=MOB?width+22:width*1.23;
      const height=width*1.327;
      const gap=Math.min(room/rows,height+88);
      const first=gridTop+(room-gap*(rows-1)+height)/2-6;
      shelf={cols,pitch,height,first,gap,scale:width/BW};
      for(let i=0;i<rows;i++){
        const ledge=document.createElement('div');
        ledge.className='ledge';
        ledge.style.top=(first+i*gap)+'px';
        ledge.style.width=Math.min(W*.91,pitch*Math.max(3,Math.min(cols,BOOKS.length)) + 48)+'px';
        stage.prepend(ledge);
      }
    }
    let gridTop, lampClearance=0;
    function sizes(){
      W=stage.clientWidth; H=stage.clientHeight; MOB=W<=760;
      if(mode==='grid')gridTop=MOB?210:Math.ceil($('.catalog-title',stage).offsetHeight)+136;
      BW=MOB?Math.min(W*.30,140):Math.min(W*.128,mode==='orbit'?260:230);
      BH=BW*1.327;
      if(mode==='orbit'){
        const lamp=document.querySelector('.pendant');
        lampClearance=lamp.offsetWidth/2+12;
      }
      for(const [key,val] of Object.entries({w:BW,h:BH,d:BW*.085})) track.style.setProperty('--'+key,val+'px');
      const capacity=capacityFor(MOB);
      if(size!==capacity){
        const selected=focusB?.item;
        size=capacity;
        offset=Math.floor((selected?list.indexOf(selected):offset)/size)*size;
        populate();
        if(selected)openBook(BOOKS.find(b=>b.item===selected));
      }else arrangeShelf();
      const text=$('.synopsis',reader);
      if(text)text.classList.toggle('fits',text.scrollHeight<=text.clientHeight);
      point=path(W*(MOB?.5:.42),H*(MOB?.42:.43));
    }
    function populate(){
      track.replaceChildren();
      BOOKS=list.slice(offset,offset+size).map((item,i)=>{
        const sh=document.createElement('span'),el=document.createElement('button');
        sh.className='cast';el.className='orbit-book';
        el.setAttribute('aria-label',item.title);
        el.innerHTML=`<span class="b3d">
          <span class="face back"></span><span class="face spine"></span><span class="face edge"></span>
          <span class="face top"></span><span class="face bot"></span>
          <span class="face page1"><small>BookLoop · ${esc(item.branch||item.course||item.college)}</small>
          <b>${esc(item.title)}</b><p>${esc(item.author)}</p><i>${esc(item.demo?'Textbook':item.condition)} · ${esc(priceLabel(item))}</i></span>
          <span class="face front"><span class="cv">${jacket(item)}</span><span class="inside"></span></span></span>`;
        track.append(sh,el);
        const p={x:W/2,y:H/2,z:0,rx:0,ry:0,rz:0,s:.15,o:0,open:0};
        const b={item,i,el,sh,front:$('.front',el),p,tg:{...p},v:Object.fromEntries(Object.keys(p).map(k=>[k,0])),
          tilt:Math.sin(i*4+1)*18,seed:(i*.618)%1,hov:0};
        el.onpointerenter=e=>{if(e.pointerType!=='touch'&&!focusB&&!drag)b.hov=1;};
        el.onpointerleave=()=>b.hov=0;
        el.onpointerdown=e=>{
          b.touchOpened=false;
          if(focusB||drag||e.button!==0)return;
          if(mode==='grid'&&MOB&&e.pointerType==='touch')return;
          e.stopPropagation();el.setPointerCapture(e.pointerId);
          drag={b,id:e.pointerId,sx:e.clientX,sy:e.clientY,ox:p.x-e.clientX,oy:p.y-e.clientY,lx:e.clientX,ly:e.clientY,vx:0,vy:0,t:performance.now()};
          el.classList.add('drag');
        };
        el.onclick=e=>{
          if((b.thrown||b.touchOpened)&&e.detail)return;
          if(focusB===b){clearTimeout(timer);b.openT=b.openT>.5?0:1;}
          else openBook(b);
        };
        return b;
      });
      arrangeShelf();
      if(mini)mini.innerHTML=jacket(BOOKS[Math.min(2,BOOKS.length-1)].item);
      if(pages)pages.innerHTML=list.length>size?`<button aria-label="Previous collection">←</button> ${1+offset/size} / ${Math.ceil(list.length/size)} <button aria-label="Next collection">→</button>`:'';
      if(pages)$$('button',pages).forEach((el,i)=>el.onclick=()=>changePage(i?1:-1));
      // Start on the shelf, even if the browser throttles the first frames.
      if(!focusB){
        targets(elapsed);
        BOOKS.forEach((b,i)=>{
          Object.assign(b.p,b.tg);
          render(b,2+i*2);
        });
      }
      hydrate(stage);
    }
    function changePage(dir){
      const n=Math.ceil(list.length/size);
      offset=((offset/size+dir+n)%n)*size;
      populate();
    }
    let pullDown=0,returnY=0;
    function openBook(b){
      pullDown=0;
      if(!focusB)returnY=scrollY;
      if(scrollY)window.scrollTo(0,0);
      clearTimeout(timer);
      focusB=b;active=b.item;b.hov=0;b.openT=reduced?.92:0;
      const item=b.item;
      timer=setTimeout(()=>{if(focusB===b)b.openT=.92;},650);
      stage.classList.add('reading');
      for(const other of BOOKS)other.el.inert=other!==b;
      reader.hidden=false;
      reader.innerHTML=`<button class="dismiss" aria-label="Close book">×</button>
        <div class="synopsis"><small>${esc(item.branch||item.course||item.college)} · ${esc(item.demo?'Textbook':item.condition)}</small>
        <h2>${esc(item.title)}</h2><p>by ${esc(item.author)}</p>
        <strong>${esc(priceLabel(item))}</strong>
        <p>${esc(item.demo?'Sample listing · Not for sale':item.college+' · '+edition(item))}</p>
        <div class="actions"><button class="btn primary" data-do="detail" data-id="${esc(item.id)}">View details →</button>${shelfButton(item)}</div></div>
        <div class="reader-nav"><button aria-label="Previous book">←</button><button aria-label="Next book">→</button></div>`;
      const synopsis=$('.synopsis',reader);
      synopsis.classList.toggle('fits',synopsis.scrollHeight<=synopsis.clientHeight);
      $('.dismiss',reader).onclick=closeBook;
      $$('.reader-nav button',reader).forEach((el,i)=>el.onclick=()=>cycle(i?1:-1));
      $('.dismiss',reader).focus({preventScroll:true});
    }
    function closeBook(){
      if(!focusB)return;
      clearTimeout(timer);
      pullDown=0;
      const b=focusB;
      focusB=null;
      b.hov=0;
      b.openT=0;
      b.v.rz+=40;
      if(MOB){mx=my=.5;px=py=0;}
      for(const ghost of track.querySelectorAll(".departing"))ghost.remove();
      reader.hidden=true;reader.replaceChildren();stage.classList.remove('reading');
      for(const other of BOOKS)other.el.inert=false;
      if(stage.isConnected&&visible&&returnY){
        window.scrollTo(0,returnY);
        b.p.y+=scrollY;
      }
      b.el.focus({preventScroll:true});
    }
    function selectBook(index,dir){
      if(index<offset||index>=offset+BOOKS.length){
        offset=Math.floor(index/size)*size;
        populate();
      }
      const next=BOOKS[index-offset];
      openBook(next);
      if(!MOB||!dir||reduced)return;
      // Spring the incoming book toward its reading pose, including the hinge.
      Object.assign(next.p,{x:W*(.65+dir*.85),y:H*.26,z:-140,ry:dir*48,rz:dir*7,o:.25,s:1,open:.28});
      for(const key in next.v)next.v[key]=0;
      clearTimeout(timer);
      next.openT=.92;
      render(next,65);
    }
    function cycle(dir){
      if(!focusB||list.length<2)return;
      const index=(offset+focusB.i+dir+list.length)%list.length;
      const old=focusB;
      selectBook(index,dir);
      if(MOB&&!reduced){
        const leaving=old.el.cloneNode(true);
        leaving.classList.add('departing');
        leaving.inert=true;
        leaving.style.pointerEvents='none';
        track.append(leaving);
        const pose=old.el.style.transform;
        leaving.animate([{transform:pose,opacity:1},
          {transform:`translate3d(${-dir*W*.86}px,0,-180px) ${pose} rotateY(${-dir*52}deg)`,opacity:0}],
          {duration:330,easing:'ease-in'}).onfinish=()=>leaving.remove();
        old.p.o=0;
      }
    }
    bookSwipe(stage,()=>focusB&&!panel.open,cycle,closeBook,options,value=>{
      if(!reduced)pullDown=value;
    });
    panel.addEventListener('close',()=>{
      const drop=droppedPanel;
      droppedPanel=false;
      if(!focusB||panel.open)return;
      const index=list.indexOf(active);
      if(index>=0&&active!==focusB.item){
        selectBook(index,0);
        targets(elapsed);
        Object.assign(focusB.p,focusB.tg);
      }
      if(drop)closeBook();
    },options);
    document.addEventListener('keydown',e=>{
      if(panel.open||!focusB||e.defaultPrevented)return;
      if(e.key==='Escape')closeBook();
      if(e.key==='ArrowRight'||e.key==='ArrowLeft')cycle(e.key==='ArrowRight'?1:-1);
      if(e.key==='Tab'){
        const nodes=[focusB.el,...$$('button',reader),...$$('.quick-shelf summary,.quick-shelf[open] button',stage)];
        e.preventDefault();nodes[(nodes.indexOf(document.activeElement)+(e.shiftKey?-1:1)+nodes.length)%nodes.length].focus();
      }
    },options);
    if(mini)mini.onclick=()=>{if(list.length>size)changePage(1);phase+=1;BOOKS.forEach(b=>b.v.rz+=150);};
    // Let the browser handle vertical scrolling. Horizontal touch gestures
    // belong to the grid, while the home orbit keeps its throw physics.
    let swipe=null;
    if(mode==='grid'){
      track.addEventListener('pointerdown',e=>{
        if(!MOB||focusB||e.pointerType!=='touch'||!e.isPrimary){swipe=null;return;}
        swipe={id:e.pointerId,x:e.clientX,y:e.clientY,book:BOOKS.find(b=>b.el===e.target)};
      },options);
      track.addEventListener('pointermove',e=>{
        if(swipe?.id===e.pointerId&&Math.hypot(e.clientX-swipe.x,e.clientY-swipe.y)>12){
          swipe.book=null;
          track.setPointerCapture(e.pointerId);
        }
      },options);
      track.addEventListener('pointercancel',()=>{swipe=null;},options);
      track.addEventListener('pointerup',e=>{
        if(swipe?.id!==e.pointerId)return;
        const {book}=swipe;
        const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
        swipe=null;
        if(book&&book.el.isConnected&&!focusB&&Math.hypot(dx,dy)<=12){
          // Touch scrolling can suppress the synthetic click after a swipe.
          book.touchOpened=true;
          openBook(book);
          return;
        }
        if(!MOB||focusB||list.length<=size||Math.abs(dx)<42||Math.abs(dx)<Math.abs(dy)*1.35)return;
        changePage(dx<0?1:-1);
        if(!reduced)track.animate([{transform:`translateX(${dx<0?12:-12}%)`,opacity:.5},
          {transform:'translateX(0)',opacity:1}],{duration:260,easing:'ease-out'});
      },options);
    }
    track.addEventListener('pointerdown',e=>{
      if(e.target!==track)return;
      if(focusB){if(!MOB||e.pointerType!=='touch')closeBook();return;}
      if(mode==='orbit'){stageDrag={lx:e.clientX};track.setPointerCapture(e.pointerId);}
    },options);
    window.addEventListener('pointermove',e=>{
      if(e.pointerType==='touch'&&!drag&&!stageDrag)return;
      px=e.clientX;py=e.clientY+scrollY;mx=px/W;my=py/H;
      if(drag){const b=drag.b,now=performance.now(),dtm=Math.max(1,now-drag.t);
        drag.vx=drag.vx*.6+(e.clientX-drag.lx)/dtm*16*.4;drag.vy=drag.vy*.6+(e.clientY-drag.ly)/dtm*16*.4;drag.lx=e.clientX;drag.ly=e.clientY;drag.t=now;
        if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>6){drag.moved=true;}
        b.p.x=e.clientX+drag.ox;b.p.y=e.clientY+drag.oy;b.tg.z=110;b.tg.s=1.1;b.tg.rz=b.tilt+drag.vx*2.2;b.tg.ry=drag.vx*3;b.tg.rx=-drag.vy*3;b.v.x=0;b.v.y=0}
      if(stageDrag){const dx=e.clientX-stageDrag.lx;stageDrag.lx=e.clientX;phaseV=dx*-.0007+phaseV*.4;phase+=dx*-.0028}
    },options);
    function release(e){
      stageDrag=null;
      if(!drag||drag.id!==e.pointerId)return;
      const d=drag;drag=null;d.b.el.classList.remove('drag');
      if(d.moved){
        d.b.v.x=d.vx*60;d.b.v.y=d.vy*60;d.b.v.rz=d.vx*40;
        d.b.thrown=true;setTimeout(()=>d.b.thrown=false,250);
      }
    }
    window.addEventListener('pointerup',release,options);
    window.addEventListener('pointercancel',release,options);
    if(mode==='orbit')window.addEventListener('wheel',e=>{
      if(focusB||panel.open||e.ctrlKey||reduced||H>innerHeight+1)return;
      e.preventDefault();
      const unit=e.deltaMode===1?16:e.deltaMode===2?H:1;
      phaseV+=(e.deltaY+e.deltaX)*unit*.00009;
    },{...options,passive:false});
    function targets(t){
      const n=BOOKS.length;
      const cx=W/2, cy=H*(MOB?.5:.53);
      const par=(b,d)=>({x:(mx-.5)*(MOB?-8:-38)*d,y:(my-.5)*-26*d});
      BOOKS.forEach(b=>{
        const tg=b.tg, k=b.i, d=.6+b.seed*.8;
        if(drag?.b===b)return;
        const bob=Math.sin(t*.7+b.i*1.7)*5, sway=Math.sin(t*.45+b.i)*2.2;
        if(focusB){
          if(b===focusB){
            const wide=MOB&&W>=550&&H<=500;
            const fs=MOB?Math.min(1.25,H*(wide?.46:.32)/BH):Math.min(1.6,H*.56/BH);
            // spine sits so the opened cover (≈ one book width to the left) stays on screen
            const fx=MOB?W*(wide?.25:.5)+BW*fs*.42:Math.max(BW*fs*1.5+30,W*.53-BW*fs/2-24);
            Object.assign(tg,{x:fx,y:(MOB&&!wide?H*.26:H*.5)+pullDown*95,
              z:120-pullDown*100,rz:pullDown*4,rx:(my-.5)*-6+pullDown*20,ry:-12+(mx-.5)*10,
              s:fs*(1-pullDown*.15),o:1,open:(b.openT||0)*(1-pullDown*.8)});
          }else{
            const a=Math.atan2(b.p.y-cy,b.p.x-cx);
            Object.assign(tg,{x:cx+Math.cos(a)*W*.62,y:cy+Math.sin(a)*H*.62,z:-200,rz:b.tilt*1.4,rx:0,ry:0,s:.8,o:.0,open:0});
          }
          return;
        }
        if(mode==='orbit'){
          const [qx,qy]=point(phase/(Math.PI*2)+k/n);
          // Lift covers across the top centre to clear the glass navigation.
          const lift=qy<0?Math.max(0,1-Math.abs(qx)/(W*.2)):0;
          const p=par(b,d);
          let x=cx+qx+p.x, y=cy+qy-Math.pow(lift,.8)*(H*.17+BH*.35)+p.y+bob;
          // cursor repel
          const dx=x-px, dy=y-py, dist=Math.hypot(dx,dy), R=BW*1.25;
          if(!b.hov&&dist>0&&dist<R&&!drag){const f=(1-dist/R)*BW*.35;x+=dx/dist*f;y+=dy/dist*f}
          // Keep the top arc clear of the pendant, including the rotated cover corners.
          if(qy<0){
            const radius=Math.hypot(BW,BH)*.5*(MOB?.8:1.1);
            const edge=(Math.abs(x-cx)-radius-lampClearance)/(BW*.6);
            const u=Math.max(0,Math.min(1,edge));
            y-=Math.max(0,y+radius)*(1-u*u*(3-2*u));
          }else if(H<540){
            // Route the lower arc below the subject shortcuts on landscape phones.
            const edge=Math.max(0,Math.min(1,(Math.abs(x-cx)-W*.23)/(W*.16)));
            y+=Math.max(0,H+BH*.35-y)*(1-edge*edge*(3-2*edge));
          }
          Object.assign(tg,{x,y,z:b.hov?70:0,rz:b.tilt+sway+(b.hov?-b.tilt*.55:0),rx:(my-.5)*-16+(b.hov?-6:0),ry:(mx-.5)*22+(b.hov?8:0),s:(MOB?.74:Math.min(1,H*.26/BW))*(1-lift*.25)*(b.hov?1.07:1),o:1,open:b.hov?.06:0});
        }else if(personal){
          const {cols,pitch,height,first,gap,scale}=shelf;
          const row=Math.floor(k/cols), across=Math.min(cols,n-row*cols);
          const x=cx+(k%cols-(across-1)/2)*pitch;
          const y=first+row*gap-height/2;
          Object.assign(tg,{x,y:y-(b.hov?12:0),z:b.hov?55:0,rz:b.hov?0:b.tilt*.045,
            rx:b.hov?-5:0,ry:(mx-.5)*8,s:scale*(b.hov?1.04:1),o:1,open:b.hov?.07:0});
        }else{ // grid
          const cols=MOB?2:Math.min(6,n), rows=Math.ceil(n/cols);
          const top=gridTop, bottom=MOB?80:76;
          const sc=MOB?Math.min(W*.405/BW,(H-top-bottom-30)/(2*BH)):
            Math.min(.95,(W-180)/(6*BW),(H-top-bottom-30)/(2*BH));
          const gw=BW*sc+(MOB?22:26), gh=BH*sc+(MOB?26:30), col=k%cols, row=Math.floor(k/cols);
          const inRow=row===rows-1?n-row*cols:cols;
          const x=cx+(col-(inRow-1)/2)*gw+(mx-.5)*-12, y=(H+top-bottom)/2+(row-(rows-1)/2)*gh+(my-.5)*-8;
          Object.assign(tg,{x,y,z:b.hov?60:0,rz:(b.hov?0:b.tilt*.12)+sway*.3,rx:(my-.5)*-12+(b.hov?-8:0),ry:(mx-.5)*16,s:sc*(b.hov?1.08:1),o:1,open:b.hov?.08:0});
        }
      });
    }

    /* ---------- physics ---------- */
    // Per-axis spring stiffness and damping from the supplied Folio Room reference.
    const K={x:120,y:120,z:140,rx:160,ry:160,rz:120,s:170,o:90,open:110}, C={x:17,y:17,z:20,rx:18,ry:18,rz:15,s:21,o:19,open:20};
    function step(b,dt){
      for(const k in K){
        if(b===drag?.b&&(k==='x'||k==='y'))continue;
        const a=(b.tg[k]-b.p[k])*K[k]-b.v[k]*C[k];b.v[k]+=a*dt;b.p[k]+=b.v[k]*dt;
      }
    }
    function render(b,zi){
      const p=b.p;
      b.el.style.transform=`translate3d(${p.x-BW/2}px,${p.y-BH/2}px,${p.z}px) rotateZ(${p.rz}deg) rotateX(${p.rx}deg) rotateY(${p.ry}deg) scale(${p.s})`;
      b.el.style.opacity=p.o>.999?1:Math.max(0,p.o);
      b.el.style.zIndex=zi;
      b.front.style.setProperty('--open',Math.max(0,p.open).toFixed(4));
      b.front.style.setProperty('--gx',((p.ry-p.rz*.4)*1.6).toFixed(2)+'%');
      const lift=Math.max(0,p.z)/120;
      b.sh.style.transform=`translate(${p.x-BW/2+10+lift*26+(p.x-W/2)*.02}px,${p.y-BH/2+22+lift*46}px) rotate(${p.rz}deg) scale(${p.s*(.94-lift*.06)})`;
      b.sh.style.opacity=Math.max(0,Math.min(1,p.o))*(.8-lift*.35);
      b.sh.style.zIndex=zi-1;
    }
    function loop(now){
      if(!visible)return;
      frame=requestAnimationFrame(loop);
      const dt=Math.min(.033,(now-last)/1000);last=now;
      if(panel.open)return;
      if(!reduced){
        elapsed+=dt;
        if(mode==='orbit'&&!focusB&&!stageDrag)phase+=dt*.035;
      }
      // Integrate the reference's 60 Hz glide across variable frame intervals.
      const decay=Math.pow(.93,dt*60);
      if(!focusB)phase+=phaseV*(1-decay)/.07;
      phaseV*=decay;
      targets(elapsed);
      const order=[...BOOKS].sort((a,b)=>(a.p.z+a.p.s*40)-(b.p.z+b.p.s*40));
      order.forEach((b,i)=>{
        if(reduced&&drag?.b!==b) Object.assign(b.p,b.tg);
        else for(let sub=0;sub<4;sub++)step(b,dt/4);
        // Skip compositing fully faded books while the reader is open.
        if(focusB&&b!==focusB&&b.p.o<.001){
          b.el.style.opacity=b.sh.style.opacity=0;
          return;
        }
        render(b,b===focusB?65:(b===drag?.b||b.hov)?28:2+i*2);
      });
    }
    sizes();populate();
    const resize=new ResizeObserver(sizes);
    resize.observe(stage);
    const intersection=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      cancelAnimationFrame(frame);
      if(visible)frame=requestAnimationFrame(loop);
    });
    intersection.observe(stage);
    dispose=()=>{
      visible=false;cancelAnimationFrame(frame);resize.disconnect();intersection.disconnect();
      controller.abort();clearTimeout(timer);closeBook();
    };
  }
  return {hero,sync,jacket,paging,flyToShelf,stop:()=>{dispose();results=[];}};
})();
