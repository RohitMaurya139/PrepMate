/**
 * @font-face rules for the resume templates' fonts, inlined as data URIs.
 *
 * The PDF page renders offline, so fonts can't be fetched. Only the latin and
 * latin-ext subsets, in the styles the browser loads (fonts.css: 400, 700,
 * 400 italic), are included, which keeps each family to a few hundred KB.
 */

import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));

/** The builder's font keys (frontend model/print.js) and their Fontsource packages. */
const PACKAGES = Object.freeze({
  tinos: "@fontsource/tinos",
  "source-serif-4": "@fontsource/source-serif-4",
  inter: "@fontsource/inter",
  "source-sans-3": "@fontsource/source-sans-3",
});

export const FONT_KEYS = Object.freeze(Object.keys(PACKAGES));

const STYLES = ["400", "700", "400-italic"];

const FACE = /@font-face\s*{[^}]*}/g;
const WOFF2 = /url\(\.\/files\/([^)]+?\.woff2)\)\s*format\(['"]woff2['"]\)/;
const LATIN = /-latin(?:-ext)?-\d{3}-(?:normal|italic)\.woff2$/;

const cache = new Map();

const packageDir = (name) => {
  try {
    return path.dirname(require.resolve(`${name}/package.json`));
  } catch {
    // The service's own node_modules, for packages whose exports hide package.json.
    return path.resolve(HERE, "..", "..", "node_modules", name);
  }
};

const inlineFamily = (key) => {
  if (cache.has(key)) return cache.get(key);

  const dir = packageDir(PACKAGES[key]);
  const faces = [];

  for (const style of STYLES) {
    const css = fs.readFileSync(path.join(dir, `${style}.css`), "utf8");

    for (const face of css.match(FACE) ?? []) {
      const file = WOFF2.exec(face)?.[1];

      if (!file || !LATIN.test(file)) continue;

      const data = fs.readFileSync(path.join(dir, "files", file)).toString("base64");

      faces.push(
        face
          .replace(/src:[^;]+;/, `src: url(data:font/woff2;base64,${data}) format('woff2');`)
          // Nothing to wait for: the data is already in the page.
          .replace(/font-display:\s*[\w-]+;/, "font-display: block;")
      );
    }
  }

  const css = faces.join("\n");

  cache.set(key, css);

  return css;
};

/** The @font-face rules for these font keys; unknown and repeated keys are ignored. */
export const fontFaceCss = (keys) => {
  if (!Array.isArray(keys)) return "";

  return [...new Set(keys)]
    .filter((key) => Object.hasOwn(PACKAGES, key))
    .map(inlineFamily)
    .join("\n");
};
