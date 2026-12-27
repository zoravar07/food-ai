import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "icons");
const cache = {};
/** Inline Phosphor icon (light weight). size in px; colour via currentColor. */
export function ic(name, size = 24, cls = "") {
  cache[name] ||= fs.readFileSync(path.join(dir, name + ".svg"), "utf8");
  return cache[name].replace("<svg ", `<svg class="ic ${cls}" width="${size}" height="${size}" aria-hidden="true" focusable="false" `);
}
