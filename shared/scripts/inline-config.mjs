// The settings page travels inside the app: pkjs hands the phone the whole page
// as a data: URL, not a link. This inlines settings.js and config.js into
// config.html, the web fonts and emblem PNGs as data: URIs, and writes
// shared/src/pkjs/page.js, which index.js requires. Run by each edition's
// `npm run build`; page.js is committed, so a bare `pebble build` works too.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (path, enc = "utf8") => readFileSync(new URL(path, root), enc);

let html = read("src/pkjs/config.html");
for (const name of ["settings.js", "config.js"]) {
  const tag = `<script src="${name}"></script>`;
  if (!html.includes(tag)) {
    throw new Error(`config.html lost its ${tag}`);
  }
  // Through a function: the scripts may hold "$" sequences a string replacement would read
  html = html.replace(tag, () => `<script>\n${read(`src/pkjs/${name}`)}</script>`);
}

const fonts = html.match(/url\("\.\.\/\.\.\/resources\/fonts\/[^"]+\.woff2"\)/g) || [];
if (fonts.length !== 2) {
  throw new Error(`expected 2 web fonts in config.html, found ${fonts.length}`);
}
for (const ref of fonts) {
  const file = ref.slice(5, -2).replace("../../", "");
  html = html.replace(ref, () => `url("data:font/woff2;base64,${read(file, null).toString("base64")}")`);
}

const dir = "resources/splash_logos/";
const logos = Object.fromEntries(readdirSync(new URL(dir, root)).filter((f) => f.endsWith(".png"))
  .map((f) => [f, `data:image/png;base64,${read(dir + f, null).toString("base64")}`]));
const marker = "var LOGOS = null; //$$LOGOS$$";
if (!html.includes(marker)) {
  throw new Error(`config.html lost its ${marker}`);
}
html = html.replace(marker, () => `var LOGOS = ${JSON.stringify(logos)};`);

writeFileSync(new URL("src/pkjs/page.js", root),
  `// Generated from config.html + settings.js + config.js by shared/scripts/inline-config.mjs. Do not edit.\nmodule.exports = ${JSON.stringify(html)};\n`);
console.log(`page.js: ${html.length} bytes, ${Object.keys(logos).length} emblems`);
