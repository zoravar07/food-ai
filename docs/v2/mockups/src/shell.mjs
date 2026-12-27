import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
export const common = fs.readFileSync(path.join(here, "common.css"), "utf8");
const status = `<div class="sb" aria-hidden="true"><span>9:41</span><i><svg width="18" height="11" viewBox="0 0 18 11" fill="currentColor"><rect x="0" y="7" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="6" rx="1"/><rect x="10" y="2.5" width="3" height="8.5" rx="1"/><rect x="15" y="0" width="3" height="11" rx="1"/></svg><b></b></i></div>`;
/** screens: [{id, caption, html, light?}] */
export function page({ title, blurb, css, screens, bodyClass = "", theme = "#F6F5FA" }) {
  const figs = screens.map((s) => `<figure class="frame"><figcaption>${s.caption}</figcaption><section class="screen" id="${s.id}" aria-label="${s.caption}"${s.sb?` style="--sb-color:${s.sb}"`:""}>${status}${s.html}<div class="hi" aria-hidden="true"></div></section></figure>`).join("\n");
  const html = `<!DOCTYPE html>
<html lang="en-GB"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="${theme}">
<title>${title}</title><style>${common}\n${css}</style></head>
<body class="${bodyClass}">
<header class="stage-head"><h1>${title}</h1><p>${blurb}</p><nav aria-label="Directions"><a href="./index.html">All directions</a>${screens.map((s) => `<a href="#${s.id}">${s.caption.split(" ")[0]}</a>`).join("")}</nav></header>
<main class="stage">${figs}</main></body></html>`;
  return html.replace(/(\d) (kcal|kg|g|min|L)\b/g, "$1&nbsp;$2").replace(/(\w)'s\b/g, "$1\u2019s");
}
