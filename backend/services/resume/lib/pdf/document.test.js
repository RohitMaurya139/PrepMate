import { test } from "node:test";
import assert from "node:assert/strict";

import { buildPrintDocument } from "./document.js";

const VARS = {
  "--rt-font": '"Tinos", "Times New Roman", Times, serif',
  "--rt-base": "10.5pt",
  "--rt-scale": "1",
  "--rt-margin": "14mm",
  "--rt-accent": "#1f3a8a",
  "--rt-page-width": "210mm",
};

const SHEET =
  '<div class="rt-sheet rt-t-classic" style="--rt-font: x"><header class="rt-header"><h1 class="rt-name">Priya Sharma</h1>' +
  '<p class="rt-contact"><span class="rt-contact-row"><span class="rt-contact-item"><a href="mailto:priya@example.com">priya@example.com</a></span></span></p></header>' +
  '<section class="rt-section"><h2 class="rt-section-title">Projects</h2><ul class="rt-bullets"><li>Built <strong>12</strong> APIs</li></ul>' +
  '<a href="https://github.com/priya/app" onclick="alert(1)" class="rt-link evil">repo</a><a href="javascript:alert(1)">bad</a>' +
  '<a href="tel:+919876543210">call</a></section>' +
  '<script>alert(1)</script><iframe src="https://example.com"></iframe><img src="x" onerror="alert(1)"><style>body{display:none}</style></div>';

const CSS = ".rt-sheet { color: #111111; }";

const build = (overrides = {}) =>
  buildPrintDocument({ html: SHEET, css: CSS, vars: VARS, fonts: ["tinos"], paper: "A4", title: "Priya Sharma Resume", ...overrides });

const refused = (statusCode = 400) => (error) => error?.statusCode === statusCode && typeof error.code === "string";

test("only the resume's own markup survives: rt- classes and safe links, without scripts, frames, images, styles or handlers", () => {
  const html = build();

  assert.ok(html.includes('<div class="rt-sheet rt-t-classic">'), "the sheet keeps its classes but loses its inline style");
  assert.ok(html.includes('<a href="mailto:priya@example.com">priya@example.com</a>'));
  assert.ok(html.includes('<a href="https://github.com/priya/app" class="rt-link">repo</a>'));
  assert.ok(html.includes('<a href="tel:+919876543210">call</a>'));
  assert.ok(html.includes("<strong>12</strong>"));

  for (const banned of ["<script", "alert(1)", "<iframe", "<img", "onerror", "onclick", "javascript:", "display:none", "evil", "--rt-font: x"]) {
    assert.ok(!html.includes(banned), `found ${banned}`);
  }
});

test("the sheet's settings are applied as checked values in a rule, and the page rule comes last", () => {
  const html = build({ paper: "Letter", vars: { ...VARS, "--rt-page-width": "215.9mm", "--rt-accent": "#0F766E" } });

  assert.ok(html.includes("--rt-accent: #0f766e;"));
  assert.ok(html.includes("--rt-page-width: 215.9mm;"));
  assert.ok(html.includes("<title>Priya Sharma Resume</title>"));

  const pageRule = html.lastIndexOf("<style>");
  assert.ok(html.slice(pageRule).startsWith("<style>@page { size: letter; margin: 0; }"), "the page rule is the last stylesheet");
  assert.ok(html.trimEnd().endsWith("</html>"));
});

test("a stylesheet that could fetch something or break out of its tag is refused", () => {
  for (const css of [
    ".a { background: url(https://x.test/p.png) }",
    "@import 'x.css';",
    ".a { content: '\\41' }",
    ".a {}</style><script>alert(1)</script>",
    42,
  ]) {
    assert.throws(() => build({ css }), refused(), String(css));
  }
});

test("comments are dropped before the stylesheet is checked, so they can neither trip the check nor hide from it", () => {
  const commented = "/* Keep this file free of url(), @import and backslash escapes. */\n.rt-sheet { color: #111111; }";
  const html = build({ css: commented });

  assert.ok(html.includes(".rt-sheet { color: #111111; }"));
  assert.ok(!html.includes("Keep this file free"), "comments are left out of the page");

  assert.throws(() => build({ css: ".rt-sheet { background: ur/**/l(https://x.test/p.png) }" }), refused());
  assert.throws(() => build({ css: "@im/* split */port 'x.css';" }), refused());
});

test("settings the builder could never produce are refused", () => {
  for (const change of [
    { "--rt-accent": "red" },
    { "--rt-scale": "1.5" },
    { "--rt-scale": "0.5" },
    { "--rt-margin": "40mm" },
    { "--rt-margin": "14px" },
    { "--rt-base": "30pt" },
    { "--rt-font": "Comic Sans MS" },
    { "--rt-page-width": "215.9mm" },
    { "--rt-extra": "1" },
  ]) {
    assert.throws(() => build({ vars: { ...VARS, ...change } }), refused(), JSON.stringify(change));
  }

  assert.throws(() => build({ paper: "Legal" }), refused());
  assert.throws(() => build({ vars: null }), refused());
  assert.throws(() => build({ fonts: ["comic-sans"] }), refused());
});

test("markup without a resume sheet is refused, and far too much markup is too large", () => {
  assert.throws(() => build({ html: "<p>hello</p>" }), refused());
  assert.throws(() => build({ html: 42 }), refused());
  assert.throws(() => build({ html: `<div class="rt-sheet">${"x".repeat(600_000)}</div>` }), refused(413));
});

test("the requested fonts are inlined, and a title with markup in it is escaped", () => {
  const html = build({ title: "<b>Priya</b> & co" });

  assert.ok(html.includes("<title>&lt;b&gt;Priya&lt;/b&gt; &amp; co</title>"));
  assert.ok(html.includes("url(data:font/woff2;base64,"));
  assert.ok(!build({ fonts: [] }).includes("url(data:font/woff2"));
});
