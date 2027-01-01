import React, { useState, useEffect, useRef, useCallback } from "react";
import { analyseDay, targetsFor, GOALS } from "./lib/macroEngine.js";
import { generateFirstShop, FIRST_SHOP_TILL_MAX } from "./lib/firstShop.js";
import { kitchenSections, kitchenEmpty, kitchenBlank, shopMode } from "./lib/kitchen.js";
import { generateWeek, proteinCounts, templates, EAT_OUT, interpretRules, excludeDisliked, excludeIngredients, mergeBlocked, trimToBudget, weekCost, rebalanceAfterSwap, setMealOnDay, appliedRules, fitsDay, parseOut, refitPlan, weeklyOverCap, setPlannerSettings, rareUsedIn, reconcileHomeMeals } from "./lib/mealPlanner.js";
import { normaliseSettings, plannerSettings, withHomePerWeek, nextWeekday, SPICE_LABELS, REPEAT_CHOICES } from "./lib/settings.js";
import { buildGroceryList } from "./lib/groceryListGenerator.js";
import { allIngredients, kitchenAmount, macrosFor, products } from "./lib/foodDatabase.js";
import { catalogue } from "./lib/catalogue.js";
import { recipes, HOB } from "./lib/recipes.js";
import HomeStock, { HomeFoodSheet, HomeMealSheet, Stepper } from "./components/HomeStock.jsx";
import { packetMacros, homeLabel, packetsToNote, packetsFromNote, summarise as summariseHome, homePlanOptions, paceWeek, windowFrom, DEFAULT_WINDOW as HOME_WINDOW } from "./lib/homeStock.js";
import { askAssistant } from "./lib/assistant.js";
import * as store from "./lib/store.js";
import { DAY_NAMES, DAY_NAMES_LONG, iso, weekStartFor, dateForDay, weekLabel,
         todayIndex, dayOffsetToday, daysFrom, resolveAnchor } from "./lib/weeks.js";
import { shopView } from "./lib/shopView.js";
import { shopRecord, shopKind, shopLines, shopSpend, hasActual, byMonth, monthTotal, SHOP_KINDS } from "./lib/shopLog.js";
import * as ops from "./lib/weekOps.js";
import { engineState, toPlan } from "./lib/flexApp.js";
import { PORTIONS, SCOOPED, CHECK_LEVELS, fullOf, addDays as addDaysIso } from "./lib/quantities.js";
import { MealSheet, WarnSheet, PortionSheet, ShopCheckSheet } from "./components/FlexWeek.jsx";
import { Icon, Illus, mealKind, DayDial } from "./components/Kit.jsx";
import { motion, AnimatePresence, Roll, Bar, Bump, SwipeDay, Flights, RecipeShell, Parallax } from "./components/Motion.jsx";

const t = {
  bg: "#EFEEF7", panel: "#FFFFFF", card: "#FFFFFF", cardHi: "#E8E2FF",
  line: "#E1E0EE", text: "#161838", soft: "#484B6E", dim: "#686B8C",
  teal: "#1E8F63", amber: "#A8580F", peri: "#6D4AFF", coral: "#C2413B", violet: "#7A4FD6",
  ink: "#171A4A", ink2: "#232766", inkText: "#C4C6EE", mint: "#2CB67D",
  shadow: "0 1px 2px rgba(23,26,74,.05), 0 8px 24px rgba(23,26,74,.07)",
};
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, sans-serif';
const AISLE = { produce: "Fruit & veg", meat: "Meat & fish", chilled: "Chilled", bakery: "Bakery", frozen: "Frozen", cupboard: "Cupboard" };
// The AI chat is parked behind a flag, off by default. To bring it back, set
// VITE_AI_ENABLED=true (Vercel env or .env) and redeploy. Nothing is deleted.
const AI_ON = import.meta.env.VITE_AI_ENABLED === "true";
// Four tabs and a log button. The kitchen (pantry) lives inside Shop as a second view.
const TABS_L = [{ id: "groceries", label: "Shop", icon: "shopping-bag" }, { id: "plan", label: "Plan", icon: "calendar-dots" }];
const TABS_R = [{ id: "home", label: "Freezer", icon: "snowflake" }, { id: "settings", label: "Goals", icon: "target" }];

// A log row holds a REAL estimate once it has macros on it — that only happens
// when the AI worked them out from what he actually ate. The planned meal's
// numbers must never quietly replace those, so both meal-card buttons check
// this before writing. See mark() and confirmAteOut().
// The one place targets come from: stats and goal, then any numbers he pinned.
const calculateTargets = (p) => targetsFor(p, store.prefFrom(p, "target_override", {}));

const hasEstimate = (log) => log?.status === "ate_out" && Number(log?.kcal) > 0;

/* ---------------- shared bits ---------------- */
const Btn = ({ children, onClick, kind = "ghost", size = "md", style = {}, ...p }) => {
  const base = { border: "none", borderRadius: 999, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" };
  const kinds = {
    primary: { background: t.peri, color: "#fff" },
    good: { background: t.peri, color: "#fff" },
    ghost: { background: "transparent", color: t.soft, boxShadow: `inset 0 0 0 1px ${t.line}` },
    solid: { background: t.cardHi, color: "#3B22C4" },
    danger: { background: "transparent", color: t.coral, boxShadow: "inset 0 0 0 1px rgba(194,65,59,.4)" },
  };
  const sizes = { sm: { padding: "0 14px", minHeight: 40, fontSize: 14 }, md: { padding: "0 18px", minHeight: 46, fontSize: 15 }, lg: { padding: "0 22px", minHeight: 54, fontSize: 17 } };
  return <button className="press" onClick={onClick} style={{ ...base, ...kinds[kind], ...sizes[size], ...style }} {...p}>{children}</button>;
};

function MacroBar({ label, value, target, unit, color }) {
  const pct = Math.min(100, (value / target) * 100);
  return (
    <div style={{ flex: "1 1 140px", minWidth: 120 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 5 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
        <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 12, color: value > target * 1.08 ? t.amber : t.soft }}>
          {Math.round(value)}<span style={{ color: t.dim }}>/{target}{unit}</span>
        </span>
      </div>
      <div style={{ height: 7, background: t.line, borderRadius: 4, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 4, transition: "width .4s" }} />
      </div>
    </div>
  );
}

/* ---------------- recipe page ---------------- */
/** A hob setting inside a recipe step. Tapping it opens a small editor;
 *  saving stores the corrected number for that technique everywhere. */
function HobSetting({ k, hob, onHob }) {
  const def = HOB[k];
  const level = hob[k] ?? def.level;
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(level);
  const changed = hob[k] !== undefined && hob[k] !== def.level;
  return (
    <span style={{ display: "inline" }}>
      <button onClick={() => { setV(level); setOpen(!open); }}
        style={{ display: "inline", border: `1px solid ${changed ? t.teal : t.amber}`, background: changed ? "rgba(30,143,99,.12)" : "rgba(168,88,15,.12)", color: changed ? t.teal : t.amber, borderRadius: 7, padding: "0 6px", fontSize: 14.5, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
        {level}/9
      </button>
      {open && (
        <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", background: t.card, boxShadow: t.shadow, borderRadius: 12, padding: "10px 12px", margin: "8px 0" }}>
          <span style={{ fontSize: 13, color: t.soft, flexBasis: "100%" }}>{def.label}. My starting guess was {def.level}/9.</span>
          <Btn size="sm" kind="solid" onClick={() => setV(Math.max(1, v - 1))}>−</Btn>
          <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 17, fontWeight: 700, minWidth: 34, textAlign: "center" }}>{v}/9</span>
          <Btn size="sm" kind="solid" onClick={() => setV(Math.min(9, v + 1))}>+</Btn>
          <Btn size="sm" kind="primary" onClick={() => { onHob(k, v); setOpen(false); }}>Use {v} from now on</Btn>
          {changed && <Btn size="sm" kind="ghost" onClick={() => { onHob(k, null); setOpen(false); }}>Reset</Btn>}
        </span>
      )}
    </span>
  );
}

/** A recipe step with its {hob} markers turned into settings. */
function Step({ text, hob, onHob }) {
  const parts = text.split(/\{(\w+)\}/);
  return parts.map((p, i) => (i % 2 && HOB[p] ? <HobSetting key={i} k={p} hob={hob} onHob={onHob} /> : <React.Fragment key={i}>{p}</React.Fragment>));
}

function RecipePage({ meal, from, onBack, hob = {}, onHob = () => {} }) {
  const sc = useRef(null);
  const r = recipes[meal.id];
  const usesHob = (r?.steps || []).some((s) => /\{\w+\}/.test(s));
  const mac = analyseDay([meal], allIngredients);
  const tile = { background: t.card, borderRadius: 24, boxShadow: t.shadow };
  const h = { fontSize: 17, fontWeight: 600, margin: "0 0 4px", letterSpacing: "-.01em" };
  return (
    <RecipeShell from={from} innerRef={sc} style={{ position: "fixed", inset: 0, background: t.bg, zIndex: 200, overflowY: "auto", WebkitOverflowScrolling: "touch", overscrollBehavior: "contain", fontFamily: FONT, color: t.text }}>
      <div style={{ background: t.ink, height: "calc(250px + env(safe-area-inset-top))", padding: "calc(env(safe-area-inset-top) + 48px) 70px 0", position: "relative", overflow: "hidden" }}>
        <button aria-label="Back" onClick={onBack} className="press" style={{ position: "absolute", top: "calc(env(safe-area-inset-top) + 6px)", left: 14, width: 44, height: 44, borderRadius: 22, border: "none", background: "rgba(255,255,255,.14)", color: "#fff", display: "grid", placeItems: "center" }}><Icon name="caret-left" size={22} /></button>
        <Parallax scrollRef={sc} style={{ height: "100%", filter: "drop-shadow(0 12px 18px rgba(0,0,0,.3))" }}><Illus kind={mealKind(meal)} id="recipe" /></Parallax>
      </div>

      <div style={{ padding: "18px 16px 0", paddingBottom: "calc(env(safe-area-inset-bottom) + 60px + var(--toast-h, 0px))", maxWidth: 560, margin: "0 auto" }}>
        <div style={{ fontSize: 14, color: t.soft, marginBottom: 4 }}>{meal.slot}{meal.time ? `, ${meal.time} minutes` : ""}</div>
        <h1 style={{ fontSize: 27, fontWeight: 600, letterSpacing: "-.025em", margin: "0 0 14px", lineHeight: 1.15, textWrap: "balance" }}>{meal.name}</h1>
        {r?.blurb && <p style={{ fontSize: 16, lineHeight: 1.55, margin: "0 0 18px", color: t.soft }}>{r.blurb}</p>}

        <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr", gap: 10, marginBottom: 12 }}>
          <div className="tile ink" style={{ padding: 14 }}><div style={{ fontSize: 13, color: t.inkText }}>Energy</div><div style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-.03em" }}>{mac.kcal}<span style={{ fontSize: 13, fontWeight: 400 }}> kcal</span></div></div>
          <div style={{ ...tile, padding: 14 }}><div style={{ fontSize: 13, color: t.soft }}>Protein</div><div style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-.03em" }}>{mac.protein}<span style={{ fontSize: 13, fontWeight: 400, color: t.soft }}> g</span></div></div>
          <div style={{ ...tile, padding: 14 }}><div style={{ fontSize: 13, color: t.soft }}>Carbs, fat</div><div style={{ fontSize: 20, fontWeight: 600, letterSpacing: "-.02em", marginTop: 3 }}>{mac.carbs}, {mac.fat}<span style={{ fontSize: 13, fontWeight: 400, color: t.soft }}> g</span></div></div>
        </div>

        <div style={{ ...tile, padding: "14px 18px", marginBottom: 12 }}>
          <h2 style={h}>What you need</h2>
          {(meal.items || []).map(([id, qty], i) => {
            const ing = allIngredients.find((x) => x.id === id);
            if (!ing) return null;
            const mm = macrosFor(id, qty);
            return (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, padding: "12px 0", borderTop: i ? `1px solid ${t.line}` : "none" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>{kitchenAmount(id, qty)}</div>
                  <div style={{ fontSize: 13.5, color: t.soft, marginTop: 1 }}>{ing.name}</div>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0, fontSize: 13.5, color: t.soft }}>{mm.kcal} kcal, {mm.protein} g</div>
              </div>
            );
          })}
        </div>

        {r?.steps && (
          <div style={{ ...tile, padding: "14px 18px", marginBottom: 12 }}>
            <h2 style={h}>Method</h2>
            {usesHob && <div style={{ fontSize: 13.5, color: t.soft, lineHeight: 1.5, margin: "2px 0 8px" }}>Hob numbers are for a 1 to 9 induction hob. They're my estimates, not tested on yours. If one is too hot or too gentle, tap it and change it; the new number is used in every recipe with that step.</div>}
            {r.steps.map((st, i) => (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "36px 1fr", gap: 12, padding: "14px 0", borderTop: i ? `1px solid ${t.line}` : "none" }}>
                <div style={{ width: 36, height: 36, borderRadius: 12, background: t.ink, color: "#fff", display: "grid", placeItems: "center", fontWeight: 600 }}>{i + 1}</div>
                <div style={{ fontSize: 16, lineHeight: 1.55, paddingTop: 5 }}><Step text={st} hob={hob} onHob={onHob} /></div>
              </div>
            ))}
          </div>
        )}

        {r?.tip && (
          <div style={{ background: "rgba(168,88,15,.09)", borderRadius: 24, padding: "16px 18px" }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: t.amber, marginBottom: 6 }}>Worth knowing</div>
            <div style={{ fontSize: 15.5, lineHeight: 1.55 }}>{r.tip}</div>
          </div>
        )}
      </div>
    </RecipeShell>
  );
}

/* ---------------- meal card ---------------- */
const tileStyle = { background: t.card, borderRadius: 24, boxShadow: t.shadow, padding: "14px 16px 14px" };
const chipBtn = { flex: "0 0 auto", padding: "0 14px", minHeight: 40 };

function MealCard({ meal, log, onOpen, onMark, onHome, onChange, onEatHome, onChangeHome, mark, readOnly, missing = [] }) {
  if (meal.home) {
    // Two freezer dishes and a carb (or one dish and a sweet potato). The dishes come off the Freezer count when he logs it;
    // rice, naan or sweet potato are on the shop list and come off the kitchen.
    const eaten = log?.status === "eaten" && packetsFromNote(log.note);
    const extra = (meal.items || []).length ? "Its rice, naan or sweet potato is on the shop list." : "Nothing is bought for it.";
    return (
      <div style={{ ...tileStyle, boxShadow: "inset 0 0 0 1.5px #D5D2EA" }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: t.soft, marginBottom: 3 }}>{meal.slot}</div>
        <div style={{ fontSize: 17, fontWeight: 600, color: t.text }}>{meal.name}</div>
        <div style={{ fontSize: 13, color: t.dim, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>{eaten ? `Eaten. ${Math.round(log.kcal)} kcal, ${Math.round(log.protein)} g protein.` : `About ${meal.kcal} kcal, ${meal.protein} g protein (estimate). ${extra}`}</div>
        {!readOnly && <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          {eaten
            ? <Btn size="sm" kind="ghost" style={chipBtn} onClick={() => onMark(meal, null)}>Clear</Btn>
            : <>{onEatHome && <Btn size="sm" kind="solid" style={chipBtn} onClick={() => onEatHome(meal)}>I ate it</Btn>}{onChangeHome && <Btn size="sm" kind="ghost" style={chipBtn} onClick={() => onChangeHome(meal)}>Change</Btn>}</>}
        </div>}
      </div>
    );
  }
  if (meal.eatOut) {
    // Left open on purpose: nothing is bought for it. If he logs what he had,
    // it counts; if plans change he can put the meal back.
    const logged = log?.status === "ate_out";
    return (
      <div style={{ ...tileStyle, boxShadow: "inset 0 0 0 1.5px #D5D2EA", background: "transparent" }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: t.soft, marginBottom: 3 }}>{meal.slot}</div>
        <div style={{ fontSize: 17, fontWeight: 600, color: logged ? t.text : t.soft }}>{logged && log?.meal_name ? log.meal_name : meal.skipped ? "Skipped" : mark === "event" ? "Event" : mark === "late" ? "Late" : mark === "out" ? `${meal.slot} out` : "Eating out"}</div>
        <div style={{ fontSize: 13, color: t.dim, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
          {logged ? `${Math.round(log?.kcal || 0)} kcal, ${Math.round(log?.protein || 0)} g protein` : "Nothing is bought for this one. Its food stays in the kitchen."}
        </div>
        {!readOnly && (
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <Btn size="sm" kind="solid" style={chipBtn} onClick={() => onMark(meal, "ate_out")}>{logged ? "Edit" : "Log what I had"}</Btn>
            {onHome && <Btn size="sm" kind="solid" style={chipBtn} onClick={() => onHome(meal)}>Home food</Btn>}
          </div>
        )}
        {onChange && !readOnly && !logged && (
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <Btn size="sm" kind="ghost" style={chipBtn} onClick={() => onChange(meal)}>Change</Btn>
          </div>
        )}
      </div>
    );
  }
  const done = log?.status === "eaten", ateOutNow = log?.status === "ate_out", home = log?.status === "swapped";
  const out = ateOutNow || home;   // the log holds what was really eaten, not the plan
  const kcal = Math.round(out ? (log?.kcal || 0) : meal.kcal);
  const protein = Math.round(out ? (log?.protein || 0) : meal.protein);
  return (
    <div data-card style={{ ...tileStyle, opacity: log?.status === "skipped" ? .55 : 1, boxShadow: missing.length && !out ? `inset 0 0 0 1.5px rgba(194,65,59,.45), ${t.shadow}` : t.shadow }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
        <button aria-label={done ? "Eaten, tap to undo" : "Mark as eaten"} onClick={() => !readOnly && onMark(meal, done ? null : "eaten")}
          style={{ background: "none", border: "none", padding: 0, margin: "-8px 2px -8px -8px", width: 48, height: 48, flexShrink: 0, display: "grid", placeItems: "center", opacity: readOnly ? .4 : 1 }}>
          <span style={{ width: 28, height: 28, borderRadius: 14, border: `2px solid ${done ? t.mint : "#B9B8D4"}`, background: done ? t.mint : "transparent", color: "#fff", fontSize: 15, fontWeight: 700, display: "grid", placeItems: "center" }}>{done ? "✓" : ""}</span>
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: t.soft, marginBottom: 2 }}>{meal.slot}{meal.time ? `, ${meal.time} min` : ""}</div>
          <div onClick={(e) => onOpen(meal, e.currentTarget)} style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.25, cursor: "pointer", textWrap: "balance" }}>
            {out && log?.meal_name ? log.meal_name : meal.name}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 5 }}>
            <span style={{ fontSize: 13.5, color: t.text, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{kcal} kcal, {protein} g protein</span>
            {ateOutNow && <span style={{ fontSize: 12.5, color: t.amber, fontWeight: 600 }}>ate out</span>}
            {home && <span style={{ fontSize: 12, color: t.teal, fontWeight: 700, background: "rgba(30,143,99,.12)", borderRadius: 100, padding: "2px 9px" }}>home</span>}
            {missing.length > 0 && !out && <span style={{ fontSize: 12.5, color: t.coral, fontWeight: 600 }}>out of {missing.join(" & ").toLowerCase()}</span>}
          </div>
        </div>
      </div>

      {(!readOnly) && (
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          {!out && <Btn size="sm" kind="solid" style={chipBtn} onClick={(e) => onOpen(meal, e.currentTarget)}>Recipe</Btn>}
          {!out && onChange && !readOnly && !done && <Btn size="sm" kind="solid" style={chipBtn} onClick={() => onChange(meal)}>Change</Btn>}
          {!readOnly && <Btn size="sm" kind="solid" style={{ ...chipBtn, color: out ? t.amber : "#3B22C4" }}
            onClick={() => onMark(meal, ateOutNow && !hasEstimate(log) ? null : "ate_out")}>{ateOutNow ? "Edit" : "Ate out"}</Btn>}
          {!readOnly && onHome && !ateOutNow && <Btn size="sm" kind="solid" style={chipBtn} onClick={() => onHome(meal)}>{home ? "Change" : "Home food"}</Btn>}
          {!readOnly && log?.status === "skipped" && <Btn size="sm" kind="ghost" style={chipBtn} onClick={() => onMark(meal, null)}>Unskip</Btn>}
          {!readOnly && (ateOutNow || home) && <Btn size="sm" kind="ghost" style={chipBtn} onClick={() => onMark(meal, null)}>Clear</Btn>}
        </div>
      )}
    </div>
  );
}

