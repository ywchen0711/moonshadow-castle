// What the game really draws, monster by monster: every species from every room's enemy list, in a room it lives in, in
// both castles, normal and elite; every boss summon in its boss's room; every enemy projectile. Each is drawn by the game's
// own render() at 1x into a 384x224 frame, once with it and once without, and the difference is what it looks like.
// Flags (and exits 1 on) anything drawn from its code template instead of its sprite, or so flat it reads as a square
// (few colours / few pixels). Writes shots/ingame_monsters.png (the 1x crops, shown at 2x for viewing).
//   node tools/ingameshots.mjs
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
const p = await b.newPage(); await p.setViewport({ width: 768, height: 448 });
const errors = []; p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
await p.setRequestInterception(true);
p.on('request', (r) => { const u = new URL(r.url()); if (u.host === 'msc.test') { const f = join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname)); return existsSync(f) ? r.respond({ body: readFileSync(f), contentType: TYPES[extname(f)] || 'application/octet-stream' }) : r.respond({ status: 404, body: '' }); } r.respond({ status: 404, body: '' }); });
await p.goto('http://msc.test/index.html', { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2000));
const res = await p.evaluate(async () => {
  const m = window.__msc; m.startNew(); document.querySelector('#dialog').classList.add('hidden'); m.begin(); window.__freeze = true;
  const { ROOMS, AREAS, ENEMIES, BOSSES } = await import('./js/data.js'); const R = await import('./js/render.js'); const SP = await import('./js/sprites.js');
  await SP.loadSprites();
  const S = m.S, G = m.G, c = document.createElement('canvas'); c.width = 384; c.height = 224; const x = c.getContext('2d');
  const cells = [], flags = [];
  const shot = (label, roomId, setup) => {
    G.loadRoom(S, roomId, null); S.ents = []; S.fade = 0; S.texts = []; S.drops = []; S.eshots = []; S.fx = []; S.sealed = false; S.boss = null; S.shake = 0;
    const fy = S.R.floorY(0) * 16, ent = setup(fy);
    const bx = ent.x, by = ent.y, bw = ent.w, bh = ent.h;
    S.p.x = Math.max(20, bx - 60); S.p.y = Math.min(fy - S.p.h, Math.max(16, by + 30)); S.p.inv = 0;
    const draw = () => { S.cam.x = null; R.render(x, S, 1); return x.getImageData(0, 0, 384, 224).data; };
    const keepE = S.ents.slice(), keepS = S.eshots.slice();
    const a = draw(); S.ents = []; S.eshots = []; const z = draw(); S.ents = keepE; S.eshots = keepS;
    // where it is on screen: the camera after the snap
    const cx = Math.round(S.cam.x), cy = Math.round(S.cam.y);
    const x0 = Math.max(0, Math.round(bx - cx) - 24), y0 = Math.max(0, Math.round(by - cy) - 24), x1 = Math.min(384, Math.round(bx - cx + bw) + 24), y1 = Math.min(224, Math.round(by - cy + bh) + 24);
    let px = 0; const cols = new Set();
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * 384 + xx) * 4; if (Math.abs(a[i] - z[i]) + Math.abs(a[i + 1] - z[i + 1]) + Math.abs(a[i + 2] - z[i + 2]) > 30) { px++; cols.add((a[i] >> 3) + ',' + (a[i + 1] >> 3) + ',' + (a[i + 2] >> 3)); } }
    const t = document.createElement('canvas'); t.width = 72; t.height = 72; const tx = t.getContext('2d'); tx.imageSmoothingEnabled = false;
    tx.putImageData(new ImageData(a, 384, 224), -(Math.round(bx - cx + bw / 2) - 36), -(Math.round(by - cy + bh / 2) - 36));
    cells.push({ label, png: t.toDataURL('image/png'), px, cols: cols.size, sprite: ent.spriteKey ? SP.hasSprite(ent.spriteKey) : null });
    return { px, cols: cols.size };
  };
  const roomFor = (kind, rev) => { const r = ROOMS.find((r) => !r.boss && !r.special && !r.id.startsWith('R:') && (AREAS[r.area].enemies || []).includes(kind)); return r ? (rev ? 'R:' + r.id : r.id) : null; };
  const ids = Object.keys(ENEMIES).filter((k) => !BOSSES[k]);
  const placeMonster = (kind, fy, elite, lv, hang) => {
    const e = G.spawnEnemy(S, kind, 200, fy, lv); e.spriteKey = 'm_' + kind;
    if (e.st === 'under') e.st = 'idle';                 // the zombie, already up
    if (e.st === 'hang' && !hang) { e.st = kind === 'bat' ? 'fly' : 'walk'; e.y = fy - e.h - (e.fly ? 40 : 0); }   // bats and spiders also hanging, below
    if (elite) G.promote(S, e, 'elite');
    e.t = 1.2; return e;
  };
  for (const kind of ids) for (const [rev, elite, tag] of [[false, false, ''], [false, true, ' elite'], [true, false, ' rev']]) {
    const room = roomFor(kind, rev); if (!room) { flags.push(kind + tag + ': lives in no room'); continue; }
    const r = shot(kind + tag, room, (fy) => placeMonster(kind, fy, elite, rev ? 30 : 5));
    const e = ENEMIES[kind], area = e.w * e.h;
    if (!cells[cells.length - 1].sprite) flags.push(kind + tag + ': drawn from its code template (no sprite)');
    else if (r.cols < 6 || r.px < area * 0.3) flags.push(`${kind}${tag}: looks flat (${r.cols} colours, ${r.px} px)`);
  }
  // the hanging ones, as they wait on the ceiling
  for (const kind of ['bat', 'spider']) { shot(kind + ' hanging', roomFor(kind, false), (fy) => placeMonster(kind, fy, false, 5, true)); }
  // boss summons, in the boss's room
  const summons = [['witch', 'book'], ['greatbat', 'bat'], ...Object.entries(BOSSES).filter(([, B]) => B.minion).map(([k, B]) => [k, B.minion])];
  for (const [boss, kind] of summons) {
    const room = ROOMS.find((r) => r.boss === boss); if (!room) continue;
    shot(`${kind} (${boss})`, room.id, (fy) => placeMonster(kind, fy, false, 10));
    if (!cells[cells.length - 1].sprite) flags.push(`${kind} summoned by ${boss}: no sprite`);
  }
  // enemy projectiles
  // the mimic in disguise
  shot('mimic disguised', roomFor('mimic', false), (fy) => { const e = placeMonster('mimic', fy, false, 5); e.st = 'disguise'; return e; });
  for (const k of ['fire', 'orb', 'magic', 'bone', 'rock', 'wave', 'gear', 'ice', 'venom', 'seed', 'axe', 'meteor', 'batshot']) {
    shot('shot: ' + k, 'c2', (fy) => { const s = { x: 196, y: fy - 40, w: 10, h: 10, vx: -60, vy: 0, dmg: 1, life: 4, k, grav: 0, wall: false, t: 0.3, r: 5, wave: 1 }; S.eshots.push(s); return s; });
  }
  return { cells, flags };
});
const sheet = await p.evaluate(async (cells) => {
  const cols = 9, W = 160, H = 176, c = document.createElement('canvas'); c.width = cols * W; c.height = Math.ceil(cells.length / cols) * H; const x = c.getContext('2d');
  x.fillStyle = '#100c1a'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = false;
  for (let i = 0; i < cells.length; i++) {
    const im = new Image(); im.src = cells[i].png; await im.decode();
    const cx = (i % cols) * W, cy = Math.floor(i / cols) * H; x.drawImage(im, cx + 8, cy + 20, 144, 144);
    x.fillStyle = cells[i].sprite === false ? '#ff6a5a' : '#ffd890'; x.font = '11px sans-serif'; x.fillText(cells[i].label, cx + 6, cy + 13);
  }
  return c.toDataURL('image/png').split(',')[1];
}, res.cells);
writeFileSync(join(ROOT, 'shots/ingame_monsters.png'), Buffer.from(sheet, 'base64'));
console.log(`${res.cells.length} drawn in rooms; flagged ${res.flags.length}${res.flags.length ? ':\n  ' + res.flags.join('\n  ') : ''}`);
console.log('errors', errors.slice(0, 5));
await b.close();
process.exit(res.flags.length || errors.length ? 1 : 0);
