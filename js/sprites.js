// Boss sprite sheets from the open art packs (built by tools/build_sprites.py into assets/sprites and js/spritedata.js;
// credits in assets/art/CREDITS.md): loading, picking animation frames, and drawing a frame at a whole-pixel scale,
// optionally washed with a colour (the white hit flash, the red of a boss's second phase). Adapted from Moonshadow Castle II.
import { SPRITES } from './spritedata.js';

const imgs = {};
export const hasSprite = (key) => !!(key && imgs[key]);
// every sheet once; a sheet that fails is tried again once, then reported (its monster falls back to its code drawing)
let loading = null;
export function loadSprites() {
  if (typeof Image === 'undefined') return Promise.resolve();
  return loading || (loading = Promise.all(Object.entries(SPRITES).map(([k, s]) => new Promise((res) => {
    const get = (src, again) => { const im = new Image(); im.onload = () => { imgs[k] = im; res(); }; im.onerror = () => { if (again) get(src + (src.includes('?') ? '&' : '?') + 'retry=' + Date.now(), false); else { console.error('sprite sheet failed to load:', s.src); res(); } }; im.src = src; };
    get(s.src, true);
  }))));
}
export const spritesLoaded = () => Object.keys(imgs).length;
// the animation to use: the wanted one, or the closest the sheet has
const FALLBACK = { walk: ['idle'], idle: ['walk'], attack: ['idle', 'walk'], attack2: ['attack', 'idle', 'walk'], hurt: ['idle', 'walk'], death: [], jump: ['walk', 'idle'], vanish: ['idle'] };
export function anim(key, want) {
  const A = SPRITES[key].anims;
  if (A[want]) return want;
  for (const f of FALLBACK[want] || []) if (A[f]) return f;
  return A.idle ? 'idle' : Object.keys(A)[0];
}
export const animOf = (key, name) => SPRITES[key].anims[anim(key, name)];
export function frameIndex(A, t) {
  const i = Math.floor(Math.max(0, t) * A.fps);
  return A.loop ? i % A.n : Math.min(A.n - 1, i);
}
// one scratch canvas for washing a frame with a colour (canvas filters are not everywhere)
let wash = null;
function washed(im, A, i, col, k) {
  if (typeof document === 'undefined') return null;
  if (!wash) wash = document.createElement('canvas');
  if (wash.width < A.w || wash.height < A.h) { wash.width = Math.max(wash.width, A.w); wash.height = Math.max(wash.height, A.h); }
  const x = wash.getContext('2d');
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, A.w, A.h);
  x.drawImage(im, i * A.w, A.y, A.w, A.h, 0, 0, A.w, A.h);
  x.globalCompositeOperation = 'source-atop'; x.globalAlpha = k; x.fillStyle = col; x.fillRect(0, 0, A.w, A.h);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  return wash;
}
// draw frame i of an animation with its feet at (x, y). scale is a whole number (or 1/2, 1/3 for small previews);
// face 1 = right, -1 = left; wash = [colour, strength 0..1]
export function drawFrame(ctx, key, name, i, x, y, { face = 1, scale = 1, alpha = 1, wash: w = null } = {}) {
  const S = SPRITES[key]; if (!S || !imgs[key]) return false;
  const A = S.anims[anim(key, name)]; i = Math.max(0, Math.min(A.n - 1, i | 0));
  const ay = Array.isArray(A.ay) ? A.ay[i] : A.ay, flip = (S.left ? -1 : 1) * face;
  ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(flip * scale, scale);
  if (alpha !== 1) ctx.globalAlpha *= alpha;
  const src = w && w[1] > 0.01 ? washed(imgs[key], A, i, w[0], w[1]) : null;
  if (src) ctx.drawImage(src, 0, 0, A.w, A.h, -Math.round(A.ax), -ay, A.w, A.h);
  else ctx.drawImage(imgs[key], i * A.w, A.y, A.w, A.h, -Math.round(A.ax), -ay, A.w, A.h);
  ctx.restore();
  return true;
}
export const animTime = (key, name) => { const A = animOf(key, name); return A.n / A.fps; };
export { SPRITES };
