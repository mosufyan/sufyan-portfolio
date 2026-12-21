/**
 * Capture 50 assistant rich-reply use cases × mobile/tablet/desktop.
 * Requires Vite serving assistant-rich-preview.html (default :5177).
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const OUT = '/opt/cursor/artifacts/assistant-rich-responsive';
const BASE = process.env.ASSISTANT_PREVIEW_BASE || 'http://127.0.0.1:5177/assistant-rich-preview.html';
const CASE_COUNT = Number(process.env.CASE_COUNT || 50);
const CONCURRENCY = Number(process.env.CAPTURE_CONCURRENCY || 3);

const viewports = [
  { id: 'mobile', width: 390, height: 844 },
  { id: 'tablet', width: 768, height: 1024 },
  { id: 'desktop', width: 1280, height: 900 },
];

fs.mkdirSync(OUT, { recursive: true });

function pad(n) {
  return String(n).padStart(2, '0');
}

async function waitForVisuals(page) {
  // Allow lazy mermaid/chart chunks to settle; ignore timeouts for text-only cases.
  await page.waitForTimeout(800);
  try {
    await page.waitForFunction(
      () => {
        const loading = Array.from(document.querySelectorAll('p')).some((p) =>
          /Loading (diagram|chart)/i.test(p.textContent || '')
        );
        if (loading) return false;
        const body = document.body?.innerText || '';
        if (!body.trim()) return false;
        return true;
      },
      { timeout: 25000 }
    );
  } catch {
    // continue — text-only / failed diagram still worth capturing
  }
  // Prefer waiting for Mermaid SVG when the case includes a diagram fence.
  try {
    const hasMermaidHint = await page.evaluate(() =>
      /flowchart|sequenceDiagram|Loading diagram/i.test(document.body?.innerText || '')
    );
    if (hasMermaidHint) {
      await page.waitForSelector('[data-preview-panel] svg', { timeout: 20000 });
    }
  } catch {
    // diagram may have failed; still capture the chat chrome
  }
  await page.waitForTimeout(400);
}

async function captureOne(browser, caseId, vp) {
  const page = await browser.newPage({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 2,
  });
  const url = `${BASE}?case=${caseId}`;
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('[data-preview-panel]', { timeout: 20000 });
    await waitForVisuals(page);
    const file = path.join(OUT, `case-${pad(caseId)}_${vp.id}.png`);
    await page.screenshot({ path: file, fullPage: true });
    return file;
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const jobs = [];
for (let caseId = 1; caseId <= CASE_COUNT; caseId++) {
  for (const vp of viewports) {
    jobs.push({ caseId, vp });
  }
}

let done = 0;
const queue = [...jobs];
async function worker() {
  while (queue.length) {
    const job = queue.shift();
    if (!job) break;
    const file = await captureOne(browser, job.caseId, job.vp);
    done += 1;
    console.log(`[${done}/${jobs.length}]`, path.basename(file));
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
await browser.close();

// Index page for browsing all captures
const rows = [];
for (let caseId = 1; caseId <= CASE_COUNT; caseId++) {
  const cells = viewports
    .map(
      (vp) =>
        `<td style="vertical-align:top;padding:8px;border:1px solid #1e293b">
          <div style="font:11px ui-monospace,monospace;color:#94a3b8;margin-bottom:6px">${vp.id}</div>
          <a href="case-${pad(caseId)}_${vp.id}.png" target="_blank">
            <img src="case-${pad(caseId)}_${vp.id}.png" alt="case ${caseId} ${vp.id}" style="width:100%;max-width:360px;border-radius:8px;border:1px solid #334155"/>
          </a>
        </td>`
    )
    .join('');
  rows.push(
    `<tr>
      <th style="vertical-align:top;padding:8px;border:1px solid #1e293b;color:#e2e8f0;font:12px system-ui;text-align:left;white-space:nowrap">Case ${pad(caseId)}</th>
      ${cells}
    </tr>`
  );
}

const indexHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Assistant rich replies — ${CASE_COUNT} cases × 3 viewports</title>
  <style>
    body{margin:0;background:#06080d;color:#e2e8f0;font-family:system-ui,sans-serif}
    h1{font-size:18px;margin:0 0 8px}
    p{color:#94a3b8;font-size:13px;margin:0 0 16px}
    .wrap{padding:16px;max-width:1400px;margin:0 auto}
    table{width:100%;border-collapse:collapse}
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Assistant rich replies — responsive gallery</h1>
    <p>${CASE_COUNT} use cases × mobile / tablet / desktop (${jobs.length} screenshots). Text, PTT, and S2S covered in the case set.</p>
    <table>
      <thead>
        <tr>
          <th style="padding:8px;border:1px solid #1e293b;text-align:left">Case</th>
          <th style="padding:8px;border:1px solid #1e293b;text-align:left">Mobile</th>
          <th style="padding:8px;border:1px solid #1e293b;text-align:left">Tablet</th>
          <th style="padding:8px;border:1px solid #1e293b;text-align:left">Desktop</th>
        </tr>
      </thead>
      <tbody>
        ${rows.join('\n')}
      </tbody>
    </table>
  </div>
</body>
</html>`;

fs.writeFileSync(path.join(OUT, 'index.html'), indexHtml);
fs.writeFileSync(
  path.join(OUT, 'manifest.json'),
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      caseCount: CASE_COUNT,
      viewports: viewports.map((v) => v.id),
      totalScreenshots: jobs.length,
      base: BASE,
    },
    null,
    2
  )
);

console.log('done →', OUT);
