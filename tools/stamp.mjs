// Versions every module and the stylesheet by content hash, so a deploy can never mix fresh and cached files: GitHub
// Pages lets browsers cache files for 10 minutes, and ES module imports (./render.js) carry no version of their own. A
// returning player could otherwise get a new js/spritedata.js with an old cached sprite sheet, or the reverse, and see
// monsters cut from the wrong sheet. (The sprite sheets themselves are versioned by tools/build_sprites.py, which puts
// each PNG's hash in its URL in js/spritedata.js.)
// Writes, between the <!-- stamp --> markers of index.html, an import map sending each js/*.js to js/*.js?v=<hash>, the
// stylesheet and the entry <script> with their hashes, and a guard that shows a reload message instead of a blank page if
// the code fails to load. Adapted from Longmen Turns. Run before every commit that touches code or art:
//   node tools/stamp.mjs            (--check: exit 1 if stale)
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hash = (f) => crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex').slice(0, 10);
const GUARD = `<script>
// shown only if the code fails to load (window.__booted is set by js/main.js once it runs)
(function () {
  function fail(why) {
    if (window.__booted || document.getElementById('bootfail')) return;
    var d = document.createElement('div'); d.id = 'bootfail';
    d.style.cssText = 'position:fixed;inset:0;z-index:99;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#0a0612;color:#f0e8ff;font:16px sans-serif;text-align:center;padding:16px';
    d.innerHTML = '<div>載入失敗，可能是瀏覽器還留著舊版的檔案。<br>Loading failed (an old cached copy?).</div><button style="font:inherit;padding:8px 18px;border-radius:6px;border:2px solid #d8b060;background:#2a1a40;color:#f0e8ff">重新載入 Reload</button><div style="font-size:12px;opacity:.6"></div>';
    d.querySelector('div:last-child').textContent = String(why || '').slice(0, 160);
    d.querySelector('button').onclick = function () { location.reload(); };
    (document.body || document.documentElement).appendChild(d);
  }
  // only the game's own files count (not the lobby's hub.js or save.js, nor images: sheets retry and report themselves)
  addEventListener('error', function (e) { var t = e.target, src = t && (t.src || t.href); if (window.__booted) return; if (src && src.indexOf('/js/') < 0 && src.indexOf('style.css') < 0) return; if (t && t.tagName === 'IMG') return; fail(e.message || src || 'error'); }, true);
  addEventListener('unhandledrejection', function (e) { if (!window.__booted) fail(e.reason && e.reason.message); });
})();
</script>`;
function block() {
  const js = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).sort();
  const imports = Object.fromEntries(js.map((f) => ['./js/' + f, './js/' + f + '?v=' + hash('js/' + f)]));
  return ['<!-- stamp:begin (tools/stamp.mjs writes this block; do not edit by hand) -->',
    '<link rel="stylesheet" href="style.css?v=' + hash('style.css') + '">',
    '<script type="importmap">' + JSON.stringify({ imports }) + '</script>', GUARD,
    '<script type="module" src="' + imports['./js/main.js'] + '"></script>', '<!-- stamp:end -->'].join('\n');
}
const RE = /<!-- stamp:begin[\s\S]*?<!-- stamp:end -->/;
export function stamped() { const s = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); const m = s.match(RE); return !!m && m[0] === block(); }
if (process.argv[1] && process.argv[1].endsWith('stamp.mjs')) {
  if (process.argv.includes('--check')) { const ok = stamped(); console.log(ok ? 'stamp ok' : 'STALE: index.html (run node tools/stamp.mjs)'); process.exit(ok ? 0 : 1); }
  const f = path.join(ROOT, 'index.html'); let s = fs.readFileSync(f, 'utf8');
  if (!RE.test(s)) throw new Error('index.html: no <!-- stamp:begin --> ... <!-- stamp:end --> markers');
  fs.writeFileSync(f, s.replace(RE, block())); console.log('stamped index.html');
}
