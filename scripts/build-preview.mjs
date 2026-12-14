// Builds a self-contained web preview (preview/) from the Expo web export (dist/).
// The preview can be served from ANY folder (not only the site root), which is
// what a shareable preview link needs. It does not change the app itself.
//
//   EXPO_OFFLINE=1 CI=1 npx expo export --platform web && node scripts/build-preview.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = path.join(root, 'dist');
const out = path.join(root, 'preview');
if (!fs.existsSync(path.join(src, 'index.html'))) {
  console.error('dist/ not found: run the web export first.');
  process.exit(1);
}
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });
fs.rmSync(path.join(out, 'metadata.json'), { force: true });

// 0) The preview host reserves names that start with "_", so "_expo" becomes
//    "app" and every "_name.js" bundle becomes "z_name.js".
fs.renameSync(path.join(out, '_expo'), path.join(out, 'app'));
const jsDir = path.join(out, 'app/static/js/web');
const renamed = [];
for (const name of fs.readdirSync(jsDir)) {
  if (name.startsWith('_')) {
    fs.renameSync(path.join(jsDir, name), path.join(jsDir, 'z' + name));
    renamed.push(name);
  }
}
const fixNames = (text) =>
  renamed.reduce((t, name) => t.replaceAll('/js/web/' + name, '/js/web/z' + name), text);

// 1) JS bundles: absolute "/_expo/..." and "/assets/..." become base-relative.
let rewrites = 0;
for (const name of fs.readdirSync(jsDir)) {
  if (!name.endsWith('.js')) continue;
  const file = path.join(jsDir, name);
  const before = fs.readFileSync(file, 'utf8');
  const after = fixNames(before)
    .replaceAll('"/_expo/static/', 'window.__AW_BASE+"app/static/')
    .replaceAll('"/assets/', 'window.__AW_BASE+"assets/');
  if (after !== before) {
    rewrites++;
    fs.writeFileSync(file, after);
  }
}

// 2) index.html: relative script paths, plus a tiny boot script (placed AFTER the
//    deferred bundle tags so their relative URLs resolve first) that records the
//    folder the preview is served from and starts the router at "/".
const boot = `<script>(function(){
  var href = location.href.replace(/[?#].*$/, '');
  window.__AW_BASE = href.replace(/[^/]*$/, '');
  try { history.replaceState(history.state, '', '/' + location.search); } catch (e) {}
})();</script>`;
// On a wide screen, show the app at phone width in the middle instead of stretched.
const phoneFrameCss = `      html, body { background: #050605; }
      @media (min-width: 600px) {
        #root { max-width: 430px; margin: 0 auto; border-left: 1px solid #292E2B; border-right: 1px solid #292E2B; }
      }`;
let html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
html = fixNames(html)
  .replaceAll('src="/_expo/', 'src="./app/')
  .replace('href="/favicon.ico"', 'href="./favicon.ico"')
  .replace('<title>ALLWARD</title>', '<title>ALLWARD preview</title>\n    <meta name="theme-color" content="#090B0A" />')
  .replace('</style>', phoneFrameCss + '\n    </style>')
  .replace('</body>', boot + '\n</body>');
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log(`preview/ ready (${rewrites} bundle files rewritten).`);
