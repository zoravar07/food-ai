// Shop log: what Delivered saves, how old rows read, monthly totals, receipt totals, and the store round trip.
import { shopRecord, shopKind, shopLines, shopSpend, hasActual, byMonth, monthTotal } from "../src/lib/shopLog.js";
import { createServer } from "vite";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("  FAIL:", m); } };

const picked = [{ id: "chicken_breast", name: "Chicken breast", display: "1 × 650g pack", packs: 1, estCost: 4.95 }, { id: "eggs", name: "Eggs", display: "1 × box of 12", packs: 1, estCost: 2.95 }];
const rec = shopRecord("restart", picked);
ok(rec.kind === "restart" && rec.lines.length === 2 && rec.lines[0].price === 4.95 && rec.lines[0].qty === "1 × 650g pack", "record carries kind, quantity and price per item");
ok(shopRecord("nonsense", picked).kind === "normal", "an unknown kind falls back to normal");

const row = { id: "a", shop_date: "2026-12-31", items: rec, estimated_total: 7.9, actual_total: null };
ok(shopKind(row) === "restart" && shopLines(row).length === 2, "new rows read back");
ok(shopKind({ items: [{ id: "x", name: "Old", toBuy: 300, unit: "g", estCost: 1.2 }] }) === "normal", "old array rows read as normal shops");
ok(shopLines({ items: [{ id: "x", name: "Old", toBuy: 300, unit: "g", estCost: 1.2 }] })[0].price === 1.2, "old rows keep their price");
ok(shopSpend(row) === 7.9 && !hasActual(row), "estimate counts when there is no receipt total");
ok(shopSpend({ ...row, actual_total: 6.5 }) === 6.5 && hasActual({ ...row, actual_total: 6.5 }), "receipt total wins");
ok(shopSpend({ ...row, actual_total: 0 }) === 0, "a typed zero is a total, not a blank");

const rows = [row, { id: "b", shop_date: "2026-12-02", items: [], estimated_total: 60, actual_total: 58.4 }, { id: "c", shop_date: "2026-11-25", items: [], estimated_total: 70, actual_total: null }];
const g = byMonth(rows);
ok(g.length === 2 && g[0].month === "2026-12" && g[0].total === 66.3 && g[1].total === 70, `months group newest first with totals (${JSON.stringify(g.map((x) => [x.month, x.total]))})`);
ok(monthTotal(rows, "2026-12") === 66.3, "monthTotal");

// store round trip (in-memory, no Supabase), through Vite's loader
const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent", envFile: false });
const store = await server.ssrLoadModule("/src/lib/store.js");
const saved = await store.saveShop("2026-12-31", rec, 7.9);
ok(saved.id && (await store.getShopHistory()).some((r) => r.id === saved.id), "saved shop appears in history");
await store.setShopActual(saved.id, "6.45");
ok((await store.getShopHistory()).find((r) => r.id === saved.id).actual_total === 6.45, "receipt total saved");
await store.setShopActual(saved.id, null);
ok((await store.getShopHistory()).find((r) => r.id === saved.id).actual_total === null, "receipt total cleared");
let threw = false; try { await store.setShopActual(saved.id, "abc"); } catch { threw = true; }
ok(threw, "a non-number is refused");
await store.deleteShop(saved.id);
ok(!(await store.getShopHistory()).some((r) => r.id === saved.id), "undo removes the record");

await server.close();
console.log(fails ? `shoplog: ${fails} FAILURES` : "shoplog: all checks held");
process.exit(fails ? 1 : 0);
