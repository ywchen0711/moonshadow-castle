// Headless pictures of the 39 regular monsters, for checking their art: a contact sheet of every species, drawn by the
// game's own gallery renderer, normal and elite side by side (shots/monsters_<tag>.png), and in-room screenshots of a
// few areas with their monsters (shots/room_<area>_<tag>.png).
//   node tools/monstershots.mjs <tag> [area,area,...]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(process.env.PUPPETEER_FROM || 'C:/WulinBricks/package.json');
const puppeteer = require('puppeteer-core');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };
const tag = process.argv[2] || 'now', areas = (process.argv[3] || 'entrance,catacombs,library,lab,mine,garden,frozen,abyss').split(',');
mkdirSync(join(ROOT, 'shots'), { recursive: true });
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const p = await b.newPage(); await p.setViewport({ width: 768, height: 448, deviceScaleFactor: 1 });
const errors = []; p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
await p.setRequestInterception(true);
p.on('request', (r) => {
  const u = new URL(r.url());
  if (u.host === 'msc.test') { const f = join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname)); return existsSync(f) ? r.respond({ body: readFileSync(f), contentType: TYPES[extname(f)] || 'application/octet-stream' }) : r.respond({ status: 404, body: '' }); }
  r.respond({ status: 404, body: '' });
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto('http://msc.test/index.html', { waitUntil: 'load' });
await sleep(1500);
await p.addStyleTag({ content: '#areaName,#toasts{display:none!important}' });
// the sheet: every species at 3x, normal and elite (the elite drawn bigger and red, as in the game)
const sheet = await p.evaluate(async () => {
  const { ENEMIES, BOSSES } = await import('./js/data.js?v=4'); const R = await import('./js/render.js?v=10');
  const ids = Object.keys(ENEMIES).filter((k) => !BOSSES[k]);
  const cols = 6, CW = 240, CH = 150, c = document.createElement('canvas'); c.width = cols * CW; c.height = Math.ceil(ids.length / cols) * CH;
  const x = c.getContext('2d'); x.fillStyle = '#100c1a'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = false;
  ids.forEach((k, i) => {
    const cx = (i % cols) * CW, cy = Math.floor(i / cols) * CH;
    x.fillStyle = (i + Math.floor(i / cols)) % 2 ? '#1c1430' : '#181028'; x.fillRect(cx, cy, CW, CH);
    for (const elite of [false, true]) {
      const cv = document.createElement('canvas'); cv.width = 112; cv.height = 120;
      R.drawSprite(cv, k, 0.6, { elite, k: 3 });
      x.drawImage(cv, cx + (elite ? 120 : 6), cy + 22);
    }
    x.fillStyle = '#ffd890'; x.font = 'bold 13px sans-serif'; x.fillText(`${i + 1}. ${k}  ${ENEMIES[k].zh}`, cx + 6, cy + 15);
    x.fillStyle = '#ff7a6a'; x.font = '10px sans-serif'; x.fillText('elite', cx + 200, cy + 15);
  });
  return c.toDataURL('image/png').split(',')[1];
});
writeFileSync(join(ROOT, `shots/monsters_${tag}.png`), Buffer.from(sheet, 'base64'));
// rooms: the first room of each area with the most monsters, after the monsters have moved a little
await p.evaluate(() => { const m = window.__msc; m.startNew(); document.querySelector('#dialog').classList.add('hidden'); m.begin(); window.__freeze = true; });
for (const area of areas) {
  const ok = await p.evaluate(async (area) => {
    const m = window.__msc, S = m.S, { ROOMS } = await import('./js/data.js?v=4');
    const rooms = ROOMS.filter((r) => r.area === area && !r.boss && !r.special && !r.id.startsWith('R:'));
    let best = null, n = -1;
    for (const r of rooms.slice(0, 12)) { m.G.loadRoom(S, r.id, null); const c = S.ents.length; if (c > n) { n = c; best = r.id; } }
    if (!best) return false;
    m.G.loadRoom(S, best, null); const P = S.p; P.lv = 30; P.mhp = P.hp = 99999;
    // stand where the most monsters are in view
    const e0 = S.ents[0]; if (e0) { P.x = Math.max(3 * 16, e0.x - 90); P.y = S.R.floorY(Math.floor(P.x / 16 / 24)) * 16 - P.h; }
    for (const e of S.ents) if (e === S.ents[1]) m.G.promote(S, e, 'elite');
    for (let i = 0; i < 70; i++) { P.inv = 9; m.step(1, {}); }
    P.inv = 0; S.cam.x = null; S.texts = [];
    return best;
  }, area);
  await sleep(250);
  if (ok) await p.screenshot({ path: join(ROOT, `shots/room_${area}_${tag}.png`) });
}
console.log('errors', errors.slice(0, 8));
await b.close();