/* ================= APP ================= */
function App({ session }) {
  const [tab, setTab] = useState("plan");
  const [profile, setProfile] = useState(store.DEFAULT_PROFILE);
  const [targets, setTargets] = useState(() => calculateTargets(store.DEFAULT_PROFILE));
  const [weekOffset, setWeekOffset] = useState(0);
  const [shopOffset, setShopOffset] = useState(0);
  const [dayIdx, setDayIdx] = useState(0);
  const [weeks, setWeeks] = useState({});          // { "2026-08-24": plan }
  const [grocery, setGrocery] = useState(null);
  const [logs, setLogs] = useState({});
  const [pantry, setPantry] = useState([]);
  const [rules, setRules] = useState([]);
  const [haveEnough, setHaveEnough] = useState([]);
  // "Skip this shop": ingredients taken off one week's list, so the planner leaves out the meals that need them.
  // Kept on this device, per week (it is a decision about one shop, not a setting).
  const [skips, setSkips] = useState(() => { try { return JSON.parse(localStorage.getItem("hv-skips") || "{}"); } catch { return {}; } });
  const skipsFor = (key) => skips[key] || [];
  const blockedFor = (prof, key) => mergeBlocked(excludeDisliked(prof.dislikes || []), excludeIngredients(skipsFor(key)));
  const [checked, setChecked] = useState({});
  const [custom, setCustom] = useState([]);
  const [openMeal, setOpenMeal] = useState(null);
  const [openFrom, setOpenFrom] = useState(null);   // the card the recipe grows out of
  const swipeDir = useRef(0);
  const [flights, setFlights] = useState([]);
  const [guide, setGuide] = useState({});
  const [chat, setChat] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // The assistant has its own flag. Sharing `busy` meant a slow or dead
  // assistant greyed out plan generation and the Shop tab until it gave up.
  const [thinking, setThinking] = useState(false);
  const [toast, setToast] = useState(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [ateOut, setAteOut] = useState(null);
  const [ateOutText, setAteOutText] = useState("");
  const [ateOutKind, setAteOutKind] = useState("healthy");   // healthy | unhealthy: what he reckons the meal was
  const [overwrite, setOverwrite] = useState(null);
  const [home, setHome] = useState({ varieties: [], ledger: [], loaded: false, needsSetup: false });
  const [homeMealSheet, setHomeMealSheet] = useState(null);   // { meal, key, di } changing one planned home meal
  const [homeSheet, setHomeSheet] = useState(null);   // { meal, date, mode } picking packets from a plan card
  const [manualSheet, setManualSheet] = useState(null); // { date } log something else
  // Snacks he did not plan (biscuits, a chocolate bar). Saved on this device, one tap to log.
  const [snackPresets, setSnackPresets] = useState(() => {
    try { const s = JSON.parse(localStorage.getItem("hv-snack-presets") || "null"); if (Array.isArray(s)) return s; } catch {}
    return [{ name: "Biscuits (2)", kcal: 140, protein: 2 }, { name: "Chocolate bar", kcal: 230, protein: 3 }];
  });
  const savePresets = (next) => { setSnackPresets(next); try { localStorage.setItem("hv-snack-presets", JSON.stringify(next)); } catch {} };
  const [logSheet, setLogSheet] = useState(false);       // the centre + button
  const [ateOutNum, setAteOutNum] = useState({ kcal: "", protein: "" });
  const [undoStack, setUndoStack] = useState([]);   // most recent undoable action first
  const toastTimer = useRef(null), toastEl = useRef(null);
  const undoRef = useRef([]);                      // same list, readable synchronously
  const [undoIdx, setUndoIdx] = useState(0);       // which change the arrows are parked on
  const [pantryCheck, setPantryCheck] = useState(null);
  const [shopped, setShopped] = useState([]);      // week_starts already shopped for
  const [booted, setBooted] = useState(false);
  const [bootError, setBootError] = useState(null);
  const [shopCheckOff, setShopCheckOff] = useState(false);
  const [confirmToday, setConfirmToday] = useState(false);
  const [restartShop, setRestartShop] = useState(false);   // "Big restart shop": plan as if the kitchen were empty
  // The flexible week: the meal sheet, the heads-up after a change, the portion question, the quick check before a shop.
  const readMap = (k) => { try { return JSON.parse(localStorage.getItem(k) || "{}"); } catch { return {}; } };
  const [flexSheet, setFlexSheet] = useState(null);     // { di, slot, offset }
  const [flexWarn, setFlexWarn] = useState(null);       // { warnings, state, key, offset }
  const [portionAsk, setPortionAsk] = useState(null);   // the meal being logged
  const [shopCheck, setShopCheck] = useState(null);     // scooped rows to ask about
  const [frozen, setFrozen] = useState(() => readMap("hv-frozen"));   // { ingredientId: date it went in the freezer }
  const [fullMap, setFullMap] = useState(() => readMap("hv-full"));   // { ingredientId: amount at Delivered }
  const saveMap = (k, setter) => (m) => { setter(m); try { localStorage.setItem(k, JSON.stringify(m)); } catch {} };
  const putFrozen = saveMap("hv-frozen", setFrozen), putFull = saveMap("hv-full", setFullMap);
  // Weeks planned as a first shop (stock-up, up to £90): the first one, any Big restart shop, any shop with an empty kitchen.
  const [firstKeys, setFirstKeys] = useState(() => { try { return JSON.parse(localStorage.getItem("hv-first-shops") || "[]"); } catch { return []; } });
  const markFirst = (key, on) => setFirstKeys((ks) => {
    const next = on ? (ks.includes(key) ? ks : [...ks, key]) : ks.filter((k) => k !== key);
    try { localStorage.setItem("hv-first-shops", JSON.stringify(next)); } catch {}
    return next;
  });
  // Weeks started as a "Big restart shop", so the shop record says so.
  const markRestart = (key, on) => { try { const ks = JSON.parse(localStorage.getItem("hv-restart-shops") || "[]").filter((k) => k !== key); localStorage.setItem("hv-restart-shops", JSON.stringify(on ? [...ks, key] : ks)); } catch {} };
  const isRestart = (key) => { try { return JSON.parse(localStorage.getItem("hv-restart-shops") || "[]").includes(key); } catch { return false; } };
  // The date the groceries ARRIVE. The plan, the shelf-life order and "use by" all count from it.
  const [deliveryDate, setDeliveryDate] = useState(() => iso(new Date(Date.now() + 86400000)));
  // Order marks ("substituted") per shop, kept on this device like Skip. "Not available" is Skip.
  const [orderMarks, setOrderMarks] = useState(() => { try { return JSON.parse(localStorage.getItem("hv-order") || "{}"); } catch { return {}; } });
  const markedSub = (key, id) => Boolean(orderMarks[key]?.[id]);
  const toggleSub = (key, id) => {
    const cur = { ...(orderMarks[key] || {}) };
    if (cur[id]) delete cur[id]; else cur[id] = true;
    const next = { ...orderMarks, [key]: cur };
    setOrderMarks(next);
    try { localStorage.setItem("hv-order", JSON.stringify(next)); } catch {}
  };
  const startingShop = useRef(false);
  const [confirmShop, setConfirmShop] = useState(null);
  const chatEnd = useRef(null);
  useEffect(() => { document.querySelector(".scroll")?.scrollTo(0, 0); }, [tab]);
  const pendingLog = useRef(null);   // where an AI macro estimate must land
  const autoPlanned = useRef(new Set());  // weeks already auto-generated this session
  const shopping = useRef(false);        // guards a double-tap stocking twice
  const lastSettings = useRef(null);

  // The week starts on the day he last shopped. Before the first shop that's the
  // date he expects to shop; failing that, today, so there is always a week to
  // show. One value, resolved here, and every week calculation takes it.
  const savedPlanSettings = store.prefFrom(profile, "plan_settings", {});
  const planSettings = normaliseSettings(savedPlanSettings, profile.budget_cap);
  const anchor = resolveAnchor({
    lastShopDate: shopped[0]?.week_start,
    // Before the first shop the week starts on the delivery day he chose in Settings, if he chose one.
    firstShopDate: savedPlanSettings.deliveryDay ? nextWeekday(planSettings.deliveryDay, iso(new Date())) : undefined,
  });
  setPlannerSettings(planSettings);            // cook time, spice and repeat limits for every pick, swaps too
  const DAYS = daysFrom(anchor);              // e.g. a Tuesday shop -> Tue…Mon
  const pins = store.prefFrom(profile, "target_override", {});
  const autoTargets = targetsFor(profile, {});
  const hob = store.prefFrom(profile, "hob_overrides", {});
  const DAY_ORDER_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const sinceShop = dayOffsetToday(anchor);   // <0 not started, 0-6 in plan, >6 overdue
  const preFirstShop = booted && shopped.length === 0;
  // Past the end of the plan he bought. The cycle advances when he shops, never
  // because time passed, so rather than rolling him into a week nothing was
  // bought for, those days show as unplanned and he's offered a way forward.
  const overdue = booted && !preFirstShop && sinceShop > 6;

  // "This week" is wrong for a week that hasn't started: before the first shop
  // the anchor is a date in the future, so offset 0 is his FIRST week, not this
  // one, and the labels say so.
  const labelFor = (offset) => {
    if (!preFirstShop) return weekLabel(offset, anchor);
    if (offset === 0) return "Your first week";
    if (offset === 1) return "The week after";
    return weekLabel(offset, anchor);
  };

  const wsKey = weekStartFor(weekOffset, anchor);
  const plan = weeks[wsKey] || null;
  const day = plan?.[dayIdx] || null;

  // The shop tracks its own week. It used to read whatever week the Plan
  // calendar happened to be showing, so scrolling back to today silently
  // swapped next week's list — the one you just generated — for the week
  // you'd already shopped.
  const shopKey = weekStartFor(shopOffset, anchor);
  const shopPlan = weeks[shopKey] || null;
  const shopRow = (offset) => shopped.find((r) => r.week_start === weekStartFor(offset, anchor)) || null;
  // A week started with "I'm shopping today" is the live week but isn't bought
  // until "Delivered" stamps it.
  const isShopped = (offset) => Boolean(shopRow(offset)?.shopped_at);

  // Everything the Shop tab shows and allows comes out of one pure function, so
  // the cursor and the clock can't quietly get mixed up in a JSX ternary.
  // weekStartFor(0, anchor) is the ONLY place the real week enters this decision.
  const view = shopView({
    weekStart: shopKey,
    realWeekStart: weekStartFor(0, anchor),
    label: labelFor(shopOffset),
    hasPlan: Boolean(shopPlan),
    bought: isShopped(shopOffset),
    boughtOn: shopRow(shopOffset)?.shopped_at?.slice(0, 10) || null,
    itemCount: grocery?.items.length || 0,
  });
  // Ingredients the pantry says are gone. Something never bought has no pantry
  // row at all — that's unknown, not out, so it is deliberately not flagged.
  const outOfStock = new Set(
    pantry.filter((p) => p.category !== "cupboard" && Number(p.quantity) <= 0).map((p) => p.ingredient_id)
  );
  /** Ingredients a meal needs that the kitchen has run out of. Only meaningful
   *  for days still to come in a week already shopped for — that plan assumed
   *  the food was there, and now it isn't. */
  const missingFor = (meal, offset, dIdx) => {
    if (offset !== 0 || dIdx < todayIndex(anchor) || !isShopped(0)) return [];
    return (meal.items || [])
      .filter(([id]) => id !== "whey" && outOfStock.has(id))
      .map(([id]) => allIngredients.find((x) => x.id === id)?.name || id);
  };
  // The draft is the first week that hasn't been bought for. Settings changes
  // regenerate this one and never a week whose food is already in the kitchen.
  const draftOffset = isShopped(0) ? 1 : 0;

  useEffect(() => { boot(); }, []);
  // Coming back to the app after a while re-reads everything from the server, so what is on screen is never
  // an old copy. A home-screen app resumes rather than reloads, which is how stale data used to survive.
  const bootRef = useRef(boot); bootRef.current = boot;
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 20000) { hiddenAt = 0; bootRef.current(); }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  // dayIdx starts at 0 because the anchor isn't known until the profile and shop
  // history load; snap to the real day once it is, and only while viewing now.
  useEffect(() => {
    if (booted && weekOffset === 0 && sinceShop >= 0 && sinceShop <= 6) setDayIdx(sinceShop);
    /* eslint-disable-next-line */
  }, [booted, anchor]);
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [chat, thinking]);

  // Shop day. Keyed off the real device date — not dayIdx, which follows
  // whatever day you happen to be looking at in the calendar — and remembered
  // per date so it asks once on the Sunday, not every time the app opens.
  useEffect(() => {
    // Nothing to check against an empty kitchen.
    if (preFirstShop || !booted) return;
    const now = new Date();
    if (now.getDay() !== 0) return;
    const today = iso(now);
    try { if (localStorage.getItem("hv_pantry_check") === today) return; } catch { return; }
    setPantryCheck(today);
  }, [booted, preFirstShop]);

  // He shops on Sunday. If it's Tuesday and this week still reads as unbought,
  // either he hasn't been yet or he went and forgot to tap "Delivered" —
  // and in that second case the pantry is stale, so every list netted against it
  // is wrong and nothing currently notices.
  const staleShop = booted && !preFirstShop && !shopCheckOff && todayIndex(anchor) >= 2
    && Boolean(weeks[weekStartFor(0, anchor)]) && !isShopped(0);

  useEffect(() => {
    try { setShopCheckOff(localStorage.getItem("hv_shop_check") === weekStartFor(0, anchor)); } catch {}
  }, [booted]);

  function dismissShopCheck() {
    try { localStorage.setItem("hv_shop_check", weekStartFor(0, anchor)); } catch {}
    setShopCheckOff(true);
  }

  function dismissPantryCheck(goToPantry) {
    try { localStorage.setItem("hv_pantry_check", pantryCheck); } catch {}
    setPantryCheck(null);
    if (goToPantry) setTab("pantry");
  }

  /** "Logged" and "log cleared" said nothing about what changed. Every entry in
   *  Changes names the day, the slot and the outcome so it reads as a sentence. */
  const dayName = (offset, dIdx) => dateForDay(offset, dIdx, anchor).toLocaleDateString("en-GB", { weekday: "long" });
  const slotOf = (meal) => meal.slot.toLowerCase();

  /** Hand the chat an editable starting line rather than firing a swap blind. */
  function replaceMeal(meal) {
    setInput(`Replace ${meal.name} on ${DAYS[dayIdx]} with: `);
    setTab("ai");
  }

  async function boot() {
    setBootError(null);
    try {
      // Profile and shop history first, because together they decide which
      // dates "this week" covers. This used to read the week before the shop
      // history had loaded, so it looked under today's date, found nothing,
      // and generated and saved a fresh plan on almost every launch.
      const [p, done] = await Promise.all([store.getProfile(), store.getShoppedWeeks()]);
      const a = resolveAnchor({ lastShopDate: done[0]?.week_start });
      const curKey = weekStartFor(0, a), prevKey = weekStartFor(-1, a);
      const [cur, prev] = await Promise.all([store.getWeek(curKey), store.getWeek(prevKey)]);
      // The server has no plan and no shops at all (a new account, or the data was wiped): whatever this
      // phone kept of its own (first-shop marks, order marks, skips, frozen dates) belongs to data that no
      // longer exists. Drop it and reload once, so it can't colour the fresh start.
      if (!done.length && !cur?.plan && !prev?.plan) {
        const stale = ["hv-first-shops", "hv-restart-shops", "hv-rare", "hv-skips", "hv-order", "hv-frozen", "hv-full", "hv_shop_check", "hv_pantry_check"].filter((k) => localStorage.getItem(k) !== null);
        if (stale.length) { stale.forEach((k) => localStorage.removeItem(k)); location.reload(); return; }
      }
      setProfile(p); setTargets(calculateTargets(p)); store.setLogZone(store.prefFrom(p, "where_am_i", "Europe/London"));
      setShopped(done);
      setWeeks((w) => ({ ...w, ...(cur?.plan ? { [curKey]: cur.plan } : {}), ...(prev?.plan ? { [prevKey]: prev.plan } : {}) }));
      // Open on the shop you still owe. Once this week is bought, that's next week.
      setShopOffset(done.some((r) => r.week_start === curKey && r.shopped_at) ? 1 : 0);
      await Promise.all([loadPantry(), loadRules(), loadLogs(a), loadExtras(), loadHome()]);
      // A missing plan for the week is built after this, by ensureShopPlan,
      // which runs once the dates above are in state.
      setBooted(true);
    } catch (e) {
      // A failed load used to fall through to generating and saving a plan
      // from the default profile. Now it says so and offers a retry, and
      // nothing is written.
      console.error(e);
      setBootError(e?.message || "Couldn't load your plan.");
      return;
    }
    // Rows written before there were accounts have no owner. Claim them once
    // so nothing has to be migrated by hand. Not on the launch path.
    // Once per device is plenty: it was eight writes on every launch.
    const adopted = `hv-adopted-${session?.user?.id}`;
    let done = false; try { done = localStorage.getItem(adopted) === "1"; } catch {}
    if (session?.user?.id && !done) store.adoptOrphanRows(session.user.id).then(() => { try { localStorage.setItem(adopted, "1"); } catch {} }).catch(() => {});
  }

  const loadHome = async () => {
    try {
      const [v, l] = await Promise.all([store.getHomeVarieties(), store.getHomeLog(2000)]);
      setHome({ varieties: v, ledger: l, loaded: true, needsSetup: false });
    } catch (e) {
      // Tables come from docs/v2/home_meals.sql. Until that is run it is a setup step, not a fault.
      const setup = /home_varieties|home_stock_log|42P01|schema cache/i.test(`${e?.code} ${e?.message}`);
      setHome((h) => ({ ...h, loaded: true, needsSetup: setup }));
    }
  };
  const purged = useRef(false);
  const loadPantry = async () => {
    try {
      // Rows at 0 that were never bought are not "Ran out": delete them (once per session).
      if (!purged.current) { purged.current = true; try { await store.purgeEmptyPantry(); } catch {} }
      setPantry(await store.getPantry());
    } catch {}
  };
  const loadShopped = async () => { try { setShopped(await store.getShoppedWeeks()); } catch {} };
  const loadRules = async () => { try { setRules(await store.getRules()); } catch {} };
  const loadExtras = async () => {
    try { setCustom(await store.getCustomItems()); } catch {}
    try { setHaveEnough((await store.getHaveEnough()).map((h) => h.ingredient_id)); } catch {}
  };
  async function loadLogs(a = anchor) {
    try {
      const rows = await store.getLogsForRange(iso(dateForDay(-1, 0, a)), iso(dateForDay(1, 6, a)));
      const m = {}; rows.forEach((r) => { m[`${r.log_date}|${r.slot}`] = r; });
      setLogs(m);
    } catch {}
  }

  const flash = useCallback((msg, undo) => {
    setToast({ msg, undo: Boolean(undo) });
    // A toast is easy to miss with a phone in one hand and a trolley in the
    // other, so undoable actions stack up and stay reachable on Shop and Pantry.
    // A stack rather than one slot: doing two things in a row used to make the
    // first unreachable, and plan swaps need to be undoable too.
    if (undo) {
      undoRef.current = [{ msg, fn: undo }, ...undoRef.current].slice(0, 5);
      setUndoStack(undoRef.current);
      setUndoIdx(0);   // a new change always lands as the newest

    }
    // One toast at a time: a new action replaces the old one and restarts the 5 s clock.
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  // While a toast shows, --toast-h is its height, so pages and sheets leave that much room above the tab bar
  // and nothing they hold ends up hidden behind the pill. 0 when there is no toast.
  useEffect(() => {
    const h = toast && toastEl.current ? Math.ceil(toastEl.current.getBoundingClientRect().height) + 16 : 0;
    document.documentElement.style.setProperty("--toast-h", `${h}px`);
  }, [toast]);

  /** Rewind to the selected change: undo everything from the newest back to and
   *  including it, newest first. Deliberately not a cherry-pick — each undo
   *  entry restores a snapshot, so applying an old one while newer changes stand
   *  would write stale data over them, which is the exact clobbering this app
   *  has been cleared of. Stepping back picks how far to rewind, not what to skip. */
  const rewind = useCallback(async (upto) => {
    clearTimeout(toastTimer.current);
    setToast(null);
    const entries = undoRef.current.slice(0, upto + 1);
    undoRef.current = undoRef.current.slice(upto + 1);
    setUndoStack(undoRef.current);
    setUndoIdx(0);
    for (const e of entries) { try { await e.fn(); } catch {} }
  }, []);
  const runUndo = useCallback(() => rewind(0), [rewind]);

  async function refreshGrocery(p, he = haveEnough) {
    if (!p) return setGrocery(null);
    let left = {};
    try { left = await store.getLeftovers(); } catch {}
    setGrocery(buildGroceryList(p, left, he));
  }

  useEffect(() => { refreshGrocery(shopPlan); /* eslint-disable-next-line */ }, [shopPlan, haveEnough, pantry]);

  // Offers end, so a plan saved under an offer can cost more when it is opened later. An unbought plan that is
  // over the cap is re-fitted once per session per week (swap cheaper meals, then drop), then saved.
  const refitDone = useRef(new Set());
  useEffect(() => {
    if (!booted || !shopPlan || view.readOnly || view.bought || refitDone.current.has(shopKey)) return;
    refitDone.current.add(shopKey);
    (async () => {
      const cap = profile.budget_cap || 65;
      const first = shopped.length === 0 || (shopped.length === 1 && shopKey === shopped[0].week_start) || firstKeys.includes(shopKey);
      let left = {};
      try { left = await store.getLeftovers(); } catch {}
      const o = { steady: !first, leftovers: left, blocked: blockedFor(profile, shopKey) };
      if (!weeklyOverCap(shopPlan, cap, o)) return;
      const fixed = refitPlan(shopPlan, calculateTargets(profile), cap, o).map((d) => ({ ...d, totals: d.meals.reduce((a, m) => ({ kcal: Math.round(a.kcal + m.kcal), protein: Math.round(a.protein + m.protein) }), { kcal: 0, protein: 0 }) }));
      setWeeks((w) => ({ ...w, [shopKey]: fixed }));
      try { await store.saveWeek(shopKey, fixed, calculateTargets(profile), cap); } catch {}
      flash(`Prices changed since this plan was made, so I adjusted it to stay in £${cap}`);
    })();
    // eslint-disable-next-line
  }, [booted, shopKey, shopPlan]);
  // Sunday fallback: if the week being shopped for has no plan — the app wasn't
  // opened all week, say — load it, and build one on the spot if there is none,
  // rather than leaving the Shop tab empty.
  async function ensureShopPlan(offset) {
    const key = weekStartFor(offset, anchor);
    if (weeks[key]) return;
    const stored = await store.getWeek(key).catch(() => null);
    if (stored?.plan) { setWeeks((w) => ({ ...w, [key]: stored.plan })); return; }
    // Only the draft builds itself. Generating for any week he merely browsed to
    // would cost half a second a tap and would invent history for past weeks —
    // everywhere else offers a Generate button instead.
    if (offset !== draftOffset || autoPlanned.current.has(key)) return;
    autoPlanned.current.add(key);
    await makePlan(offset);
  }
  useEffect(() => { if (booted) ensureShopPlan(shopOffset); /* eslint-disable-next-line */ }, [booted, shopOffset, draftOffset]);

  // Standing rules, dislikes and the budget only affect food not yet bought, so
  // a change rebuilds the draft alone. Debounced, because tapping through
  // settings would otherwise fire a full regeneration on every keystroke.
  // Cravings are left out of the signature: generation consumes them, so
  // including them would make each regeneration trigger the next.
  const settingsSig = JSON.stringify([
    rules.filter((r) => r.kind === "standing").map((r) => r.text).sort(),
    [...(profile.dislikes || [])].sort(),
    profile.budget_cap,
    // The targets themselves: a new goal or weight changes what a plan has to
    // hit, so the draft is rebuilt rather than left on the old numbers.
    profile.goal, profile.weight_kg, profile.training_days, store.prefFrom(profile, "target_override", {}),
    // the freezer's pace: a count he edits changes how many home meals an unbought draft gets
    home.loaded ? paceOf() : null,
  ]);
  useEffect(() => {
    if (!booted) return;
    if (lastSettings.current === null) { lastSettings.current = settingsSig; return; }
    if (lastSettings.current === settingsSig) return;
    lastSettings.current = settingsSig;
    const t = setTimeout(() => {
      const key = weekStartFor(draftOffset, anchor);
      if (!weeks[key] || shopped.some((r) => r.week_start === key && r.shopped_at) || busy) return;
      makePlan(draftOffset, profile, { quiet: true });
    }, 3000);
    return () => clearTimeout(t);
    /* eslint-disable-next-line */
  }, [settingsSig, booted]);

  /** Meals he has already marked as eating out, looked up by DATE so they
   *  survive a rebuild or a new week starting on a different day. Everything
   *  else is planned: there is no weekly guess any more. */
  function plannedOutFor(startKey) {
    const names = daysFrom(startKey), out = [];
    for (let i = 0; i < 7; i++) {
      const date = iso(dateForDay(0, i, startKey));
      for (const [wk, w] of Object.entries(weeks)) {
        (w || []).forEach((d, j) => {
          if (iso(dateForDay(0, j, wk)) !== date) return;
          d.meals.forEach((m) => { if (m.eatOut && !m.home && ["Breakfast", "Lunch", "Dinner"].includes(m.slot) && !out.some((o) => o.day === names[i] && o.slot === m.slot)) out.push({ day: names[i], slot: m.slot }); });
        });
      }
    }
    return out;
  }

  /** Mark a coming meal as eating out. It leaves the plan, so its ingredients
   *  come off that week's shop list. Nothing is pre-shrunk: only this meal. */
  async function planOut(meal, offset = weekOffset, di = dayIdx) {
    const key = weekStartFor(offset, anchor);
    const wk = weeks[key]; if (!wk) return;
    const before = wk;
    const next = wk.map((d, i) => (i !== di ? d : setMealOnDay(d, meal.slot, { ...EAT_OUT, was: { id: meal.id, name: meal.name } }, targets)));
    await applyPlanFor(key, next);
    flash(`${DAYS[di]} ${meal.slot.toLowerCase()} left off the plan. Its ingredients come off the list.`, () => applyPlanFor(key, before));
  }
  /** Put an eating-out meal back on the plan. */
  async function planBack(meal, offset = weekOffset, di = dayIdx) {
    const key = weekStartFor(offset, anchor);
    const wk = weeks[key]; if (!wk) return;
    const slotKey = meal.slot.toLowerCase();
    const list = templates[slotKey] || [];
    const tpl = list.find((x) => x.id === meal.was?.id) || list.find((x) => fitsDay(wk, di, meal.slot, x)) || list[0];
    if (!tpl) return flash("Couldn't put that back");
    const before = wk;
    await applyPlanFor(key, wk.map((d, i) => (i !== di ? d : setMealOnDay(d, meal.slot, tpl, targets))));
    flash(`${DAYS[di]} ${slotKey} back on the plan: ${tpl.name}`, () => applyPlanFor(key, before));
  }
  async function applyPlanFor(key, next) {
    const fixed = next.map((d) => ({ ...d, totals: d.meals.reduce((a, m) => ({ kcal: Math.round(a.kcal + m.kcal), protein: Math.round(a.protein + m.protein) }), { kcal: 0, protein: 0 }) }));
    setWeeks((w) => ({ ...w, [key]: fixed }));
    try { await store.saveWeek(key, fixed, targets, profile.budget_cap || 65); } catch {}
  }

  /** Today's place in a week: past weeks are all gone (7), future weeks start at 0. */
  function todayIn(offset) { return offset < 0 ? 7 : offset > 0 ? 0 : Math.min(7, Math.max(0, dayOffsetToday(anchor))); }
  /** The week as the engine sees it: plan, kitchen, freezer packets, what has already been logged. */
  function flexStateFor(offset = weekOffset) {
    const key = weekStartFor(offset, anchor), pl = weeks[key];
    if (!pl) return null;
    const dates = pl.map((_, i) => iso(dateForDay(offset, i, anchor)));
    return engineState({ plan: pl, start: dates[0], dates, today: todayIn(offset), pantry, logs, frozen, full: fullMap, home: { varieties: home.varieties, counts: homeCounts }, targets });
  }
  const WARN_TYPES = ["late", "short", "noPackets", "nothingSimple", "borrow", "swapped", "reflow"];
  /** Run one change on the week, save it, and keep it undoable. Anything it would push past its date comes back as a heads-up. */
  async function runFlex(fn, offset = weekOffset) {
    const s0 = flexStateFor(offset); if (!s0) return;
    const key = weekStartFor(offset, anchor), before = weeks[key], beforeFrozen = frozen;
    const r = fn(s0, ops); if (!r?.state) return;
    await applyPlanFor(key, toPlan(r.state));
    flash(r.note || "Changed", async () => { await applyPlanFor(key, before); putFrozen(beforeFrozen); });
    const hot = (r.warnings || []).filter((w) => WARN_TYPES.includes(w.type));
    setFlexWarn(hot.length ? { warnings: hot, state: r.state, key, offset, before, beforeFrozen } : null);
  }
  /** Take one of the options a heads-up offered. It always does the closest thing that works. */
  async function chooseWarn(w, kind) {
    const { state, key, offset } = flexWarn; setFlexWarn(null);
    if (kind === "undo" && w.type === "reflow") { await applyPlanFor(key, flexWarn.before); putFrozen(flexWarn.beforeFrozen); flash("Change undone"); return; }
    const before = weeks[key], beforeFrozen = frozen;
    let r;
    if (w.type === "short") r = ops.fixShort(state, w);
    else if (kind === "out") r = ops.eatOut(state, w.at);
    else r = ops.chooseOption(state, w, kind);
    if (!r?.state) return;
    if (kind === "freeze" && w.id && r.state.kitchen[w.id]?.frozenOn) putFrozen({ ...frozen, [w.id]: r.state.kitchen[w.id].frozenOn });
    await applyPlanFor(key, toPlan(r.state));
    flash(r.note || "Changed", async () => { await applyPlanFor(key, before); putFrozen(beforeFrozen); });
    const hot = (r.warnings || []).filter((x) => WARN_TYPES.includes(x.type));
    setFlexWarn(hot.length ? { warnings: hot, state: r.state, key, offset } : null);
  }

  // The £65 cap is what he pays at the checkout. Every shop after the first is planned against that
  // till total, with what is already in the pantry taken off; the first shop keeps the stock-up allowance.
  async function tillOpts(restart = false) {
    let rows = [];
    try { rows = await store.getPantry(); } catch {}
    // An empty kitchen (or a Big restart shop) is planned as a first shop: it assumes nothing in stock.
    if (shopMode({ shopped, pantry: rows, restart }).first) return {};
    let left = {};
    try { left = await store.getLeftovers(); } catch {}
    return { leftovers: left, steady: true };
  }

  // Freezer packets the planner may use: only inside the home-meal window, only what is in stock.
  /** Salmon and prawns take turns: the fish in the latest earlier plan, so this week picks the other. */
  function lastFishFor(key) {
    const prev = Object.keys(weeks).filter((k) => k < key && Array.isArray(weeks[k])).sort().pop();
    if (!prev) return null;
    const pc = proteinCounts(weeks[prev]);
    return pc.salmon ? "salmon" : pc.prawns ? "prawns" : null;
  }

  /** Freezer packets already set aside by home meals in earlier weeks that are planned but not yet eaten. */
  function reservedHome(beforeKey) {
    const r = {}, today = iso(new Date());
    Object.entries(weeks).forEach(([k, wk]) => {
      if (!Array.isArray(wk) || (beforeKey && k >= beforeKey)) return;
      wk.forEach((d, i) => {
        const date = iso(dateForDay(0, i, k));
        if (date < today) return;
        d.meals.forEach((m) => { if (m.home && !logs[`${date}|${m.slot}`]) (m.packets || []).forEach((p) => { r[p.varietyId] = (r[p.varietyId] || 0) + p.n; }); });
      });
    });
    return r;
  }
  /** What the planner may use for the week starting `weekStart`: the stock that is really there less what earlier planned
   *  weeks already claim, paced over the weeks left to the end of March. */
  function homeForPlan(weekStart) {
    const o = homePlanOptions(home, { today: iso(new Date()), window: homeWindow(), weekStart });
    if (!o) return o;
    const res = reservedHome(weekStart), counts = { ...o.counts };
    Object.entries(res).forEach(([id, n]) => { counts[id] = Math.max(0, (counts[id] || 0) - n); });
    return withHomePerWeek({ ...o, counts }, planSettings);
  }
  /** How many home meals the freezer paces to for the draft week; a change here rebuilds an unbought draft. */
  function paceOf() {
    const o = homeForPlan(weekStartFor(draftOffset, anchor)); if (!o) return 0;
    const p = paceWeek({ varieties: o.varieties, counts: o.counts, weeksLeft: o.weeksLeft, perWeek: o.perWeek });
    return [p.meals, p.paired];
  }

  /** Settings as the planner takes them for the week starting `weekStart`, with whether a rare meal is due. */
  function settingsFor(weekStart) {
    let last = {};
    try { last = JSON.parse(localStorage.getItem("hv-rare") || "{}"); } catch {}
    return plannerSettings(planSettings, { lastPlanned: last, weekStart });
  }
  function noteRare(weekStart, plan) {
    try {
      const last = JSON.parse(localStorage.getItem("hv-rare") || "{}");
      rareUsedIn(plan, planSettings.onceInAWhile).forEach((id) => { last[id] = weekStart; });
      localStorage.setItem("hv-rare", JSON.stringify(last));
    } catch {}
  }

  async function makePlan(offset = weekOffset, prof = profile, { quiet = false, rules: rulesArg } = {}) {
    setBusy(true); setConfirmNew(false);
    const tg = calculateTargets(prof);
    // Callers can pass rules explicitly: React state lags a just-saved rule by a
    // render, and generating without it would silently drop what he just asked for.
    const rs = rulesArg || rules;
    const opts = { ...interpretRules(rs), blocked: blockedFor(prof, weekStartFor(offset, anchor)), days: daysFrom(weekStartFor(offset, anchor)),
      out: plannedOutFor(weekStartFor(offset, anchor)), home: homeForPlan(weekStartFor(offset, anchor)), lastFish: lastFishFor(weekStartFor(offset, anchor)), settings: settingsFor(weekStartFor(offset, anchor)), ...(await tillOpts(firstKeys.includes(weekStartFor(offset, anchor)))) };
    markFirst(weekStartFor(offset, anchor), !opts.steady);
    const p = opts.steady ? generateWeek(tg, prof.budget_cap || 65, 60, opts) : generateFirstShop(tg, prof.budget_cap || 65, 60, opts);
    noteRare(weekStartFor(offset, anchor), p);
    if (p.pushed?.length) flash(`First shop kept under £90: ${p.pushed.map((id) => (allIngredients.find((x) => x.id === id)?.name || id).toLowerCase()).join(", ")} wait for the second shop`);
    const key = weekStartFor(offset, anchor);
    setWeeks((w) => ({ ...w, [key]: p }));
    setShopOffset(offset);   // the shop follows the plan you just generated
    try {
      await store.saveWeekVersion(key, p, tg, prof.budget_cap || 65);
      // Only cravings that actually made it into this plan are spent. One that
      // didn't land keeps its turn, and generating a week a craving wasn't for
      // no longer throws it away.
      const spent = appliedRules(p, opts.matched).filter((m) => m.kind === "craving" && m.id);
      if (spent.length) { await store.removeRules(spent.map((m) => m.id)); await loadRules(); }
    } catch (e) { console.error(e); flash("Generated but not saved"); }
    setBusy(false);
    if (quiet) flash(`${labelFor(offset)} rebuilt around your new rules`);
    else flash(offset === weekOffset ? "New plan ready" : `${labelFor(offset)} planned`);
  }

  /** "I'm shopping today". One action: the week starts today, a fresh plan is
   *  built from today, the pantry is brought up to date, and the full list is
   *  on screen. No dates to enter; the week is whatever day he says it is. */
  async function shopToday(restart = false) {
    if (startingShop.current) return;
    startingShop.current = true; setConfirmToday(false); setBusy(true);
    const todayKey = deliveryDate;   // the delivery date, not the order date
    // Everything about the week that's ending is read now, before the anchor moves.
    const endingPlan = weeks[weekStartFor(0, anchor)];
    const endingSince = shopped.length ? sinceShop : null;
    const dayIso = (di) => iso(dateForDay(0, di, anchor));
    const oldStart = dayIso(0), oldEnd = dayIso(6);
    try {
      const tg = calculateTargets(profile);
      const cap = profile.budget_cap || 65;
      // The week that just ended is settled first, so the new plan is built from what is really left.
      let settled = null;
      if (endingSince !== null) {
        try {
          const logsThen = await store.getLogsForRange(oldStart, oldEnd);
          settled = await store.settlePantry({ plan: endingPlan, daysSince: endingSince, logs: logsThen, allIngredients, products, dayIso });
        } catch (e) { console.error(e); flash("Couldn't update the pantry, so the list may be short. Check Pantry."); }
      }
      const opts = { ...interpretRules(rules), blocked: blockedFor(profile, todayKey), days: daysFrom(todayKey), out: plannedOutFor(todayKey), home: homeForPlan(todayKey), lastFish: lastFishFor(todayKey), settings: settingsFor(todayKey), ...(await tillOpts(restart)) };
      markFirst(todayKey, !opts.steady);
      markRestart(todayKey, restart);
      const p = opts.steady ? generateWeek(tg, cap, 60, opts) : generateFirstShop(tg, cap, 60, opts);
      noteRare(todayKey, p);
      if (p.pushed?.length) flash(`First shop kept under £90: ${p.pushed.map((id) => (allIngredients.find((x) => x.id === id)?.name || id).toLowerCase()).join(", ")} wait for the second shop`);
      await store.startWeek(todayKey, p, tg, cap);
      const spent = appliedRules(p, opts.matched).filter((m) => m.kind === "craving" && m.id);
      if (spent.length) { try { await store.removeRules(spent.map((m) => m.id)); await loadRules(); } catch {} }

      await Promise.all([loadShopped(), loadPantry()]);
      setWeeks((w) => ({ ...w, [todayKey]: p }));
      setWeekOffset(0); setShopOffset(0); setDayIdx(0); setChecked({}); setTab("groceries");
      if (settled) flash(settled.expired.length ? `New week from today. ${settled.expired.length} out-of-date item${settled.expired.length === 1 ? "" : "s"} cleared from the pantry` : "New week from today");
    } catch (e) {
      console.error(e);
      flash("Couldn't start the week. Nothing was changed, so try again.");
    }
    setBusy(false); startingShop.current = false;
  }

  async function applyPlan(next) {
    const fixed = next.map((d) => ({ ...d, totals: d.meals.reduce((a, m) => ({ kcal: Math.round(a.kcal + m.kcal), protein: Math.round(a.protein + m.protein) }), { kcal: 0, protein: 0 }) }));
    setWeeks((w) => ({ ...w, [wsKey]: fixed }));
    try { await store.saveWeek(wsKey, fixed, targets, profile.budget_cap || 65); } catch {}
  }

  /* ------- logging ------- */
  /** Logging a meal as eaten is the only thing that spends pantry stock, so
   *  every change of state has to settle up in BOTH directions. Consumption
   *  used to be one-way: un-ticking left the stock spent, so tick/untick/tick
   *  charged the pantry twice for one meal. */
  async function settlePantry(meal, wasEaten, isEaten, fWas = 1, fNow = 1) {
    if (!meal?.items || wasEaten === isEaten) return;
    // A small or big portion of a scooped item takes off (or puts back) that share, not the planned amount.
    const scale = (f) => meal.items.filter(([id]) => id !== "whey").map(([id, q]) => [id, SCOOPED.has(id) ? Math.round(q * f * 10) / 10 : q]);
    if (isEaten) await store.consumeIngredients(scale(fNow));
    else await store.restoreIngredients(scale(fWas));
    await loadPantry();
  }
  /** The portion a log row was saved with ("portion:small"), as a multiplier. */
  const portionOf = (note) => PORTIONS[String(note || "").match(/^portion:(small|normal|big)/)?.[1]] ?? 1;
  const scaledMeal = (meal, f) => ({ ...meal, items: (meal.items || []).map(([id, q]) => [id, SCOOPED.has(id) ? Math.round(q * f * 10) / 10 : q]) });

  /** Put a log row back exactly as it was — in the database as well as on
   *  screen, and in the pantry too. `applied` is the status the action being
   *  undone had just written. */
  async function restoreLog(meal, date, prev, applied) {
    const slot = meal.slot;
    setLogs((p) => { const n = { ...p }; if (prev) n[`${date}|${slot}`] = prev; else delete n[`${date}|${slot}`]; return n; });
    try {
      if (prev) await store.logMeal({ date, slot, status: prev.status, mealName: prev.meal_name, kcal: prev.kcal, protein: prev.protein, carbs: prev.carbs, fat: prev.fat, note: prev.note });
      else await store.clearMeal(date, slot);
      await settlePantry(meal, applied === "eaten", prev?.status === "eaten", 1, portionOf(prev?.note));
      // A home meal that was logged here comes back with its packets.
      const pk = packetsFromNote(prev?.note);
      if (pk) { await store.recordHomeMeal({ date, slot, packets: pk }); await loadHome(); }
    } catch {}
  }

  /** When a log row that used freezer packets is replaced or cleared, the
   *  packets go back on the count. Returns what was freed (restoreLog re-takes it on undo). */
  async function freeHome(date, slot, prev) {
    const pk = packetsFromNote(prev?.note);
    if (!pk) return null;
    try { await store.unrecordHomeMeal({ date, slot }); await loadHome(); } catch {}
    return pk;
  }

  async function mark(meal, status, size) {
    const date = iso(dateForDay(weekOffset, dayIdx, anchor));
    const prev = logs[`${date}|${meal.slot}`];

    if (status === "ate_out") {
      // Editing an existing estimate, not starting a fresh one — prefill it.
      setAteOutText(hasEstimate(prev) ? (prev.note || prev.meal_name || "") : "");
      setAteOutNum(hasEstimate(prev) ? { kcal: String(Math.round(prev.kcal)), protein: String(Math.round(prev.protein || 0)) } : { kcal: "", protein: "" });
      setAteOut({ meal, date, existing: prev });
      return;
    }
    // Ticking "eaten" on top of a real estimate would swap what he actually ate
    // for the planned meal's macros. Ask first — this is the exact silent
    // overwrite that made the burger revert to the planned wrap.
    if (status === "eaten" && hasEstimate(prev)) { setOverwrite({ meal, date, existing: prev }); return; }

    // A meal with scooped items (yoghurt, granola, milk) asks how big the portion was first.
    if (status === "eaten" && size === undefined && (meal.items || []).some(([id]) => SCOOPED.has(id))) { setPortionAsk({ meal }); return; }
    const factor = status === "eaten" ? (PORTIONS[size] ?? 1) : 1;
    const eaten = factor === 1 ? meal : scaledMeal(meal, factor);
    const note = status === "eaten" && size ? `portion:${size}` : undefined;
    await freeHome(date, meal.slot, prev);
    const mac = analyseDay([eaten], allIngredients);
    setLogs((p) => {
      const n = { ...p };
      if (status) n[`${date}|${meal.slot}`] = { log_date: date, slot: meal.slot, status, meal_name: meal.name, ...mac, ...(note ? { note } : {}) };
      else delete n[`${date}|${meal.slot}`];
      return n;
    });
    try {
      if (status) {
        await store.logMeal({ date, slot: meal.slot, status, mealName: meal.name, kcal: mac.kcal, protein: mac.protein, carbs: mac.carbs, fat: mac.fat, note });
      } else {
        await store.clearMeal(date, meal.slot);
      }
      await settlePantry(eaten, prev?.status === "eaten", status === "eaten", portionOf(prev?.note), 1);
    } catch {}
    // Clearing a log used to happen with no toast and no undo at all.
    flash(status
      ? `Logged ${dayName(weekOffset, dayIdx)} ${slotOf(meal)}: ${meal.name}, ${Math.round(mac.kcal)} kcal`
      : `Cleared ${dayName(weekOffset, dayIdx)} ${slotOf(meal)} log`,
      () => restoreLog(eaten, date, prev, status));
  }

  /** Go ahead and log the planned meal over an estimate, after confirming. */
  async function confirmOverwrite() {
    const { meal, date, existing } = overwrite; setOverwrite(null);
    await freeHome(date, meal.slot, existing);
    const mac = analyseDay([meal], allIngredients);
    setLogs((p) => ({ ...p, [`${date}|${meal.slot}`]: { log_date: date, slot: meal.slot, status: "eaten", meal_name: meal.name, ...mac } }));
    try {
      await store.logMeal({ date, slot: meal.slot, status: "eaten", mealName: meal.name, kcal: mac.kcal, protein: mac.protein, carbs: mac.carbs, fat: mac.fat });
      await settlePantry(meal, existing?.status === "eaten", true);
    } catch {}
    flash(`Replaced ${dayName(weekOffset, dayIdx)} ${slotOf(meal)} with the planned meal`,
      () => restoreLog(meal, date, existing, "eaten"));
  }

  async function clearAteOut() {
    const { meal, date, existing } = ateOut; setAteOut(null);
    await freeHome(date, meal.slot, existing);
    setLogs((p) => { const n = { ...p }; delete n[`${date}|${meal.slot}`]; return n; });
    try {
      await store.clearMeal(date, meal.slot);
      await settlePantry(meal, existing?.status === "eaten", false);
    } catch {}
    flash(`Cleared ${dayName(weekOffset, dayIdx)} ${slotOf(meal)} log`,
      () => restoreLog(meal, date, existing, null));
  }

  async function confirmAteOut(desc, manual = {}) {
    const { meal, date, existing } = ateOut; setAteOut(null);
    const text = desc?.trim();
    const keep = hasEstimate(existing);
    const typedKcal = Number(manual.kcal) > 0 ? Number(manual.kcal) : 0;
    const typedProtein = Number(manual.protein) > 0 ? Number(manual.protein) : 0;
    await freeHome(date, meal.slot, existing);
    // Numbers he typed win. Otherwise hold on to the macros already on the row
    // while the AI (if it is on) works out new ones; writing zeroes first made
    // the day's totals drop to nothing and jump back.
    let mac;
    if (typedKcal) {
      // Carbs and fat aren't asked for: a typical split of what's left after protein.
      const fat = Math.round(typedKcal * 0.3 / 9);
      mac = { kcal: typedKcal, protein: typedProtein, fat, carbs: Math.max(0, Math.round((typedKcal - typedProtein * 4 - fat * 9) / 4)) };
    } else if (keep) mac = { kcal: existing.kcal, protein: existing.protein, carbs: existing.carbs, fat: existing.fat };
    else mac = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    const name = text || (keep ? existing.meal_name : "ate out");
    const note = text || existing?.note;

    setLogs((p) => ({ ...p, [`${date}|${meal.slot}`]: { log_date: date, slot: meal.slot, status: "ate_out", meal_name: name, note, ...mac } }));
    try { await store.logMeal({ date, slot: meal.slot, status: "ate_out", mealName: name, note, outKind: ateOutKind, ...mac }); } catch {}

    if (text && AI_ON && !typedKcal) {
      // Pin where the estimate must land, or the model's own choice of day decides.
      pendingLog.current = { date, slot: meal.slot };
      setTab("ai");
      await sendMessage(`I ate out for ${meal.slot.toLowerCase()} instead of ${meal.name}. I had: ${text}. Estimate the macros and log it.`);
      pendingLog.current = null;
    } else flash(`Logged ${dayName(weekOffset, dayIdx)} ${slotOf(meal)} as eaten out${mac.kcal ? `, ${Math.round(mac.kcal)} kcal` : ""}`,
      () => restoreLog(meal, date, existing, "ate_out"));
  }

  /** Planning window: the app-wide start date (Goals) and the Freezer's end date. */
  function homeWindow() { return windowFrom(store.prefFrom(profile, "start_date", null), store.prefFrom(profile, "home_window", null)); }
  const [offerStart, setOfferStart] = useState(false);
  // The Freezer used to hold its own first day. Move a saved one over to the app-wide start date, once.
  useEffect(() => {
    if (!booted || store.prefFrom(profile, "start_date", null)) return;
    const legacy = store.prefFrom(profile, "home_window", null);
    if (legacy?.start) { setProfile((p) => ({ ...p, start_date: legacy.start })); store.savePref("start_date", legacy.start).catch(() => {}); }
    /* eslint-disable-next-line */
  }, [booted]);
  /* ------- home food and extras ------- */
  const homeCounts = summariseHome({ varieties: home.varieties, ledger: home.ledger, today: iso(new Date()), window: homeWindow() }).counts;
  const extrasOn = (date) => Object.values(logs).filter((l) => l.log_date === date && /^Extra/.test(l.slot)).sort((x, y) => x.slot.localeCompare(y.slot, undefined, { numeric: true }));
  const nextExtraSlot = (date) => { let n = 1; while (logs[`${date}|Extra ${n}`]) n++; return `Extra ${n}`; };

  /** Home packets eaten. mode "stock": only the count drops. "extra": also an
   *  extra row on that day, so the macros count. "instead": replaces a planned
   *  meal (its ingredients stay in the kitchen, so the shop shrinks). */
  async function logHomeFood({ packets, mode, meal = null, date = iso(new Date()) }) {
    const named = packets.map((x) => ({ varietyId: x.varietyId, name: x.name, n: x.n }));
    const planned = mode === "plan";
    const label = planned ? meal.name.replace(" · from home", "") : homeLabel(named, home.varieties);
    // A planned home meal is its dishes plus the rice, naan or sweet potato beside them: the macros are the sum of the parts.
    const mac0 = packetMacros(named, home.varieties);
    const more = planned && meal.items?.length ? analyseDay([{ items: meal.items }], allIngredients) : null;
    const mac = more ? { kcal: mac0.kcal + more.kcal, protein: mac0.protein + more.protein, carbs: mac0.carbs + more.carbs, fat: mac0.fat + more.fat } : mac0;
    const total = named.reduce((s2, x) => s2 + x.n, 0);
    const failMsg = (e) => flash((e && e.message) || "Couldn't save that. Try again.");

    if (mode === "stock") {
      const rows = [];
      try { for (const x of named) rows.push(await store.adjustHomeStock({ variety: { id: x.varietyId, name: x.name }, delta: -x.n, reason: "eaten", date })); }
      catch (e) { for (const r of rows) await store.deleteHomeLogEntry(r.id).catch(() => {}); await loadHome(); return failMsg(e); }
      await loadHome();
      flash(`${total} packet${total === 1 ? "" : "s"} off the count`, async () => { for (const r of rows) await store.deleteHomeLogEntry(r.id); await loadHome(); });
      return;
    }

    const slot = mode === "instead" || planned ? meal.slot : nextExtraSlot(date);
    const prev = logs[`${date}|${slot}`];
    const status = mode === "instead" ? "swapped" : "eaten";
    await freeHome(date, slot, prev);
    try { await store.recordHomeMeal({ date, slot, packets: named }); }
    catch (e) { await store.unrecordHomeMeal({ date, slot }).catch(() => {}); await freeHomeBack(date, slot, prev); await loadHome(); return failMsg(e); }
    const row = { log_date: date, slot, status, meal_name: label, ...mac, note: packetsToNote(named) };
    setLogs((p) => ({ ...p, [`${date}|${slot}`]: row }));
    try { await store.logMeal({ date, slot, status, mealName: label, kcal: mac.kcal, protein: mac.protein, carbs: mac.carbs, fat: mac.fat, note: row.note }); } catch {}
    if (mode === "instead") await settlePantry(meal, prev?.status === "eaten", false);
    if (planned) await settlePantry(meal, prev?.status === "eaten", true);       // rice, naan, sweet potato come out of the kitchen
    await loadHome();
    flash(`${label}, ${Math.round(mac.kcal)} kcal`, async () => {
      await store.unrecordHomeMeal({ date, slot });
      if (mode === "instead" || planned) await restoreLog(meal, date, prev, planned ? "eaten" : "swapped");
      else { setLogs((p) => { const n = { ...p }; delete n[`${date}|${slot}`]; return n; }); try { await store.clearMeal(date, slot); } catch {} }
      await loadHome();
    });
  }
  /** Swap the dishes or the carb of one planned home meal. The shop list follows the new meal; undo puts the old one back. */
  async function changeHomeMeal(newMeal) {
    const { meal, key, di } = homeMealSheet; setHomeMealSheet(null);
    const wk = weeks[key]; if (!wk) return;
    const before = wk;
    await applyPlanFor(key, wk.map((d, i) => (i !== di ? d : setMealOnDay(d, meal.slot, { ...newMeal, slot: meal.slot }, targets))));
    flash(`${DAYS[di]} ${meal.slot.toLowerCase()}: ${newMeal.name.replace(" · from home", "")}`, () => applyPlanFor(key, before));
  }
  /** Packets the freezer has free for one planned home meal: stock less what every other planned, unlogged home meal claims. */
  function homeFreeFor(key, di, slot) {
    const free = { ...homeCounts }, today = iso(new Date());
    Object.entries(weeks).forEach(([k, wk]) => {
      if (!Array.isArray(wk)) return;
      wk.forEach((d, i) => {
        const date = iso(dateForDay(0, i, k));
        if (date < today || (k === key && i === di)) return;
        d.meals.forEach((m) => { if (m.home && !(k === key && i === di && m.slot === slot) && !logs[`${date}|${m.slot}`]) (m.packets || []).forEach((p) => { free[p.varietyId] = (free[p.varietyId] || 0) - p.n; }); });
      });
    });
    Object.keys(free).forEach((k) => { free[k] = Math.max(0, free[k]); });
    return free;
  }
  /** A planned home meal is never left holding dishes the freezer no longer has (eaten off-plan, given away, a count he
   *  corrected). The next pair that is there takes its place, or a cooked meal, and he is told. Meals already logged stay. */
  async function reconcileHome() {
    if (!home.loaded || home.needsSetup || !home.varieties.length) return;
    const today = iso(new Date());
    let left = { ...homeCounts }; const notes = [];
    for (const key of Object.keys(weeks).filter((k) => Array.isArray(weeks[k])).sort()) {
      const wk = weeks[key], dates = wk.map((_, i) => iso(dateForDay(0, i, key)));
      if (dates[dates.length - 1] < today) continue;
      const fromDay = Math.max(0, dates.findIndex((d) => d >= today));
      const logged = (i, slot) => Boolean(logs[`${dates[i]}|${slot}`]);
      const r = reconcileHomeMeals(wk, { varieties: home.varieties, counts: left }, targets, { fromDay, blocked: blockedFor(profile, key), isLogged: (dayName, slot) => logged(wk.findIndex((d) => d.day === dayName), slot) });
      r.week.forEach((d, i) => { if (i >= fromDay) d.meals.forEach((m) => { if (m.home && !logged(i, m.slot)) (m.packets || []).forEach((k) => { left[k.varietyId] = (left[k.varietyId] || 0) - k.n; }); }); });
      if (r.notes.length) { await applyPlanFor(key, r.week); notes.push(...r.notes); }
    }
    if (notes.length) flash(notes.length === 1 ? notes[0] : `${notes[0]} (and ${notes.length - 1} more home meal${notes.length > 2 ? "s" : ""} changed)`);
  }
  const homeSig = JSON.stringify(homeCounts);
  useEffect(() => {
    if (!booted || !home.loaded) return;
    const id = setTimeout(() => { reconcileHome(); }, 1500);
    return () => clearTimeout(id);
    /* eslint-disable-next-line */
  }, [homeSig, booted, home.loaded, Object.keys(weeks).join()]);
  async function freeHomeBack(date, slot, prev) {
    const pk = packetsFromNote(prev?.note);
    if (pk) { try { await store.recordHomeMeal({ date, slot, packets: pk }); } catch {} }
  }

  /** Something eaten that isn't on the plan and isn't from the freezer. Numbers typed, no AI. */
  async function logManual({ date, name, kcal, protein, carbs, fat, guess }) {
    const slot = nextExtraSlot(date);
    const k = Number(kcal) || 0, pr = Number(protein) || 0;
    const f = fat === "" || fat == null ? Math.round(k * 0.3 / 9) : Number(fat) || 0;
    const c = carbs === "" || carbs == null ? Math.max(0, Math.round((k - pr * 4 - f * 9) / 4)) : Number(carbs) || 0;
    const row = { log_date: date, slot, status: "eaten", meal_name: name?.trim() || "Something else", kcal: k, protein: pr, carbs: c, fat: f };
    setLogs((p) => ({ ...p, [`${date}|${slot}`]: row }));
    try { await store.logMeal({ date, slot, status: "eaten", mealName: row.meal_name, kcal: k, protein: pr, carbs: c, fat: f, estimated: Boolean(guess) }); } catch {}
    flash(`${row.meal_name}, ${Math.round(k)} kcal`, async () => { setLogs((p) => { const n = { ...p }; delete n[`${date}|${slot}`]; return n; }); try { await store.clearMeal(date, slot); } catch {} });
  }

  async function removeExtra(log) {
    const { log_date: date, slot } = log;
    const pk = packetsFromNote(log.note);
    setLogs((p) => { const n = { ...p }; delete n[`${date}|${slot}`]; return n; });
    try { await store.clearMeal(date, slot); if (pk) { await store.unrecordHomeMeal({ date, slot }); await loadHome(); } } catch {}
    flash(`Removed ${log.meal_name}`, async () => {
      setLogs((p) => ({ ...p, [`${date}|${slot}`]: log }));
      try { await store.logMeal({ date, slot, status: log.status, mealName: log.meal_name, kcal: log.kcal, protein: log.protein, carbs: log.carbs, fat: log.fat, note: log.note }); if (pk) { await store.recordHomeMeal({ date, slot, packets: pk }); await loadHome(); } } catch {}
    });
  }

  /* ------- pantry ------- */
  /** Before each shop: scooped items (yoghurt, granola, milk, oats) get a none / a bit / half / most check. */
  function startPlanShop() {
    const rows = pantry.filter((p) => SCOOPED.has(p.ingredient_id) && Number(p.quantity) > 0).map((p) => ({ id: p.ingredient_id, name: p.name, qty: Number(p.quantity), row: { qty: Number(p.quantity), full: fullMap[p.ingredient_id] } }));
    if (rows.length) setShopCheck(rows); else setConfirmToday(true);
  }
  async function applyShopCheckAnswers(ans) {
    const prior = pantry.map((p) => ({ ...p }));
    setShopCheck(null);
    try {
      for (const [id, level] of Object.entries(ans)) {
        const row = pantry.find((p) => p.ingredient_id === id); if (!row || !(level in CHECK_LEVELS)) continue;
        const qty = Math.round(fullOf(id, { qty: Number(row.quantity), full: fullMap[id] }) * CHECK_LEVELS[level]);
        await store.setPantryItem(id, row.name, qty, row.unit, { category: row.category, low: false, purchased_on: row.purchased_on || iso(new Date()) });
      }
      await loadPantry();
      flash("Amounts corrected. The list will use them.", async () => { for (const p of prior) if (SCOOPED.has(p.ingredient_id)) await store.setPantryItem(p.ingredient_id, p.name, p.quantity, p.unit, { category: p.category, low: p.low, purchased_on: p.purchased_on }); await loadPantry(); });
    } catch { flash("Couldn't save those. Try again."); }
    setConfirmToday(true);
  }

  async function pantryAction(id, state) {
    const before = pantry.find((x) => x.ingredient_id === id);
    try {
      if (state === "some") {
        // "Still have some": a small amount, so it counts as in the kitchen again (15% of what was bought, a quarter for cupboard items).
        const share = before?.category === "cupboard" ? 0.25 : 0.15;
        const qty = Math.max(1, Math.round(fullOf(id, { qty: 0, full: fullMap[id] }) * share));
        await store.setPantryItem(id, before?.name || id, Math.max(qty, Number(before?.quantity) || 0), before?.unit || "g", { category: before?.category, low: false, purchased_on: before?.purchased_on || iso(new Date()) });
      } else await store.markPantry(id, state);
      await loadPantry();
    } catch {}
    // Name the item: the Changes control shows this text, and "Marked as run out"
    // on its own tells you nothing about what you'd be undoing.
    const what = before?.name || "item";
    const label = state === "out" ? `${what} marked run out` : state === "low" ? `${what} running low` : state === "some" ? `${what}: still have some` : `${what} marked plenty`;
    flash(label, before ? async () => {
      await store.setPantryItem(id, before.name, before.quantity, before.unit, { category: before.category, low: before.low });
      loadPantry();
    } : null);
  }

  /** Take an item off this shop, not just off the list: the meals that need it are swapped out too. */
  async function skipShop(id, on) {
    const key = shopKey;
    const nextFor = on ? [...skipsFor(key).filter((x) => x !== id), id] : skipsFor(key).filter((x) => x !== id);
    const next = { ...skips, [key]: nextFor };
    skips[key] = nextFor;                       // makePlan reads it in this same tick
    setSkips(next);
    try { localStorage.setItem("hv-skips", JSON.stringify(next)); } catch {}
    const name = (allIngredients.find((x) => x.id === id)?.name || id).toLowerCase();
    await makePlan(shopOffset, profile, { quiet: true });
    flash(on ? `Skipping ${name} this shop. Meals that need it are swapped out` : `${name} is back in the plan`, async () => {
      const again = skipsFor(key).filter((x) => x !== id);
      const back = { ...next, [key]: on ? again : [...nextFor, id] };
      skips[key] = back[key]; setSkips(back);
      try { localStorage.setItem("hv-skips", JSON.stringify(back)); } catch {}
      await makePlan(shopOffset, profile, { quiet: true });
    });
  }

  async function toggleEnough(id, on, item = null) {
    const next = on ? [...haveEnough, id] : haveEnough.filter((x) => x !== id);
    setHaveEnough(next);
    try { await store.setHaveEnough(id, on); } catch {}
    // "Have it" means it is in the kitchen: add it there (quantity = what this week needs of it).
    let addedRow = false;
    if (on && item) {
      const qty = Number(item.neededThisWeek) || Number(item.buyGrams) || 0;
      if (qty > 0 && !pantry.some((p) => p.ingredient_id === id && Number(p.quantity) > 0)) {
        try { await store.stockPantryFromShop([{ ...item, buyGrams: qty }], iso(new Date())); await loadPantry(); addedRow = true; } catch {}
      }
    }
    const itemName = allIngredients.find((x) => x.id === id)?.name || id;
    flash(on ? `Took ${itemName.toLowerCase()} off the list` : `Put ${itemName.toLowerCase()} back on the list`, () => {
      // Functional update — closing over `haveEnough` meant undoing after two
      // toggles restored a stale list and silently dropped the other change.
      setHaveEnough((prev) => (on ? prev.filter((x) => x !== id) : [...prev, id]));
      store.setHaveEnough(id, !on).catch(() => {});
      if (addedRow) store.removePantryItem(id).then(loadPantry).catch(() => {});
    });
  }

  async function groceriesDone() {
    // A double-tap on a phone stocked the pantry twice and wrote two shop rows.
    if (shopping.current) return;
    const picked = grocery.items.filter((i) => checked[i.id]);
    if (!picked.length) return flash("Nothing ticked yet");
    shopping.current = true;
    setConfirmShop(null);
    try { await doGroceriesDone(picked); } finally { shopping.current = false; }
  }

  async function doGroceriesDone(picked) {
    // Snapshot before stocking so undo can restore quantities, not wipe rows.
    const priorStock = pantry.map((p) => ({ ...p }));
    let savedShop = null;
    try {
      await store.stockPantryFromShop(picked, iso(new Date()));
      // The amount at Delivered is what "most / half / a bit" is measured against before the next shop.
      try { const rows = await store.getPantry(); const m = { ...fullMap }; for (const it of picked) { const r = rows.find((x) => x.ingredient_id === it.id); if (r && SCOOPED.has(it.id)) m[it.id] = Number(r.quantity); } putFull(m); } catch {}
      try {
        const kind = isRestart(shopKey) ? "restart" : (shopped.length === 0 || (shopped.length === 1 && shopKey === shopped[0].week_start) || firstKeys.includes(shopKey)) ? "first" : "normal";
        savedShop = await store.saveShop(iso(new Date()), shopRecord(kind, picked), picked.reduce((a, i) => a + i.estCost, 0));
      } catch (e) { console.error("shop record failed:", e); }
      await loadPantry();
    } catch (e) {
      // Don't fail silently — an invisible error here looks like "nothing happened".
      console.error("pantry write failed:", e);
      return flash(`Couldn't save to pantry: ${e.message || "check Supabase setup"}`);
    }
    // The shop actually happened, so this week's plan stops being a draft and
    // becomes the one being eaten from. Nothing else can tell us that.
    // Shopping today makes today the start of the week: the plan is re-keyed so
    // the cycle follows him rather than a weekday.
    const shopDate = iso(new Date());
    try { await store.markWeekShopped(shopKey, shopDate); await loadShopped(); } catch {}
    setChecked({});
    setTab("pantry");
    // Roll straight on to the next shop. Pointing shopOffset at it is enough —
    // ensureShopPlan builds the plan if there isn't one, and it's the only path
    // that does, so the two can't both generate for the same week.
    setShopOffset(Math.min(1, shopOffset + 1));
    flash(`Shopped ${picked.length} item${picked.length === 1 ? "" : "s"} into the pantry`, async () => {
      // The shop is undone in full: the week stops counting as bought, and the
      // Shop tab goes back to it rather than stranding you on next week.
      try { await store.unmarkWeekShopped(shopDate, shopKey); await loadShopped(); } catch {}
      if (savedShop?.id) { try { await store.deleteShop(savedShop.id); } catch {} }   // the shop never happened, so its record goes too
      setShopOffset(shopOffset);
      // Undo used to delete the pantry rows outright, so 300g of chicken you
      // already had before the shop vanished with it. Put back what was there.
      for (const it of picked) {
        const was = priorStock.find((p) => p.ingredient_id === it.id);
        if (was) await store.setPantryItem(was.ingredient_id, was.name, was.quantity, was.unit, { category: was.category, low: was.low });
        else await store.removePantryItem(it.id);
      }
      loadPantry();
    });
  }

  /* ------- chat ------- */
  async function sendMessage(text) {
    const next = [...chat, { role: "user", content: text }];
    setChat(next); setThinking(true);
    try {
      // The model was shown THIS week's plan while its edits landed on whichever
      // week the calendar was parked on, so asking to change next week while
      // looking at this one silently rewrote this one. Context and target are
      // now the same week, and the model is told which week that is.
      const viewingNow = weekOffset === 0;
      const { reply, actions } = await askAssistant(next, {
        week: plan, weekLabel: labelFor(weekOffset),
        planFrom: viewingNow ? todayIndex(anchor) : 0,
        swappableDays: viewingNow ? DAYS.slice(todayIndex(anchor)) : DAYS,
        pantry, targets, rules, profile, shoppedThisWeek: isShopped(0),
      });
      setChat([...next, { role: "assistant", content: reply }]);
      for (const a of actions || []) await runAction(a);
    } catch (e) { setChat([...next, { role: "assistant", content: e.message || "The assistant didn't answer. Everything else still works." }]); }
    setThinking(false);
  }
  const send = async () => { const v = input.trim(); if (!v || thinking) return; setInput(""); await sendMessage(v); };

  async function runAction(a) {
    if (!a?.type) return;
    if (a.type === "regenerate_week") return makePlan();

    if ((a.type === "swap_meal" || a.type === "set_meal") && plan) {
      const di = DAYS.indexOf(a.day); if (di < 0) return;
      const slotKey = (a.slot || "").toLowerCase();
      const list = templates[slotKey] || [];
      if (!list.length) return;

      // Candidates come from the template list, not from a freshly generated week.
      // A generated week reuses the same few cheap meals, so it often offered a
      // single alternative — and if that one was expensive the swap had nowhere
      // to go. Dislikes are filtered here so no swap can plant a blocked meal.
      const blockedHere = excludeDisliked(profile.dislikes || [])[slotKey] || [];
      const standing = interpretRules(rules).pins || [];
      const cap = profile.budget_cap || 65;
      const cur = plan[di].meals.find((m) => m.slot === a.slot);

      let candidates;
      if (a.type === "set_meal" && a.templateId) {
        if (blockedHere.includes(a.templateId)) {
          flash(`${a.templateId.replace(/_/g, " ")} uses something you won't eat`);
          return;
        }
        const tpl = list.find((t) => t.id === a.templateId);
        if (!tpl) { flash("Couldn't find that meal"); return; }
        candidates = [tpl];
      } else {
        // Nothing that would be off by that day (diced sweet potato on day
        // 6), and no fruit past the weekly allowance. A meal he names
        // outright (set_meal above) is his call.
        const unblocked = list.filter((t) => !blockedHere.includes(t.id));
        const fresh = unblocked.filter((t) => fitsDay(plan, di, a.slot, t));
        const allowed = fresh.length ? fresh : unblocked;
        const different = allowed.filter((t) => t.id !== cur?.id);
        // Shuffled so an affordable swap is still a varied one, rather than always
        // landing on the single cheapest meal in the slot.
        // Meals not already on the menu that week go first. A random pick
        // could turn Wednesday into a fourth burger night and leave two
        // different dinners all week.
        const onMenu = new Set(plan.map((d) => d.meals.find((m) => m.slot === a.slot)).filter((m) => m && !m.eatOut).map((m) => m.id));
        candidates = (different.length ? different : allowed).sort(() => Math.random() - 0.5)
          .sort((x, y) => onMenu.has(x.id) - onMenu.has(y.id));
      }
      if (!candidates.length) { flash("Couldn't find a swap that fits your rules"); return; }

      const withMeal = (tpl) => plan.map((d, i) => (i !== di ? d : setMealOnDay(d, a.slot, tpl, targets)));
      // Two escalating attempts. Trimming portions only touches the meals already
      // on the plan; rebalancing swaps meals on OTHER days, so it is a last resort
      // and it gets called out in the toast rather than happening quietly.
      const byTrim = (tpl) => { const w = trimToBudget(withMeal(tpl), targets, cap); return { tpl, week: w, cost: weekCost(w) }; };
      const byRebalance = (tpl) => {
        const w = rebalanceAfterSwap(withMeal(tpl), targets, cap, {
          protect: [{ day: a.day, slot: a.slot }], pins: standing, blocked: excludeDisliked(profile.dislikes || []),
        });
        return { tpl, week: w, cost: weekCost(w), moved: true };
      };

      // A swap that fits the budget by leaving two different dinners all week
      // is a worse plan, not a cheaper one. Variety-keeping options are tried
      // first, including by adjusting other days; only then anything that fits.
      const varied = (w) => !["Lunch", "Dinner"].includes(a.slot)
        || new Set(w.map((d) => d.meals.find((m) => m.slot === a.slot)).filter((m) => m && !m.eatOut).map((m) => m.id)).size >= 3;
      let picked = null, cheapest = null;
      const consider = (t) => { if (!cheapest || t.cost < cheapest.cost) cheapest = t; return t.cost <= cap; };
      const tryAll = (build, need) => { for (const c of candidates) { const t = build(c); if ((!need || varied(t.week)) && consider(t)) return t; } return null; };
      picked = tryAll(byTrim, true) || tryAll(byRebalance, true) || tryAll(byTrim, false) || tryAll(byRebalance, false);
      // Nothing fits, so take the least bad and say so rather than silently
      // blowing the cap — invariant 2 is the one he never wants broken quietly.
      if (!picked) picked = cheapest;
      if (!picked) { flash("Couldn't find a swap that fits your rules"); return; }
      // The cap is hard: a swap that would break it is refused, not applied with a warning.
      if (picked.cost > cap) { flash(`That swap would cost £${picked.cost.toFixed(2)}, over your £${cap} cap, so I left the plan as it was`); return; }

      const before = plan;
      await applyPlan(picked.week);
      const note = picked.cost > cap ? ` — £${picked.cost.toFixed(2)}, over your £${cap} cap`
        : picked.moved ? " — other meals adjusted to stay in budget" : "";
      const full = dateForDay(weekOffset, di, anchor).toLocaleDateString("en-GB", { weekday: "long" });
      // Undo used to restore React state only, leaving the swap in the database.
      flash(`Swapped ${full} ${String(a.slot).toLowerCase()} to ${picked.tpl.name}${note}`, () => applyPlan(before));
      return;
    }
    if (a.type === "add_grocery") { try { await store.addCustomItem(a.name, a.quantity || ""); setCustom(await store.getCustomItems()); flash(`Added ${a.name}`); } catch {} return; }
    if (a.type === "have_enough" && a.ingredient) return toggleEnough(a.ingredient, true);
    if (a.type === "need_again" && a.ingredient) return toggleEnough(a.ingredient, false);
    if (a.type === "pantry" && a.ingredient) return pantryAction(a.ingredient, a.state);
    if (a.type === "add_rule") { try { await store.addRule(a.text, "standing"); await loadRules(); flash("Rule saved"); } catch {} return; }
    if (a.type === "add_craving") {
      try {
        await store.addRule(a.text, "craving");
        const fresh = await store.getRules();
        setRules(fresh);
        // "Add it to next week" should change next week, not wait for the next
        // time he happens to regenerate. Never touches a week already bought for.
        const key = weekStartFor(draftOffset, anchor);
        if (!shopped.some((r) => r.week_start === key && r.shopped_at)) await makePlan(draftOffset, profile, { quiet: true, rules: fresh });
        else flash("Craving noted");
      } catch {}
      return;
    }
    if (a.type === "remove_rule") { try { const r = await store.removeRuleByText(a.match || a.text || ""); await loadRules(); flash(r ? "Rule removed" : "No matching rule"); } catch {} return; }
    if (a.type === "add_dislike" && a.item) {
      try { const p = await store.addDislike(a.item); setProfile(p); flash(`Won't plan ${a.item} again`); } catch {}
      return;
    }
    if (a.type === "remove_dislike" && a.item) {
      try { const p = await store.removeDislike(a.item); setProfile(p); flash(`${a.item} allowed again`); } catch {}
      return;
    }
    if (a.type === "set_profile" && a.field) {
      const next = { ...profile, [a.field]: a.value };
      setProfile(next); setTargets(calculateTargets(next));
      try { await store.saveProfile({ [a.field]: a.value }); } catch {}
      flash(`${a.field.replace(/_/g, " ")} updated`);
      return;
    }
    if (a.type === "log_estimate") {
      // If this estimate was requested by the "ate out" sheet, it belongs on the
      // row he tapped — not on whatever day the model named.
      // Eating happens in the real week, never the one being browsed — you can't
      // have eaten a meal next Tuesday.
      const di = a.day ? DAYS.indexOf(a.day) : (weekOffset === 0 ? dayIdx : todayIndex(anchor));
      const date = pendingLog.current?.date || iso(dateForDay(0, di >= 0 ? di : todayIndex(anchor)));
      const slot = pendingLog.current?.slot || a.slot || "Lunch";
      const row = { log_date: date, slot, status: "ate_out", meal_name: a.description || "ate out", kcal: +a.kcal || 0, protein: +a.protein || 0, carbs: +a.carbs || 0, fat: +a.fat || 0 };
      setLogs((p) => ({ ...p, [`${date}|${row.slot}`]: row }));
      try { await store.logMeal({ date, slot: row.slot, status: "ate_out", mealName: row.meal_name, kcal: row.kcal, protein: row.protein, carbs: row.carbs, fat: row.fat, note: a.description }); } catch {}
      flash(`Logged ${dateForDay(0, di >= 0 ? di : todayIndex(anchor), anchor).toLocaleDateString("en-GB", { weekday: "long" })} ${String(slot).toLowerCase()} out: ${row.meal_name}, ${row.kcal} kcal`);
    }
  }

  /* ------- derived ------- */
  function flyToBasket(el) {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const b = el.getBoundingClientRect(), pill = document.querySelector(".basketpill")?.getBoundingClientRect();
    if (!pill) return;
    const topEdge = 70;   // the count scrolls away; fly towards the top of the screen if so
    const y1 = pill.bottom < topEdge ? topEdge : pill.top + pill.height / 2;
    setFlights((fs) => [...fs, { id: Date.now() + Math.random(), x0: b.left + b.width / 2, y0: b.top + b.height / 2, x1: pill.left + pill.width / 2, y1 }]);
  }
  function openRecipe(meal, el) { setOpenFrom(el?.closest?.("[data-card]") || null); setOpenMeal(meal); }
  function stepDay(dir) {
    swipeDir.current = dir;
    if (dir > 0) { if (dayIdx < 6) setDayIdx(dayIdx + 1); else if (weekOffset < 8) { setWeekOffset(weekOffset + 1); setDayIdx(0); loadWeekIfNeeded(weekOffset + 1); } }
    else if (dayIdx > 0) setDayIdx(dayIdx - 1);
    else if (weekOffset > -8) { setWeekOffset(weekOffset - 1); setDayIdx(6); loadWeekIfNeeded(weekOffset - 1); }
  }
  const dayLog = (slot) => logs[`${iso(dateForDay(weekOffset, dayIdx, anchor))}|${slot}`];
  const consumed = (() => {
    const acc = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0, potassium: 0 };
    if (!day) return acc;
    const date = iso(dateForDay(weekOffset, dayIdx, anchor));
    day.meals.forEach((m) => {
      const log = logs[`${date}|${m.slot}`];
      if (!log || log.status === "skipped") return;
      if (log.status === "ate_out" || log.status === "swapped") { acc.kcal += +log.kcal || 0; acc.protein += +log.protein || 0; acc.carbs += +log.carbs || 0; acc.fat += +log.fat || 0; return; }
      const mm = analyseDay([m], allIngredients);
      Object.keys(acc).forEach((k) => { acc[k] += mm[k] || 0; });
    });
    // Extras: home packets eaten on top, or anything typed in by hand.
    extrasOn(date).forEach((l) => { acc.kcal += +l.kcal || 0; acc.protein += +l.protein || 0; acc.carbs += +l.carbs || 0; acc.fat += +l.fat || 0; });
    return acc;
  })();
  const planned = day ? analyseDay(day.meals, allIngredients) : null;

  const pantrySections = kitchenSections(pantry);

  const allTicked = grocery?.items.length > 0 && grocery.items.every((i) => checked[i.id]);

  if (bootError) {
    return (
      <div style={{ background: t.bg, minHeight: "100dvh", color: t.text, fontFamily: FONT, display: "flex", alignItems: "center", justifyContent: "center", padding: "calc(env(safe-area-inset-top) + 24px) 22px calc(env(safe-area-inset-bottom) + 24px)", textAlign: "center" }}>
        <div style={{ maxWidth: 320 }}>
          <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 8 }}>Couldn't load your plan</div>
          <div style={{ fontSize: 14, color: t.soft, lineHeight: 1.5, marginBottom: 20 }}>
            The database didn't answer, so nothing has been changed. Check your signal and try again.
          </div>
          <Btn kind="primary" size="lg" style={{ width: "100%" }} onClick={boot}>Try again</Btn>
          <div style={{ fontSize: 11.5, color: t.dim, marginTop: 14 }}>{bootError}</div>
        </div>
      </div>
    );
  }

  // Installed on iOS the app paints under the status bar, so the top needs the
  // same safe-area inset the bottom nav already has, or the title sits behind
  // the clock.
  return (
    <div className="app" style={{ color: t.text, fontFamily: FONT }}>
      <style>{`
        *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
        html,body,#root{height:100%;height:100dvh}
        html{background:linear-gradient(${t.bg} calc(100% - 160px),var(--bar-bg) calc(100% - 160px))}
        body{background:transparent}
        html,body{margin:0;overscroll-behavior:none;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
        button{font-family:inherit;touch-action:manipulation}input,select,textarea{font-family:inherit;font-size:16px}
        input:focus-visible,select:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid ${t.peri};outline-offset:2px}
        input,select,textarea{outline:none}
        h1,h2,h3{text-wrap:balance}
        .row{display:flex}.col{display:flex;flex-direction:column}
        .stack>*+*{margin-top:12px}
        @media(min-width:900px){.wrap{max-width:560px;margin:0 auto}}
        :root{
          --bar-h:calc(58px + env(safe-area-inset-bottom));--nav-h:0px;
          --bar-bg:#E7E5F5;--il-ghost:#E2DEF7;--il-line:#A9A6D0;--il-surface:#fff;--il-fill:#D6D2EE;--il-fill-soft:#EAE6FA;--il-stroke-soft:#8F8CB8;--il-accent:#6D4AFF;--il-accent-soft:#DDD6FF;--il-shadow-c:#171A4A;--il-shadow-o:.16;
          --ease:cubic-bezier(.23,1,.32,1);
        }
        /* The app is one fixed frame the size of the screen. The page scrolls
           INSIDE it, and the tab bar is pinned to that frame. Nothing depends on
           100vh or 100dvh, which iOS reports differently in Safari and on the
           home screen, and that was what pushed the bottom off the screen. */
        .app{position:fixed;top:0;left:0;right:0;bottom:0;height:100dvh;display:flex;flex-direction:column;overflow:hidden;background:${t.bg}}
        .scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;
          padding-top:calc(env(safe-area-inset-top) + 8px);padding-bottom:calc(24px + var(--bar-h) + var(--toast-h,0px))}
        .tile{background:${t.card};border-radius:24px;box-shadow:${t.shadow};padding:16px;position:relative;overflow:hidden}
        .tile.ink{background:linear-gradient(160deg,${t.ink2},${t.ink});color:#fff}
        .bar{position:fixed;left:0;right:0;bottom:0;box-sizing:border-box;height:var(--bar-h);padding:0 6px env(safe-area-inset-bottom);background:var(--bar-bg);border-top:1px solid #D5D2EA;display:grid;grid-template-columns:repeat(5,1fr);align-items:start;position:relative;z-index:150}
        .bar button.tab{background:none;border:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;height:56px;margin-top:1px;font-size:11px;font-weight:600;color:${t.dim};position:relative}
        .bar button.tab[aria-current]{color:${t.peri}}
        .bar button.tab[aria-current]:after{content:"";position:absolute;bottom:2px;width:5px;height:5px;border-radius:3px;background:${t.peri}}
        .bar button.tab.log{color:${t.ink}}
        .bar button.tab.log .plus{width:26px;height:26px;margin:-1px 0;border-radius:13px;background:${t.ink};color:#fff;display:grid;place-items:center}
        .press{transition:transform .16s var(--ease),background-color .16s}.press:active{transform:scale(.97)}
        .bar button.tab:active .plus,.bar button.tab:active svg{transform:scale(.92)}
        .seg{display:grid;grid-template-columns:1fr 1fr;padding:3px;background:#E3E1F0;border-radius:14px;margin:0 0 14px}
        .seg button{height:38px;border:none;border-radius:11px;background:none;font-size:15px;font-weight:600;color:${t.soft}}
        .seg button[aria-pressed="true"]{background:#fff;color:${t.text};box-shadow:0 1px 3px rgba(23,26,74,.14)}
        .il{display:block;width:100%;height:100%}
        @media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}`}</style>

      {toast && (
        <div style={{ position: "fixed", bottom: "calc(var(--bar-h) + 8px)", left: 0, right: 0, zIndex: 300, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
          <div ref={toastEl} role="status" style={{ pointerEvents: "auto", maxWidth: "calc(100% - 24px)", background: t.cardHi, border: `1px solid ${t.line}`, color: t.text, padding: "7px 8px 7px 16px", borderRadius: 100, fontSize: 13.5, lineHeight: 1.35, fontWeight: 600, display: "flex", alignItems: "center", gap: 8, boxShadow: "0 8px 24px rgba(23,26,74,.22)" }}>
            <span>{toast.msg}</span>
            {toast.undo && <button onClick={runUndo}
              style={{ background: "none", border: "none", color: t.peri, fontWeight: 700, fontSize: 14, padding: "8px 10px", minHeight: 36, flex: "none" }}>Undo</button>}
          </div>
        </div>
      )}

      {confirmToday && (
        <Modal onClose={() => setConfirmToday(false)} title="When does it arrive?"
          extra={shopped.length > 0 && (
            <button onClick={() => setRestartShop((v) => !v)} className="press" aria-pressed={restartShop}
              style={{ display: "block", width: "100%", textAlign: "left", marginTop: 4, padding: "12px 14px", borderRadius: 16, border: `1.5px solid ${restartShop ? t.peri : t.line}`, background: restartShop ? t.cardHi : "#fff", color: t.text, font: "inherit" }}>
              <span style={{ fontWeight: 700, fontSize: 14.5 }}>{restartShop ? "\u2713 " : ""}Big restart shop</span>
              <span style={{ display: "block", fontSize: 13, color: t.soft, marginTop: 3, lineHeight: 1.45 }}>Treats the kitchen as empty and rebuilds the stock-up. Up to £{FIRST_SHOP_TILL_MAX}.</span>
            </button>
          )}
          body={<>
            The week starts on delivery day and runs seven days. Meals, shelf life and the use-by order all count from that date. I'll bring your pantry up to date (meals from the last plan that you didn't log count as eaten, and fresh food past its date is cleared) and give you the full list.
            <span style={{ display: "block", marginTop: 12 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: t.peri, display: "block", marginBottom: 4 }} htmlFor="delivery-date">Delivery date</label>
              <input id="delivery-date" type="date" value={deliveryDate} min={iso(new Date())} onChange={(e) => e.target.value && setDeliveryDate(e.target.value)}
                style={{ font: "inherit", fontSize: 16, padding: "10px 12px", borderRadius: 14, border: `1.5px solid ${t.line}`, background: "#fff", color: t.text, width: "100%", boxSizing: "border-box" }} />
            </span>
          </>}>
          <Btn kind="primary" size="lg" style={{ flex: 1 }} onClick={() => shopToday(restartShop)}>Plan from {new Date(deliveryDate + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</Btn>
          <Btn size="lg" onClick={() => setConfirmToday(false)}>Cancel</Btn>
        </Modal>
      )}

      <AnimatePresence>{openMeal && <RecipePage key="recipe" from={openFrom} meal={openMeal} onBack={() => setOpenMeal(null)} hob={hob} onHob={saveHob} />}</AnimatePresence>
      <Flights flights={flights} done={(id) => setFlights((fs) => fs.filter((f) => f.id !== id))} />

      {confirmNew && (
        <Modal onClose={() => setConfirmNew(false)} title="Generate a new plan?"
          body={`This replaces the meals for ${labelFor(weekOffset).toLowerCase()} and rebuilds the shopping list. The old plan stays in your history.`}>
          <Btn kind="primary" size="lg" style={{ flex: 1 }} onClick={() => makePlan()}>Generate</Btn>
          <Btn size="lg" onClick={() => setConfirmNew(false)}>Cancel</Btn>
        </Modal>
      )}

      {confirmShop !== null && (
        <Modal onClose={() => setConfirmShop(null)} title={`Delivered: put ${confirmShop} item${confirmShop === 1 ? "" : "s"} in the kitchen?`}
          body="This records the delivery for real: what you ticked goes into your kitchen with today's date, the week is marked bought, and the next list starts. There was no confirmation here before, which made it easy to do by accident.">
          <Btn kind="good" size="lg" style={{ flex: 1 }} onClick={groceriesDone}>Yes, it arrived</Btn>
          <Btn size="lg" onClick={() => setConfirmShop(null)}>Cancel</Btn>
        </Modal>
      )}

      {pantryCheck && (
        <Modal onClose={() => dismissPantryCheck(false)} title="Shop day — quick pantry check?"
          body="Run through what actually survived the week before you shop. Anything you've run out of, or still have plenty of, changes the list.">
          <Btn kind="primary" size="lg" style={{ flex: 1 }} onClick={() => dismissPantryCheck(true)}>Check pantry</Btn>
          <Btn size="lg" onClick={() => dismissPantryCheck(false)}>Not now</Btn>
        </Modal>
      )}

      {overwrite && (
        <Modal onClose={() => setOverwrite(null)} title="Replace what you logged?"
          body={`You logged ${overwrite.existing.meal_name} here — ${Math.round(overwrite.existing.kcal)} kcal, ${Math.round(overwrite.existing.protein)}g protein. Ticking this off swaps that for the planned ${overwrite.meal.name}.`}>
          <Btn kind="primary" size="lg" style={{ flex: 1 }} onClick={confirmOverwrite}>Replace it</Btn>
          <Btn size="lg" onClick={() => setOverwrite(null)}>Keep mine</Btn>
        </Modal>
      )}

      {flexSheet && (() => { const st = flexStateFor(flexSheet.offset); return st ? <MealSheet ui={{ t, Btn, Modal }} state={st} at={{ di: flexSheet.di, slot: flexSheet.slot }} onDo={(fn) => runFlex(fn, flexSheet.offset)} onClose={() => setFlexSheet(null)} /> : null; })()}
      {flexWarn && <WarnSheet ui={{ t, Btn, Modal }} warnings={flexWarn.warnings} onChoose={chooseWarn} onKeep={() => setFlexWarn(null)} />}
      {portionAsk && <PortionSheet ui={{ t, Btn, Modal }} meal={portionAsk.meal} onClose={() => setPortionAsk(null)} onPick={(size) => { const m = portionAsk.meal; setPortionAsk(null); mark(m, "eaten", size); }} />}
      {shopCheck && <ShopCheckSheet ui={{ t, Btn, Modal }} rows={shopCheck} onSkip={() => { setShopCheck(null); setConfirmToday(true); }} onDone={(ans) => { applyShopCheckAnswers(ans); }} />}
      {homeMealSheet && (
        <HomeMealSheet ui={{ t, Btn, Modal }} meal={homeMealSheet.meal} varieties={home.varieties} counts={homeFreeFor(homeMealSheet.key, homeMealSheet.di, homeMealSheet.meal.slot)}
          onSave={changeHomeMeal} onClose={() => setHomeMealSheet(null)} />
      )}
      {homeSheet && (
        <HomeFoodSheet ui={{ t, Btn, Modal }} varieties={home.varieties} counts={homeCounts}
          title={homeSheet.mode === "instead" ? "Had home food instead" : "Had a home packet too"}
          body={homeSheet.mode === "instead" ? `${homeSheet.meal.name} stays in your kitchen and the shop list shrinks to match. Pick what you had.` : "Counts on top of the day's meals. Pick what you had."}
          buttons={[{ label: homeSheet.mode === "instead" ? "Log it instead" : "Log it", onClick: (packets) => { const hs = homeSheet; setHomeSheet(null); logHomeFood({ packets, mode: hs.mode, meal: hs.meal, date: hs.date }); } }]}
          onClose={() => setHomeSheet(null)} />
      )}
      {logSheet && (
        <Modal title="Log something" body="Counts toward today. Nothing here changes the shop list." onClose={() => setLogSheet(false)}>
          <div style={{ width: "100%", display: "grid", gap: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: t.soft }}>Snack</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {snackPresets.map((s, i) => (
                <Btn key={`${s.name}-${i}`} size="sm" kind="solid" style={{ borderRadius: 100 }}
                  onClick={() => { setLogSheet(false); logManual({ date: iso(new Date()), name: s.name, kcal: s.kcal, protein: s.protein }); }}>
                  {s.name} <span style={{ color: t.dim, fontWeight: 500 }}>{s.kcal}</span>
                </Btn>
              ))}
              <Btn size="sm" kind="ghost" style={{ borderRadius: 100 }} onClick={() => { setLogSheet(false); setManualSheet({ date: iso(new Date()), snack: true }); }}>+ New snack</Btn>
            </div>
            <Btn kind="primary" size="lg" onClick={() => { setLogSheet(false); setManualSheet({ date: iso(new Date()) }); }}>Something I ate, with numbers</Btn>
            {Object.values(homeCounts).some((n) => n > 0) && (
              <Btn kind="solid" size="lg" onClick={() => { setLogSheet(false); setHomeSheet({ date: iso(new Date()), mode: "extra" }); }}>A home packet</Btn>
            )}
            <div style={{ fontSize: 13, color: t.soft, textAlign: "center", lineHeight: 1.45 }}>To log eating out for a planned meal, tap Ate out on its card.</div>
            <Btn size="lg" kind="ghost" onClick={() => setLogSheet(false)}>Cancel</Btn>
          </div>
        </Modal>
      )}
      {manualSheet && <ManualSheet date={manualSheet.date} snack={manualSheet.snack} onClose={() => setManualSheet(null)} onSave={(f) => {
        setManualSheet(null);
        if (f.savePreset && f.name?.trim() && Number(f.kcal) > 0) savePresets([...snackPresets.filter((s) => s.name !== f.name.trim()), { name: f.name.trim(), kcal: Number(f.kcal), protein: Number(f.protein) || 0 }]);
        logManual({ date: manualSheet.date, ...f });
      }} />}

      {ateOut && (
        <Modal onClose={() => setAteOut(null)}
          title={hasEstimate(ateOut.existing) ? "Change what you ate?" : "Ate out instead"}
          body={AI_ON ? "Describe it and I'll estimate the macros, or type the numbers yourself." : "Add numbers if you know them. Leave them blank to just mark it as eaten out."}>
          <div style={{ width: "100%" }}>
            <input autoFocus value={ateOutText} onChange={(e) => setAteOutText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && confirmAteOut(ateOutText, ateOutNum)}
              placeholder="what you had (optional)"
              style={{ width: "100%", padding: "13px 15px", borderRadius: 12, background: t.card, border: `1px solid ${t.line}`, color: t.text, marginBottom: 10 }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 6 }}>
              {[["kcal", "kcal"], ["protein", "protein g"]].map(([k, l]) => (
                <label key={k} style={{ fontSize: 11, color: t.dim }}>{l}
                  <input type="number" inputMode="decimal" value={ateOutNum[k]} onChange={(e) => setAteOutNum({ ...ateOutNum, [k]: e.target.value })}
                    style={{ width: "100%", padding: "11px 12px", borderRadius: 10, background: t.card, border: `1px solid ${t.line}`, color: t.text, marginTop: 3, fontVariantNumeric: "tabular-nums" }} />
                </label>
              ))}
            </div>
            <div style={{ fontSize: 12, color: t.dim, marginBottom: 10 }}>Carbs and fat are filled in as a typical split.</div>
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }} role="group" aria-label="How healthy was it">
              {[["healthy", "Healthy"], ["unhealthy", "Unhealthy"]].map(([k, l]) => (
                <Btn key={k} size="sm" kind={ateOutKind === k ? "solid" : "ghost"} style={chipBtn} onClick={() => setAteOutKind(k)}>{l}</Btn>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn kind="good" size="lg" style={{ flex: 1 }} onClick={() => confirmAteOut(ateOutText, ateOutNum)}>
                {Number(ateOutNum.kcal) > 0 ? "Log it" : hasEstimate(ateOut.existing) ? "Save" : "Mark as eaten out"}
              </Btn>
              {hasEstimate(ateOut.existing) || ateOut.existing
                ? <Btn kind="danger" size="lg" onClick={clearAteOut}>Clear log</Btn>
                : <Btn size="lg" onClick={() => setAteOut(null)}>Cancel</Btn>}
            </div>
          </div>
        </Modal>
      )}

      <main className="scroll"><div className="wrap" style={{ padding: "0 16px" }}>
        {tab === "plan" && (
          <header style={{ padding: "6px 0 14px" }}>
            <div style={{ fontSize: 14, color: t.soft, marginBottom: 2 }}>
              {dateForDay(weekOffset, dayIdx, anchor).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
            </div>
            <h1 style={{ fontSize: 32, fontWeight: 600, letterSpacing: "-.03em", margin: 0, textWrap: "balance" }}>
              {iso(dateForDay(weekOffset, dayIdx, anchor)) === iso(new Date()) ? "Today" : DAYS[dayIdx] ? DAY_NAMES_LONG[DAY_NAMES.indexOf(DAYS[dayIdx])] || DAYS[dayIdx] : "Plan"}
            </h1>
          </header>
        )}

        {/* ---------- PLAN ---------- */}
        {tab === "plan" && (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 16, background: t.card, boxShadow: t.shadow, borderRadius: 20, padding: 6 }}>
              <Btn size="sm" kind="ghost" style={{ border: "none", opacity: weekOffset <= -8 ? .3 : 1 }}
                onClick={() => { if (weekOffset > -8) { setWeekOffset((o) => o - 1); loadWeekIfNeeded(weekOffset - 1); } }}>←</Btn>
              <div style={{ textAlign: "center", flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{labelFor(weekOffset)}</div>
                <div style={{ fontSize: 11.5, color: t.dim }}>
                  {dateForDay(weekOffset, 0, anchor).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – {dateForDay(weekOffset, 6, anchor).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                </div>
              </div>
              <Btn size="sm" kind="ghost" style={{ border: "none", opacity: weekOffset >= 8 ? .3 : 1 }}
                onClick={() => { if (weekOffset < 8) { setWeekOffset((o) => o + 1); loadWeekIfNeeded(weekOffset + 1); } }}>→</Btn>
            </div>

            {!plan && !booted ? (
              <div style={{ background: t.card, boxShadow: t.shadow, borderRadius: 24, padding: "36px 22px", textAlign: "center", fontSize: 14, color: t.soft }}>
                Loading your plan…
              </div>
            ) : !plan ? (
              <div style={{ background: t.card, boxShadow: t.shadow, borderRadius: 24, padding: "36px 22px", textAlign: "center" }}>
                <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 6 }}>Not generated yet</div>
                <div style={{ fontSize: 14, color: t.soft, marginBottom: 20, lineHeight: 1.5 }}>There's no plan for {labelFor(weekOffset).toLowerCase()}.</div>
                <Btn kind="primary" size="lg" onClick={() => makePlan(weekOffset)} disabled={busy}>{busy ? "Generating…" : "Generate now"}</Btn>
              </div>
            ) : (
              <>
                <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6, marginBottom: 18 }}>
                  {DAYS.map((d, i) => {
                    const on = i === dayIdx, isToday = weekOffset === 0 && i === sinceShop;
                    return (
                      <button key={d} onClick={() => { swipeDir.current = Math.sign(i - dayIdx); setDayIdx(i); }}
                        style={{ flex: "1 0 60px", background: on ? t.cardHi : "transparent", border: `1px solid ${on ? t.peri : t.line}`, borderRadius: 18, padding: "10px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: isToday ? t.peri : t.soft }}>{d}</span>
                        <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 16, fontWeight: 600, color: t.text }}>{dateForDay(weekOffset, i, anchor).getDate()}</span>
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
                  <Btn size="sm" kind="ghost" aria-label="Previous day" disabled={dayIdx === 0 && weekOffset <= -8} onClick={() => stepDay(-1)}>← Prev</Btn>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{dateForDay(weekOffset, dayIdx, anchor).toLocaleDateString("en-GB", { weekday: "long" })}</div>
                  <Btn size="sm" kind="ghost" aria-label="Next day" disabled={dayIdx === 6 && weekOffset >= 8} onClick={() => stepDay(1)}>Next →</Btn>
                </div>

                <SwipeDay id={`${weekOffset}:${dayIdx}`} dir={swipeDir.current} canPrev={dayIdx > 0 || weekOffset > -8} canNext={dayIdx < 6 || weekOffset < 8} onStep={stepDay}>
                {(() => {
                  const dateIso = iso(dateForDay(weekOffset, dayIdx, anchor));
                  const nextMeal = day.meals.find((m) => !m.eatOut && !dayLog(m.slot));
                  const bar = (label, value, target, unit, color) => (
                    <div key={label} className="tile" style={{ padding: "14px 16px" }}>
                      <div style={{ fontSize: 13, color: t.soft }}>{label}</div>
                      <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-.03em", marginTop: 2 }}><Roll value={value} /><span style={{ fontSize: 14, fontWeight: 400, color: t.soft }}> {unit}</span></div>
                      <div style={{ marginTop: 10 }}><Bar pct={value / target} color={color} /></div>
                      <div style={{ fontSize: 13, color: t.soft, marginTop: 6 }}>of {Math.round(target)} {unit}</div>
                    </div>
                  );
                  return (
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
                      <div style={{ gridColumn: "1 / -1" }}>
                        <DayDial eaten={consumed.kcal} target={targets.targetKcal} proteinEaten={consumed.protein} proteinTarget={targets.protein} />
                      </div>
                      {nextMeal && weekOffset === 0 && dateIso === iso(new Date()) && (
                        <section data-card className="tile" style={{ gridColumn: "1 / -1", display: "grid", gridTemplateColumns: "1fr 92px", gap: 10, padding: 18 }}>
                          <div>
                            <span style={{ display: "inline-flex", height: 26, alignItems: "center", padding: "0 10px", borderRadius: 13, background: t.cardHi, color: "#3B22C4", fontSize: 13, fontWeight: 600 }}>Cook next, {nextMeal.slot.toLowerCase()}</span>
                            <h2 style={{ fontSize: 20, lineHeight: 1.2, fontWeight: 600, letterSpacing: "-.015em", margin: "8px 0 4px" }}>{nextMeal.name}</h2>
                            <div style={{ fontSize: 13.5, color: t.soft, marginBottom: 12 }}>{nextMeal.time ? `${nextMeal.time} min, ` : ""}{Math.round(nextMeal.kcal)} kcal, {Math.round(nextMeal.protein)} g protein</div>
                            <Btn kind="primary" size="md" onClick={(e) => openRecipe(nextMeal, e.currentTarget)} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><Icon name="play" size={18} />Start cooking</Btn>
                          </div>
                          <div style={{ width: 92, height: 92, alignSelf: "end" }}><Illus kind={mealKind(nextMeal)} id="next" /></div>
                        </section>
                      )}
                      {bar("Carbs", consumed.carbs, targets.carbs, "g", t.peri)}
                      {bar("Fat", consumed.fat, targets.fat, "g", "#E39B2B")}
                      <div className="tile" style={{ gridColumn: "1 / -1", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, padding: "14px 16px" }}>
                        {[["Fibre", consumed.fibre, targets.fiber, "g"], ["Potassium", consumed.potassium, targets.potassium, "mg"]].map(([l, v, tg, u]) => (
                          <div key={l}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: t.soft }}><span>{l}</span><span>{Math.round(v)} of {Math.round(tg)} {u}</span></div>
                            <div style={{ marginTop: 10 }}><Bar pct={v / tg} color={t.mint} /></div>
                          </div>
                        ))}
                      </div>
                      <div style={{ gridColumn: "1 / -1", fontSize: 13, color: t.dim, textAlign: "center" }}>Full plan for the day: {planned.kcal} kcal, {planned.protein} g protein</div>
                    </div>
                  );
                })()}

                <div className="stack" style={{ marginBottom: 18 }}>
                  {day.meals.map((m, i) => (
                    <MealCard key={i} meal={m} log={dayLog(m.slot)} onOpen={openRecipe} onMark={weekOffset > 0 ? () => flash("That week has not started yet. Plan it here, log it when it comes.") : mark} readOnly={weekOffset < 0} missing={missingFor(m, weekOffset, dayIdx)} mark={day.blocks?.[m.slot]}
                      onChange={["Breakfast", "Lunch", "Dinner"].includes(m.slot) && !dayLog(m.slot) && (weekOffset > 0 || iso(dateForDay(weekOffset, dayIdx, anchor)) >= iso(new Date())) ? (mm) => setFlexSheet({ di: dayIdx, slot: mm.slot, offset: weekOffset }) : null}
                      onHome={Object.values(homeCounts).some((n) => n > 0) ? (mm) => setHomeSheet({ meal: mm, date: iso(dateForDay(weekOffset, dayIdx, anchor)), mode: "instead" }) : null}
                      onEatHome={weekOffset > 0 ? () => flash("That week has not started yet. Plan it here, log it when it comes.") : (mm) => logHomeFood({ packets: mm.packets, mode: "plan", meal: mm, date: iso(dateForDay(weekOffset, dayIdx, anchor)) })}
                      onChangeHome={(mm) => setHomeMealSheet({ meal: mm, key: weekStartFor(weekOffset, anchor), di: dayIdx })} />
                  ))}
                </div>
                </SwipeDay>

                {weekOffset === 0 && (() => {
                  const date = iso(dateForDay(weekOffset, dayIdx, anchor));
                  const ex = extrasOn(date);
                  return (
                    <div style={{ marginBottom: 18 }}>
                      {ex.length > 0 && <div style={{ fontSize: 11, fontWeight: 700, color: t.soft, margin: "2px 0 8px" }}>Also had</div>}
                      <div className="stack" style={{ marginBottom: 10 }}>
                        {ex.map((l) => (
                          <div key={l.slot} style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, boxShadow: t.shadow, borderRadius: 20, padding: "11px 14px" }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 15, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.meal_name}</div>
                              <div style={{ fontVariantNumeric: "tabular-nums", fontSize: 12.5, color: t.soft }}>{Math.round(l.kcal)} kcal · {Math.round(l.protein)}g protein</div>
                            </div>
                            <button aria-label="remove" onClick={() => removeExtra(l)} style={{ background: "none", border: "none", color: t.dim, fontSize: 20, padding: "4px 8px" }}>×</button>
                          </div>
                        ))}
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        {Object.values(homeCounts).some((n) => n > 0) && <Btn size="sm" kind="solid" style={{ flex: 1 }} onClick={() => setHomeSheet({ date, mode: "extra" })}>Had a home packet too</Btn>}
                        <Btn size="sm" kind="solid" style={{ flex: 1 }} onClick={() => setManualSheet({ date })}>Log something else</Btn>
                      </div>
                    </div>
                  );
                })()}

                <Btn kind="ghost" size="md" style={{ width: "100%" }} onClick={() => setConfirmNew(true)} disabled={busy}>
                  {busy ? "Generating…" : "Generate a new plan"}
                </Btn>
              </>
            )}
          </>
        )}

        {/* ---------- GROCERIES ---------- */}
        {overdue && (tab === "plan" || tab === "groceries") && (
          <div style={{ background: "rgba(168,88,15,.08)", border: `1px solid rgba(168,88,15,.35)`, borderRadius: 20, padding: "13px 15px", marginBottom: 14 }}>
            <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 4 }}>
              You're {sinceShop - 6} day{sinceShop - 6 === 1 ? "" : "s"} past this plan
            </div>
            <div style={{ fontSize: 13, color: t.soft, lineHeight: 1.5, marginBottom: 11 }}>
              It covered the seven days from your last shop on {dateForDay(0, 0, anchor).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}.
              Nothing was bought for since, so these days have no meals rather than being quietly rolled into a new week.
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn kind="good" size="sm" style={{ flex: 1 }} onClick={() => { setDeliveryDate(iso(new Date(Date.now() + (preFirstShop ? 86400000 : 0)))); setRestartShop(false); startPlanShop(); }}>Plan a shop</Btn>
              <Btn size="sm" onClick={() => makePlan(0)}>Extend this one</Btn>
            </div>
          </div>
        )}

        {(tab === "groceries" || tab === "pantry") && (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "6px 0 14px" }}>
              <h1 style={{ fontSize: 32, fontWeight: 600, letterSpacing: "-.03em", margin: 0 }}>Shop</h1>
              <Btn size="sm" kind="solid" onClick={() => setTab("shops")}>Past shops</Btn>
            </div>
            <div className="seg" role="group" aria-label="Shop view">
              <button aria-pressed={tab === "groceries"} onClick={() => setTab("groceries")}>To buy</button>
              <button aria-pressed={tab === "pantry"} onClick={() => setTab("pantry")}>In the kitchen</button>
            </div>
          </>
        )}

        {tab === "groceries" && staleShop && (
          <div style={{ background: "rgba(168,88,15,.08)", border: `1px solid rgba(168,88,15,.35)`, borderRadius: 20, padding: "13px 15px", marginBottom: 14 }}>
            <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 4 }}>Did you shop this week?</div>
            <div style={{ fontSize: 13, color: t.soft, lineHeight: 1.5, marginBottom: 11 }}>
              This week still reads as not bought. If you went and didn't tap “Delivered”,
              your pantry is out of date and these amounts are too high.
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn kind="good" size="sm" style={{ flex: 1 }} onClick={() => {
                setShopOffset(0); setChecked({}); dismissShopCheck();
                flash("Tick what arrived, then Delivered");
              }}>I already shopped</Btn>
              <Btn size="sm" onClick={dismissShopCheck}>Not yet</Btn>
            </div>
          </div>
        )}

        {tab === "groceries" && (
          <>
            {/* One navigator for the whole tab, above everything, so the week
                you're looking at is never in doubt. Browsing here changes which
                week's data you see; it never changes what the app thinks the
                date is — that comes from weekStartFor(0, anchor) inside shopView. */}
            {tab === "groceries" && (
              <div style={{ marginBottom: 12 }}>
                <Btn kind="good" size="lg" style={{ width: "100%" }} disabled={busy} onClick={() => { setDeliveryDate(iso(new Date(Date.now() + (preFirstShop ? 86400000 : 0)))); setRestartShop(false); startPlanShop(); }}>
                  {busy ? "Working…" : shopped.length && sinceShop === 0 ? "Rebuild the plan from today" : preFirstShop ? "Set the delivery date" : "Plan a shop"}
                </Btn>
                <div style={{ fontSize: 12.5, color: t.dim, marginTop: 7, textAlign: "center", lineHeight: 1.45 }}>
                  {preFirstShop ? "Pick the day it arrives. The kitchen starts empty, so this is the full list with the stock-up."
                    : "Pick the delivery day. I plan around what is left in the kitchen and list only what is missing."}
                </div>
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 14, background: t.card, boxShadow: t.shadow, borderRadius: 20, padding: 6 }}>
              <Btn size="sm" kind="ghost" style={{ border: "none", opacity: shopOffset <= -8 ? .3 : 1 }}
                onClick={() => { if (shopOffset > -8) { setShopOffset(shopOffset - 1); setChecked({}); } }}>←</Btn>
              <div style={{ textAlign: "center", flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{view.label}</div>
                <div style={{ fontSize: 11.5, color: view.bought ? t.teal : t.dim }}>
                  {preFirstShop && !view.readOnly ? "Not shopped yet" : view.status}{view.readOnly ? " · history" : ""}
                </div>
              </div>
              <Btn size="sm" kind="ghost" style={{ border: "none", opacity: shopOffset >= 8 ? .3 : 1 }}
                onClick={() => { if (shopOffset < 8) { setShopOffset(shopOffset + 1); setChecked({}); } }}>→</Btn>
            </div>
          </>
        )}

        {tab === "groceries" && !view.showList && (
          <div style={{ background: t.card, boxShadow: t.shadow, borderRadius: 24, padding: "36px 22px", textAlign: "center" }}>
            <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 6 }}>
              {busy ? "Building the list…"
                : view.empty === "nothing-left" ? "Nothing left to buy"
                : view.empty === "all-covered" ? "Nothing to buy"
                : view.readOnly ? "No plan saved" : "No plan yet"}
            </div>
            <div style={{ fontSize: 14, color: t.soft, marginBottom: view.canGenerate && !busy ? 20 : 0, lineHeight: 1.5 }}>
              {busy ? `Putting ${view.label.toLowerCase()}'s meals together.`
                : view.empty === "nothing-left" ? `${view.status.replace("✓ ", "")}, and the kitchen already covers the rest of the week.`
                : view.empty === "all-covered" ? "Your pantry already covers every meal on this plan."
                : view.readOnly ? `No plan was ever saved for ${view.label.toLowerCase()}.`
                : `The list is built from ${view.label.toLowerCase()}'s meals, and there's no plan for it yet.`}
            </div>
            {view.canGenerate && !busy && <Btn kind="primary" size="lg" onClick={() => makePlan(shopOffset)}>Generate now</Btn>}
          </div>
        )}

        {tab === "groceries" && view.showList && grocery && (
          <>
            <h2 style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-.02em", margin: "0 0 12px" }}>{view.readOnly ? "What you bought" : "Shopping list"}</h2>
            {/* One number: what this shop costs at the till. The first shop (stock-up) may reach £90; every
                later shop is held to the weekly budget. */}
            {(() => {
              const cap = profile.budget_cap || 65;
              const first = shopped.length === 0 || (shopped.length === 1 && shopKey === shopped[0].week_start) || firstKeys.includes(shopKey);
              const limit = first ? FIRST_SHOP_TILL_MAX : cap;
              const shop = grocery.estimatedTotal;
              const ok = shop <= limit + 0.0001;
              const freezerEmpty = home.loaded && (home.needsSetup || home.varieties.length === 0);
              const dropped = (shopPlan || []).flatMap((d) => d.meals).filter((m) => m.dropped).length;
              return (
                <div style={{ background: t.ink, color: "#fff", borderRadius: 28, padding: "20px 20px 18px", marginBottom: 14, boxShadow: t.shadow }}>
                  {first && !view.readOnly && <div style={{ fontSize: 12.5, fontWeight: 700, color: t.mint, marginBottom: 10 }}>First shop (stock-up)</div>}
                  <div style={{ fontSize: 12, fontWeight: 600, color: t.inkText }}>This shop: about</div>
                  <div style={{ fontVariantNumeric: "tabular-nums", fontSize: 40, fontWeight: 600, letterSpacing: "-.03em", lineHeight: 1.1, color: ok ? "#fff" : "#FF8A80" }}>£{shop.toFixed(2)}</div>
                  <div style={{ height: 6, borderRadius: 3, background: "rgba(255,255,255,.14)", margin: "14px 0 6px", overflow: "hidden" }} aria-hidden="true">
                    <div style={{ height: "100%", width: `${Math.min(100, shop / limit * 100)}%`, borderRadius: 3, background: ok ? t.mint : "#FF8A80" }} />
                  </div>
                  <div style={{ fontSize: 12.5, color: t.inkText, fontVariantNumeric: "tabular-nums" }}>
                    {first ? `up to £${limit} for the first shop` : `of your £${limit} budget`}
                  </div>
                  {dropped > 0 && (
                    <div style={{ fontSize: 13, color: t.inkText, marginTop: 12, lineHeight: 1.5 }}>
                      {dropped} meal{dropped === 1 ? " was" : "s were"} left open to stay in the budget. {freezerEmpty ? "Home meals bring this back up." : ""}
                    </div>
                  )}
                  {freezerEmpty && (
                    <button onClick={() => setTab("home")} className="press"
                      style={{ display: "block", width: "100%", textAlign: "left", marginTop: 12, padding: "11px 13px", borderRadius: 16, border: "1px solid rgba(196,198,238,.35)", background: "rgba(255,255,255,.07)", color: "#fff", font: "inherit", fontSize: 13.5, lineHeight: 1.45 }}>
                      Add your home meals in Freezer — they bring the plan down.
                    </button>
                  )}
                  <div style={{ fontSize: 12, color: "rgba(196,198,238,.7)", marginTop: 10 }}>
                    Prices from {new Date(catalogue.scannedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}. Offers change, so the till can differ.
                  </div>
                </div>
              );
            })()}
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "0 0 14px" }}>
              <span style={{ fontSize: 13, fontWeight: 600, background: t.card, boxShadow: t.shadow, borderRadius: 100, padding: "6px 12px", fontVariantNumeric: "tabular-nums" }}>{grocery.items.length} items</span>
              {view.canEditItems && <span className="basketpill" style={{ fontSize: 13, fontWeight: 600, background: Object.values(checked).some(Boolean) ? t.mint : t.card, color: Object.values(checked).some(Boolean) ? "#fff" : t.soft, boxShadow: t.shadow, borderRadius: 100, padding: "6px 12px", fontVariantNumeric: "tabular-nums" }}><Bump n={Object.values(checked).filter(Boolean).length}><Roll value={Object.values(checked).filter(Boolean).length} /> in basket</Bump></span>}
              {view.bought && !view.readOnly && <span style={{ fontSize: 13, color: t.teal }}>Already shopped, this is what's still missing</span>}
            </div>

            {view.canMarkShopped && (
              <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
                <Btn kind="solid" size="md" style={{ flex: 1 }}
                  onClick={() => setChecked(allTicked ? {} : Object.fromEntries(grocery.items.map((i) => [i.id, true])))}>
                  {allTicked ? "Clear all" : "Select all"}
                </Btn>
                <Btn kind="good" size="md" style={{ flex: 1.4 }}
                  onClick={() => setConfirmShop(grocery.items.filter((i) => checked[i.id]).length)}>Delivered →</Btn>
              </div>
            )}

            {grocery.byAisle.map((sec) => (
              <div key={sec.aisle} style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "0 4px 8px" }}>
                  <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-.01em" }}>{AISLE[sec.aisle]}</span>
                  <span style={{ fontSize: 13, color: t.dim, fontVariantNumeric: "tabular-nums" }}>{sec.items.filter((i) => checked[i.id]).length}/{sec.items.length}</span>
                </div>
                <div style={{ background: t.card, boxShadow: t.shadow, borderRadius: 24, overflow: "hidden" }}>
                  {sec.items.map((it, ri) => (
                    <div key={it.id} style={{ borderTop: ri ? `1px solid ${t.line}` : "none" }}>
                      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12, padding: "14px 16px", opacity: checked[it.id] ? .5 : 1 }}>
                        <button className="tick" aria-label={checked[it.id] ? `Untick ${it.name}` : `Tick ${it.name}`} aria-pressed={!!checked[it.id]} onClick={(e) => { if (!view.canEditItems) return; if (!checked[it.id]) flyToBasket(e.currentTarget); setChecked((p) => ({ ...p, [it.id]: !p[it.id] })); }}
                          style={{ width: 30, height: 30, borderRadius: 15, border: `2px solid ${checked[it.id] ? t.mint : "#C9C8DE"}`, background: checked[it.id] ? t.mint : "transparent", color: "#fff", display: "grid", placeItems: "center", flexShrink: 0, opacity: view.canEditItems ? 1 : .4 }}>
                          {checked[it.id] ? <Icon name="check" size={16} /> : null}
                        </button>
                        <div style={{ flex: 1, minWidth: 0 }} onClick={() => setGuide((g) => ({ ...g, [it.id]: !g[it.id] }))}>
                          <div style={{ fontSize: 16.5, fontWeight: 600, textDecoration: checked[it.id] ? "line-through" : "none" }}>{it.name}</div>
                          <div style={{ fontSize: 14, color: t.peri, fontWeight: 600, marginTop: 1 }}>{it.display}</div>
                          <div style={{ fontSize: 12, color: t.dim, marginTop: 2 }}>
                            {it.product ? `${it.product} · ` : ""}£{it.estCost.toFixed(2)}{it.note ? ` · ${it.note}` : it.longLife ? " · lasts weeks" : ""}{markedSub(shopKey, it.id) ? " · substituted" : ""}
                            {it.usedIn?.length ? ` · for ${it.usedIn.length} meal${it.usedIn.length === 1 ? "" : "s"}` : ""}
                          </div>
                        </div>
                        {view.canEditItems && (
                          <div style={{ flexBasis: "100%", display: "flex", gap: 6, flexWrap: "wrap", paddingLeft: 42 }}>
                            <Btn size="sm" kind="ghost" aria-label={`I have enough ${it.name}`} style={{ color: t.soft }}
                              onClick={(e) => { e.stopPropagation(); toggleEnough(it.id, true, it); }}>Have it</Btn>
                            <Btn size="sm" kind="ghost" aria-pressed={markedSub(shopKey, it.id)} aria-label={`${it.name} was substituted`}
                              style={{ color: markedSub(shopKey, it.id) ? t.amber : t.soft, fontWeight: markedSub(shopKey, it.id) ? 700 : undefined }}
                              onClick={(e) => { e.stopPropagation(); toggleSub(shopKey, it.id); }}>{markedSub(shopKey, it.id) ? "Substituted ✓" : "Substituted"}</Btn>
                            {!it.custom && (
                              <Btn size="sm" kind="ghost" aria-label={`${it.name} is not available`} style={{ color: t.soft }}
                                onClick={(e) => { e.stopPropagation(); skipShop(it.id, true); }}>Not available</Btn>
                            )}
                          </div>
                        )}
                      </div>
                      {guide[it.id] && (it.usedIn?.length > 0 || it.guide) && (
                        <div style={{ padding: "4px 16px 16px 58px" }}>
                          {it.usedIn?.length > 0 && (
                            <>
                              <div style={{ fontSize: 10.5, fontWeight: 700, color: t.peri, marginBottom: 6 }}>What it's for</div>
                              <div style={{ marginBottom: it.guide ? 14 : 0 }}>
                                {it.usedIn.map((u, i) => (
                                  <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "4px 0" }}>
                                    <div style={{ fontSize: 14, lineHeight: 1.45, minWidth: 0 }}>
                                      <span style={{ color: t.soft, fontWeight: 600 }}>{u.day} {u.slot.toLowerCase()}</span>
                                      <span style={{ color: t.dim }}> · </span>{u.meal}
                                    </div>
                                    {/* Grams mean nothing at the shelf; this is the
                                        same kitchen wording the recipe uses. */}
                                    <span style={{ fontSize: 12.5, color: t.dim, fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>{kitchenAmount(it.id, u.qty)}</span>
                                  </div>
                                ))}
                              </div>
                            </>
                          )}
                          {it.guide && (
                            <>
                              <div style={{ fontSize: 10.5, fontWeight: 700, color: t.teal, marginBottom: 4 }}>Go for</div>
                              <div style={{ fontSize: 14, lineHeight: 1.55, marginBottom: 10 }}>{it.guide.pick}</div>
                              <div style={{ fontSize: 10.5, fontWeight: 700, color: t.coral, marginBottom: 4 }}>Avoid</div>
                              <div style={{ fontSize: 14, lineHeight: 1.55 }}>{it.guide.avoid}</div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {haveEnough.length > 0 && view.canEditItems && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: t.soft, marginBottom: 9 }}>Skipping — you said you have enough</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {haveEnough.map((id) => {
                    const ing = allIngredients.find((x) => x.id === id);
                    return <Btn key={id} size="sm" onClick={() => toggleEnough(id, false)} style={{ borderRadius: 100 }}>{ing?.name || id} <span style={{ color: t.peri }}>+ add back</span></Btn>;
                  })}
                </div>
              </div>
            )}

            {skipsFor(shopKey).length > 0 && view.canEditItems && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: t.soft, marginBottom: 9 }}>Skipped this shop. Meals that need these are left out</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {skipsFor(shopKey).map((id) => {
                    const ing = allIngredients.find((x) => x.id === id);
                    return <Btn key={id} size="sm" onClick={() => skipShop(id, false)} style={{ borderRadius: 100 }}>{ing?.name || id} <span style={{ color: t.peri }}>+ put back</span></Btn>;
                  })}
                </div>
              </div>
            )}

            <div style={{ margin: "14px 0 6px", fontSize: 11.5, fontWeight: 700, color: t.soft }}>Snacks, optional</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 12 }}>
              {[["Fresh edamame", "1 bag"], ["Carrots and hummus", "1 bag, 1 tub"], ["Granola or cereal", "1 box"], ["Pepperoni", "1 pack"]].map(([n, q]) => (
                <Btn key={n} size="sm" disabled={custom.some((c) => c.name === n)} onClick={async () => { try { await store.addCustomItem(n, q); setCustom(await store.getCustomItems()); flash(`${n} added to the list`); } catch {} }} style={{ borderRadius: 100 }}>{custom.some((c) => c.name === n) ? `${n}, on the list` : `+ ${n}`}</Btn>
              ))}
            </div>
            <AddItem onAdd={async (n, q) => { try { await store.addCustomItem(n, q); setCustom(await store.getCustomItems()); flash("Added"); } catch {} }} />
            {custom.length > 0 && (
              <div className="stack" style={{ marginTop: 14 }}>
                {custom.map((c) => (
                  <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, boxShadow: t.shadow, borderRadius: 20, padding: "13px 14px" }}>
                    <span style={{ flex: 1, fontSize: 15 }}>{c.name}</span>
                    <span style={{ fontSize: 13, color: t.soft }}>{c.quantity}</span>
                    <button onClick={async () => { await store.deleteCustomItem(c.id); setCustom(await store.getCustomItems()); }} style={{ background: "none", border: "none", color: t.dim, fontSize: 20 }}>×</button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ---------- PANTRY ---------- */}
        {tab === "pantry" && (
          <>
            <h2 style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-.02em", margin: "0 0 4px" }}>Your kitchen</h2>
            {kitchenBlank(pantry)
              ? <div style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 24, padding: "28px 22px", textAlign: "center", boxShadow: t.shadow }}>
                  <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 14 }}>Nothing in the kitchen yet. Do your first shop.</div>
                  <Btn kind="primary" size="lg" onClick={() => setTab("groceries")}>Go to Shop</Btn>
                </div>
              : <p style={{ fontSize: 13.5, color: t.soft, margin: "0 0 18px" }}>The shopping list checks this first, so you don't buy things twice.</p>}
            {pantrySections.map((sec) => sec.items.length > 0 && (
              <div key={sec.key} style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: sec.key === "out" ? t.coral : sec.key === "low" ? t.amber : t.soft, marginBottom: 9, display: "flex", alignItems: "center", gap: 8 }}>
                  {sec.label}
                  {sec.key === "out" && <span style={{ fontWeight: 600, color: t.soft }}>These go on the next shop list</span>}
                </div>
                <div className="stack">
                  {sec.items.map((it) => (
                    <div key={it.ingredient_id} style={sec.key === "out"
                      ? { background: "rgba(194,65,59,.09)", border: `1.5px solid ${t.coral}`, borderRadius: 20, padding: "13px 14px" }
                      : { background: t.card, border: `1px solid ${sec.key === "low" ? "rgba(168,88,15,.4)" : t.line}`, borderRadius: 20, padding: "13px 14px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10 }}>
                        <span style={{ flex: "1 1 45%", minWidth: 0, fontSize: 15.5, fontWeight: 600, textDecoration: sec.key === "out" ? "line-through" : "none", textDecorationColor: t.coral }}>{it.name}</span>
                        {sec.key === "out"
                          ? <span style={{ fontSize: 12, fontWeight: 700, color: "#fff", background: t.coral, borderRadius: 100, padding: "3px 10px" }}>Ran out</span>
                          : <span style={{ flex: "1 1 50%", minWidth: 0, textAlign: "right", fontSize: 13.5, color: sec.key === "low" ? t.amber : t.soft, fontWeight: sec.key === "low" ? 700 : 400, fontVariantNumeric: "tabular-nums" }}>
                              {sec.key === "low" ? "Low: " : ""}{it.category === "cupboard" ? "Have it" : `${kitchenAmount(it.ingredient_id, Math.round(Number(it.quantity)))}${SCOOPED.has(it.ingredient_id) ? " (estimate)" : ""}`}{it.purchased_on ? ` · in ${new Date(it.purchased_on + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}{frozen[it.ingredient_id] ? " · frozen" : ""}
                            </span>}
                      </div>
                      <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                        {sec.key === "out"
                          ? <Btn size="sm" kind="solid" onClick={() => pantryAction(it.ingredient_id, "some")}>Still have some</Btn>
                          : <Btn size="sm" onClick={() => pantryAction(it.ingredient_id, "out")}>Ran out</Btn>}
                        {sec.key !== "out" && it.category !== "cupboard" && <Btn size="sm" onClick={() => pantryAction(it.ingredient_id, "low")}>Running low</Btn>}
                        {sec.key !== "out" && it.category !== "cupboard" && <Btn size="sm" onClick={() => pantryAction(it.ingredient_id, "plenty")}>Got plenty</Btn>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}

        {/* ---------- AI ---------- */}
        {tab === "shops" && <PastShops store={store} flash={flash} onBack={() => setTab("groceries")} />}

        {tab === "ai" && (
          <div style={{ display: "flex", flexDirection: "column", minHeight: "calc(100dvh - env(safe-area-inset-top) - var(--nav-h) - 140px)" }}>
            <Btn size="sm" kind="ghost" onClick={() => setTab("plan")} style={{ marginBottom: 10 }}>Back</Btn>
            <h2 style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-.025em", margin: "6px 0 6px" }}>zofood ai</h2>
            <p style={{ fontSize: 13.5, color: t.soft, margin: "0 0 16px" }}>It can change your plan, list, pantry and settings — just ask.</p>

            {chat.length === 0 && (
              <div className="stack" style={{ marginBottom: 16 }}>
                {["swap tomorrow's dinner", "I always want a burger on Fridays", "I'm out of rice", "no avocado in the shop, what else?", "I fancy Thai food this week"].map((s) => (
                  <button key={s} onClick={() => setInput(s)} style={{ width: "100%", textAlign: "left", background: t.card, boxShadow: t.shadow, borderRadius: 18, padding: "13px 15px", fontSize: 14, color: t.soft }}>{s}</button>
                ))}
              </div>
            )}

            <div style={{ flex: 1 }}>
              <div className="stack">
                {chat.map((m, i) => (
                  <div key={i} style={{ background: m.role === "user" ? t.cardHi : t.card, border: `1px solid ${t.line}`, borderRadius: 20, padding: "13px 15px", marginLeft: m.role === "user" ? 28 : 0, marginRight: m.role === "user" ? 0 : 28 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: t.dim, marginBottom: 5 }}>{m.role === "user" ? "you" : "zofood"}</div>
                    <div style={{ fontSize: 14.5, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{m.content}</div>
                  </div>
                ))}
                {thinking && <div style={{ fontSize: 13.5, color: t.dim, padding: "6px 2px" }}>thinking…</div>}
                <div ref={chatEnd} />
              </div>
            </div>

            <div style={{ position: "sticky", bottom: "calc(var(--nav-h) + 8px)", background: t.bg, paddingTop: 12, display: "flex", gap: 8 }}>
              <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()}
                placeholder="ask anything…"
                style={{ flex: 1, background: t.card, border: `1px solid ${t.line}`, borderRadius: 18, padding: "14px 15px", color: t.text }} />
              <Btn kind="primary" size="lg" onClick={send} disabled={thinking} style={{ padding: "0 18px" }}>→</Btn>
            </div>
          </div>
        )}

        {/* ---------- HOME MEALS ---------- */}
        {tab === "home" && (
          <HomeStock ui={{ t, Btn, Modal, Section, Empty }} flash={flash} today={iso(new Date())} profile={profile} home={home} reloadHome={loadHome} logHomeFood={logHomeFood} />
        )}

        {/* ---------- SETTINGS ---------- */}
        {tab === "settings" && (
          <>
            <h2 style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-.025em", margin: "6px 0 6px" }}>Goals</h2>
            <p style={{ fontSize: 13.5, color: t.soft, margin: "0 0 18px", lineHeight: 1.5 }}>Change anything here and your targets update straight away. The next plan you haven't shopped for rebuilds around it.</p>

            <section className="tile ink" style={{ padding: 20, marginBottom: 22 }}>
              <div style={{ fontSize: 13, color: t.inkText }}>{pins.kcal || pins.protein ? "Some numbers pinned by you" : "Worked out for you"}</div>
              <div style={{ fontSize: 44, fontWeight: 600, letterSpacing: "-.03em", margin: "4px 0 14px" }}>{targets.targetKcal}<span style={{ fontSize: 16, fontWeight: 400, color: t.inkText }}> kcal a day</span></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
                {[["Protein", targets.protein], ["Carbs", targets.carbs], ["Fat", targets.fat]].map(([n, v]) => (
                  <div key={n} style={{ background: "rgba(255,255,255,.1)", borderRadius: 16, padding: 12 }}>
                    <div style={{ fontSize: 13, color: t.inkText }}>{n}</div>
                    <b style={{ fontSize: 20, fontWeight: 600 }}>{v} g</b>
                  </div>
                ))}
              </div>
            </section>

            {AI_ON && <Btn kind="solid" size="md" style={{ width: "100%", marginBottom: 20 }} onClick={() => setTab("ai")}>Open the assistant</Btn>}
            <Section title="You">
              <Field label="Weight (kg)" type="number" value={profile.weight_kg} onSave={(v) => saveField("weight_kg", +v)} />
              <Field label="Training days per week" type="number" value={profile.training_days} onSave={(v) => saveField("training_days", +v)} />
            </Section>

            <Section title="Goal" note={({ maintain: "Hold weight.", recomp: "Eat a little under maintenance while training hard. Slow.", mild_cut: "A steady, gentle cut.", cut: "A faster cut. Hard to keep up with five sessions a week.", lean_bulk: "A small surplus for slow, clean gain.", bulk: "A bigger surplus. Some fat comes with it." })[profile.goal]}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                {GOALS.map(([id, label]) => (
                  <button key={id} onClick={() => profile.goal !== id && saveField("goal", id)}
                    className="press" style={{ padding: "0 18px", minHeight: 44, borderRadius: 100, border: "none", boxShadow: profile.goal === id ? "none" : t.shadow, background: profile.goal === id ? t.ink : t.card, color: profile.goal === id ? "#fff" : t.soft, fontSize: 15, fontWeight: 600 }}>{label}</button>
                ))}
              </div>
            </Section>

            <Section title="Pin your own numbers" note="Leave a box empty to keep it automatic. Pinned numbers win over the goal.">
              <Field label={`Calories (auto ${autoTargets.targetKcal})`} type="number" value={pins.kcal ?? ""} onSave={(v) => savePin("kcal", v)} />
              <Field label={`Protein g (auto ${autoTargets.protein})`} type="number" value={pins.protein ?? ""} onSave={(v) => savePin("protein", v)} />
              {(pins.kcal || pins.protein) && <Btn size="sm" kind="ghost" onClick={() => resetPins()}>Back to automatic</Btn>}
            </Section>

            <Section title="Start date" note="When planning starts: home meals and the pacing to 31 March begin here. It is not the shop delivery date.">
              <Field label="Start date" type="date" value={homeWindow().start} onSave={async (v) => { if (!v) return; setProfile((p) => ({ ...p, start_date: v })); await store.savePref("start_date", v); flash("Start date saved"); }} />
            </Section>

            <Section title="Where am I" note="Every meal you log is stamped with the clock of the place you were in, so late dinners land on the right day.">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {[["Europe/London", "London"], ["Asia/Kuala_Lumpur", "Kuala Lumpur"]].map(([z, label]) => {
                  const on = store.prefFrom(profile, "where_am_i", "Europe/London") === z;
                  return <Btn key={z} size="sm" kind={on ? "solid" : "ghost"} style={chipBtn} onClick={async () => { store.setLogZone(z); setProfile((p) => ({ ...p, where_am_i: z })); await store.savePref("where_am_i", z); if (z === "Europe/London" && homeWindow().start > iso(new Date())) setOfferStart(true); }}>{label}</Btn>;
                })}
              </div>
              {offerStart && homeWindow().start > iso(new Date()) && (
                <div style={{ background: t.card, boxShadow: t.shadow, borderRadius: 20, padding: "12px 14px", marginTop: 10, fontSize: 14, lineHeight: 1.5 }}>
                  Your start date is still ahead ({new Date(`${homeWindow().start}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}). Start today instead?
                  <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                    <Btn size="sm" kind="solid" onClick={async () => { const v = iso(new Date()); setOfferStart(false); setProfile((p) => ({ ...p, start_date: v })); await store.savePref("start_date", v); flash("Start date is today"); }}>Start today</Btn>
                    <Btn size="sm" kind="ghost" onClick={() => setOfferStart(false)}>Keep it</Btn>
                  </div>
                </div>
              )}
            </Section>

            <Section title="Budget">
              <Field label="Weekly budget (£)" type="number" value={profile.budget_cap} onSave={(v) => saveField("budget_cap", +v)} />
            </Section>

            <Section title="Cook time" note="The longest a meal may take. The planner picks nothing slower on those days.">
              <Field label="Weeknights (min)" type="number" value={planSettings.cookWeeknight} onSave={(v) => savePlanSetting({ cookWeeknight: +v })} />
              <Field label="Weekends (min)" type="number" value={planSettings.cookWeekend} onSave={(v) => savePlanSetting({ cookWeekend: +v })} />
            </Section>

            <Section title="Meals I plan" note="A meal switched off is left open every day, like eating out. Snacks and the shake stay.">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {["Breakfast", "Lunch", "Dinner"].map((sl) => (
                  <Btn key={sl} size="sm" kind={planSettings.slots[sl] ? "solid" : "ghost"} style={chipBtn} onClick={() => savePlanSetting({ slots: { ...planSettings.slots, [sl]: !planSettings.slots[sl] } })}>{sl}</Btn>
                ))}
              </div>
            </Section>

            <Section title="Spice" note="The hottest a meal may be. Mild skips peri-peri, harissa, gochujang, chipotle and curry pastes.">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {SPICE_LABELS.map(([v, label]) => <Btn key={v} size="sm" kind={planSettings.spice === v ? "solid" : "ghost"} style={chipBtn} onClick={() => savePlanSetting({ spice: v })}>{label}</Btn>)}
              </div>
            </Section>

            <Section title="Repeats" note="The same lunch or dinner is not planned twice within this gap.">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {REPEAT_CHOICES.map(([v, label]) => <Btn key={v} size="sm" kind={planSettings.repeatDays === v ? "solid" : "ghost"} style={chipBtn} onClick={() => savePlanSetting({ repeatDays: v })}>{label}</Btn>)}
              </div>
            </Section>

            <Section title="Home meals a week" note="Freezer packets in the plan. Auto uses what the freezer holds, never more.">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {[[null, "Auto"], [0, "0"], [1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"]].map(([v, label]) => <Btn key={label} size="sm" kind={planSettings.homePerWeek === v ? "solid" : "ghost"} style={chipBtn} onClick={() => savePlanSetting({ homePerWeek: v })}>{label}</Btn>)}
              </div>
            </Section>

            <Section title="Delivery day" note="Where your first week starts. After that it follows the day you shop.">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {DAY_NAMES.map((d) => <Btn key={d} size="sm" kind={planSettings.deliveryDay === d && savedPlanSettings.deliveryDay ? "solid" : "ghost"} style={chipBtn} onClick={() => savePlanSetting({ deliveryDay: d })}>{d}</Btn>)}
              </div>
            </Section>

            <Section title="Once in a while" note="Planned at most once every 2 to 3 weeks, never more than one a week.">
              <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: planSettings.onceInAWhile.length ? 10 : 0 }}>
                {planSettings.onceInAWhile.map((d) => (
                  <span key={d} style={{ background: t.card, boxShadow: t.shadow, borderRadius: 100, padding: "8px 8px 8px 14px", fontSize: 13.5, display: "inline-flex", alignItems: "center", gap: 6 }}>
                    {d.replace(/_/g, " ")}
                    <button onClick={() => savePlanSetting({ onceInAWhile: planSettings.onceInAWhile.filter((x) => x !== d) })} style={{ background: "none", border: "none", color: t.dim, fontSize: 17, padding: "0 4px", lineHeight: 1 }}>×</button>
                  </span>
                ))}
              </div>
              <QuickAdd placeholder="add an ingredient, e.g. gnocchi…" onAdd={(v) => savePlanSetting({ onceInAWhile: [...new Set([...planSettings.onceInAWhile, v.toLowerCase().replace(/\s+/g, "_")])] })} />
            </Section>

            {AI_ON && <>
            <Section title="What you're going for" note="Describe it however you like — the AI reads this when planning.">
              <TextBox value={profile.goal_notes || ""} placeholder="e.g. lean and athletic, V-taper, want to lose the last bit of belly and face fat while keeping my lifts going"
                onSave={(v) => saveField("goal_notes", v)} />
            </Section>

            </>}

            <Section title="Recent changes" note="Step back through what you've changed, and undo to any point.">
                {/* Lives in Settings only: it was competing for space at the top of
                    three tabs he uses constantly. The arrows browse; Undo rewinds to
                    wherever they're parked. */}
                {undoStack.length > 0 && (
              <div style={{ background: t.card, boxShadow: t.shadow, borderRadius: 20, padding: "10px 12px 12px", marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: t.soft }}>Changes</span>
                  {undoStack.length > 1 && (
                    <span style={{ fontSize: 11.5, color: t.dim, fontVariantNumeric: "tabular-nums" }}>{undoIdx + 1} of {undoStack.length}</span>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  {/* ← steps to older changes, → back towards the newest. */}
                  <button onClick={() => setUndoIdx((i) => Math.min(undoStack.length - 1, i + 1))}
                    disabled={undoIdx >= undoStack.length - 1}
                    style={{ background: "none", border: "none", color: undoIdx >= undoStack.length - 1 ? t.dim : t.text, fontSize: 19, padding: "2px 8px", opacity: undoIdx >= undoStack.length - 1 ? .35 : 1 }}>‹</button>
                  <span style={{ flex: 1, minWidth: 0, textAlign: "center", fontSize: 13.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {undoStack[undoIdx]?.msg}
                  </span>
                  <button onClick={() => setUndoIdx((i) => Math.max(0, i - 1))}
                    disabled={undoIdx === 0}
                    style={{ background: "none", border: "none", color: undoIdx === 0 ? t.dim : t.text, fontSize: 19, padding: "2px 8px", opacity: undoIdx === 0 ? .35 : 1 }}>›</button>
                </div>
                <Btn size="sm" kind="solid" style={{ width: "100%", marginTop: 9 }} onClick={() => rewind(undoIdx)}>
                  {undoIdx === 0 ? "Undo" : `Undo last ${undoIdx + 1} changes`}
                </Btn>
              </div>
            )}
            </Section>

            <Section title="Won't eat" note="Never planned. Add anything you don't want to see.">
              <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: (profile.dislikes || []).length ? 10 : 0 }}>
                {(profile.dislikes || []).map((d) => (
                  <span key={d} style={{ background: t.card, boxShadow: t.shadow, borderRadius: 100, padding: "8px 8px 8px 14px", fontSize: 13.5, display: "inline-flex", alignItems: "center", gap: 6 }}>
                    {d}
                    <button onClick={async () => { const p = await store.removeDislike(d); setProfile(p); flash(`${d} allowed again`); }}
                      style={{ background: "none", border: "none", color: t.dim, fontSize: 17, padding: "0 4px", lineHeight: 1 }}>×</button>
                  </span>
                ))}
              </div>
              <QuickAdd placeholder="add something you won't eat…" onAdd={async (v) => { const p = await store.addDislike(v); setProfile(p); flash(`Won't plan ${v}`); }} />
            </Section>

            {(AI_ON || rules.length > 0) && <Section title="Other rules" note="Standing rules and cravings the planner is following. Remove any here.">
              {rules.length === 0 && <Empty>Nothing yet.</Empty>}
              {rules.map((r) => (
                <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, boxShadow: t.shadow, borderRadius: 20, padding: "13px 14px" }}>
                  <span style={{ flex: 1, fontSize: 15 }}>{r.text}</span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: r.kind === "craving" ? t.amber : t.teal }}>
                    {r.kind === "craving" ? "this week" : "always"}
                  </span>
                  <button onClick={async () => { await store.removeRule(r.id); await loadRules(); flash("Removed"); }}
                    style={{ background: "none", border: "none", color: t.dim, fontSize: 20 }}>×</button>
                </div>
              ))}
            </Section>}

            {AI_ON && <>
            <Section title="Food you love and won't touch" note="The AI reads this when planning and suggesting. It used to be hardcoded in the prompt.">
              <TextBox value={profile.food_notes || ""} placeholder="e.g. loves chicken, salmon, steak, eggs, mince. Fruit after dinner. Likes spicy. Cuisines: everything. Hates bland diet food."
                onSave={(v) => saveField("food_notes", v)} />
            </Section>

            <Section title="Anything else" note="Allergies, kitchen quirks, what you're bored of — anything the AI should know.">
              <TextBox value={profile.notes || ""} placeholder="e.g. sharing a freezer so not much space, bored of chicken breast, flatmate has a nut allergy"
                onSave={(v) => saveField("notes", v)} />
            </Section>

            </>}

            {session && (
              <Section title="Account" note={session.user.email}>
                <Btn kind="danger" size="md" style={{ width: "100%" }}
                  onClick={async () => { await store.signOut(); }}>Sign out</Btn>
              </Section>
            )}
          </>
        )}
      </div></main>

      {/* bottom tab bar */}
      <nav className="bar" aria-label="Main">
        {[...TABS_L, null, ...TABS_R].map((x, i) => x ? (
          <button key={x.id} className="tab" onClick={() => setTab(x.id)}
            aria-current={(tab === x.id || (x.id === "groceries" && (tab === "pantry" || tab === "shops"))) ? "page" : undefined}>
            <Icon name={x.icon} size={24} /><span>{x.label}</span>
          </button>
        ) : (
          <button key="log" className="tab log" aria-label="Log something" onClick={() => setLogSheet(true)}><span className="plus"><Icon name="plus" size={16} /></span><span>Log</span></button>
        ))}
      </nav>
    </div>
  );

  async function loadWeekIfNeeded(offset) {
    const key = weekStartFor(offset, anchor);
    if (weeks[key]) return;
    try { const w = await store.getWeek(key); if (w?.plan) setWeeks((x) => ({ ...x, [key]: w.plan })); } catch {}
  }

  async function saveHob(k, level) {
    const next = { ...hob };
    if (level === null) delete next[k]; else next[k] = level;
    setProfile((p) => ({ ...p, hob_overrides: next }));
    await store.savePref("hob_overrides", next);
    flash(level === null ? `${HOB[k].label}: back to ${HOB[k].level}/9` : `${HOB[k].label}: ${level}/9 from now on`);
  }

  /** One Settings value. Kept on this device, and in the profile row once it has the column. */
  async function savePlanSetting(patch) {
    const next = { ...savedPlanSettings, ...patch };
    setProfile((p) => ({ ...p, plan_settings: next }));
    await store.savePref("plan_settings", next);
    flash("Saved. The next plan you build follows it.");
  }

  async function saveField(field, value) {
    const prevProfile = profile;
    const next = { ...profile, [field]: value };
    setProfile(next); setTargets(calculateTargets(next));
    try { await store.saveProfile({ [field]: value }); } catch { flash("Couldn't save"); return; }
    const was = prevProfile[field];
    flash("Saved. The next plan rebuilds around it.", async () => {
      const back = { ...next, [field]: was };
      setProfile(back); setTargets(calculateTargets(back));
      try { await store.saveProfile({ [field]: was }); } catch {}
    });
  }
  async function savePin(key, value) {
    const num = Number(value);
    const next = { ...pins, [key]: num > 0 ? Math.round(num) : null };
    if (!next[key]) delete next[key];
    const merged = { ...profile, target_override: next };
    setProfile(merged); setTargets(calculateTargets(merged));
    await store.savePref("target_override", next);
    flash(num > 0 ? `${key === "kcal" ? "Calories" : "Protein"} pinned at ${Math.round(num)}` : `${key === "kcal" ? "Calories" : "Protein"} back to automatic`,
      async () => { const back = { ...profile, target_override: pins }; setProfile(back); setTargets(calculateTargets(back)); await store.savePref("target_override", pins); });
  }
  async function resetPins() {
    const old = pins;
    const merged = { ...profile, target_override: {} };
    setProfile(merged); setTargets(calculateTargets(merged));
    await store.savePref("target_override", {});
    flash("Targets back to automatic", async () => { const back = { ...profile, target_override: old }; setProfile(back); setTargets(calculateTargets(back)); await store.savePref("target_override", old); });
  }
}

