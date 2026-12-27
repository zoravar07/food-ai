// Checks the home stock rules. Runs as part of `npm run check`.
import { countsOf, checkAdjust, eatenEntries, alreadyEaten, summarise, newVariety, DEFAULT_WINDOW, BASELINE_PACKETS_PER_WEEK } from "../src/lib/homeStock.js";

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("  FAIL: " + m); } };
const eq = (a, b, m) => ok(a === b, `${m}: got ${a}, wanted ${b}`);

const V = [
  { id: "bc", name: "Butter chicken", kind: "main" },
  { id: "dl", name: "Kaali daal", kind: "daal" },
  { id: "pr", name: "Parathas", kind: "carb" },
  { id: "old", name: "Gone", kind: "main", archived: true },
];
const start = (id, n) => ({ variety_id: id, delta: n, reason: "start", log_date: "2027-01-11" });
let ledger = [start("bc", 20), start("dl", 10), start("pr", 12), start("old", 5)];

// counts are the sum of the ledger
let c = countsOf(ledger);
eq(c.bc, 20, "start count"); eq(c.pr, 12, "carb count");

// never below zero, whole numbers only
let threw = false; try { checkAdjust(c, "dl", -11); } catch { threw = true; } ok(threw, "can't take 11 off 10");
threw = false; try { checkAdjust(c, "dl", 1.5); } catch { threw = true; } ok(threw, "must be whole");
threw = false; try { checkAdjust(c, "dl", 0); } catch { threw = true; } ok(threw, "zero is not an adjustment");
checkAdjust(c, "dl", -10);

// eating a meal writes entries once; same date and slot is recognised
const rows = eatenEntries({ date: "2027-01-13", slot: "Dinner", packets: [{ varietyId: "bc", name: "Butter chicken", n: 1 }, { varietyId: "dl", name: "Kaali daal", n: 1 }] });
eq(rows.length, 2, "two packets, two rows");
ledger = ledger.concat(rows);
ok(alreadyEaten(ledger, "2027-01-13", "Dinner"), "recognises a logged meal");
ok(!alreadyEaten(ledger, "2027-01-13", "Lunch"), "other slot is free");
eq(countsOf(ledger).bc, 19, "stock went down by one");

// parathas are carb stock: they never count toward packets of food
let s = summarise({ varieties: V, ledger, today: "2027-01-12" });
eq(s.packetsLeft, 28, "mains + daals only (archived and carbs excluded)");
eq(s.carbPacketsLeft, 12, "parathas reported separately");
eq(s.rate.source, "assumed", "no measured pace yet");
eq(s.rate.perWeek, Math.round(BASELINE_PACKETS_PER_WEEK * 10) / 10, "baseline pace");

// before the window: nothing is eaten yet, pace is the assumption
s = summarise({ varieties: V, ledger: [start("bc", 40)], today: "2026-12-30", window: DEFAULT_WINDOW });
eq(s.phase, "before", "before the window"); eq(s.packetsLeft, 40, "stock before start");

// ahead of pace: 85 packets over the window needs ~7.4 a week
s = summarise({ varieties: [{ id: "a", kind: "main" }], ledger: [start("a", 85)], today: "2027-01-11" });
ok(s.paceNeeded > 7 && s.paceNeeded < 7.8, `needs ~7.4 a week, got ${s.paceNeeded}`);
ok(s.aheadOfPace, "ahead of pace at the baseline");
ok(s.leftoverAtEnd > 30, `baseline leaves a lot over, got ${s.leftoverAtEnd}`);

// a measured pace takes over after a week: 6 packets eaten in 8 days
const eatLog = [start("a", 85), ...[12, 13, 14, 15, 16, 17].map((d) => ({ variety_id: "a", delta: -1, reason: "eaten", log_date: `2027-01-${d}`, slot: "Dinner" }))];
s = summarise({ varieties: [{ id: "a", kind: "main" }], ledger: eatLog, today: "2027-01-18" });
eq(s.rate.source, "logged", "uses the logged pace after a week");
ok(s.rate.perWeek > 4 && s.rate.perWeek < 6, `pace from 6 in 8 days, got ${s.rate.perWeek}`);

// giveaways lower the stock and the pace needed recalculates
const before = summarise({ varieties: [{ id: "a", kind: "main" }], ledger: [start("a", 85)], today: "2027-01-11" }).paceNeeded;
const after = summarise({ varieties: [{ id: "a", kind: "main" }], ledger: [start("a", 85), { variety_id: "a", delta: -20, reason: "gave_away", log_date: "2027-01-20" }], today: "2027-01-20" }).paceNeeded;
ok(after < before, "giving some away lowers the pace needed");

// a new variety starts as an unverified estimate
const nv = newVariety({ name: " Palak paneer ", kind: "main" });
ok(nv.verified === false && nv.kcal > 0 && nv.name === "Palak paneer", "new variety is an unverified, trimmed estimate");

if (fails) { console.log(`home stock: ${fails} FAILED`); process.exit(1); }
console.log("home stock: all rules held");
