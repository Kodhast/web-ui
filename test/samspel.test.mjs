// Prov för delarna tillsammans och avbrutna: nästlade gester, avbrutna drag, vridet fönster och värden satta i
// annan ordning. Hittade i granskningen av hela biblioteket (3.17.1).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gallery = pathToFileURL(join(root, 'gallery', 'index.html')).href;
let browser;
let page;

before(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  page = await browser.newPage({ viewport: { width: 440, height: 900 }, hasTouch: true });
  await page.goto(`${gallery}?tema=ljust`);
  await page.evaluate(() => {
    window.events = [];
    for (const type of ['kh-swipe', 'kh-refresh', 'kh-select', 'kh-favorite']) {
      window.addEventListener(type, (e) => window.events.push(`${type}:${e.target.id}${e.detail?.value !== undefined ? `:${e.detail.value}` : ''}`), true);
    }
    /** Ett finger från [x, y] genom [points] på [selector]; slut med [end]; vila (ms) före släppet. */
    window.finger = async (selector, [x, y], points, { end = 'touchend', rest = 0 } = {}) => {
      const target = document.querySelector(selector);
      const fire = (type, cx, cy) => {
        const touch = new Touch({ identifier: 1, target, clientX: cx, clientY: cy });
        const lifted = type === 'touchend' || type === 'touchcancel';
        const event = new TouchEvent(type, { bubbles: true, cancelable: true, touches: lifted ? [] : [touch], changedTouches: [touch] });
        target.dispatchEvent(event);
        return event.defaultPrevented;
      };
      fire('touchstart', x, y);
      let prevented = false;
      for (const [px, py] of points) prevented = fire('touchmove', px, py) || prevented;
      if (rest) await new Promise((done) => setTimeout(done, rest));
      fire(end, ...points.at(-1));
      return prevented;
    };
  });
});
after(async () => { await browser?.close(); });

const show = async (html) => {
  await page.setViewportSize({ width: 440, height: 900 });
  await page.evaluate((html) => { document.body.innerHTML = html; window.events.length = 0; scrollTo(0, 0); }, html);
};
const finger = (...args) => page.evaluate((args) => window.finger(...args), args);
const events = () => page.evaluate(() => window.events.splice(0));
const frames = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const css = (selector, prop, pseudo = null) => page.evaluate(({ selector, prop, pseudo }) => getComputedStyle(document.querySelector(selector), pseudo).getPropertyValue(prop), { selector, prop, pseudo });

const ROW = '<div class="kh-row"><div class="kh-row__text">Rad</div></div>';
const down = (x, y, by) => Array.from({ length: 10 }, (_, i) => [x, y + (by * (i + 1)) / 10]);
const left = (x, y, by) => Array.from({ length: 10 }, (_, i) => [x - (by * (i + 1)) / 10, y]);

test('dra ned: ett drag mest i sidled lämnas åt innehållet', async () => {
  await show(`<kh-refresh id="k"><div id="i" style="block-size: 300px"></div></kh-refresh>`);
  const points = Array.from({ length: 10 }, (_, i) => [300 - 20 * (i + 1), 100 + 2 * (i + 1)]);
  assert.equal(await finger('#i', [300, 100], points), false, 'rullningen i sidled stoppas inte');
  assert.equal(await page.evaluate(() => document.getElementById('k').dataset.state ?? null), null);
});

test('dra ned: en rullad lista eller en öppen dialog inne i sidan startar ingen dragning', async () => {
  await show(`<kh-refresh id="k"><div id="l" style="block-size: 200px; overflow-y: auto"><div id="i" style="block-size: 900px"></div></div><dialog id="d"><p id="p">Text</p></dialog></kh-refresh>`);
  await page.evaluate(() => { document.getElementById('l').scrollTop = 100; });
  assert.equal(await finger('#i', [200, 100], down(200, 100, 200)), false);
  await page.evaluate(() => document.getElementById('d').showModal());
  assert.equal(await finger('#p', [200, 100], down(200, 100, 200)), false);
  assert.deepEqual(await events(), []);
  await page.evaluate(() => { document.getElementById('d').close(); document.getElementById('l').scrollTop = 0; });
  await finger('#i', [200, 100], down(200, 100, 200));
  assert.deepEqual(await events(), ['kh-refresh:k'], 'listan högst upp: dragningen gäller');
});

