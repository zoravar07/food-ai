// Runs the real store functions (in-memory mode, no database) through Vite's loader.
import { createServer } from "vite";
const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent", envFile: false });
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("  FAIL: " + m); } };
try {
  const store = await server.ssrLoadModule("/src/lib/store.js");
  const { countsOf } = await server.ssrLoadModule("/src/lib/homeStock.js");
  ok(!store.isConfigured, "expected in-memory mode (no Supabase env)");

  const bc = await store.addHomeVariety({ name: "Butter chicken", kind: "main", count: 12, date: "2027-01-11" });
  const dl = await store.addHomeVariety({ name: "Kaali daal", kind: "daal", count: 6, date: "2027-01-11" });
  const pr = await store.addHomeVariety({ name: "Parathas", kind: "carb", count: 8, date: "2027-01-11" });
  let c = countsOf(await store.getHomeLog());
  ok(c[bc.id] === 12 && c[dl.id] === 6 && c[pr.id] === 8, "starting counts entered");

  // eating a planned home meal takes the packets off, once
  const packets = [{ varietyId: bc.id, name: bc.name, n: 1 }, { varietyId: dl.id, name: dl.name, n: 1 }];
  await store.recordHomeMeal({ date: "2027-01-13", slot: "Dinner", packets });
  await store.recordHomeMeal({ date: "2027-01-13", slot: "Dinner", packets });   // logged twice
  c = countsOf(await store.getHomeLog());
  ok(c[bc.id] === 11 && c[dl.id] === 5, `taken off once, got ${c[bc.id]} / ${c[dl.id]}`);

  // un-logging puts them back
  await store.unrecordHomeMeal({ date: "2027-01-13", slot: "Dinner" });
  c = countsOf(await store.getHomeLog());
  ok(c[bc.id] === 12 && c[dl.id] === 6, "un-logging restores stock");

  // manual adjustments carry a reason and show in history
  await store.adjustHomeStock({ variety: bc, delta: -3, reason: "gave_away", note: "flatmate", date: "2027-01-20" });
  await store.adjustHomeStock({ variety: bc, delta: 2, reason: "got_more", date: "2027-01-21" });
  const log = await store.getHomeLog();
  ok(log.some((e) => e.reason === "gave_away" && e.delta === -3 && e.note === "flatmate"), "giveaway recorded with reason");
  c = countsOf(log);
  ok(c[bc.id] === 11, `12 - 3 + 2 = 11, got ${c[bc.id]}`);

  // can't go below zero
  let threw = false; try { await store.adjustHomeStock({ variety: dl, delta: -99, reason: "binned" }); } catch { threw = true; }
  ok(threw, "refuses to go below zero");

  // rename and edit macros; mark verified
  await store.updateHomeVariety(bc.id, { name: "Butter chicken (big)", kcal: 520, protein: 34, verified: true });
  const vs = await store.getHomeVarieties();
  const v = vs.find((x) => x.id === bc.id);
  ok(v.name === "Butter chicken (big)" && v.kcal === 520 && v.verified === true, "rename and macros saved");

  // deleting hides the variety but keeps its history
  await store.archiveHomeVariety(dl.id);
  ok(!(await store.getHomeVarieties()).some((x) => x.id === dl.id), "archived variety is hidden");
  ok((await store.getHomeLog()).some((e) => e.variety_id === dl.id && e.variety_name === "Kaali daal"), "history keeps the name");

  // ---- ticking a PLANNED home meal ("I ate it"): exact packets and items come off, undo restores them exactly
  {
    const { SEED } = await server.ssrLoadModule("/src/lib/homeStock.js");
    const { planHomeMeals } = await server.ssrLoadModule("/src/lib/mealPlanner.js");
    const { daysFrom } = await server.ssrLoadModule("/src/lib/weeks.js");
    const vs2 = [];
    for (const x of SEED) vs2.push(await store.addHomeVariety({ name: x.name, kind: x.kind, count: x.count, date: "2027-02-01" }));
    const varieties = await store.getHomeVarieties();
    const counts0 = countsOf(await store.getHomeLog());
    const placed = planHomeMeals({ varieties, counts: counts0, perWeek: 3, weeksLeft: 8, auto: true }, daysFrom("2027-02-01"));
    const sample = [placed.find((x) => x.meal.carb === "parathas"), placed.find((x) => x.meal.side)].filter(Boolean);
    ok(sample.length >= 1, "a planned home meal to tick");
    for (const x of sample.length ? sample : []) {
      const m = x.meal, date = "2027-02-03";
      // stock the kitchen with what the meal uses, so the items can be taken off and put back
      for (const [id, q] of m.items) await store.setPantryItem(id, id, 500, id === "naan" ? "each" : "g", { category: "fresh" });
      const pantry0 = JSON.stringify((await store.getPantry()).map((r) => [r.ingredient_id, r.quantity]).sort());
      // tick
      await store.recordHomeMeal({ date, slot: m.slot || x.slot, packets: m.packets });
      await store.consumeIngredients(m.items);
      const after = countsOf(await store.getHomeLog());
      for (const v of varieties) {
        const used = m.packets.filter((k) => k.varietyId === v.id).reduce((s, k) => s + k.n, 0);
        ok(after[v.id] === counts0[v.id] - used, `${v.name}: ${counts0[v.id]} - ${used} = ${after[v.id]}`);
      }
      const par = m.packets.find((k) => varieties.find((v) => v.id === k.varietyId)?.kind === "carb");
      if (par) ok(par.n === 2, "parathas come off two at a time");
      for (const [id, q] of m.items) ok(Number((await store.getPantry()).find((r) => r.ingredient_id === id).quantity) === 500 - q, `${id} off the kitchen by exactly ${q}`);
      // undo
      await store.unrecordHomeMeal({ date, slot: m.slot || x.slot });
      await store.restoreIngredients(m.items);
      const back = countsOf(await store.getHomeLog());
      ok(JSON.stringify(varieties.map((v) => back[v.id])) === JSON.stringify(varieties.map((v) => counts0[v.id])), "undo restores every freezer count exactly");
      ok(JSON.stringify((await store.getPantry()).map((r) => [r.ingredient_id, r.quantity]).sort()) === pantry0, "undo restores the kitchen exactly");
    }
  }
} finally { await server.close(); }
if (fails) { console.log(`home store: ${fails} FAILED`); process.exit(1); }
console.log("home store: all checks held");
