import { readFile, mkdir, writeFile, copyFile, rm } from 'node:fs/promises';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';

const cloud = process.argv.includes('--cloud');
const alias = { 'classroom-transport': cloud ? './client/cloud.js' : './client/local.js' };

const [page, teacherPage, css, font, fontLicense, threeLicense] = await Promise.all([
  readFile('index.html', 'utf8'),
  readFile('teacher.html', 'utf8'),
  readFile('style.css', 'utf8'),
  readFile('assets/nunito.woff2', 'base64'),
  readFile('assets/Nunito-OFL.txt', 'utf8'),
  readFile('node_modules/three/LICENSE', 'utf8'),
]);
await mkdir('dist', { recursive: true });
await copyFile('style.css', 'dist/style.css');
await rm('dist/assets', { recursive: true, force: true });
await mkdir('dist/assets', { recursive: true });
await copyFile('assets/nunito.woff2', 'dist/assets/nunito.woff2');

if (cloud) {
  await buildCloud();
} else {
  const scriptBundle = await build({ alias, entryPoints: ['app.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2022' });
  const script = scriptBundle.outputFiles[0].text;
  const selfContained = page
    .replace('<link rel="stylesheet" href="./style.css">', () => `<style>\n${css.replace('./assets/nunito.woff2', `data:font/woff2;base64,${font}`)}\n</style>`)
    .replace('<script type="module" src="./app.js"></script>', () => `<script>\n${script.replace(/<\/script/gi, '<\\/script')}\n</script>`)
    .replace('</body>', () => `<!--\n${threeLicense}\n${fontLicense}\n-->\n</body>`);
  await writeFile('dist/index.html', selfContained);
  await writeFile('dist/teacher.html', teacherPage);
  await build({ alias, entryPoints: ['teacher.js'], bundle: true, minify: true, format: 'esm', outdir: 'dist', target: 'es2022' });
}

async function buildCloud() {
  // Only the public assets go to Vercel. Teacher files stay behind the function.
  await rm('web-dist', { recursive: true, force: true });
  await mkdir('web-dist/assets', { recursive: true });
  const assets = 'web-dist/assets';
  const version = content => createHash('sha256').update(content).digest('hex').slice(0, 12);
  const fontName = `nunito-${version(font)}.woff2`;
  const stylesheet = css.replace('./assets/nunito.woff2', `./${fontName}`);
  const cssName = `style-${version(stylesheet)}.css`;
  await copyFile('assets/nunito.woff2', `${assets}/${fontName}`);
  await writeFile(`${assets}/${cssName}`, stylesheet);
  await copyFile('node_modules/peerjs/dist/peerjs.min.js', `${assets}/peerjs-1.5.5.js`);
  await build({
    entryPoints: ['node_modules/three/build/three.module.js'], bundle: true, minify: true,
    format: 'esm', outfile: `${assets}/three-0.187.0.js`, target: 'es2022',
  });

  const importMap = {
    imports: { 'https://s4.zstatic.net/ajax/libs/three.js/0.187.0/three.core.js': 'https://s4.zstatic.net/ajax/libs/three.js/0.187.0/three.core.min.js' },
    integrity: {
      'https://s4.zstatic.net/ajax/libs/three.js/0.187.0/three.core.min.js': 'sha384-xC/gdq0/L1f2KDPCT9xBvgfu2mVvrdP+uVwZlsOW4A4XobpdhQWNE/iNWNMyAr6d',
      'https://s4.zstatic.net/ajax/libs/three.js/0.187.0/three.module.min.js': 'sha384-2o6Brc+6k9FL4RKEg+Vu8Go3AJDwxyDwy786tCvLULIju/uivk9dVjFze1elAFor',
      'https://s4.zstatic.net/ajax/libs/peerjs/1.5.5/peerjs.min.js': 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu',
    },
  };
  const preload = Object.entries(importMap.integrity).map(([url, hash]) =>
    `<link rel="modulepreload" href="${url}" integrity="${hash}" crossorigin>`
  ).join('\n  ');
  const libraries = await readFile('client/cloud-libraries.js', 'utf8');
  for (const [entry, html] of [['app.js', page], ['teacher.js', teacherPage]]) {
    const result = await build({
      alias, entryPoints: [entry], bundle: true, minify: true, format: 'iife', write: false, target: 'es2022',
      plugins: [{
        name: 'shared-libraries',
        setup(api) {
          api.onResolve({ filter: /^(three|peerjs)$/ }, args => ({ path: args.path, external: true }));
        },
      }],
    });
    const script = `${libraries}\n${result.outputFiles[0].text}`;
    const student = entry === 'app.js';
    const filename = student ? `assets/app-${version(script)}.js` : 'teacher.js';
    const output = html.replace('./style.css', `./assets/${cssName}`)
      .replace('</head>', `  <script type="importmap">${JSON.stringify(importMap)}</script>\n  ${preload}\n</head>`)
      .replace(`./${entry}`, `./${filename}`);
    await writeFile(student ? `web-dist/${filename}` : 'dist/teacher.js', script);
    await writeFile(student ? 'web-dist/index.html' : 'dist/teacher.html', output);
  }
}
