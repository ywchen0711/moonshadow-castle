// Rendering regression check, in headless Chrome, at a desktop and a phone size: every room of both castles is drawn
// with the camera at its corners and the screen shake forced to its extremes, with each area's sky painted pure magenta.
// Fails if
//  - magenta shows beyond the room's own rectangle in an indoor room (the sky leaking past a ceiling or wall: the "garbled
//    ceiling" bug, from the shake moving the room off the screen's edge),
//  - the canvas state is not back to normal after a frame (alpha, composite, filter, shadow), or
//  - the cache of prerendered rooms grows without bound.
// Also writes shots/rooms_check_<size>.png, a contact sheet of every 12th room as drawn.
//   node tools/rendercheck.mjs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(process.env.PUPPETEER_FROM || 'C:/WulinBricks/package.json');
const puppeteer = require('puppeteer-core');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };
mkdirSync(join(ROOT, 'shots'), { recursive: true });
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
let failed = 0;
for (const [name, vp] of [['desktop', { width: 1152, height: 672, deviceScaleFactor: 1 }], ['phone', { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
  const p = await b.newPage(); await p.setViewport(vp);
  const errors = []; p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
  await p.setRequestInterception(true);
  p.on('request', (r) => { const u = new URL(r.url()); if (u.host === 'msc.test') { const f = join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname)); return existsSync(f) ? r.respond({ body: readFileSync(f), contentType: TYPES[extname(f)] || 'application/octet-stream' }) : r.respond({ status: 404, body: '' }); } r.respond({ status: 404, body: '' }); });
  await p.goto('http://msc.test/index.html' + (name === 'phone' ? '?touch=1' : ''), { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 1500));
  const res = await p.evaluate(async () => {
    const m = window.__msc; m.startNew(); document.querySelector('#dialog').classList.add('hidden'); m.begin(); window.__freeze = true;
    const { ROOMS, AREAS } = await import('./js/data.js'); const R = await import('./js/render.js');
    const cv = document.querySelector('#cv'), c = cv.getContext('2d'), scale = cv.width / R.VW, S = m.S;
    const leaks = new Set(), state = new Set(), shots = []; let rooms = 0;
    const rnd0 = Math.random;
    for (const room of ROOMS) {
      if (room.boss) S.flags.boss[room.boss] = 1;   // the room as you find it after the fight (the fight itself is checked by bossshots)
      m.G.loadRoom(S, room.id, null); S.fade = 0; S.ents = []; S.texts = []; rooms++;
      const A = AREAS[room.area], sky = A.sky; A.sky = ['#ff00ff', '#ff00ff'];
      const W = S.R.W * 16, H = S.R.H * 16;
      for (const [px, py] of [[0, 0], [W, H], [0, H], [W, 0]]) for (const r of [0, 0.9999]) {
        S.p.x = Math.max(20, Math.min(W - 30, px)); S.p.y = Math.max(20, Math.min(H - 40, py)); S.cam.x = null;
        S.shake = 1; Math.random = () => r;
        try { R.render(c, S, scale); } finally { Math.random = rnd0; }
        if (c.globalAlpha !== 1 || c.globalCompositeOperation !== 'source-over' || c.filter !== 'none' || c.shadowBlur !== 0) state.add(room.id);
        if (!room.outside) {
          // what the shake exposes: the screen pixels beyond the room's own rectangle (the camera is at its forced extreme)
          const w = cv.width, h = cv.height, d = c.getImageData(0, 0, w, h).data;
          const ox = Math.round(S.cam.x) + (r < 0.5 ? -3 : 3), oy = Math.round(S.cam.y) + (r < 0.5 ? -3 : 3);
          const bad = (x, y) => { const i = (y * w + x) * 4, rr = d[i], g = d[i + 1], bb = d[i + 2]; return rr > 60 && bb > 60 && g < rr * 0.35 && g < bb * 0.35 && Math.abs(rr - bb) < rr * 0.35; };
          let hit = false;
          for (let y = 0; y < h && !hit; y += 2) for (let x = 0; x < w && !hit; x += 2) {
            const wx = ox + x / scale, wy = oy + y / scale;
            if ((wx < 0 || wy < 0 || wx >= W || wy >= H) && bad(x, y)) hit = true;
          }
          if (hit) leaks.add(room.id);
        }
      }
      A.sky = sky;
      if (rooms % 12 === 1) { S.p.x = Math.min(W - 30, 120); S.p.y = S.R.floorY(0) * 16 - S.p.h; S.cam.x = null; S.shake = 0; R.render(c, S, scale); const t = document.createElement('canvas'); t.width = 384; t.height = 224; const tx = t.getContext('2d'); tx.imageSmoothingEnabled = false; tx.drawImage(cv, 0, 0, 384, 224); shots.push([room.id, t.toDataURL('image/png')]); }
    }
    return { rooms, leaks: [...leaks], state: [...state], layers: R.layerCount ? R.layerCount() : 999, shots };
  });
  const sheet = await p.evaluate(async (shots) => {
    const cols = 6, c = document.createElement('canvas'); c.width = cols * 384; c.height = Math.ceil(shots.length / cols) * 238; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < shots.length; i++) { const im = new Image(); im.src = shots[i][1]; await im.decode(); x.drawImage(im, (i % cols) * 384, Math.floor(i / cols) * 238 + 14); x.fillStyle = '#ffd890'; x.font = '12px sans-serif'; x.fillText(shots[i][0], (i % cols) * 384 + 4, Math.floor(i / cols) * 238 + 11); }
    return c.toDataURL('image/png').split(',')[1];
  }, res.shots);
  writeFileSync(join(ROOT, `shots/rooms_check_${name}.png`), Buffer.from(sheet, 'base64'));
  const okAll = !res.leaks.length && !res.state.length && res.layers <= 10 && !errors.length;
  if (!okAll) failed++;
  console.log(`${okAll ? 'ok  ' : 'FAIL'} ${name}: ${res.rooms} rooms; sky past the edge in ${res.leaks.length}${res.leaks.length ? ' (' + res.leaks.slice(0, 10).join(' ') + ')' : ''}; canvas state left changed in ${res.state.length}; ${res.layers} room canvases kept; errors ${errors.length ? errors.slice(0, 3).join(' | ') : 0}`);
  await p.close();
}
await b.close();
process.exit(failed ? 1 : 0);
