// Beteendeprov per del: geometri ur tokens.json, färger ur temat, lägen och djup.
// Körs i Chromium mot galleriet med testtemat (android-ui:s testpalett).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(readFileSync(join(root, 'tokens.json'), 'utf8'));
const gallery = pathToFileURL(join(root, 'gallery', 'index.html')).href;

let browser;
let page;
// En egen sida utan kh.js: där förblir <kh-header> odefinierat (provet för sidhuvudet utan kh.js).
const bareGallery = pathToFileURL(join(root, 'gallery', 'utan-kh-js.html')).href;
const bare = {};

before(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files'] }); // icons.svg via <use> från file://
  page = await browser.newPage({ viewport: { width: 440, height: 900 } });
  await page.goto(`${gallery}?tema=ljust`);
  // Ett tryck väntar ut menyernas rörelse, som en människa gör: en meny på väg flyttar sina rader under fingret.
  const click = page.click.bind(page);
  page.click = async (...args) => { await menusSettled(); return click(...args); };
  bare.page = await browser.newPage({ viewport: { width: 440, height: 900 } });
  await bare.page.goto(`${bareGallery}?tema=ljust`);
});

after(async () => {
  await browser?.close();
});

/** Lägger [html] överst i sidan, utanför galleriets ramar, (med djup om [depth]) och returnerar ramens id. */
async function mount(html, { depth = false } = {}) {
  await menusSettled();
  return page.evaluate(
    ({ html, depth }) => {
      document.getElementById('prov')?.remove();
      const frame = document.createElement('div');
      frame.id = 'prov';
      frame.className = depth ? 'kh-depth' : '';
      frame.style.padding = '16px';
      frame.innerHTML = html;
      document.body.prepend(frame);
      scrollTo(0, 0);
      return frame.id;
    },
    { html, depth }
  );
}

const style = (selector, prop, pseudo = null) =>
  page.evaluate(({ selector, prop, pseudo }) => getComputedStyle(document.querySelector(selector), pseudo).getPropertyValue(prop), { selector, prop, pseudo });
const themeColor = (name) =>
  page.evaluate((name) => {
    const probe = document.createElement('i');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, name);
// Övergångarna (150 ms) får gå klart innan läget läses.
const settle = () => page.waitForTimeout(200);
/**
 * Tills hjulen stått stilla i 300 ms. En snärt glider med smooth-rullning, och dess scrollend kan komma innan glidningen
 * är slut (då är --dragging redan borta); en fast paus räckte inte och gjorde provet instabilt.
 */
const wheelsStill = () =>
  page.waitForFunction(() => {
    const tops = [...document.querySelectorAll('#t .kh-time-picker__wheel')].map((w) => w.scrollTop).join();
    const now = performance.now();
    if (window.__wheelTops !== tops) { window.__wheelTops = tops; window.__wheelSince = now; }
    return now - window.__wheelSince >= 300;
  }, null, { polling: 50 });
/** Väntar tills menyernas rörelse (tona in och växa, tona bort) är klar, så att mått och tryck inte träffar en meny på väg. */
const menusSettled = () => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => a.effect?.target?.closest?.('.kh-menu'))
  .map((a) => a.finished.catch(() => {}))));
const box = async (selector) => {
  await menusSettled();
  return page.evaluate((selector) => document.querySelector(selector).getBoundingClientRect().toJSON(), selector);
};
/** Var segmentvalets pill (spårets ::before) ritas just nu: spårets ruta plus pillens läge, bredd och förskjutning. */
const pillBox = (selector) =>
  page.evaluate((selector) => {
    const track = document.querySelector(selector);
    const rect = track.getBoundingClientRect();
    const pill = getComputedStyle(track, '::before');
    const width = parseFloat(pill.width);
    const { m41 } = new DOMMatrixReadOnly(pill.transform);
    const start = pill.direction === 'rtl' ? rect.right - parseFloat(pill.right) - width : rect.left + parseFloat(pill.left);
    return { left: start + m41, width };
  }, selector);

