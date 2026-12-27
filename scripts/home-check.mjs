// Checks the home stock rules. Runs as part of `npm run check`.
import { countsOf, checkAdjust, eatenEntries, alreadyEaten, summarise, newVariety, packetMacros, homeLabel, packetsToNote, packetsFromNote, parseBulk } from "../src/lib/homeStock.js";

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
ok(!("rate" in s) && !("aheadOfPace" in s) && !("leftoverAtEnd" in s), "no projection and no ahead/behind");

// the planner's pace comes only from the stock that is actually left
s = summarise({ varieties: [{ id: "a", kind: "main" }], ledger: [start("a", 85)], today: "2027-01-11" });
ok(s.perWeekToSpread > 7 && s.perWeekToSpread < 7.8, `85 over the window is ~7.4 a week, got ${s.perWeekToSpread}`);
const gave = summarise({ varieties: [{ id: "a", kind: "main" }], ledger: [start("a", 85), { variety_id: "a", delta: -40, reason: "gave_away", log_date: "2027-01-20" }], today: "2027-01-20" });
ok(gave.perWeekToSpread < 4.5, `after giving 40 away it recalculates from what is left, got ${gave.perWeekToSpread}`);
const ateTwo = summarise({ varieties: [{ id: "a", kind: "main" }], ledger: [start("a", 85), { variety_id: "a", delta: -2, reason: "eaten", log_date: "2027-01-12" }], today: "2027-01-12" });
eq(ateTwo.packetsLeft, 83, "two eaten in one go");
s = summarise({ varieties: V, ledger: [start("bc", 40)], today: "2026-12-30" });
eq(s.phase, "before", "before the window"); eq(s.packetsLeft, 40, "stock before start");

// macros and names for a set of packets
const MV = [
  { id: "bc", name: "Butter chicken", kind: "main", kcal: 400, protein: 30, carbs: 20, fat: 20 },
  { id: "dl", name: "Kaali daal", kind: "daal", kcal: 200, protein: 12, carbs: 25, fat: 5 },
  { id: "pr", name: "Parathas", kind: "carb", kcal: 400, protein: 8, carbs: 50, fat: 18 },
];
const pm = packetMacros([{ varietyId: "bc", n: 2 }, { varietyId: "pr", n: 1 }], MV);
eq(pm.kcal, 1200, "two mains and a paratha packet"); eq(pm.protein, 68, "protein adds up");
eq(homeLabel([{ varietyId: "bc", n: 1 }], MV), "Butter chicken · from home", "single label");
eq(homeLabel([{ varietyId: "bc", n: 1 }, { varietyId: "dl", n: 1 }, { varietyId: "pr", n: 1 }], MV), "Butter chicken + kaali daal · from home", "pair label, carb not named");
eq(homeLabel([{ varietyId: "bc", n: 2 }], MV), "Butter chicken x2 · from home", "two of one");
const note = packetsToNote([{ varietyId: "bc", name: "Butter chicken", n: 2 }, { varietyId: "dl", name: "x", n: 0 }]);
eq(packetsFromNote(note).length, 1, "note keeps only used packets"); eq(packetsFromNote("plain text"), null, "ordinary notes are not home notes");

// bulk entry
const bulk = parseBulk("Palak paneer 8\n6 butter paneer\nKaali daal x5\nParathas - 12\nMeat curry (main) 4\n\nChana dal 3 (daal)\nBroken line");
eq(bulk.length, 7, "seven lines parsed");
eq(bulk[0].name + bulk[0].count + bulk[0].kind, "Palak paneer8main", "name then count");
eq(bulk[1].name + bulk[1].count, "Butter paneer6", "count then name");
eq(bulk[2].kind, "daal", "daal recognised from the name"); eq(bulk[3].kind, "carb", "parathas are carbs");
eq(bulk[5].kind, "daal", "bracket overrides"); eq(bulk[6].count, 0, "no number means zero, shown for him to fix");

// a new variety starts as an unverified estimate
const nv = newVariety({ name: " Palak paneer ", kind: "main" });
ok(nv.verified === false && nv.kcal > 0 && nv.name === "Palak paneer", "new variety is an unverified, trimmed estimate");

if (fails) { console.log(`home stock: ${fails} FAILED`); process.exit(1); }
console.log("home stock: all rules held");
