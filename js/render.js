// All drawing: procedural gothic pixel art for rooms, the hero, enemies, bosses, effects and the HUD.
// The canvas is scaled so that one unit = one game pixel; positions are rounded to whole pixels.
import { TILE, CW, CH, AREAS, ITEMS, BOSSES, RELICS, ROOMS, ENEMIES, ROOM_GEAR } from './data.js';
import { T } from './world.js';
import { stats, expToNext, getRoom, subCost } from './game.js';
import { L, t, getLang } from './i18n.js';
import * as I from './items.js';
import { hasSprite, drawFrame, animOf, frameIndex, SPRITES } from './sprites.js';

export const VW = CW * TILE, VH = CH * TILE;
let ctx = null;
const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const hash = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
function shade(hex, k) { // k < 0 darker, > 0 lighter
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (k < 0) { r *= 1 + k; g *= 1 + k; b *= 1 + k; } else { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// ------------------------------------------------------------------ the room layer (prerendered once per room)
// Only the last few rooms are kept: every room canvas costs about 340 KB per screen, and keeping all ~680 rooms of both
// castles ran into the browser's canvas memory limit on long sessions (phones then show blank or garbled backgrounds).
const layerCache = {}, layerOrder = [], LAYER_KEEP = 10;
export const layerCount = () => layerOrder.length;
function roomLayer(R0) {
  const i = layerOrder.indexOf(R0.id);
  if (i >= 0) { layerOrder.splice(i, 1); layerOrder.push(R0.id); }
  if (layerCache[R0.id] && !R0.dirty) return layerCache[R0.id];
  R0.dirty = false;
  if (i < 0) layerOrder.push(R0.id);
  while (layerOrder.length > LAYER_KEEP) { const old = layerOrder.shift(), L0 = layerCache[old]; if (L0) { L0.cv.width = L0.cv.height = 0; delete layerCache[old]; } }
  const cv = layerCache[R0.id]?.cv || document.createElement('canvas');
  cv.width = R0.W * TILE; cv.height = R0.H * TILE;
  const prev = ctx; ctx = cv.getContext('2d'); ctx.clearRect(0, 0, cv.width, cv.height);
  const r = R0.room, A = AREAS[r.area], rnd = rng(hash(R0.id + 'art')), tiles = R0.tiles;
  const air = (x, y) => x >= 0 && y >= 0 && x < R0.W && y < R0.H && tiles[y][x] !== T.SOLID && tiles[y][x] !== T.BREAK;
  // ---- back wall
  if (!r.outside) {
    for (let y = 0; y < R0.H; y++) for (let x = 0; x < R0.W; x++) {
      const bx = x * TILE, by = y * TILE;
      R(bx, by, 16, 16, A.wall);
      // dim bricks
      const off = (y % 2) * 8;
      ctx.fillStyle = shade(A.wall, -0.25);
      ctx.fillRect(bx, by + 7, 16, 1); ctx.fillRect(bx + ((off + 4) % 16), by, 1, 7); ctx.fillRect(bx + ((off + 12) % 16), by + 8, 1, 8);
      if (rnd() < 0.05) R(bx + 3 + rnd() * 9, by + 2 + rnd() * 10, 2, 1, shade(A.wall, 0.12));
    }
    for (let row = 0; row < r.h; row++) for (let cx = 0; cx < r.w; cx++) decorateCell(R0, cx, row, A, rnd);
  } else {
    // the courtyard: dark hills and the castle in the distance are drawn in screen space; here: an iron fence and dead trees
    for (let cx = 0; cx < r.w; cx++) {
      const fy = R0.floorY(0) * TILE;
      for (let x = cx * VW; x < cx * VW + VW; x += 6) { R(x, fy - 26, 1, 26, '#1a1626'); R(x - 1, fy - 28, 3, 2, '#1a1626'); }
      R(cx * VW, fy - 22, VW, 2, '#1a1626'); R(cx * VW, fy - 8, VW, 2, '#1a1626');
      if (cx === 1) tree(cx * VW + 120, fy, rnd);
    }
    gate(R0.W * TILE - 2 * TILE, R0.floorY(0) * TILE);
  }
  // ---- solid tiles
  for (let y = 0; y < R0.H; y++) for (let x = 0; x < R0.W; x++) {
    const tt = tiles[y][x], bx = x * TILE, by = y * TILE;
    if (tt === T.SOLID || tt === T.BREAK) {
      R(bx, by, 16, 16, A.brick);
      ctx.fillStyle = shade(A.brick, -0.3);
      const off = (y % 2) * 8; ctx.fillRect(bx, by + 7, 16, 1); ctx.fillRect(bx, by + 15, 16, 1); ctx.fillRect(bx + off, by, 1, 7); ctx.fillRect(bx + (off + 8) % 16, by + 8, 1, 7);
      ctx.fillStyle = shade(A.brick, 0.12); ctx.fillRect(bx + off + 1, by, 6, 1); ctx.fillRect(bx + (off + 9) % 16, by + 8, 6, 1);
      if (rnd() < 0.12) R(bx + 2 + rnd() * 10, by + 2 + rnd() * 10, 2, 2, shade(A.brick, -0.15));
      if (air(x, y - 1)) { R(bx, by, 16, 3, A.trim); R(bx, by + 3, 16, 1, shade(A.trim, -0.4)); if (r.area === 'catacombs' && rnd() < 0.4) R(bx + rnd() * 12, by + 3, 3, 2 + rnd() * 3, '#3e5a3a'); if (r.outside) { R(bx, by - 2, 16, 3, '#2e4a2a'); for (let k = 0; k < 4; k++) R(bx + rnd() * 15, by - 3 - rnd() * 2, 1, 2, '#3e6a32'); } }
      if (air(x, y + 1)) R(bx, by + 14, 16, 2, shade(A.brick, -0.45));
      if (air(x - 1, y)) R(bx, by, 1, 16, shade(A.brick, 0.2));
      if (air(x + 1, y)) R(bx + 15, by, 1, 16, shade(A.brick, -0.4));
      if (tt === T.BREAK) { ctx.fillStyle = '#100a08'; ctx.fillRect(bx + 4, by + 2, 1, 5); ctx.fillRect(bx + 5, by + 6, 3, 1); ctx.fillRect(bx + 8, by + 7, 1, 6); ctx.fillRect(bx + 11, by + 3, 1, 4); }
    } else if (tt === T.GRATE) {
      R(bx, by, 16, 16, 'rgba(10,8,16,0.35)');
      for (let k = 1; k < 16; k += 5) { R(bx + k, by, 2, 16, '#5a5a6a'); R(bx + k, by, 1, 16, '#8a8a9a'); }
      R(bx, by + 3, 16, 2, '#4a4a58'); R(bx, by + 11, 16, 2, '#4a4a58');
    } else if (tt === T.PLAT) {
      R(bx, by, 16, 4, A.trim); R(bx, by + 4, 16, 1, shade(A.trim, -0.5)); R(bx, by, 16, 1, shade(A.trim, 0.35));
      if (!air(x - 1, y) || tiles[y][x - 1] !== T.PLAT) R(bx + 1, by + 5, 3, 3, shade(A.trim, -0.55));
      if (x + 1 < R0.W && tiles[y][x + 1] !== T.PLAT) R(bx + 12, by + 5, 3, 3, shade(A.trim, -0.55));
    }
  }
  ctx = prev;
  return (layerCache[R0.id] = { cv });
}
function tree(x, fy, rnd) {
  ctx.fillStyle = '#120e18'; ctx.fillRect(x, fy - 80, 6, 80);
  const branch = (bx, by, len, dir, d) => { for (let i = 0; i < len; i++) ctx.fillRect(bx + i * dir, by - i * 0.6, 2, 2); if (d > 0) { branch(bx + len * dir * 0.6, by - len * 0.36, len * 0.6, dir, d - 1); branch(bx + len * dir * 0.8, by - len * 0.5, len * 0.5, -dir, d - 1); } };
  branch(x + 3, fy - 60, 30, 1, 2); branch(x + 3, fy - 50, 26, -1, 2); branch(x + 3, fy - 76, 20, 1, 1);
}
function gate(x, fy) {
  R(x - 30, fy - 120, 60, 120, '#1c1828');
  ctx.fillStyle = '#100c18'; ctx.beginPath(); ctx.moveTo(x - 22, fy); ctx.lineTo(x - 22, fy - 70); ctx.quadraticCurveTo(x, fy - 100, x + 22, fy - 70); ctx.lineTo(x + 22, fy); ctx.fill();
  for (let i = -18; i <= 18; i += 6) R(x + i, fy - 84 + Math.abs(i) * 0.6, 2, 84 - Math.abs(i) * 0.6, '#3a3448');
  for (let k = 0; k < 7; k++) R(x - 40 + k * 12, fy - 128, 8, 8, '#1c1828');
}
function window_(x, y, w, h, frame) {
  // a pointed gothic window: transparent so that the screen-space sky shows through
  ctx.save(); ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + w * 0.6); ctx.quadraticCurveTo(x + w / 2, y - w * 0.4, x + w, y + w * 0.6); ctx.lineTo(x + w, y + h); ctx.fill();
  ctx.restore();
  ctx.fillStyle = frame; ctx.fillRect(x - 2, y + h, w + 4, 3); ctx.fillRect(x + w / 2 - 1, y + w * 0.3, 2, h - w * 0.3); ctx.fillRect(x, y + h * 0.55, w, 1);
  ctx.strokeStyle = frame; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 1, y + h); ctx.lineTo(x - 1, y + w * 0.6); ctx.quadraticCurveTo(x + w / 2, y - w * 0.45, x + w + 1, y + w * 0.6); ctx.lineTo(x + w + 1, y + h); ctx.stroke();
}
function decorateCell(R0, cx, row, A, rnd) {
  const x0 = cx * VW, top = row * CH * TILE + 16, fy = R0.floorY(row) * TILE, area = R0.room.area;
  // pillars at the cell edges
  for (const px of [x0 + 24, x0 + VW - 40]) { R(px, top, 16, fy - top, shade(A.wall, 0.08)); R(px + 2, top, 2, fy - top, shade(A.wall, 0.2)); R(px + 13, top, 3, fy - top, shade(A.wall, -0.3)); R(px - 3, fy - 10, 22, 10, shade(A.wall, 0.15)); R(px - 3, top, 22, 6, shade(A.wall, 0.15)); }
  if (area === 'entrance' || area === 'keep' || area === 'clock') {
    if (A.moon) { window_(x0 + 76, top + 22, 30, 74, shade(A.wall, -0.4)); window_(x0 + VW - 106, top + 22, 30, 74, shade(A.wall, -0.4)); }
    if (area === 'entrance') { for (const bx of [x0 + 170]) { R(bx, top + 8, 22, 52, '#7a1424'); R(bx, top + 8, 22, 3, '#d8b060'); R(bx + 8, top + 26, 6, 10, '#d8b060'); ctx.fillStyle = '#7a1424'; ctx.beginPath(); ctx.moveTo(bx, top + 60); ctx.lineTo(bx + 11, top + 70); ctx.lineTo(bx + 22, top + 60); ctx.fill(); } }
    if (area === 'keep') { // stained glass tint over the windows + a chandelier
      R(x0 + 176, top, 1, 30, '#2a1a10'); ctx.fillStyle = '#d8a040'; ctx.fillRect(x0 + 160, top + 30, 34, 3); for (let k = 0; k < 5; k++) { R(x0 + 160 + k * 8, top + 26, 2, 4, '#f4e8c8'); }
      R(x0 + 120, fy - 3, 150, 3, '#8a1830');
    }
    if (area === 'clock') { gearArt(x0 + 190, top + 60, 36, rnd() * 6, shade(A.wall, 0.18)); gearArt(x0 + 222, top + 98, 20, rnd() * 6, shade(A.wall, 0.12)); R(x0 + 140, top, 2, 90, '#5a4a30'); ctx.fillStyle = '#b8a070'; ctx.beginPath(); ctx.arc(x0 + 141, top + 96, 9, 0, 7); ctx.fill(); }
  }
  if (A.style && !['hall', 'crypt', 'library', 'clock', 'keep'].includes(A.style)) decorateStyle(R0, cx, row, A, rnd, x0, top, fy, A.style);
  if (area === 'catacombs') {
    for (let k = 0; k < 3; k++) { const nx = x0 + 70 + k * 90, ny = top + 30 + rnd() * 30; R(nx, ny, 26, 18, '#0c1210'); for (let s = 0; s < 3; s++) { skull(nx + 4 + s * 7, ny + 9); } }
    ctx.strokeStyle = 'rgba(200,210,200,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); for (let k = 0; k < 4; k++) { ctx.moveTo(x0 + 16, top + k * 6); ctx.lineTo(x0 + 16 + 24 - k * 6, top); } ctx.stroke();
  }
  if (area === 'library') {
    for (let s = 0; s < 2; s++) {
      const sx = x0 + 52 + s * 160, sw = 112, sy = top + 6, sh = fy - top - 6;
      R(sx - 3, sy, sw + 6, sh, '#2a160a'); R(sx - 3, sy, sw + 6, 3, '#8a6030');
      for (let shelf = sy + 6; shelf < sy + sh - 20; shelf += 22) {
        let bx = sx;
        while (bx < sx + sw - 4) { const w = 3 + Math.floor(rnd() * 3), h = 12 + Math.floor(rnd() * 6), col = ['#7a1a1a', '#1a3a6a', '#2a5a2a', '#6a4a1a', '#4a1a5a', '#8a7a3a'][Math.floor(rnd() * 6)]; R(bx, shelf + 18 - h, w, h, col); R(bx, shelf + 20 - h, w, 1, '#d8b060'); bx += w + (rnd() < 0.1 ? 4 : 0); }
        R(sx, shelf + 18, sw, 3, '#5a3a18');
      }
    }
  }
}
function skull(x, y) { R(x - 2, y - 3, 5, 4, '#c8c0a8'); R(x - 1, y + 1, 3, 1, '#c8c0a8'); R(x - 1, y - 2, 1, 1, '#000'); R(x + 1, y - 2, 1, 1, '#000'); }
function gearArt(x, y, r, a, col) {
  ctx.fillStyle = col; ctx.beginPath();
  for (let i = 0; i < 24; i++) { const ang = a + i / 24 * Math.PI * 2, rr = i % 2 ? r : r * 0.82; ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); }
  ctx.fill(); ctx.fillStyle = shade(col.startsWith('#') ? col : '#444444', -0.4); ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, 7); ctx.fill();
}