test('tokens.css har talen ur tokens.json', async () => {
  for (const [name, value] of Object.entries(tokens.spacing)) {
    assert.equal((await page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(`--kh-space-${n}`), name)).trim(), `${value}px`);
  }
  assert.equal((await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--kh-radius-card'))).trim(), `${tokens.radius.card}px`);
});

test('ingen färg står i biblioteket – bara temats variabler', () => {
  const css = readFileSync(join(root, 'src', 'kh.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/url\("data:[^"]*"\)/g, '');
  const named = /(?<![-\w])(white|black|red|green|blue|gray|grey|orange|yellow|purple|pink|brown|silver)(?![-\w])/;
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'hexfärg i kh.css');
  assert.doesNotMatch(css, /\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\(/, 'färgfunktion i kh.css');
  assert.doesNotMatch(css, named, 'namngiven färg i kh.css');
});

test('kort: hörn och kortfärg; tonat kort i tonens färg; klickbart kort krymper hälften så mycket med djup', async () => {
  await mount('<div class="kh-card" id="a">x</div><div class="kh-card kh-card--tone ton-gron" id="b">x</div><button class="kh-card" id="c">x</button>', { depth: true });
  assert.equal(await style('#a', 'border-radius'), `${tokens.radius.card}px`);
  assert.equal(await style('#a', 'background-color'), await themeColor('--kh-card'));
  assert.equal(await style('#b', 'background-color'), await themeColor('--ton-gron-container'));
  assert.notEqual(await style('#a', 'box-shadow'), 'none');
  assert.equal(await style('#b', 'box-shadow'), 'none', 'ett tonat kort har ingen skugga');
  const c = await box('#c');
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.down();
  const scale = await style('#c', 'transform');
  await page.mouse.up();
  assert.match(scale, /^matrix\(0\.985,/);
});

test('kort: rader i kortet får hörn som följer kortets kurva, utanför som förut; kort under varandra har 16 emellan', async () => {
  await mount(`<div class="kh-cards" id="s"><div class="kh-card" id="k"><button class="kh-row" id="i">Inne</button><div class="kh-foldout" id="f"></div></div>
    <div class="kh-card" style="--kh-card-padding: var(--kh-space-xs)"><button class="kh-row" id="t">Tätt</button></div></div>
    <button class="kh-row" id="u">Ute</button>`);
  assert.equal(await style('#i', 'border-radius'), `${tokens.radius.card - tokens.spacing.m}px`);
  assert.equal(await style('#f', 'border-radius'), `${tokens.radius.card - tokens.spacing.m}px`);
  assert.equal(await style('#t', 'border-radius'), `${tokens.radius.card - tokens.spacing.xs}px`);
  assert.equal(await style('#u', 'border-radius'), `${tokens.radius.row}px`);
  assert.equal(await style('#s', 'row-gap'), `${tokens.spacing.l}px`);
});

test('listrad: minsta höjd, radhörn, klar-läget stryker över, tonad bakgrund och färgad kant', async () => {
  await mount(`
    <div class="kh-row" id="a"><div class="kh-row__text"><span class="kh-row__title">Titel</span></div></div>
    <div class="kh-row kh-row--done kh-row--tinted" id="b"><div class="kh-row__text"><span class="kh-row__title">Klar</span></div></div>
    <div class="kh-row kh-row--accent" id="c" style="--kh-accent: var(--accent-bla)"><div class="kh-row__text"><span class="kh-row__title">Lisa</span></div></div>`);
  assert.equal((await box('#a')).height, 56);
  assert.equal(await style('#a', 'border-radius'), `${tokens.radius.row}px`);
  assert.match(await style('#b .kh-row__title', 'text-decoration-line'), /line-through/);
  assert.equal(await style('#b', 'background-color'), await themeColor('--kh-row-tint'));
  assert.equal(await style('#c', 'width', '::before'), '4px');
});

test('avdelare: en linje i temats linjefärg, indragen som raderna', async () => {
  await mount('<div class="kh-card"><hr class="kh-divider" id="a"></div>');
  assert.equal((await box('#a')).height, 1);
  assert.equal(await style('#a', 'margin-left'), `${tokens.spacing.m}px`);
  assert.equal(await style('#a', 'background-color'), await themeColor('--kh-outline-variant'));
});

test('knapp: höjd, pillform, varianter, inaktiv, arbetar och nedtryckt med djup', async () => {
  await mount(`
    <button class="kh-btn kh-btn--primary" id="a">Spara</button>
    <button class="kh-btn kh-btn--primary kh-btn--compact" id="b">Spara</button>
    <button class="kh-btn kh-btn--primary" id="c" disabled>Spara</button>
    <button class="kh-btn kh-btn--primary" id="d" aria-busy="true">Sparar …</button>
    <button class="kh-btn kh-btn--destructive" id="e">Radera</button>
    <button class="kh-btn kh-btn--secondary" id="f">Lägg till</button>`, { depth: true });
  assert.equal((await box('#a')).height, 56);
  assert.equal((await box('#b')).height, 40);
  assert.equal(await style('#a', 'border-radius'), '9999px');
  assert.equal(await style('#a', 'background-color'), await themeColor('--kh-primary'));
  assert.notEqual(await style('#c', 'background-color'), await themeColor('--kh-primary'), 'inaktiv knapp är grå');
  assert.equal(await style('#d', 'background-color'), await themeColor('--kh-primary'), 'en knapp som arbetar behåller färgen');
  assert.equal(await style('#e', 'background-color'), await themeColor('--kh-error'));
  assert.equal(await style('#f', 'background-color'), await themeColor('--kh-secondary-container'));
  assert.match(await style('#a', 'box-shadow'), /inset/, 'ljuskanten');
  assert.equal(await style('#c', 'box-shadow'), 'none', 'en inaktiv knapp lyfts inte');
  const a = await box('#a');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await settle();
  const pressed = { transform: await style('#a', 'transform'), shadow: await style('#a', 'box-shadow') };
  await page.mouse.up();
  assert.match(pressed.transform, new RegExp(`^matrix\\(${tokens.depth.pressedScale},`));
  assert.equal(pressed.shadow, 'none', 'skuggan sjunker bort nedtryckt');
});

test('ikonknapp: 48 i tryckyta och form, ikon 24; tonad i secondary-container eller tonens färg; inaktiv grå; krymper till 0,92 med djup', async () => {
  await mount(`<style>.ton-prov { --kh-tone-container: var(--kh-tertiary); --kh-tone-content: var(--kh-on-tertiary); }</style>
    <div style="color: var(--kh-on-surface)">
      <button class="kh-icon-btn kh-icon-btn--tonal" id="a" aria-label="Tillbaka"><svg><use href="#i-arrow-back"/></svg></button>
      <button class="kh-icon-btn" id="b" aria-label="Arkivera"><svg><use href="#i-archive"/></svg></button>
      <button class="kh-icon-btn kh-icon-btn--tonal" id="c" aria-label="Lägg till" disabled><svg><use href="#i-add"/></svg></button>
      <button class="kh-icon-btn kh-icon-btn--tonal ton-prov" id="d" aria-label="Tonad"><svg><use href="#i-add"/></svg></button>
      <button class="kh-icon-btn ton-prov" id="e" aria-label="Tonad ikon"><svg><use href="#i-add"/></svg></button>
    </div>`, { depth: true });
  const a = await box('#a');
  assert.deepEqual([a.width, a.height], [48, 48]);
  assert.equal((await box('#a svg')).width, tokens.iconSize.standard);
  assert.equal(await style('#a', 'border-radius'), '9999px');
  assert.equal(await style('#a', 'background-color'), await themeColor('--kh-secondary-container'));
  assert.equal(await style('#a', 'color'), await themeColor('--kh-on-secondary-container'));
  assert.equal(await style('#b', 'background-color'), 'rgba(0, 0, 0, 0)', 'den vanliga har ingen platta');
  assert.equal(await style('#b', 'color'), await themeColor('--kh-on-surface'), 'och ikonen i omgivande färg');
  assert.notEqual(await style('#c', 'background-color'), await themeColor('--kh-secondary-container'), 'inaktiv är grå');
  assert.equal(await style('#c', 'box-shadow'), 'none', 'en inaktiv lyfts inte');
  assert.equal(await style('#d', 'background-color'), await themeColor('--kh-tertiary'));
  assert.equal(await style('#d', 'color'), await themeColor('--kh-on-tertiary'));
  assert.equal(await style('#e', 'background-color'), 'rgba(0, 0, 0, 0)');
  assert.equal(await style('#e', 'color'), await themeColor('--kh-on-tertiary'), 'tonen färgar bara ikonen på den vanliga');
  assert.match(await style('#a', 'box-shadow'), /inset/, 'den tonade lyfts med ljuskant');
  assert.equal(await style('#b', 'box-shadow'), 'none', 'den vanliga lyfts inte');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await settle();
  const pressed = await style('#a', 'transform');
  await page.mouse.up();
  const scale = Number(pressed.match(/^matrix\(([^,]+),/)[1]);
  assert.ok(Math.abs(scale - (1 - (1 - tokens.depth.pressedScale) * 8 / 3)) < 1e-6, `nedtryckt ${pressed}`);
});

test('utan kh-depth är knappar och kort platta', async () => {
  await mount('<button class="kh-btn kh-btn--primary" id="a">Spara</button><div class="kh-card" id="b">x</div>');
  assert.equal(await style('#a', 'box-shadow'), 'none');
  assert.equal(await style('#b', 'box-shadow'), 'none');
});

test('valchip: höjd, valt med bock och primärbehållaren, betonat, inaktivt och väntande', async () => {
  await mount(`
    <button class="kh-chip" id="a" aria-pressed="false">Kapsel</button>
    <button class="kh-chip" id="b" aria-pressed="true">Tablett</button>
    <button class="kh-chip kh-chip--emphasized" id="c" aria-pressed="true">Huvudvärk</button>
    <button class="kh-chip" id="d" disabled>Kräm</button>
    <button class="kh-chip kh-chip--pending" id="e">Ipren</button>`);
  assert.equal((await box('#a')).height, 36);
  assert.equal(await style('#a', 'content', '::before'), 'none', 'ovalt chip har ingen bock');
  assert.equal(await style('#b', 'content', '::before'), '""');
  assert.equal(await style('#b', 'background-color'), await themeColor('--kh-primary-container'));
  assert.equal(await style('#c', 'background-color'), await themeColor('--kh-primary'));
  assert.notEqual(await style('#d', 'color'), await themeColor('--kh-on-surface'));
  assert.equal(await style('#e', 'outline-style'), 'dashed');
});

test('segmentval: ytterkanterna rundade, det valda i primärbehållaren med bock', async () => {
  await mount(`<div class="kh-segmented"><button id="a" role="radio" aria-checked="false">Ljust</button><button id="b" role="radio" aria-checked="true">Mörkt</button><button id="c" role="radio" aria-checked="false">Auto</button></div>`);
  assert.equal(await style('#a', 'border-top-left-radius'), '9999px');
  assert.equal(await style('#a', 'border-top-right-radius'), '0px');
  assert.equal(await style('#c', 'border-top-right-radius'), '9999px');
  assert.equal(await style('#b', 'background-color'), await themeColor('--kh-primary-container'));
  assert.equal(await style('#b', 'content', '::before'), '""');
  assert.equal((await box('#b')).height, 40);
});

test('segmentval med djup: sänkt spår, det valda en upphöjd pill med skugga', async () => {
  await mount(`<div class="kh-segmented" id="s"><button id="a" role="radio" aria-checked="false">Ljust</button><button id="b" role="radio" aria-checked="true">Mörkt</button></div>`, { depth: true });
  assert.equal(await style('#s', 'background-color'), await themeColor('--kh-row-tint'));
  assert.match(await style('#s', 'box-shadow'), /inset/);
  assert.equal(await style('#a', 'border-top-left-radius'), '9999px');
  assert.equal(await style('#a', 'border-top-right-radius'), '9999px', 'varje segment är en egen pill');
  assert.equal(await style('#a', 'border-top-width'), '0px');
  // Pillen är spårets ::before och ligger under det valda segmentet.
  assert.equal(await style('#s', 'background-color', '::before'), await themeColor('--kh-primary-container'));
  assert.match(await style('#s', 'box-shadow', '::before'), /px.*px.*px/);
  assert.equal(await style('#b', 'color'), await themeColor('--kh-on-primary-container'));
  assert.equal(await style('#a', 'box-shadow'), 'none');
  assert.equal((await box('#s')).height, 40);
  await settle();
  const pill = await pillBox('#s');
  const chosen = await box('#b');
  assert.ok(Math.abs(pill.left - chosen.left) <= 1 && Math.abs(pill.width - chosen.width) <= 1, `pillen ${JSON.stringify(pill)} under ${JSON.stringify(chosen)}`);
});

test('segmentval med djup: pillen glider till nytt val, också när appen sätter valet själv', async () => {
  await mount(`<div class="kh-segmented" id="s"><button id="a" aria-pressed="true">Dag</button><button id="b" aria-pressed="false">Vecka</button><button id="c" aria-pressed="false">Månad</button><button id="d" aria-pressed="false">År</button></div>`, { depth: true });
  await settle();
  const start = (await pillBox('#s')).left;
  await page.evaluate(() => {
    document.getElementById('a').setAttribute('aria-pressed', 'false');
    document.getElementById('c').setAttribute('aria-pressed', 'true');
  });
  // Glidet stoppas en fast tid in, så att provet inte beror på hur snabb maskinen är.
  const seek = (time) =>
    page.evaluate((time) => {
      const glide = document.getAnimations().find((a) => a.transitionProperty === 'transform' && a.effect.pseudoElement === '::before');
      glide.pause();
      glide.currentTime = time;
    }, time);
  await seek(120);
  const target = (await box('#c')).left;
  const midway = (await pillBox('#s')).left;
  assert.ok(midway > start && midway < target, `på väg: ${start} < ${midway} < ${target}`);
  await seek(500);
  assert.ok(Math.abs((await pillBox('#s')).left - target) <= 1, 'framme på Månad');
});

test('segmentval med djup: höger till vänster glider pillen åt vänster', async () => {
  await mount(`<div class="kh-segmented" id="s" dir="rtl"><button id="a" aria-pressed="false">Ljust</button><button id="b" aria-pressed="false">Mörkt</button><button id="c" aria-pressed="true">Auto</button></div>`, { depth: true });
  await settle();
  const pill = await pillBox('#s');
  assert.ok(Math.abs(pill.left - (await box('#c')).left) <= 1);
});

test('periodväljare: pilarna och etiketten 48 höga i radtonens spår; etiketten i kortfärg, avkortas på en rad; med djup sänkt spår och lyft etikett', async () => {
  const picker = (id, label, width = '') => `<div class="kh-period" id="${id}"${width}>
      <button class="kh-icon-btn kh-period__prev" aria-label="Föregående"><svg><use href="#i-chevron-left"/></svg></button>
      <button class="kh-period__label"><svg aria-hidden="true"><use href="#i-calendar"/></svg><span>${label}</span></button>
      <button class="kh-icon-btn kh-period__next" aria-label="Nästa"><svg><use href="#i-chevron-right"/></svg></button>
    </div>`;
  await mount(picker('a', 'Tisdag 24 november') + picker('b', 'Vecka 47 · måndag 16 – söndag 22 november i ett långt namn', ' style="inline-size: 240px"'));
  const track = await box('#a');
  const prev = await box('#a .kh-period__prev');
  const label = await box('#a .kh-period__label');
  const next = await box('#a .kh-period__next');
  assert.deepEqual([prev.width, prev.height, next.width, next.height], [48, 48, 48, 48]);
  assert.equal(label.height, 48);
  assert.equal(track.height, 48 + 2 * tokens.spacing.xs);
  assert.equal(prev.left - track.left, tokens.spacing.xs, 'pilen vid spårets kant');
  assert.equal(track.right - next.right, tokens.spacing.xs);
  assert.ok(Math.abs((label.left + label.right) / 2 - (track.left + track.right) / 2) < 1, 'etiketten i mitten');
  assert.equal(await style('#a', 'background-color'), await themeColor('--kh-row-tint'));
  assert.equal(await style('#a', 'border-radius'), '9999px');
  assert.equal(await style('#a .kh-period__label', 'background-color'), await themeColor('--kh-card'));
  assert.equal(await style('#a .kh-period__label', 'color'), await themeColor('--kh-on-surface'));
  assert.equal((await box('#a .kh-period__label svg')).width, tokens.iconSize.small);
  assert.equal(await style('#a', 'box-shadow'), 'none', 'platt utan djup');

  const narrow = await box('#b');
  const narrowLabel = await box('#b .kh-period__label');
  const text = await box('#b .kh-period__label span');
  assert.equal(narrow.width, 240);
  assert.equal(narrowLabel.height, 48, 'på en rad');
  assert.ok(narrowLabel.right <= (await box('#b .kh-period__next')).left, 'etiketten trycker inte undan pilen');
  assert.ok(text.right <= narrowLabel.right, 'texten inom etiketten');
  assert.equal(await style('#b .kh-period__label span', 'text-overflow'), 'ellipsis');
  assert.equal((await box('#b .kh-period__next')).width, 48, 'pilen krymper inte');

  await mount(picker('c', 'Vecka 47 · 16–22 nov'), { depth: true });
  assert.match(await style('#c', 'box-shadow'), /inset/, 'sänkt spår med djup');
  assert.match(await style('#c .kh-period__label', 'box-shadow'), /inset/, 'lyft etikett med ljuskant');
});

test('dra för att ändra ordning: handtaget 48 sist i raden; raden som dras lämnar en streckad plats; linjen där den hamnar; den lyfta raden i kortfärg med skugga', async () => {
  const row = (id, extra = '') => `<li class="kh-row" id="${id}"${extra}><span class="kh-row__text"><span class="kh-row__title">${id}</span></span><span class="kh-row__trailing"><button class="kh-icon-btn kh-reorder__handle" aria-label="Flytta"><svg><use href="#i-drag"/></svg></button></span></li>`;
  await mount(`<ul class="kh-card kh-reorder" id="lista">${row('a')}${row('b', ' data-dragging')}<li class="kh-reorder__indicator" id="tom"></li><li class="kh-reorder__indicator" id="mal" data-drop-target></li>${row('c')}</ul>
    <div class="kh-row kh-reorder__preview" id="lyft"><span class="kh-row__text">b</span></div>`);
  const handle = await box('#a .kh-reorder__handle');
  assert.deepEqual([handle.width, handle.height], [48, 48]);
  assert.ok((await box('#a')).right - handle.right <= tokens.spacing.m + 0.5, 'handtaget sist i raden');
  assert.equal(await style('#a .kh-reorder__handle', 'color'), await themeColor('--kh-on-surface-variant'));
  assert.equal(await style('#a .kh-reorder__handle', 'cursor'), 'grab');
  assert.equal(await style('#a', 'outline-style'), 'none');
  assert.equal(await style('#b', 'outline-style'), 'dashed');
  assert.equal(await style('#b', 'outline-color'), await themeColor('--kh-outline-variant'));
  assert.equal(await style('#b .kh-row__text', 'visibility'), 'hidden', 'platsen visar inget innehåll');
  assert.equal((await box('#b')).height, (await box('#a')).height, 'platsen behåller radens höjd');
  assert.equal((await box('#tom')).height, 0, 'utan mål syns ingen linje');
  assert.equal((await box('#mal')).height, 2);
  assert.equal(await style('#mal', 'background-color'), await themeColor('--kh-primary'));
  assert.equal(await style('#lyft', 'background-color'), await themeColor('--kh-card'));
  assert.notEqual(await style('#lyft', 'box-shadow'), 'none');
  await mount('<div class="kh-row kh-reorder__preview" id="lyft"><span class="kh-row__text">b</span></div>', { depth: true });
  assert.match(await style('#lyft', 'box-shadow'), /inset/, 'med djup ljuskant och djupets skugga');
});

test('pill: primärtonad som standard; en ton gäller bara elementet som har den', async () => {
  await mount(`<span class="kh-pill" id="a">3 kvar</span><span class="kh-pill ton-gron" id="b">Packad</span>
    <div class="kh-card kh-card--tone ton-gron"><span class="kh-pill" id="c">I kortet</span></div>`);
  assert.equal(await style('#a', 'background-color'), await themeColor('--kh-primary-container'));
  assert.equal(await style('#b', 'background-color'), await themeColor('--ton-gron-container'));
  assert.equal(await style('#c', 'background-color'), await themeColor('--kh-primary-container'), 'tonen läcker inte in');
});

test('stegrad: aktivt i primärfärgen, klart i tonen eller sekundärtonat, kommande i ytans variant', async () => {
  await mount(`<ol class="kh-steps" id="s">
    <li class="kh-steps__step kh-steps__step--done ton-gron" id="a">1 Stäm av</li>
    <li class="kh-steps__step kh-steps__step--done" id="b">2 Klart utan ton</li>
    <li class="kh-steps__step" aria-current="step" id="c">3 Aktivt</li>
    <li class="kh-steps__step" id="d">4 Kommande</li></ol>`);
  assert.equal(await style('#c', 'background-color'), await themeColor('--kh-primary'));
  assert.equal(await style('#c', 'color'), await themeColor('--kh-on-primary'));
  assert.equal(await style('#a', 'background-color'), await themeColor('--ton-gron-container'));
  assert.equal(await style('#b', 'background-color'), await themeColor('--kh-secondary-container'));
  assert.equal(await style('#b', 'color'), await themeColor('--kh-on-secondary-container'));
  assert.equal(await style('#d', 'background-color'), await themeColor('--kh-surface-variant'));
  assert.equal(await style('#d', 'color'), await themeColor('--kh-on-surface-variant'));
  assert.equal(await style('#d', 'border-radius'), '9999px');
  assert.equal(await style('#c', 'font-weight'), '600');
});

test('stegrad: fyra steg ryms på 320 i en rad och långa namn kortas med ellips', async () => {
  const small = await smallPage(320, 500);
  try {
    await small.evaluate(() => {
      const wrap = document.createElement('div');
      wrap.id = 'prov';
      wrap.style.padding = '16px';
      wrap.innerHTML = `<ol class="kh-steps" id="s">
        <li class="kh-steps__step kh-steps__step--done">1 Stäm av</li>
        <li class="kh-steps__step" aria-current="step">2 Konsultbolaget</li>
        <li class="kh-steps__step">3 Kund A</li>
        <li class="kh-steps__step">4 Klart</li></ol>`;
      document.body.prepend(wrap);
      scrollTo(0, 0);
    });
    const steps = await small.evaluate(() => [...document.querySelectorAll('#s > li')].map((li) => {
      const r = li.getBoundingClientRect();
      return { top: r.top, left: r.left, right: r.right, height: r.height, clipped: li.scrollWidth > li.clientWidth, overflow: getComputedStyle(li).textOverflow };
    }));
    assert.equal(new Set(steps.map((s) => s.top)).size, 1, 'alla steg på samma rad');
    assert.equal(new Set(steps.map((s) => s.height)).size, 1, 'ingen text bryter radens höjd');
    assert.ok(steps.at(-1).right <= 320 - 16 + 0.5, 'raden håller sig inom sidan');
    assert.ok(steps.every((s) => s.overflow === 'ellipsis'));
    assert.ok(steps[1].clipped, 'Konsultbolaget kortas');
  } finally {
    await small.close();
  }
});

test('meddelanderad: kortets hörn i tonens färg', async () => {
  await mount('<div class="kh-notice ton-bla" id="a"><span class="kh-notice__text"><span class="kh-notice__title">Text</span></span></div>');
  assert.equal(await style('#a', 'border-radius'), `${tokens.radius.card}px`);
  assert.equal(await style('#a', 'background-color'), await themeColor('--ton-bla-container'));
  assert.equal(await style('#a', 'color'), await themeColor('--ton-bla-content'));
});

test('textfält: fältets hörn, etiketten flyttar upp till kanten, fel i felfärg, fokusring med djup', async () => {
  await mount(`
    <label class="kh-field" id="a"><input class="kh-field__input" placeholder=" "><span class="kh-field__label">Namn</span></label>
    <label class="kh-field" id="b"><input class="kh-field__input" placeholder=" " aria-invalid="true"><span class="kh-field__label">Styrka</span></label>`, { depth: true });
  assert.equal(await style('#a', 'border-radius'), `${tokens.radius.field}px`);
  assert.equal((await box('#a')).height, 56);
  const before = await box('#a .kh-field__label');
  await page.fill('#a input', 'Solkräm');
  await page.locator('body').click({ position: { x: 1, y: 1 } });
  await settle();
  const after = await box('#a .kh-field__label');
  assert.ok(after.y < before.y - 10, 'etiketten står på kanten när fältet har text');
  const falt = await box('#a');
  assert.equal(after.y + after.height / 2, falt.y, 'etiketten mitt på kantlinjen');
  // En app med högre radhöjd för etiketten (Husjakt: 16px/22px): fortfarande mitt på kanten.
  await page.evaluate(() => document.querySelector('#a').style.setProperty('--kh-type-item-subtitle', '400 16px/22px sans-serif'));
  await settle();
  const hog = await box('#a .kh-field__label');
  assert.equal(hog.height, 22);
  assert.equal(hog.y + hog.height / 2, falt.y, 'mitt på kanten också med högre rad');
  assert.equal(await style('#b .kh-field__label', 'color'), await themeColor('--kh-error'));
  await page.focus('#a input');
  await settle();
  assert.match(await style('#a', 'box-shadow'), /0px 0px 0px 4px/, 'fokusringen utanför kanten');
  await page.focus('#b input');
  await settle();
  assert.doesNotMatch(await style('#b', 'box-shadow'), /4px/, 'ingen fokusring i felläget');
});

test('dialog: öppnas modalt med nedtonad bakgrund, kortets hörn och kortfärg', async () => {
  await mount('<dialog class="kh-dialog" id="a"><h2 class="kh-dialog__title">Räkna om?</h2><div class="kh-dialog__actions"><button class="kh-btn kh-btn--primary">Ok</button></div></dialog>');
  await page.evaluate(() => document.getElementById('a').showModal());
  assert.equal(await style('#a', 'display'), 'flex');
  assert.equal(await style('#a', 'border-radius'), `${tokens.radius.card}px`);
  assert.equal(await style('#a', 'background-color'), await themeColor('--kh-card'));
  assert.notEqual(await style('#a', 'background-color', '::backdrop'), 'rgba(0, 0, 0, 0)');
  await page.evaluate(() => document.getElementById('a').close());
  assert.equal(await style('#a', 'display'), 'none');
});

test('oskärpa bakom dialog och ark: suddat och svagare slöja; --kh-blur: 0 ger slöjan utan sudd', async () => {
  for (const cls of ['kh-dialog', 'kh-sheet']) {
    await mount(`<dialog class="${cls}" id="a"><p>x</p></dialog>`);
    await page.evaluate(() => document.getElementById('a').showModal());
    // AppBlur: radien 12 och slöjan 0,2; standardavvikelsen är radien × 0,577 + 0,5 (Skia).
    assert.equal(await style('#a', 'backdrop-filter', '::backdrop'), 'blur(7.424px)', cls);
    assert.match(await style('#a', 'background-color', '::backdrop'), / \/ 0\.2\)$/, cls);
    await page.evaluate(() => document.getElementById('a').close());
    await page.evaluate(() => document.documentElement.style.setProperty('--kh-blur', '0'));
    await page.evaluate(() => document.getElementById('a').showModal());
    assert.equal(await style('#a', 'backdrop-filter', '::backdrop'), 'blur(0px)', cls);
    assert.match(await style('#a', 'background-color', '::backdrop'), / \/ 0\.32\)$/, cls);
    await page.evaluate(() => document.getElementById('a').close());
    await page.evaluate(() => document.documentElement.style.removeProperty('--kh-blur'));
  }
});

test('ark: rundat upptill, i botten, med grepp', async () => {
  await mount('<dialog class="kh-sheet" id="a"><h2 class="kh-sheet__title">Ändra mängd</h2></dialog>');
  await page.evaluate(() => document.getElementById('a').showModal());
  const [tl, tr, br, bl] = tokens.radius.sheet.map((r) => `${r}px`);
  assert.equal(await style('#a', 'border-top-left-radius'), tl);
  assert.equal(await style('#a', 'border-top-right-radius'), tr);
  assert.equal(await style('#a', 'border-bottom-right-radius'), br);
  assert.equal(await style('#a', 'border-bottom-left-radius'), bl);
  const sheet = await box('#a');
  assert.equal(Math.round(sheet.y + sheet.height), 900, 'arket står mot skärmens botten');
  assert.equal(await style('#a', 'width', '::before'), '32px');
  await page.evaluate(() => document.getElementById('a').close());
});

test('ark: längre än skärmen rullar, och raderna krymper aldrig så att texten hamnar över nästa del', async () => {
  const row = (i) =>
    `<div class="kh-row" id="r${i}"><span class="kh-row__text"><span class="kh-row__title">Antal arbetsdagar ${i}</span>` +
    `<span class="kh-row__subtitle">Till och med onsdag 16 december, en lång rad som bryts över flera rader i arket</span></span></div>`;
  await mount(`<dialog class="kh-sheet" id="a">${Array.from({ length: 12 }, (_, i) => row(i)).join('')}</dialog>`);
  await page.evaluate(() => document.getElementById('a').showModal());
  for (let i = 0; i < 12; i++) {
    const height = await page.evaluate((id) => document.getElementById(id).getBoundingClientRect().height, `r${i}`);
    const content = await page.evaluate((id) => document.getElementById(id).scrollHeight, `r${i}`);
    assert.ok(height >= content, `rad ${i}: ${height} ≥ innehållets ${content}`);
  }
  assert.ok(await page.evaluate(() => document.getElementById('a').scrollHeight > document.getElementById('a').clientHeight), 'arket rullar');
  await page.evaluate(() => document.getElementById('a').close());
});

/** En egen liten sida (320×500, en liten telefon) för proven som behöver ett lågt fönster. */
async function smallPage(width = 320, height = 500) {
  const small = await browser.newPage({ viewport: { width, height } });
  await small.goto(`${gallery}?tema=ljust`);
  return small;
}

// Kolumnerna i kh.css och de som aldrig får en höjd: radens och menyradens text står i en rad och växer med texten.
const COLUMN_EXCEPTIONS = { '.kh-row__text': 'text i en rad, får aldrig en egen höjd', '.kh-menu__text': 'text i en menyrad, får aldrig en egen höjd' };

test('kolumner: varje kolumn i stilmallen låter sina delar behålla höjden när den är lägre än innehållet (#52)', async () => {
  const small = await smallPage();
  try {
    const columns = await small.evaluate(() => {
      const out = new Set();
      const walk = (rules) => {
        for (const r of rules) {
          if (r.cssRules && !r.selectorText) walk(r.cssRules);
          else if (r.style?.getPropertyValue('flex-direction') === 'column') r.selectorText.split(',').forEach((s) => out.add(s.trim()));
        }
      };
      for (const sheet of document.styleSheets) if (sheet.href?.endsWith('/kh.css')) walk(sheet.cssRules);
      return [...out];
    });
    assert.ok(columns.length > 10, `kolumnerna hittades (${columns.length})`);
    const row = (i) => `<div class="kh-row"><span class="kh-row__text"><span class="kh-row__title">Rad ${i}</span>` +
      `<span class="kh-row__subtitle">En lång undertext som bryts över flera rader på en liten skärm</span></span></div>`;
    for (const selector of columns.filter((s) => !(s in COLUMN_EXCEPTIONS))) {
      const [, tag, classes, state] = selector.match(/^([a-z-]*)((?:\.[\w-]+)+)(\[open\]|:popover-open)?$/) ?? [];
      assert.ok(classes, `${selector}: provet kan bygga kolumnen (lägg den annars i undantagen med skäl)`);
      const kind = state === '[open]' ? 'dialog' : tag || 'div';
      await small.evaluate(({ kind, classes, state, rows }) => {
        document.getElementById('kolumn')?.remove();
        const el = document.createElement(kind);
        el.id = 'kolumn';
        el.className = classes.slice(1).replaceAll('.', ' ');
        el.innerHTML = rows;
        if (state === ':popover-open') el.popover = 'manual';
        else if (state !== '[open]') el.style.cssText = 'display: flex; block-size: 200px; overflow: auto';
        document.body.prepend(el);
        if (state === '[open]') el.showModal();
        if (state === ':popover-open') el.showPopover();
      }, { kind, classes, state, rows: Array.from({ length: 10 }, (_, i) => row(i)).join('') });
      const shrunk = await small.evaluate(() => {
        const el = document.getElementById('kolumn');
        const kids = [...el.children];
        const now = kids.map((k) => k.getBoundingClientRect().height);
        kids.forEach((k) => (k.style.flexShrink = '0'));
        const natural = kids.map((k) => k.getBoundingClientRect().height);
        return { lower: el.scrollHeight > el.clientHeight, shrunk: now.filter((h, i) => h + 0.5 < natural[i]).length };
      });
      assert.ok(shrunk.lower, `${selector}: kolumnen är lägre än innehållet i provet`);
      assert.equal(shrunk.shrunk, 0, `${selector}: inga delar krymper`);
    }
  } finally {
    await small.close();
  }
});

test('meny: en lång meny ryms i fönstret och rullar; från en knapp i vart hörn hamnar den inom fönstret (#52)', async () => {
  const small = await smallPage(360, 640);
  try {
    const open = async (css, n) => {
      await small.evaluate(({ css, n }) => {
        document.getElementById('hörn')?.remove();
        const f = document.createElement('div');
        f.id = 'hörn';
        f.innerHTML = `<button id="kb" popovertarget="km" style="position: fixed; ${css}; inline-size: 48px; block-size: 48px">⋮</button>` +
          `<div class="kh-menu" popover id="km">${Array.from({ length: n }, (_, i) => `<button class="kh-menu__item">Val nummer ${i}</button>`).join('')}</div>`;
        document.body.append(f);
      }, { css, n });
      await small.click('#kb');
      await small.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.target?.closest?.('.kh-menu')).map((a) => a.finished)));
      return small.evaluate(() => {
        const m = document.getElementById('km');
        const r = m.getBoundingClientRect();
        const items = [...m.children].map((k) => k.getBoundingClientRect().height);
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, scrolls: m.scrollHeight > m.clientHeight, minItem: Math.min(...items) };
      });
    };
    for (const [corner, css] of Object.entries({ 'uppe till vänster': 'top: 8px; left: 8px', 'uppe till höger': 'top: 8px; right: 8px', 'nere till höger': 'bottom: 8px; right: 8px', 'nere till vänster': 'bottom: 8px; left: 8px' })) {
      const m = await open(css, 5);
      assert.ok(m.left >= 0 && m.top >= 0 && m.right <= 360 && m.bottom <= 640, `${corner}: menyn inom fönstret (${JSON.stringify(m)})`);
      await small.keyboard.press('Escape');
    }
    const long = await open('top: 8px; right: 8px', 30);
    assert.ok(long.bottom <= 640, `den långa menyn ryms i fönstret (${long.bottom})`);
    assert.ok(long.scrolls, 'och rullar');
    assert.equal(long.minItem, 48, 'raderna krymper inte');
  } finally {
    await small.close();
  }
});

