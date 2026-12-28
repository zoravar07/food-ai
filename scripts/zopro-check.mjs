// Checks the Zopro feed: auth, validation, empty days, midnight grouping in both zones, the 31-day cap.
// Runs as part of `npm run check`. Also greps the built bundle for the service key.
import { zoproDays, eatenAtFor, localDate, isoWithOffset, zonedNoon, categoryOf, slotKey } from "../src/lib/zopro.js";
import fs from "node:fs";

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("  FAIL: " + m); } };
const KEY = "test-key-not-real";
const profile = (z) => ({ where_am_i: z, targets: { targetKcal: 2554, protein: 174 } });
const mk = (rows, z = "Europe/London", plan = null) => ({
  key: KEY,
  fetchRows: async () => rows,
  getProfile: async () => profile(z),
  getPlan: async () => plan,
});
const call = (q, deps, method = "GET", auth = `Bearer ${KEY}`) => zoproDays({ method, headers: auth ? { authorization: auth } : {}, query: q }, deps, new Date("2027-02-02T12:00:00Z"));

// auth and method
ok((await call({ from: "2027-02-01", to: "2027-02-02" }, mk([]), "GET", null)).status === 401, "no header is 401");
ok((await call({ from: "2027-02-01", to: "2027-02-02" }, mk([]), "GET", "Bearer wrong")).status === 401, "wrong key is 401");
ok((await call({ from: "2027-02-01", to: "2027-02-02" }, mk([]), "GET", "Basic abc")).status === 401, "non-bearer is 401");
ok((await call({ from: "2027-02-01", to: "2027-02-02" }, { ...mk([]), key: "" })).status === 401, "no configured key is never a match");
for (const m of ["POST", "PUT", "DELETE", "PATCH"]) ok((await call({ from: "2027-02-01", to: "2027-02-02" }, mk([]), m)).status === 405, `${m} is 405`);

// dates
for (const q of [{}, { from: "2027-02-01" }, { from: "x", to: "y" }, { from: "2027-02-30", to: "2027-03-01" }, { from: "2027-02-05", to: "2027-02-01" }, { from: "2027-02-01", to: "2027-03-05" }]) {
  ok((await call(q, mk([]))).status === 400, `bad range ${JSON.stringify(q)} is 400`);
}
ok((await call({ from: "2027-01-01", to: "2027-01-31" }, mk([]))).status === 200, "31 days is allowed");
ok((await call({ from: "2027-01-01", to: "2027-02-01" }, mk([]))).status === 400, "32 days is refused");

// empty days are still there
let r = await call({ from: "2027-02-01", to: "2027-02-03" }, mk([]));
ok(r.body.days.length === 3 && r.body.days.every((d) => d.meals.length === 0 && d.totals.kcal === 0), "empty days included with zero totals");
ok(r.body.timezone === "Europe/London" && r.body.targets.kcal === 2554 && r.body.targets.protein_g === 174, "timezone and targets reported");
ok(!("next" in r.body), "no plan, no next");

// midnight grouping: the same UTC instant lands on different local dates
const row = (id, at, tz) => ({ id, eaten_at: at, timezone: tz, meal_slot: "dinner", category: "cooked", meal_name: id, kcal: 500, protein: 40, carbs: 50, fat: 10, estimated: false });
// 23:30 UTC on 1 Feb is 07:30 on 2 Feb in Kuala Lumpur, 23:30 on 1 Feb in London
r = await call({ from: "2027-02-01", to: "2027-02-02" }, mk([row("a", "2027-02-01T23:30:00Z", "Asia/Kuala_Lumpur"), row("b", "2027-02-01T23:30:00Z", "Europe/London")]));
const on = (d) => r.body.days.find((x) => x.date === d).meals.map((m) => m.id);
ok(on("2027-02-02").join() === "a" && on("2027-02-01").join() === "b", "same UTC instant groups by the zone it was eaten in");
ok(r.body.days.find((x) => x.date === "2027-02-02").meals[0].time === "2027-02-02T07:30:00+08:00", "time carries the KL offset");
ok(r.body.days.find((x) => x.date === "2027-02-01").meals[0].time === "2027-02-01T23:30:00+00:00", "time carries the London offset");
// 00:30 London local after midnight in summer time (BST, +01:00)
r = await call({ from: "2027-07-01", to: "2027-07-02" }, mk([row("c", "2027-06-30T23:30:00Z", "Europe/London")]));
ok(r.body.days[0].meals.map((m) => m.id).join() === "c" && r.body.days[0].meals[0].time.endsWith("+01:00"), "BST: 23:30 UTC on 30 Jun is 00:30 on 1 Jul");
// rows without eaten_at (before this existed) are left out, rows outside the range too
r = await call({ from: "2027-02-01", to: "2027-02-01" }, mk([{ ...row("d", null, null) }, row("e", "2027-02-05T12:00:00Z", "Europe/London")]));
ok(r.body.days[0].meals.length === 0, "unstamped and out-of-range rows are not listed");
// totals and field names
r = await call({ from: "2027-02-01", to: "2027-02-01" }, mk([row("f", "2027-02-01T08:00:00Z", "Europe/London"), { ...row("g", "2027-02-01T12:00:00Z", "Europe/London"), estimated: true, category: "out_healthy" }]));
ok(r.body.days[0].totals.kcal === 1000 && r.body.days[0].totals.protein_g === 80, "totals add up");
ok(Object.keys(r.body.days[0].meals[0]).sort().join() === "carbs_g,category,estimated,fat_g,id,kcal,name,protein_g,slot,time", "meal fields are exactly the agreed set");
ok(r.body.days[0].meals[1].estimated === true && r.body.days[0].meals[1].category === "out_healthy", "estimated and category pass through");

