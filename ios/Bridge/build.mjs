/** Rebuild the app's bundled content and rules from the website source: `node ios/Bridge/build.mjs`. */
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const modules = process.env.NODE_MODULES_DIR || path.join(root, 'node_modules');
const { build } = createRequire(path.join(modules, 'x.js'))('esbuild');
const out = path.resolve(here, '../App/Resources');
fs.mkdirSync(out, { recursive: true });

// The website keeps its live-status list inside a component, so it is read from there at build time.
const modal = fs.readFileSync(path.join(root, 'src/components/SecurityArchitectureModal.tsx'), 'utf8');
const from = modal.indexOf('= [', modal.indexOf('const CONTROL_META')) + 2;
const controls = vm.runInNewContext(`(${modal.slice(from, modal.indexOf('\n];', from) + 2)})`);
if (!Array.isArray(controls) || controls.length < 10) throw new Error('CONTROL_META was not found');

await build({
  entryPoints: [path.join(here, 'core.ts')],
  outfile: path.join(out, 'core.js'),
  bundle: true, format: 'iife', globalName: 'Core', target: 'safari17', minify: true, charset: 'utf8',
  nodePaths: [modules],
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}', CONTROLS: JSON.stringify(controls) },
  logLevel: 'warning',
});
// The holiday scenes: one page that needs no network.
const scenes = await build({
  entryPoints: [path.join(here, 'festive.ts')],
  bundle: true, format: 'iife', target: 'safari17', minify: true, charset: 'utf8', write: false, logLevel: 'warning',
});
// Reviewed: only this repo's own bundled code goes into the page, with '</script' escaped, at build time on a developer's Mac.
// nosemgrep: javascript.lang.security.audit.unknown-value-with-script-tag.unknown-value-with-script-tag
fs.writeFileSync(path.join(out, 'festive.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}canvas,div{position:fixed;inset:0;width:100%;height:100%}</style>
<div id="wash"></div><canvas></canvas><div id="settle" style="opacity:0"></div><script>${scenes.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`);

// The social share card. Its logo is built in, so this page needs no network either.
const tile = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'public', f)).toString('base64');
const card = await build({
  entryPoints: [path.join(here, 'share.ts')],
  bundle: true, format: 'iife', target: 'safari17', minify: true, charset: 'utf8', write: false, logLevel: 'warning',
});
const cardJs = card.outputFiles[0].text
  .replaceAll('/pwa-192x192-amber.png', tile('pwa-192x192-amber.png')).replaceAll('/pwa-192x192.png', tile('pwa-192x192.png')).replaceAll('/assets/aistudio/Sufyan_hero_portrait.png', tile('assets/aistudio/Sufyan_hero_portrait.png'))
  .replaceAll('</script', '<\\/script');
// Reviewed: only this repo's own bundled code goes into the page, with '</script' escaped, at build time on a developer's Mac.
// nosemgrep: javascript.lang.security.audit.unknown-value-with-script-tag.unknown-value-with-script-tag
fs.writeFileSync(path.join(out, 'share.html'), `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'unsafe-inline'"><script>${cardJs}</script>`);

// The website's CV page. It asks for the same web fonts as the website and uses the system's when offline.
const at = (f) => pathToFileURL(path.join(modules, f)).href;
const { compile } = await import(at('@tailwindcss/node/dist/index.mjs'));
const { Scanner } = (await import(at('@tailwindcss/oxide/index.js'))).default;
const styles = await compile(fs.readFileSync(path.join(root, 'src/index.css'), 'utf8'), {
  base: path.join(root, 'src'), onDependency() {}, customCssResolver: async (id) => (id === 'tailwindcss' ? path.join(modules, 'tailwindcss/index.css') : undefined),
});
const scan = new Scanner({ sources: ['ResumeModal', 'CvInfographics', 'IssuerMark', 'BrandMark'].map((f) => ({ base: path.join(root, 'src/components'), pattern: `${f}.tsx`, negated: false })) });
const cvCss = styles.build(scan.scan()).replace(/@font-face\s*{[^}]*}/g, '');
const stubs = {
  PortfolioContentContext: 'export const usePortfolioContent = () => window.cvContent;',
  FirebaseContext: 'export const useFirebase = () => ({ effectivePortfolioSettings: {}, recordCvDownloadLog() {} });',
  ThemeProvider: 'export const useTheme = () => window.cvTheme;',
  AccessGateModal: "export default () => null; export const ACCESS_SESSION_EXPIRED_MESSAGE = ''; export const isAccessUnlocked = () => true; export const trackSubsequentCvEvent = async () => ({ status: 'ok' });",
  'html2canvas-pro': 'export default () => {};', jspdf: 'export const jsPDF = null;',
};
const cv = await build({
  entryPoints: [path.join(here, 'cv.tsx')], bundle: true, format: 'iife', target: 'safari17', minify: true, charset: 'utf8', write: false, logLevel: 'warning', jsx: 'automatic', nodePaths: [modules],
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' },
  plugins: [{ name: 'cv', setup(b) {
    b.onResolve({ filter: /(PortfolioContentContext|FirebaseContext|ThemeProvider|AccessGateModal)$|^(html2canvas-pro|jspdf)$/ }, (a) => ({ path: a.path.split('/').pop(), namespace: 'cv-stub' }));
    b.onLoad({ filter: /.*/, namespace: 'cv-stub' }, (a) => ({ contents: stubs[a.path] }));
    b.onLoad({ filter: /ResumeModal\.tsx$/ }, (a) => {
      const code = fs.readFileSync(a.path, 'utf8'), mark = '  const modal = (';
      if (code.split(mark).length !== 2) throw new Error('ResumeModal changed: update ios/Bridge/build.mjs');
      return { loader: 'tsx', contents: code.replace(mark, `  (window as any).cv = { setPreset, setConfig, setCvTheme, setPrintDensity, setCvAccent, setSectionOrder, setShowInfographics, contentRef, pageTelemetry };\n${mark}`) };
    });
  } }],
});
const cvJs = cv.outputFiles[0].text
  .replaceAll('/pwa-192x192-amber.png', tile('pwa-192x192-amber.png')).replaceAll('/pwa-192x192.png', tile('pwa-192x192.png')).replaceAll('/assets/aistudio/Sufyan_hero_portrait.png', tile('assets/aistudio/Sufyan_hero_portrait.png'))
  .replaceAll('</script', '<\\/script');
const webFonts = fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/https:\/\/fonts\.googleapis\.com\/css2[^"]+/)[0];
const cvHead = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=1024">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com">
<link rel="stylesheet" href="${webFonts}" media="print" onload="this.media='all'"><style>${cvCss}
[role="dialog"]{visibility:hidden}body{overflow:visible!important}</style><body>`;
// Reviewed: only this repo's own bundled code goes into the page, with '</script' escaped, at build time on a developer's Mac.
// nosemgrep: javascript.lang.security.audit.unknown-value-with-script-tag.unknown-value-with-script-tag
fs.writeFileSync(path.join(out, 'cv.html'), `${cvHead}<script>${cvJs}</script>`);

// Test builds only (left out of Release by the project settings). Never reaches a database.
await build({
  entryPoints: [path.join(here, 'answers.ts')], outfile: path.join(out, 'answers-debug.js'),
  bundle: true, format: 'iife', target: 'safari17', minify: true, charset: 'utf8', nodePaths: [modules], logLevel: 'warning',
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' },
  plugins: [{ name: 'no-database', setup(b) {
    b.onResolve({ filter: /firebaseAdmin/ }, () => ({ path: 'none', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const isFirebaseAdminConfigured = () => false; export const adminGetFirestoreDocument = async () => null; export const adminListFirestoreDocuments = async () => [];' }));
  } }],
});

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(out, 'core.js'), 'utf8') + ';globalThis.Core=Core;', ctx);
for (const f of fs.readdirSync(path.join(root, 'src/i18n/dictionaries'))) {
  fs.copyFileSync(path.join(root, 'src/i18n/dictionaries', f), path.join(out, `dict-${f}`));
}
const ids = JSON.parse(ctx.Core.siteData()).games.map((g) => g.id);
for (const id of ids) ctx.Core.game.start(id, 7, false, JSON.stringify({ now: id === 'techle' ? Date.UTC(2026, 11, 20) : 0 }));
console.log(`Bundled ${ids.length} games, ${fs.readdirSync(out).length} files.`);