test('lång text: menyraden bryts inom menyn, meddelandets långa ord trycker inte ut åtgärden, flikens etikett får ellips (#52)', async () => {
  const word = 'Sjukförsäkringsersättningsansökan';
  await mount(`<button id="k" popovertarget="m">⋮</button>
    <div class="kh-menu" popover id="m"><button class="kh-menu__item" id="mi">Flytta till ${word} och en lång förklaring</button></div>
    <div class="kh-snackbar" id="s" style="inline-size: 328px"><svg class="kh-snackbar__icon"><use href="#i-clock"/></svg>` +
      `<span class="kh-snackbar__text">${word}${word}</span><button class="kh-snackbar__action" id="sa">Ladda om</button></div>
    <kh-toolbar class="kh-toolbar--fab-menu" id="t" style="inline-size: 328px"><nav class="kh-toolbar__tabs">` +
      `<a class="kh-toolbar__tab" aria-current="page"><svg></svg><span class="kh-toolbar__label" id="tl">${word} ${word}</span></a>` +
      `<a class="kh-toolbar__tab"><svg></svg><span class="kh-toolbar__label">B</span></a></nav>` +
      `<button class="kh-toolbar__action" id="ta" aria-label="Lägg till"><svg></svg></button></kh-toolbar>`);
  await page.click('#k');
  await menusSettled();
  const menu = await box('#m');
  const item = await box('#mi');
  assert.ok(menu.width <= 280, `menyn högst 280 (${menu.width})`);
  assert.ok(item.right <= menu.right + 0.5, 'raden står inom menyn');
  assert.equal(await page.evaluate(() => document.getElementById('mi').scrollWidth <= document.getElementById('mi').clientWidth), true, 'texten bryts, inget rullar i sidled');
  assert.ok(item.height > 48, 'raden blir högre');
  await page.keyboard.press('Escape');
  assert.ok((await box('#sa')).right <= (await box('#s')).right + 0.5, 'åtgärden står inom meddelandet');
  assert.ok((await box('#ta')).right <= (await box('#t')).right + 0.5, 'huvudknappen står inom flikraden');
  assert.equal(await style('#tl', 'text-overflow'), 'ellipsis');
});

test('textstorlek: textens tal står i rem och följer rotens teckenstorlek; tidshjulet och måtten runt texten gör det inte (#53)', async () => {
  const css = readFileSync(join(root, 'src', 'kh.css'), 'utf8');
  const types = [...css.matchAll(/--kh-type-([\w-]+):\s*\d{3}\s+([^;]+);/g)];
  assert.ok(types.length >= 10, 'textens tal hittades');
  for (const [, name, value] of types) {
    if (name === 'time-wheel') assert.match(value, /^45px\/52px/, 'tidshjulets tal följer hjulets fasta rader');
    else assert.match(value, /^[\d.]+rem\/[\d.]+rem /, `--kh-type-${name} i rem`);
  }
  const small = await browser.newPage({ viewport: { width: 360, height: 640 } });
  try {
    const measure = async (text) => {
      await small.goto(`${gallery}?tema=ljust&text=${text}`);
      return small.evaluate(() => {
        const row = document.querySelector('.kh-row__title');
        const btn = document.querySelector('.kh-btn');
        return { title: parseFloat(getComputedStyle(row).fontSize), padding: getComputedStyle(btn).paddingInlineStart };
      });
    };
    const normal = await measure(100);
    const large = await measure(130);
    assert.ok(Math.abs(large.title - normal.title * 1.3) < 0.5, `titeln växer till 130 % (${normal.title} → ${large.title})`);
    assert.equal(large.padding, normal.padding, 'luften runt texten står kvar (dp, inte sp)');
  } finally {
    await small.close();
  }
});

test('tryckytor: varje klickbar del i galleriet träffas i en ruta på 48 × 48 runt mitten, som i android-ui (#54)', async () => {
  const small = await browser.newPage({ viewport: { width: 440, height: 900 } });
  try {
    await small.goto(`${gallery}?tema=ljust`);
    const misses = await small.evaluate(() => {
      const out = new Set();
      const controls = 'button, a[href], [role=switch], [role=checkbox], input[type=checkbox], input[type=radio], summary, [role=button]';
      for (const el of document.querySelectorAll(`main :is(${controls})`)) {
        // Undantag: avstängd eller upptagen, en länk i löptext, och en del i en klickbar rad (raden tar trycket).
        if (el.closest('[popover], dialog') || el.disabled || el.getAttribute('aria-busy') === 'true') continue;
        if (getComputedStyle(el).pointerEvents === 'none' || (el.matches('a') && el.closest('p'))) continue;
        el.scrollIntoView({ block: 'center' });
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        for (const [x, y] of [[cx, cy - 23], [cx, cy + 23], [cx - 23, cy], [cx + 23, cy]]) {
          const hit = document.elementFromPoint(x, y);
          if (!hit || hit === el || el.contains(hit)) continue;
          // En granne inom 48 (tät chiprad, segment under varandra) eller raden som delen står i tar trycket.
          if (hit.closest(controls) && hit.closest(controls) !== el.closest(controls)?.parentElement) continue;
          if (hit.closest('label, .kh-row--clickable, a.kh-row, button.kh-row, li.kh-row')?.contains(el)) continue;
          out.add(`${el.className || el.tagName} ${Math.round(r.width)}×${Math.round(r.height)} (${hit.className || hit.tagName})`);
        }
      }
      return [...out];
    });
    assert.deepEqual(misses, []);
  } finally {
    await small.close();
  }
});

test('flikradens plats under innehållet räknar med telefonens nedre safe area, som raden själv (#54)', async () => {
  const declared = await page.evaluate(() => {
    for (const sheet of document.styleSheets) {
      if (!sheet.href?.endsWith('/kh.css')) continue;
      for (const r of sheet.cssRules) if (r.selectorText === ':root' && r.style.getPropertyValue('--kh-toolbar-clearance')) return r.style.getPropertyValue('--kh-toolbar-clearance');
    }
    return null;
  });
  assert.match(declared, /96px.*env\(safe-area-inset-bottom/);
  const probe = await page.evaluate(() => {
    const i = document.createElement('i');
    i.style.blockSize = 'var(--kh-toolbar-clearance)';
    i.style.display = 'block';
    document.body.append(i);
    const h = i.getBoundingClientRect().height;
    i.remove();
    return h;
  });
  assert.equal(probe, 96, 'utan safe area (dator, provet) är platsen 96');
});

test('meddelande: omvänd yta, radens hörn, åtgärden i omvänd primärfärg, flyter med djup', async () => {
  await mount('<div class="kh-snackbar" id="a"><span class="kh-snackbar__text">Arkiverad</span><button class="kh-snackbar__action" id="b">Ångra</button></div>', { depth: true });
  assert.equal(await style('#a', 'background-color'), await themeColor('--kh-inverse-surface'));
  assert.equal(await style('#a', 'border-radius'), `${tokens.radius.row}px`);
  assert.equal(await style('#b', 'color'), await themeColor('--kh-inverse-primary'));
  assert.notEqual(await style('#a', 'box-shadow'), 'none');
});

test('meddelande: valfri ikon först, 24 i omvänd primärfärg; utan ikon oförändrat', async () => {
  await mount(`<div class="kh-snackbar" id="a"><span class="kh-snackbar__text" id="at">Sparat</span></div>
    <div class="kh-snackbar" id="b"><svg class="kh-snackbar__icon" id="bi"><use href="#i-clock"/></svg><span class="kh-snackbar__text" id="bt">Sparat</span></div>`);
  const icon = await box('#bi');
  assert.deepEqual([icon.width, icon.height], [24, 24]);
  assert.equal(await style('#bi', 'fill'), await themeColor('--kh-inverse-primary'));
  const b = await box('#b');
  assert.equal(icon.x - b.x, 16, 'ikonen först, med meddelandets luft');
  assert.equal((await box('#bt')).x - icon.right, 8, 'Spacing.s till texten');
  assert.equal((await box('#a')).height, b.height, 'samma höjd med och utan ikon');
  assert.equal((await box('#at')).x - (await box('#a')).x, 16, 'utan ikon börjar texten som förut');
});

test('meddelande: står ovanför en fast flikrad, annars nere vid kanten', async () => {
  await mount('<div class="kh-snackbar-host" id="h"><div class="kh-snackbar"><span class="kh-snackbar__text">Sparat</span></div></div>');
  const bottom = async () => page.evaluate(() => innerHeight - document.querySelector('#h .kh-snackbar').getBoundingClientRect().bottom);
  assert.equal(await bottom(), 16);
  await page.evaluate(() => {
    const bar = document.createElement('kh-toolbar');
    bar.className = 'kh-toolbar--fixed';
    bar.id = 'fast-rad';
    document.body.append(bar);
  });
  try {
    assert.equal(await bottom(), 16 + 96, 'flikradens frigång under meddelandet');
  } finally {
    await page.evaluate(() => document.getElementById('fast-rad').remove());
  }
});

test('tomt läge: ikonrutan 120 med ikonrutans hörn; fel och kompakt', async () => {
  await mount(`
    <div class="kh-empty" id="a"><div class="kh-empty__message"><div class="kh-empty__tile"></div><h3 class="kh-empty__title">Tomt</h3></div></div>
    <div class="kh-empty kh-empty--error" id="b"><div class="kh-empty__message"><div class="kh-empty__tile"></div></div></div>
    <div class="kh-empty kh-empty--compact" id="c"><div class="kh-empty__message"><div class="kh-empty__tile"></div></div></div>`);
  assert.equal((await box('#a .kh-empty__tile')).width, 120);
  assert.equal(await style('#a .kh-empty__tile', 'border-radius'), `${tokens.radius.iconTile}px`);
  assert.equal(await style('#b .kh-empty__tile', 'background-color'), await themeColor('--kh-error-container'));
  assert.equal((await box('#c .kh-empty__tile')).width, 48);
  assert.equal(await style('#c .kh-empty__tile', 'border-radius'), `${tokens.radius.smallTile}px`);
});

test('avatar: cirkel 36 i en tryckyta på 48, plupp när ansluten', async () => {
  await mount(`<button class="kh-avatar kh-avatar--online" id="a"><span class="kh-avatar__circle">AB</span></button>
    <button class="kh-avatar" id="b"><span class="kh-avatar__circle">AB</span></button>`);
  assert.equal((await box('#a')).width, 48);
  assert.equal((await box('#a .kh-avatar__circle')).width, 36);
  assert.equal(await style('#a .kh-avatar__circle', 'background-color'), await themeColor('--kh-primary-container'));
  assert.equal(await style('#a', 'width', '::before'), '12px');
  assert.equal(await style('#b', 'content', '::before'), 'none');
});

test('avatar: pluppen är samma gröna i alla appar, ljus eller mörk efter appens color-scheme', async () => {
  await mount('<button class="kh-avatar kh-avatar--online" id="a"><span class="kh-avatar__circle">AB</span></button>');
  const rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
  const dot = () => style('#a', 'background-color', '::before');
  assert.notEqual(await dot(), await themeColor('--kh-primary'), 'inte appens primary');
  await page.evaluate(() => { document.documentElement.style.colorScheme = 'light'; });
  assert.equal(await dot(), rgb(tokens.color.onlineLight));
  await page.evaluate(() => { document.documentElement.style.colorScheme = 'dark'; });
  assert.equal(await dot(), rgb(tokens.color.onlineDark));
  await page.evaluate(() => document.documentElement.style.removeProperty('color-scheme'));
});

test('avatar: utan anslutning en grå ihålig ring på pluppens plats', async () => {
  await mount('<button class="kh-avatar kh-avatar--offline" id="a"><span class="kh-avatar__circle">AB</span></button>');
  assert.equal(await style('#a', 'width', '::before'), '12px');
  assert.equal(await style('#a', 'background-color', '::before'), await themeColor('--kh-background'), 'hålet är ytan');
  assert.match(await style('#a', 'box-shadow', '::before'), /inset/);
  assert.ok((await style('#a', 'box-shadow', '::before')).includes(await themeColor('--kh-outline')), 'ringen i outline');
});

test('textstilarna kommer ur appens variabler', async () => {
  await mount('<p class="kh-text-headline" id="a">Rubrik</p><div class="kh-row"><div class="kh-row__text"><span class="kh-row__title" id="b">T</span></div></div>');
  assert.equal(await style('#a', 'font-size'), '22px');
  assert.equal(await style('#a', 'font-weight'), '800');
  assert.equal(await style('#b', 'font-size'), '16px');
  assert.match(await style('#b', 'font-family'), /Roboto Galleri/);
});

/* ---------- Beteendet (kh.js) ---------- */

/** En färg som [r, g, b] 0–255, oavsett om webbläsaren skriver rgb() eller color(srgb …) (color-mix). */
const rgb = (value) => {
  const srgb = value.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/);
  if (srgb) return srgb.slice(1, 4).map((v) => Math.round(Number(v) * 255));
  return value.match(/\d+(\.\d+)?/g).slice(0, 3).map((v) => Math.round(Number(v)));
};

// Två bildrutor: rullningshändelsen och kh-headers uppdatering har hunnit köras.
const frames = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const scrollTo = async (selector, top) => {
  await page.evaluate(({ selector, top }) => { document.querySelector(selector).scrollTop = top; }, { selector, top });
  await frames();
};
const HEADER = `
  <div id="r" style="block-size: 320px; overflow-y: auto">
    <kh-header id="h">
      <svg class="kh-header__icon" id="icon"></svg>
      <span class="kh-header__name" id="name">Husjakt</span>
      <div class="kh-header__trailing"><button class="kh-avatar" id="konto"><span class="kh-avatar__circle">MK</span></button></div>
      <h1 class="kh-header__title" id="title"><kh-dots></kh-dots><span>Objekt</span></h1>
      <p class="kh-header__subtitle" id="sub">12 hus</p>
    </kh-header>
    <div id="innehall" style="block-size: 900px"></div>
  </div>`;

