// Stressprov (#52, #53): galleriet med lång text och ett långt sammansatt ord i det som är appens text, på en liten
// telefon, med textstorleken 100 % och 130 % (telefonens textstorlek, som Chrome skalar rem med). Ingen del får
// sticka ut ur sin förälder i sidled, inga syskon i en flex- eller gridbehållare får överlappa och ingen text får
// växa ur sin del på höjden. Fångar hela klassen av fel där en text som är längre eller större än galleriets
// trycker ut en knapp eller rad. 200 % prövas inte (Mats beslut 2026-12-19: 130 % räcker).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gallery = pathToFileURL(join(root, 'gallery', 'index.html')).href;

// Appens fria text: rubriker, rader, meddelanden, menyrader, fältetiketter och flikar. Knappar, chips, pills och
// värden är korta fasta ord och tal i apparna och tas inte med.
const TEXT = [
  '.kh-row__title', '.kh-row__subtitle', '.kh-snackbar__text', '.kh-menu__item', '.kh-menu__text',
  '.kh-dialog__title', '.kh-dialog__text', '.kh-sheet__title', '.kh-field__label', '.kh-toolbar__label',
  '.kh-header__title', '.kh-header__subtitle', '.kh-topbar__title', '.kh-notice__text > p', '.kh-empty__texts',
  '.kh-section-header__title', '.kh-card > p'
].join(',');
const LONG = ' Sjukförsäkringsersättningsansökan och en lång förklarande text';

let browser;
before(async () => { browser = await chromium.launch({ args: ['--allow-file-access-from-files'] }); });
after(async () => { await browser?.close(); });

/** Fynden i galleriet: delar som sticker ut ur föräldern och syskon som överlappar. */
async function findings(width, text = 100) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  try {
    await page.goto(`${gallery}?tema=ljust&text=${text}`);
    return await page.evaluate(({ TEXT, LONG }) => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const n of nodes) {
        const el = n.parentElement;
        if (el?.closest(TEXT) && !el.closest('svg, h2.kh-text-caption') && n.textContent.trim().length > 1) n.textContent = n.textContent.trim() + LONG;
      }
      const fixed = [];
      const walk = (rules) => {
        for (const r of rules) {
          if (r.cssRules && !r.selectorText) walk(r.cssRules);
          else if (/^\d+px$/.test(r.style?.getPropertyValue('block-size') || r.style?.getPropertyValue('height') || '')) {
            for (const sel of r.selectorText.split(',')) { try { document.querySelector(sel); fixed.push(sel.trim()); } catch {} }
          }
        }
      };
      for (const sheet of document.styleSheets) if (sheet.href?.endsWith('/kh.css')) walk(sheet.cssRules);
      const out = new Set();
      const name = (el) => (typeof el.className === 'string' && el.className.split(/\s+/).filter((c) => c.startsWith('kh')).join('.')) || el.tagName.toLowerCase();
      const visible = (el) => getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && el.getClientRects().length;
      const section = (el) => {
        for (let e = el; e; e = e.parentElement) for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s.matches('h2.kh-text-caption')) return s.textContent.split('·')[0].trim();
        return '?';
      };
      for (const el of document.querySelectorAll('main *')) {
        if (!visible(el) || el.closest('svg, dialog:not([open]), [popover]:not(:popover-open)')) continue;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const parent = el.parentElement;
        if (parent && /\bkh-/.test(parent.className) && !/absolute|fixed/.test(cs.position) && getComputedStyle(parent).overflowX === 'visible' && r.width) {
          const pr = parent.getBoundingClientRect();
          if (r.right > pr.right + 1 || r.left < pr.left - 1) out.add(`${section(el)}: ${name(el)} sticker ut ur ${name(parent)}`);
        }
        // Text i en del med fast höjd i stilmallen (block-size i px) som växer ur delen: en fast höjd runt text
        // följer inte textstorleken, en minsta höjd gör det.
        const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (ownText && fixed.some((f) => el.matches(f)) && el.scrollHeight > el.clientHeight + 1) {
          out.add(`${section(el)}: texten i ${name(el)} växer ur sin fasta höjd (${el.scrollHeight} > ${el.clientHeight})`);
        }
        if (/flex|grid/.test(cs.display) && /\bkh-/.test(el.className)) {
          const kids = [...el.children].filter((k) => visible(k) && !/absolute|fixed/.test(getComputedStyle(k).position));
          for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
            const a = kids[i].getBoundingClientRect();
            const b = kids[j].getBoundingClientRect();
            const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (x > 1 && y > 1 && a.width && b.width) out.add(`${section(el)}: ${name(kids[i])} och ${name(kids[j])} överlappar i ${name(el)}`);
          }
        }
      }
      return [...out];
    }, { TEXT, LONG });
  } finally {
    await page.close();
  }
}

for (const text of [100, 130]) {
  for (const width of [320, 360]) {
    test(`lång text i ${width} px vid ${text} %: inget sticker ut, inget överlappar, ingen text växer ur sin del`, async () => {
      assert.deepEqual(await findings(width, text), []);
    });
  }
}
