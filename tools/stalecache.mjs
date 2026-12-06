// The stale-cache upgrade, for real: a local server with GitHub Pages' caching (everything but the page cached for 10
// minutes, the page itself revalidated), a persistent Chrome profile, a visit on the old version, then a deploy and a
// normal (not hard) reload. The new version must boot, fetch every sprite sheet by its hashed URL, and draw the monsters
// from them. With a URL instead of revisions it checks the live site after a visit (the profile keeps the cache).
//   node tools/stalecache.mjs <old-rev> [new-rev|.]     (. = the working tree)
//   node tools/stalecache.mjs --live <url>
// Adapted from Longmen Turns.
import { createRequire } from 'module';
import { execSync } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
const require = createRequire(process.env.PUPPETEER_FROM || 'C:/WulinBricks/package.json');
const puppeteer = require('puppeteer-core');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'msc-stale-'));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', userDataDir: path.join(tmp, 'profile'), args: ['--mute-audio'] });
// a visit: wait for the game, then report how the sprite sheets were fetched and whether the flying book draws from its sheet
async function visit(url) {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|hub\.js|save\.js|404/.test(m.text())) errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  let ok = true; try { await page.waitForFunction(() => window.__msc, { timeout: 20000 }); } catch (e) { ok = false; }
  await new Promise((r) => setTimeout(r, 1500));
  const info = ok ? await page.evaluate(async () => {
    const sheets = performance.getEntriesByType('resource').filter((e) => e.name.includes('/assets/sprites/'));
    let book = -1;
    try {
      const SP = await import('./js/sprites.js'); if (SP.loadSprites) await SP.loadSprites();
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
      if (SP.drawFrame && SP.hasSprite && SP.hasSprite('m_book')) { SP.drawFrame(x, 'm_book', 'idle', 0, 32, 48, {}); const d = x.getImageData(0, 0, 64, 64).data; book = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 100) book++; }
    } catch (e) { book = -2; }
    return { sheets: sheets.length, hashed: sheets.filter((e) => /\?h=/.test(e.name)).length, fromCache: sheets.filter((e) => e.transferSize === 0).length, book, ver: document.querySelector('.ver')?.textContent };
  }) : null;
  const guard = await page.evaluate(() => !!document.getElementById('bootfail'));
  await page.close();
  return { ok, guard, ...info, errors: errors.slice(0, 3) };
}
let fail = false;
if (process.argv[2] === '--live') {
  const url = process.argv[3] || 'https://ywchen0711.github.io/moonshadow-castle/';
  const a = await visit(url); console.log('live first visit ', JSON.stringify(a));
  const b2 = await visit(url); console.log('live second visit', JSON.stringify(b2));
  fail = !a.ok || !b2.ok || b2.guard || b2.hashed !== b2.sheets || b2.book < 80 || b2.errors.length;
} else {
  const [oldRev, newRev = '.'] = process.argv.slice(2);
  const tree = (rev) => { if (rev === '.') return ROOT; const d = path.join(tmp, rev); fs.mkdirSync(d); execSync('git archive ' + rev + ' | tar -x -C "' + d.split(path.sep).join('/') + '"', { cwd: ROOT, shell: 'bash' }); return d; };
  const OLD = tree(oldRev), NEW = tree(newRev);
  let root = OLD;
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), f = path.join(root, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    const ext = path.extname(f);
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'max-age=600' });
    res.end(fs.readFileSync(f));
  }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const a = await visit(base); console.log('old', oldRev, JSON.stringify(a));
  root = NEW;   // the deploy; the browser still holds the old files for 10 minutes
  const b2 = await visit(base); console.log('new', newRev, JSON.stringify(b2));
  server.close();
  fail = !b2.ok || b2.guard || b2.hashed !== b2.sheets || b2.book < 80 || b2.errors.length;
}
await browser.close();
console.log(fail ? 'FAIL' : 'ok: the new version runs on a warm cache, every sheet by its hashed URL');
process.exit(fail ? 1 : 0);
