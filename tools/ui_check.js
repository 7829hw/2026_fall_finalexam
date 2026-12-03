// 동작 확인: render_check.js가 보지 않는 상호작용과 그림을 실제 브라우저로 검사.
// usage: node tools/ui_check.js <저장소 안 page.html 절대경로> <출력 폴더> [--figs]
//   콘솔 오류(데스크톱·모바일·다크) / 390px 가로 넘침 요소 목록 / 다크 모드 배경·글자 대비 /
//   빈칸 모드(켜기 → .k 가려짐 → 누르면 보임 → 끄기) / 정답 모두 펼치기·접기, 답 모두 펼치기 버튼 /
//   목차·hero·본문 #링크 대상과 실제 이동 / SVG·figure 크기 0 또는 화면 밖 넘침
//   --figs: figure마다 스크린숏(모바일 다크) → <출력 폴더>/figs/*.png (PIL로 모아 보기용)
// 출력: 항목별 줄 + <출력 폴더>/ui_check.json, 마지막 줄 UI: OK 또는 UI: N failures (종료 코드 1)
const {chromium} = require('playwright');
const fs = require('fs');
(async () => {
  const [page, out] = process.argv.slice(2);
  const figs = process.argv.includes('--figs');
  fs.mkdirSync(out, {recursive: true});
  const R = {fail: [], info: {}};
  const fail = (m) => { R.fail.push(m); console.log('FAIL', m); };
  const b = await chromium.launch();
  const open = async (w, h, dark) => {
    const ctx = await b.newContext({viewport: {width: w, height: h}, colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce'});
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto('file://' + page); await p.waitForTimeout(600);
    if (dark) await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    return {p, ctx, errs};
  };

  // 1) desktop light: interactions
  {
    const {p, ctx, errs} = await open(1280, 900, false);
    const st = await p.evaluate(() => ({k: document.querySelectorAll('.k').length, q: document.querySelectorAll('details.q').length,
      sections: [...document.querySelectorAll('main section[id]')].map(s => s.id)}));
    R.info.counts = st; console.log('counts', JSON.stringify(st));
    // blank mode
    if (await p.$('#blankBtn')) {
      await p.click('#blankBtn'); await p.waitForTimeout(100);
      const r = await p.evaluate(() => {
        const k = document.querySelector('main .k'); if (!k) return {none: true};
        const on = document.body.classList.contains('blank'), c1 = getComputedStyle(k).color;
        k.click(); const shown = k.classList.contains('show'), c2 = getComputedStyle(k).color;
        k.click(); const hidden = !k.classList.contains('show');
        return {on, hiddenColor: c1, shownColor: c2, shown, hidden, pressed: document.getElementById('blankBtn').getAttribute('aria-pressed')};
      });
      R.info.blank = r; console.log('blank', JSON.stringify(r));
      if (!r.none && !(r.on && /rgba\(0, 0, 0, 0\)|transparent/.test(r.hiddenColor) && r.shown && r.hidden && r.pressed === 'true')) fail('빈칸 모드 동작 이상 ' + JSON.stringify(r));
      await p.click('#blankBtn'); await p.waitForTimeout(100);
      if (await p.evaluate(() => document.body.classList.contains('blank'))) fail('빈칸 모드가 꺼지지 않음');
    } else fail('#blankBtn 없음');
    // answers
    if (st.q) {
      await p.click('#answersBtn'); await p.waitForTimeout(100);
      const a1 = await p.evaluate(() => [...document.querySelectorAll('details.q')].every(d => d.open));
      const vis = await p.evaluate(() => [...document.querySelectorAll('details.q .a')].filter(a => a.getBoundingClientRect().height === 0).length);
      await p.click('#answersBtn'); await p.waitForTimeout(100);
      const a2 = await p.evaluate(() => [...document.querySelectorAll('details.q')].every(d => !d.open));
      let a3 = true, a4 = true;
      if (await p.$('#openAll')) {
        await p.evaluate(() => document.getElementById('openAll').click()); a3 = await p.evaluate(() => [...document.querySelectorAll('details.q')].every(d => d.open));
        await p.evaluate(() => document.getElementById('closeAll').click()); a4 = await p.evaluate(() => [...document.querySelectorAll('details.q')].every(d => !d.open));
      }
      R.info.answers = {openAll: a1, hiddenAnswers: vis, closeAll: a2, qbarOpen: a3, qbarClose: a4}; console.log('answers', JSON.stringify(R.info.answers));
      if (!(a1 && a2 && a3 && a4) || vis) fail('정답 펼치기 동작 이상 ' + JSON.stringify(R.info.answers));
    }
    // anchors
    const links = await p.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href')).filter(h => h.length > 1));
    const uniq = [...new Set(links)]; const missing = [];
    for (const h of uniq) if (!(await p.$(`[id="${h.slice(1)}"]`))) missing.push(h);
    if (missing.length) fail('#링크 대상 없음 ' + missing.join(' '));
    // chapter links only: sub-heading links (ol.sub, built by common.js) stay folded except for the current chapter
    const navs = await p.evaluate(() => [...document.querySelectorAll('nav.nav > ol > li > a[href^="#"]')].map(a => a.getAttribute('href')));
    const subN = await p.evaluate(() => document.querySelectorAll('nav.nav ol.sub a[href^="#"]').length);
    const bad = [];
    for (const h of navs) {
      await p.click(`nav.nav a[href="${h}"]`); await p.waitForTimeout(400);
      const r = await p.evaluate(id => ({top: document.getElementById(id).getBoundingClientRect().top,
        atEnd: window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 2, hash: location.hash}), h.slice(1));
      if (r.top < -5 || (r.top > 220 && !r.atEnd) || r.hash !== h) bad.push(`${h}(top=${Math.round(r.top)},hash=${r.hash})`);
    }
    R.info.nav = {links: navs.length, sub: subN, anchors: uniq.length}; console.log('nav', navs.length, 'links,', subN, 'sub links, bad:', bad.join(' ') || 'none');
    if (bad.length) fail('목차 이동 후 대상 위치 이상 ' + bad.join(' '));
    // svg / figure sizes
    const sv = await p.evaluate(() => {
      const z = [];
      document.querySelectorAll('main svg, main figure').forEach((e, i) => {
        const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) z.push(e.tagName + '#' + i + ' ' + (e.closest('section') || {}).id);
      });
      return {n: document.querySelectorAll('main svg').length, f: document.querySelectorAll('main figure').length, zero: z};
    });
    R.info.svg = sv; console.log('svg', sv.n, 'figure', sv.f, 'zero-size', sv.zero.length);
    if (sv.zero.length) fail('크기 0인 SVG/figure ' + sv.zero.slice(0, 10).join(', '));
    if (errs.length) fail('콘솔 오류(데스크톱) ' + errs.slice(0, 5).join(' | '));
    await ctx.close();
  }
  // 2) mobile light + dark: overflow, dark mode
  for (const dark of [false, true]) {
    const {p, ctx, errs} = await open(390, 844, dark);
    const r = await p.evaluate(() => {
      const sw = document.documentElement.scrollWidth, off = [];
      const scrollable = e => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const o = getComputedStyle(x).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
      document.querySelectorAll('main *').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && b.right > 391 && !scrollable(e)) off.push(e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '') + ' in #' + ((e.closest('section') || {}).id || '?') + ' right=' + Math.round(b.right)); });
      const lum = c => { const m = c.match(/[\d.]+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
      const bs = getComputedStyle(document.body), ms = getComputedStyle(document.querySelector('main') || document.body);
      const fixedInk = [];
      document.querySelectorAll('main p, main li, main td, main figcaption, main summary').forEach(e => { if (fixedInk.length < 10) { const c = getComputedStyle(e).color; if (lum(c) < 0.25) fixedInk.push(e.tagName + ' ' + c + ' ' + (e.textContent || '').trim().slice(0, 20)); } });
      return {sw, off: off.slice(0, 20), offN: off.length, bg: bs.backgroundColor, bgL: lum(bs.backgroundColor), inkL: lum(ms.color), darkInk: fixedInk};
    });
    const tag = dark ? 'mobile-dark' : 'mobile';
    R.info[tag] = r; console.log(tag, 'scrollWidth', r.sw, 'overflow elems', r.offN, 'bgL', r.bgL.toFixed(2), 'inkL', r.inkL.toFixed(2));
    if (r.sw > 390) fail(`${tag} 가로 넘침 scrollWidth=${r.sw}`);
    if (r.offN) fail(`${tag} 390px 밖으로 나간 요소 ${r.offN}개: ` + r.off.slice(0, 8).join('; '));
    if (dark && !(r.bgL < 0.3 && r.inkL > 0.6)) fail('다크 모드 배경/글자색 이상 ' + JSON.stringify({bg: r.bg, bgL: r.bgL, inkL: r.inkL}));
    if (dark && r.darkInk.length) fail('다크 모드에서 어두운 글자(고정색 의심) ' + r.darkInk.join('; '));
    if (!dark && await p.$('.toc-fab')) {
      // phone 목차 sheet: open from the floating button, tap the last sub-heading, sheet closes and the page lands there
      const sh = await p.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        window.scrollTo(0, document.documentElement.scrollHeight / 3); await wait(300);
        const fab = document.querySelector('.toc-fab'); fab.click(); await wait(350);
        const sheet = document.getElementById('tocSheet'), opened = !sheet.hidden && document.documentElement.classList.contains('toc-lock');
        const a = [...sheet.querySelectorAll('li.open ol.sub a')].pop() || sheet.querySelector('a[href^="#"]');
        const id = a.getAttribute('href').slice(1); a.click();
        for (let i = 0; i < 40 && Math.abs(document.getElementById(id).getBoundingClientRect().top) > 220; i++) await wait(100);
        return {opened, closed: !document.documentElement.classList.contains('toc-lock'), id, top: Math.round(document.getElementById(id).getBoundingClientRect().top)};
      });
      R.info.sheet = sh; console.log('sheet', JSON.stringify(sh));
      if (!sh.opened || !sh.closed || sh.top < -5 || sh.top > 220) fail('휴대폰 목차 시트 동작 이상 ' + JSON.stringify(sh));
    }
    if (errs.length) fail(`콘솔 오류(${tag}) ` + errs.slice(0, 5).join(' | '));
    if (dark) {
      await p.screenshot({path: `${out}/ui_mobile_dark_top.png`});
      if (figs) {
        fs.mkdirSync(`${out}/figs`, {recursive: true});
        const fs_ = await p.$$('main figure');
        for (let i = 0; i < fs_.length; i++) { try { await fs_[i].scrollIntoViewIfNeeded(); await fs_[i].screenshot({path: `${out}/figs/fig_${String(i).padStart(3, '0')}.png`}); } catch (e) { fail('figure 스크린숏 실패 #' + i); } }
        console.log('figure screenshots', fs_.length);
      }
    }
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync(`${out}/ui_check.json`, JSON.stringify(R, null, 1));
  console.log(R.fail.length ? `UI: ${R.fail.length} failures` : 'UI: OK');
  process.exit(R.fail.length ? 1 : 0);
})();
