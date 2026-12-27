import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { page } from "./shell.mjs";
import * as A from "./dir-a.mjs";
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dirs = [
  { file: "a-porcelain.html", mod: A, title: "A: Porcelain", blurb: "Apple-native. Today leads with one card: what to cook next. Macros are three rings. A translucent floating tab bar. Soft shadows instead of borders." },
];
let B, C; try { B = await import("./dir-b.mjs"); dirs.push({ file: "b-ink.html", mod: B, title: "B: Ink", blurb: B.blurb }); } catch {}
try { C = await import("./dir-c.mjs"); dirs.push({ file: "c-bento.html", mod: C, title: "C: Bento", blurb: C.blurb }); } catch {}
for (const d of dirs) fs.writeFileSync(path.join(out, d.file), page({ title: d.title, blurb: d.blurb, css: d.mod.css, screens: d.mod.screens(), theme: d.mod.theme }));
console.log("built", dirs.map((d) => d.file).join(", "));