// ------------------------------------------------------------------ sky (screen space, parallax)
function sky(S, A, camx, camy) {
  const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, A.sky[0]); g.addColorStop(1, A.sky[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  const rnd = rng(77);
  for (let i = 0; i < 60; i++) { const x = (rnd() * 800 - camx * 0.05) % 800, y = rnd() * 150; if (x >= 0 && x < VW) R(x, y, 1, 1, rnd() < 0.3 ? '#ffffff' : '#9aa0c8'); }
  if (A.moon || S.R.room.outside) {
    const mx = 280 - camx * 0.04, my = 52 - camy * 0.02;
    const glow = ctx.createRadialGradient(mx, my, 10, mx, my, 70); glow.addColorStop(0, 'rgba(255,240,220,0.35)'); glow.addColorStop(1, 'rgba(255,240,220,0)'); ctx.fillStyle = glow; ctx.fillRect(mx - 70, my - 70, 140, 140);
    ctx.fillStyle = S.R.room.area === 'keep' ? '#ffb090' : '#fff4dc'; ctx.beginPath(); ctx.arc(mx, my, 22, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(200,180,160,0.35)'; ctx.beginPath(); ctx.arc(mx - 6, my - 5, 5, 0, 7); ctx.arc(mx + 8, my + 6, 4, 0, 7); ctx.arc(mx + 3, my - 10, 3, 0, 7); ctx.fill();
  }
  // far castle silhouette and hills
  const hx = -camx * 0.15;
  ctx.fillStyle = '#16122a';
  ctx.beginPath(); ctx.moveTo(0, VH); for (let x = 0; x <= VW; x += 8) ctx.lineTo(x, 150 + Math.sin((x - hx) * 0.02) * 12 + Math.sin((x - hx) * 0.05) * 5); ctx.lineTo(VW, VH); ctx.fill();
  if (S.R.room.outside) {
    const cx = 250 - camx * 0.1;
    ctx.fillStyle = '#0e0a1c';
    ctx.fillRect(cx, 70, 60, 90); ctx.fillRect(cx - 30, 100, 30, 60); ctx.fillRect(cx + 60, 90, 26, 70); ctx.fillRect(cx + 20, 40, 18, 40);
    for (const [tx, ty, tw] of [[cx + 20, 40, 18], [cx - 30, 100, 30], [cx + 60, 90, 26], [cx, 70, 60]]) { ctx.beginPath(); ctx.moveTo(tx - 3, ty); ctx.lineTo(tx + tw / 2, ty - 26); ctx.lineTo(tx + tw + 3, ty); ctx.fill(); }
    ctx.fillStyle = '#ffd890'; for (const [wx, wy] of [[cx + 10, 90], [cx + 40, 110], [cx + 26, 60], [cx - 18, 120], [cx + 70, 112]]) ctx.fillRect(wx, wy, 2, 3);
  }
}

// ------------------------------------------------------------------ hero
const HERO = { hair: '#e4e8f2', hairS: '#a0a8c4', skin: '#f2d6c4', coat: '#2a3266', coatS: '#1a2048', trim: '#d8b060', cape: '#1a1230', capeIn: '#8a1830', boot: '#3a2624', pants: '#4a4058' };
function drawHero(S, p) {
  const st = stats(p), x = Math.round(p.x + p.w / 2), y = Math.round(p.y + p.h);
  if (p.inv > 0 && p.hurtT <= 0 && Math.floor(S.time * 20) % 2) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(p.face, 1);
  if (p.bat) { drawBat(S, 0, -6, 1.3, '#4a2a6a', '#b080ff', S.time * 14); ctx.restore(); return; }
  if (p.mist) { for (let i = 0; i < 7; i++) { const a = S.time * 3 + i, r2 = 4 + (i % 3) * 2; ctx.fillStyle = `rgba(220,230,255,${0.25 + (i % 2) * 0.15})`; ctx.beginPath(); ctx.arc(Math.cos(a) * r2, -6 + Math.sin(a * 1.3) * r2 * 0.7, 4 + (i % 3), 0, 7); ctx.fill(); } ctx.restore(); return; }
  const H = HERO, walk = p.ground && Math.abs(p.vx) > 10 && !p.crouch, ph = walk ? Math.floor(p.anim * 10) % 4 : 0;
  const air = !p.ground, sliding = p.slideT > 0, crouch = p.crouch && !sliding, atk = p.atkT > 0, k = atk ? 1 - p.atkT / p.atkDur : 0;
  const hurt = p.hurtT > 0, dash = p.dashT > 0;
  let by = crouch ? 7 : sliding ? 12 : 0;                  // body drop
  if (!air && !walk && !crouch && !atk && !sliding) by += Math.round(Math.sin(S.time * 3) * 0.6);
  const lean = p.hp <= 0 ? -1.45 : sliding ? 0.9 : dash ? -0.15 : hurt ? -0.25 : 0;
  ctx.rotate(lean * 0.6);
  // cape
  const flutter = Math.sin(S.time * 8) * 2 + Math.min(8, Math.abs(p.vx) / 18), lift = air ? (p.vy < 0 ? 6 : -6) : 0;
  ctx.fillStyle = H.cape; ctx.beginPath(); ctx.moveTo(-3, -22 + by); ctx.lineTo(3, -22 + by); ctx.lineTo(-2, -2 + by * 0.3 - lift * 0.3); ctx.lineTo(-9 - flutter, -1 - lift + by * 0.2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = H.capeIn; ctx.beginPath(); ctx.moveTo(-3, -21 + by); ctx.lineTo(-9 - flutter, -1 - lift + by * 0.2); ctx.lineTo(-6 - flutter, -1 - lift + by * 0.2); ctx.closePath(); ctx.fill();
  // legs
  const legs = crouch ? [[-3, -6, 4, 6], [1, -5, 4, 5]] : sliding ? [[-6, -4, 12, 4]] : air ? [[-3, -10, 3, 7], [1, -9, 3, 6]] : walk ? [[[-3, -1, 1, 3][ph] - 1, -10, 3, 10], [[2, 0, -2, 0][ph], -10, 3, 10]] : [[-3, -10, 3, 10], [1, -10, 3, 10]];
  legs.forEach(([lx, ly, lw, lh], i) => { R(lx, ly, lw, lh, i ? H.pants : shade(H.pants, -0.25)); R(lx, ly + lh - 3, lw + 1, 3, H.boot); });
  // torso and coat tails
  const ty = -21 + by;
  if (!sliding) { R(-4, ty, 8, 12, H.coat); R(-5, ty + 9, 10, 4, H.coatS); R(-4, ty + 9, 8, 1, H.trim); R(0, ty + 1, 1, 8, H.trim); R(-4, ty, 8, 1, shade(H.coat, 0.2)); }
  else { R(-8, -10, 14, 6, H.coat); R(-8, -6, 14, 1, H.trim); }
  // head
  const hx = sliding ? 5 : 0, hy = sliding ? -14 : ty - 8;
  R(hx - 3, hy + 1, 7, 7, H.skin); R(hx + 2, hy + 3, 1, 2, '#3a1a3a'); R(hx + 3, hy + 6, 1, 1, '#d8a090');
  R(hx - 4, hy - 1, 8, 3, H.hair); R(hx - 5, hy, 3, 10, H.hair); R(hx - 6, hy + 4, 2, 10, H.hairS); R(hx + 3, hy, 2, 3, H.hair); R(hx - 4, hy - 2, 5, 1, '#ffffff');
  R(hx - 2, hy + 8, 5, 2, H.trim);                          // collar
  // arm + sword
  if (atk) {
    const ext = k < 0.15 ? -0.6 : k < 0.6 ? 1 : 0.6;
    const ay = (p.atkLow ? -6 : -17) + by * (p.atkLow ? 0 : 1);
    R(0, ay, 5 + ext * 2, 3, H.coat); R(5 + ext * 2, ay, 2, 3, H.skin);
    const wi = p.eq.weapon, cls = wi ? I.BASES[wi.b].c : 'fist', reach = st.reach - 2;
    const blade = weaponColour(wi), heavy = ['greatsword', 'greataxe', 'hammer'].includes(cls);
    if (ext > 0) {
      if (cls === 'whip') { ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(8, ay + 1); ctx.quadraticCurveTo(reach * 0.5, ay - 6 + k * 12, reach, ay + 1 + Math.sin(k * 9) * 3); ctx.stroke(); ctx.lineWidth = 1; R(6, ay - 1, 3, 4, H.trim); }
      else if (cls === 'axe' || cls === 'greataxe') { R(7, ay, reach - 8, 2, '#7a5030'); ctx.fillStyle = blade; ctx.beginPath(); ctx.moveTo(reach - 4, ay - 6); ctx.quadraticCurveTo(reach + 4, ay + 1, reach - 4, ay + 8); ctx.lineTo(reach - 8, ay + 1); ctx.fill(); }
      else if (cls === 'mace' || cls === 'hammer') { R(7, ay, reach - 8, 2, '#7a5030'); if (cls === 'hammer') R(reach - 8, ay - 5, 8, 12, blade); else { ctx.fillStyle = blade; ctx.beginPath(); ctx.arc(reach - 4, ay + 1, 4, 0, 7); ctx.fill(); } }
      else if (cls === 'spear') { R(4, ay, reach - 6, 2, '#a87a40'); ctx.fillStyle = blade; ctx.beginPath(); ctx.moveTo(reach + 2, ay + 1); ctx.lineTo(reach - 6, ay - 3); ctx.lineTo(reach - 6, ay + 5); ctx.fill(); }
      else if (cls !== 'fist') { R(7, ay - 2, 2, 7, H.trim); R(9, ay, reach - 4, heavy ? 3 : 2, blade); R(9, ay, reach - 4, 1, '#ffffff'); if (cls === 'katana') R(reach + 3, ay - 1, 2, 1, blade); }
      if (k > 0.15 && k < 0.5 && cls !== 'whip') { ctx.fillStyle = wi && wi.q === 'u' ? 'rgba(255,220,140,0.5)' : wi && wi.q === 'set' ? 'rgba(140,255,140,0.45)' : 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(6, ay + 1, reach, -0.7, 0.7); ctx.arc(6, ay + 1, reach - 6, 0.7, -0.7, true); ctx.fill(); }
    } else if (cls !== 'fist') { R(-2, ay - 8, 2, 9, blade); R(-3, ay, 4, 1, H.trim); }
  } else if (!sliding) {
    R(1, ty + 2, 3, 8, H.coatS); R(1, ty + 9, 3, 2, H.skin);
    R(-2, ty + 8, 1, 7, '#8a8a9a');                       // sheathed sword
  }
  ctx.restore();
}
function drawBat(S, x, y, s, body, wing, phase) {
  const f = Math.sin(phase) * 5 * s;
  ctx.fillStyle = wing; ctx.beginPath(); ctx.moveTo(x - 2 * s, y); ctx.lineTo(x - 9 * s, y - 2 * s - f); ctx.lineTo(x - 7 * s, y + 2 * s); ctx.lineTo(x - 4 * s, y + 1 * s); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 2 * s, y); ctx.lineTo(x + 9 * s, y - 2 * s - f); ctx.lineTo(x + 7 * s, y + 2 * s); ctx.lineTo(x + 4 * s, y + 1 * s); ctx.fill();
  ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(x, y, 3 * s, 3.4 * s, 0, 0, 7); ctx.fill();
  R(x - 2 * s, y - 4 * s, s, 2 * s, body); R(x + 1 * s, y - 4 * s, s, 2 * s, body);
  R(x - 1.4 * s, y - 1 * s, Math.max(1, s * 0.8), Math.max(1, s * 0.8), '#ff3a3a'); R(x + 0.8 * s, y - 1 * s, Math.max(1, s * 0.8), Math.max(1, s * 0.8), '#ff3a3a');
}

// ------------------------------------------------------------------ enemies
// an elite is its species' art drawn 1.25x from its feet (the art is drawn at the normal size, then scaled)
function drawElite(S, e) {
  // sprite monsters: drawn at 1x (whole pixels) with a red rim, not scaled up by 25%
  if (hasSprite('m_' + e.kind)) { drawEnemy(S, e); return; }
  const fx = e.x + e.w / 2, fy = e.y + e.h, keep = [e.x, e.y, e.w, e.h];
  ctx.save(); ctx.translate(fx, fy); ctx.scale(e.w / e.bw, e.h / e.bh); ctx.translate(-fx, -fy);
  e.w = e.bw; e.h = e.bh; e.x = fx - e.w / 2; e.y = fy - e.h;
  try { drawEnemy(S, e); } finally { [e.x, e.y, e.w, e.h] = keep; ctx.restore(); }
}
// paralysis stars, an ice block, dripping blood, poison bubbles
function drawStatus(S, e) {
  const cx = e.x + e.w / 2;
  if (e.frozen > 0) { R(e.x - 2, e.y - 2, e.w + 4, e.h + 4, 'rgba(150,215,255,0.28)'); ctx.strokeStyle = 'rgba(210,245,255,0.9)'; ctx.lineWidth = 1; ctx.strokeRect(Math.round(e.x - 2) + 0.5, Math.round(e.y - 2) + 0.5, e.w + 3, e.h + 3); R(e.x, e.y, 2, 4, 'rgba(255,255,255,0.8)'); }
  if (e.stun > 0) for (let i = 0; i < 3; i++) { const a = S.time * 7 + i * 2.09, x = cx + Math.cos(a) * 9, y = e.y - 6 + Math.sin(a) * 2.5; R(x - 1, y, 3, 1, '#ffe85a'); R(x, y - 1, 1, 3, '#ffe85a'); R(x, y, 1, 1, '#ffffff'); }
  if (e.bleed) for (let i = 0; i < 2; i++) { const y = e.y + 4 + ((S.time * 38 + i * 11) % Math.max(6, e.h - 4)); R(cx - 3 + i * 6, y, 1, 2, '#d0102a'); }
  if (e.slow > 0 && !(e.frozen > 0)) for (let i = 0; i < 2; i++) { const a = S.time * 2 + i * 3.14, x = cx + Math.cos(a) * 7, y = e.y + e.h * 0.4 + Math.sin(a * 1.3) * 3; R(x - 1, y, 3, 1, '#9ad8ff'); R(x, y - 1, 1, 3, '#9ad8ff'); }
  if (e.pois) for (let i = 0; i < 2; i++) { const k = (S.time * 1.6 + i * 0.5) % 1; R(cx - 2 + i * 5 + Math.sin(S.time * 6 + i) * 1.5, e.y - 2 - k * 10, 2, 2, `rgba(122,255,90,${1 - k})`); }
}
function drawEnemy(S, e) {
  const x = Math.round(e.x + e.w / 2), y = Math.round(e.y + e.h), fl = e.flash > 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(e.face < 0 ? -1 : 1, 1);
  if (fl) ctx.filter = 'brightness(3)';
  if (e.tier === 'unique' || e.tier === 'champion' || e.tier === 'elite') { ctx.shadowColor = e.tier === 'elite' ? '#ff2a2a' : e.tier === 'unique' ? '#ffd070' : '#5a8aff'; ctx.shadowBlur = e.tier === 'elite' ? 9 : 6; }
  if (S.freeze > 0) ctx.filter = 'grayscale(1) brightness(1.2)';
  else if (e.frozen > 0) ctx.filter = 'grayscale(1) brightness(1.5) sepia(0.6) hue-rotate(170deg) saturate(3)';
  else if (e.pois && !fl) ctx.filter = 'sepia(0.6) hue-rotate(60deg) saturate(2)';
  const tm = S.time + (e.hx || 0) * 0.01;
  if (e.boss && hasSprite(e.kind)) { if (fl && !e.frozen) ctx.filter = S.freeze > 0 ? 'grayscale(1) brightness(1.2)' : 'none'; spriteBoss(S, e, BOSSES[e.kind], tm); ctx.restore(); ctx.filter = 'none'; ctx.shadowBlur = 0; return; }
  if (!e.boss && hasSprite('m_' + e.kind)) { if (fl && !e.frozen) ctx.filter = S.freeze > 0 ? 'grayscale(1) brightness(1.2)' : 'none'; spriteMonster(S, e, ENEMIES[e.kind], tm); ctx.restore(); ctx.filter = 'none'; ctx.shadowBlur = 0; return; }
  // the rest are drawn in code: drawn at one game pixel per pixel on a scratch canvas, then outlined and shaded there
  const main = ctx, inked = !e.boss && !!outlineBegin();
  if (inked) ctx = OUT.x;
  try { drawCode(S, e, tm); } finally { if (inked) { ctx = main; outlineEnd(e); } }
  ctx.restore();
  ctx.filter = 'none'; ctx.shadowBlur = 0;
}
// the scratch canvases for outlining code-drawn monsters (the feet at OX, OY)
const OUT = { c: null, x: null, c2: null, x2: null }, OW = 112, OH = 112, OX = 56, OY = 100;
function outlineBegin() {
  if (typeof document === 'undefined') return false;
  if (!OUT.c) { OUT.c = document.createElement('canvas'); OUT.c.width = OW; OUT.c.height = OH; OUT.x = OUT.c.getContext('2d'); OUT.c2 = document.createElement('canvas'); OUT.c2.width = OW; OUT.c2.height = OH; OUT.x2 = OUT.c2.getContext('2d'); }
  const x = OUT.x; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, OW, OH); x.translate(OX, OY); x.imageSmoothingEnabled = false;
  return true;
}
// a dark one-pixel outline around the drawing, light from above and shadow below: the detail level of the sprite art
function outlineEnd(e) {
  const x = OUT.x2; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, OW, OH);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) x.drawImage(OUT.c, dx, dy);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = '#0a0612'; x.fillRect(0, 0, OW, OH);
  x.globalCompositeOperation = 'source-over'; x.drawImage(OUT.c, 0, 0);
  // a bevel: the lit top-left edge of every shape, and its shaded bottom-right edge
  const b = OUT.x3 || (OUT.c3 = document.createElement('canvas'), OUT.c3.width = OW, OUT.c3.height = OH, OUT.x3 = OUT.c3.getContext('2d'));
  for (const [d, col] of [[1, 'rgba(255,250,235,0.45)'], [-1, 'rgba(8,2,16,0.42)']]) {
    b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, OW, OH); b.drawImage(OUT.c, 0, 0);
    b.globalCompositeOperation = 'destination-out'; b.drawImage(OUT.c, d, d);
    b.globalCompositeOperation = 'source-in'; b.fillStyle = col; b.fillRect(0, 0, OW, OH);
    x.drawImage(OUT.c3, 0, 0);
  }
  const top = OY - Math.max(8, e.bh || e.h) - 4, g = x.createLinearGradient(0, top, 0, OY);
  g.addColorStop(0, 'rgba(255,248,230,0.16)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(10,4,20,0.32)');
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, OW, OH); x.globalCompositeOperation = 'source-over';
  ctx.drawImage(OUT.c2, -OX, -OY);
}
function drawCode(S, e, tm) {
  switch (e.kind) {
    case 'bat':
      if (e.st === 'hang') { ctx.scale(1, -1); ctx.translate(0, 10); R(-3, -8, 6, 8, '#3a2050'); R(-4, -6, 1, 5, '#2a1440'); R(3, -6, 1, 5, '#2a1440'); R(-2, -3, 1, 1, '#ff3a3a'); R(1, -3, 1, 1, '#ff3a3a'); }
      else drawBat(S, 0, -5, 1, '#3a2050', '#5a3478', tm * 16);
      break;
    case 'zombie': {
      const k = e.st === 'under' ? 0 : e.st === 'rise' ? 1 - Math.max(0, e.t) / 0.6 : 1;
      if (k <= 0) { R(-4, -2, 8, 2, '#3a3020'); break; }
      ctx.save(); ctx.beginPath(); ctx.rect(-12, -40, 24, 40); ctx.clip(); ctx.translate(0, (1 - k) * 28);
      const sh = Math.sin(tm * 5) * 1.5;
      R(-3 + sh * 0.3, -10, 3, 10, '#3a3428'); R(1 - sh * 0.3, -10, 3, 10, '#2e2a20');
      R(-4, -21, 8, 12, '#5a4a38'); R(-4, -12, 8, 2, '#3a3020'); R(-3, -18, 2, 5, '#4a3a2a');
      R(-3, -28, 7, 7, '#7a9a6a'); R(1, -26, 2, 1, '#ff4a2a'); R(-1, -23, 4, 1, '#3a4a2a'); R(-4, -29, 6, 2, '#2a2a1a');
      R(2, -19, 9, 3, '#7a9a6a'); R(2, -15 + sh, 8, 2, '#6a8a5a');
      ctx.restore(); break;
    }
    case 'skeleton': case 'bonethrower': {
      const ph = Math.abs(e.vx) > 5 ? Math.floor(tm * 8) % 2 : 0, B = '#e8e0cc', D = '#a89c84';
      R(-3 + ph, -10, 2, 10, B); R(1 - ph, -10, 2, 10, D); R(-3, -12, 6, 2, D);
      R(0, -21, 1, 9, B); for (let i = 0; i < 4; i++) R(-3, -20 + i * 2, 7, 1, i % 2 ? D : B);
      R(-3, -28, 7, 7, B); R(-2, -26, 2, 2, '#1a0a0a'); R(1, -26, 2, 2, '#1a0a0a'); R(-1, -23, 4, 1, D); if (e.flash <= 0) R(-1, -25, 1, 1, '#ff3a3a');
      if (e.kind === 'bonethrower') { R(-4, -21, 8, 2, '#a82020'); const up = e.t < 0.5; R(2, up ? -30 : -20, 2, up ? 10 : 8, B); if (up) R(1, -33, 5, 3, B); }
      else { R(2, -18, 6, 2, B); R(7, -24, 2, 12, '#c0c4d0'); R(6, -14, 4, 1, '#8a6a3a'); }
      break;
    }
    case 'ghost': {
      ctx.globalAlpha = 0.72 + Math.sin(tm * 4) * 0.1;
      ctx.fillStyle = '#d8e8ff'; ctx.beginPath(); ctx.arc(0, -11, 7, Math.PI, 0); ctx.lineTo(7, -2);
      for (let i = 0; i <= 4; i++) ctx.lineTo(7 - i * 3.5, -2 + (i % 2 ? -3 : 1) + Math.sin(tm * 8 + i) * 1.2);
      ctx.closePath(); ctx.fill();
      R(-3, -13, 2, 3, '#1a2040'); R(2, -13, 2, 3, '#1a2040'); R(-1, -8, 3, 2, '#1a2040');
      ctx.globalAlpha = 1; break;
    }
    case 'book': {
      const f = Math.sin(tm * 14) * 4;
      ctx.fillStyle = '#7a1a1a'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(-7, -9 - f); ctx.lineTo(-7, -1 - f * 0.5); ctx.lineTo(0, -1); ctx.lineTo(7, -1 - f * 0.5); ctx.lineTo(7, -9 - f); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4ead0'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(-6, -8 - f); ctx.lineTo(-6, -2 - f * 0.5); ctx.lineTo(0, -2); ctx.lineTo(6, -2 - f * 0.5); ctx.lineTo(6, -8 - f); ctx.closePath(); ctx.fill();
      R(-4, -6 - f * 0.6, 3, 1, '#6a5a4a'); R(1, -6 - f * 0.6, 3, 1, '#6a5a4a'); R(-1, -7, 2, 2, '#ffdf5a');
      break;
    }
    case 'knight': {
      const swing = e.st === 'swing', ph = Math.abs(e.vx) > 5 ? Math.floor(tm * 6) % 2 : 0, A = '#8a90a8', D = '#5a6078', Lt = '#c8cee0';
      R(-5 + ph, -11, 4, 11, D); R(1 - ph, -11, 4, 11, A);
      R(-6, -24, 12, 14, A); R(-6, -24, 12, 2, Lt); R(-1, -22, 2, 10, D);
      R(-5, -32, 10, 9, A); R(-5, -32, 10, 2, Lt); R(0, -29, 5, 2, '#1a1a2a'); R(-3, -36, 3, 5, '#3a5ac8');
      R(-9, -24, 4, 12, '#6a5030'); R(-9, -24, 4, 1, '#d8b060');                // shield
      if (swing) { const k = 1 - e.t / 0.7; const ang = k < 0.5 ? -1.6 : -1.6 + (k - 0.5) * 6; ctx.save(); ctx.translate(5, -20); ctx.rotate(ang); R(0, -2, 26, 3, '#d8dce8'); R(-2, -3, 3, 5, '#d8b060'); ctx.restore(); }
      else { R(5, -20, 3, 3, A); R(7, -30, 2, 14, '#d8dce8'); R(5, -17, 6, 1, '#d8b060'); }
      break;
    }
    case 'medusa': {
      const w = Math.sin(tm * 10) * 2;
      for (let i = -2; i <= 2; i++) { ctx.strokeStyle = i % 2 ? '#3a8a3a' : '#5aaa4a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(i * 2, -12); ctx.quadraticCurveTo(i * 4 + w, -18, i * 5 - w, -16 + Math.abs(i)); ctx.stroke(); }
      R(-5, -12, 10, 10, '#c8b060'); R(-5, -12, 10, 2, '#e8d080'); R(-3, -9, 2, 2, '#ff2a2a'); R(2, -9, 2, 2, '#ff2a2a'); R(-2, -5, 4, 1, '#6a4a20');
      break;
    }
    case 'gargoyle': {
      const f = e.st === 'dive' ? -3 : Math.sin(tm * 9) * 5;
      ctx.fillStyle = '#5a5a64'; ctx.beginPath(); ctx.moveTo(-3, -12); ctx.lineTo(-16, -18 - f); ctx.lineTo(-12, -8); ctx.lineTo(-6, -7); ctx.fill(); ctx.beginPath(); ctx.moveTo(3, -12); ctx.lineTo(16, -18 - f); ctx.lineTo(12, -8); ctx.lineTo(6, -7); ctx.fill();
      R(-5, -14, 10, 10, '#7a7a86'); R(-5, -14, 10, 2, '#9a9aa6'); R(-4, -4, 3, 4, '#5a5a64'); R(2, -4, 3, 4, '#5a5a64');
      R(1, -18, 7, 6, '#7a7a86'); R(5, -16, 2, 2, '#ff6a2a'); R(1, -21, 2, 3, '#4a4a54'); R(6, -21, 2, 3, '#4a4a54'); R(6, -13, 3, 1, '#e8e8e8');
      break;
    }
    default: if (BOSSES[e.kind]?.body) drawBody(S, e, BOSSES[e.kind], tm); else if (ENEMIES[e.kind]?.art) drawArt(S, e, ENEMIES[e.kind], tm); break;
    // ---------------- bosses
    case 'greatbat': drawBat(S, 0, -14, 4.2, '#2a1638', '#4a2a64', tm * 8); R(-6, -10, 2, 4, '#ffffff'); R(4, -10, 2, 4, '#ffffff'); break;
    case 'golem': {
      const st = e.st, arm = st === 'slam' ? (e.t > 0.35 ? -20 : 8) : st === 'throw' ? -16 : Math.sin(tm * 3) * 3, ph = st === 'walk' ? Math.floor(tm * 4) % 2 : 0, B = '#d8ccb0', D = '#9a8c70';
      R(-14 + ph * 2, -22, 9, 22, D); R(5 - ph * 2, -22, 9, 22, B); for (let i = 0; i < 4; i++) R(-14, -20 + i * 6, 28, 1, '#6a5c48');
      R(-16, -48, 32, 28, B); for (let i = 0; i < 5; i++) { R(-14, -44 + i * 5, 28, 2, D); } R(-2, -48, 4, 28, '#bfb294');
      R(-11, -64, 22, 17, B); R(-11, -64, 22, 3, '#f0e8d4'); R(-7, -58, 6, 6, '#1a0a0a'); R(2, -58, 6, 6, '#1a0a0a'); R(-5, -56, 2, 2, '#ff4a2a'); R(4, -56, 2, 2, '#ff4a2a'); for (let i = 0; i < 5; i++) R(-6 + i * 3, -50, 2, 3, '#f0e8d4');
      ctx.save(); ctx.translate(16, -44); ctx.rotate(arm * 0.06); R(0, 0, 8, 22, D); R(-2, 20, 12, 9, B); ctx.restore();
      ctx.save(); ctx.translate(-22, -44); ctx.rotate(-arm * 0.03); R(0, 0, 7, 22, D); R(-2, 20, 11, 8, B); ctx.restore();
      break;
    }
    case 'witch': {
      ctx.globalAlpha = e.vis ?? 1; const bob = Math.sin(tm * 2) * 2;
      ctx.fillStyle = '#3a1450'; ctx.beginPath(); ctx.moveTo(-5, -26 + bob); ctx.lineTo(5, -26 + bob); ctx.lineTo(9, 0 + bob); ctx.lineTo(-9, 0 + bob); ctx.fill();
      R(-9, -2 + bob, 18, 2, '#8a2ab0'); R(-4, -18 + bob, 8, 1, '#d8b060');
      R(-3, -32 + bob, 7, 7, '#f0d8d0'); R(1, -30 + bob, 2, 1, '#8a1aa0'); R(-5, -33 + bob, 3, 14, '#c83020'); R(-6, -28 + bob, 2, 12, '#a02018');
      ctx.fillStyle = '#2a0e3a'; ctx.beginPath(); ctx.moveTo(-9, -32 + bob); ctx.lineTo(10, -32 + bob); ctx.lineTo(2, -38 + bob); ctx.lineTo(-6, -48 + bob); ctx.lineTo(-2, -36 + bob); ctx.fill();
      R(-9, -33 + bob, 19, 2, '#4a1a5a');
      R(8, -30 + bob, 2, 30, '#5a3a20'); ctx.fillStyle = `rgba(200,120,255,${0.6 + Math.sin(tm * 6) * 0.3})`; ctx.beginPath(); ctx.arc(9, -32 + bob, 4, 0, 7); ctx.fill();
      ctx.globalAlpha = 1; break;
    }
    case 'sentinel': {
      const ph = e.st === 'walk' ? Math.floor(tm * 4) % 2 : 0, A = '#6a6e7c', D = '#43465a', Lt = '#9a9eb0', charge = e.st === 'charge' && e.t <= 1.8;
      if (charge) ctx.rotate(0.15);
      R(-13 + ph * 2, -20, 10, 20, D); R(3 - ph * 2, -20, 10, 20, A); R(-14, -4, 12, 4, '#2a2c38'); R(2, -4, 12, 4, '#2a2c38');
      R(-16, -46, 32, 28, A); R(-16, -46, 32, 3, Lt); R(-16, -21, 32, 3, D);
      gearArt(0, -33, 8, tm * 3, '#b8a070');
      R(-9, -56, 18, 11, A); R(-9, -56, 18, 2, Lt); R(-6, -52, 12, 3, '#1a1a22'); R(-5 + (Math.floor(tm * 3) % 3) * 4, -52, 3, 3, e.st === 'charge' ? '#ff3a2a' : '#ffaa2a');
      R(16, -44, 9, 24, D); R(14, -22, 14, 12, '#5a5e6c'); R(-25, -44, 9, 24, D); R(-28, -22, 14, 12, '#5a5e6c');
      for (const sx of [-18, 12]) R(sx, -48, 6, 4, Lt);
      break;
    }
    case 'count': {
      ctx.globalAlpha = e.vis ?? 1;
      const p2 = e.phase2, fl2 = Math.sin(tm * 6) * 2;
      if (p2) { ctx.fillStyle = `rgba(200,20,40,${0.25 + Math.sin(tm * 5) * 0.1})`; ctx.beginPath(); ctx.ellipse(0, -22, 22, 30, 0, 0, 7); ctx.fill(); }
      // cape wings
      ctx.fillStyle = '#12060c'; ctx.beginPath(); ctx.moveTo(-6, -34); ctx.lineTo(6, -34); ctx.lineTo(p2 ? 22 : 12, -2 + fl2); ctx.lineTo(0, -6); ctx.lineTo(p2 ? -22 : -12, -2 - fl2); ctx.fill();
      ctx.fillStyle = '#7a0e1c'; ctx.beginPath(); ctx.moveTo(-5, -32); ctx.lineTo(p2 ? -20 : -10, -3 - fl2); ctx.lineTo(-4, -6); ctx.fill();
      R(-4, -12, 3, 12, '#1a1a22'); R(1, -12, 3, 12, '#1a1a22');
      R(-5, -30, 10, 19, '#2a2a36'); R(-1, -30, 2, 14, '#e8e8f0'); R(-1, -26, 2, 2, '#c81a2a'); R(-5, -13, 10, 2, '#d8a040');
      ctx.fillStyle = '#7a0e1c'; ctx.beginPath(); ctx.moveTo(-8, -40); ctx.lineTo(-4, -30); ctx.lineTo(4, -30); ctx.lineTo(8, -40); ctx.lineTo(4, -32); ctx.lineTo(-4, -32); ctx.fill();
      R(-3, -39, 7, 9, '#e8dcd8'); R(1, -36, 2, 1, '#ff1a1a'); R(-1, -36, 1, 1, '#ff1a1a'); R(0, -32, 3, 1, '#8a2a3a');
      R(-4, -41, 8, 3, '#d8dce8'); R(-4, -39, 2, 4, '#d8dce8'); R(0, -43, 2, 2, '#d8dce8');
      ctx.globalAlpha = 1; break;
    }
  }
}

// ------------------------------------------------------------------ bosses drawn from sprite sheets (assets/sprites)
// The pose follows what the boss is doing. An attack plays from the start of the move and is timed so that the frame
// where the blow lands (the sheet's "hit" frame) shows at the moment the attack really fires: the wind-up is the warning.
const BOSS_REST = new Set(['idle', 'walk', 'hover', 'float', 'intro', 'transform']);
// seconds from the start of a move to the moment it fires (game.js: the move's length minus its trigger time)
const HIT_AT = { fan: 0.4, ring: 0.4, bounce: 0.3, breath: 0.3, pillars: 0.8, spikes: 0.7, meteor: 0.4, beam: 0.9, summon: 0.25, rain: 0.3,
  swoop: 0.65, slam: 0.55, throw: 0.4, orbs: 0.6, hellfire: 0.6, bats: 0.3, gears: 0.4, fire: 0.45, charge: 0.6 };
const ELEM_RGB = { fire: '255,120,40', cold: '120,200,255', ltng: '255,226,90', pois: '130,232,90', phys: '235,70,80' };
const BOSS_RGB = { golem: '255,70,40', sentinel: '255,170,60', count: '255,40,60', duke: '255,40,60', moonlord: '170,140,255', reaper: '150,220,255', seraph: '255,236,150', doppel: '170,110,255', gargoylelord: '255,140,60', witch: '200,120,255', greatbat: '200,80,255', treant: '170,240,90', kraken: '200,120,255' };
export const bossRGB = (kind) => BOSS_RGB[kind] || ELEM_RGB[BOSSES[kind].elem || 'phys'] || ELEM_RGB.phys;
function bossPose(S, e, key) {
  const has = (n) => !!SPRITES[key].anims[n];
  const el = S.time - (e.stAt ?? S.time), st = e.st, moving = Math.abs(e.vx) > 5;
  const rest = () => {
    if (e.flash > 0 && has('hurt')) { const H = animOf(key, 'hurt'); return { name: 'hurt', i: Math.min(H.n - 1, Math.floor((0.12 - e.flash) * 25)) }; }
    const name = moving && has('walk') ? 'walk' : has('idle') ? 'idle' : 'walk';
    return { name, i: frameIndex(animOf(key, name), name === 'walk' && !has('idle') && !moving ? 0 : S.time + (e.hx || 0) * 0.01) };
  };
  if (BOSS_REST.has(st) || st === 'warp' || !has('attack')) {
    if (st === 'warp' && has('vanish')) { const V = animOf(key, 'vanish'), k = e.t > 0.5 ? (1 - (e.t - 0.5) / 0.5) : e.t / 0.5; return { name: 'vanish', i: Math.round(Math.max(0, Math.min(1, k)) * (V.n - 1)) }; }
    return rest();
  }
  const name = (st === 'beam' || st === 'meteor') && has('attack2') ? 'attack2' : 'attack', A = animOf(key, name), hf = A.hit ?? Math.floor(A.n / 2);
  // jumps: arms up in the air, the blow on landing
  if (st === 'leap') {
    if (!e.onG || el < 0.12) return { name, i: Math.max(0, hf - 1) };
    if (e.landAt > e.stAt + 0.1) return { name, i: Math.min(A.n - 1, hf + Math.floor((S.time - e.landAt) * A.fps)) };
    return { name, i: Math.min(hf - 1, Math.floor(el / 0.12 * hf)) };
  }
  // charges: the wind-up, then running (or the attack pose held) while dashing
  if (st === 'charge' && el > 0.6) return has('walk') ? { name: 'walk', i: frameIndex(animOf(key, 'walk'), S.time * 1.8) } : { name, i: hf };
  const at = HIT_AT[st] ?? 0.4, tHit = hf / A.fps;
  const t = el < at ? el * (tHit / at) : tHit + (el - at);
  return { name, i: A.loop ? Math.floor(t * A.fps) % A.n : Math.min(A.n - 1, Math.floor(t * A.fps)) };
}
function spriteBoss(S, e, B, tm) {
  const key = e.kind, sc = B.sc || 1, rgb = bossRGB(key), half = e.hp < e.mhp / 2 || e.phase2, vis = e.vis ?? 1;
  // an aura behind the body; stronger, with embers, in the second half of the fight
  if (vis > 0.05) {
    const cy = -e.h * 0.5, r = Math.max(e.w, e.h) * 0.75, pul = 0.5 + Math.sin(tm * 3) * 0.5;
    const g = ctx.createRadialGradient(0, cy, 2, 0, cy, r);
    g.addColorStop(0, `rgba(${rgb},${(half ? 0.3 : 0.16) + pul * 0.06})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.globalAlpha = vis; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, cy, r, r * 0.9, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    if (!e.fly) { ctx.fillStyle = `rgba(0,0,0,${0.35 * vis})`; ctx.beginPath(); ctx.ellipse(0, -1, e.w * 0.6, 3, 0, 0, 7); ctx.fill(); }
  }
  const P = bossPose(S, e, key);
  let wash = null;
  if (e.flash > 0) wash = ['#ffffff', 0.75];
  else if (half) wash = [`rgb(${rgb})`, 0.1 + (0.5 + Math.sin(tm * 6) * 0.5) * 0.14];
  drawFrame(ctx, key, P.name, P.i, 0, 0, { scale: sc, alpha: vis, wash });
  // the Iron Sentinel's clockwork heart
  if (key === 'sentinel') { gearArt(-1, -e.h * 0.6, 5, tm * (e.st === 'gears' ? 9 : 3), '#d8b060'); R(-2, -e.h * 0.6 - 1, 2, 2, e.st === 'charge' ? '#ff3a2a' : '#ffaa2a'); }
  if (half && vis > 0.3) for (let i = 0; i < 5; i++) { const k = (tm * 0.7 + i * 0.21) % 1, x = Math.sin(i * 7.3 + tm) * e.w * 0.5; ctx.globalAlpha = (1 - k) * vis; R(x, -e.h * (0.2 + k * 0.9), 1, 2, `rgb(${rgb})`); }
  ctx.globalAlpha = 1;
}
// a regular monster from its sheet (assets/sprites/m_<kind>.png): drawn at 1x over its hitbox, the feet at the bottom
// (flyers centred on it). Shooters wind up in the last moments before their timer fires and follow through after.
function spriteMonster(S, e, B, tm) {
  const key = 'm_' + e.kind, SP = SPRITES[key], has = (n) => !!SP.anims[n], ai = B.ai || (e.kind === 'bonethrower' ? 'thrower' : '');
  const moving = Math.abs(e.vx) > 5 || (e.fly && e.st !== 'hang');
  if (e.prevT != null && e.t > e.prevT + 0.8) e.shotAt = S.time;   // the timer jumped back up: it just attacked
  e.prevT = e.t;
  let name = moving && has('walk') ? 'walk' : has('idle') ? 'idle' : 'walk', i = frameIndex(animOf(key, name), name === 'walk' && !moving && !e.fly ? 0 : tm);
  const A = has('attack') ? animOf(key, 'attack') : null, hf = A ? (A.hit ?? Math.floor(A.n / 2)) : 0;
  if (A && (ai === 'caster' || ai === 'thrower' || ai === 'turret')) {
    if (e.shotAt && S.time - e.shotAt < (A.n - hf) / A.fps) { name = 'attack'; i = Math.min(A.n - 1, hf + Math.floor((S.time - e.shotAt) * A.fps)); }
    else if (e.t < 0.3 && e.t > -0.5) { name = 'attack'; i = Math.min(hf - 1, Math.floor((0.3 - Math.max(0, e.t)) / 0.3 * hf)); }
  }
  if (e.st === 'wind') { if (A) { name = 'attack'; i = Math.max(0, hf - 1); } else i = 0; }
  if (e.st === 'dash' && has('walk')) { name = 'walk'; i = frameIndex(animOf(key, 'walk'), tm * 1.8); }
  if (ai === 'hopper' && !e.onG && has('jump')) { const J = animOf(key, 'jump'); name = 'jump'; i = Math.min(J.n - 1, Math.floor((e.vy + 250) / 500 * J.n)); }
  if (e.st === 'hang' && has('hang')) { name = 'hang'; i = 0; }
  if (e.st === 'dive' && A) { name = 'attack'; i = frameIndex({ ...A, loop: true }, tm); }
  if (e.st === 'swing' && A) { name = 'attack'; i = Math.min(A.n - 1, Math.floor((0.7 - Math.max(0, e.t)) / 0.7 * A.n)); }   // the armour knight's sword
  if (ai === 'jumper' && !e.onG) { if (has('jump')) { name = 'jump'; i = 0; } else if (name === 'walk') i = 1; }
  if (ai === 'mimic') { if (e.st === 'disguise' && has('closed')) { name = 'closed'; const C = animOf(key, 'closed'), k = Math.floor(tm * C.fps + e.hx) % 12; i = k < 9 ? 0 : k - 8 > 3 ? 0 : k - 8; } else if (!e.onG && A) { name = 'attack'; i = Math.min(A.n - 1, Math.floor((e.vy + 300) / 600 * A.n)); } else if (has('idle')) { name = 'idle'; i = frameIndex(animOf(key, 'idle'), tm); } }
  // the zombie climbs out of the ground
  if (e.kind === 'zombie') {
    const k = e.st === 'under' ? 0 : e.st === 'rise' ? 1 - Math.max(0, e.t) / 0.6 : 1;
    if (k <= 0) { R(-5, -2, 10, 2, '#3a3020'); R(-3, -3, 6, 1, '#4a4030'); return; }
    if (k < 1) { ctx.save(); ctx.beginPath(); ctx.rect(-20, -60, 40, 60); ctx.clip(); ctx.translate(0, Math.round((1 - k) * 30)); }
    drawMonsterFrame(e, key, name, i); if (k < 1) ctx.restore(); return;
  }
  if (e.st === 'hang' && e.kind === 'spider') { ctx.strokeStyle = '#d8d8e8aa'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, -60); ctx.stroke(); }
  if (e.kind === 'frogman' && e.onG && A && Math.abs(S.p.x + S.p.w / 2 - (e.x + e.w / 2)) < 48) { name = 'attack'; i = Math.floor(tm * 7) % A.n; }   // the tongue lashes at a hero in reach
  drawMonsterFrame(e, key, name, i);
}
function drawMonsterFrame(e, key, name, i) {
  const SP = SPRITES[key], A = animOf(key, name), y = SP.float ? Math.round(-e.h / 2 + A.h / 2) : 0;
  let wash = null;
  if (e.flash > 0) wash = ['#ffffff', 0.75];
  else if (e.tier === 'elite') wash = ['#ff2a2a', 0.18];
  // an elite: a two-pixel glowing red rim around the whole sprite (its size bump, in whole pixels)
  if (e.tier === 'elite') for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]) drawFrame(ctx, key, name, i, dx, y + dy, { alpha: Math.abs(dx) + Math.abs(dy) === 2 && dx * dy === 0 ? 0.55 : 0.95, wash: ['#e8202a', 1] });
  drawFrame(ctx, key, name, i, 0, y, { alpha: e.phase ? 0.85 : 1, wash });
}
// a fallen boss plays its death (or fades away in a white flash), in fx so it outlives the entity
function drawCorpse(f) {
  if (f.mon) { const key = 'm_' + f.kind; if (!hasSprite(key) || !SPRITES[key].anims.death) return; const A = animOf(key, 'death'), el = f.d - f.t; ctx.save(); ctx.translate(Math.round(f.x), Math.round(f.y)); ctx.scale(f.face < 0 ? -1 : 1, 1); drawFrame(ctx, key, 'death', Math.min(A.n - 1, Math.floor(el * A.fps)), 0, SPRITES[key].float ? Math.round(-f.h / 2 + A.h / 2) : 0, { alpha: Math.min(1, f.t / 0.25) }); ctx.restore(); return; }
  if (!hasSprite(f.kind)) return;
  const B = BOSSES[f.kind], el = f.d - f.t, has = !!SPRITES[f.kind].anims.death;
  ctx.save(); ctx.translate(Math.round(f.x), Math.round(f.y)); ctx.scale(f.face < 0 ? -1 : 1, 1);
  if (has) { const A = animOf(f.kind, 'death'), i = Math.min(A.n - 1, Math.floor(el * A.fps)); drawFrame(ctx, f.kind, 'death', i, 0, 0, { scale: B.sc || 1, alpha: Math.min(1, f.t / 0.5), wash: el < 0.15 ? ['#ffffff', 0.8] : null }); }
  else { const A = animOf(f.kind, 'idle'); drawFrame(ctx, f.kind, 'idle', Math.floor(el * A.fps) % A.n, Math.sin(el * 60) * 2, el * 10, { scale: B.sc || 1, alpha: Math.min(1, f.t / f.d * 1.4), wash: ['#ffffff', Math.min(0.9, el * 1.2)] }); }
  ctx.restore();
}

// ------------------------------------------------------------------ props, drops, shots, fx
function heart(x, y, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y + 3 * s); ctx.bezierCurveTo(x - 5 * s, y - 1 * s, x - 2 * s, y - 4 * s, x, y - 1.5 * s); ctx.bezierCurveTo(x + 2 * s, y - 4 * s, x + 5 * s, y - 1 * s, x, y + 3 * s); ctx.fill(); }
// a monster or boss for the gallery (o.elite: its elite form; o.k: a fixed whole-pixel scale)
export function drawSprite(cv, kind, time = 0.6, o = {}) {
  const B = ENEMIES[kind] || BOSSES[kind], w = B.w || 24, h = B.h || 32, keep = ctx;
  const S = { time, freeze: 0, ents: [], fx: [], p: { x: -60, y: -28, w: 10, h: 28, face: 1 }, boss: null, rnd: Math.random, R: null };
  const e = { kind, x: -w / 2, y: -h, w, h, vx: 0, vy: 0, hp: 1, mhp: 1, face: 1, st: 'idle', t: 1, flash: 0, tier: o.elite ? 'elite' : 'normal', hx: 0, hy: -h, boss: !!BOSSES[kind], phase2: false, mods: [], fly: !!B.fly, onG: true };
  if (o.elite) { e.bw = w; e.bh = h; e.w = Math.round(w * 1.25); e.h = Math.round(h * 1.25); e.x = -e.w / 2; e.y = -e.h; }
  ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
  if (BOSSES[kind] && hasSprite(kind)) {   // the boss's own sprite, as big as fits at a whole-pixel scale (or 1/2, 1/3)
    const A = animOf(kind, 'idle'), fit = Math.min((cv.width - 4) / A.w, (cv.height - 6) / A.h);
    const k = fit >= 1 ? Math.min(4, Math.floor(fit)) : 1 / Math.ceil(1 / fit);
    const ax = A.ax, ay = Array.isArray(A.ay) ? A.ay[0] : A.ay, x = cv.width / 2 - (A.w / 2 - ax) * k * (SPRITES[kind].left ? -1 : 1);
    try { drawFrame(ctx, kind, 'idle', Math.floor(time * A.fps) % A.n, Math.round(x), Math.round(cv.height / 2 + (A.h / 2) * k - (A.h - ay) * k), { scale: k }); } finally { ctx = keep; }
    return;
  }
  const MA = !BOSSES[kind] && hasSprite('m_' + kind) ? animOf('m_' + kind, 'idle') : null;   // a monster's sprite can be bigger than its hitbox
  const k = o.k || (MA ? Math.max(1, Math.min(4, Math.floor(Math.min((cv.width - 6) / (Math.max(w, MA.w) * (o.elite ? 1.25 : 1) + 4), (cv.height - 10) / (Math.max(h, MA.h) * (o.elite ? 1.25 : 1) + 4))))) : Math.max(1, Math.min(4, Math.floor(Math.min((cv.width - 6) / (w + 6), (cv.height - 10) / (h + 6))))));
  const lift = MA && SPRITES['m_' + kind].float ? Math.max(0, Math.round((MA.h - h) / 2 * k * (o.elite ? 1.25 : 1))) : 0;   // flyers are centred on their hitbox
  ctx.save(); ctx.translate(cv.width / 2, cv.height - 6 - lift); ctx.scale(k, k);
  try { if (e.tier === 'elite') drawElite(S, e); else drawEnemy(S, e); } finally { ctx.restore(); ctx = keep; }
}
const SUB_ART = new Set(Object.values(I.BASES).filter((b) => b.k).map((b) => b.k));
export function drawIcon(c, id, x, y, s = 1) {
  const prev = ctx; ctx = c; ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (typeof id === 'object') { itemIcon(id); ctx.restore(); ctx = prev; return; }
  if (id.startsWith('gem:')) { gemIcon(id.slice(4)); ctx.restore(); ctx = prev; return; }
  if (I.BASES[id]) { itemIcon({ b: id, q: 'n' }); ctx.restore(); ctx = prev; return; }
  if (ROOM_GEAR[id]) { itemIcon({ b: ROOM_GEAR[id][0], q: ROOM_GEAR[id][1] }); ctx.restore(); ctx = prev; return; }
  if (SUB_ART.has(id)) { subIcon(id); ctx.restore(); ctx = prev; return; }
  const it = ITEMS[id], sub = null, rel = RELICS[id];
  if (it?.kind === 'weapon') { const col = id === 'moonblade' ? '#9ac8ff' : '#e0e4ee'; ctx.save(); ctx.rotate(-0.78); R(-1, -7, 2, 11, col); R(-1, -7, 1, 11, '#ffffff'); R(-3, 4, 6, 1, '#d8b060'); R(-1, 5, 2, 3, '#6a4020'); ctx.restore(); }
  else if (it?.kind === 'armor') { const col = { tunic: '#6a5a8a', leather: '#8a5a30', chainmail: '#a0a4b4', silverplate: '#e0e4f0' }[id]; R(-5, -5, 10, 9, col); R(-7, -5, 3, 4, col); R(4, -5, 3, 4, col); R(-2, -5, 4, 2, '#1a1a1a'); R(-5, 3, 10, 1, '#d8b060'); }
  else if (it?.kind === 'acc') { ctx.strokeStyle = '#e8c860'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 1, 4, 0, 7); ctx.stroke(); R(-2, -5, 4, 3, { luckring: '#5ad85a', powerring: '#e83a3a', ironring: '#5a8ae8' }[id]); }
  else if (it?.kind === 'use') { const col = { potion: '#e83a5a', hipotion: '#ff8a2a', superpotion: '#ff5ae0', elixir: '#ffd84a', manaprism: '#4a8aff', antidote: '#5ad86a', warprune: '#9ae8ff' }[id]; R(-1, -7, 3, 3, '#c8b090'); R(-4, -4, 8, 10, col); R(-4, -4, 8, 2, '#ffffff8a'); R(-3, -2, 1, 5, '#ffffff8a'); }
  else if (it?.kind === 'up') { const col = id === 'hpup' ? '#ff4a6a' : id === 'mpup' ? '#4a9aff' : '#ff6aa0'; heart(0, -1, 1.8, col); R(-1, -3, 2, 6, '#ffffff'); R(-3, -1, 6, 2, '#ffffff'); }
  else if (sub) {
    if (id === 'dagger') { R(-6, 0, 10, 2, '#e0e4ee'); R(4, -1, 2, 4, '#d8b060'); R(6, 0, 2, 2, '#6a4020'); }
    if (id === 'axe') { R(-1, -6, 2, 13, '#7a5030'); ctx.fillStyle = '#c8ccd8'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(8, -4, 6, 3); ctx.lineTo(0, 0); ctx.fill(); }
    if (id === 'holy') { R(-3, -1, 7, 7, '#5ab0ff'); R(-1, -5, 3, 4, '#d8e8ff'); R(-3, -1, 7, 1, '#ffffff'); }
    if (id === 'cross') { R(-1, -6, 3, 12, '#e8c860'); R(-5, -2, 11, 3, '#e8c860'); }
  } else if (rel) {
    const col = { leap: '#6ad8ff', cloak: '#8a5aff', wing: '#ff5a8a', echo: '#8affd8', fairy: '#ffb0f0', mist: '#e0e8ff', snorkel: '#4a8aff', moonEye: '#ffe8a0' }[id];
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(6, 0); ctx.lineTo(0, 7); ctx.lineTo(-6, 0); ctx.fill(); R(-1, -4, 2, 3, '#ffffff');
  }
  ctx.restore(); ctx = prev;
}
function drawProps(S) {
  for (const q of S.props) {
    if (q.kind === 'candle') {
      if (q.gone) continue;
      const fl = Math.sin(S.time * 18 + q.x) > 0 ? 1 : 0;
      R(q.x, q.y + 10, 8, 2, '#8a7040'); R(q.x + 3, q.y + 12, 2, 4, '#8a7040');
      R(q.x + 2, q.y + 4, 4, 6, q.big ? '#f0e0ff' : '#f4ead0');
      ctx.fillStyle = 'rgba(255,200,90,0.18)'; ctx.beginPath(); ctx.arc(q.x + 4, q.y + 2, 9 + fl, 0, 7); ctx.fill();
      R(q.x + 3, q.y - 1 - fl, 2, 4 + fl, '#ffb030'); R(q.x + 3, q.y + 1, 2, 2, '#fff0a0');
    } else if (q.kind === 'save') {
      const x = q.x, y = q.y;
      ctx.fillStyle = `rgba(255,60,90,${0.18 + Math.sin(S.time * 3) * 0.08})`; ctx.beginPath(); ctx.ellipse(x + 10, y + 22, 22, 26, 0, 0, 7); ctx.fill();
      R(x + 2, y + 34, 16, 6, '#4a3a4a'); R(x + 4, y + 4, 12, 30, '#6a0e1a'); R(x + 4, y + 4, 12, 2, '#a82a3a'); R(x + 9, y + 8, 2, 14, '#d8b060'); R(x + 6, y + 12, 8, 2, '#d8b060');
      if (q.near) { ctx.fillStyle = '#ffd8e0'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('SAVE', x + 10, y - 3); }
    } else if (q.kind === 'shop') {
      const x = q.x, y = q.y;
      R(x - 14, y + 16, 44, 14, '#4a2a14'); R(x - 14, y + 16, 44, 2, '#8a6030'); R(x + 18, y + 8, 6, 8, '#f4ead0'); R(x + 20, y + 4, 2, 4, '#ffb030');
      R(x + 2, y + 2, 12, 16, '#3a3a6a'); R(x + 4, y - 6, 8, 8, '#f0d8c0'); R(x + 3, y - 8, 10, 3, '#e8e8e8'); R(x + 4, y + 1, 8, 6, '#e8e8e8'); R(x + 9, y - 4, 2, 1, '#2a2a2a'); R(x + 5, y - 4, 2, 1, '#2a2a2a');
      if (q.near) { ctx.fillStyle = '#ffe8a0'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('↑ SHOP', x + 8, y - 12); }
    } else if (q.kind === 'warp') {
      const cx = q.x + q.w / 2, fy = q.y + q.h, a = S.time * 2;
      ctx.strokeStyle = `rgba(120,220,255,${0.5 + Math.sin(S.time * 4) * 0.25})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, fy - 2, 16, 4, 0, 0, 7); ctx.stroke(); ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) { const ang = a + i * 1.05; R(cx + Math.cos(ang) * 14, fy - 4 - ((S.time * 30 + i * 9) % 30), 1, 3, '#bff0ff'); }
      if (q.near) { ctx.fillStyle = '#bff0ff'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('WARP', cx, q.y - 2); }
    } else if (q.kind === 'chest') {
      const x = q.x, y = q.y;
      R(x, y + 6, 20, 10, '#7a4a1a'); R(x, y + 6, 20, 2, '#d8a040'); R(x + 9, y + 8, 3, 4, '#ffe070');
      if (q.open) { R(x, y - 2, 20, 5, '#5a3410'); ctx.fillStyle = 'rgba(255,230,140,0.4)'; ctx.fillRect(x + 2, y - 10, 16, 14); }
      else { R(x, y, 20, 7, '#8a5420'); R(x, y, 20, 2, '#d8a040'); if (Math.floor(S.time * 3) % 3 === 0) R(x + 4 + (S.time * 10 % 12), y + 1, 1, 1, '#ffffff'); }
    } else if (q.kind === 'portal') {
      const cx = q.x + q.w / 2, cy = q.y + q.h / 2;
      for (let i = 3; i > 0; i--) { ctx.fillStyle = `rgba(${q.to === 't5' ? '255,200,120' : '160,120,255'},${0.18 * i})`; ctx.beginPath(); ctx.ellipse(cx, cy, 6 + i * 4 + Math.sin(S.time * 3 + i) * 2, 14 + i * 6, 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#05030a'; ctx.beginPath(); ctx.ellipse(cx, cy, 6, 14, 0, 0, 7); ctx.fill();
      if (q.near) { ctx.fillStyle = '#e8d8ff'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('↑', cx, q.y - 4); }
    } else if ((q.kind === 'item' || q.kind === 'relic') && !q.gone) {
      const cx = q.x + q.w / 2, cy = q.y + q.h / 2;
      if (q.kind === 'relic') { R(cx - 10, q.by + 26, 20, 14, '#4a4a5a'); R(cx - 12, q.by + 24, 24, 3, '#8a8a9a'); }
      ctx.fillStyle = q.kind === 'relic' ? 'rgba(180,140,255,0.35)' : 'rgba(255,240,180,0.3)'; ctx.beginPath(); ctx.arc(cx, cy, 10 + Math.sin(S.time * 4) * 2, 0, 7); ctx.fill();
      drawIcon(ctx, q.item || q.relic, cx, cy, 1);
      if (Math.floor(S.time * 6) % 4 === 0) R(cx + Math.sin(S.time * 9) * 8, cy - 8, 1, 1, '#ffffff');
    }
  }
}
function drawDrops(S) {
  for (const d of S.drops) {
    if (d.t < 2 && Math.floor(S.time * 10) % 2) continue;
    const x = d.x + 5, y = d.y + 5;
    if (d.k === 'heart') heart(x, y - 1, d.n > 1 ? 1.6 : 1, '#ff3a5a');
    if (d.k === 'gold') { R(x - 3, y - 2, 7, 6, d.n >= 50 ? '#e8b030' : '#d8a040'); R(x - 1, y - 4, 3, 2, '#a87020'); R(x - 2, y - 1, 2, 2, '#fff0a0'); }
    if (d.k === 'gear') {
      drawIcon(ctx, d.it, x, y - 1, 0.8);
      const name = I.itemName(d.it, getLang()); ctx.font = 'bold 6px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
      const tw = ctx.measureText(name).width; R(x - tw / 2 - 2, y - 17, tw + 4, 8, 'rgba(0,0,0,0.65)'); ctx.fillStyle = I.qcol(d.it); ctx.fillText(name, x, y - 11);
      if (d.near && (d.it.q === 'n' || d.it.q === 's')) { ctx.fillStyle = '#ffffff'; ctx.fillText('↑', x, y - 19); }
    }
    if (d.k === 'gem') { drawIcon(ctx, 'gem:' + d.g, x, y, 1); if (Math.floor(S.time * 6) % 3 === 0) R(x + 2, y - 4, 1, 1, '#ffffff'); }
    if (d.k === 'item' || d.k === 'sub') { ctx.fillStyle = 'rgba(255,255,220,0.35)'; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill(); drawIcon(ctx, d.item || d.sub, x, y, 1); }
  }
}
function drawShots(S) {
  for (const s of S.shots) {
    const x = s.x + s.w / 2, y = s.y + s.h / 2;
    if (s.k === 'dagger') { R(s.x, y - 1, 10, 2, '#e8ecf4'); R(s.vx > 0 ? s.x : s.x + 9, y - 2, 2, 4, '#d8b060'); }
    if (s.k === 'axe') { ctx.save(); ctx.translate(x, y); ctx.rotate(s.t * 14 * Math.sign(s.vx || 1)); ctx.scale(1.2, 1.2); subIcon('axe'); ctx.restore(); }
    if (s.k === 'holy') {
      if (!s.burn) { ctx.save(); ctx.translate(x, y); ctx.scale(0.9, 0.9); subIcon('holy'); ctx.restore(); }
      else for (let i = 0; i < 6; i++) { const fx = s.x + 3 + i * 5, h = 8 + Math.sin(S.time * 20 + i * 2) * 4; ctx.fillStyle = i % 2 ? '#5ab0ff' : '#c8e8ff'; ctx.beginPath(); ctx.moveTo(fx - 3, s.y + s.h); ctx.lineTo(fx, s.y + s.h - h - 6); ctx.lineTo(fx + 3, s.y + s.h); ctx.fill(); }
    }
    if (s.k === 'cross') { ctx.save(); ctx.translate(x, y); ctx.rotate(s.t * 16); ctx.scale(1.1, 1.1); subIcon(s.boom ? 'boomerang' : 'cross'); ctx.restore(); }
    if (s.k === 'fire') { ctx.fillStyle = '#b060ff'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); R(x - 1, y - 1, 2, 2, '#ffffff'); }
    if (s.k === 'bible') { ctx.save(); ctx.translate(x, y); ctx.rotate(s.t * 6); subIcon('bible'); ctx.restore(); }
    if (s.k === 'javelin') { R(s.x, y - 1, 18, 2, '#a87a40'); ctx.fillStyle = '#e0e4ee'; ctx.beginPath(); const tip = s.vx > 0 ? s.x + 22 : s.x - 2; ctx.moveTo(tip, y); ctx.lineTo(s.vx > 0 ? s.x + 16 : s.x + 4, y - 3); ctx.lineTo(s.vx > 0 ? s.x + 16 : s.x + 4, y + 3); ctx.fill(); }
    if (s.k === 'bomb') { ctx.save(); ctx.translate(x, y); subIcon('bomb'); ctx.restore(); }
    if (s.k === 'blast') { const k2 = 1 - s.life / 0.35; ctx.fillStyle = `rgba(255,${160 - k2 * 100},40,${1 - k2})`; ctx.beginPath(); ctx.arc(x, y, 10 + k2 * 22, 0, 7); ctx.fill(); }
    if (s.k === 'star') { ctx.save(); ctx.translate(x, y); ctx.rotate(s.t * 20); subIcon('stars'); ctx.restore(); }
    if (s.k === 'ray') { ctx.fillStyle = 'rgba(180,240,255,0.85)'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); R(x - s.vx * 0.03, y - s.vy * 0.03, 2, 2, '#ffffff'); }
  }
  for (const s of S.eshots) {
    const x = s.x + s.w / 2, y = s.y + s.h / 2, r = s.w / 2;
    switch (s.k) {
      case 'fire': case 'orb': { const g = ctx.createRadialGradient(x, y, 1, x, y, r + 3); g.addColorStop(0, '#fff6c0'); g.addColorStop(0.5, '#ff8a20'); g.addColorStop(1, 'rgba(255,40,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 7); ctx.fill(); break; }
      case 'magic': { ctx.fillStyle = 'rgba(200,100,255,0.5)'; ctx.beginPath(); ctx.arc(x, y, r + 2, 0, 7); ctx.fill(); ctx.fillStyle = '#f0d0ff'; ctx.beginPath(); ctx.arc(x, y, r - 1, 0, 7); ctx.fill(); break; }
      case 'bone': ctx.save(); ctx.translate(x, y); ctx.rotate(s.t * 12); R(-5, -1, 10, 2, '#e8e0cc'); R(-6, -2, 2, 4, '#e8e0cc'); R(4, -2, 2, 4, '#e8e0cc'); ctx.restore(); break;
      case 'rock': drawRock(x, y, s.t); break;   // a tumbling chunk of bone and stone (was a plain square)
      case 'wave': { ctx.fillStyle = 'rgba(220,200,160,0.85)'; ctx.beginPath(); ctx.moveTo(s.x - 4, s.y + s.h); ctx.lineTo(x, s.y - 6 + Math.sin(s.t * 30) * 2); ctx.lineTo(s.x + s.w + 4, s.y + s.h); ctx.fill(); break; }
      case 'gear': ctx.save(); gearArt(x, y, r + 1, s.t * 10, '#b8a070'); ctx.restore(); break;
      case 'pillar': { const a = Math.min(1, s.life * 4); ctx.fillStyle = `rgba(200,180,255,${a})`; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(s.x + 5, s.y, 6, s.h); break; }
      case 'beam': { const a = Math.min(1, s.life * 3); ctx.fillStyle = `rgba(255,30,60,${a * 0.7})`; ctx.fillRect(s.x, s.y - 3, s.w, s.h + 6); ctx.fillStyle = `rgba(255,220,230,${a})`; ctx.fillRect(s.x, s.y + 4, s.w, 6); break; }
      case 'batshot': if (hasSprite('m_bat')) { const A = animOf('m_bat', 'idle'); ctx.save(); ctx.translate(x, y); ctx.scale(s.vx < 0 ? -1 : 1, 1); drawFrame(ctx, 'm_bat', 'idle', Math.floor(S.time * A.fps * 1.5 + s.wave) % A.n, 0, Math.round(A.h / 2), { wash: ['#6a0e1c', 0.35] }); ctx.restore(); } else drawBat(S, x, y, 1.1, '#1a0a14', '#6a0e1c', S.time * 20 + s.wave); break;   // the Count's bats
      case 'ice': { ctx.fillStyle = '#c8f0ff'; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(s.vy, s.vx)); ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -3); ctx.lineTo(-4, 3); ctx.fill(); ctx.restore(); break; }
      case 'venom': case 'seed': { ctx.fillStyle = s.k === 'seed' ? '#8a5a2a' : '#7aff5a'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); R(x - 1, y - 2, 2, 1, '#e8ffe0'); break; }
      case 'axe': ctx.save(); ctx.translate(x, y); ctx.rotate(s.t * 14); subIcon('axe'); ctx.restore(); break;
      case 'spike': { const a = Math.min(1, s.life * 4); ctx.fillStyle = `rgba(200,190,170,${a})`; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(s.x + k * 5, s.y + s.h); ctx.lineTo(s.x + 2 + k * 5, s.y); ctx.lineTo(s.x + 5 + k * 5, s.y + s.h); ctx.fill(); } break; }
      case 'meteor': { ctx.fillStyle = 'rgba(160,40,200,0.4)'; ctx.fillRect(x - 3, y - 18, 6, 14); ctx.fillStyle = '#5a1080'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.fillStyle = '#e0a0ff'; ctx.beginPath(); ctx.arc(x - 1, y - 1, r * 0.45, 0, 7); ctx.fill(); break; }
    }
  }
}
function drawFx(S) {
  for (const f of S.fx) {
    if (f.k === 'spark') { R(f.x, f.y, 2, 2, f.col); }
    if (f.k === 'corpse') drawCorpse(f);
    if (f.k === 'debris') { ctx.globalAlpha = Math.min(1, f.t * 2); R(f.x - f.s / 2, f.y - f.s / 2, f.s, f.s, f.col); R(f.x - f.s / 2, f.y - f.s / 2, f.s, 1, 'rgba(255,255,255,0.35)'); ctx.globalAlpha = 1; }
    if (f.k === 'quake') { const k = 1 - f.t / f.d; ctx.strokeStyle = `rgba(${f.rgb || '230,210,170'},${(1 - k) * 0.8})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(f.x, f.y - 1, 8 + k * f.r, 2 + k * 5, 0, 0, 7); ctx.stroke(); ctx.lineWidth = 1; }
    if (f.k === 'puff') { const k = 1 - f.t / f.d; ctx.fillStyle = `rgba(${f.rgb || '200,190,170'},${0.55 * (1 - k)})`; ctx.beginPath(); ctx.arc(f.x + f.vx * k, f.y - k * 8, f.r * (0.5 + k), 0, 7); ctx.fill(); }
    if (f.k === 'boom') { const k = 1 - f.t / 0.4; ctx.strokeStyle = `rgba(255,220,160,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.3 + k * f.r, 0, 7); ctx.stroke(); }
    if (f.k === 'ring') { const k = 1 - f.t / 0.3; ctx.strokeStyle = `rgba(160,220,255,${1 - k})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(f.x, f.y, 4 + k * 12, 2 + k * 3, 0, 0, 7); ctx.stroke(); }
    if (f.k === 'dust') { const k = 1 - f.t / 0.3; ctx.fillStyle = `rgba(200,190,170,${0.6 - k * 0.6})`; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(f.x + d * (3 + k * 10), f.y - 3, 2 + k * 3, 0, 7); ctx.fill(); } }
    if (f.k === 'warn') { if (Math.floor(f.t * 12) % 2) { ctx.fillStyle = 'rgba(255,80,80,0.6)'; ctx.fillRect(f.x - 8, f.y - 4, 16, 4); ctx.fillStyle = 'rgba(255,80,80,0.15)'; ctx.fillRect(f.x - 8, 0, 16, f.y); } }
    if (f.k === 'zap') { ctx.strokeStyle = `rgba(255,240,140,${f.t * 4})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(f.x, f.y); for (let i = 1; i < 6; i++) ctx.lineTo(f.x + (f.x2 - f.x) * i / 6 + (Math.random() - 0.5) * 10, f.y + (f.y2 - f.y) * i / 6 + (Math.random() - 0.5) * 10); ctx.lineTo(f.x2, f.y2); ctx.stroke(); ctx.lineWidth = 1; }
    if (f.k === 'clock') { const k2 = 1 - f.t / 0.8; ctx.strokeStyle = `rgba(255,232,160,${1 - k2})`; ctx.beginPath(); ctx.arc(f.x, f.y, 10 + k2 * 120, 0, 7); ctx.stroke(); }
    if (f.k === 'warnline') { if (Math.floor(f.t * 12) % 2) { ctx.fillStyle = 'rgba(255,40,80,0.35)'; ctx.fillRect(0, f.y - 1, S.R.W * TILE, 2); } }
  }
  ctx.textAlign = 'center'; ctx.font = 'bold 9px "Trebuchet MS", sans-serif';
  for (const tx of S.texts) { ctx.globalAlpha = Math.min(1, tx.t * 3); ctx.fillStyle = '#000'; ctx.fillText(tx.txt, tx.x + 1, tx.y + 1); ctx.fillStyle = tx.col; ctx.fillText(tx.txt, tx.x, tx.y); }
  ctx.globalAlpha = 1;
}