test('prickar: två prickar; bouncing hoppar med 900 ms period och den andra 150 ms efter; stilla utan animeringar', async () => {
  await mount('<kh-dots id="a"></kh-dots><kh-dots bouncing id="b"></kh-dots>');
  assert.equal(await page.locator('#a > i').count(), 2);
  assert.equal(await style('#a', 'width'), '48px');
  const timing = () => page.evaluate(() => document.getElementById('b').getAnimations({ subtree: true }).map((a) => [a.effect.getTiming().duration, a.effect.getTiming().delay]));
  assert.deepEqual(await timing(), [[900, 0], [900, 150]]);
  assert.equal((await page.evaluate(() => document.getElementById('a').getAnimations({ subtree: true }).length)), 0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  try {
    assert.deepEqual(await timing(), []);
  } finally {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }
});

test('sidhuvud: 144 i vila, krymper med fingret till 64 utan att innehållet hoppar, upphöjt först när innehåll ligger under', async () => {
  await mount(HEADER, { depth: true });
  await frames();
  assert.equal((await box('#h')).height, tokens.header.expanded);
  const contentAt = async () => (await box('#innehall')).top - (await box('#r')).top;
  assert.equal(await contentAt(), tokens.header.expanded);
  assert.deepEqual(rgb(await style('#h', 'background-color')), rgb(await themeColor('--kh-background')));

  await scrollTo('#r', 40);
  assert.equal((await box('#h')).height, tokens.header.expanded - 40);
  assert.equal(await contentAt(), tokens.header.expanded - 40, 'innehållet följer fingret');
  assert.equal(await page.evaluate(() => document.getElementById('h').collapsedFraction), 0.5);
  assert.equal(await style('#name', 'opacity'), '0', 'appnamnet har tonat bort på första 40 %');
  assert.equal(await page.evaluate(() => document.getElementById('h').hasAttribute('data-raised')), false);

  await scrollTo('#r', tokens.header.expanded - tokens.header.collapsed);
  assert.equal((await box('#h')).height, tokens.header.collapsed);
  assert.equal(await page.evaluate(() => document.getElementById('h').hasAttribute('data-raised')), false, 'ihopfällt men inget under än');
  assert.equal(await style('#title', 'font-size'), '18px', 'rubriken i section-title');
  assert.equal((await box('#icon')).width, tokens.header.collapsedAppIcon);
  // Rubriken bredvid ikonen, mitt i den smala raden.
  const title = await box('#title');
  const header = await box('#h');
  assert.equal(title.left - header.left, tokens.spacing.l + tokens.header.collapsedAppIcon + tokens.spacing.m);
  assert.ok(Math.abs(title.top + title.height / 2 - (header.top + tokens.header.collapsed / 2)) <= 1);

  await scrollTo('#r', 200);
  await page.waitForTimeout(250);
  assert.equal((await box('#h')).height, tokens.header.collapsed);
  assert.equal(await page.evaluate(() => document.getElementById('h').hasAttribute('data-raised')), true);
  assert.deepEqual(rgb(await style('#h', 'background-color')), rgb(await themeColor('--kh-card')));
  assert.match(await style('#h', 'box-shadow'), /15px/);

  await scrollTo('#r', 0);
  await page.waitForTimeout(250);
  assert.equal((await box('#h')).height, tokens.header.expanded, 'fälls ut högst upp');
  assert.deepEqual(rgb(await style('#h', 'background-color')), rgb(await themeColor('--kh-background')));
});

const VERSION_HEADER = HEADER.replace('<span class="kh-header__name" id="name">Husjakt</span>', '<span class="kh-header__name" id="name">Husjakt</span><span class="kh-header__version" id="version">0.2.0</span>');

test('sidhuvud med version: versionen står efter namnets text, på samma baslinje, litet och dämpat', async () => {
  await mount(VERSION_HEADER);
  await frames();
  const name = await box('#name');
  const version = await box('#version');
  assert.equal(await page.locator('#version[data-fits]').count(), 1);
  const textWidth = await page.evaluate(() => { const range = document.createRange(); range.selectNodeContents(document.querySelector('#name')); return range.getBoundingClientRect().width; });
  assert.ok(Math.abs(version.left - (name.left + textWidth + tokens.spacing.xs)) <= 1, 'efter namnets text, ett xs-avstånd bort');
  const baselines = await page.evaluate(() => ['#name', '#version'].map((id) => {
    const element = document.querySelector(id);
    const range = document.createRange();
    range.selectNodeContents(element);
    const probe = document.createElement('span');
    probe.style.cssText = 'display: inline-block; inline-size: 0; block-size: 0';
    range.collapse(false);
    range.insertNode(probe);
    const y = probe.getBoundingClientRect().bottom;
    probe.remove();
    return y;
  }));
  assert.ok(Math.abs(baselines[0] - baselines[1]) <= 1.5, `samma baslinje (${baselines})`);
  const small = await page.evaluate(() => [getComputedStyle(document.querySelector('#name')).fontSize, getComputedStyle(document.querySelector('#version')).fontSize].map(parseFloat));
  assert.ok(small[1] < small[0], 'mindre än namnet');
  assert.deepEqual(rgb(await style('#version', 'color')), rgb(await themeColor('--kh-on-surface-variant')));
});

test('sidhuvud med version: tonar bort med namnet och följer det när sidan rullar', async () => {
  await mount(VERSION_HEADER);
  await frames();
  assert.equal(await style('#version', 'opacity'), '1');
  await scrollTo('#r', tokens.header.expanded - tokens.header.collapsed);
  assert.equal(await style('#version', 'opacity'), '0');
  assert.equal(await style('#name', 'opacity'), '0');
});

test('sidhuvud med version: ryms den inte bredvid ett helt namn lämnas den bort helt, namnet orört', async () => {
  await mount(`<div style="inline-size: 200px">${VERSION_HEADER}</div>`);
  await frames();
  assert.equal(await page.locator('#version[data-fits]').count(), 0);
  assert.equal(await style('#version', 'visibility'), 'hidden');
  const name = await page.evaluate(() => { const e = document.querySelector('#name'); return e.scrollWidth <= e.clientWidth; });
  assert.ok(name, 'namnet kapas inte för versionen');
});

test('sidhuvud utan version ser ut som förut', async () => {
  await mount(HEADER);
  await frames();
  assert.equal(await page.locator('#r .kh-header__version').count(), 0);
});

test('sidhuvud utan djup: en hårfin linje i stället för skuggan', async () => {
  await mount(HEADER);
  await scrollTo('#r', 200);
  await page.waitForTimeout(250);
  assert.match(await style('#h', 'box-shadow'), /0px -1px 0px 0px inset/);
});

test('sidhuvud i en spalt: med --kh-page-max står innehållet i spalten och bakgrunden kant i kant', async () => {
  await mount(`<div style="inline-size: 1000px; --kh-page-max: 600px">${HEADER.replace('<div class="kh-header__trailing">', '<div class="kh-header__trailing" id="trail">')}</div>`);
  await frames();
  const h = await box('#h');
  const inset = (1000 - 600) / 2;
  assert.equal(h.width, 1000, 'bakgrunden över hela bredden');
  assert.equal((await box('#icon')).left - h.left, inset);
  assert.equal((await box('#title')).left - h.left, inset);
  assert.equal((await box('#sub')).left - h.left, inset);
  assert.equal(h.right - (await box('#trail')).right, inset - tokens.spacing.l + tokens.spacing.xs);
  await scrollTo('#r', tokens.header.expanded - tokens.header.collapsed);
  assert.equal((await box('#title')).left - h.left, inset + tokens.header.collapsedAppIcon + tokens.spacing.m, 'ihopfälld bredvid ikonen i spalten');
});

test('sidhuvud: en spalt bredare än fönstret ger samma marginal som utan spalt', async () => {
  await mount(`<div style="inline-size: 360px; --kh-page-max: 1200px">${HEADER}</div>`);
  await frames();
  const h = await box('#h');
  assert.equal((await box('#icon')).left - h.left, tokens.spacing.l);
  assert.equal((await box('#title')).left - h.left, tokens.spacing.l);
});

test('topprad i en spalt: pilen och åtgärderna följer spaltens kanter', async () => {
  await mount(`<div style="inline-size: 1000px; --kh-page-max: 600px">
      <header class="kh-topbar" id="t"><button class="kh-icon-btn" id="pil" aria-label="Tillbaka"><svg></svg></button><h1 class="kh-topbar__title">Huset</h1><div class="kh-topbar__actions"><button class="kh-btn kh-btn--primary kh-btn--compact" id="spara">Spara</button></div></header>
    </div>`);
  const t = await box('#t');
  assert.equal(t.width, 1000);
  assert.equal((await box('#pil')).x - t.x, 200 - tokens.spacing.l + tokens.spacing.xs);
  assert.equal(t.right - (await box('#spara')).right, 200 - tokens.spacing.l + tokens.spacing.xs);
});

test('sidan: .kh-page har marginalen --kh-space-l, och mer när spalten är smalare än fönstret', async () => {
  await mount('<div style="inline-size: 1000px; --kh-page-max: 600px"><div class="kh-page" id="a"><p id="pa">x</p></div></div><div style="inline-size: 360px"><div class="kh-page" id="b"><p id="pb">x</p></div></div>');
  assert.equal((await box('#pa')).width, 600);
  assert.equal((await box('#pa')).left - (await box('#a')).left, 200);
  assert.equal((await box('#pb')).left - (await box('#b')).left, tokens.spacing.l);
});

test('ramen: från 840 ett kort 600 brett med skugga, rullningen och det fasta i kortet; smalare som telefonen', async () => {
  const url = pathToFileURL(join(root, 'gallery', 'ram.html')).href;
  const wide = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const narrow = await browser.newPage({ viewport: { width: 440, height: 900 } });
  try {
    await wide.goto(`${url}?tema=ljust`);
    const rect = (p, selector) => p.evaluate((selector) => document.querySelector(selector).getBoundingClientRect().toJSON(), selector);
    const css = (p, selector, prop) => p.evaluate(({ selector, prop }) => getComputedStyle(document.querySelector(selector)).getPropertyValue(prop), { selector, prop });
    const frame = await rect(wide, '#ram');
    assert.deepEqual([frame.left, frame.top, frame.width, frame.height], [340, tokens.spacing.xxl, 600, 800 - 2 * tokens.spacing.xxl]);
    assert.equal(await css(wide, '#ram', 'border-top-left-radius'), `${tokens.radius.menu}px`);
    assert.notEqual(await css(wide, '#ram', 'box-shadow'), 'none');
    assert.notEqual(await css(wide, 'body', 'background-color'), await css(wide, '#ram', 'background-color'), 'bakgrunden runt kortet skiljer sig från appens');
    const bar = await rect(wide, '#flikar');
    assert.ok(bar.left >= frame.left && bar.right <= frame.right, 'flikraden inom kortets bredd');
    assert.equal(bar.bottom, frame.bottom - tokens.spacing.l, 'flikraden vid kortets underkant');
    const height = () => wide.evaluate(() => document.querySelector('kh-header').getBoundingClientRect().height);
    assert.equal(await height(), 144);
    await wide.evaluate(() => { document.getElementById('ram').scrollTop = 400; });
    await wide.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(await height(), 64, 'sidhuvudet krymper när kortet rullas');
    assert.equal(await wide.evaluate(() => scrollY), 0, 'sidan själv rullar inte');
    assert.equal(await wide.evaluate(() => document.documentElement.scrollHeight), 800, 'sidan är inte högre än fönstret, också med min-height: 100dvh på body');

    await narrow.goto(`${url}?tema=ljust`);
    const small = await rect(narrow, '#ram');
    assert.deepEqual([small.left, small.top, small.width], [0, 0, 440]);
    assert.equal(await css(narrow, '#ram', 'box-shadow'), 'none');
    assert.equal(await css(narrow, '#ram', 'overflow-y'), 'visible');
    assert.equal((await rect(narrow, '#flikar')).bottom, 900 - tokens.spacing.l, 'flikraden vid fönstrets underkant som förut');
  } finally {
    await wide.close();
    await narrow.close();
  }
});

test('kortrutnät: en spalt under 600, annars så många spalter om minst 300 som ryms', async () => {
  const columns = () => page.evaluate(() => getComputedStyle(document.getElementById('g')).gridTemplateColumns.split(' ').length);
  const GRID = (width, min = '') => `<div style="inline-size: ${width}px"><div class="kh-grid" id="g" style="${min}">${'<div class="kh-card">x</div>'.repeat(5)}</div></div>`;
  try {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mount(GRID(1200));
    assert.equal(await columns(), 3);
    assert.equal(await style('#g', 'row-gap'), `${tokens.spacing.l}px`);
    await mount(GRID(652));
    assert.equal(await columns(), 2);
    await page.setViewportSize({ width: 599, height: 900 });
    await mount(GRID(560, '--kh-grid-min: 200px'));
    assert.equal(await columns(), 1, 'kompakt fönster: en spalt även med smalare kort');
  } finally {
    await page.setViewportSize({ width: 440, height: 900 });
  }
  await mount(GRID(408));
  assert.equal(await columns(), 1);
});

const TOOLBAR = `
  <kh-toolbar id="t">
    <div class="kh-toolbar__tabs">
      <button class="kh-toolbar__tab" id="t0" aria-selected="true"><svg></svg><span class="kh-toolbar__label">Objekt</span></button>
      <button class="kh-toolbar__tab" id="t1" aria-selected="false"><svg></svg><span class="kh-toolbar__label">Karta</span><span class="kh-toolbar__badge">3</span></button>
    </div>
    <button class="kh-toolbar__action" id="plus" popovertarget="m"><svg></svg></button>
  </kh-toolbar>
  <div class="kh-menu" id="m" popover><button class="kh-menu__item" id="val">Klistra in</button></div>`;

test('topprad: 64 hög och fast överst, pilen 4 från kanten, rubriken 56 in och avkortad, åtgärderna 4 från högerkanten', async () => {
  await mount(`<div id="rull" style="block-size: 200px; overflow-y: auto; inline-size: 360px">
      <header class="kh-topbar" id="t"><button class="kh-icon-btn kh-icon-btn--tonal" id="pil" aria-label="Tillbaka"><svg><use href="#i-arrow-back"/></svg></button><h1 class="kh-topbar__title" id="rubrik"><kh-dots></kh-dots><span id="text">En mycket lång rubrik som inte får plats på en rad i toppraden</span></h1><div class="kh-topbar__actions"><button class="kh-btn kh-btn--primary kh-btn--compact" id="spara">Spara</button></div></header>
      <header class="kh-topbar" id="u"><h1 class="kh-topbar__title" id="utan">Utan pil</h1></header>
      <div style="block-size: 600px"></div>
    </div>`);
  const t = await box('#t');
  assert.equal(t.height, tokens.header.collapsed);
  assert.equal((await box('#pil')).x - t.x, 4);
  assert.equal((await box('#rubrik')).x - t.x, 56);
  assert.equal((await box('#utan')).x - t.x, 16, 'utan pil börjar rubriken 16 in');
  assert.equal(t.right - (await box('#spara')).right, 4);
  assert.equal(`${(await box('#text')).height}px`, await style('#rubrik', 'line-height'), 'en rad');
  assert.ok(await page.evaluate(() => { const e = document.getElementById('text'); return e.scrollWidth > e.clientWidth; }), 'avkortad');
  assert.equal(await style('#rubrik', 'font'), await page.evaluate(() => { const p = document.createElement('i'); p.className = 'kh-text-section-title'; document.body.append(p); const f = getComputedStyle(p).font; p.remove(); return f; }), 'rubriken i sectionTitle');
  assert.equal(await style('#t', 'background-color'), await themeColor('--kh-background'));
  await page.evaluate(() => { document.getElementById('rull').scrollTop = 150; });
  assert.equal((await box('#t')).y, (await box('#rull')).y, 'står kvar överst när sidan rullar');
});

test('flikrad: vald flik visar namnet i primärfärgen, ett tryck byter flik och meddelar kh-select', async () => {
  await mount(TOOLBAR);
  await page.waitForTimeout(350);
  assert.equal(await style('#t0', 'background-color'), await themeColor('--kh-primary'));
  assert.ok((await box('#t0 .kh-toolbar__label')).width > 0);
  assert.equal((await box('#t1 .kh-toolbar__label')).width, 0);
  assert.equal((await box('#t1')).height, 48);
  assert.equal((await box('#t .kh-toolbar__tabs')).height, 64);
  assert.equal(await style('#t1 .kh-toolbar__badge', 'display'), 'grid');
  const selected = page.evaluate(() => new Promise((done) => document.getElementById('t').addEventListener('kh-select', (e) => done(e.detail.index), { once: true })));
  await page.click('#t1');
  assert.equal(await selected, 1);
  await page.waitForTimeout(350);
  assert.equal(await page.getAttribute('#t0', 'aria-selected'), 'false');
  assert.equal(await page.getAttribute('#t1', 'aria-selected'), 'true');
  assert.equal((await box('#t0 .kh-toolbar__label')).width, 0);
  assert.equal(await style('#t1 .kh-toolbar__badge', 'display'), 'none', 'märket bara på ovald flik');
});

test('flikrad: huvudknappen öppnar menyn ovanför sig, och ett val stänger den', async () => {
  // Plats ovanför, som när raden står längst ned på skärmen (annars fälls menyn under knappen).
  await mount(`<div style="block-size: 400px"></div>${TOOLBAR}`);
  const plus = await box('#plus');
  assert.equal(plus.width, 56);
  assert.equal(await style('#plus', 'background-color'), await themeColor('--kh-secondary'));
  await page.click('#plus');
  assert.equal(await page.evaluate(() => document.getElementById('m').matches(':popover-open')), true);
  await page.waitForFunction(() => document.getElementById('plus').getAttribute('aria-expanded') === 'true');
  const menu = await box('#m');
  assert.ok(Math.abs(menu.bottom - plus.top) <= 1, `menyn står på knappen (${menu.bottom} mot ${plus.top})`);
  assert.ok(Math.abs(menu.right - plus.right) <= 1, 'menyn linjerar med knappens ytterkant');
  assert.equal(await style('#m', 'border-radius'), `${tokens.radius.menu}px`);
  await page.click('#val');
  assert.equal(await page.evaluate(() => document.getElementById('m').matches(':popover-open')), false);
  await page.waitForFunction(() => document.getElementById('plus').getAttribute('aria-expanded') === 'false');
});

const FAB_TOOLBAR = (extra = '') => `<div style="block-size: 600px"></div>
  <kh-toolbar class="kh-toolbar--fab-menu ${extra}" id="ft">
    <div class="kh-toolbar__tabs"><button class="kh-toolbar__tab" aria-selected="true"><svg></svg><span class="kh-toolbar__label">Idag</span></button></div>
    <button class="kh-toolbar__action" id="fab" popovertarget="fm" aria-label="Logga"><svg><use href="#i-add"/></svg></button>
  </kh-toolbar>
  <div class="kh-menu" id="fm" popover>
    <button class="kh-menu__item" id="f1"><svg><use href="#i-person"/></svg>Mående</button>
    <button class="kh-menu__item" id="f2">Sjukdom utan ikon och med ett mycket långt namn som inte får plats på skärmen</button>
  </div>`;
const fabOpen = () => page.evaluate(() => document.getElementById('fm').matches(':popover-open'));

test('FAB-meny: kapslar i primary ovanför knappen, linjerade med dess ytterkant, krysset där knappen står och slöjan över allt', async () => {
  await mount(FAB_TOOLBAR());
  const fab = await box('#fab');
  await page.click('#fab');
  assert.equal(await fabOpen(), true);
  await page.waitForFunction(() => document.getElementById('fab').getAttribute('aria-expanded') === 'true');
  const menu = await box('#fm');
  assert.deepEqual([menu.x, menu.y, menu.width, menu.height], [0, 0, 440, 900], 'slöjan täcker fönstret');
  assert.equal(await style('#fm', 'background-color'), await page.evaluate(() => {
    const probe = document.createElement('i');
    probe.style.color = 'color-mix(in srgb, var(--kh-background) 78%, transparent)';
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }), 'sidans bakgrund, 78 %');
  const [f1, f2] = [await box('#f1'), await box('#f2')];
  assert.equal(f1.height, 56);
  assert.equal(f2.height, 56);
  assert.equal(await style('#f1', 'border-radius'), '9999px', 'kapsel');
  assert.equal(await style('#f1', 'background-color'), await themeColor('--kh-primary'));
  assert.equal(await style('#f1', 'color'), await themeColor('--kh-on-primary'));
  assert.equal(await style('#f1', 'font-weight'), await page.evaluate(() => { const p = document.createElement('i'); p.style.font = 'var(--kh-type-button)'; document.body.append(p); const w = getComputedStyle(p).fontWeight; p.remove(); return w; }), 'knapptypsnittet');
  assert.equal(f1.right, fab.right, 'högerjusterade mot knappen');
  assert.equal(f2.right, fab.right);
  assert.equal(f2.y - f1.bottom, 8, 'Spacing.s mellan valen');
  assert.equal(fab.y - f2.bottom, 8, 'Spacing.s ovanför knappen');
  assert.equal(f2.x, 16, 'ett långt namn kapas vid sidans luft');
  assert.ok(await page.evaluate(() => { const e = document.getElementById('f2'); return e.scrollWidth > e.clientWidth; }), 'kapat');
  const icon = await box('#f1 svg');
  assert.deepEqual([icon.width, icon.height], [tokens.iconSize.row, tokens.iconSize.row], 'radens ikonstorlek');
  assert.equal(icon.x - f1.x, 16);
  assert.equal(icon.y - f1.y, (56 - tokens.iconSize.row) / 2, 'ikonen mitt i kapseln');
  const close = await box('#fm .kh-menu__close');
  assert.deepEqual([close.x, close.y, close.width, close.height], [fab.x, fab.y, fab.width, fab.height], 'krysset där knappen står');
  assert.equal(await page.getAttribute('#fm .kh-menu__close', 'aria-label'), 'Stäng');
  assert.equal(await style('#fm .kh-menu__close', 'background-color'), await themeColor('--kh-secondary'), 'i huvudknappens färg');
  await page.waitForTimeout(300);
  assert.equal(await style('#fm .kh-menu__close > svg', 'rotate'), '45deg', 'plusset vridet till ett kryss');
  await page.click('#f1');
  assert.equal(await fabOpen(), false, 'ett val stänger');
  await page.waitForFunction(() => document.getElementById('fab').getAttribute('aria-expanded') === 'false');
});

test('FAB-meny: krysset, ett tryck på slöjan och Esc stänger; valen växer fram från 0,8 och tonar in', async () => {
  await mount(FAB_TOOLBAR('kh-toolbar--tertiary'));
  await page.click('#fab');
  const opening = await page.evaluate(() => document.getElementById('f1').getAnimations()
    .map((a) => ({ prop: a.transitionProperty, from: a.effect.getKeyframes()[0] })));
  assert.equal(opening.find((t) => t.prop === 'scale')?.from.scale, '0.8', 'växer från 0,8');
  assert.equal(opening.find((t) => t.prop === 'opacity')?.from.opacity, '0', 'tonar in');
  assert.equal(await style('#fm .kh-menu__close', 'background-color'), await themeColor('--kh-tertiary'), 'krysset följer ActionColor');
  await page.click('#fm .kh-menu__close');
  assert.equal(await fabOpen(), false, 'krysset');
  await page.click('#fab');
  await page.mouse.click(40, 40);
  assert.equal(await fabOpen(), false, 'tryck på slöjan');
  await page.click('#fab');
  await page.keyboard.press('Escape');
  assert.equal(await fabOpen(), false, 'Esc');
});

test('FAB-meny: i RTL linjerar valen med knappens vänsterkant; utan klassen är menyn rullgardinen', async () => {
  await mount(`<div dir="rtl">${FAB_TOOLBAR()}</div>`);
  const fab = await box('#fab');
  await page.click('#fab');
  assert.equal((await box('#f1')).x, fab.x);
  await page.keyboard.press('Escape');
  await mount(FAB_TOOLBAR().replace('kh-toolbar--fab-menu', ''));
  await page.click('#fab');
  assert.equal(await page.evaluate(() => document.getElementById('fm').className), 'kh-menu kh-menu--above', 'rullgardinen som förut');
  assert.equal(await page.evaluate(() => document.querySelector('#fm .kh-menu__close')), null);
  await page.keyboard.press('Escape');
});

test('meny: tonar in och växer från 0,9 ut från knappen, och tonar bara bort när den stängs (AppMenu)', async () => {
  await mount(`<div style="display: flex; justify-content: flex-end; inline-size: 360px">
      <button class="kh-icon-btn" id="ak" popovertarget="am" aria-label="Kontot"><svg></svg></button>
    </div>
    <div class="kh-menu" id="am" popover><button class="kh-menu__item" id="aval">Inställningar</button></div>`);
  const transitions = () => page.evaluate(() => document.getElementById('am').getAnimations()
    .map((a) => ({ prop: a.transitionProperty, from: a.effect.getKeyframes()[0] })));
  await page.click('#ak');
  const opening = await transitions();
  const props = opening.map((t) => t.prop).sort();
  assert.ok(props.includes('opacity') && props.includes('scale'), `in: opacitet och skala (${props})`);
  assert.equal(opening.find((t) => t.prop === 'scale').from.scale, '0.9', 'växer från 0,9');
  assert.equal(await style('#am', 'transform-origin').then((o) => o.split(' ')[1]), '0px', 'från överkanten');
  await menusSettled();
  await page.evaluate(() => document.getElementById('am').hidePopover());
  const closing = (await transitions()).map((t) => t.prop);
  assert.ok(closing.includes('opacity') && !closing.includes('scale'), `ut: bara opacitet (${closing})`);
});

test('skärmbyte: kh-forward glider in den nya vyn från höger och tonar fram, kh-back åt andra hållet (AppTransitions)', async () => {
  for (const [type, inName, outName] of [['kh-forward', 'kh-view-in-end', 'kh-view-out-start'], ['kh-back', 'kh-view-in-start', 'kh-view-out-end']]) {
    const names = await page.evaluate(async (type) => {
      const vt = document.startViewTransition({ update: () => {}, types: [type] });
      await vt.ready;
      const found = document.getAnimations().map((a) => `${a.effect.pseudoElement} ${a.animationName}`);
      vt.skipTransition();
      return found;
    }, type);
    assert.ok(names.includes(`::view-transition-new(root) ${inName}`), `${type}: ny vy ${inName} (${names})`);
    assert.ok(names.includes(`::view-transition-old(root) ${outName}`), `${type}: gammal vy ${outName}`);
  }
});

test('meny vid en knapp: öppnar under knappen linjerad med högerkanten, också när appen öppnar den själv', async () => {
  await mount(`<div style="display: flex; justify-content: flex-end; inline-size: 360px">
      <button class="kh-icon-btn" id="k" popovertarget="km" aria-label="Rösta"><svg></svg></button>
    </div>
    <a href="#lank" style="display: flex; justify-content: flex-end; inline-size: 360px">
      <button class="kh-icon-btn" id="j" popovertarget="jm" aria-label="I en länk"><svg></svg></button>
    </a>
    <div class="kh-menu" id="km" popover><button class="kh-menu__item" role="menuitemradio" aria-checked="false" id="ja">Ja</button></div>
    <div class="kh-menu" id="jm" popover><button class="kh-menu__item" id="jval">Nej</button></div>`);
  const knapp = await box('#k');
  await page.click('#k');
  assert.equal(await page.evaluate(() => document.getElementById('km').matches(':popover-open')), true);
  assert.equal(await page.getAttribute('#k', 'aria-expanded'), 'true');
  const meny = await box('#km');
  assert.ok(Math.abs(meny.top - knapp.bottom) <= 1, `menyn under knappen (${meny.top} mot ${knapp.bottom})`);
  assert.ok(Math.abs(meny.right - knapp.right) <= 1, 'menyn linjerar med knappens högerkant');
  await page.click('#ja');
  assert.equal(await page.evaluate(() => document.getElementById('km').matches(':popover-open')), false, 'ett val stänger menyn');
  assert.equal(await page.getAttribute('#k', 'aria-expanded'), 'false');
  // En knapp i en länk: appen hindrar länken och öppnar menyn själv – förankringen följer ändå med.
  await page.evaluate(() => document.getElementById('j').addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation(); document.getElementById('jm').togglePopover();
  }));
  await page.click('#j');
  const j = await box('#j');
  const jm = await box('#jm');
  assert.equal(await page.evaluate(() => location.hash), '', 'länken följdes inte');
  assert.ok(Math.abs(jm.top - j.bottom) <= 1 && Math.abs(jm.right - j.right) <= 1, 'förankrad vid knappen i länken');
  await page.click('#jval');
});