test('avbrutna gester (touchcancel) meddelar varken kh-refresh eller kh-swipe', async () => {
  await show(`<kh-refresh id="k"><kh-swipe id="s">${ROW}</kh-swipe></kh-refresh>`);
  await finger('#k', [200, 100], down(200, 100, 200), { end: 'touchcancel' });
  await finger('#s .kh-row', [400, 20], left(400, 20, 250), { end: 'touchcancel' });
  assert.deepEqual(await events(), []);
  assert.equal(await page.evaluate(() => document.getElementById('k').dataset.state ?? null), null);
  assert.equal(await page.evaluate(() => document.getElementById('s').style.getPropertyValue('--kh-swipe-offset')), '0px');
});

test('svep: ett kort drag som stannat innan släppet är inte snabbt', async () => {
  await show(`<kh-swipe id="s">${ROW}</kh-swipe>`);
  await finger('.kh-row', [300, 20], left(300, 20, 60), { rest: 150 });
  assert.deepEqual(await events(), []);
  await finger('.kh-row', [300, 20], left(300, 20, 60));
  assert.deepEqual(await events(), ['kh-swipe:s']);
});

test('svep: draget tillbaka till start lämnar inget läge kvar', async () => {
  await show(`<kh-swipe id="s">${ROW}</kh-swipe>`);
  await finger('.kh-row', [400, 20], [...left(400, 20, 250), [400, 20]]);
  assert.equal(await page.evaluate(() => document.getElementById('s').dataset.state ?? null), null);
  assert.deepEqual(await events(), []);
});

test('svep: en inre rad sveps själv, och den yttres läge, ton och ikon gäller inte den inre', async () => {
  await show(`<kh-swipe id="o" tone="hide"><div>${ROW}<kh-swipe id="i" class="kh-swipe--in-foldout"><div class="kh-row" id="r">Inre</div></kh-swipe></div></kh-swipe>`);
  await finger('#r', [300, 90], left(300, 90, 250));
  assert.deepEqual(await events(), ['kh-swipe:i']);
  await page.waitForFunction(() => !document.getElementById('i').dataset.state); // raden har glidit tillbaka
  await page.evaluate(() => { const o = document.getElementById('o'); o.dataset.state = 'dragging'; o.style.setProperty('--kh-swipe-offset', '-50px'); delete document.getElementById('i').dataset.state; document.getElementById('i').style.removeProperty('--kh-swipe-offset'); });
  assert.equal(await css('#i > .kh-swipe__background', 'display'), 'none');
  assert.equal(await css('#i > .kh-row', 'transform'), 'matrix(1, 0, 0, 1, 0, 0)');
  assert.notEqual(await css('#i > .kh-swipe__background', 'background-color'), await css('#o > .kh-swipe__background', 'background-color'));
  assert.notEqual(await css('#i > .kh-swipe__background', 'mask-image', '::before'), await css('#o > .kh-swipe__background', 'mask-image', '::before'));
});

test('ramen: när fönstret passerar 840 följer sidhuvudet och dra-ned den som rullar', async () => {
  await show(`<div class="kh-frame"><kh-header id="h"><h1 class="kh-header__title"><span>Rubrik</span></h1></kh-header><kh-refresh id="k"><div id="i" style="block-size: 4000px"></div></kh-refresh></div>`);
  await frames();
  await page.setViewportSize({ width: 915, height: 900 });
  await frames();
  await page.evaluate(() => { document.querySelector('.kh-frame').scrollTop = 1000; });
  await frames();
  assert.equal(await page.evaluate(() => document.getElementById('h').collapsedFraction), 1);
  assert.equal(await page.evaluate(() => document.getElementById('h').style.getPropertyValue('--kh-header-height')), '64px');
  assert.equal(await finger('#i', [400, 300], down(400, 300, 200)), false, 'mitt i listan är det rullning');
  assert.deepEqual(await events(), []);
});

