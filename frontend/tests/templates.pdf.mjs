/**
 * Template PDF regression test.
 *
 *   cd frontend && npm run test:templates              # add --screenshots to save PNGs
 *
 * Renders every resume template on A4 and Letter to a real PDF in the locally
 * installed Chrome (playwright-core, no browser download) and checks what an
 * applicant tracking system or a recruiter gets:
 *   - a typical fresher resume, and a name-only one, print on one page
 *   - section headings read as words ("EXPERIENCE", never "E X P E R ...")
 *   - skill names keep their casing (gRPC, jQuery, npm)
 *   - contact, project and certification links are clickable
 *   - nothing runs past the edge of the page, and no line starts with a separator
 *   - a longer resume breaks onto a second page with its margin intact, and
 *     no page ends on a section heading
 *   - a resume with every optional section and a custom one prints them all,
 *     under their own headings, on at most two pages
 *
 * The sheet is rendered by the app's own components through Vite, and the page
 * is served from the Vite dev server so the self-hosted fonts really load.
 * No backend is needed. The PDFs are kept in the OS temp folder for a look.
 */

import fs from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { chromium } from "playwright-core";
import { createServer } from "vite";

import { estimatePages, pageMetrics } from "../src/components/resume/model/fit.js";
import { SECTION_LABELS } from "../src/components/resume/model/layout.js";
import { printPageCss, resolveSettings } from "../src/components/resume/model/print.js";
import { normaliseResume } from "../src/components/resume/model/schema.js";
import { TEMPLATE_IDS } from "../src/components/resume/templates/registry.js";
import { fresherV2, fullV2, longV2, nameOnlyV2, nearlyOneV2 } from "./fixtures/resumes.js";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT = path.join(os.tmpdir(), "fresherai-template-pdfs");
const PAPERS = ["A4", "Letter"];
const PT_PER_MM = 72 / 25.4;
const SCREENSHOTS = process.argv.includes("--screenshots");

const CUSTOM_HEADING = fullV2.customSections[0].title;
const CREDENTIAL_URL = fullV2.certifications[0].link;

const HEADINGS = new Set([...Object.values(SECTION_LABELS), CUSTOM_HEADING].map((label) => label.toUpperCase()));

/* ------------------------------------------------------------- test runner */

const results = [];

const test = async (name, fn) => {
  try {
    await fn();
    results.push({ status: "pass", name });
    console.log(`\x1b[32m  PASS\x1b[0m  ${name}`);
  } catch (error) {
    results.push({ status: "fail", name, detail: error.message });
    console.log(`\x1b[31m  FAIL\x1b[0m  ${name}\n        ${error.message}`);
  }
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

/* ----------------------------------------------------------------- helpers */

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = net.createServer();

    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

/**
 * Text, positioned text items and link targets of every page. `top` is the
 * baseline's distance from the top edge and `x` its distance from the left, in points.
 */
const readPdf = async (buffer) => {
  const loadingTask = getDocument({ data: new Uint8Array(buffer), isEvalSupported: false });
  const document = await loadingTask.promise;
  const pages = [];

  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const height = page.view[3];
    const content = await page.getTextContent();
    const annotations = await page.getAnnotations();

    pages.push({
      text: content.items.map((item) => `${item.str ?? ""}${item.hasEOL ? "\n" : ""}`).join(""),
      items: content.items
        .filter((item) => typeof item.str === "string" && item.str.trim())
        .map((item) => ({ text: item.str, top: height - item.transform[5], x: item.transform[4] })),
      links: annotations.filter((annotation) => annotation.subtype === "Link" && annotation.url).map((annotation) => annotation.url),
    });
  }

  await loadingTask.destroy();

  return pages;
};