test('segmentval: ett val i taget, med tryck och pilar, och kh-select', async () => {
  await mount(`<kh-segmented id="s" role="radiogroup">
    <button role="radio" aria-checked="true" id="s0">Ljust</button><button role="radio" aria-checked="false" id="s1">Mörkt</button><button role="radio" aria-checked="false" id="s2">System</button>
  </kh-segmented>`);
  assert.equal(await page.evaluate(() => document.getElementById('s').classList.contains('kh-segmented')), true);
  const events = page.evaluate(() => new Promise((done) => {
    const seen = [];
    document.getElementById('s').addEventListener('kh-select', (e) => { seen.push(e.detail.value); if (seen.length === 2) done(seen); });
  }));
  await page.click('#s1');
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await events, ['Mörkt', 'System']);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#s > *')].map((b) => b.getAttribute('aria-checked'))), ['false', 'false', 'true']);
  assert.equal(await page.evaluate(() => document.activeElement.id), 's2');
});

test('textfält med ikonknapp: knappen 48 i fältet, ikonen 12 från kanten, fältet 56 högt; ett tryck flyttar inte fokus till fältet', async () => {
  await mount('<label class="kh-field" id="f"><input class="kh-field__input" placeholder=" "><span class="kh-field__label">När?</span><button class="kh-icon-btn" type="button" aria-label="Välj" id="fb"><svg><use href="#i-clock"/></svg></button></label>');
  const field = await box('#f');
  const icon = await box('#fb svg');
  const button = await box('#fb');
  assert.equal(field.height, 56);
  assert.equal(button.width, 48);
  assert.equal(Math.round(field.right - icon.right), 12);
  assert.equal(await style('#fb', 'color'), await themeColor('--kh-on-surface-variant'));
  const clicked = page.evaluate(() => new Promise((done) => document.getElementById('fb').addEventListener('click', () => done(true), { once: true })));
  await page.click('#fb');
  assert.equal(await clicked, true);
  assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'INPUT');
});

test('utfällbar rad: utfälld ligger rubrik och innehåll på radens tonade yta med radens hörn, och chevronen vänds', async () => {
  await mount(`<div class="kh-card">
    <div class="kh-foldout" id="fo"><button class="kh-row kh-foldout__header" id="foh" type="button" aria-expanded="false" aria-controls="foc">
      <div class="kh-row__text"><span class="kh-row__title">Uppgifter</span></div><svg class="kh-icon kh-foldout__chevron" id="fop"><use href="#i-expand"/></svg></button>
      <div class="kh-foldout__content" id="foc" hidden><label class="kh-field" id="fof"><input class="kh-field__input" placeholder=" "><span class="kh-field__label">Ny</span></label></div></div></div>`);
  assert.equal(await style('#fo', 'background-color'), 'rgba(0, 0, 0, 0)');
  assert.equal(await style('#foc', 'display'), 'none');
  await page.evaluate(() => { document.getElementById('foh').setAttribute('aria-expanded', 'true'); document.getElementById('foc').hidden = false; });
  // Chevronen vänds på 200 ms.
  await page.waitForTimeout(300);
  assert.equal(await style('#fo', 'background-color'), await themeColor('--kh-row-tint'));
  assert.equal(await style('#fo', 'border-top-left-radius'), `${tokens.radius.card - tokens.spacing.m}px`, 'i ett kort följer hörnet kortets kurva');
  assert.equal(await style('#fof', 'background-color'), await themeColor('--kh-card'), 'fältet behåller sin färg på ytan');
  assert.match(await style('#fop', 'transform'), /^matrix\(-1, /);
  await page.evaluate(() => document.getElementById('fo').style.setProperty('--kh-foldout-surface', 'var(--kh-surface-variant)'));
  await settle();
  assert.equal(await style('#fo', 'background-color'), await themeColor('--kh-surface-variant'), 'appen väljer ytan');
});

test('tryckläget: hovring ger lagret med mus, men inte på en pekskärm (fastnade i Chrome på Android)', async () => {
  const html = '<button class="kh-row" id="hv" type="button"><div class="kh-row__text"><span class="kh-row__title">Rad</span></div></button>';
  await mount(html);
  await page.hover('#hv');
  await settle();
  assert.equal(await style('#hv', 'opacity', '::after'), '0.08');
  const context = await browser.newContext({ viewport: { width: 400, height: 800 }, isMobile: true, hasTouch: true });
  const touch = await context.newPage();
  try {
    await touch.goto(`${gallery}?tema=ljust`);
    await touch.evaluate((html) => document.body.insertAdjacentHTML('afterbegin', html), html);
    await touch.tap('#hv');
    // Trycket (::after 0.1 under :active) tonar bort på 150 ms.
    await touch.waitForTimeout(400);
    assert.equal(await touch.evaluate(() => matchMedia('(hover: hover)').matches), false);
    assert.equal(await touch.evaluate(() => getComputedStyle(document.getElementById('hv'), '::after').opacity), '0');
  } finally {
    await context.close();
  }
});

test('tidsväljare: två hjul i spåret, 100 breda och 120 höga, tal 52 höga; value läses och sätts', async () => {
  await mount('<kh-time-picker id="t" value="07:30"></kh-time-picker>');
  const wheels = await page.evaluate(() => [...document.querySelectorAll('#t .kh-time-picker__wheel')].map((w) => {
    const r = w.getBoundingClientRect();
    return { width: r.width, height: r.height, item: w.firstElementChild.offsetHeight, label: w.getAttribute('aria-label') };
  }));
  assert.deepEqual(wheels, [
    { width: 100, height: 120, item: 52, label: 'Timme' },
    { width: 100, height: 120, item: 52, label: 'Minut' },
  ]);
  assert.equal(await style('#t .kh-time-picker__wheel', 'background-color'), await themeColor('--kh-row-tint'));
  assert.equal(await style('#t .kh-time-picker__wheel', 'border-top-left-radius'), `${tokens.radius.fab}px`);
  assert.equal(await page.evaluate(() => document.getElementById('t').value), '07:30');
  await page.evaluate(() => { document.getElementById('t').value = '23:05'; });
  assert.equal(await page.evaluate(() => document.getElementById('t').value), '23:05');
});

test('tidsväljare: talet i mitten i on-surface, grannarna i outline och mindre', async () => {
  await mount('<kh-time-picker id="t" value="07:30"></kh-time-picker>');
  await settle();
  const items = await page.evaluate(() => {
    const wheel = document.querySelector('#t .kh-time-picker__wheel');
    const middle = wheel.getBoundingClientRect().top + 60;
    return [...wheel.children]
      .map((item) => { const r = item.getBoundingClientRect(); return { text: item.textContent, at: r.top + r.height / 2 - middle, height: r.height, color: getComputedStyle(item).color }; })
      .filter((item) => Math.abs(item.at) < 60);
  });
  assert.deepEqual(items.map((item) => item.text), ['06', '07', '08']);
  assert.equal(items[1].color, await themeColor('--kh-on-surface'));
  assert.equal(items[0].color, await themeColor('--kh-outline'));
  assert.equal(items[2].color, await themeColor('--kh-outline'));
  assert.ok(Math.abs(items[1].height - 52) < 1, 'talet i mitten i full storlek');
  assert.ok(Math.abs(items[0].height - 52 * 32 / 45) < 1, 'grannarna 32/45 av talet');
});

test('tidsväljare: steget avrundar minuterna, också över timgränsen', async () => {
  await mount('<kh-time-picker id="t" step="5" value="09:42"></kh-time-picker>');
  assert.equal(await page.evaluate(() => document.getElementById('t').value), '09:40');
  assert.equal(await page.evaluate(() => document.querySelectorAll('#t .kh-time-picker__wheel')[1].children.length % 12), 0, 'tolv minuter per varv');
  await page.evaluate(() => { document.getElementById('t').value = '23:58'; });
  assert.equal(await page.evaluate(() => document.getElementById('t').value), '00:00');
});

test('tidsväljare: pilarna och ett tryck på en granne rullar ett steg och meddelar change; hjulet går runt', async () => {
  await mount('<kh-time-picker id="t" step="5" value="23:55"></kh-time-picker>');
  const changes = () => page.evaluate(() => new Promise((done) => document.getElementById('t').addEventListener('change', (e) => done(e.target.value), { once: true })));
  let changed = changes();
  await page.focus('#t .kh-time-picker__wheel:last-of-type');
  await page.keyboard.press('ArrowDown');
  assert.equal(await changed, '23:00');
  changed = changes();
  await page.keyboard.press('ArrowUp');
  assert.equal(await changed, '23:55');
  changed = changes();
  const hours = await box('#t .kh-time-picker__wheel');
  await page.mouse.click(hours.left + 50, hours.top + 112);
  assert.equal(await changed, '00:55');
});

test('tidsväljare: musen drar hjulet, en snärt glider längre, ett klick väljer grannen och snäppet står av bara under dragningen', async () => {
  await mount('<kh-time-picker id="t" value="07:30"></kh-time-picker>');
  await settle();
  const value = () => page.evaluate(() => document.getElementById('t').value);
  const minutes = await box('#t .kh-time-picker__wheel:last-of-type');
  const x = minutes.left + 50;
  const y = minutes.top + 60;
  assert.equal(await style('#t .kh-time-picker__wheel', 'cursor'), 'grab');

  // Långsamt tre tal uppåt (156 px): +3, och medan musen är nere står snäppet av.
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let k = 1; k <= 30; k++) {
    await page.mouse.move(x, y - k * 5.2);
    await page.waitForTimeout(16);
  }
  assert.equal(await style('#t .kh-time-picker__wheel:last-of-type', 'scroll-snap-type'), 'none');
  assert.equal(await style('#t .kh-time-picker__wheel:last-of-type', 'cursor'), 'grabbing');
  await page.waitForTimeout(200);
  await page.mouse.up();
  await page.waitForFunction(() => document.getElementById('t').value === '07:33');
  await settle();
  assert.equal(await style('#t .kh-time-picker__wheel:last-of-type', 'scroll-snap-type'), 'y mandatory');

  // Samma sträcka nedåt med snärt (fort och släppt i rörelse) går längre än tre tal, men högst 30 till. Händelserna skickas
  // i sidan, så att farten inte beror på hur fort provet hinner flytta musen.
  await page.evaluate(({ x, y }) => {
    const wheel = document.querySelector('#t .kh-time-picker__wheel:last-of-type');
    wheel.setPointerCapture = () => {};
    const fire = (type, dy) => wheel.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'mouse', pointerId: 1, button: 0, clientX: x, clientY: y + dy }));
    fire('pointerdown', 0);
    for (const dy of [40, 80, 120, 156]) fire('pointermove', dy);
    fire('pointerup', 156);
    delete wheel.setPointerCapture;
  }, { x, y });
  await page.waitForFunction(() => !document.querySelector('#t .kh-time-picker__wheel--dragging'));
  await wheelsStill();
  // Dragningen själv är tre tal (från :33); glidningen efter är högst FLING_MAX = 30 till.
  const moved = (33 - Number((await value()).slice(3)) + 60) % 60;
  assert.ok(moved > 3 && moved <= 33, `snärten gick längre än tre tal och högst 30 till: ${await value()}`);

  // Ett klick utan rörelse på talet under väljer det.
  const before = await value();
  const hours = await box('#t .kh-time-picker__wheel');
  await page.mouse.click(hours.left + 50, hours.top + 112);
  await page.waitForFunction(() => document.getElementById('t').value.startsWith('08'));
  assert.equal((await value()).slice(3), before.slice(3), 'klicket på timmarna rör inte minuterna');
});

