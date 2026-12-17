// Renders cv.html to assets/cv/Emanuela-Telescu-CV.pdf.
//
// The PDF is the file recruiters and ATS parsers actually read, so it has to
// stay in step with the CV page whenever its wording changes. The print
// stylesheet in assets/css/styles.css already sets @page (A4, 10mm 12mm), which
// is why this passes preferCSSPageSize instead of naming a format here.
//
//   node scripts/build-cv-pdf.mjs
//
// The page is served over HTTP rather than opened from disk: cv.html declares a
// Content-Security-Policy, and a file:// origin changes how it is applied.

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from '@playwright/test';

const PORT = 8123;
const OUT = 'assets/cv/Emanuela-Telescu-CV.pdf';

const server = spawn(process.execPath, ['scripts/serve.mjs', String(PORT)], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
await once(server.stdout, 'data');

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/cv.html`, { waitUntil: 'networkidle' });
  // the webfonts are part of the layout; printing before they land reflows the page
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: OUT, printBackground: true, preferCSSPageSize: true });
  console.log(`wrote ${OUT}`);
} finally {
  await browser.close();
  server.kill();
}
