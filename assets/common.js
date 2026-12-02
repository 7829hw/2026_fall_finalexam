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
    label(btn,on?'빈칸 모드 켜짐':'빈칸 모드','빈칸');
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

  /* ---- highlight the current section in the nav ---- */
  if(nav){
    var links=[].slice.call(nav.querySelectorAll('a[href^="#"]'));
    var secs=links.map(function(a){return document.getElementById(a.getAttribute('href').slice(1))});
    var last=-1;
    var mark=function(){
      var y=window.scrollY+(parseFloat(getComputedStyle(root).scrollPaddingTop)||0)+40,cur=0;
      secs.forEach(function(s,i){if(s&&s.offsetTop<=y)cur=i});
      links.forEach(function(a,i){a.classList.toggle('on',i===cur)});
      if(cur!==last){last=cur;var ol=nav.querySelector('ol'),a=links[cur];
        if(ol&&a&&ol.scrollWidth>ol.clientWidth){var ra=a.getBoundingClientRect(),ro=ol.getBoundingClientRect();var l=ol.scrollLeft+(ra.left-ro.left)-ol.clientWidth/2+ra.width/2;ol.scrollTo({left:l,behavior:'auto'});}}
    };
    window.addEventListener('scroll',mark,{passive:true});mark();
  }
  var h=location.hash.slice(1);
  if(h){var t=document.getElementById(h);if(t)setTimeout(function(){jumpTo(t,false)},50);}
})();
