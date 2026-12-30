import { contactBake } from './build/occlusion.mjs';
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import { buildSite } from './build/site.mjs';
import { staticTranscoder } from './basis-static.mjs';
const debug = process.argv.includes('--debug');
const fixture = process.argv.includes('--qa-site');
const out = process.env.OUT_DIR || 'dist';
if (fixture && out === 'dist') throw Error('Use a temporary OUT_DIR for the instrumented web build');
// Production defaults to same-origin. Browser tests substitute ephemeral loopback ports.
function httpOrigin(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value)
    throw Error('Expected an HTTP(S) origin without a trailing slash');
  return url.origin;
}
const split = !!(process.env.STATIC_ORIGIN && process.env.PUBLIC_ORIGIN);
const hangar = split ? httpOrigin(process.env.STATIC_ORIGIN) : debug ? 'http://hangar.invalid' : '';
const arena = split ? httpOrigin(process.env.PUBLIC_ORIGIN) : debug ? 'http://arena.invalid' : '';
const common = {
  entryPoints: ['src/main.js'],
  target: 'es2022',
  bundle: true,
  write: false,
  minify: !(debug || fixture),
  legalComments: 'none',
  format: 'esm',
  define: {
    __TEST__: String(debug || fixture),
    __STREAM__: 'false',
    __FIELD_RIGS__: 'null',
    __ASSET_WORKER__: 'null',
    __HANGAR_ORIGIN__: JSON.stringify(hangar),
    __ARENA_ORIGIN__: JSON.stringify(arena)
  },
  plugins: [
    contactBake,
    {
      name: 'inline-draco',
      setup(b) {
        b.onLoad({ filter: /(draco_wasm_wrapper|basis_transcoder)[.]js$/ }, ({ path }) => {
          const source = fs.readFileSync(path, 'utf8');
          return {
            contents: path.endsWith('basis_transcoder.js') ? staticTranscoder(source) : source,
            loader: 'text'
          };
        });
      }
    }
  ],
  loader: {
    '.mp3': 'binary',
    '.png': 'dataurl',
    '.webp': 'dataurl',
    '.wasm': 'binary',
    '.glb': 'binary',
    '.gz': 'binary'
  }
};
let html = fs.readFileSync('src/index.html', 'utf8');
if (arena) html = html.replace("connect-src 'self'", "connect-src 'self' " + arena);
let fonts = '',
  lics = [],
  files = {};
for (const [family, weight] of [
  ['oxanium', 700],
  ['barlow-condensed', 600],
  ['barlow-condensed', 700]
]) {
  const f = 'node_modules/@fontsource/' + family;
  fonts +=
    '@font-face{font-family:' +
    family +
    ';font-weight:' +
    weight +
    ';font-display:swap;src:url(data:font/woff2;base64,' +
    fs.readFileSync(f + '/files/' + family + '-latin-' + weight + '-normal.woff2').toString('base64') +
    ') format("woff2")}';
  files[family + '-' + weight] = f + '/files/' + family + '-latin-' + weight + '-normal.woff2';
  const license = fs.readFileSync(f + '/LICENSE', 'utf8');
  if (!lics.includes(license)) lics.push(license);
}
lics.push(
  'fflate\n' + fs.readFileSync('node_modules/fflate/LICENSE', 'utf8'),
  'Meshoptimizer\n' + fs.readFileSync('node_modules/meshoptimizer/LICENSE.md', 'utf8'),
  'KTX-Parse\n' + fs.readFileSync('node_modules/ktx-parse/LICENSE', 'utf8'),
  'Zstddec\n' + fs.readFileSync('node_modules/zstddec/LICENSE', 'utf8'),
  'Draco — Google Inc.\nBasis Universal — Binomial LLC (Embind call dispatch adapted to run without eval)\n' +
    fs.readFileSync('draco-license.txt', 'utf8')
);
lics.push('Rapier 3D - Dimforge\n' + fs.readFileSync('node_modules/@dimforge/rapier3d-compat/LICENSE', 'utf8'));
lics.unshift('Three.js\n' + fs.readFileSync('node_modules/three/LICENSE', 'utf8'));
fonts +=
  ':root{' +
  [0, 1, 2, 3]
    .map((i) => {
      const path = 'assets/map' + i + '.jpg';
      return fs.existsSync(path)
        ? '--map' + i + ':url(data:image/jpeg;base64,' + fs.readFileSync(path).toString('base64') + ');'
        : '';
    })
    .join('') +
  '}';
// Preserve cascade order from one CSS entry for both distribution formats.
const skin = await esbuild.build({
  entryPoints: ['src/style.css'],
  bundle: true,
  write: false,
  legalComments: 'none'
});
const css = skin.outputFiles[0].text;
const template = html.replace('<!--LICENSE-->', () => '<!--\n' + lics.join('\n\n').replaceAll('--', '—') + '\n-->');
if (!debug) fs.mkdirSync(out, { recursive: true });
if (!fixture && !process.argv.includes('--web-only')) {
  // Inline builds use a classic script. Node-only raid fallback must also parse in debug.
  const result = await esbuild.build({ ...common, define: { ...common.define, 'import.meta.url': 'document.baseURI' } });
  html = template
    .replace('/*STYLE*/', () => fonts + '\n' + css)
    .replace('/*CODE*/', () =>
      (
        '(async()=>{\n' +
        result.outputFiles[0].text +
        '\n})().catch(e=>{console.error(e);const el=document.getElementById("loading");if(el)el.textContent="游戏初始化失败。请启用 WebAssembly 和 WebGL 2，刷新后重试。"});'
      ).replaceAll('</script', '<\\/script')
    );
  fs.writeFileSync(debug ? 'test.html' : out + '/机动对战 · 离线PvE.html', html);
  console.log('Built', debug ? 'test' : 'release', Math.round(html.length / 1024) + ' KB');
}
if (!debug && !process.argv.includes('--offline-only')) await buildSite({ out, template, common, css, files });