// a boulder thrown or shaken loose (the golem's rocks): an irregular 11 px chunk, outlined, lit from the top left,
// tumbling (its jagged edge turns with it)
function drawRock(x, y, t) {
  const rot = Math.floor(t * 12) % 8 * Math.PI / 4;
  for (let r = -5; r <= 5; r++) for (let c = -5; c <= 5; c++) {
    const a = Math.atan2(r, c) - rot, rad = 4.2 + Math.sin(a * 3) * 0.7 + Math.cos(a * 5) * 0.4, d = Math.hypot(c, r);
    if (d > rad + 1) continue;
    const col = d > rad ? '#1a140e' : (c + r < -3 ? '#eadfc4' : c + r > 3 ? '#76664c' : (c * 7 + r * 3 + 40) % 9 === 0 ? '#988866' : '#b8a888');
    R(x + c, y + r, 1, 1, col);
  }
}
// ------------------------------------------------------------------ the expansion's art
const QGLOW = { u: '#d8b878', set: '#4ad84a', r: '#ffe85a', m: '#7a8cff' };
const metal = (q) => (q < 15 ? '#c8ccd8' : q < 30 ? '#e0e4ee' : q < 45 ? '#b8d0ff' : '#ffe8a0');
export const weaponColour = (it) => (!it ? '#e8ecf4' : it.q === 'u' ? '#ffd890' : it.q === 'set' ? '#9aff9a' : it.q === 'r' ? '#ffee9a' : it.q === 'm' ? '#b8c8ff' : metal(I.BASES[it.b].q));
// an item icon, centred at (0,0), about 16 px
function itemIcon(it) {
  const B = I.BASES[it.b], c = B.c, m = metal(B.q), q = it.q;
  if (QGLOW[q]) { ctx.fillStyle = QGLOW[q] + '55'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill(); }
  ctx.save();
  if (['dagger', 'sword', 'rapier', 'greatsword', 'katana'].includes(c)) {
    ctx.rotate(-0.78); const len = { dagger: 7, sword: 11, rapier: 12, greatsword: 13, katana: 12 }[c], wd = c === 'greatsword' ? 3 : c === 'rapier' ? 1 : 2;
    R(-wd / 2, -len + 3, wd, len, m); R(-wd / 2, -len + 3, 1, len, '#ffffff'); R(-3, 3, 6, 1, '#d8b060'); R(-1, 4, 2, 3, '#6a4020');
  } else if (c === 'axe' || c === 'greataxe') { ctx.rotate(-0.6); R(-1, -6, 2, 13, '#7a5030'); ctx.fillStyle = m; ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(c === 'greataxe' ? 9 : 7, -4, 6, 3); ctx.lineTo(0, 0); ctx.fill(); if (c === 'greataxe') { ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(-8, -4, -6, 3); ctx.lineTo(0, 0); ctx.fill(); } }
  else if (c === 'mace' || c === 'hammer') { ctx.rotate(-0.6); R(-1, -3, 2, 11, '#7a5030'); if (c === 'hammer') R(-5, -7, 10, 5, m); else { ctx.fillStyle = m; ctx.beginPath(); ctx.arc(0, -5, 4, 0, 7); ctx.fill(); R(-1, -10, 2, 2, m); R(3, -6, 2, 2, m); R(-5, -6, 2, 2, m); } }
  else if (c === 'spear') { ctx.rotate(-0.78); R(-1, -4, 1, 13, '#7a5030'); ctx.fillStyle = m; ctx.beginPath(); ctx.moveTo(-0.5, -9); ctx.lineTo(2, -4); ctx.lineTo(-3, -4); ctx.fill(); }
  else if (c === 'whip') { ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 5, 0.3, 5.6); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 2.5, 0.3, 5); ctx.stroke(); R(3, 3, 3, 4, '#5a3a20'); }
  else if (c === 'shield') { ctx.fillStyle = B.q > 30 ? '#8a90b0' : '#8a5a30'; ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(6, -6); ctx.lineTo(6, 1); ctx.lineTo(0, 7); ctx.lineTo(-6, 1); ctx.fill(); R(-1, -5, 2, 10, m); R(-5, -2, 10, 2, m); }
  else if (c === 'helm') { ctx.fillStyle = m; ctx.beginPath(); ctx.arc(0, 0, 6, Math.PI, 0); ctx.fill(); R(-6, 0, 12, 4, m); R(-4, 1, 8, 1, '#1a1a1a'); if (B.id === 'crown' || B.id === 'corona') for (let k = -4; k <= 4; k += 4) R(k - 1, -9, 2, 4, '#ffd84a'); }
  else if (c === 'armor') { const col = B.q < 10 ? '#8a5a30' : m; R(-5, -5, 10, 9, col); R(-7, -5, 3, 4, col); R(4, -5, 3, 4, col); R(-2, -5, 4, 2, '#1a1a1a'); R(-5, 3, 10, 1, '#d8b060'); }
  else if (c === 'cloak') { ctx.fillStyle = '#5a1a3a'; ctx.beginPath(); ctx.moveTo(-3, -6); ctx.lineTo(3, -6); ctx.lineTo(7, 6); ctx.lineTo(-7, 6); ctx.fill(); R(-3, -6, 6, 2, '#d8b060'); }
  else if (c === 'gloves') { R(-4, -3, 7, 8, m); R(-4, -6, 2, 4, m); R(-1, -7, 2, 5, m); R(2, -6, 2, 4, m); R(3, 0, 3, 2, m); }
  else if (c === 'boots') { R(-4, -6, 5, 10, m); R(-4, 2, 9, 3, m); R(-4, 4, 9, 1, '#3a2a20'); }
  else if (c === 'ring') { ctx.strokeStyle = '#e8c860'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 1, 4, 0, 7); ctx.stroke(); R(-2, -5, 4, 3, QGLOW[q] || '#c8c8c8'); }
  else if (c === 'amulet') { ctx.strokeStyle = '#e8c860'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, -3, 5, 0.2, Math.PI - 0.2); ctx.stroke(); ctx.fillStyle = QGLOW[q] || '#c8c8c8'; ctx.beginPath(); ctx.moveTo(0, 1); ctx.lineTo(3, 4); ctx.lineTo(0, 7); ctx.lineTo(-3, 4); ctx.fill(); }
  else if (c === 'sub') subIcon(B.k);
  ctx.restore();
  if (it.s) for (let k = 0; k < it.s; k++) R(-6 + k * 4, 6, 3, 3, (it.g || [])[k] ? I.GEMS[it.g[k].replace(/\d/, '')].col : '#3a3a44');
}
function subIcon(k) {
  if (k === 'dagger') { R(-6, 0, 10, 2, '#e0e4ee'); R(4, -1, 2, 4, '#d8b060'); R(6, 0, 2, 2, '#6a4020'); }
  if (k === 'axe') { R(-1, -6, 2, 13, '#7a5030'); ctx.fillStyle = '#c8ccd8'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(8, -4, 6, 3); ctx.lineTo(0, 0); ctx.fill(); }
  if (k === 'holy') { R(-3, -1, 7, 7, '#5ab0ff'); R(-1, -5, 3, 4, '#d8e8ff'); R(-3, -1, 7, 1, '#ffffff'); }
  if (k === 'cross') { R(-1, -6, 3, 12, '#e8c860'); R(-5, -2, 11, 3, '#e8c860'); }
  if (k === 'bible') { R(-5, -6, 10, 12, '#6a1a2a'); R(-4, -5, 8, 10, '#f4ead0'); R(-1, -4, 2, 6, '#d8b060'); R(-3, -2, 6, 2, '#d8b060'); }
  if (k === 'boomerang') { ctx.strokeStyle = '#c8a060'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-6, 4); ctx.lineTo(0, -4); ctx.lineTo(6, 4); ctx.stroke(); }
  if (k === 'javelin') { ctx.rotate(-0.6); R(-1, -8, 1, 16, '#a87a40'); ctx.fillStyle = '#e0e4ee'; ctx.beginPath(); ctx.moveTo(-0.5, -11); ctx.lineTo(2, -7); ctx.lineTo(-3, -7); ctx.fill(); }
  if (k === 'bomb') { ctx.fillStyle = '#2a2a34'; ctx.beginPath(); ctx.arc(0, 2, 5, 0, 7); ctx.fill(); R(-1, -5, 2, 3, '#a87a40'); R(0, -7, 2, 2, '#ffb030'); }
  if (k === 'stars') { ctx.fillStyle = '#c8ccd8'; for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(2, -2); ctx.lineTo(0, -7); ctx.lineTo(-2, -2); ctx.fill(); ctx.restore(); } }
  if (k === 'watch') { ctx.fillStyle = '#d8b060'; ctx.beginPath(); ctx.arc(0, 1, 6, 0, 7); ctx.fill(); ctx.fillStyle = '#f4ead0'; ctx.beginPath(); ctx.arc(0, 1, 4.5, 0, 7); ctx.fill(); R(-0.5, -2, 1, 3, '#1a1a1a'); R(0, 1, 3, 1, '#1a1a1a'); R(-1, -7, 2, 3, '#d8b060'); }
  if (k === 'bolt') { ctx.fillStyle = '#ffe85a'; ctx.beginPath(); ctx.moveTo(1, -7); ctx.lineTo(-4, 1); ctx.lineTo(0, 1); ctx.lineTo(-2, 7); ctx.lineTo(4, -1); ctx.lineTo(0, -1); ctx.fill(); }
  if (k === 'crystal') { ctx.fillStyle = '#a8e8ff'; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 0); ctx.lineTo(0, 7); ctx.lineTo(-5, 0); ctx.fill(); R(-1, -4, 2, 4, '#ffffff'); }
}
function gemIcon(g) {
  const t = I.GEMS[g.replace(/\d/, '')], k = +g.slice(-1), s = 2 + k;
  ctx.fillStyle = t.col; ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0); ctx.fill();
  R(-1, -s + 1, 1, s - 1, 'rgba(255,255,255,0.7)');
}

