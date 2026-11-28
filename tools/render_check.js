// 렌더 확인: 콘솔 오류, 390px 가로 넘침, 섹션별 스크린숏(데스크톱 밝게 / 모바일 어둡게).
// usage: node tools/render_check.js <page.html 절대경로> <스크린숏 폴더>
const {chromium} = require('playwright');
(async () => {
  const [page, out] = process.argv.slice(2);
  const b = await chromium.launch();
  for (const [w, h, tag, dark] of [[1280, 900, 'd', false], [390, 844, 'm', false], [390, 844, 'md', true]]) {
    const p = await b.newPage({viewport: {width: w, height: h}});
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
    await p.goto('file://' + page); await p.waitForTimeout(700);
    if (dark) await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    console.log(tag, 'scrollWidth', sw, '(viewport', w + ')', errs.length ? errs : 'no errors');
    if (tag !== 'm') {
      const ids = await p.$$eval('main section[id]', s => s.map(x => x.id));
      for (const id of ids) {
        await p.evaluate(i => document.getElementById(i).scrollIntoView(), id); await p.waitForTimeout(200);
        await p.screenshot({path: `${out}/${tag}_${id}.png`});
      }
    }
    await p.close();
  }
  await b.close();
})();
