import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';

const OUT = '/opt/cursor/artifacts/owner-confirm';
const BASE = 'http://127.0.0.1:5177/confirm-preview.html';

const modalities = [
  { id: 'text', label: 'TEXT' },
  { id: 'ptt', label: 'PTT' },
  { id: 's2s', label: 'Live-call' },
];

const viewports = [
  { id: 'phone', width: 390, height: 844 },
  { id: 'tablet', width: 768, height: 1024 },
  { id: 'desktop', width: 1280, height: 900 },
];

fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

for (const modality of modalities) {
  for (const vp of viewports) {
    const page = await browser.newPage({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2,
    });
    const url = `${BASE}?modality=${modality.id}`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForSelector('text=Pending action — confirm to apply', { timeout: 20000 });
    // Let fonts/waveform settle
    await page.waitForTimeout(800);
    const file = path.join(OUT, `confirm-${modality.id}-${vp.id}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log('wrote', file);
    await page.close();
  }
}

await browser.close();
console.log('done');