test('sidhuvud: --kh-page-max i rem eller calc() ger samma spalt som i px', async () => {
  const starts = [];
  for (const max of ['1200px', '75rem', 'calc(1000px + 200px)']) {
    await show(`<div style="--kh-page-max: ${max}"><kh-header id="h"><h1 class="kh-header__title"><span>Rubrik</span></h1></kh-header></div>`);
    await page.setViewportSize({ width: 1400, height: 900 });
    await frames();
    starts.push(await page.evaluate(() => document.getElementById('h').style.getPropertyValue('--kh-header-title-x')));
  }
  assert.deepEqual(starts, ['100px', '100px', '100px']);
});

test('sidhuvud: versionen flyttar sig när namnet ändras efteråt', async () => {
  await show(`<kh-header><span class="kh-header__name">A</span><span class="kh-header__version">1.0</span><h1 class="kh-header__title"><span>Rubrik</span></h1></kh-header>`);
  await frames();
  await page.evaluate(() => { document.querySelector('.kh-header__name').textContent = 'Veckans långa mat'; });
  await frames();
  const [name, version] = await page.evaluate(() => ['name', 'version'].map((part) => document.querySelector(`.kh-header__${part}`).getBoundingClientRect().toJSON()));
  assert.ok(version.left >= name.right, `${version.left} >= ${name.right}`);
});

test('segmentval: ett tomt värde meddelas som tomt, inte som texten', async () => {
  await show('<kh-segmented id="g"><button value="a" aria-checked="true">A</button><button value="" aria-checked="false">Alla</button><button data-value="" aria-checked="false">Inga</button><button aria-checked="false">Text</button></kh-segmented>');
  for (const n of [2, 3, 4]) await page.evaluate((n) => document.querySelector(`#g > :nth-child(${n})`).click(), n);
  assert.deepEqual(await events(), ['kh-select:g:', 'kh-select:g:', 'kh-select:g:Text']);
});

test('röstknappen: en delad meny gäller knappen som öppnade den, också när appen stoppar klicket', async () => {
  const vote = (id) => `<button class="kh-icon-btn kh-vote" id="${id}" popovertarget="m" data-vote=""><svg><use href="#vote-none"/></svg></button>`;
  await show(`${vote('a')}<span id="stopp">${vote('b')}</span><div class="kh-menu kh-menu--icons" id="m" popover><button class="kh-menu__item kh-vote__choice" data-vote="up">Ja</button></div>`);
  await page.evaluate(() => document.getElementById('stopp').addEventListener('click', (e) => e.stopPropagation()));
  await page.evaluate(() => document.getElementById('b').click());
  assert.deepEqual(await page.evaluate(() => ['a', 'b'].map((id) => document.getElementById(id).getAttribute('aria-expanded'))), [null, 'true']);
  await page.evaluate(() => document.querySelector('.kh-vote__choice').click());
  assert.deepEqual(await page.evaluate(() => ['a', 'b'].map((id) => document.getElementById(id).dataset.vote)), ['', 'up']);
});

test('röstknappen: ritas knappen om medan menyn är öppen hamnar rösten aldrig på en annan rad', async () => {
  const vote = (id) => `<button class="kh-icon-btn kh-vote" id="${id}" popovertarget="m" data-vote=""></button>`;
  const menu = '<div class="kh-menu kh-menu--icons" id="m" popover><button class="kh-menu__item kh-vote__choice" data-vote="up">Ja</button></div>';
  const redrawAndVote = (id) => page.evaluate((id) => {
    const button = document.getElementById(id);
    button.click();
    button.replaceWith(button.cloneNode(true));
    document.querySelector('.kh-vote__choice').click();
    return [...document.querySelectorAll('.kh-vote')].map((b) => b.dataset.vote);
  }, id);
  await show(vote('a') + vote('b') + menu);
  assert.deepEqual(await redrawAndVote('b'), ['', '']);
  await show(vote('a') + menu);
  assert.deepEqual(await redrawAndVote('a'), ['up'], 'en ensam knapp: den nya gäller');
});