// monsters of the expansion: a drawing per template, in the monster's colours (origin at the feet)
function drawArt(S, e, B, tm) {
  const [a, b, c] = B.col, mv = Math.abs(e.vx) > 5, ph = mv ? Math.floor(tm * 8) % 2 : 0;
  switch (B.art) {
    case 'slime': { const sq = e.onG ? 1 + Math.sin(tm * 8) * 0.12 : 0.85; ctx.fillStyle = a; ctx.beginPath(); ctx.ellipse(0, -5 * sq, 7 / sq, 5 * sq, 0, 0, 7); ctx.fill(); ctx.fillStyle = b; ctx.beginPath(); ctx.ellipse(0, -2, 6, 2, 0, 0, 7); ctx.fill(); R(-3, -7, 2, 2, '#1a1a1a'); R(2, -7, 2, 2, '#1a1a1a'); R(-2, -9, 2, 1, '#ffffffaa'); break; }
    case 'imp': { const y0 = e.fly ? -4 : 0; R(-3 + ph, -6 + y0, 2, 6, b); R(1 - ph, -6 + y0, 2, 6, b); R(-4, -14 + y0, 8, 9, a); R(-3, -20 + y0, 7, 7, a); R(-3, -22 + y0, 2, 3, b); R(2, -22 + y0, 2, 3, b); R(1, -18 + y0, 2, 2, '#ffe85a'); if (e.fly) { const f = Math.sin(tm * 14) * 3; ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(-3, -12 + y0); ctx.lineTo(-11, -16 - f + y0); ctx.lineTo(-8, -8 + y0); ctx.fill(); } ctx.strokeStyle = b; ctx.beginPath(); ctx.moveTo(-4, -7 + y0); ctx.quadraticCurveTo(-9, -4 + y0, -8, -10 + y0); ctx.stroke(); break; }
    case 'eye': { const f = Math.sin(tm * 12) * 3; ctx.fillStyle = '#4a2a4a'; ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(-12, -11 - f); ctx.lineTo(-7, -4); ctx.fill(); ctx.beginPath(); ctx.moveTo(4, -8); ctx.lineTo(12, -11 - f); ctx.lineTo(7, -4); ctx.fill(); ctx.fillStyle = a; ctx.beginPath(); ctx.arc(0, -7, 6, 0, 7); ctx.fill(); ctx.fillStyle = b; ctx.beginPath(); ctx.arc(2, -7, 3, 0, 7); ctx.fill(); R(2, -8, 2, 2, '#1a1a1a'); ctx.strokeStyle = '#d8304a88'; ctx.beginPath(); ctx.moveTo(-5, -5); ctx.lineTo(-2, -6); ctx.stroke(); break; }
    case 'spider': { if (e.st === 'hang') { ctx.strokeStyle = '#d8d8e8aa'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, -60); ctx.stroke(); } ctx.strokeStyle = a; ctx.lineWidth = 1.5; for (let i = 0; i < 4; i++) for (const d of [-1, 1]) { const w = Math.sin(tm * 12 + i) * (mv ? 2 : 0.5); ctx.beginPath(); ctx.moveTo(d * 3, -6); ctx.lineTo(d * (6 + i * 1.5), -10 + w); ctx.lineTo(d * (8 + i * 2), 0); ctx.stroke(); } ctx.lineWidth = 1; ctx.fillStyle = a; ctx.beginPath(); ctx.ellipse(-2, -6, 6, 5, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(5, -6, 3, 0, 7); ctx.fill(); R(5, -7, 1, 1, b); R(7, -7, 1, 1, b); R(-5, -9, 4, 2, b); break; }
    case 'skeleton': { const Bc = a, D = b; R(-3 + ph, -10, 2, 10, Bc); R(1 - ph, -10, 2, 10, Bc); R(-3, -12, 6, 2, Bc); R(0, -21, 1, 9, Bc); for (let i = 0; i < 4; i++) R(-3, -20 + i * 2, 7, 1, Bc);
      if (B.hat === 'hood') { R(-5, -22, 11, 14, D); ctx.fillStyle = D; ctx.beginPath(); ctx.moveTo(-4, -30); ctx.lineTo(4, -30); ctx.lineTo(6, -20); ctx.lineTo(-5, -20); ctx.fill(); R(-2, -27, 5, 5, Bc); R(-1, -26, 1, 1, '#ff3a3a'); R(2, -26, 1, 1, '#ff3a3a'); R(6, -24, 2, 20, '#6a4a2a'); R(5, -27, 4, 4, '#a050e0'); }
      else { R(-3, -28, 7, 7, Bc); R(-2, -26, 2, 2, '#1a0a0a'); R(1, -26, 2, 2, '#1a0a0a'); if (B.hat === 'helmet') { R(-4, -30, 9, 3, '#c8a040'); R(0, -32, 2, 2, '#ffe85a'); } const up = e.t < 0.5; R(3, up ? -32 : -20, 2, up ? 10 : 8, '#8a8a9a'); R(1, up ? -34 : -21, 6, 2, '#8a8a9a'); } break; }
    case 'ghost': { ctx.globalAlpha = 0.72 + Math.sin(tm * 4) * 0.1; ctx.fillStyle = a; ctx.beginPath(); ctx.arc(0, -14, 7, Math.PI, 0); ctx.lineTo(7, -2); for (let i = 0; i <= 4; i++) ctx.lineTo(7 - i * 3.5, -2 + (i % 2 ? -3 : 1) + Math.sin(tm * 8 + i) * 1.2); ctx.closePath(); ctx.fill(); ctx.fillStyle = b; R(-6, -21, 12, 3, b); R(-3, -16, 2, 3, '#1a2040'); R(2, -16, 2, 3, '#1a2040'); ctx.globalAlpha = 1; break; }
    case 'armor': { const swing = e.t < 0.5 && B.ai === 'thrower'; R(-5 + ph, -11, 4, 11, b); R(1 - ph, -11, 4, 11, a); R(-6, -24, 12, 14, a); R(-6, -24, 12, 2, b); R(-5, -32, 10, 9, a); R(-5, -32, 10, 2, b); R(0, -29, 5, 2, '#1a1a2a'); if (c) R(-3, -36, 3, 5, c);
      if (B.proj === 'axe') { ctx.save(); ctx.translate(6, -20); ctx.rotate(swing ? -1.4 : 0.2); R(0, -12, 2, 14, '#7a5030'); ctx.fillStyle = '#d8dce8'; ctx.beginPath(); ctx.moveTo(1, -12); ctx.quadraticCurveTo(9, -10, 7, -4); ctx.lineTo(1, -6); ctx.fill(); ctx.restore(); }
      else if (B.proj === 'gear') gearArt(7, -22, 5, tm * 4, c || '#b8a070');
      else { R(-9, -24, 4, 12, c || '#6a5030'); R(7, -30, 2, 14, '#d8dce8'); } break; }
    case 'harpy': { const f = e.st === 'dive' ? -3 : Math.sin(tm * 10) * 5; ctx.fillStyle = a; ctx.beginPath(); ctx.moveTo(-3, -12); ctx.lineTo(-15, -17 - f); ctx.lineTo(-11, -7); ctx.fill(); ctx.beginPath(); ctx.moveTo(3, -12); ctx.lineTo(15, -17 - f); ctx.lineTo(11, -7); ctx.fill(); R(-3, -13, 6, 9, b); R(-3, -19, 6, 6, '#f0d0b0'); R(-4, -20, 8, 3, '#5a2a1a'); R(1, -17, 1, 1, '#1a1a1a'); R(-3, -4, 2, 4, '#c8a040'); R(1, -4, 2, 4, '#c8a040'); break; }
    case 'plant': { const open = e.t < 0.6; R(-1, -14, 3, 14, a); ctx.fillStyle = a; ctx.beginPath(); ctx.ellipse(-6, -6, 5, 2, -0.4, 0, 7); ctx.ellipse(6, -8, 5, 2, 0.4, 0, 7); ctx.fill(); ctx.fillStyle = b; ctx.beginPath(); ctx.arc(1, -20, 7, 0, 7); ctx.fill(); ctx.fillStyle = '#1a0a0a'; ctx.beginPath(); ctx.ellipse(4, -20, 4, open ? 4 : 1, 0, 0, 7); ctx.fill(); if (open) { R(2, -23, 1, 2, '#fff'); R(5, -23, 1, 2, '#fff'); } break; }
    case 'golem': { const glow = 0.5 + Math.sin(tm * 4) * 0.3; R(-9 + ph * 2, -12, 7, 12, a); R(2 - ph * 2, -12, 7, 12, a); R(-11, -30, 22, 19, a); R(-7, -38, 14, 9, a); R(-4, -35, 3, 2, b); R(2, -35, 3, 2, b); ctx.globalAlpha = glow; R(-6, -26, 2, 10, b); R(2, -22, 6, 2, b); R(-2, -18, 2, 6, b); ctx.globalAlpha = 1; R(11, -28, 6, 14, a); R(-17, -28, 6, 14, a); break; }
    case 'beast': {
      if (e.h < 24) { R(-9, -10, 16, 7, a); R(-9 + ph, -4, 3, 4, b); R(-3 - ph, -4, 3, 4, b); R(2 + ph, -4, 3, 4, b); R(5 - ph, -4, 3, 4, b); R(5, -14, 7, 6, a); R(11, -12, 3, 3, b); R(7, -12, 1, 1, '#ff3a3a'); R(6, -16, 2, 3, a); R(-12, -10, 4, 2, a); }
      else { const dash = e.st === 'dash' || e.st === 'wind'; R(-4 + ph, -10, 3, 10, b); R(1 - ph, -10, 3, 10, b); R(-5, -22, 10, 13, a); R(-1, -21, 4, 8, b); R(-1, -28, 8, 7, a); R(6, -26, 4, 3, b); R(3, -27, 1, 1, '#ffe85a'); R(-1, -31, 2, 4, a); R(3, -31, 2, 4, a); R(5, -20 + (dash ? -4 : 0), 6, 3, a); R(10, -20 + (dash ? -4 : 0), 2, 3, '#f0f0f0'); } break; }
    case 'bat': drawBat(S, 0, -6, 1.5, a, b, tm * 16); break;
    case 'bird': { const f = e.st === 'dive' ? -3 : Math.sin(tm * 9) * 4; ctx.fillStyle = a; ctx.beginPath(); ctx.moveTo(-3, -10); ctx.lineTo(-13, -14 - f); ctx.lineTo(-9, -5); ctx.fill(); ctx.beginPath(); ctx.moveTo(3, -10); ctx.lineTo(13, -14 - f); ctx.lineTo(9, -5); ctx.fill(); ctx.fillStyle = a; ctx.beginPath(); ctx.ellipse(0, -9, 5, 7, 0, 0, 7); ctx.fill(); R(-3, -12, 6, 5, b); R(-2, -11, 2, 2, '#ffd84a'); R(1, -11, 2, 2, '#ffd84a'); R(-1, -8, 2, 2, '#c87a2a'); break; }
    case 'angel': { const f = Math.sin(tm * 3) * 3; ctx.fillStyle = '#f4f4ff'; ctx.beginPath(); ctx.moveTo(-3, -18); ctx.lineTo(-16, -24 - f); ctx.lineTo(-10, -8); ctx.fill(); ctx.beginPath(); ctx.moveTo(3, -18); ctx.lineTo(16, -24 - f); ctx.lineTo(10, -8); ctx.fill(); ctx.fillStyle = a; ctx.beginPath(); ctx.moveTo(-4, -20); ctx.lineTo(4, -20); ctx.lineTo(7, 0); ctx.lineTo(-7, 0); ctx.fill(); R(-3, -26, 6, 6, '#f0e0d0'); ctx.strokeStyle = b; ctx.beginPath(); ctx.ellipse(0, -29, 5, 1.5, 0, 0, 7); ctx.stroke(); R(-1, -24, 1, 1, '#3a3a8a'); break; }
    case 'lizard': { R(-4 + ph, -10, 3, 10, a); R(1 - ph, -10, 3, 10, a); R(-5, -22, 10, 13, a); R(-3, -20, 6, 9, b); R(-2, -28, 9, 6, a); R(5, -25, 3, 2, a); R(3, -27, 1, 1, '#ffe85a'); ctx.fillStyle = a; ctx.beginPath(); ctx.moveTo(-5, -11); ctx.lineTo(-12, -4); ctx.lineTo(-5, -8); ctx.fill(); R(6, -26, 2, 16, '#c8ccd8'); R(4, -12, 6, 2, '#8a6a3a'); break; }
    case 'fish': { R(-4 + ph, -9, 3, 9, a); R(1 - ph, -9, 3, 9, a); ctx.fillStyle = a; ctx.beginPath(); ctx.ellipse(0, -16, 6, 9, 0, 0, 7); ctx.fill(); R(-2, -18, 5, 7, b); R(2, -21, 2, 2, '#ffe85a'); ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(-1, -25); ctx.lineTo(-6, -30); ctx.lineTo(-3, -22); ctx.fill(); R(5, -16, 2, 1, '#1a1a1a'); break; }
    case 'jelly': { ctx.globalAlpha = 0.85; ctx.fillStyle = a; ctx.beginPath(); ctx.arc(0, -10, 7, Math.PI, 0); ctx.fill(); ctx.strokeStyle = b; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 3, -10); ctx.quadraticCurveTo(i * 3 + Math.sin(tm * 6 + i) * 3, -4, i * 3, 2); ctx.stroke(); } ctx.globalAlpha = 0.4 + Math.sin(tm * 10) * 0.3; ctx.fillStyle = b; ctx.beginPath(); ctx.arc(0, -12, 3, 0, 7); ctx.fill(); ctx.globalAlpha = 1; break; }
    case 'wisp': { const g = ctx.createRadialGradient(0, -10, 1, 0, -10, 12); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, a); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -10, 12, 0, 7); ctx.fill(); ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(-5, -10); ctx.quadraticCurveTo(0, -26 - Math.sin(tm * 8) * 3, 5, -10); ctx.fill(); R(-3, -11, 2, 2, '#1a2a4a'); R(1, -11, 2, 2, '#1a2a4a'); break; }
    case 'chest': { const open = e.st !== 'disguise', lid = open ? (e.onG ? -0.5 : -0.9) : 0; R(-9, -9, 18, 9, a); R(-9, -9, 18, 2, b); R(-1, -7, 2, 3, b); ctx.save(); ctx.translate(-9, -9); ctx.rotate(lid); R(0, -6, 18, 6, a); R(0, -6, 18, 2, b); ctx.restore(); if (open) { ctx.fillStyle = '#5a0a14'; ctx.fillRect(-8, -12, 16, 4); for (let k = -7; k < 8; k += 3) R(k, -12, 2, 2, '#f0f0e0'); R(-2, -9, 6, 2, '#e85a7a'); } break; }
    case 'frog': { const air = !e.onG; R(-7, -8, 14, 8, a); R(-5, -12, 10, 5, a); R(-5, -14, 3, 3, b); R(2, -14, 3, 3, b); R(-4, -13, 1, 1, '#1a1a1a'); R(3, -13, 1, 1, '#1a1a1a'); R(-8, air ? -4 : -2, 4, 3, a); R(4, air ? -4 : -2, 4, 3, a); R(-3, -6, 6, 1, b); break; }
    case 'skullpile': { for (let i = 0; i < 4; i++) { const y = -8 - i * 8, x = (i % 2) * 2 - 1; R(x - 5, y, 10, 7, a); R(x - 3, y + 2, 2, 2, '#1a0a0a'); R(x + 1, y + 2, 2, 2, '#1a0a0a'); if (i === 3 && e.t < 0.6) R(x - 1, y + 5, 3, 2, '#ff8a2a'); } break; }
    case 'wraith': { ctx.globalAlpha = 0.8; ctx.fillStyle = a; ctx.beginPath(); ctx.moveTo(-6, -22); ctx.quadraticCurveTo(0, -30, 6, -22); ctx.lineTo(8, -2 + Math.sin(tm * 6) * 2); ctx.lineTo(0, -6); ctx.lineTo(-8, -2 - Math.sin(tm * 6) * 2); ctx.fill(); ctx.fillStyle = '#05030a'; ctx.beginPath(); ctx.ellipse(1, -20, 4, 4, 0, 0, 7); ctx.fill(); R(-1, -21, 1, 1, b); R(2, -21, 1, 1, b); ctx.globalAlpha = 1; R(6, -26, 1, 22, '#8a8a9a'); ctx.strokeStyle = '#c8c8d8'; ctx.beginPath(); ctx.arc(1, -26, 6, -0.3, 1.4); ctx.stroke(); break; }
    case 'demon': { const f = Math.sin(tm * 5) * 2; ctx.fillStyle = '#3a0a0a'; ctx.beginPath(); ctx.moveTo(-4, -24); ctx.lineTo(-14, -30 - f); ctx.lineTo(-10, -14); ctx.fill(); ctx.beginPath(); ctx.moveTo(4, -24); ctx.lineTo(14, -30 - f); ctx.lineTo(10, -14); ctx.fill(); R(-4 + ph, -11, 3, 11, a); R(1 - ph, -11, 3, 11, a); R(-6, -25, 12, 15, a); R(-4, -32, 8, 8, a); R(-5, -36, 2, 4, b); R(3, -36, 2, 4, b); R(-2, -29, 1, 1, '#ffe85a'); R(2, -29, 1, 1, '#ffe85a'); R(6, -20, 6, 3, a); R(11, -21, 2, 2, b); break; }
    default: R(-e.w / 2, -e.h, e.w, e.h, a || '#888');
  }
}
// the expansion's bosses: a body shape in the boss's colours, scaled to its box (origin at the feet)
function drawBody(S, e, B, tm) {
  const [a, b, c] = B.col, w = e.w, h = e.h, st = e.st;
  ctx.globalAlpha = e.vis ?? 1;
  switch (B.body) {
    case 'beast': case 'minotaur': {
      const ph = st === 'idle' ? Math.floor(tm * 4) % 2 : 0, upright = B.body === 'minotaur';
      if (upright) { R(-w * 0.3 + ph * 2, -h * 0.35, w * 0.22, h * 0.35, a); R(w * 0.08 - ph * 2, -h * 0.35, w * 0.22, h * 0.35, a); R(-w * 0.4, -h * 0.8, w * 0.8, h * 0.48, a); R(-w * 0.3, -h * 0.72, w * 0.6, h * 0.3, b); R(-w * 0.2, -h, w * 0.4, h * 0.22, a); R(-w * 0.45, -h * 1.02, w * 0.18, 4, b); R(w * 0.27, -h * 1.02, w * 0.18, 4, b); R(-w * 0.1, -h * 0.92, 3, 3, c); R(w * 0.05, -h * 0.92, 3, 3, c); R(w * 0.4, -h * 0.75, 6, h * 0.5, '#8a6a3a'); ctx.fillStyle = '#c8ccd8'; ctx.beginPath(); ctx.moveTo(w * 0.4, -h * 0.75); ctx.lineTo(w * 0.4 + 14, -h * 0.82); ctx.lineTo(w * 0.4 + 14, -h * 0.55); ctx.fill(); }
      else { R(-w * 0.45, -h * 0.75, w * 0.8, h * 0.45, a); for (let k = 0; k < 4; k++) R(-w * 0.4 + k * w * 0.22 + (k % 2 ? ph : -ph) * 2, -h * 0.32, w * 0.12, h * 0.32, a); R(w * 0.25, -h, w * 0.3, h * 0.38, a); R(w * 0.45, -h * 0.82, w * 0.14, h * 0.14, b); R(w * 0.33, -h * 0.94, 3, 3, c); R(-w * 0.5, -h * 0.9, w * 0.2, h * 0.3, b); ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(-w * 0.45, -h * 0.6); ctx.quadraticCurveTo(-w * 0.75, -h * 0.9, -w * 0.62, -h * 1.05); ctx.lineTo(-w * 0.5, -h * 0.7); ctx.fill(); if (st === 'breath') { ctx.fillStyle = 'rgba(255,160,60,0.5)'; ctx.beginPath(); ctx.arc(w * 0.62, -h * 0.75, 6, 0, 7); ctx.fill(); } }
      break;
    }
    case 'spider': { ctx.strokeStyle = a; ctx.lineWidth = 3; for (let i = 0; i < 4; i++) for (const d of [-1, 1]) { const wv = Math.sin(tm * 8 + i) * 3; ctx.beginPath(); ctx.moveTo(d * 8, -h * 0.5); ctx.lineTo(d * (w * 0.3 + i * 4), -h * 0.9 + wv); ctx.lineTo(d * (w * 0.4 + i * 5), 0); ctx.stroke(); } ctx.lineWidth = 1; ctx.fillStyle = a; ctx.beginPath(); ctx.ellipse(-w * 0.15, -h * 0.5, w * 0.3, h * 0.4, 0, 0, 7); ctx.fill(); ctx.fillStyle = b; ctx.beginPath(); ctx.ellipse(-w * 0.15, -h * 0.55, w * 0.18, h * 0.2, 0, 0, 7); ctx.fill(); R(w * 0.1, -h * 0.95, w * 0.2, h * 0.5, '#e8d0c0'); R(w * 0.08, -h, w * 0.24, 6, '#2a1a2a'); R(w * 0.14, -h * 0.85, 2, 2, c); R(w * 0.22, -h * 0.85, 2, 2, c); break; }
    case 'knight': { const ph = Math.abs(e.vx) > 5 ? Math.floor(tm * 6) % 2 : 0, dash = st === 'charge' && e.t < 1.6; if (dash) ctx.rotate(0.12); R(-w * 0.32 + ph, -h * 0.34, w * 0.26, h * 0.34, a); R(w * 0.06 - ph, -h * 0.34, w * 0.26, h * 0.34, a); R(-w * 0.4, -h * 0.76, w * 0.8, h * 0.44, a); R(-w * 0.4, -h * 0.76, w * 0.8, 3, b); R(-w * 0.3, -h, w * 0.6, h * 0.26, a); R(-w * 0.3, -h, w * 0.6, 3, b); R(-w * 0.05, -h * 0.9, w * 0.32, 3, c); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-w * 0.1, -h); ctx.lineTo(-w * 0.35, -h * 1.15); ctx.lineTo(w * 0.05, -h * 0.98); ctx.fill(); R(w * 0.35, -h * 0.85, 3, h * 0.6, '#e8ecf4'); R(w * 0.3, -h * 0.3, 10, 3, '#d8b060'); break; }
    case 'treant': { R(-w * 0.25, -h * 0.7, w * 0.5, h * 0.7, a); for (let k = 0; k < 5; k++) R(-w * 0.25 + k * w * 0.1, -h * 0.7, 1, h * 0.7, '#3a2410'); ctx.fillStyle = b; for (const [x, y, r] of [[-w * 0.3, -h * 0.85, w * 0.32], [w * 0.25, -h * 0.88, w * 0.3], [0, -h * 1.0, w * 0.35]]) { ctx.beginPath(); ctx.arc(x, y + Math.sin(tm * 2 + x) * 2, r, 0, 7); ctx.fill(); } R(-w * 0.12, -h * 0.55, 4, 4, c); R(w * 0.05, -h * 0.55, 4, 4, c); R(-w * 0.1, -h * 0.4, w * 0.2, 3, '#1a0a00'); ctx.strokeStyle = a; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(w * 0.2, -h * 0.6); ctx.quadraticCurveTo(w * 0.55, -h * 0.5 + Math.sin(tm * 3) * 6, w * 0.6, -h * 0.25); ctx.stroke(); ctx.lineWidth = 1; break; }
    case 'golem': { const glow = 0.5 + Math.sin(tm * 4) * 0.4; R(-w * 0.35, -h * 0.35, w * 0.26, h * 0.35, a); R(w * 0.09, -h * 0.35, w * 0.26, h * 0.35, a); R(-w * 0.45, -h * 0.8, w * 0.9, h * 0.48, a); R(-w * 0.25, -h, w * 0.5, h * 0.22, a); R(-w * 0.15, -h * 0.94, 5, 4, c); R(w * 0.05, -h * 0.94, 5, 4, c); ctx.globalAlpha = (e.vis ?? 1) * glow; R(-w * 0.3, -h * 0.7, 3, h * 0.3, b); R(0, -h * 0.62, w * 0.25, 3, b); R(w * 0.15, -h * 0.55, 3, h * 0.2, b); ctx.globalAlpha = e.vis ?? 1; R(w * 0.45, -h * 0.78, w * 0.2, h * 0.45, a); R(-w * 0.65, -h * 0.78, w * 0.2, h * 0.45, a); break; }
    case 'vampire': { const fl = Math.sin(tm * 5) * 3; ctx.fillStyle = a; ctx.beginPath(); ctx.moveTo(-w * 0.3, -h * 0.85); ctx.lineTo(w * 0.3, -h * 0.85); ctx.lineTo(w * 0.65, -2 + fl); ctx.lineTo(0, -h * 0.15); ctx.lineTo(-w * 0.65, -2 - fl); ctx.fill(); ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(-w * 0.25, -h * 0.8); ctx.lineTo(-w * 0.55, -4 - fl); ctx.lineTo(-w * 0.15, -h * 0.2); ctx.fill(); R(-w * 0.2, -h * 0.3, w * 0.15, h * 0.3, '#1a1a22'); R(w * 0.05, -h * 0.3, w * 0.15, h * 0.3, '#1a1a22'); R(-w * 0.25, -h * 0.78, w * 0.5, h * 0.5, '#2a2a36'); R(-2, -h * 0.78, 4, h * 0.35, '#e8e8f0'); R(-w * 0.18, -h, w * 0.36, h * 0.22, '#e8dcd8'); R(-w * 0.08, -h * 0.92, 2, 2, c); R(w * 0.05, -h * 0.92, 2, 2, c); R(-w * 0.22, -h * 1.04, w * 0.44, 4, B.final ? '#ffe8a0' : '#2a1a1a'); if (B.final) { ctx.strokeStyle = '#ffe8a0'; ctx.beginPath(); ctx.arc(0, -h * 0.55, h * 0.6 + Math.sin(tm * 3) * 3, 0, 7); ctx.stroke(); } break; }
    case 'winged': { const f = st === 'swoop' ? -6 : Math.sin(tm * 6) * 8; ctx.fillStyle = a; ctx.beginPath(); ctx.moveTo(-w * 0.15, -h * 0.6); ctx.lineTo(-w * 0.75, -h - f); ctx.lineTo(-w * 0.55, -h * 0.3); ctx.fill(); ctx.beginPath(); ctx.moveTo(w * 0.15, -h * 0.6); ctx.lineTo(w * 0.75, -h - f); ctx.lineTo(w * 0.55, -h * 0.3); ctx.fill(); ctx.fillStyle = b; ctx.beginPath(); ctx.ellipse(0, -h * 0.5, w * 0.25, h * 0.32, 0, 0, 7); ctx.fill(); R(w * 0.12, -h * 0.85, w * 0.22, h * 0.25, a); R(w * 0.26, -h * 0.78, 3, 3, c); R(w * 0.3, -h * 0.68, w * 0.12, 3, '#f0f0f0'); R(-w * 0.3, -h * 0.4, w * 0.15, 4, a); break; }
    case 'angel': { const f = Math.sin(tm * 3) * 5; ctx.fillStyle = '#f4f4ff'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * w * 0.1, -h * 0.75); ctx.lineTo(d * w * 1.1, -h * 1.05 - f); ctx.lineTo(d * w * 0.9, -h * 0.6); ctx.lineTo(d * w * 0.45, -h * 0.3); ctx.fill(); } ctx.fillStyle = a; ctx.beginPath(); ctx.moveTo(-w * 0.25, -h * 0.8); ctx.lineTo(w * 0.25, -h * 0.8); ctx.lineTo(w * 0.45, 0); ctx.lineTo(-w * 0.45, 0); ctx.fill(); R(-w * 0.15, -h, w * 0.3, h * 0.2, '#f0e0d0'); ctx.strokeStyle = b; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -h * 1.08, w * 0.3, 3, 0, 0, 7); ctx.stroke(); ctx.lineWidth = 1; R(-w * 0.07, -h * 0.92, 2, 2, c); R(w * 0.04, -h * 0.92, 2, 2, c); R(w * 0.35, -h * 0.9, 3, h * 0.7, b); break; }
    case 'serpent': { ctx.fillStyle = a; for (let i = 0; i < 6; i++) { const y = -i * h * 0.15, x = Math.sin(tm * 2 + i * 0.8) * w * 0.15; ctx.beginPath(); ctx.arc(x, y - 8, w * (0.32 - i * 0.025), 0, 7); ctx.fill(); } const hx = Math.sin(tm * 2 + 4.8) * w * 0.15; R(hx - w * 0.2, -h, w * 0.5, h * 0.2, a); R(hx - w * 0.1, -h * 0.92, w * 0.2, 3, b); R(hx + w * 0.1, -h * 0.95, 4, 4, c); ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(hx - w * 0.2, -h); ctx.lineTo(hx - w * 0.4, -h * 1.15); ctx.lineTo(hx - w * 0.1, -h * 0.98); ctx.fill(); break; }
    case 'chest': { const jump = !e.onG; R(-w / 2, -h * 0.6, w, h * 0.6, a); R(-w / 2, -h * 0.6, w, 4, b); for (let k = 0; k < 3; k++) R(-w / 2 + k * w * 0.4, -h * 0.6, 3, h * 0.6, b); ctx.save(); ctx.translate(-w / 2, -h * 0.6); ctx.rotate(jump ? -0.7 : -0.25 + Math.sin(tm * 6) * 0.1); R(0, -h * 0.35, w, h * 0.35, a); R(0, -h * 0.35, w, 4, b); ctx.restore(); ctx.fillStyle = '#5a0a14'; ctx.fillRect(-w / 2 + 3, -h * 0.75, w - 6, h * 0.16); for (let k = -w / 2 + 4; k < w / 2 - 4; k += 6) R(k, -h * 0.75, 3, 4, '#f0f0e0'); R(-w * 0.1, -h * 0.68, w * 0.3, 4, '#e85a7a'); R(-w * 0.2, -h * 0.9, 4, 4, c); R(w * 0.1, -h * 0.9, 4, 4, c); break; }
    case 'reaper': { const fl = Math.sin(tm * 4) * 3; ctx.fillStyle = a; ctx.beginPath(); ctx.moveTo(-w * 0.3, -h * 0.85); ctx.quadraticCurveTo(0, -h * 1.1, w * 0.3, -h * 0.85); ctx.lineTo(w * 0.45, 0 + fl); ctx.lineTo(0, -h * 0.15); ctx.lineTo(-w * 0.45, 0 - fl); ctx.fill(); R(-w * 0.15, -h * 0.9, w * 0.3, h * 0.18, b); R(-w * 0.08, -h * 0.84, 3, 3, c); R(w * 0.03, -h * 0.84, 3, 3, c); R(w * 0.4, -h * 1.05, 3, h, '#6a5a4a'); ctx.strokeStyle = b; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w * 0.05, -h * 1.0, w * 0.45, -0.15, 1.1); ctx.stroke(); ctx.lineWidth = 1; break; }
    default: R(-w / 2, -h, w, h, a);
  }
  ctx.globalAlpha = 1;
}
// a name label over unique monsters (gold) and champions (blue)
function monsterLabel(e) {
  if (!e.tier || e.tier === 'normal') return;
  const x = Math.round(e.x + e.w / 2), y = Math.round(e.y) - 6, name = e.name ? L(e.name) : L(ENEMIES[e.kind]);
  ctx.font = 'bold 6px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#000'; ctx.fillText(name, x + 1, y + 1); ctx.fillStyle = e.tier === 'elite' ? '#ff6a5a' : e.tier === 'unique' ? '#d8b878' : '#7a9cff'; ctx.fillText(name, x, y);
}
// decorations for the new areas (one map cell)
function decorateStyle(R0, cx, row, A, rnd, x0, top, fy, style) {
  const W0 = VW;
  switch (style) {
    case 'lab': for (let k = 0; k < 2; k++) { const sx = x0 + 70 + k * 150; R(sx, top + 40, 70, 3, '#5a4a30'); for (let i = 0; i < 6; i++) { const col = ['#5ad86a', '#d85aa8', '#5aa8e8', '#e8c85a'][i % 4]; R(sx + 4 + i * 11, top + 30, 6, 10, col + 'aa'); R(sx + 6 + i * 11, top + 27, 2, 3, '#c8c8c8'); } } { const vx = x0 + 180; R(vx, fy - 40, 26, 40, '#2a4a40'); ctx.fillStyle = 'rgba(90,216,106,0.35)'; ctx.fillRect(vx + 3, fy - 34, 20, 30); for (let i = 0; i < 3; i++) R(vx + 6 + i * 6, fy - 14 - ((Date.now() / 30 + i * 20) % 20), 2, 2, '#9affb0'); } break;
    case 'mine': for (const bx of [x0 + 60, x0 + W0 - 70]) { R(bx, top, 8, fy - top, '#5a3a1a'); R(bx - 20, top + 4, 48, 6, '#6a4a22'); } R(x0, fy - 2, W0, 2, '#8a8a90'); for (let k = 0; k < W0; k += 12) R(x0 + k, fy - 1, 6, 1, '#5a3a1a'); R(x0 + 190, top + 30, 1, 20, '#3a3a3a'); R(x0 + 186, top + 50, 9, 8, '#ffcf6a'); break;
    case 'gallery': for (const px of [x0 + 70, x0 + 200, x0 + 330]) { R(px, top, 14, fy - top, '#d8d0c8'); R(px + 2, top, 2, fy - top, '#ffffff'); R(px - 3, top, 20, 6, '#c8c0b8'); R(px - 3, fy - 8, 20, 8, '#c8c0b8'); } for (const fx of [x0 + 110, x0 + 240]) { R(fx, top + 24, 60, 40, '#8a6a2a'); R(fx + 4, top + 28, 52, 32, ['#3a5a8a', '#8a3a3a', '#3a7a4a'][Math.floor(rnd() * 3)]); R(fx + 20, top + 36, 14, 18, '#e8c8a0'); } R(x0, fy - 3, W0, 3, '#8a1830'); break;
    case 'garden': for (let k = 0; k < 6; k++) { ctx.fillStyle = '#2e5a2a'; ctx.beginPath(); ctx.arc(x0 + 20 + k * 66, fy - 10, 16, Math.PI, 0); ctx.fill(); } window_(x0 + 140, top + 20, 60, 90, '#2a3a2a'); { const sx = x0 + 290; R(sx, fy - 46, 18, 46, '#a8a8a0'); R(sx + 4, fy - 62, 10, 16, '#c8c8c0'); } for (let k = 0; k < 8; k++) R(x0 + rnd() * W0, top + rnd() * 30, 2, 8 + rnd() * 20, '#3a6a2a'); break;
    case 'outer': window_(x0 + 76, top + 22, 34, 80, shade(A.wall, -0.4)); window_(x0 + W0 - 110, top + 22, 34, 80, shade(A.wall, -0.4)); R(x0 + 180, top + 6, 26, 60, '#2a4a8a'); R(x0 + 180, top + 6, 26, 3, '#d8b060'); for (let k = 0; k < 8; k++) R(x0 + 230, top + k * 9, 4, 6, '#5a5a6a'); break;
    case 'forge': for (const fx of [x0 + 80, x0 + 260]) { R(fx, fy - 18, 40, 18, '#3a2a20'); const g = ctx.createRadialGradient(fx + 20, fy - 18, 2, fx + 20, fy - 18, 40); g.addColorStop(0, 'rgba(255,160,60,0.7)'); g.addColorStop(1, 'rgba(255,80,0,0)'); ctx.fillStyle = g; ctx.fillRect(fx - 20, fy - 60, 80, 60); R(fx + 6, fy - 22, 28, 4, '#ff8a2a'); } R(x0 + 180, fy - 14, 24, 6, '#5a5a64'); R(x0 + 186, fy - 8, 12, 8, '#4a4a54'); for (let k = 0; k < 3; k++) R(x0 + 30 + k * 10, top + 20, 4, 16, '#7a7a84'); break;
    case 'quarters': for (const cx2 of [x0 + 40, x0 + W0 - 70]) { R(cx2, top, 30, fy - top - 10, '#6a0e1c'); for (let k = 0; k < 4; k++) R(cx2 + k * 8, top, 2, fy - top - 10, '#4a0a14'); } R(x0 + 150, fy - 30, 50, 30, '#2a1a14'); R(x0 + 150, fy - 30, 50, 4, '#5a3a2a'); R(x0 + 120, top + 24, 40, 50, '#8a6a2a'); R(x0 + 124, top + 28, 32, 42, '#2a1a3a'); R(x0 + 134, top + 38, 12, 16, '#d8c0b0'); break;
    case 'belfry': for (const bx of [x0 + 110, x0 + 270]) { R(bx + 14, top, 2, 30, '#5a4a30'); ctx.fillStyle = '#b8903a'; ctx.beginPath(); ctx.moveTo(bx, top + 70); ctx.quadraticCurveTo(bx + 4, top + 30, bx + 15, top + 30); ctx.quadraticCurveTo(bx + 26, top + 30, bx + 30, top + 70); ctx.fill(); R(bx + 13, top + 70, 4, 5, '#8a6a2a'); } window_(x0 + 180, top + 22, 34, 80, shade(A.wall, -0.4)); break;
    case 'chapel': for (const wx of [x0 + 70, x0 + 280]) { window_(wx, top + 16, 40, 90, '#2a2238'); ctx.globalAlpha = 0.45; for (let k = 0; k < 6; k++) R(wx + (k % 2) * 20, top + 40 + Math.floor(k / 2) * 20, 20, 20, ['#e83a3a', '#3a6ae8', '#e8c83a', '#3ae86a'][k % 4]); ctx.globalAlpha = 1; } for (let k = 0; k < 3; k++) R(x0 + 140 + k * 36, fy - 14, 28, 14, '#4a2a1a'); for (let k = 0; k < 6; k++) R(x0 + 160 + k * 8, top, 6, 40 + k % 3 * 8, '#b8a060'); break;
    case 'colosseum': for (let k = 0; k < 4; k++) { const ax = x0 + 20 + k * 96; ctx.fillStyle = shade(A.wall, -0.35); ctx.beginPath(); ctx.moveTo(ax, fy); ctx.lineTo(ax, top + 50); ctx.quadraticCurveTo(ax + 38, top + 10, ax + 76, top + 50); ctx.lineTo(ax + 76, fy); ctx.fill(); R(ax + 76, top, 20, fy - top, shade(A.wall, 0.1)); } R(x0, fy - 3, W0, 3, '#d8b880'); break;
    case 'caverns': ctx.fillStyle = shade(A.brick, -0.2); for (let k = 0; k < 10; k++) { const sx = x0 + k * 40 + rnd() * 20, sl = 10 + rnd() * 30; ctx.beginPath(); ctx.moveTo(sx, top - 16); ctx.lineTo(sx + 8, top - 16); ctx.lineTo(sx + 4, top - 16 + sl); ctx.fill(); } for (let k = 0; k < 4; k++) { const cx3 = x0 + 30 + rnd() * (W0 - 60), cy3 = fy - 4; ctx.fillStyle = 'rgba(106,192,224,0.8)'; ctx.beginPath(); ctx.moveTo(cx3, cy3); ctx.lineTo(cx3 + 4, cy3 - 16 - rnd() * 10); ctx.lineTo(cx3 + 8, cy3); ctx.fill(); } break;
    case 'frozen': ctx.fillStyle = '#e8f8ff'; for (let k = 0; k < 14; k++) { const sx = x0 + k * 28 + rnd() * 10, sl = 6 + rnd() * 18; ctx.beginPath(); ctx.moveTo(sx, top - 16); ctx.lineTo(sx + 5, top - 16); ctx.lineTo(sx + 2.5, top - 16 + sl); ctx.fill(); } for (let k = 0; k < 3; k++) { const cx3 = x0 + 60 + k * 120; ctx.fillStyle = 'rgba(200,240,255,0.5)'; ctx.beginPath(); ctx.moveTo(cx3, fy); ctx.lineTo(cx3 + 10, fy - 30); ctx.lineTo(cx3 + 20, fy); ctx.fill(); } R(x0, fy - 2, W0, 2, '#c8f0ff'); break;
    case 'treasury': for (let k = 0; k < 3; k++) { const gx = x0 + 50 + k * 120; ctx.fillStyle = '#e8b830'; ctx.beginPath(); ctx.moveTo(gx, fy); ctx.quadraticCurveTo(gx + 25, fy - 26, gx + 50, fy); ctx.fill(); for (let i = 0; i < 8; i++) R(gx + 6 + rnd() * 38, fy - 4 - rnd() * 14, 3, 2, '#fff0a0'); } R(x0 + 160, top + 30, 70, 50, '#5a3a1a'); for (let k = 0; k < 3; k++) R(x0 + 166 + k * 22, top + 36, 16, 12, '#ffd84a'); break;
    case 'waterway': for (const py of [top + 20, top + 60]) { R(x0, py, W0, 8, '#3a4a50'); R(x0, py, W0, 2, '#5a6a70'); } for (let k = 0; k < 3; k++) { const dx2 = x0 + 60 + k * 130; R(dx2, top + 28, 6, 30, 'rgba(90,160,168,0.5)'); } break;
    case 'abyss': ctx.strokeStyle = '#5a4a4a'; ctx.lineWidth = 2; for (let k = 0; k < 4; k++) { const cx3 = x0 + 50 + k * 100; ctx.beginPath(); ctx.moveTo(cx3, top - 16); for (let i = 0; i < 8; i++) ctx.lineTo(cx3 + (i % 2 ? 3 : -3), top - 16 + i * 8); ctx.stroke(); } ctx.lineWidth = 1; for (let k = 0; k < 5; k++) { const gx = x0 + rnd() * W0; ctx.fillStyle = 'rgba(200,40,40,0.35)'; ctx.fillRect(gx, fy - 2, 30 + rnd() * 40, 2); } for (let k = 0; k < 3; k++) skull(x0 + 40 + rnd() * (W0 - 80), fy - 3); break;
  }
}

