import { readFileSync } from 'node:fs';
import { readFile, writeFile, mkdir, cp, copyFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { build } from 'vite';
import { ROOT, fileDigests, sourceRevision } from './files.mjs';
import { read, output, baseFor } from './targets.mjs';
import { checkApp } from './application-check.mjs';

const serialize = (data) => JSON.stringify(data, null, 2) + '\n';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

function identityFor(app, revision, base) {
  const epoch = execFileSync('git', ['show', '-s', '--format=%ct', revision], { cwd: ROOT, encoding: 'utf8' });
  const updated = new Date(Number(epoch) * 1000).toISOString().slice(0, 10);
  return { schema: 2, id: app.id, version: app.pkg.version, revision, base, updated };
}

function launchScript(app) {
  const code = readFileSync(join(ROOT, 'scripts/launch.js'), 'utf8');
  return `<script data-app="${app.id}" data-title="${app.title}">${code}</script>`;
}

// Keep charset and the initial mobile viewport ahead of inline scripts.
function headScripts(html, scripts) {
  return html.replace(/<head>(?:\s*<meta (?:charset|name="viewport")[^>]*>)*/i, head => head + scripts);
}

export function viteOptions(app, base) {
  return {
    root: app.dir,
    base,
    appType: 'mpa',
    logLevel: 'warn',
    configFile: app.id === 'utopia' ? join(app.dir, 'vite.config.ts') : false,
    server: { fs: { allow: [ROOT] } },
    plugins: [{
      name: 'carrick-launch',
      apply: 'serve',
      transformIndexHtml: html => headScripts(html, launchScript(app)),
    }],
  };
}

async function buildFiles(app, base, outDir) {
  if (app.format === 'static') {
    // The original unbundled module graphs include workers, query strings and data files.
    await cp(join(app.dir, 'dist'), outDir, { recursive: true });
    if (app.id === 'reality') await copyFile(join(app.dir, 'DATA.md'), join(outDir, 'DATA.md'));
    await copyFile(join(app.dir, 'cover.webp'), join(outDir, 'cover.webp'));
    await copyFile(join(app.dir, 'icon.svg'), join(outDir, 'icon.svg'));
  } else {
    const options = viteOptions(app, base);
    // Keep the public class exports for the games' isolated mechanics/renderer fixtures.
    const rollupOptions =
      app.format === 'canvas'
        ? {
            input: { page: join(app.dir, 'index.html'), entry: join(app.dir, 'src/index.ts') },
            preserveEntrySignatures: 'strict',
            output: {
              // Direct use of the exported classes resolves optional artwork beside
              // import.meta.url. Keep eager modules at the release root with entry.js.
              chunkFileNames: (chunk) => (chunk.isDynamicEntry ? 'chunks/[name]-[hash].js' : '[name]-[hash].js'),
              entryFileNames: (chunk) => (chunk.name === 'entry' ? 'entry.js' : 'assets/[name]-[hash].js'),
            },
          }
        : {};
    await build({ ...options, build: { outDir, emptyOutDir: true, target: 'es2022', rollupOptions } });
  }

  const manifest =
    app.id === 'portal'
      ? read(join(outDir, 'app.webmanifest'))
      : {
          id: app.prefix,
          start_url: app.prefix,
          scope: app.prefix,
          display: 'standalone',
          name: app.title,
          short_name: app.title,
          icons: [{ src: 'icon.svg', type: 'image/svg+xml', sizes: 'any' }],
        };
  for (const icon of manifest.icons) icon.src = base + icon.src.replace(/^\//, '');
  await writeFile(join(outDir, 'app.webmanifest'), serialize(manifest));
  const fallback = await readFile(join(ROOT, 'scripts/page-failure.js'), 'utf8');
  for (const page of app.id === 'reality' ? ['index.html', 'singapore.html', 'bantian.html', 'milestones.html'] : ['index.html']) {
    const path = join(outDir, page);
    let html = await readFile(path, 'utf8');
    if (!html.includes(`<title>${app.title}</title>`)) throw Error(`Unexpected title in ${app.id}/${page}`);
    // Only the static landing document is also mounted at a mutable URL.
    // Interior documents retain their relative SVG fragments and navigations.
    const staticBase = app.format === 'static' && page === 'index.html' ? `<base href="${base}">` : '';
    const install = app.id === 'portal' ? '' : `<link rel="manifest" href="${base}app.webmanifest">`;
    const launch = page === 'index.html' ? launchScript(app) : '';
    html = headScripts(html, `${staticBase}${install}<script>${fallback}</script>${launch}`);
    await writeFile(path, html);
  }
}

async function activate(path, bytes) {
  const tmp = path + '.' + process.pid + '.tmp';
  await writeFile(tmp, bytes);
  await rename(tmp, path);
}

export async function buildApp(app, revision = sourceRevision()) {
  await checkApp(app);
  const base = baseFor(app, revision);
  const dir = join(output, base);
  const root = join(output, app.prefix);
  await mkdir(root, { recursive: true });
  // Local previews may rebuild a dirty checkout at the same HEAD. Never copy out/ to production.
  const { mkdtemp, rm } = await import('node:fs/promises');
  await mkdir(join(ROOT, '.ci'), { recursive: true });
  const temp = await mkdtemp(join(ROOT, '.ci', app.id + '-'));
  try {
    await buildFiles(app, base, temp);
    const files = await fileDigests(temp);
    for (const name of [
      'index.html',
      'app.webmanifest',
      ...(app.id === 'portal' ? ['brand/logo.svg'] : ['cover.webp', 'icon.svg']),
    ]) {
      if (!files[name]) throw Error('Missing ' + app.id + '/' + name);
    }
    const identity = identityFor(app, revision, base);
    const descriptor = serialize({ ...identity, files });
    await writeFile(join(temp, 'release.json'), descriptor);
    await mkdir(join(dir, '..'), { recursive: true });
    await rm(dir, { force: true, recursive: true });
    await rename(temp, dir);
    await activate(join(root, 'index.html'), await readFile(join(dir, 'index.html')));
    await activate(join(root, 'current.json'), serialize({ ...identity, digest: hash(descriptor) }));
    console.log(`${app.title} ${app.pkg.version} → ${base} (${Object.keys(files).length} files)`);
  } finally {
    await rm(temp, { force: true, recursive: true });
  }
}

export async function auditApp(app, revision = sourceRevision()) {
  const current = read(join(output, app.prefix, 'current.json'));
  const base = baseFor(app, revision);
  const dir = join(output, base);
  const descriptor = await readFile(join(dir, 'release.json'));
  const files = await fileDigests(dir, ['release.json']);
  const identity = identityFor(app, revision, base);
  if (
    serialize(current) !== serialize({ ...identity, digest: hash(descriptor) }) ||
    descriptor.toString() !== serialize({ ...identity, files }) ||
    files['index.html'] !== hash(await readFile(join(output, app.prefix, 'index.html')))
  ) {
    throw Error('Release changed or mismatched: ' + app.id);
  }
  return current;
}