test('favoritstjärnan: aria-disabled växlar inte', async () => {
  await show('<button class="kh-icon-btn kh-favorite" aria-disabled="true" aria-pressed="false">☆</button>');
  await page.evaluate(() => document.querySelector('.kh-favorite').click());
  assert.equal(await page.getAttribute('.kh-favorite', 'aria-pressed'), 'false');
  assert.deepEqual(await events(), []);
});

test('FAB-meny: krysset följer knappen när telefonen vrids med menyn öppen', async () => {
  await show(`<kh-toolbar class="kh-toolbar--fab-menu kh-toolbar--fixed"><button class="kh-toolbar__action" id="b" popovertarget="m"><svg><use href="#add"/></svg></button></kh-toolbar><div class="kh-menu" id="m" popover><button class="kh-menu__item">Ny</button></div>`);
  await page.setViewportSize({ width: 900, height: 420 });
  await page.evaluate(() => document.getElementById('b').click());
  await page.setViewportSize({ width: 420, height: 900 });
  await frames();
  const at = await page.evaluate(() => ['#b', '.kh-menu__close'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; }));
  assert.deepEqual(at[1], at[0]);
  await page.evaluate(() => document.getElementById('m').hidePopover());
});

test('tidsväljare: snabba piltryck räknas alla, också när hjulet går runt', async () => {
  await show('<kh-time-picker id="t" value="07:30"></kh-time-picker>');
  await frames();
  await page.evaluate(() => { window.changes = []; document.getElementById('t').addEventListener('change', (e) => window.changes.push(e.target.value)); });
  await page.focus('.kh-time-picker__wheel');
  for (let i = 0; i < 5; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(40); }
  assert.equal(await page.evaluate(() => document.getElementById('t').value), '12:30', 'värdet är dit pilarna är på väg');
  await page.waitForFunction(() => window.changes.length > 0);
  assert.deepEqual(await page.evaluate(() => window.changes), ['12:30']);
  for (let i = 0; i < 150; i++) await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => window.changes.length > 1);
  assert.equal(await page.evaluate(() => window.changes.at(-1)), '18:30', '12 + 150 timmar');
  assert.equal(await page.getAttribute('.kh-time-picker__wheel', 'aria-valuetext'), '18');
});

test('tidsväljare: en pil medan musen håller hjulet ändrar inte var musen släpper det', async () => {
  await show('<kh-time-picker id="t" value="07:30"></kh-time-picker>');
  await frames();
  await page.evaluate(() => { window.changes = []; document.getElementById('t').addEventListener('change', (e) => window.changes.push(e.target.value)); });
  const { left: x, top: y } = await page.evaluate(() => document.querySelector('.kh-time-picker__wheel').getBoundingClientRect().toJSON());
  await page.mouse.move(x + 50, y + 60);
  await page.mouse.down();
  await page.keyboard.press('ArrowDown');
  await page.mouse.move(x + 50, y + 60 - 52 * 3, { steps: 6 });
  await page.waitForTimeout(150); // ingen snärt
  await page.mouse.up();
  await page.waitForFunction(() => window.changes.length > 0);
  const shown = await page.evaluate(() => { const w = document.querySelector('.kh-time-picker__wheel'); return String(Math.round(w.scrollTop / w.firstElementChild.offsetHeight) % 24).padStart(2, '0'); });
  assert.equal(await page.evaluate(() => document.getElementById('t').value), `${shown}:30`);
  assert.equal(await page.locator('.kh-time-picker__wheel--dragging').count(), 0);
});