// ------------------------------------------------------------------ the frame
export function render(c, S, scale) {
  ctx = c;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const Rm = S.R, A = AREAS[Rm.room.area], p = S.p;
  // camera
  const tx = Math.max(0, Math.min(Rm.W * TILE - VW, p.x + p.w / 2 - VW / 2 + p.face * 24));
  const ty = Math.max(0, Math.min(Rm.H * TILE - VH, p.y + p.h / 2 - VH / 2 - 10));
  if (S.cam.x == null) { S.cam.x = tx; S.cam.y = ty; }
  S.cam.x += (tx - S.cam.x) * 0.12; S.cam.y += (ty - S.cam.y) * 0.14;
  if (Math.abs(tx - S.cam.x) > VW) S.cam.x = tx;
  let cx = Math.round(S.cam.x), cy = Math.round(S.cam.y);
  if (S.shake > 0) { cx += Math.round((Math.random() - 0.5) * 6); cy += Math.round((Math.random() - 0.5) * 6); }
  sky(S, A, cx + Rm.room.x * VW, cy);
  ctx.save(); ctx.translate(-cx, -cy);
  // around the room: solid wall, so that a screen shake at a ceiling or wall never shows the sky behind it (drawn first and
  // reaching 1 px under the room, so no seam opens at fractional screen scales)
  { const W = Rm.W * TILE, H = Rm.H * TILE, m = 8, col = shade(A.brick, -0.35); if (!Rm.room.outside) R(-m, -m, W + 2 * m, m + 1, col); R(-m, H - 1, W + 2 * m, m + 1, col); R(-m, 0, m + 1, H, col); R(W - 1, 0, m + 1, H, col); }
  ctx.drawImage(roomLayer(Rm).cv, 0, 0);
  // seals and water
  if (S.sealed) for (let y = 0; y < Rm.H; y++) for (let x = 0; x < Rm.W; x++) if (Rm.tiles[y][x] === T.SEAL) { R(x * TILE, y * TILE, 16, 16, 'rgba(20,10,30,0.6)'); for (let k = 2; k < 16; k += 5) R(x * TILE + k, y * TILE, 2, 16, '#8a8a9a'); R(x * TILE, y * TILE + 2, 16, 2, '#6a6a7a'); }
  for (let y = 0; y < Rm.H; y++) for (let x = 0; x < Rm.W; x++) if (Rm.tiles[y][x] === T.DEEP) { const top = y === 0 || Rm.tiles[y - 1][x] !== T.DEEP; ctx.fillStyle = 'rgba(20,60,120,0.62)'; ctx.fillRect(x * TILE, y * TILE + (top ? 3 + Math.sin(S.time * 2 + x * 0.7) * 1.5 : 0), 16, top ? 13 : 16); if (top) R(x * TILE + ((S.time * 8 + x * 5) % 16), y * TILE + 3 + Math.sin(S.time * 2 + x * 0.7) * 1.5, 5, 1, '#9ad8ff'); else if ((x * 7 + y * 3 + Math.floor(S.time * 3)) % 23 === 0) R(x * TILE + 7, y * TILE + 8 - (S.time * 20 % 8), 2, 2, '#bfe8ff'); }
  for (let y = 0; y < Rm.H; y++) for (let x = 0; x < Rm.W; x++) if (Rm.tiles[y][x] === T.WATER) { ctx.fillStyle = 'rgba(60,120,140,0.45)'; ctx.fillRect(x * TILE, y * TILE + 6 + Math.sin(S.time * 2 + x * 0.7) * 1.5, 16, 12); R(x * TILE + ((S.time * 8 + x * 5) % 16), y * TILE + 6 + Math.sin(S.time * 2 + x * 0.7) * 1.5, 4, 1, '#9ad8e8'); }
  drawProps(S);
  drawDrops(S);
  for (const e of S.ents) { if (e.tier === 'elite' && e.bw) drawElite(S, e); else drawEnemy(S, e); if (!e.dead) drawStatus(S, e); }
  for (const e of S.ents) monsterLabel(e);
  if (!S.over || Math.floor(S.overT * 4) % 2 === 0 || S.overT > 1.5) drawHero(S, p);
  drawShots(S);
  drawFx(S);
  ctx.restore();
  // lighting: a soft vignette; darker in the catacombs
  const dark = A === AREAS.catacombs ? 0.55 : 0.32, px = p.x + p.w / 2 - cx, py = p.y + p.h / 2 - cy;
  const g = ctx.createRadialGradient(px, py, 40, px, py, 260); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,8,${dark})`); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  if (S.fade > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, S.fade * 4)})`; ctx.fillRect(0, 0, VW, VH); }
  hud(S);
}