/* ---------------- small components ---------------- */
function Modal({ title, body, children, onClose, extra }) {
  // Never taller than 85% of the screen, and always inside the safe areas: the text scrolls inside the sheet
  // and the buttons stay in view.
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: "env(safe-area-inset-top) 0 var(--bar-h) 0", background: "rgba(23,26,74,.45)", zIndex: 250, display: "flex", alignItems: "flex-end", justifyContent: "center", padding: "0 10px calc(10px + var(--toast-h, 0px))" }}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        style={{ background: t.panel, borderRadius: 32, width: "100%", maxWidth: 440, maxHeight: "min(85dvh, 100%)", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 -8px 40px rgba(23,26,74,.25)" }}>
        <div style={{ overflowY: "auto", overscrollBehavior: "contain", padding: "22px 22px 6px", flex: "1 1 auto", minHeight: 0 }}>
          <h3 style={{ margin: "0 0 8px", fontSize: 21, fontWeight: 600, letterSpacing: "-.015em" }}>{title}</h3>
          {body && <div style={{ fontSize: 15, color: t.soft, margin: "0 0 14px", lineHeight: 1.5 }}>{body}</div>}
          {extra}
        </div>
        <div style={{ display: "flex", gap: 8, padding: "10px 22px 22px", flex: "0 0 auto" }}>{children}</div>
      </div>
    </div>
  );
}

