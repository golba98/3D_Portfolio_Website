// Prints resume/Resume.html to public/Resume.pdf.
/* global document */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = pathToFileURL(`${root}resume/Resume.html`).href;
const output = `${root}public/Resume.pdf`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(source);
  await page.evaluate(() => document.fonts.ready);
  const missing = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'error').length);
  if (missing) throw new Error(`${missing} font file(s) did not load; run npm install`);
  await page.pdf({ path: output, preferCSSPageSize: true, printBackground: false, tagged: true });
} finally {
  await browser.close();
}

const pdf = await PDFDocument.load(await readFile(output), { updateMetadata: false });
pdf.setTitle('Jordan L Vorster CV');
pdf.setAuthor('Jordan Vorster');
pdf.setSubject('Software development experience and qualifications');
pdf.setKeywords(['Software development, web applications, systems, developer tools, machine learning']);
pdf.setCreator('resume/Resume.html');
pdf.setLanguage('en');
await writeFile(output, await pdf.save());

const pages = pdf.getPageCount();
if (pages !== 2) throw new Error(`Resume.pdf has ${pages} pages, expected 2`);
console.log(`Wrote public/Resume.pdf (${pages} pages)`);