function bar(x, y, w, h, k, col, back) { R(x - 1, y - 1, w + 2, h + 2, '#000000'); R(x, y, w, h, back); R(x, y, Math.max(0, Math.round(w * k)), h, col); R(x, y, Math.max(0, Math.round(w * k)), 1, 'rgba(255,255,255,0.4)'); }
function hud(S) {
  const p = S.p;
  // portrait frame
  R(4, 4, 24, 24, '#1a1428'); R(5, 5, 22, 22, '#2a2440'); ctx.strokeStyle = '#d8b060'; ctx.lineWidth = 1; ctx.strokeRect(4.5, 4.5, 23, 23);
  ctx.save(); ctx.beginPath(); ctx.rect(5, 5, 22, 22); ctx.clip(); ctx.translate(16, 6); ctx.scale(1.6, 1.6);
  R(-3, 3, 7, 7, HERO.skin); R(2, 5, 1, 2, '#3a1a3a'); R(-4, 1, 8, 3, HERO.hair); R(-5, 2, 3, 10, HERO.hair); R(-2, 10, 5, 2, HERO.trim); ctx.restore();
  ctx.font = 'bold 7px "Trebuchet MS", sans-serif'; ctx.textAlign = 'left';
  bar(32, 6, 90, 5, p.hp / p.mhp, p.hp / p.mhp < 0.3 ? '#ff5050' : '#e8304a', '#3a0a14');
  bar(32, 14, 60, 3, p.mp / p.mmp, '#4a8aff', '#0a1a3a');
  ctx.fillStyle = '#000'; ctx.fillText(`${Math.ceil(p.hp)}/${p.mhp}`, 127, 12); ctx.fillStyle = '#ffffff'; ctx.fillText(`${Math.ceil(p.hp)}/${p.mhp}`, 126, 11);
  heart(36, 23, 0.9, '#ff3a5a'); ctx.fillStyle = '#fff'; ctx.fillText(String(p.hearts), 42, 26);
  if (p.eq.sub) { R(60, 19, 12, 10, 'rgba(0,0,0,0.5)'); drawIcon(ctx, I.BASES[p.eq.sub.b].k ? p.eq.sub.b : p.eq.sub, 66, 24, 0.8); }
  ctx.fillStyle = '#d8b060'; ctx.fillText('Lv ' + p.lv + (p.points ? ' ✦' : ''), 76, 26);
  // what the hero is under right now: poison, a stopped clock, bat or mist form
  const zh = getLang() === 'zh', tags = [];
  if (p.poisoned > 0) tags.push([(zh ? '毒 ' : 'PSN ') + Math.ceil(p.poisoned), '#3a8a2a']);
  if (S.freeze > 0) tags.push([(zh ? '時停 ' : 'STOP ') + Math.ceil(S.freeze), '#3a6aa8']);
  if (p.bat) tags.push([zh ? '蝙蝠' : 'BAT', '#6a3aa8']);
  if (p.mist) tags.push([zh ? '霧化' : 'MIST', '#5a7088']);
  stTags(tags, 4, 31, 'left');
  if (S.world === 'rev') { ctx.textAlign = 'right'; ctx.fillStyle = '#c8a0ff'; ctx.fillText(getLang() === 'zh' ? '逆轉城' : 'REVERSED', VW - 6, 21); ctx.textAlign = 'left'; }
  ctx.textAlign = 'right'; ctx.fillStyle = '#ffd76a'; ctx.fillText(p.gold + ' G', VW - 6, 11);
  // boss bar
  const b = S.boss;
  if (b && S.sealed && !b.dead) {
    const name = L(BOSSES[b.kind]);
    bar(VW / 2 - 100, VH - 12, 200, 5, b.hp / b.mhp, '#b040e0', '#1a0a20');
    ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText(name, VW / 2 + 1, VH - 15); ctx.fillStyle = '#f0d8ff'; ctx.fillText(name, VW / 2, VH - 16);
    stTags(enemyTags(b, zh), VW / 2 + 102, VH - 23, 'left');
  }
}
// the statuses on an enemy, short and coloured
function enemyTags(e, zh) {
  const t = [];
  if (e.pois) t.push([zh ? '毒' : 'PSN', '#3a8a2a']); if (e.bleed) t.push([zh ? '流血' : 'BLD', '#a8182a']);
  if (e.stun > 0) t.push([zh ? '麻' : 'PAR', '#a8901a']); if (e.frozen > 0) t.push([zh ? '凍' : 'FRZ', '#3a8ab8']); else if (e.slow > 0) t.push([zh ? '慢' : 'SLW', '#3a6aa8']);
  return t;
}
// small coloured tags in a row from (x, y)
function stTags(tags, x, y, align) {
  ctx.font = 'bold 7px "Trebuchet MS", sans-serif'; ctx.textAlign = 'left';
  for (const [text, col] of tags) {
    const w = Math.ceil(ctx.measureText(text).width) + 4;
    R(x, y, w, 9, '#000000'); R(x + 1, y + 1, w - 2, 7, col); ctx.fillStyle = '#ffffff'; ctx.fillText(text, x + 2, y + 7); x += w + 2;
  }
}