test('tidsväljare: i en stängd dialog visar hjulen rätt tid när dialogen öppnas', async () => {
  await mount('<dialog class="kh-dialog" id="d"><h2 class="kh-dialog__title">Välj tid</h2><kh-time-picker id="t"></kh-time-picker></dialog>');
  await page.evaluate(() => { document.getElementById('t').value = '18:15'; document.getElementById('d').showModal(); });
  await settle();
  const middle = await page.evaluate(() => [...document.querySelectorAll('#t .kh-time-picker__wheel')].map((wheel) => {
    const center = wheel.getBoundingClientRect().top + 60;
    return [...wheel.children].find((item) => { const r = item.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - center) < 2; })?.textContent;
  }));
  assert.deepEqual(middle, ['18', '15']);
  assert.equal(await style('#d .kh-dialog__title', 'font'), await page.evaluate(() => { const p = document.createElement('i'); p.className = 'kh-text-headline'; document.body.append(p); const f = getComputedStyle(p).font; p.remove(); return f; }), 'rubriken i headline som övriga dialoger');
  await page.evaluate(() => document.getElementById('d').close());
});

test('dra ned: efter tröskeln meddelas kh-refresh och prickarna står kvar tills uppdateringen är klar; före tröskeln inget', async () => {
  const touchPage = await browser.newPage({ viewport: { width: 440, height: 900 }, hasTouch: true });
  try {
    await touchPage.clock.install();
    await touchPage.goto(`${gallery}?tema=ljust`);
    await touchPage.evaluate(() => {
      document.body.innerHTML = '<div id="r" style="block-size: 400px; overflow-y: auto"><kh-refresh id="k"><div style="block-size: 1200px"></div></kh-refresh></div>';
      window.refreshes = 0;
      // Galleriets eget prov svarar på kh-refresh; här svarar provet självt.
      document.getElementById('r').addEventListener('kh-refresh', (e) => { e.stopPropagation(); window.refreshes++; });
    });
    const pull = (distance) => touchPage.evaluate((distance) => {
      const target = document.getElementById('k');
      const touch = (y) => new Touch({ identifier: 1, target, clientX: 200, clientY: y });
      const fire = (type, y) => target.dispatchEvent(new TouchEvent(type, {
        bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [touch(y)], changedTouches: [touch(y)]
      }));
      fire('touchstart', 100);
      for (let y = 100; y <= 100 + distance; y += 20) fire('touchmove', y);
      fire('touchend', 100 + distance);
    }, distance);
    const state = () => touchPage.evaluate(() => document.getElementById('k').dataset.state ?? null);
    const visible = () => touchPage.evaluate(() => getComputedStyle(document.querySelector('#k > .kh-refresh__indicator')).visibility);

    // 100 px finger = 50 i dragning: under tröskeln 80.
    await pull(100);
    assert.equal(await touchPage.evaluate(() => window.refreshes), 0);
    assert.equal(await state(), null);

    await pull(200);
    assert.equal(await touchPage.evaluate(() => window.refreshes), 1);
    assert.equal(await state(), 'refreshing');
    assert.equal(await visible(), 'visible');
    await touchPage.evaluate(() => document.getElementById('k').setAttribute('refreshing', ''));
    await touchPage.clock.fastForward(6000);
    assert.equal(await state(), 'refreshing', 'står kvar så länge appen uppdaterar');
    await touchPage.evaluate(() => document.getElementById('k').removeAttribute('refreshing'));
    assert.equal(await state(), null);

    // En dragning som appen aldrig svarar på släpps efter 5 s.
    await pull(200);
    await touchPage.clock.fastForward(5100);
    assert.equal(await state(), null);

    // En uppdatering appen startat själv visar inga prickar här.
    await touchPage.evaluate(() => document.getElementById('k').setAttribute('refreshing', ''));
    assert.equal(await state(), null);

    // Rullad en bit ned: ingen dragning.
    await touchPage.evaluate(() => { document.getElementById('k').removeAttribute('refreshing'); document.getElementById('r').scrollTop = 50; });
    await pull(200);
    assert.equal(await touchPage.evaluate(() => window.refreshes), 2);
  } finally {
    await touchPage.close();
  }
});

test('svep åt vänster: efter en tredjedel eller ett snabbt drag meddelas kh-swipe och raden glider tillbaka; kort, åt höger eller lodrätt inget', async () => {
  const touchPage = await browser.newPage({ viewport: { width: 440, height: 900 }, hasTouch: true });
  try {
    await touchPage.goto(`${gallery}?tema=ljust`);
    await touchPage.evaluate(() => {
      document.body.innerHTML = '<div class="kh-card" style="inline-size: 360px; margin: 40px"><kh-swipe id="s" label="Radera"><div class="kh-row" id="r"><div class="kh-row__text"><span class="kh-row__title">Promenad</span></div></div></kh-swipe></div>';
      window.swipes = 0;
      document.getElementById('s').addEventListener('kh-swipe', () => { window.swipes++; });
    });
    const drag = (dx, dy = 0, startX = 300) => touchPage.evaluate(({ dx, dy, startX }) => {
      const target = document.getElementById('r');
      const touch = (x, y) => new Touch({ identifier: 1, target, clientX: x, clientY: y });
      const fire = (type, x, y) => target.dispatchEvent(new TouchEvent(type, {
        bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [touch(x, y)], changedTouches: [touch(x, y)]
      }));
      const steps = 10;
      fire('touchstart', startX, 60);
      for (let i = 1; i <= steps; i++) fire('touchmove', startX + (dx * i) / steps, 60 + (dy * i) / steps);
      fire('touchend', startX + dx, 60 + dy);
    }, { dx, dy, startX });
    const swipes = () => touchPage.evaluate(() => window.swipes);

    await drag(-30);
    assert.equal(await swipes(), 0, 'under 40 px räcker inte ens ett snabbt drag');
    await drag(-160);
    assert.equal(await swipes(), 1);
    assert.equal(await touchPage.evaluate(() => document.getElementById('s').style.getPropertyValue('--kh-swipe-offset')), '0px', 'raden glider tillbaka');
    await drag(160);
    assert.equal(await swipes(), 1, 'åt höger tar aldrig bort');
    await drag(-30, 200);
    assert.equal(await swipes(), 1, 'lodrätt är rullning');
    await drag(-200, 0, 430);
    assert.equal(await swipes(), 1, 'inget svep från kantzonen');
    assert.equal(await touchPage.evaluate(() => document.getElementById('s').dataset.ownSwipe), 'left');
    assert.equal(await touchPage.evaluate(() => document.querySelector('#s > .kh-swipe__background').textContent), 'Radera');
  } finally {
    await touchPage.close();
  }
});

test('rad som går att radera: Radera i felfärgen sist bland radens knappar; svepets bakgrund felfärgad, dölj i primärtonen', async () => {
  const buttons = await page.evaluate(() => [...document.querySelectorAll('[data-skarmdump="Foldout_radera"] .kh-foldout__actions .kh-btn')].map((b) => b.textContent));
  assert.deepEqual(buttons, ['Bevaka alternativ', 'Radera']);
  assert.equal(await style('[data-skarmdump="Foldout_radera"] .kh-btn--destructive-text', 'color'), await themeColor('--kh-error'));
  assert.equal(await style('[data-skarmdump="Foldout_radera"] .kh-btn--destructive-text', 'background-color'), 'rgba(0, 0, 0, 0)');
  assert.equal(await style('[data-skarmdump="Foldout_radera"] kh-swipe .kh-swipe__background', 'display'), 'none', 'syns bara medan raden dras');
  assert.equal(await style('[data-skarmdump="SwipeToDelete_svept"] kh-swipe .kh-swipe__background', 'background-color'), await themeColor('--kh-error-container'));
  assert.equal(await style('[data-skarmdump="SwipeToDelete_svept"] kh-swipe[tone="hide"] .kh-swipe__background', 'background-color'), await themeColor('--kh-primary-container'));
});

test('svepets ikon ritar biblioteket: papperskorg, arkiv med tone="hide", öga med icon="hide"; appens svg står i stället', async () => {
  const mask = (selector) => page.evaluate((selector) => getComputedStyle(document.querySelector(selector), '::before').getPropertyValue('mask-image'), selector);
  const root = (name) => page.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(), name);
  const bg = '[data-skarmdump="SwipeToDelete_svept"] kh-swipe';
  assert.equal(await mask(`${bg}[label="Radera"] .kh-swipe__background`), await root('--kh-mask-swipe-delete'));
  assert.equal(await mask(`${bg}[label="Dölj"] .kh-swipe__background`), await root('--kh-mask-swipe-hide'));
  assert.equal(await mask(`${bg}[label="Arkivera"] .kh-swipe__background`), await root('--kh-mask-swipe-archive'));
  assert.equal(await style(`${bg}[label="Radera"] .kh-swipe__background`, 'content', '::before'), '""');
  assert.equal(await style(`${bg}[label="Radera"] .kh-swipe__background`, 'inline-size', '::before'), `${tokens.iconSize.standard}px`);
  assert.equal(await style('#rorelse-svep .kh-swipe__background', 'content', '::before'), 'none', 'appens svg och ingen ikon till');
});

test('raderbar rad i en utfälld rad: stängd på den tonade ytan, öppen på kortets yta, indragen', async () => {
  const rows = '[data-skarmdump="Foldout_inre"] kh-swipe.kh-swipe--in-foldout';
  const [closed, open] = await page.evaluate((rows) => {
    const [a, b] = document.querySelectorAll(rows);
    return [a, b].map((s) => getComputedStyle(s.querySelector(':scope > .kh-foldout')).backgroundColor);
  }, rows);
  assert.equal(closed, await style('[data-skarmdump="Foldout_inre"] .kh-foldout:has(> [aria-controls="fold-i"])', 'background-color'), 'stängd = den yttre radens tonade yta');
  assert.equal(open, await themeColor('--kh-card'));
  assert.notEqual(closed, open);
  assert.equal(await style(rows, 'margin-inline-start'), `${tokens.spacing.s}px`);
  // En vanlig rad (Husjakts annonslänk) i samma läge är också platt.
  await mount('<div class="kh-foldout" style="--kh-foldout-surface: rgb(1, 2, 3)"><button class="kh-row kh-foldout__header" aria-expanded="true">x</button><div class="kh-foldout__content"><kh-swipe class="kh-swipe--in-foldout" label="Radera"><a class="kh-row" id="lank" href="#">Länk</a></kh-swipe></div></div>');
  assert.equal(await style('#lank', 'background-color'), 'rgb(1, 2, 3)');
});

test('Radera i felfärgen lyfts inte av djupet, som AppButton', async () => {
  await mount('<button class="kh-btn kh-btn--destructive-text" id="a">Radera</button><button class="kh-btn kh-btn--destructive" id="b">Radera</button>', { depth: true });
  assert.equal(await style('#a', 'box-shadow'), 'none');
  assert.equal(await style('#a', 'background-image'), 'none');
  assert.notEqual(await style('#b', 'box-shadow'), 'none', 'den fyllda lyfts fortfarande');
});

test('oskärpa under sidhuvudet: ingen i vila, tonar in med ihopfällningen, 8 suddigt och 24 lång', async () => {
  await mount(HEADER);
  await frames();
  const after = (prop) => style('#h', prop, '::after');
  assert.equal(await after('opacity'), '0', 'i vila syns ingen oskärpa');
  // AppBlur 3.11.1: headerRadius 8 (standardavvikelse 8 × 0,577 + 0,5) och headerFade 24.
  assert.equal(await after('backdrop-filter'), 'blur(5.116px)');
  assert.equal(await after('height'), '24px');
  await scrollTo('#r', 40);
  assert.equal(await after('opacity'), '0.5', 'halvvägs ihopfällt: halvt intonad');
  await scrollTo('#r', 200);
  assert.equal(await after('opacity'), '1');
  const header = await box('#h');
  const blur = await page.evaluate(() => {
    const h = document.getElementById('h');
    return parseFloat(getComputedStyle(h, '::after').top);
  });
  assert.equal(blur, header.height, 'oskärpan börjar vid sidhuvudets nederkant');
  await page.evaluate(() => document.documentElement.style.setProperty('--kh-blur', '0'));
  assert.equal(await after('opacity'), '0', '--kh-blur: 0 stänger av');
  await page.evaluate(() => document.documentElement.style.removeProperty('--kh-blur'));
});

test('oskärpa under toppraden: ingen utan rullning, full efter 24 px', async () => {
  await mount(`<div id="r" style="block-size: 300px; overflow-y: auto"><header class="kh-topbar" id="t"><h1 class="kh-topbar__title"><span>Rätt</span></h1></header><div style="block-size: 1200px"></div></div>`);
  assert.equal(await style('#t', 'opacity', '::after'), '0');
  await page.evaluate(() => { document.getElementById('r').scrollTop = 100; });
  await frames();
  assert.equal(await style('#t', 'opacity', '::after'), '1');
});

test('kryssrad: hela raden kryssar, kakan ersätter ringen, ikryssad är raden klar och tonad utom --plain', async () => {
  await mount(`<div class="kh-card">
    <label class="kh-row kh-check-row" id="a"><span class="kh-row__leading"><input type="checkbox" class="kh-check" id="ka"></span><span class="kh-row__text"><span class="kh-row__title" id="ta">Mjölk</span></span></label>
    <label class="kh-row kh-check-row kh-check-row--plain" id="b"><span class="kh-row__leading"><input type="checkbox" class="kh-check" id="kb" checked></span><span class="kh-row__text"><span class="kh-row__title" id="tb">Ta med</span></span></label></div>`);
  assert.equal((await box('#ka')).width, 40);
  assert.equal((await box('#a .kh-row__leading')).width, 48, 'krysset i en 48 bred plats, så att titlarna linjerar');
  assert.equal(await style('#ka', 'opacity', '::before'), '0', 'okryssad: bara ringen');
  await page.click('#ta');
  assert.equal(await page.evaluate(() => document.getElementById('ka').checked), true, 'ett tryck på titeln kryssar');
  await page.waitForTimeout(400);
  assert.equal(await style('#ka', 'opacity', '::before'), '1');
  assert.match(await style('#ka', 'clip-path', '::before'), /^polygon/);
  assert.equal(await style('#ka', 'border-top-color'), 'rgba(0, 0, 0, 0)', 'ringen borta');
  assert.match(await style('#ta', 'text-decoration-line'), /line-through/);
  assert.equal(await style('#a', 'background-color'), await themeColor('--kh-row-tint'));
  assert.doesNotMatch(await style('#tb', 'text-decoration-line'), /line-through/, '--plain: kryss betyder ta med');
  assert.equal(await style('#b', 'background-color'), 'rgba(0, 0, 0, 0)');
});

test('reglagerad: hela raden växlar, 52 × 32, knoppen växer och flyttas påslagen, inaktiv tonar bara texten', async () => {
  await mount(`<div class="kh-card">
    <label class="kh-row kh-switch-row kh-switch-row--inactive" id="a"><span class="kh-row__text"><span class="kh-row__title" id="t">Påminnelser</span></span><input type="checkbox" role="switch" class="kh-switch" id="s"></label></div>`);
  const s = await box('#s');
  assert.deepEqual([s.width, s.height], [52, 32]);
  assert.equal(await style('#s', 'width', '::before'), '16px');
  await page.click('#t');
  assert.equal(await page.evaluate(() => document.getElementById('s').checked), true);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(350);
  assert.equal(await style('#s', 'width', '::before'), '24px');
  assert.equal(await style('#s', 'background-color'), await themeColor('--kh-primary'));
  assert.equal(await style('#a .kh-row__text', 'opacity'), '0.55');
  assert.equal(await style('#s', 'opacity'), '1', 'växeln tonas inte ned');
});

test('stegare: − och + inom gränserna, change, knappen vid gränsen av, namn ur label, format', async () => {
  await mount('<kh-stepper id="q" value="1" min="0" max="2" label="portioner"></kh-stepper>');
  const minus = '#q .kh-stepper__button--decrease';
  const plus = '#q .kh-stepper__button--increase';
  assert.equal(await page.getAttribute(minus, 'aria-label'), 'Minska portioner');
  assert.equal(await page.getAttribute(plus, 'aria-label'), 'Öka portioner');
  assert.equal((await box(minus)).width, 44);
  await page.evaluate(() => {
    window.stegen = [];
    document.getElementById('q').addEventListener('change', (e) => window.stegen.push(e.target.value));
  });
  await page.click(plus);
  assert.equal(await page.textContent('#q .kh-stepper__value'), '2');
  assert.equal(await page.isDisabled(plus), true, 'vid max går det inte att öka');
  await page.click(minus);
  await page.click(minus);
  assert.equal(await page.isDisabled(minus), true);
  assert.deepEqual(await page.evaluate(() => window.stegen), [2, 1, 0]);
  await page.evaluate(() => { document.getElementById('q').format = (v) => (v === 0 ? 'Ingen spärr' : `${v} h`); });
  assert.equal(await page.textContent('#q .kh-stepper__value'), 'Ingen spärr');
  await page.evaluate(() => document.getElementById('q').style.setProperty('--kh-stepper-button', '48px'));
  assert.equal((await box(minus)).width, 48);
  assert.equal(await style('#q', 'background-color'), await themeColor('--kh-row-tint'));
});

/* ---------- Sidhuvudet utan kh.js (ren CSS) ---------- */

// Sidan utan kh.js (bare): <kh-header> förblir odefinierat, och ihopfällningen är kh.css rullningsdrivna animering.

/** Monterar [html] överst i [target] (kh.js-galleriet eller sidan utan) och väntar två bildrutor. */
const mountIn = async (target, html) => {
  await target.evaluate((html) => {
    document.getElementById('prov')?.remove();
    const frame = document.createElement('div');
    frame.id = 'prov';
    frame.className = 'kh-depth';
    frame.innerHTML = html;
    document.body.prepend(frame);
    scrollTo(0, 0);
  }, html);
  await target.evaluate(() => document.fonts.ready);
  await target.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};