function ManualSheet({ date, snack, onClose, onSave }) {
  const [f, setF] = useState({ name: "", kcal: "", protein: "", carbs: "", fat: "", savePreset: !!snack, guess: false });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const box = { width: "100%", padding: "11px 12px", borderRadius: 10, background: t.card, border: `1px solid ${t.line}`, color: t.text, marginTop: 3, fontVariantNumeric: "tabular-nums" };
  return (
    <Modal title={snack ? "New snack" : "Log something else"} body={snack ? "Logs it now and keeps it as a one-tap preset." : "Type the numbers you know. No estimating."} onClose={onClose}>
      <div style={{ width: "100%" }}>
        <input autoFocus placeholder="what it was (optional)" value={f.name} onChange={set("name")} style={{ ...box, fontFamily: "inherit", marginTop: 0, marginBottom: 10 }} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
          <label style={{ fontSize: 11, color: t.dim }}>kcal<input type="number" inputMode="decimal" value={f.kcal} onChange={set("kcal")} style={box} /></label>
          <label style={{ fontSize: 11, color: t.dim }}>protein g<input type="number" inputMode="decimal" value={f.protein} onChange={set("protein")} style={box} /></label>
          <label style={{ fontSize: 11, color: t.dim }}>carbs g (optional)<input type="number" inputMode="decimal" value={f.carbs} onChange={set("carbs")} style={box} /></label>
          <label style={{ fontSize: 11, color: t.dim }}>fat g (optional)<input type="number" inputMode="decimal" value={f.fat} onChange={set("fat")} style={box} /></label>
        </div>
        <div style={{ fontSize: 12, color: t.dim, marginBottom: 10 }}>Left blank, carbs and fat are filled in as a typical split.</div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: t.soft, marginBottom: 8 }}>
          <input type="checkbox" checked={!!f.guess} onChange={(e) => setF({ ...f, guess: e.target.checked })} /> These numbers are a guess
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: t.soft, marginBottom: 14 }}>
          <input type="checkbox" checked={!!f.savePreset} onChange={(e) => setF({ ...f, savePreset: e.target.checked })} /> Save as a snack preset
        </label>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn kind="good" size="lg" style={{ flex: 1 }} disabled={!(Number(f.kcal) > 0)} onClick={() => onSave(f)}>Log it</Btn>
          <Btn size="lg" onClick={onClose}>Cancel</Btn>
        </div>
      </div>
    </Modal>
  );
}