/** A page's text lines, top to bottom, each read left to right. */
const linesOf = (page) => {
  const rows = [];

  for (const item of [...page.items].sort((a, b) => a.top - b.top)) {
    const row = rows.find((candidate) => Math.abs(candidate.top - item.top) < 2);

    if (row) row.items.push(item);
    else rows.push({ top: item.top, items: [item] });
  }

  return rows.map((row) =>
    row.items
      .sort((a, b) => a.x - b.x)
      .map((item) => item.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim()
  );
};

/* -------------------------------------------------------------------- main */

const main = async () => {
  console.log("\n\x1b[1mResume template PDFs\x1b[0m");

  fs.mkdirSync(OUTPUT, { recursive: true });

  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;

  const vite = await createServer({
    root: ROOT,
    configFile: path.join(ROOT, "vite.config.js"),
    // A private dependency cache. Sharing node_modules/.vite with a running
    // `npm run dev` rewrote its optimised dependencies mid-session, and every
    // page of that dev server then failed with "Outdated Optimize Dep".
    cacheDir: path.join(OUTPUT, ".vite-cache"),
    logLevel: "error",
    appType: "custom",
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { host: "127.0.0.1", port, strictPort: true, hmr: false },
  });

  let browser;

  try {
    await vite.listen();

    const { default: ResumeSheet } = await vite.ssrLoadModule("/src/components/resume/templates/ResumeSheet.jsx");
    const { default: fontsCss } = await vite.ssrLoadModule("/src/components/resume/templates/fonts.css?inline");
    const { default: resumeCss } = await vite.ssrLoadModule("/src/components/resume/templates/resume.css?inline");

    browser = await chromium.launch({ channel: "chrome", headless: true });
    const page = await browser.newPage({ deviceScaleFactor: SCREENSHOTS ? 1.5 : 1 });

    const render = async (fixture, settings, fileName) => {
      const resume = normaliseResume({ ...fixture, settings });
      const markup = renderToStaticMarkup(React.createElement(ResumeSheet, { resume }));
      const html =
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Resume</title>` +
        `<style>${printPageCss(resume.settings)}</style><style>${fontsCss}</style><style>${resumeCss}</style>` +
        `</head><body>${markup}</body></html>`;

      const url = `${origin}/__sheet`;

      await page.route(url, (route) => route.fulfill({ status: 200, contentType: "text/html", body: html }));
      await page.goto(url, { waitUntil: "load" });
      await page.unroute(url);
      await page.emulateMedia({ media: "print" });

      const family = resolveSettings(resume.settings).font.family;

      const fontLoaded = await page.evaluate(async (fontFamily) => {
        await Promise.all([400, 700].map((weight) => document.fonts.load(`${weight} 12px "${fontFamily}"`)));
        await document.fonts.ready;

        return [...document.fonts].some((face) => face.family.replace(/["']/g, "") === fontFamily && face.status === "loaded");
      }, family);

      const { sheetHeight, overflow } = await page.evaluate(() => {
        const sheet = document.querySelector(".rt-sheet");
        return { sheetHeight: sheet.offsetHeight, overflow: sheet.scrollWidth - sheet.clientWidth };
      });

      const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });

      fs.writeFileSync(path.join(OUTPUT, fileName), pdf);

      if (SCREENSHOTS) {
        await page.emulateMedia({ media: "screen" });
        await page.locator(".rt-sheet").screenshot({ path: path.join(OUTPUT, fileName.replace(/\.pdf$/, ".png")) });
      }

      return { resume, family, fontLoaded, sheetHeight, overflow, pages: await readPdf(pdf) };
    };

    for (const template of TEMPLATE_IDS) {
      for (const paper of PAPERS) {
        const label = `${template} · ${paper}`;
        const settings = { template, paper };

        const fresher = await render(fresherV2, settings, `${template}-${paper}-fresher.pdf`);
        const nameOnly = await render(nameOnlyV2, settings, `${template}-${paper}-name-only.pdf`);
        const long = await render(longV2, settings, `${template}-${paper}-long.pdf`);
        const full = await render(fullV2, settings, `${template}-${paper}-full.pdf`);

        const fresherText = fresher.pages.map((sheet) => sheet.text).join("\n");
        // Whitespace flattened, so a phrase that wraps onto the next line still matches.
        const fullText = full.pages.map((sheet) => sheet.text).join(" ").replace(/\s+/g, " ");

        await test(`${label}: the ${fresher.family} font loads`, () => {
          assert(fresher.fontLoaded, `"${fresher.family}" never finished loading, so the PDF used a fallback font`);
        });

        await test(`${label}: a typical fresher resume fits on one page`, () => {
          assert(fresher.pages.length === 1, `printed on ${fresher.pages.length} pages`);
        });

        await test(`${label}: a name-only resume is one page`, () => {
          assert(nameOnly.pages.length === 1, `printed on ${nameOnly.pages.length} pages`);
        });

        await test(`${label}: section headings read as words`, () => {
          const upper = fresherText.toUpperCase();

          for (const heading of ["EDUCATION", "TECHNICAL SKILLS", "EXPERIENCE", "PROJECTS"]) {
            assert(upper.includes(heading), `"${heading}" is not in the extracted text`);
          }

          assert(!/E X P E R/i.test(fresherText), "a heading was extracted letter by letter");
        });

        await test(`${label}: skill names keep their casing`, () => {
          for (const skill of ["Next.js", "Node.js", "gRPC", "jQuery", "npm"]) {
            assert(fresherText.includes(skill), `"${skill}" is missing`);
          }

          for (const mangled of ["Next.Js", "Node.Js", "GRPC", "JQuery", "Npm"]) {
            assert(!fresherText.includes(mangled), `found "${mangled}"`);
          }
        });

        await test(`${label}: contact and project links are clickable`, () => {
          const links = fresher.pages.flatMap((sheet) => sheet.links);

          for (const expected of [
            "mailto:priya.sharma@example.com",
            "tel:+919876543210",
            "https://linkedin.com/in/priya-sharma",
            "https://github.com/priyasharma",
            "https://github.com/priyasharma/interviewiq",
          ]) {
            assert(links.includes(expected), `no link to ${expected} (found: ${links.join(", ") || "none"})`);
          }
        });

        await test(`${label}: optional and custom sections print under their own headings`, () => {
          const upper = fullText.toUpperCase();

          for (const heading of ["CERTIFICATIONS", "ACHIEVEMENTS", "POSITIONS OF RESPONSIBILITY", "RELEVANT COURSEWORK", CUSTOM_HEADING.toUpperCase()]) {
            assert(upper.includes(heading), `"${heading}" is not in the extracted text`);
          }

          for (const text of ["AWS Certified Cloud Practitioner", "Technical Lead", "Operating Systems", "coding classes"]) {
            assert(fullText.includes(text), `"${text}" is missing`);
          }
        });

        await test(`${label}: a resume with every section fits on two pages`, () => {
          assert(full.pages.length <= 2, `printed on ${full.pages.length} pages`);
        });

        await test(`${label}: a certification's credential link is clickable`, () => {
          const links = full.pages.flatMap((sheet) => sheet.links);
          assert(links.includes(CREDENTIAL_URL), `no link to ${CREDENTIAL_URL} (found: ${links.join(", ") || "none"})`);
        });

        await test(`${label}: nothing runs past the edge of the page`, () => {
          for (const [name, rendered] of [["fresher", fresher], ["long", long], ["full", full]]) {
            assert(rendered.overflow <= 1, `${name}: content is ${rendered.overflow}px wider than the sheet`);
          }
        });

        await test(`${label}: no line starts with a separator`, () => {
          const dangling = [fresher, full].flatMap((rendered) => rendered.pages.flatMap(linesOf)).find((line) => /^[|│·]/.test(line));
          assert(!dangling, `a line starts with a separator: "${dangling}"`);
        });

        await test(`${label}: a long resume breaks onto a second page`, () => {
          assert(long.pages.length === 2, `printed on ${long.pages.length} pages`);
        });

        await test(`${label}: the second page keeps its top margin`, () => {
          const second = long.pages[1];
          assert(second, "there is no second page");

          const firstBaseline = Math.min(...second.items.map((item) => item.top));
          const marginPt = resolveSettings(long.resume.settings).marginMm * PT_PER_MM;

          assert(
            firstBaseline >= marginPt,
            `page 2 starts ${firstBaseline.toFixed(1)}pt from the top edge; the margin is ${marginPt.toFixed(1)}pt`
          );
        });

        await test(`${label}: no page ends on a section heading`, () => {
          for (const [name, rendered] of [["long", long], ["full", full]]) {
            for (const sheet of rendered.pages.slice(0, -1)) {
              const lines = linesOf(sheet);
              const last = lines[lines.length - 1] ?? "";

              assert(!HEADINGS.has(last.toUpperCase()), `${name}: a page ends on the heading "${last}"`);
            }
          }
        });

        await test(`${label}: the preview's page estimate matches the PDF`, () => {
          for (const [name, rendered] of [["fresher", fresher], ["long", long], ["full", full]]) {
            const estimate = estimatePages(rendered.sheetHeight, pageMetrics(rendered.resume.settings));
            assert(estimate === rendered.pages.length, `${name}: estimated ${estimate} pages, printed ${rendered.pages.length}`);
          }
        });
      }
    }

    // What "Fit to one page" relies on: tighter spacing really removes the second page.
    const overflowing = await render(nearlyOneV2, { template: "classic", paper: "A4" }, "classic-A4-nearly-one.pdf");
    const fitted = await render(nearlyOneV2, { template: "classic", paper: "A4", density: 2 }, "classic-A4-nearly-one-fitted.pdf");

    await test("classic · A4: a resume just over one page prints on two pages at default spacing", () => {
      assert(overflowing.pages.length === 2, `printed on ${overflowing.pages.length} pages`);
    });

    await test("classic · A4: compact spacing brings the same resume back onto one page", () => {
      assert(fitted.pages.length === 1, `printed on ${fitted.pages.length} pages`);

      const estimate = estimatePages(fitted.sheetHeight, pageMetrics(fitted.resume.settings));
      assert(estimate === 1, `the preview estimated ${estimate} pages`);
    });
  } finally {
    await browser?.close();
    await vite.close();
  }

  const failed = results.filter((result) => result.status === "fail");

  console.log("\n───────────────────────────────────────────────");
  console.log(`  ${results.length - failed.length} passed   ${failed.length} failed`);
  console.log(`  PDFs: ${OUTPUT}`);
  console.log("───────────────────────────────────────────────");

  process.exit(failed.length ? 1 : 0);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