const scrollIn = async (target, top) => {
  await target.evaluate((top) => { document.getElementById('r').scrollTop = top; }, top);
  await target.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};
const boxIn = (target, selector) => target.evaluate((selector) => document.querySelector(selector).getBoundingClientRect().toJSON(), selector);
const styleIn = (target, selector, prop) => target.evaluate(({ selector, prop }) => getComputedStyle(document.querySelector(selector)).getPropertyValue(prop), { selector, prop });
// Prickarna har sina <i> i koden: utan kh.js lägger ingen dit dem.
const BARE_HEADER = VERSION_HEADER.replace('<kh-dots></kh-dots>', '<kh-dots><i></i><i></i></kh-dots>');
/** Ritas elementet? position-visibility döljer utan att ändra visibility, så frågan ställs till träffytan. */
const drawn = (target, selector) =>
  target.evaluate((selector) => {
    const element = document.querySelector(selector);
    const rect = element.getBoundingClientRect();
    return document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) === element;
  }, selector);

test('sidhuvud utan kh.js: odefinierat, 144 i vila, 64 efter 80 px rullning utan att innehållet hoppar, rubriken krymper', async () => {
  const p = bare.page;
  await mountIn(p, BARE_HEADER);
  assert.equal(await p.evaluate(() => document.getElementById('h').matches(':defined')), false);
  const contentAt = async () => (await boxIn(p, '#innehall')).top - (await boxIn(p, '#r')).top;
  assert.equal((await boxIn(p, '#h')).height, tokens.header.expanded);
  assert.equal(await contentAt(), tokens.header.expanded);
  assert.equal(await styleIn(p, '#title', 'font-size'), '34px', 'rubriken i screen-title');
  const title = await boxIn(p, '#title');
  const sub = await boxIn(p, '#sub');
  assert.ok(Math.abs(sub.top - title.bottom) <= 0.5, 'undertiteln direkt under rubriken');

  await scrollIn(p, 40);
  assert.equal((await boxIn(p, '#h')).height, tokens.header.expanded - 40);
  assert.equal(await contentAt(), tokens.header.expanded - 40, 'innehållet följer fingret');
  assert.equal(await styleIn(p, '#title', 'font-size'), '26px', 'halvvägs mellan 34 och 18');
  assert.equal(await styleIn(p, '#name', 'opacity'), '0');
  assert.ok(Math.abs((await boxIn(p, '#sub')).top - (await boxIn(p, '#title')).bottom) <= 0.5, 'undertiteln följer rubriken');

  await scrollIn(p, tokens.header.expanded - tokens.header.collapsed);
  const h = await boxIn(p, '#h');
  assert.equal(h.height, tokens.header.collapsed);
  assert.equal(await styleIn(p, '#title', 'font-size'), '18px', 'rubriken i section-title');
  assert.equal((await boxIn(p, '#icon')).width, tokens.header.collapsedAppIcon);
  const collapsed = await boxIn(p, '#title');
  assert.equal(collapsed.left - h.left, tokens.spacing.l + tokens.header.collapsedAppIcon + tokens.spacing.m, 'bredvid ikonen');
  assert.ok(Math.abs(collapsed.top + collapsed.height / 2 - (h.top + tokens.header.collapsed / 2)) <= 1, 'mitt i den smala raden');
  assert.deepEqual(rgb(await styleIn(p, '#h', 'background-color')), rgb(await styleIn(p, 'body', 'background-color')), 'inte upphöjt än');
  assert.equal(await styleIn(p, '#h', '--kh-header-lift'), '0', 'ihopfällt men inget under än');

  await scrollIn(p, 200);
  assert.equal((await boxIn(p, '#h')).height, tokens.header.collapsed);
  assert.equal(await styleIn(p, '#h', '--kh-header-lift'), '1', 'upphöjt när innehåll ligger under');
  assert.match(await styleIn(p, '#h', 'box-shadow'), /15px/);
  assert.deepEqual(rgb(await styleIn(p, '#h', 'background-color')), rgb(await styleIn(p, '.kh-card', 'background-color')), 'kortens färg');

  await scrollIn(p, 0);
  assert.equal((await boxIn(p, '#h')).height, tokens.header.expanded, 'fälls ut högst upp');
  assert.equal(await styleIn(p, '#h', '--kh-header-lift'), '0');
});

test('sidhuvud utan kh.js: versionen på namnets baslinje efter texten, borta när den inte ryms bredvid ett helt namn', async () => {
  const p = bare.page;
  await mountIn(p, BARE_HEADER);
  const name = await boxIn(p, '#name');
  const version = await boxIn(p, '#version');
  assert.ok(Math.abs(version.left - (name.right + tokens.spacing.xs)) <= 0.5, 'ett xs-avstånd efter namnet');
  // Baslinjen: textens ruta (typsnittets över- och underhäng) plus överhänget ur typsnittets mått.
  const baselines = await p.evaluate(() => ['#name', '#version'].map((id) => {
    const element = document.querySelector(id);
    const range = document.createRange();
    range.selectNodeContents(element);
    const context = document.createElement('canvas').getContext('2d');
    context.font = getComputedStyle(element).font;
    return range.getBoundingClientRect().top + context.measureText('Åg').fontBoundingBoxAscent;
  }));
  assert.ok(Math.abs(baselines[0] - baselines[1]) <= 0.5, `samma baslinje (${baselines})`);
  assert.equal(await drawn(p, '#version'), true);

  await mountIn(p, `<div style="inline-size: 200px">${BARE_HEADER}</div>`);
  assert.equal(await drawn(p, '#version'), false, 'ryms inte: lämnas bort');
  assert.ok(await p.evaluate(() => { const e = document.querySelector('#name'); return e.scrollWidth <= e.clientWidth; }), 'namnet kapas inte för versionen');
});

test('sidhuvud utan kh.js följer kh.js: samma mått, högst en halv px ifrån, vid varje rullning', async () => {
  const widths = [400, 1000];
  for (const width of widths) {
    const html = `<div style="inline-size: ${width}px; --kh-page-max: 600px">${BARE_HEADER}</div>`;
    await mountIn(page, html);
    await mountIn(bare.page, html);
    for (const top of [0, 10, 20, 30, 40, 60, 80, 200]) {
      await scrollIn(page, top);
      await scrollIn(bare.page, top);
      for (const id of ['#h', '#icon', '#name', '#title', '#sub', '#konto']) {
        const [js, css] = [await boxIn(page, id), await boxIn(bare.page, id)];
        for (const edge of ['left', 'top', 'height']) {
          assert.ok(Math.abs(js[edge] - css[edge]) <= 0.5, `${id} ${edge} vid ${top} px i ${width} bred: kh.js ${js[edge]}, CSS ${css[edge]}`);
        }
      }
      for (const prop of ['font-size', 'line-height', 'font-weight']) {
        assert.equal(await styleIn(bare.page, '#title', prop), await styleIn(page, '#title', prop), `rubrikens ${prop} vid ${top} px`);
      }
      for (const id of ['#name', '#sub', '#h']) {
        assert.equal(await styleIn(bare.page, id, 'opacity'), await styleIn(page, id, 'opacity'), `${id} opacity vid ${top} px`);
      }
    }
  }
});

test('sidhuvud med kh.js: ren CSS-vägen rör det inte – inga animeringar, kh.js mått i style', async () => {
  await mountIn(page, VERSION_HEADER);
  await scrollIn(page, 40);
  assert.equal(await page.evaluate(() => document.getElementById('h').matches(':defined')), true);
  assert.equal(await page.evaluate(() => document.getElementById('h').getAnimations({ subtree: true }).filter((a) => !(a.timeline instanceof DocumentTimeline)).length), 0);
  for (const name of ['--kh-header-height', '--kh-header-title-size', '--kh-header-title-y', '--kh-header-name-x', '--kh-header-f']) {
    assert.equal(await styleIn(page, '#h', name), await page.evaluate((name) => document.getElementById('h').style.getPropertyValue(name), name), name);
  }
  assert.equal(await styleIn(page, '#title', 'font-size'), '26px');
  assert.equal(await styleIn(page, '#title', 'translate'), 'none');
});

test('ikoner: varje symbol i icons.svg visas i galleriet, ritas och tar textens färg', async () => {
  const sprite = readFileSync(join(root, 'icons.svg'), 'utf8');
  const ids = [...sprite.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length > 0);
  assert.equal(new Set(ids).size, ids.length, 'id:n i icons.svg är unika');
  assert.deepEqual([...sprite.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]).filter((c) => c !== 'none' && c !== 'currentColor'), [], 'inga färger i icons.svg');
  const shown = await page.$$eval('[data-skarmdump="Webb_ikoner"] use', (uses) => uses.map((u) => u.getAttribute('href').split('#')[1]));
  assert.deepEqual(shown, ids);
  const drawn = await page.$$eval('[data-skarmdump="Webb_ikoner"] .ikon', (cells) => cells.map((cell) => {
    const svg = cell.querySelector('svg');
    const box = svg.querySelector('use').getBBox();
    return { id: cell.textContent, size: [svg.getBoundingClientRect().width, svg.getBoundingClientRect().height], drawn: box.width > 0 || box.height > 0 };
  }));
  for (const { id, size, drawn: ok } of drawn) {
    assert.ok(ok, `${id} ritas`);
    assert.deepEqual(size, [24, 24], `${id} 24 × 24 med kh-icon`);
  }
  // Strecket ligger i symbolens skugga och syns inte i getComputedStyle; färgen är currentColor i varje symbol.
  assert.equal((sprite.match(/stroke="currentColor"/g) ?? []).length, ids.length, 'varje symbol stryks i textens färg');
});

test('rörelser: plusset vrids till kryss, klockan ringer när den slås på, stjärnan växlar och studsar', async () => {
  await mount(`<kh-toolbar><div class="kh-toolbar__tabs"></div><button class="kh-toolbar__action" id="fab" type="button" aria-label="Lägg till" popovertarget="rm"><svg><use href="../icons.svg#add"/></svg></button></kh-toolbar>
    <div class="kh-menu" id="rm" popover><button class="kh-menu__item" type="button">Ny</button></div>
    <label class="kh-row kh-switch-row"><span class="kh-row__leading"><svg class="kh-icon kh-switch-row__icon" id="klocka"><use href="../icons.svg#bell"/></svg></span><span class="kh-row__text"><span class="kh-row__title">Påminnelse</span></span><input type="checkbox" role="switch" class="kh-switch" id="sw"></label>
    <button class="kh-icon-btn kh-favorite" id="fav" type="button" aria-pressed="false" aria-label="Favorit"><svg><use href="../icons.svg#star"/></svg></button>`);
  await page.click('#fab');
  await page.waitForTimeout(400);
  assert.equal(await style('#fab > svg', 'rotate'), '45deg');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  assert.equal(await style('#fab > svg', 'rotate'), 'none');

  await page.click('#sw');
  assert.equal(await page.evaluate(() => document.getElementById('klocka').hasAttribute('data-ring')), true, 'ringer när den slås på');
  await page.waitForTimeout(700);
  assert.equal(await style('#klocka', 'color'), await themeColor('--kh-primary'));
  assert.equal(await page.evaluate(() => document.getElementById('klocka').hasAttribute('data-ring')), false, 'stannar');
  await page.click('#sw');
  assert.equal(await page.evaluate(() => document.getElementById('klocka').hasAttribute('data-ring')), false, 'ringer inte när den slås av');

  await page.evaluate(() => {
    window.favs = [];
    document.getElementById('fav').addEventListener('kh-favorite', (e) => window.favs.push(e.detail.favorite));
  });
  await page.click('#fav');
  assert.equal(await page.evaluate(() => document.querySelector('#fav use').getAttribute('href')), '../icons.svg#star-filled');
  assert.equal(await page.evaluate(() => document.getElementById('fav').getAttribute('aria-pressed')), 'true');
  assert.equal(await page.evaluate(() => document.querySelector('#fav svg').hasAttribute('data-pop')), true, 'studsar');
  await page.waitForTimeout(450);
  await page.click('#fav');
  assert.equal(await page.evaluate(() => document.querySelector('#fav use').getAttribute('href')), '../icons.svg#star');
  assert.equal(await page.evaluate(() => document.querySelector('#fav svg').hasAttribute('data-pop')), false, 'avmarkerad utan studs');
  assert.deepEqual(await page.evaluate(() => window.favs), [true, false]);
});

test('rörelser: svepet förbi gränsen gör bakgrunden helröd och papperskorgen större; dra-ned med ikon vrids', async () => {
  const touchPage = await browser.newPage({ viewport: { width: 440, height: 900 }, hasTouch: true });
  try {
    await touchPage.goto(`${gallery}?tema=ljust`);
    await touchPage.evaluate(() => {
      document.body.innerHTML = '<div class="kh-card" style="inline-size: 360px; margin: 40px"><kh-swipe id="s" label="Radera"><div class="kh-swipe__background" aria-hidden="true"><svg id="korg"><use href="../icons.svg#delete"/></svg></div><div class="kh-row" id="r"><div class="kh-row__text"><span class="kh-row__title">Promenad</span></div></div></kh-swipe></div>';
    });
    const hold = (dx) => touchPage.evaluate((dx) => {
      const target = document.getElementById('r');
      const touch = (x) => new Touch({ identifier: 1, target, clientX: x, clientY: 60 });
      const fire = (type, x) => target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: [touch(x)], changedTouches: [touch(x)] }));
      fire('touchstart', 300);
      for (let i = 1; i <= 10; i++) fire('touchmove', 300 + (dx * i) / 10);
    }, dx);
    const armed = () => touchPage.evaluate(() => document.getElementById('s').hasAttribute('data-armed'));
    const read = (prop, sel) => touchPage.evaluate(({ prop, sel }) => getComputedStyle(document.querySelector(sel)).getPropertyValue(prop), { prop, sel });
    await hold(-60);
    assert.equal(await armed(), false, 'före gränsen');
    await hold(-160);
    assert.equal(await armed(), true, 'förbi gränsen');
    await touchPage.waitForTimeout(450);
    assert.equal(await read('scale', '#korg'), '1.12');
    const error = await touchPage.evaluate(() => {
      const probe = document.createElement('i');
      probe.style.color = 'var(--kh-error)';
      document.body.append(probe);
      return getComputedStyle(probe).color;
    });
    await touchPage.waitForTimeout(200);
    assert.equal(await read('background-color', '#s > .kh-swipe__background'), error);
    assert.deepEqual(await touchPage.evaluate(() => [...document.querySelector('#s > .kh-swipe__background').children].map((c) => c.localName)), ['svg', 'span'], 'ikonen före texten, som i Android');

    await touchPage.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<kh-refresh id="k" icon="../icons.svg#refresh" style="--kh-refresh-fraction: 0.5"><p>x</p></kh-refresh>');
    });
    assert.equal(await touchPage.evaluate(() => document.querySelector('#k > .kh-refresh__indicator use').getAttribute('href')), '../icons.svg#refresh');
    assert.equal(await read('rotate', '#k > .kh-refresh__indicator > svg'), '135deg');
    assert.equal(await touchPage.evaluate(() => document.querySelector('[data-skarmdump="Webb_ikonrorelser"]') === null), true, 'egen sida');
  } finally {
    await touchPage.close();
  }
});

test('rörelser: utan kh-refresh icon står prickarna kvar', async () => {
  assert.equal(await page.evaluate(() => document.querySelector('[data-skarmdump="AppPullToRefresh_prickar"] .kh-refresh__indicator > kh-dots') !== null), true);
});

/** En röstknapp (#38) med sin meny, och ett märke; [style] sätter appens färger. */
const voteHtml = (vote = '', style = '') => `<div style="display: flex; justify-content: flex-end; inline-size: 360px; ${style}">
    <button class="kh-icon-btn kh-vote" id="rost" type="button" popovertarget="rm" data-vote="${vote}" aria-label="Hur var Shakshuka?"><svg><use href="../icons.svg#vote-${vote || 'none'}"/></svg></button>
  </div>
  <div class="kh-menu kh-menu--icons" id="rm" popover role="menu" style="${style}">
    <button class="kh-icon-btn kh-vote__choice" id="up" type="button" role="menuitemradio" aria-checked="false" data-vote="up" aria-label="Ny favorit"><svg><use href="../icons.svg#vote-up"/></svg></button>
    <button class="kh-icon-btn kh-vote__choice" id="neutral" type="button" role="menuitemradio" aria-checked="false" data-vote="neutral" aria-label="Ok"><svg><use href="../icons.svg#vote-neutral"/></svg></button>
    <button class="kh-icon-btn kh-vote__choice" id="down" type="button" role="menuitemradio" aria-checked="false" data-vote="down" aria-label="Aldrig mer"><svg><use href="../icons.svg#vote-down"/></svg></button>
  </div>
  <span class="kh-vote-mark" id="mark" role="img" data-vote="down" aria-label="Aldrig mer" style="${style}"><svg><use href="../icons.svg#vote-down"/></svg></span>`;
const menuOpen = () => page.evaluate(() => document.getElementById('rm').matches(':popover-open'));
const voteEvents = () => page.evaluate(() => {
  window.votes = [];
  document.getElementById('rost').addEventListener('kh-vote', (e) => window.votes.push(e.detail.vote));
});

test('röstknappen: ett tryck öppnar menyn; ett val röstar, byter ikon, stänger och meddelar kh-vote; den valda igen ger null', async () => {
  await mount(voteHtml());
  await voteEvents();
  await page.click('#rost');
  assert.equal(await menuOpen(), true, 'knappen öppnar menyn');
  assert.deepEqual(await page.$$eval('#rm .kh-vote__choice', (b) => b.map((c) => [c.getAttribute('role'), c.getAttribute('aria-checked'), c.getAttribute('aria-label')])),
    [['menuitemradio', 'false', 'Ny favorit'], ['menuitemradio', 'false', 'Ok'], ['menuitemradio', 'false', 'Aldrig mer']]);
  const knapp = await box('#rost');
  const meny = await box('#rm');
  assert.ok(Math.abs(meny.top - knapp.bottom) <= 1 && Math.abs(meny.right - knapp.right) <= 1, 'menyn under knappen, linjerad med högerkanten');
  await page.click('#neutral');
  assert.equal(await menuOpen(), false, 'ett val stänger');
  assert.equal(await page.getAttribute('#rost', 'data-vote'), 'neutral');
  assert.equal(await page.getAttribute('#rost use', 'href'), '../icons.svg#vote-neutral');
  // Menyn visar rösten med ring nästa gång.
  await page.click('#rost');
  assert.deepEqual(await page.$$eval('#rm .kh-vote__choice', (b) => b.map((c) => c.getAttribute('aria-checked'))), ['false', 'true', 'false']);
  assert.equal(await style('#neutral', 'border-top-width'), '2px');
  assert.equal(await style('#neutral', 'border-top-color'), await themeColor('--kh-on-surface'));
  assert.equal(await style('#up', 'border-top-width'), '0px');
  await page.click('#down');
  await page.click('#rost');
  await page.click('#down');
  assert.equal(await page.getAttribute('#rost', 'data-vote'), '', 'den valda igen tar bort rösten');
  assert.equal(await page.getAttribute('#rost use', 'href'), '../icons.svg#vote-none');
  assert.deepEqual(await page.evaluate(() => window.votes), ['neutral', 'down', null]);
});

