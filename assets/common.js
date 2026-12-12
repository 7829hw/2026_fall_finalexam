/* 기말고사 총정리 공통 동작: 테마, 빈칸 모드, 목차 이동, 답 펼치기 */
(function(){
  var root=document.documentElement;
  var bar=document.querySelector('.bar'),nav=document.querySelector('.nav');
  var store={
    get:function(k){try{return localStorage.getItem(k)}catch(e){return null}},
    set:function(k,v){try{localStorage.setItem(k,v)}catch(e){}}
  };

  /* ---- theme (shared across all pages) ---- */
  function isDark(){
    var cur=root.getAttribute('data-theme');
    return cur?cur==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  var tb=document.getElementById('themeBtn');
  if(tb)tb.addEventListener('click',function(){
    var next=isDark()?'light':'dark';
    root.setAttribute('data-theme',next);store.set('theme',next);
  });

  /* ---- figures: remember each diagram's drawing size so wide screens can enlarge it (see common.css) ---- */
  [].forEach.call(document.querySelectorAll('main svg[viewBox]'),function(s){
    if(s.closest('.icon,button'))return;
    var v=s.viewBox&&s.viewBox.baseVal;
    if(!v||v.width<150||v.height<=0)return;
    s.classList.add('fz');
    s.style.setProperty('--fig-w',v.width);s.style.setProperty('--fig-h',v.height);
  });

  /* ---- quiz: open / close all ---- */
  /* button text: long label on wide screens, short one on phones (see .toggle .l/.s) */
  function label(b,long,short){b.innerHTML='<span class="l">'+long+'</span><span class="s">'+short+'</span>'}
  var qs=[].slice.call(document.querySelectorAll('details.q'));
  var ab=document.getElementById('answersBtn');
  function allOpen(){return qs.length>0&&qs.every(function(d){return d.open})}
  /* header toggle shows what the next click does: open all until every answer is open, then close all */
  function syncAnswers(){
    if(!ab)return;
    var on=allOpen();
    ab.setAttribute('aria-pressed',on?'true':'false');
    label(ab,on?'정답 모두 접기':'정답 모두 펼치기','정답');
  }
  function setAll(open){qs.forEach(function(d){d.open=open});syncAnswers()}
  var oa=document.getElementById('openAll'),ca=document.getElementById('closeAll');
  if(oa)oa.addEventListener('click',function(){setAll(true)});
  if(ca)ca.addEventListener('click',function(){setAll(false)});
  if(ab){
    if(!qs.length)ab.hidden=true;
    ab.addEventListener('click',function(){setAll(!allOpen())});
    document.addEventListener('toggle',function(e){if(e.target.matches&&e.target.matches('details.q'))syncAnswers()},true);
    syncAnswers();
  }
  window.addEventListener('beforeprint',function(){setAll(true)});

  if(!bar)return;
  // Match anchor offsets to the actual header height when a title wraps.
  if(nav&&window.ResizeObserver){
    new ResizeObserver(function(){
      root.style.setProperty('--header-height',bar.offsetHeight+'px');
    }).observe(bar);
  }

  /* a mouse click focuses the button; drop that focus so nothing in the bar looks "active" */
  bar.addEventListener('click',function(e){
    var b=e.target.closest('button');
    if(b&&e.detail>0)b.blur();
  });

  function jumpTo(t,smooth){
    var pad=parseFloat(getComputedStyle(root).scrollPaddingTop)||0;
    window.scrollTo({top:Math.max(0,t.getBoundingClientRect().top+window.scrollY-pad),behavior:smooth?'smooth':'auto'});
  }

  /* ---- blank mode (remembered per page) ---- */
  var btn=document.getElementById('blankBtn');
  var blankKey='blankMode:'+(document.body.getAttribute('data-page')||location.pathname);
  function setBlank(on){
    document.body.classList.toggle('blank',on);
    btn.setAttribute('aria-pressed',on?'true':'false');

    document.querySelectorAll('.k').forEach(function(k){
      k.classList.remove('show');
      if(on){k.setAttribute('tabindex','0');k.setAttribute('role','button');}
      else{k.removeAttribute('tabindex');k.removeAttribute('role');}
    });
    store.set(blankKey,on?'1':'0');
  }
  if(btn){
    btn.addEventListener('click',function(){setBlank(!document.body.classList.contains('blank'))});
    document.addEventListener('click',function(e){
      var k=e.target.closest('.k');
      if(k&&document.body.classList.contains('blank'))k.classList.toggle('show');
    });
    document.addEventListener('keydown',function(e){
      if((e.key==='Enter'||e.key===' ')&&e.target.classList&&e.target.classList.contains('k')&&document.body.classList.contains('blank')){e.preventDefault();e.target.classList.toggle('show');}
    });
    if(store.get(blankKey)==='1')setBlank(true);
  }

  /* ---- in-page links (목차, hero 링크) ---- */
  document.addEventListener('click',function(e){
    var a=e.target.closest('a[href^="#"]');
    if(!a||a.getAttribute('href').length<2)return;
    var t=document.getElementById(a.getAttribute('href').slice(1));
    if(!t)return;
    e.preventDefault();
    jumpTo(t,!matchMedia('(prefers-reduced-motion: reduce)').matches);
    if(history.replaceState)history.replaceState(null,'','#'+t.id);
  });

  /* ---- nav: sub-headings (h3) of each chapter, current chapter opens on its own ---- */
  var items=[],cur=-1,curSub=-1;
  if(nav){
    [].forEach.call(nav.querySelectorAll(':scope > ol > li'),function(li){
      var a=li.querySelector(':scope > a[href^="#"]');if(!a)return;
      var sec=document.getElementById(a.getAttribute('href').slice(1)),it={li:li,a:a,sec:sec,subs:[]};
      items.push(it);
      // Keep the original label for mobile chips and the cloned bottom sheet.
      var title=a.firstChild,small=a.querySelector('small');
      var part=title&&title.nodeType===3&&title.data.match(/^(\d+(?:장|주차|\.\d+))(\s+.*)?$/);
      if(part&&small){
        var number=document.createElement('span');
        number.className='chapter-number';number.textContent=part[1];
        title.before(number);title.data=part[2]||'';
        a.classList.add(part[2]?'with-note':'with-title');
      }
      if(!sec)return;
      var hs=[].filter.call(sec.querySelectorAll('h3'),function(h){return !h.closest('details')});
      if(!hs.length)return;
      var ol=document.createElement('ol');ol.className='sub';var prev=null;
      hs.forEach(function(h,i){
        if(!h.id){var id=sec.id+'-'+(i+1),n=1;while(document.getElementById(id))id=sec.id+'-'+(i+1)+'-'+(++n);h.id=id;}
        var t=h.textContent.replace(/\s+/g,' ').trim(),m=t.match(/^(\d+(?:[-.]\d+)*)\s+(.+)$/);
        var sa=document.createElement('a');sa.href='#'+h.id;
        if(m){var sn=document.createElement('span');sn.className='sn';sn.textContent=m[1];sa.appendChild(sn);sa.appendChild(document.createTextNode(m[2]));}
        else sa.textContent=t;
        var sl=document.createElement('li');
        /* the unit number shows once, above the first heading of each run (16-6, 16-6, 16-7 -> 16-6 ... 16-7) */
        if(m&&m[1]!==prev)sl.className='g';prev=m?m[1]:null;sl.appendChild(sa);ol.appendChild(sl);
        it.subs.push({a:sa,h:h,t:t});
      });
      li.appendChild(ol);li.classList.add('has-sub');
    });
  }

  /* keep the active link visible inside a scrolling list (side nav or sheet), without moving the page */
  function reveal(box,el){
    if(!box||!el||box.scrollHeight<=box.clientHeight)return;
    var rb=box.getBoundingClientRect(),re=el.getBoundingClientRect();
    if(re.top<rb.top+24||re.bottom>rb.bottom-24)box.scrollTop+=re.top-rb.top-box.clientHeight/3;
  }

  /* ---- phone: floating 목차 button + bottom sheet with chapters and sub-headings ---- */
  var mq=matchMedia('(max-width:900px), (max-height:520px) and (max-width:1100px)');
  var fab=null,sheet=null,scrim=null,sheetItems=[],sheetOpen=false,closeT=0;
  function setSheetOpen(si,on){si.li.classList.toggle('open',on);if(si.tw)si.tw.setAttribute('aria-expanded',on?'true':'false')}
  if(items.length){
    var ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>';
    fab=document.createElement('button');fab.type='button';fab.className='toc-fab';
    fab.setAttribute('aria-haspopup','dialog');fab.setAttribute('aria-controls','tocSheet');
    fab.setAttribute('aria-label','목차');fab.title='목차';fab.innerHTML=ICON;
    scrim=document.createElement('div');scrim.className='toc-scrim';scrim.hidden=true;
    sheet=document.createElement('div');sheet.className='toc-sheet';sheet.id='tocSheet';sheet.hidden=true;
    sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-labelledby','tocTitle');sheet.tabIndex=-1;
    sheet.innerHTML='<div class="toc-grip" aria-hidden="true"></div><div class="toc-head"><strong id="tocTitle">목차</strong>'+
      '<button type="button" class="toc-x" aria-label="목차 닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="toc-body"><ol></ol></div>';
    var list=sheet.querySelector('ol'),body=sheet.querySelector('.toc-body');
    items.forEach(function(it){
      var li=document.createElement('li'),row=document.createElement('div');row.className='row';
      var a=it.a.cloneNode(true);row.appendChild(a);li.appendChild(row);
      var si={li:li,a:a,subs:[]};
      if(it.subs.length){
        var tw=document.createElement('button');tw.type='button';tw.className='tw';
        tw.setAttribute('aria-label',it.a.textContent.replace(/\s+/g,' ').trim()+' 소제목 펼치기');tw.setAttribute('aria-expanded','false');
        tw.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
        tw.addEventListener('click',function(){setSheetOpen(si,!si.li.classList.contains('open'))});
        row.appendChild(tw);si.tw=tw;
        var ol=it.li.querySelector('ol.sub').cloneNode(true);li.appendChild(ol);
        si.subs=[].slice.call(ol.querySelectorAll('a'));
      }
      sheetItems.push(si);list.appendChild(li);
    });
    document.body.appendChild(scrim);document.body.appendChild(sheet);document.body.appendChild(fab);

    var reduce=function(){return matchMedia('(prefers-reduced-motion: reduce)').matches};
    var openSheet=function(){
      if(sheetOpen)return;sheetOpen=true;clearTimeout(closeT);
      sheetItems.forEach(function(si,i){
        setSheetOpen(si,i===cur);
        si.a.classList.toggle('on',i===cur);
        si.subs.forEach(function(a,j){a.classList.toggle('on',i===cur&&j===curSub)});
      });
      scrim.hidden=sheet.hidden=false;sheet.style.transform='';
      root.classList.add('toc-lock');fab.setAttribute('aria-expanded','true');
      void sheet.offsetHeight;scrim.classList.add('in');sheet.classList.add('in');
      var si=sheetItems[cur];reveal(body,si&&(si.subs[curSub]||si.a));
      sheet.focus({preventScroll:true});
    };
    var closeSheet=function(refocus){
      if(!sheetOpen)return;sheetOpen=false;
      scrim.classList.remove('in');sheet.classList.remove('in');sheet.style.transform='';
      root.classList.remove('toc-lock');fab.setAttribute('aria-expanded','false');
      closeT=setTimeout(function(){scrim.hidden=sheet.hidden=true},reduce()?0:260);
      if(refocus)fab.focus({preventScroll:true});
    };
    fab.setAttribute('aria-expanded','false');
    fab.addEventListener('click',openSheet);
    scrim.addEventListener('click',function(){closeSheet(true)});
    sheet.querySelector('.toc-x').addEventListener('click',function(){closeSheet(true)});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&sheetOpen)closeSheet(true)});
    /* a link in the sheet: close first (unlocks page scroll), then the shared link handler below jumps */
    sheet.addEventListener('click',function(e){if(e.target.closest('a[href^="#"]'))closeSheet(false)});
    /* drag the handle / title down to dismiss */
    var dragY=null,dy=0,head=sheet.querySelector('.toc-head'),grip=sheet.querySelector('.toc-grip');
    [head,grip].forEach(function(el){
      el.addEventListener('touchstart',function(e){dragY=e.touches[0].clientY;dy=0;sheet.style.transition='none'},{passive:true});
    });
    sheet.addEventListener('touchmove',function(e){
      if(dragY===null)return;dy=Math.max(0,e.touches[0].clientY-dragY);sheet.style.transform='translateY('+dy+'px)';
    },{passive:true});
    sheet.addEventListener('touchend',function(){
      if(dragY===null)return;dragY=null;sheet.style.transition='';
      if(dy>80)closeSheet(true);else sheet.style.transform='';
    });
    mq.addEventListener&&mq.addEventListener('change',function(){if(!mq.matches)closeSheet(false)});
    /* hide the button while the chip bar at the top of the page is on screen */
    if('IntersectionObserver' in window){
      new IntersectionObserver(function(es){fab.classList.toggle('away',es[0].isIntersecting)}).observe(nav);
    }
  }
  /* ---- highlight the current chapter and sub-heading in the nav ---- */
  if(items.length){
    var navOl=nav.querySelector('ol'),ticking=false;
    var mark=function(){
      ticking=false;
      var pad=parseFloat(getComputedStyle(root).scrollPaddingTop)||0,line=pad+40,c=0,sIdx=-1;
      items.forEach(function(it,i){if(it.sec&&it.sec.getBoundingClientRect().top<=line)c=i});
      var subs=items[c].subs;
      for(var j=0;j<subs.length;j++){if(subs[j].h.getBoundingClientRect().top<=line)sIdx=j;else break;}
      if(c===cur&&sIdx===curSub)return;
      var chChanged=c!==cur;cur=c;curSub=sIdx;
      items.forEach(function(it,i){
        it.a.classList.toggle('on',i===c);it.li.classList.toggle('open',i===c);
        it.subs.forEach(function(s,k){s.a.classList.toggle('on',i===c&&k===sIdx)});
      });
      var act=subs[sIdx]?subs[sIdx].a:items[c].a;
      var previous=nav.querySelector('[aria-current]');
      if(previous)previous.removeAttribute('aria-current');
      act.setAttribute('aria-current','location');
      if(mq.matches){
        /* phone chip bar: centre the current chapter chip */
        if(chChanged&&navOl&&navOl.scrollWidth>navOl.clientWidth){
          var ra=items[c].a.getBoundingClientRect(),ro=navOl.getBoundingClientRect();
          navOl.scrollTo({left:navOl.scrollLeft+(ra.left-ro.left)-navOl.clientWidth/2+ra.width/2,behavior:'auto'});
        }
      }else reveal(nav,chChanged&&sIdx<0?items[c].a:act);
    };
    var onScroll=function(){if(!ticking){ticking=true;requestAnimationFrame(mark)}};
    window.addEventListener('scroll',onScroll,{passive:true});
    window.addEventListener('resize',function(){cur=-1;onScroll()});
    mark();
  }
  var h=location.hash.slice(1);
  if(h){var t=document.getElementById(h);if(t)setTimeout(function(){jumpTo(t,false)},50);}
})();