test('tidsväljare: stängs dialogen medan hjulet rullar gäller talet som visades', async () => {
  await show('<dialog class="kh-dialog" id="d"><kh-time-picker id="t" value="07:30"></kh-time-picker></dialog>');
  await page.evaluate(() => { window.changes = []; document.getElementById('t').addEventListener('change', (e) => window.changes.push(e.target.value)); document.getElementById('d').showModal(); });
  await frames();
  const read = await page.evaluate(async () => {
    const wheel = document.querySelector('.kh-time-picker__wheel');
    // scrollend hinner inte före stängningen: hjulet rullar tre steg och dialogen stängs i samma scroll-händelse.
    return new Promise((done) => {
      wheel.addEventListener('scroll', () => { document.getElementById('d').close(); done(document.getElementById('t').value); }, { once: true });
      wheel.scrollTo({ top: wheel.scrollTop + 3 * wheel.firstElementChild.offsetHeight, behavior: 'instant' });
    });
  });
  assert.equal(read, '10:30');
  await frames();
  assert.deepEqual(await page.evaluate(() => window.changes), ['10:30'], 'appen får veta den nya tiden');
  await page.evaluate(() => document.getElementById('d').showModal());
  await frames();
  assert.equal(await page.evaluate(() => document.getElementById('t').value), '10:30', 'hjulen visar samma tid när dialogen öppnas igen');
});

test('stegare: value före max behålls när gränsen höjs', async () => {
  await show('<kh-stepper id="q"></kh-stepper>');
  const values = await page.evaluate(() => {
    const q = document.getElementById('q');
    q.value = 1500;
    const before = q.value;
    q.setAttribute('max', '2000');
    return [before, q.value, q.querySelector('output').textContent];
  });
  assert.deepEqual(values, [999, 1500, '1500']);
});

test('kontomenyn: fokus stannar på avataren och på menyns rad när ett attribut ändras', async () => {
  await show('<kh-account-menu app="Prov" name="Anna Berg" online="true"></kh-account-menu>');
  const focused = () => page.evaluate(() => document.activeElement.querySelector('.kh-menu__text')?.textContent ?? document.activeElement.className);
  await page.focus('.kh-avatar');
  await page.evaluate(() => document.querySelector('kh-account-menu').setAttribute('online', 'false'));
  assert.match(await focused(), /kh-avatar--offline/);
  await page.evaluate(() => { document.querySelector('button.kh-avatar').click(); [...document.querySelectorAll('.kh-menu__item')].at(-1).focus(); });
  await page.evaluate(() => document.querySelector('kh-account-menu').setAttribute('online', 'true'));
  assert.equal(await focused(), 'Logga ut');
  await page.evaluate(() => document.querySelector('.kh-menu').hidePopover());
  await page.evaluate(() => { document.activeElement.blur(); document.querySelector('kh-account-menu').setAttribute('online', 'false'); });
  assert.equal(await page.evaluate(() => document.activeElement === document.body), true, 'tar inte fokus som den inte hade');
});

test('inaktiva textknappar är genomskinliga, också Radera och med aria-disabled; valt och väntande chip visar ikonen', async () => {
  await show(`<button disabled class="kh-btn kh-btn--destructive-text" id="a">Radera</button><a aria-disabled="true" class="kh-btn kh-btn--text" id="b">Text</a><a aria-disabled="true" class="kh-btn kh-btn--outlined" id="c">Kant</a>
    <button class="kh-chip kh-chip--pending" aria-pressed="true" id="d"><svg viewBox="0 0 24 24"></svg>Ipren</button>`);
  for (const id of ['a', 'b', 'c']) assert.equal(await css(`#${id}`, 'background-color'), 'rgba(0, 0, 0, 0)', id);
  assert.equal(await css('#d > svg', 'display'), 'block');
  assert.equal(await css('#d', 'display', '::before'), 'none');
});
