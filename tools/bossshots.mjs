// Headless screenshots of every boss fight, for checking the boss art: one in-fight frame per boss, put together into
// a contact sheet (shots/bosses_<tag>.png), plus a few larger single shots (shots/boss_<kind>_<tag>.png).
//   node tools/bossshots.mjs <tag> [kind:state ...]     e.g.  node tools/bossshots.mjs after golem:slam witch:orbs
// It serves the project folder through request interception, so no server is needed. Needs puppeteer-core and Chrome.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(process.env.PUPPETEER_FROM || 'C:/WulinBricks/package.json');
const puppeteer = require('puppeteer-core');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.jpg': 'image/jpeg' };
const tag = process.argv[2] || 'now', extra = process.argv.slice(3);
mkdirSync(join(ROOT, 'shots'), { recursive: true });
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 768, height: 448, deviceScaleFactor: 1 });
const errors = []; p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await p.setRequestInterception(true);
p.on('request', (r) => {
  const u = new URL(r.url());
  if (u.host === 'msc.test') { const f = join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname)); return existsSync(f) ? r.respond({ body: readFileSync(f), contentType: TYPES[extname(f)] || 'application/octet-stream' }) : r.respond({ status: 404, body: '' }); }
  r.respond({ status: 404, body: '' });   // hub.js, save.js: not needed here
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto('http://msc.test/index.html', { waitUntil: 'load' });
await sleep(1200);
const kinds = await p.evaluate(async () => {
  const m = window.__msc; m.startNew();
  document.querySelector('#dialog').classList.add('hidden'); m.begin(); window.__freeze = true;
  const st = document.createElement('style'); st.textContent = '#areaName,#toasts{display:none!important}'; document.head.appendChild(st);
  const { BOSSES, ROOMS } = await import('./js/data.js?v=4');
  window.__bossRoom = (k) => ROOMS.find((r) => r.boss === k && !r.id.startsWith('R:')) || ROOMS.find((r) => r.boss === k);
  return Object.keys(BOSSES);
});
// one fight: enter the room, start the fight, run it until the boss is in the wanted state (or for a while)
async function fight(kind, want, frames = 150, after = 0) {
  return p.evaluate((kind, want, frames, after) => {
    const m = window.__msc, S = m.S, G = m.G, room = window.__bossRoom(kind);
    S.flags.seen['boss_' + kind] = 1; S.flags.boss[kind] = 0;
    G.loadRoom(S, room.id, null);
    const P = S.p; P.lv = 40; P.mhp = P.hp = 99999; P.x = 4.5 * 16; P.y = S.R.floorY(0) * 16 - P.h; P.vx = P.vy = 0; P.face = 1;
    const B0 = S.boss; if (B0) P.x = Math.max(3.5 * 16, Math.min(S.R.W * 16 - 4 * 16, B0.x - 150));
    G.enterBossFight(S); S.fx = []; S.texts = [];
    let n = 0;
    for (; n < 1200; n++) {
      P.inv = 99; m.step(1, {});
      const e = S.boss; if (!e) break;
      if (want === 'half' || want === 'dead') { if (n === 30) e.hp = e.mhp * 0.4; if (n >= 90) { if (want === 'dead') { e.hp = 0.01; e.bleed = { dps: 50, t: 1 }; } break; } continue; }
      if (want ? e.st === want && (want !== 'slam' || e.t < 0.36) : n >= frames) break;
    }
    for (let i = 0; i < after; i++) { P.inv = 99; m.step(1, {}); }
    P.inv = 0;
    S.texts = [];
    const e = S.boss && !S.boss.dead ? S.boss : null;
    if (e) { const fy = S.R.floorY(0) * 16; const gap = e.w >= 60 ? 50 : 110; P.x = e.x - gap > 3 * 16 ? e.x - gap : Math.min(S.R.W * 16 - 4 * 16, e.x + e.w + 100); P.y = fy - P.h; P.face = Math.sign(e.x - P.x) || 1; S.cam.x = null; if (e.vis != null) e.vis = Math.max(e.vis, 0.85); } return e ? { st: e.st, x: e.x, y: e.y, w: e.w, h: e.h, n } : null;
  }, kind, want, frames, after);
}
const shots = [];
for (const k of process.env.NOSHEET ? [] : kinds) {
  const info = await fight(k, null, 110);
  await sleep(120);
  const png = await p.screenshot({ type: 'png', encoding: 'base64' });
  shots.push({ k, png, info });
}
// the contact sheet, built in the page (4 columns of 384x224 frames at 1:1... drawn at 2x for detail)
const sheet = await p.evaluate(async (shots) => {
  const cols = 4, W = 768, H = 448, lab = 22, rows = Math.ceil(shots.length / cols);
  const c = document.createElement('canvas'); c.width = cols * W; c.height = rows * (H + lab); const x = c.getContext('2d');
  x.fillStyle = '#101018'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = false;
  for (let i = 0; i < shots.length; i++) {
    const im = new Image(); im.src = 'data:image/png;base64,' + shots[i].png; await im.decode();
    const cx = (i % cols) * W, cy = Math.floor(i / cols) * (H + lab);
    x.drawImage(im, cx, cy + lab); x.fillStyle = '#ffd890'; x.font = 'bold 16px sans-serif'; x.fillText(`${i + 1}. ${shots[i].k}  (${shots[i].info?.st || '-'})`, cx + 8, cy + 16);
  }
  return c.toDataURL('image/png').split(',')[1];
}, shots);
if (shots.length) writeFileSync(join(ROOT, `shots/bosses_${tag}.png`), Buffer.from(sheet, 'base64'));
for (const ex of extra) {
  const [k, st0] = ex.split(':'), [st, plus] = (st0 || '').split('+');
  await fight(k, st || null, 200, +plus || 0);
  await sleep(120);
  await p.screenshot({ path: join(ROOT, `shots/boss_${k}${st ? '_' + st : ''}${plus ? '_' + plus : ''}_${tag}.png`) });
}
console.log(shots.map((s) => `${s.k}:${s.info?.st}`).join(' '));
console.log('errors', errors.slice(0, 8));
await b.close();