/* ---------------- past shops ---------------- */
const gbp = (n) => `£${(Number(n) || 0).toFixed(2)}`;
function PastShops({ store, flash, onBack }) {
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(null);
  const [draft, setDraft] = useState("");
  const load = useCallback(async () => { try { setRows(await store.getShopHistory(500)); } catch { setRows([]); flash("Couldn't load past shops"); } }, [store, flash]);
  useEffect(() => { load(); }, [load]);

  const thisMonth = iso(new Date()).slice(0, 7);
  const months = rows ? byMonth(rows) : [];
  const monthName = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const monthShops = rows ? rows.filter((r) => String(r.shop_date).slice(0, 7) === thisMonth).length : 0;

  async function saveActual(row, clear) {
    try { await store.setShopActual(row.id, clear ? null : draft.trim() === "" ? null : draft.replace(/[£,\s]/g, "")); await load(); flash(clear || draft.trim() === "" ? "Back to the estimate" : "Receipt total saved"); }
    catch (e) { flash((e && e.message) || "Couldn't save that. Try again."); }
  }

  return (
    <>
      <Btn size="sm" kind="ghost" onClick={onBack} style={{ marginBottom: 10 }}>Back to Shop</Btn>
      <h1 style={{ fontSize: 32, fontWeight: 600, letterSpacing: "-.03em", margin: "0 0 14px" }}>Past shops</h1>
      <div className="tile ink" style={{ marginBottom: 18 }}>
        <div style={{ fontSize: 13, color: "rgba(196,198,238,.85)" }}>{monthName(thisMonth)}</div>
        <div style={{ fontSize: 36, fontWeight: 600, letterSpacing: "-.03em", fontVariantNumeric: "tabular-nums", margin: "2px 0" }}>{gbp(rows ? monthTotal(rows, thisMonth) : 0)}</div>
        <div style={{ fontSize: 13, color: "rgba(196,198,238,.85)" }}>{monthShops} shop{monthShops === 1 ? "" : "s"} this month. The receipt total counts where you've typed one, the estimate where you haven't.</div>
      </div>
      {rows === null && <Empty>Loading…</Empty>}
      {rows && !rows.length && <Empty>No shops yet. Each time you tap Delivered, the shop is saved here.</Empty>}
      {months.map((g) => (
        <div key={g.month} style={{ marginBottom: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "0 4px 8px" }}>
            <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-.01em" }}>{monthName(g.month)}</span>
            <span style={{ fontSize: 14, color: t.soft, fontVariantNumeric: "tabular-nums" }}>{gbp(g.total)}</span>
          </div>
          <div className="stack">
            {g.shops.map((r) => {
              const isOpen = open === r.id, lines = shopLines(r);
              return (
                <div key={r.id} className="tile" style={{ padding: 0 }}>
                  <button onClick={() => { setOpen(isOpen ? null : r.id); setDraft(hasActual(r) ? String(r.actual_total) : ""); }} aria-expanded={isOpen}
                    style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, padding: "14px 16px", background: "none", border: "none", font: "inherit", color: t.text, textAlign: "left", minHeight: 56 }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 15.5, fontWeight: 600 }}>{new Date(String(r.shop_date).slice(0, 10) + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</span>
                      <span style={{ display: "block", fontSize: 12.5, color: t.soft, marginTop: 2 }}>{SHOP_KINDS[shopKind(r)]} · {lines.length} item{lines.length === 1 ? "" : "s"}</span>
                    </span>
                    <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                      <span style={{ display: "block", fontSize: 16, fontWeight: 700 }}>{gbp(shopSpend(r))}</span>
                      <span style={{ display: "block", fontSize: 12, color: hasActual(r) ? t.teal : t.dim }}>{hasActual(r) ? "receipt" : "estimate"}</span>
                    </span>
                  </button>
                  {isOpen && (
                    <div style={{ padding: "0 16px 16px", borderTop: `1px solid ${t.line}` }}>
                      <div style={{ padding: "10px 0 4px" }}>
                        {lines.map((l, i) => (
                          <div key={i} style={{ display: "flex", gap: 10, padding: "6px 0", fontSize: 14, alignItems: "baseline" }}>
                            <span style={{ flex: 1, minWidth: 0 }}>{l.name}{l.qty && <span style={{ color: t.soft }}>, {l.qty}</span>}</span>
                            <span style={{ fontVariantNumeric: "tabular-nums", color: t.soft }}>{gbp(l.price)}</span>
                          </div>
                        ))}
                        <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0 0", fontSize: 14, fontWeight: 700, borderTop: `1px solid ${t.line}`, marginTop: 6 }}>
                          <span>Estimated total</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{gbp(r.estimated_total)}</span>
                        </div>
                      </div>
                      <label htmlFor={`act-${r.id}`} style={{ fontSize: 12, fontWeight: 700, color: t.peri, display: "block", margin: "10px 0 4px" }}>Actual total from the Ocado receipt (optional)</label>
                      <div style={{ display: "flex", gap: 8 }}>
                        <input id={`act-${r.id}`} inputMode="decimal" placeholder="e.g. 61.40" value={draft} onChange={(e) => setDraft(e.target.value)}
                          style={{ flex: 1, minWidth: 0, font: "inherit", fontSize: 16, padding: "10px 12px", borderRadius: 14, border: `1.5px solid ${t.line}`, background: "#fff", color: t.text, boxSizing: "border-box" }} />
                        <Btn kind="primary" size="md" onClick={() => saveActual(r, false)}>Save</Btn>
                      </div>
                      {hasActual(r) && <Btn size="sm" kind="ghost" style={{ marginTop: 8 }} onClick={() => { setDraft(""); saveActual(r, true); }}>Use the estimate instead</Btn>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

const Section = ({ title, note, children }) => (
  <div style={{ marginBottom: 26 }}>
    <div style={{ fontSize: 17, fontWeight: 600, color: t.text, marginBottom: 4 }}>{title}</div>
    {note && <div style={{ fontSize: 13.5, color: t.soft, marginBottom: 10, lineHeight: 1.45 }}>{note}</div>}
    <div className="stack">{children}</div>
  </div>
);

const Empty = ({ children }) => <div style={{ fontSize: 14, color: t.dim, lineHeight: 1.5, padding: "4px 0" }}>{children}</div>;

const RuleRow = ({ text, onRemove }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, boxShadow: t.shadow, borderRadius: 20, padding: "13px 14px" }}>
    <span style={{ flex: 1, fontSize: 15 }}>{text}</span>
    <button onClick={onRemove} style={{ background: "none", border: "none", color: t.dim, fontSize: 20 }}>×</button>
  </div>
);

function Field({ label, value, type = "text", options, onSave }) {
  const [v, setV] = useState(value ?? "");
  useEffect(() => setV(value ?? ""), [value]);
  const commit = () => { if (String(v) !== String(value)) onSave(v); };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, background: t.card, boxShadow: t.shadow, borderRadius: 20, padding: "12px 14px" }}>
      <label style={{ flex: 1, fontSize: 14.5 }}>{label}</label>
      {type === "select" ? (
        <select value={v} onChange={(e) => { setV(e.target.value); onSave(e.target.value); }}
          style={{ background: t.cardHi, color: t.text, border: `1px solid ${t.line}`, borderRadius: 10, padding: "9px 11px", fontSize: 14 }}>
          {options.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
        </select>
      ) : (
        <input type={type} value={v}
          onChange={(e) => { setV(e.target.value); if (type === "date") onSave(e.target.value); }}
          onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
          style={{ width: type === "date" ? 160 : 88, background: t.cardHi, color: t.text, border: `1px solid ${t.line}`, borderRadius: 10, padding: "9px 11px", textAlign: "right", fontVariantNumeric: "tabular-nums" }} />
      )}
    </div>
  );
}

function TextBox({ value, placeholder, onSave }) {
  const [v, setV] = useState(value || "");
  const [dirty, setDirty] = useState(false);
  useEffect(() => { setV(value || ""); setDirty(false); }, [value]);
  return (
    <div>
      <textarea value={v} onChange={(e) => { setV(e.target.value); setDirty(true); }} placeholder={placeholder} rows={3}
        style={{ width: "100%", background: t.card, border: `1px solid ${t.line}`, borderRadius: 20, padding: "13px 14px", color: t.text, resize: "vertical", lineHeight: 1.5 }} />
      {dirty && <Btn kind="primary" size="sm" style={{ marginTop: 8 }} onClick={() => { onSave(v); setDirty(false); }}>Save</Btn>}
    </div>
  );
}

function QuickAdd({ placeholder, onAdd }) {
  const [v, setV] = useState("");
  const go = () => { if (v.trim()) { onAdd(v.trim()); setV(""); } };
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} placeholder={placeholder}
        style={{ flex: 1, background: t.card, border: `1px solid ${t.line}`, borderRadius: 18, padding: "13px 15px", color: t.text }} />
      <Btn kind="solid" size="md" onClick={go}>Add</Btn>
    </div>
  );
}

function AddItem({ onAdd }) {
  const [n, setN] = useState(""); const [q, setQ] = useState("");
  const go = () => { if (n.trim()) { onAdd(n.trim(), q.trim()); setN(""); setQ(""); } };
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <input value={n} onChange={(e) => setN(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} placeholder="add your own item…"
        style={{ flex: 1, background: t.card, border: `1px solid ${t.line}`, borderRadius: 18, padding: "13px 15px", color: t.text }} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="qty"
        style={{ width: 76, background: t.card, border: `1px solid ${t.line}`, borderRadius: 18, padding: "13px 12px", color: t.text }} />
      <Btn kind="solid" size="md" onClick={go}>Add</Btn>
    </div>
  );
}

/* ---------------- auth ---------------- */
function SignIn() {
  const [mode, setMode] = useState("in");        // "in" | "up"
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function go(e) {
    e?.preventDefault();
    if (busy || !email || !pw) return;
    setBusy(true); setMsg(null);
    try {
      if (mode === "up") {
        const s = await store.signUp(email.trim(), pw);
        // No session back means the project requires email confirmation.
        if (!s) setMsg({ ok: true, text: "Check your email to confirm, then sign in." });
      } else {
        await store.signIn(email.trim(), pw);
      }
    } catch (err) {
      // "Invalid login credentials" is the server's wording for a wrong
      // email or password; anything else is the database not answering.
      const m = err?.message || "";
      setMsg({ ok: false, text: /invalid login/i.test(m) ? "Wrong email or password." : /fetch|network|answering|load failed/i.test(m) ? "Can't reach the database. Check your signal and try again." : m || "That didn't work." });
    }
    setBusy(false);
  }

  const field = { width: "100%", padding: "13px 14px", borderRadius: 12, background: t.card, border: `1px solid ${t.line}`, color: t.text, marginBottom: 10 };
  return (
    <div style={{ background: t.bg, minHeight: "100dvh", color: t.text, fontFamily: FONT, display: "flex", alignItems: "center", justifyContent: "center", padding: "calc(env(safe-area-inset-top) + 24px) 18px calc(env(safe-area-inset-bottom) + 24px)" }}>
      <form onSubmit={go} style={{ width: "100%", maxWidth: 340 }}>
        <h1 style={{ fontSize: 25, fontWeight: 700, letterSpacing: "-.03em", margin: "0 0 4px" }}>zofood</h1>
        <p style={{ fontSize: 13.5, color: t.soft, margin: "0 0 22px", lineHeight: 1.5 }}>
          {mode === "up" ? "Create your account. Your plans, pantry and logs stay yours." : "Sign in to reach your plan."}
        </p>
        <input style={field} type="email" autoComplete="email" placeholder="email"
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <input style={field} type="password" autoComplete={mode === "up" ? "new-password" : "current-password"}
          placeholder="password" value={pw} onChange={(e) => setPw(e.target.value)} />
        {msg && (
          <div style={{ fontSize: 13, color: msg.ok ? t.teal : t.coral, margin: "2px 0 12px", lineHeight: 1.45 }}>{msg.text}</div>
        )}
        <Btn kind="primary" size="lg" style={{ width: "100%" }} onClick={go} disabled={busy}>
          {busy ? "…" : mode === "up" ? "Create account" : "Sign in"}
        </Btn>
      </form>
    </div>
  );
}

/** Decides whether there's anyone to show the app to. Without Supabase
 *  configured the app runs on its in-memory store, which has no accounts.
 *
 *  The sign-in screen only appears when this device has no saved session at
 *  all. A saved session that can't be refreshed right now (no signal, the
 *  database waking up) gets a "reconnecting" screen that keeps retrying,
 *  rather than a login form for a session that was never lost. */
export default function Root() {
  const [session, setSession] = useState(undefined);   // undefined = checking, "retry" = saved but unreachable

  useEffect(() => {
    if (!store.isConfigured) { setSession(null); return; }
    let alive = true;
    const settle = (s) => { if (alive) setSession(s || (store.hasSavedSession() ? "retry" : null)); };
    store.getSession().then(settle).catch(() => settle(null));
    // A refresh that can't reach the server is retried inside the auth
    // library for up to half a minute before getSession answers, and that
    // was a blank screen. Say what's happening after a moment instead.
    const slow = setTimeout(() => { if (alive && store.hasSavedSession()) setSession((cur) => (cur === undefined ? "retry" : cur)); }, 2500);
    const off = store.onAuthChange(settle);
    // Ask the browser not to clear this site's storage. Safari wipes storage
    // for sites unused for 7 days; a home-screen app is exempt, and this asks
    // for the same treatment where it's offered.
    try { navigator.storage?.persist?.(); } catch {}
    return () => { alive = false; clearTimeout(slow); off(); };
  }, []);

  // While reconnecting, try again every few seconds and whenever the phone
  // comes back to the app or regains signal.
  useEffect(() => {
    if (session !== "retry") return;
    let alive = true;
    const again = () => store.getSession()
      .then((s) => { if (alive && s) setSession(s); else if (alive && !store.hasSavedSession()) setSession(null); })
      .catch(() => {});
    const timer = setInterval(again, 5000);
    const onVis = () => { if (document.visibilityState === "visible") again(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", again);
    return () => { alive = false; clearInterval(timer); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("online", again); };
  }, [session]);

  if (!store.isConfigured) return <App session={null} />;
  if (session === undefined) {
    return <div style={{ background: t.bg, minHeight: "100dvh" }} />;
  }
  if (session === "retry") {
    return (
      <div style={{ background: t.bg, minHeight: "100dvh", color: t.soft, fontFamily: FONT, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", fontSize: 14, lineHeight: 1.5 }}>
        <div>Can't reach the database right now.<br />You're still signed in. Retrying…</div>
      </div>
    );
  }
  if (!session) return <SignIn />;
  return <App key={session.user.id} session={session} />;
}
