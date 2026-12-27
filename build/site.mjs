import { compileRig, fieldKits, compileHardware } from './geometry.mjs';
import { build, transform } from 'esbuild';
import { checkRaidModels } from './raidModels.mjs';
import { slots } from '../src/resources/catalog.js';
import { defaultLineup } from '../src/formation.js';
import { createHash } from 'node:crypto';
import { probeCount, probeBytes } from '../src/resources/probes.js';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dirname, basename, relative, join, sep } from 'node:path';
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';

// One source graph, two deliveries. HTTP resources have stable content URLs.
// The portable build has no external dependencies, including on file://.
export async function buildSite({ out, template, common, css, files }) {
  const saved = new Set();
  const manifest = join(out, 'site.json');
  const previous = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : [];
  function emit(path, data) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
    saved.add(relative(out, path).split(sep).join('/'));
    if (/\.(css|txt|js)$/.test(path) && data.length > 840) {
      const gzip = gzipSync(data, { level: 9 });
      if (gzip.length < data.length * 0.92) writeFileSync(path + '.gzip', gzip);
    }
  }
  function resource(name, ext, data) {
    const digest = createHash('sha256').update(data).digest('hex').slice(0, 20);
    const file = '/assets/' + name + '-' + digest + '.' + ext;
    emit(out + file, data);
    return file;
  }
  // The artist exports one RGBM strip. Load only the active scene's slice.
  const probes = {
    name: 'probe-strip',
    setup(b) {
      b.onLoad({ filter: /[/\\]light\.rgbm\.gz$/ }, ({ path }) => {
        const strip = gunzipSync(readFileSync(path));
        if (strip.length !== probeBytes * probeCount) throw Error('Unexpected light probe dimensions');
        const layers = Array.from({ length: probeCount }, (_, i) => {
          const raw = strip.subarray(i * probeBytes, (i + 1) * probeBytes);
          return resource('light' + i, 'gz', gzipSync(raw, { level: 9 }));
        });
        return { contents: 'export default ' + JSON.stringify(layers), loader: 'js' };
      });
    }
  };
  await checkRaidModels();
  const meshes = { hardware: resource('hardware', 'mesh', await compileHardware()) };
  for (const kit of fieldKits) meshes[kit] = resource(kit, 'mesh', await compileRig(kit));
  const graph = {
    ...common,
    entryNames: 'assets/[name]-[hash]',
    chunkNames: 'assets/[name]-[hash]',
    assetNames: 'assets/[name]-[hash]',
    publicPath: '/',
    outdir: out,
    metafile: true,
    loader: { ...common.loader, '.mp3': 'file', '.png': 'file', '.webp': 'file', '.gz': 'file' }
  };
  const worker = await build({ ...graph, entryPoints: ['src/resources/decode.worker.js'] });
  const workerURL = '/assets/' + basename(worker.outputFiles[0].path);
  // Give the loader the exact same-origin URL so it can retry a failed
  // module request under a fresh identity without reloading the hangar.
  const engine = await build({ ...common, entryPoints: ['@dimforge/rapier3d-compat'] });
  const engineURL = resource('rapier', 'js', engine.outputFiles[0].contents);
  const app = await build({
    ...graph,
    plugins: [...common.plugins, probes],
    splitting: true,
    define: {
      ...common.define,
      __STREAM__: 'true',
      __PHYSICS_URL__: JSON.stringify(engineURL),
      __FIELD_RIGS__: JSON.stringify(meshes),
      __ASSET_WORKER__: JSON.stringify(workerURL)
    }
  });
  for (const file of [...worker.outputFiles, ...app.outputFiles]) emit(file.path, file.contents);
  const preload = new Set(),
    outputs = app.metafile.outputs;
  const [entry] = Object.keys(outputs).filter((k) => outputs[k].entryPoint === 'src/main.js');
  function dependencies(key) {
    for (const { kind, path } of outputs[key].imports) {
      if (kind !== 'import-statement' || !outputs[path] || preload.has(path)) continue;
      preload.add(path);
      dependencies(path);
    }
  }
  dependencies(entry);
  const fonts = Object.entries(files)
    .map(([name, path]) => {
      const k = name.lastIndexOf('-'),
        url = resource(name, 'woff2', readFileSync(path));
      return (
        '@font-face{font-family:' +
        name.slice(0, k) +
        ';font-weight:' +
        name.slice(k + 1) +
        ';font-display:swap;src:url(' +
        url +
        ') format("woff2")}'
      );
    })
    .join('\n');
  const maps = [0, 1, 2, 3]
    .map((i) => {
      const path = 'assets/map' + i + '.jpg';
      return existsSync(path) ? '--map' + i + ':url(' + resource('map' + i, 'jpg', readFileSync(path)) + ');' : '';
    })
    .join('');
  const styles = await transform(fonts + ':root{' + maps + '}' + css, { loader: 'css', minify: true });
  const theme = resource('hangar', 'css', styles.code);
  const url = (k) => '/assets/' + basename(k);
  const scripts = [entry, ...preload].map((k) => '<link rel="modulepreload" href="' + url(k) + '">').join('');
  // These downloads are shared by every possible hangar. Leave pilot-specific
  // files to the saved loadout resolver and let script execution take priority.
  const shared = [...saved].filter((path) =>
    /^assets\/(dock\.glb|arsenal\.glb|salvage\.glb|coating\.rgba|light0)-/.test(path)
  );
  const links =
    scripts +
    shared
      .map((path) => '<link rel="preload" as="fetch" crossorigin fetchpriority="low" href="/' + path + '">')
      .join('');
  // The small boot script also handles interrupted transfers before the game can
  // report an error. A failed load never clears local saves.
  const choices = slots.map(({ model, ...unit }) => ({ ...unit, url: meshes[model] }));
  const boot = await build({
    ...common,
    entryPoints: ['build/boot.js'],
    external: ['/assets/*'],
    define: {
      __GAME__: JSON.stringify(url(entry)),
      __HANGAR__: JSON.stringify(choices),
      __START_SLOT__: String(defaultLineup.slot)
    }
  });
  const init = resource('boot', 'js', boot.outputFiles[0].contents);
  const head =
    '<link rel="stylesheet" href="' +
    theme +
    '"><script type="module" fetchpriority="high" src="' +
    init +
    '"></script>';
  const page = template
    .replace('img-src data:', "img-src 'self' data:")
    .replace('font-src data:', "font-src 'self' data:")
    .replace("style-src 'unsafe-inline'", "style-src 'self' 'unsafe-inline'")
    .replace("script-src 'unsafe-inline'", "script-src 'self'")
    .replace('worker-src blob:', "worker-src 'self' blob:")
    .replace('media-src blob:', "media-src 'self' blob:")
    .replace('<style>/*STYLE*/</style>', head + links)
    .replace('<script>/*CODE*/</script>', '')
    .replace('LOCAL / PVE', 'FRAME CLASH');
  writeFileSync(out + '/index.html', page);
  // Publish only this build's files, even in a directory used for multiple builds.
  writeFileSync(manifest, JSON.stringify([...saved].sort()));
  // Do not touch portable HTML or unrelated files in an existing output folder.
  for (const file of previous) {
    if (saved.has(file) || !/^assets\/[-.a-zA-Z0-9_]+-[A-Za-z0-9_]{8,64}\.[a-z0-9]+$/.test(file)) continue;
    rmSync(join(out, file), { force: true });
    rmSync(join(out, file + '.gzip'), { force: true });
  }
  console.log(
    'Web shell',
    Buffer.byteLength(page),
    'bytes /',
    saved.size,
    'resources,',
    preload.size + 1,
    'startup modules'
  );
}