// next planned meal
const plan = { days: { "2027-02-02": [{ slot: "Breakfast", name: "Granola bowl" }, { slot: "Lunch", name: "Chicken rice bowl" }, { slot: "Dinner", name: "Mince pasta" }] } };
r = await call({ from: "2027-02-02", to: "2027-02-02" }, mk([{ ...row("h", "2027-02-02T08:00:00Z", "Europe/London"), meal_slot: "breakfast", kcal: 600, protein: 30 }], "Europe/London", plan));
ok(r.body.next?.suggestion === "Chicken rice bowl" && /protein left today/.test(r.body.next.reason), "next is the first planned meal not yet logged");

// helpers
ok(localDate(new Date("2027-02-01T23:30:00Z"), "Asia/Kuala_Lumpur") === "2027-02-02", "localDate KL");
ok(isoWithOffset(zonedNoon("2027-03-28", "Europe/London"), "Europe/London") === "2027-03-28T12:00:00+01:00", "noon on the day the clocks change");
ok(eatenAtFor("2027-02-02", "Europe/London", new Date("2027-02-02T09:00:00Z")).toISOString() === "2027-02-02T09:00:00.000Z", "today keeps the real time");
ok(eatenAtFor("2027-02-01", "Asia/Kuala_Lumpur", new Date("2027-02-02T09:00:00Z")).toISOString() === "2027-02-01T04:00:00.000Z", "a past day is stamped at local noon");
ok(categoryOf({ status: "eaten" }) === "cooked" && categoryOf({ status: "swapped" }) === "home" && categoryOf({ status: "eaten", note: "home:[]" }) === "home" && categoryOf({ status: "ate_out" }, "healthy") === "out_healthy" && categoryOf({ status: "ate_out" }, "unhealthy") === "out_unhealthy", "categories");
ok(slotKey("Breakfast") === "breakfast" && slotKey("Extra 1") === "snack" && slotKey("Snack") === "snack" && slotKey("Shake") === "snack", "slot keys");

// the service key and the Zopro key never reach the browser bundle
if (fs.existsSync("dist/assets")) {
  const js = fs.readdirSync("dist/assets").filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync("dist/assets/" + f, "utf8")).join("\n");
  ok(!/SUPABASE_SERVICE_ROLE_KEY|ZOPRO_KEY|ZOPRO_USER_ID|service_role/.test(js), "built JS mentions a server-only key");
  for (const v of ["SUPABASE_SERVICE_ROLE_KEY", "ZOPRO_KEY"]) if (process.env[v]) ok(!js.includes(process.env[v]), `${v} value is in the bundle`);
} else console.log("  (no dist/ yet: bundle grep skipped; run npx vite build first)");
// and nothing under src/ may read them
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + "/" + e.name) : [d + "/" + e.name]));
for (const f of walk("src").filter((x) => /\.(jsx?|mjs)$/.test(x))) ok(!/SERVICE_ROLE|ZOPRO_KEY/.test(fs.readFileSync(f, "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")), `${f} reads a server-only key`);

console.log(fails ? `${fails} FAILURES` : "zopro: all checks held");
process.exit(fails ? 1 : 0);