test('röstknappen: tryck utanför eller Escape stänger utan händelse; menyn följer en röst som appen satt', async () => {
  await mount(voteHtml());
  await voteEvents();
  await page.click('#rost');
  await page.mouse.click(10, 400);
  assert.equal(await menuOpen(), false, 'tryck utanför stänger');
  await page.click('#rost');
  await page.keyboard.press('Escape');
  assert.equal(await menuOpen(), false, 'Escape stänger');
  assert.deepEqual(await page.evaluate(() => window.votes), [], 'ingen händelse');
  assert.equal(await page.getAttribute('#rost', 'data-vote'), '');
  await page.evaluate(() => document.getElementById('rost').setAttribute('data-vote', 'up'));
  await page.click('#rost');
  assert.deepEqual(await page.$$eval('#rm .kh-vote__choice', (b) => b.map((c) => c.getAttribute('aria-checked'))), ['true', 'false', 'false']);
  await page.keyboard.press('Escape');
});

test('röstknappen: flera knappar kan dela en meny – valet gäller knappen som öppnade den', async () => {
  await mount(`<button class="kh-icon-btn kh-vote" id="a" type="button" popovertarget="delad" data-vote="" aria-label="A"><svg><use href="../icons.svg#vote-none"/></svg></button>
    <button class="kh-icon-btn kh-vote" id="b" type="button" popovertarget="delad" data-vote="" aria-label="B"><svg><use href="../icons.svg#vote-none"/></svg></button>
    <div class="kh-menu kh-menu--icons" id="delad" popover role="menu"><button class="kh-icon-btn kh-vote__choice" id="d-up" type="button" role="menuitemradio" data-vote="up" aria-label="Ja"><svg><use href="../icons.svg#vote-up"/></svg></button></div>`);
  await page.click('#b');
  await page.click('#d-up');
  assert.deepEqual([await page.getAttribute('#a', 'data-vote'), await page.getAttribute('#b', 'data-vote')], ['', 'up']);
});

test('röstknappen: utan röst prickarna i primärfärgen utan platta; med röst plattan (20 av 24, hörn voteTile) i röstens färger; menyn på en rad', async () => {
  assert.equal(tokens.radius.voteTile, '25%');
  assert.equal((await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--kh-radius-vote-tile'))).trim(), '25%');
  await mount(voteHtml());
  assert.equal(await style('#rost', 'color'), await themeColor('--kh-primary'));
  assert.equal(await style('#rost', 'content', '::before'), 'none', 'ingen platta utan röst');
  assert.equal(await style('#rost > svg', 'width'), '36px');
  const expected = {
    up: ['--kh-primary-container', '--kh-on-primary-container'],
    neutral: ['--kh-outline-variant', '--kh-on-surface-variant'],
    down: ['--kh-error-container', '--kh-on-error-container']
  };
  for (const [vote, [container, content]] of Object.entries(expected)) {
    await mount(voteHtml(vote));
    assert.equal(await style('#rost', 'background-color', '::before'), await themeColor(container), `${vote}: plattan`);
    assert.equal(await style('#rost', 'color'), await themeColor(content), `${vote}: ansiktet`);
    assert.equal(await style('#rost', 'width', '::before'), '30px');
    assert.equal(await style('#rost', 'border-top-left-radius', '::before'), '25%');
  }
  await page.click('#rost');
  assert.equal(await style('#rm', 'flex-direction'), 'row');
  const choices = await page.$$eval('#rm .kh-vote__choice', (b) => b.map((c) => c.getBoundingClientRect().top));
  assert.equal(new Set(choices).size, 1, 'valen står på en rad');
  assert.equal(await style('#up > svg', 'width'), '40px');
  assert.ok(Math.abs(parseFloat(await style('#up', 'width', '::before')) - (40 * 20) / 24) < 0.01, 'menyns platta 20 av 40');
  await page.keyboard.press('Escape');
  assert.equal(await style('#mark > svg', 'width'), `${tokens.iconSize.button}px`);
  assert.equal(await style('#mark', 'background-color', '::before'), await themeColor('--kh-error-container'));
});

test('röstknappen: appens färger för de tre rösterna', async () => {
  const colors = { up: ['rgb(200, 240, 210)', 'rgb(13, 107, 47)'], neutral: ['rgb(207, 224, 214)', 'rgb(31, 77, 58)'], down: ['rgb(247, 220, 217)', 'rgb(156, 43, 35)'] };
  const style_ = Object.entries(colors).map(([v, [c, f]]) => `--kh-vote-${v}-container: ${c}; --kh-vote-${v}: ${f};`).join(' ');
  for (const [vote, [container, content]] of Object.entries(colors)) {
    await mount(voteHtml(vote, style_));
    assert.equal(await style('#rost', 'background-color', '::before'), container, `${vote}: plattan`);
    assert.equal(await style('#rost', 'color'), content, `${vote}: ansiktet`);
  }
});

test('röstknappen: ögonen hoppar en gång vid en ny röst, det andra 150 ms efter; inte när rösten tas bort; stilla utan animeringar', async () => {
  await mount(voteHtml());
  await page.click('#rost');
  await page.click('#up');
  const eyes = await page.evaluate(() => [...document.querySelectorAll('#rost .kh-vote__eye')].map((g) => {
    const [a] = g.getAnimations();
    a.pause();
    a.currentTime = 225; // det första ögat högst upp, det andra 75 ms in
    return g.getBoundingClientRect().top;
  }));
  assert.equal(eyes.length, 2, 'två ögon hoppar');
  const rest = await page.evaluate(() => {
    // I vila: början av vart ögas hopp (det andra efter sin fördröjning; före den skulle animationend komma).
    document.querySelectorAll('#rost .kh-vote__eye').forEach((g, i) => { g.getAnimations()[0].currentTime = i * 150; });
    return [...document.querySelectorAll('#rost .kh-vote__eye')].map((g) => g.getBoundingClientRect().top);
  });
  // 70 % av ögat (3,4 av 24) i en ikon på 36: 3,57 px.
  assert.ok(Math.abs(rest[0] - eyes[0] - 3.57) < 0.1, `det första ögat högst upp (${rest[0] - eyes[0]})`);
  assert.ok(rest[1] - eyes[1] > 0.5 && rest[1] - eyes[1] < 3, 'det andra på väg upp');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#rost svg > use')).visibility), 'hidden', 'appens ikon göms under hoppet');
  await page.evaluate(() => document.querySelectorAll('#rost .kh-vote__eye').forEach((g) => g.getAnimations()[0].finish()));
  await page.waitForFunction(() => !document.querySelector('#rost .kh-vote__hop'));
  assert.equal(await page.evaluate(() => document.querySelector('#rost svg').hasAttribute('data-hop')), false, 'lagret borta efter hoppet');
  await page.click('#rost');
  await page.click('#up');
  assert.equal(await page.evaluate(() => document.querySelector('#rost .kh-vote__hop')), null, 'inget hopp när rösten tas bort');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  try {
    await page.click('#rost');
    await page.click('#down');
    assert.equal(await page.getAttribute('#rost', 'data-vote'), 'down');
    assert.equal(await page.evaluate(() => document.querySelector('#rost .kh-vote__hop')), null, 'stilla utan animeringar');
  } finally {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }
});

test('röstknappen: en ny röst mitt i ett hopp ersätter hoppet – ett lager, appens ikon gömd tills det landat', async () => {
  await mount(voteHtml());
  await page.click('#rost');
  await page.click('#up');
  await page.click('#rost');
  await page.click('#down');
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(() => document.querySelectorAll('#rost .kh-vote__hop').length), 1);
  assert.equal(await page.evaluate(() => document.querySelector('#rost svg').hasAttribute('data-hop')), true, 'det gamla hoppets slut rör inte det nya');
  assert.equal(await page.getAttribute('#rost .kh-vote__hop use', 'href'), '../icons.svg#vote-down');
  await page.waitForFunction(() => !document.querySelector('#rost .kh-vote__hop'));
  assert.equal(await page.evaluate(() => document.querySelector('#rost svg').hasAttribute('data-hop')), false);
});

test('röstknappen: ett val med okänt data-vote gör ingenting', async () => {
  await mount(voteHtml('up'));
  await voteEvents();
  await page.evaluate(() => document.getElementById('down').setAttribute('data-vote', 'x"><img>'));
  await page.click('#rost');
  await page.click('#down');
  assert.equal(await page.getAttribute('#rost', 'data-vote'), 'up');
  assert.equal(await page.getAttribute('#rost use', 'href'), '../icons.svg#vote-up');
  assert.deepEqual(await page.evaluate(() => window.votes), []);
  await page.keyboard.press('Escape');
});

/* ---------- Kontomenyn (AccountMenuAvatar) ---------- */

const accountMenu = async (attributes) => {
  await mount(`<kh-account-menu ${attributes}></kh-account-menu>`);
  return page.evaluate(() => {
    const menu = document.querySelector('#prov .kh-menu');
    return {
      avatar: document.querySelector('#prov kh-account-menu > .kh-avatar').className,
      letters: document.querySelector('#prov kh-account-menu > .kh-avatar .kh-avatar__circle').textContent,
      items: [...menu.children].map((child) => (child.matches('hr') ? '—' : child.matches('.kh-row') ? 'konto' : child.querySelector('.kh-menu__text').firstChild.textContent)),
      supporting: [...menu.querySelectorAll('.kh-menu__supporting')].map((s) => s.textContent),
      chevrons: menu.querySelectorAll('.kh-chevron').length
    };
  });
};

test('kontomenyn: inloggad i android-ui:s ordning, två initialer, pil på raderna som öppnar en vy', async () => {
  const m = await accountMenu('app="Husjakt" name="Anna Berg" email="anna@example.com" online="true" settings-href="#i" about-href="#o"');
  assert.deepEqual(m.items, ['konto', '—', 'Inställningar', 'Om Husjakt', '—', 'Logga ut']);
  assert.equal(m.letters, 'AB');
  assert.match(m.avatar, /kh-avatar--online/);
  assert.equal(m.chevrons, 2);
});

test('kontomenyn: galleriet efter Inställningar, appens egna rader före Om, ny version under Om', async () => {
  const m = await accountMenu(`app="Husjakt" name="Anna" gallery-href="#g" update="0.20.0" extra='[{"label":"Status","href":"#s","icon":"x.svg#refresh"}]'`);
  assert.deepEqual(m.items, ['konto', '—', 'Inställningar', 'Komponentgalleri', 'Status', 'Om Husjakt', '—', 'Logga ut']);
  assert.deepEqual(m.supporting, ['Ny version 0.20.0 finns']);
  assert.equal(m.letters, 'A');
});

test('kontomenyn: utloggad personikonen utan plupp, Logga in bara när appen har en, med undertext', async () => {
  let m = await accountMenu('app="Fonder" online="true" sign-in-href="#in" sign-in-note="För säkerhetskopia på Drive"');
  assert.deepEqual(m.items, ['Inställningar', 'Om Fonder', '—', 'Logga in med Google']);
  assert.deepEqual(m.supporting, ['För säkerhetskopia på Drive']);
  assert.doesNotMatch(m.avatar, /--online|--offline/);
  assert.equal(m.letters, '');
  m = await accountMenu('app="Dagboken"');
  assert.deepEqual(m.items, ['Inställningar', 'Om Dagboken']);
});

test('kontomenyn: utan anslutning den grå ringen', async () => {
  const m = await accountMenu('app="Dagboken" email="anna@example.com" online="false"');
  assert.match(m.avatar, /kh-avatar--offline/);
  assert.equal(m.letters, 'A');
});

test('kontomenyn: öppnas under avataren; ett val utan href meddelar kh-account och stänger menyn', async () => {
  await mount('<kh-account-menu app="Flyttlistan" name="Anna Berg"></kh-account-menu>');
  const result = await page.evaluate(async () => {
    const host = document.querySelector('#prov kh-account-menu');
    const actions = [];
    host.addEventListener('kh-account', (e) => actions.push(e.detail.action));
    host.querySelector('.kh-avatar').click();
    const menu = host.querySelector('.kh-menu');
    const open = menu.matches(':popover-open');
    const below = menu.getBoundingClientRect().top >= host.querySelector('.kh-avatar').getBoundingClientRect().bottom - 1;
    [...menu.querySelectorAll('.kh-menu__item')].find((i) => i.textContent.includes('Inställningar')).click();
    return { open, below, actions, closed: !menu.matches(':popover-open') };
  });
  assert.deepEqual(result, { open: true, below: true, actions: ['settings'], closed: true });
});

test('kontomenyn: Logga ut frågar "Logga ut?" först; Avbryt gör ingenting, Logga ut meddelar sign-out', async () => {
  await mount('<kh-account-menu app="Flyttlistan" name="Anna Berg"></kh-account-menu>');
  const result = await page.evaluate(() => {
    const host = document.querySelector('#prov kh-account-menu');
    const actions = [];
    host.addEventListener('kh-account', (e) => actions.push(e.detail.action));
    const signOut = () => [...host.querySelectorAll('.kh-menu__item')].find((i) => i.textContent.includes('Logga ut')).click();
    signOut();
    const dialog = document.querySelector('dialog.kh-dialog:modal');
    const text = dialog.querySelector('.kh-dialog__text').textContent;
    const title = dialog.querySelector('.kh-dialog__title').textContent;
    dialog.querySelector('.kh-btn--text').click();
    const afterCancel = [...actions];
    signOut();
    document.querySelector('dialog.kh-dialog:modal .kh-btn--primary').click();
    return { title, text, afterCancel, actions, left: document.querySelectorAll('dialog.kh-dialog:modal').length };
  });
  assert.equal(result.title, 'Logga ut?');
  assert.equal(result.text, 'Det du sparat i Flyttlistan finns kvar i ditt konto och kommer tillbaka när du loggar in igen.');
  assert.deepEqual(result.afterCancel, []);
  assert.deepEqual(result.actions, ['sign-out']);
  assert.equal(result.left, 0);
});

test('kontomenyn: sign-out-text byter texten i frågan "Logga ut?"', async () => {
  await mount('<kh-account-menu app="Kodhäst" name="Anna Berg" sign-out-text="Du loggas ut från alla webbappar."></kh-account-menu>');
  const text = await page.evaluate(() => {
    const host = document.querySelector('#prov kh-account-menu');
    [...host.querySelectorAll('.kh-menu__item')].find((i) => i.textContent.includes('Logga ut')).click();
    const dialog = document.querySelector('dialog.kh-dialog:modal');
    const t = dialog.querySelector('.kh-dialog__text').textContent;
    dialog.querySelector('.kh-btn--text').click();
    return t;
  });
  assert.equal(text, 'Du loggas ut från alla webbappar.');
});

test('kontomenyn: no-settings och no-about tar bort raderna, annars samma ordning', async () => {
  await mount('<kh-account-menu app="Kodhäst" name="Anna Berg" no-settings no-about></kh-account-menu>');
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('#prov kh-account-menu .kh-menu__item')].map((i) => i.textContent.trim()));
  assert.deepEqual(rows, ['Logga ut']);
  const dividers = await page.evaluate(() => document.querySelectorAll('#prov kh-account-menu .kh-menu .kh-divider').length);
  assert.equal(dividers, 1);
  await mount('<kh-account-menu app="Kodhäst" name="Anna Berg" no-about></kh-account-menu>');
  const rows2 = await page.evaluate(() =>
    [...document.querySelectorAll('#prov kh-account-menu .kh-menu__item')].map((i) => i.textContent.trim()));
  assert.deepEqual(rows2, ['Inställningar', 'Logga ut']);
});

test('kontomenyn: frågar version-url, och en nyare version ger raden, pricken i sidhuvudet och kh-update en gång', async () => {
  let asked = 0;
  await page.route('https://prov.example/version.json', (route) => {
    asked++;
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ version: '1.10.0' }) });
  });
  await mount(`<kh-header><span class="kh-header__name">Prov</span><span class="kh-header__version">1.9.2</span>
    <div class="kh-header__trailing"><kh-account-menu app="Prov" name="Anna" version="1.9.2" version-url="https://prov.example/version.json"></kh-account-menu></div>
    <h1 class="kh-header__title"><span>Idag</span></h1></kh-header>`);
  await page.waitForFunction(() => document.querySelector('#prov kh-account-menu')?.getAttribute('update') === '1.10.0');
  const result = await page.evaluate(async () => {
    const events = [];
    document.addEventListener('kh-update', (e) => events.push(e.detail.version));
    // En ny meny på samma sida (som efter ett vybyte) frågar inte igen inom timmen och meddelar inte igen.
    const again = document.createElement('kh-account-menu');
    again.setAttribute('app', 'Prov');
    again.setAttribute('version', '1.9.2');
    again.setAttribute('version-url', 'https://prov.example/version.json');
    document.querySelector('#prov').append(again);
    await new Promise((done) => setTimeout(done, 100));
    return {
      dot: document.querySelector('#prov .kh-header__version').hasAttribute('data-update'),
      again: again.getAttribute('update'),
      events
    };
  });
  await page.unroute('https://prov.example/version.json');
  assert.deepEqual(result, { dot: true, again: '1.10.0', events: [] });
  assert.equal(asked, 1);
});

test('kontomenyn: samma eller äldre version, eller fel från adressen, ger ingen ny version', async () => {
  for (const [body, status] of [[{ version: '2.0.0' }, 200], [{ version: '1.99.9' }, 200], [{}, 500]]) {
    const url = `https://prov.example/v${Math.random()}.json`;
    await page.route(url, (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));
    await mount(`<kh-account-menu app="Prov" version="2.0.0" version-url="${url}"></kh-account-menu>`);
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => document.querySelector('#prov kh-account-menu').hasAttribute('update')), false);
    await page.unroute(url);
  }
});
