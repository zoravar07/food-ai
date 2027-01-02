// End-to-end: tap the real "Mark as eaten" / "I ate it" buttons in the app and check what they do, then tap Undo.
// For every meal type (cooked, scooped portion, home meal, gap meal, gap home meal) it checks the log row, the day's
// macros on screen, Pantry, the freezer count, and that Undo puts all of it back.
// Runs the dev server with blank database keys on its own port, so nothing touches the real account.
// Needs Google Chrome (set CHROME to another binary). Runs as part of `npm run check`.
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const PORT = Number(process.env.E2E_PORT || 5197);
const URL = `http://localhost:${PORT}/`;
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TODAY = "2027-01-11";                       // the default start date, so home meals are allowed
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("  FAIL: " + m); } else if (process.env.VERBOSE) console.log("  ok: " + m); };
const near = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;

const vite = spawn("npx", ["vite", "--port", String(PORT), "--strictPort"], { env: { ...process.env, VITE_SUPABASE_URL: "", VITE_SUPABASE_ANON_KEY: "" }, stdio: ["ignore", "pipe", "pipe"] });
const ready = new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error("vite did not start")), 60000);
  vite.stdout.on("data", (d) => { if (String(d).includes("Local")) { clearTimeout(t); res(); } });
  vite.on("exit", (c) => rej(new Error("vite exited " + c)));
});
let browser;
try {
  await ready;
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.clock.install({ time: new Date(`${TODAY}T09:00:00`) });
  if (process.env.DEBUG_E2E) page.on("console", (m) => console.log("  [console]", m.type(), m.text().slice(0, 300)));
  page.on("pageerror", (e) => { fails++; console.log("  FAIL: page error " + e.message); });
  await page.goto(URL);
  await page.waitForTimeout(2500);

  // ---- setup, all through the UI: freezer stock, first shop today, delivered ----
  await page.getByRole("button", { name: "Freezer", exact: true }).click();
  await page.getByRole("button", { name: "Add everything at once" }).click();
  await page.getByRole("dialog").locator("textarea").fill("Butter chicken 8\nPalak paneer 8\nKaali daal 6\nChicken keema 6\nParathas 40");
  await page.getByRole("button", { name: "Check it" }).click();
  await page.getByRole("button", { name: /^Add \d/ }).click();
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "Shop", exact: true }).click();
  await page.getByRole("button", { name: "Change", exact: true }).first().click();
  await page.locator("#delivery-date").fill(TODAY);
  await page.getByRole("button", { name: /^Plan for/ }).click();
  await page.getByRole("button", { name: /Delivered: put it all/ }).waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: /Delivered: put it all/ }).click();
  await page.getByRole("button", { name: "Yes, it arrived" }).click();
  await page.waitForTimeout(2500);

  // ---- helpers that read the app's own store (reading only) ----
  const snap = () => page.evaluate(async (today) => {
    const s = await import("/src/lib/store.js");
    const hs = await import("/src/lib/homeStock.js");
    const logs = await s.getLogsForRange("2027-01-01", "2027-04-01");
    const pantry = Object.fromEntries((await s.getPantry()).map((p) => [p.ingredient_id, Number(p.quantity)]));
    const counts = hs.summarise({ varieties: await s.getHomeVarieties(), ledger: await s.getHomeLog(), today, window: { start: today, end: "2027-03-31" } }).counts;
    return { logs: Object.fromEntries(logs.map((l) => [`${l.log_date}|${l.slot}`, { status: l.status, kcal: Number(l.kcal), protein: Number(l.protein) }])), pantry, counts };
  }, TODAY);
  const planOf = (key) => page.evaluate(async (k) => {
    const s = await import("/src/lib/store.js");
    const q = await import("/src/lib/quantities.js");
    const w = await s.getWeek(k);
    return (w?.plan || []).map((d) => ({ day: d.day, meals: d.meals.map((m) => ({ slot: m.slot, name: m.name, home: !!m.home, eatOut: !!m.eatOut, kcal: m.kcal, protein: m.protein, packets: m.packets || [], tracked: q.itemsOf(m), scooped: (m.items || []).some(([id]) => q.SCOOPED.has(id)) })) }));
  }, key);
  const eatenKcal = async () => Number((await page.locator("[role=text]").first().getAttribute("aria-label")).replace(/,/g, ""));
  const card = (name) => page.locator("[data-card]", { hasText: name }).filter({ has: page.getByRole("button", { name: /Mark as eaten|Eaten, tap to undo|I ate it/ }) }).first();
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  // the app reads the clock on every render: set it to the day of the meal, open Plan and pick that day on the strip
  async function openDay(date) {
    await page.clock.setSystemTime(new Date(`${date}T09:00:00`));
    await page.getByRole("button", { name: "Plan", exact: true }).click();
    await page.waitForTimeout(600);
    const d = new Date(`${date}T12:00:00`);
    await page.getByRole("button", { name: new RegExp(`^${DOW[d.getDay()]} ${d.getDate()}$`) }).click();
    await page.waitForTimeout(500);
  }

  // one tick through the real button, then the checks, then Undo and the checks again
  async function tapAndCheck(label, meal, date, tapFn) {
    const before = await snap(), eatenBefore = await eatenKcal();
    await tapFn();
    await page.waitForTimeout(1200);
    if (process.env.DEBUG_E2E) console.log('  [after tap]', (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 260), JSON.stringify(Object.keys((await snap()).logs)));
    const after = await snap(), eatenAfter = await eatenKcal();
    const key = `${date}|${meal.slot}`, row = after.logs[key];
    ok(row && row.status === "eaten", `${label}: the meal is logged as eaten`);
    const wantKcal = meal.kcal;
    ok(row && near(row.kcal, wantKcal, 1.5), `${label}: logged ${row && Math.round(row.kcal)} kcal, the meal is ${wantKcal}`);
    ok(near(eatenAfter - eatenBefore, wantKcal, 2), `${label}: the day's eaten kcal rose by ${eatenAfter - eatenBefore}, expected ${wantKcal}`);
    for (const [id, q] of meal.tracked) {
      if (id === "whey") continue;
      if (!(before.pantry[id] > 0)) continue;     // never bought (a first shop can leave items for the second): nothing to take off
      const fell = before.pantry[id] - (after.pantry[id] || 0);
      ok(near(fell, Math.min(q, before.pantry[id]), Math.max(0.6, q * 0.02)), `${label}: Pantry ${id} fell by ${Math.round(fell * 10) / 10}, the meal uses ${q}`);
    }
    for (const p of meal.packets) ok((before.counts[p.varietyId] || 0) - (after.counts[p.varietyId] || 0) === p.n, `${label}: freezer ${p.name} fell by ${(before.counts[p.varietyId] || 0) - (after.counts[p.varietyId] || 0)}, the meal uses ${p.n}`);
    if (!meal.packets.length) ok(JSON.stringify(before.counts) === JSON.stringify(after.counts), `${label}: the freezer count did not move`);

    await page.getByRole("button", { name: "Undo", exact: true }).first().click();
    await page.waitForTimeout(1200);
    const undone = await snap(), eatenUndone = await eatenKcal();
    ok(!undone.logs[key], `${label}: undo removes the log`);
    ok(near(eatenUndone, eatenBefore, 2), `${label}: undo restores the day's eaten kcal (${eatenUndone} vs ${eatenBefore})`);
    const drift = Object.keys({ ...before.pantry, ...undone.pantry }).filter((id) => !near(before.pantry[id] || 0, undone.pantry[id] || 0, 0.11));
    ok(!drift.length, `${label}: undo restores Pantry (${drift.join(", ")})`);
    ok(JSON.stringify(before.counts) === JSON.stringify(undone.counts), `${label}: undo restores the freezer (${JSON.stringify(before.counts)} vs ${JSON.stringify(undone.counts)})`);
    return row;
  }

  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await page.waitForTimeout(1000);
  const week = await planOf(TODAY);
  const dateOf = (i) => new Date(Date.parse(`${TODAY}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
  const w0 = week[0].meals;
  const real = w0.filter((m) => ["Breakfast", "Lunch", "Dinner"].includes(m.slot) && !m.eatOut);
  const cooked = w0.find((m) => ["Lunch", "Dinner"].includes(m.slot) && !m.home && !m.eatOut && !m.scooped && m.tracked.length);
  const scooped = w0.find((m) => m.slot === "Breakfast" && m.scooped);
  const homeDay = week.findIndex((d) => d.meals.some((m) => m.home));
  const homeMeal = homeDay >= 0 ? week[homeDay].meals.find((m) => m.home) : null;
  console.log(`week 1 has: cooked ${cooked?.name || "none"}, scooped ${scooped?.name || "none"}, home ${homeMeal ? homeMeal.name + " on " + dateOf(homeDay) : "none"}`);
  ok(real.length >= 2, "day 1 has real meals");
  ok(!!cooked, "day 1 has a cooked meal to tick");
  ok(!!scooped, "day 1 has a scooped breakfast to tick");
  ok(!!homeMeal, "the week has a home meal to tick (the freezer was stocked before the plan)");

  if (cooked) await tapAndCheck(`cooked meal (${cooked.name})`, cooked, TODAY, () => card(cooked.name).getByRole("button", { name: "Mark as eaten" }).click());
  if (scooped) await tapAndCheck(`portion meal (${scooped.name})`, scooped, TODAY, async () => {
    await card(scooped.name).getByRole("button", { name: "Mark as eaten" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /Normal/ }).click();
  });
  if (homeMeal) { await openDay(dateOf(homeDay)); await tapAndCheck(`home meal (${homeMeal.name})`, homeMeal, dateOf(homeDay), () => page.getByRole("button", { name: "I ate it" }).first().click()); }

  // ---- gap meals: a shop planned for a later date saves the days before it as a plan ----
  await page.getByRole("button", { name: "Shop", exact: true }).click();
  await page.getByRole("button", { name: "Plan a shop", exact: true }).click();
  await page.locator("#delivery-date").fill("2027-01-21");
  await page.getByRole("button", { name: /^Plan for/ }).click();
  await page.waitForTimeout(6000);
  const gapKey = await page.evaluate(async () => { const s = await import("/src/lib/store.js"); return (await s.getWeek("2027-01-18")) ? "2027-01-18" : null; });
  ok(gapKey === "2027-01-18", "the gap days were saved as a plan starting the day after the plan ends");
  if (gapKey) {
    const gap = await planOf(gapKey);
    ok(gap.length === 3, `the gap plan has 3 days (got ${gap.length})`);
    await page.clock.setSystemTime(new Date("2027-01-18T09:00:00"));
    await page.getByRole("button", { name: "Plan", exact: true }).click();
    await page.waitForTimeout(1500);
    if (!/Until the next shop/.test(await page.locator("body").innerText())) { await page.getByRole("button", { name: "Shop", exact: true }).click(); await page.waitForTimeout(500); await page.getByRole("button", { name: "Plan", exact: true }).click(); await page.waitForTimeout(1500); }
    const head = await page.locator("body").innerText();
    ok(/Until the next shop/.test(head), "Plan opens on the gap days when today falls in them");
    const g0 = gap[0].meals;
    const gCooked = g0.find((m) => ["Lunch", "Dinner"].includes(m.slot) && !m.home && !m.eatOut && m.tracked.length);
    const gScooped = g0.find((m) => m.slot === "Breakfast" && m.scooped && !m.eatOut);
    const gHome = g0.find((m) => m.home);
    console.log(`gap day 1 has: cooked ${gCooked?.name || "none"}, scooped ${gScooped?.name || "none"}, home ${gHome?.name || "none"}`);
    if (gCooked) await tapAndCheck(`gap meal (${gCooked.name})`, gCooked, "2027-01-18", () => card(gCooked.name).getByRole("button", { name: "Mark as eaten" }).click());
    if (gScooped) await tapAndCheck(`gap portion meal (${gScooped.name})`, gScooped, "2027-01-18", async () => {
      await card(gScooped.name).getByRole("button", { name: "Mark as eaten" }).click();
      await page.getByRole("dialog").getByRole("button", { name: /Normal/ }).click();
    });
    if (gHome) await tapAndCheck(`gap home meal (${gHome.name})`, gHome, "2027-01-18", () => page.getByRole("button", { name: "I ate it" }).first().click());
    ok(!!(gCooked || gScooped || gHome), "the gap day has a meal to tick");
  }
} catch (e) {
  fails++; console.log("  FAIL: " + (e && e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
} finally {
  if (browser) await browser.close().catch(() => {});
  vite.kill();
}
console.log(fails ? `e2e tick: ${fails} FAILURES` : "e2e tick: every meal type logs, adds its macros, takes its food, and undoes cleanly");
process.exit(fails ? 1 : 0);
