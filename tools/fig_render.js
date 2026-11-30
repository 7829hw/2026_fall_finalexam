// 그림 조각 렌더 검사: units/<uid>/figures/<fid>.html 을 실제 브라우저로 그려 그림마다 스크린숏과 자동 판정.
// usage: node tools/fig_render.js <unitdir> <출력 폴더> [fid ...] [--template page.html]
//   미리보기 페이지는 저장소 루트의 _preview_fig_<작업폴더>_<uid>_<해시>.html (assets 경로 때문, .gitignore 대상). 끝나면 지움(--keep이면 남김)
//   그림마다: <fid>-d-light.png(1280 밝게), <fid>-m-light.png(390 밝게), <fid>-m-dark.png(390 어둡게)
//   FAIL: 콘솔 오류, 390px 페이지 가로 넘침, 그림 크기 0, SVG 글자가 viewBox 밖으로 잘림, HTML 글자 잘림(overflow hidden),
//         다크 모드 글자 대비 3:1 미만
//   WARN: 그림 안 가로 스크롤(390px에서 폭이 넘쳐 스크롤됨), SVG 글자끼리 겹침
// 출력: 그림별 줄 + <출력 폴더>/fig_render.json, 마지막 줄 FIGRENDER: OK 또는 FIGRENDER: N failures (종료 코드 1)
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const argv = process.argv.slice(2);
  let tpl = 'mobileappprogramming_finalexam.html';
  const ti = argv.indexOf('--template'); if (ti >= 0) { tpl = argv[ti + 1]; argv.splice(ti, 2); }
  for (let k; (k = argv.indexOf('--keep')) >= 0;) argv.splice(k, 1);
  const [ud, out, ...want] = argv;
  const repo = path.resolve(__dirname, '..');
  const fd = path.join(ud, 'figures');
  const man = JSON.parse(fs.readFileSync(path.join(fd, 'manifest.json'), 'utf8'));
  const ids = man.figures.map(f => f.id).filter(id => (!want.length || want.includes(id)) && fs.existsSync(path.join(fd, id + '.html')));
  fs.mkdirSync(out, {recursive: true});
  const T = fs.readFileSync(path.join(repo, tpl), 'utf8');
  const css = ids.map(id => { const p = path.join(fd, id + '.css'); return fs.existsSync(p) ? `/* ${id} */\n` + fs.readFileSync(p, 'utf8') : ''; }).join('\n');
  let head = T.slice(0, T.indexOf('<body'));
  if (css) { const i = head.lastIndexOf('</style>'); head = head.slice(0, i) + '\n' + css + '\n' + head.slice(i); }
  const body = ids.map(id => `<section id="pv-${id}"><h3>${id}</h3>\n` + fs.readFileSync(path.join(fd, id + '.html'), 'utf8')
    .replace(/\{\{fig:([\w-]+)\}\}/g, '그림 0-0') + '\n</section>').join('\n');
  const wdName = path.basename(path.resolve(ud, '..', '..')), uid = path.basename(path.resolve(ud));
  const tag = require('crypto').createHash('sha1').update(ids.join(',') + '|' + out + '|' + process.pid).digest('hex').slice(0, 8);
  const pv = path.join(repo, `_preview_fig_${wdName}_${uid}_${tag}.html`);  // 같은 단위의 묶음이 동시에 렌더해도 서로 덮어쓰지 않음
  fs.writeFileSync(pv, head + `<body data-page="figpreview"><div class="wrap"><main>\n${body}\n</main></div><script src="assets/common.js"></script></body></html>`);
  const R = {page: pv, figures: {}, fail: []};
  const b = await chromium.launch();
  for (const [w, h, dark, tag] of [[1280, 900, false, 'd-light'], [390, 844, false, 'm-light'], [390, 844, true, 'm-dark']]) {
    const ctx = await b.newContext({viewport: {width: w, height: h}, colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce'});
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto('file://' + pv); await p.waitForTimeout(500);
    if (dark) await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await p.waitForTimeout(100);
    if (errs.length) R.fail.push(`${tag} 콘솔 오류 ${errs.slice(0, 3).join(' | ')}`);
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    if (w === 390 && sw > 390) R.fail.push(`${tag} 페이지 가로 넘침 scrollWidth=${sw}`);
    for (const id of ids) {
      const r = await p.evaluate((id) => {
        const lum = c => { const m = (c.match(/[\d.]+/g) || [0, 0, 0]).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
        const fig = document.querySelector(`figure[data-fig="${id}"]`); if (!fig) return {missing: true};
        const fb = fig.getBoundingClientRect(), res = {w: Math.round(fb.width), h: Math.round(fb.height), fail: [], warn: []};
        if (fb.width < 2 || fb.height < 2) res.fail.push('그림 크기 0');
        if (fb.right > window.innerWidth + 1) res.fail.push(`그림이 화면 밖으로 넘침 right=${Math.round(fb.right)}`);
        const sc = [fig, ...fig.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(e).overflowX));
        if (sc.length) res.warn.push('그림 안 가로 스크롤 ' + sc.map(e => e.tagName.toLowerCase() + '.' + (e.className.baseVal ?? e.className)).slice(0, 2).join(','));
        fig.querySelectorAll('*').forEach(e => {
          if (e.closest('svg')) return;
          const cs = getComputedStyle(e);
          if ((cs.overflow === 'hidden' || cs.textOverflow === 'ellipsis') && e.scrollWidth > e.clientWidth + 2 && e.textContent.trim() && e.children.length === 0)
            res.fail.push('글자 잘림: ' + e.textContent.trim().slice(0, 20));
        });
        fig.querySelectorAll('svg').forEach((s, si) => {
          const sb = s.getBoundingClientRect(); const ts = [...s.querySelectorAll('text')].filter(t => t.textContent.trim());
          const rects = ts.map(t => ({t, r: t.getBoundingClientRect()}));
          for (const {t, r} of rects) {
            if (r.width && (r.left < sb.left - 1 || r.right > sb.right + 1 || r.top < sb.top - 1 || r.bottom > sb.bottom + 1)) res.fail.push(`SVG#${si} 글자가 viewBox 밖으로 잘림: ${t.textContent.trim().slice(0, 20)}`);
          }
          for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i].r, c = rects[j].r;
            const ix = Math.max(0, Math.min(a.right, c.right) - Math.max(a.left, c.left)), iy = Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top));
            const sm = Math.min(a.width * a.height, c.width * c.height);
            if (sm > 0 && ix * iy > 0.25 * sm && rects[i].t.parentNode !== rects[j].t) res.warn.push(`SVG#${si} 글자 겹침: "${rects[i].t.textContent.trim().slice(0, 12)}" / "${rects[j].t.textContent.trim().slice(0, 12)}"`);
          }
        });
        // 대비: 글자가 있는 요소의 색과 가장 가까운 불투명 배경(없으면 그림 배경)
        const bgOf = e => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; } return getComputedStyle(document.body).backgroundColor; };
        const low = [];
        fig.querySelectorAll('*').forEach(e => {
          if (e.closest('svg') || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return;
          const L1 = lum(getComputedStyle(e).color), L2 = lum(bgOf(e)); const cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
          if (cr < 3) low.push(`${e.textContent.trim().slice(0, 14)}(${cr.toFixed(1)})`);
        });
        fig.querySelectorAll('svg text').forEach(e => {
          const fill = getComputedStyle(e).fill; if (!/rgb/.test(fill)) return;
          // SVG 글자 뒤 도형 판정은 어려우므로 그림 배경 기준으로만
          const L1 = lum(fill), L2 = lum(bgOf(fig)); const cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
          if (cr < 1.6) low.push(`svg:${e.textContent.trim().slice(0, 14)}(${cr.toFixed(1)})`);
        });
        if (low.length) res.lowContrast = low.slice(0, 6);
        return res;
      }, id);
      const F = R.figures[id] = R.figures[id] || {fail: [], warn: [], shots: []};
      if (r.missing) { F.fail.push(`${tag} figure[data-fig] 없음`); continue; }
      r.fail.forEach(x => F.fail.push(`${tag} ${x}`)); r.warn.forEach(x => F.warn.push(`${tag} ${x}`));
      if (r.lowContrast) (dark ? F.fail : F.warn).push(`${tag} 글자 대비 낮음 ${r.lowContrast.join(', ')}`);
      F[tag] = {w: r.w, h: r.h};
      const el = await p.$(`figure[data-fig="${id}"]`);
      try { await el.scrollIntoViewIfNeeded(); const f = path.join(out, `${id}-${tag}.png`); await el.screenshot({path: f}); F.shots.push(f); }
      catch (e) { F.fail.push(`${tag} 스크린숏 실패`); }
    }
    await ctx.close();
  }
  await b.close();
  if (!process.argv.includes('--keep')) { try { fs.unlinkSync(pv); } catch (e) {} }
  let n = R.fail.length;
  for (const id of ids) {
    const F = R.figures[id]; n += F.fail.length;
    console.log(`${F.fail.length ? 'FAIL' : 'OK  '} ${id}${F.fail.length ? ' :: ' + F.fail.join(' / ') : ''}${F.warn.length ? ' | WARN ' + F.warn.join(' / ') : ''}`);
  }
  R.fail.forEach(x => console.log('FAIL page', x));
  fs.writeFileSync(path.join(out, 'fig_render.json'), JSON.stringify(R, null, 1));
  console.log(`shots: ${out}/<fid>-{d-light,m-light,m-dark}.png`);
  console.log(n ? `FIGRENDER: ${n} failures` : `FIGRENDER: OK (${ids.length} figures)`);
  process.exit(n ? 1 : 0);
})();
