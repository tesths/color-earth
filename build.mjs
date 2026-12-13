import { readFile, mkdir, writeFile, copyFile, rm } from 'node:fs/promises';
import { build } from 'esbuild';

const alias = { 'classroom-transport': process.argv.includes('--cloud') ? './client/cloud.js' : './client/local.js' };

const [page, teacherPage, css, font, fontLicense, threeLicense, scriptBundle] = await Promise.all([
  readFile('index.html', 'utf8'),
  readFile('teacher.html', 'utf8'),
  readFile('style.css', 'utf8'),
  readFile('assets/nunito.woff2', 'base64'),
  readFile('assets/Nunito-OFL.txt', 'utf8'),
  readFile('node_modules/three/LICENSE', 'utf8'),
  build({ alias, entryPoints: ['app.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2022' }),
]);
const script = scriptBundle.outputFiles[0].text;
const selfContained = page
  .replace('<link rel="stylesheet" href="./style.css">', () => `<style>\n${css.replace('./assets/nunito.woff2', `data:font/woff2;base64,${font}`)}\n</style>`)
  .replace('<script type="module" src="./app.js"></script>', () => `<script>\n${script.replace(/<\/script/gi, '<\\/script')}\n</script>`)
  .replace('</body>', () => `<!--\n${threeLicense}\n${fontLicense}\n-->\n</body>`);
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', selfContained);
await writeFile('dist/teacher.html', teacherPage);
await copyFile('style.css', 'dist/style.css');
await rm('dist/assets', { recursive: true, force: true });
await mkdir('dist/assets', { recursive: true });
await copyFile('assets/nunito.woff2', 'dist/assets/nunito.woff2');
await build({ alias, entryPoints: ['teacher.js'], bundle: true, minify: true, format: 'esm', outdir: 'dist', target: 'es2022' });

// Vercel serves this directory publicly. Teacher files stay behind the function.
await rm('web-dist', { recursive: true, force: true });
await mkdir('web-dist/assets', { recursive: true });
for (const file of ['index.html', 'style.css', 'assets/nunito.woff2']) {
  await copyFile(`dist/${file}`, `web-dist/${file}`);
}