// ------------------------------------------------------------------ the castle map (for the map screen)
export function drawMap(c, S, w, h, opts = {}) {
  const prev = ctx; ctx = c;
  const vis = S.flags.visited, world = S.world || 'normal', echo = S.p.relics.echo;
  const seenRoom = (r) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (vis[x + ',' + y]) return true; return false; };
  const shown = ROOMS.filter((r) => (r.world || 'normal') === world && (opts.all || echo || seenRoom(r) || r === S.R.room));
  const minX = Math.min(...shown.map((r) => r.x)) - 1, maxX = Math.max(...shown.map((r) => r.x + r.w)) + 1, minY = Math.min(...shown.map((r) => r.y)) - 1, maxY = Math.max(...shown.map((r) => r.y + r.h)) + 1;
  const cs = Math.max(2, Math.min(18, Math.floor(Math.min((w - 20) / (maxX - minX), (h - 20) / (maxY - minY))))), ox = Math.floor((w - cs * (maxX - minX)) / 2), oy = Math.floor((h - cs * (maxY - minY)) / 2);
  ctx.clearRect(0, 0, w, h);
  const cell = (x, y) => [ox + (x - minX) * cs, oy + (y - minY) * cs];
  for (const r of shown) {
    const any = seenRoom(r);
    const [x, y] = cell(r.x, r.y);
    ctx.fillStyle = r.special === 'save' ? '#c82a3a' : r.special === 'shop' ? '#c8a02a' : r.special === 'warp' ? '#2ab8c8' : r.boss ? (S.flags.boss[r.boss] ? '#5a3a7a' : '#8a3ac8') : '#2a50a8';
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) { const [a, b2] = cell(xx, yy); ctx.globalAlpha = vis[xx + ',' + yy] || opts.all ? 1 : 0.3; ctx.fillRect(a + 1, b2 + 1, cs - 1, cs - 1); }
    ctx.globalAlpha = any || opts.all ? 1 : 0.4; ctx.strokeStyle = '#e8ecf4'; ctx.lineWidth = cs >= 8 ? 2 : 1; ctx.strokeRect(x + 1, y + 1, r.w * cs - 1, r.h * cs - 1); ctx.globalAlpha = 1;
    if (cs < 6) continue;
    const Rm = getRoom(r.id);
    ctx.fillStyle = '#0a0c18';
    for (const e of Rm.exits) {
      if (e.side === 'R') { const [a, b2] = cell(r.x + r.w, r.y + e.i); ctx.fillRect(a - 2, b2 + cs * 0.35, 4, cs * 0.3); }
      if (e.side === 'D') { const [a, b2] = cell(r.x + e.i, r.y + r.h); ctx.fillRect(a + cs * 0.35, b2 - 2, cs * 0.3, 4); }
    }
    if ((r.item || r.relic) && !S.flags.taken[r.id] && (any || echo)) { const [a, b2] = cell(r.x + r.w - 1, r.y + r.h - 1); ctx.fillStyle = '#ffe070'; ctx.fillRect(a + cs / 2 - 2, b2 + cs / 2 - 2, 4, 4); }
  }
  const pc = S.p, wr = S.R.room, wx = wr.x + (pc.x + pc.w / 2) / VW, wy = wr.y + (pc.y + pc.h / 2) / VH;
  const [mx, my] = [ox + (wx - minX) * cs, oy + (wy - minY) * cs];
  if (Math.floor(Date.now() / 300) % 2) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx, my, Math.max(3, cs * 0.22), 0, 7); ctx.fill(); }
  ctx = prev;
}
