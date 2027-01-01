// The two pieces of the shop flow that are not lists: the "Food lasts until" card and the Plan a shop sheet.
// Everything they say comes from lastsUntil.js; the screen only draws it.
import React, { useState } from "react";
import { niceDate } from "../lib/lastsUntil.js";

const SLOT = { Breakfast: "breakfast", Lunch: "lunch", Dinner: "dinner" };

/** "Sun 17 Jan" plus the meal when it is not the last one of the day. */
const whenText = (l) => `${niceDate(l.date)}${l.slot && l.slot !== "Dinner" ? `, ${SLOT[l.slot]}` : ""}`;

export function LastsCard({ ui, lasts, today, nextDate, nextRestart, onPlan, onChange }) {
  const { t, Btn } = ui;
  const ran = lasts && lasts.date < today;
  let headline, sub;
  if (!lasts) { headline = "Nothing in Pantry yet"; sub = "Plan the first shop and the list is the full stock-up."; }
  else if (ran) { headline = `Food ran out ${niceDate(lasts.date)}`; sub = "Plan a shop to get more."; }
  else {
    headline = `Food lasts until ${whenText(lasts)}`;
    sub = lasts.status === "short" ? `Pantry runs short of ${lasts.shortName || "an ingredient"} before the plan ends.`
      : lasts.pushed ? `${lasts.pushed} meal${lasts.pushed === 1 ? "" : "s"} not cooked push it later.`
      : "That is the last meal the plan and Pantry cover.";
  }
  return (
    <div style={{ background: t.ink, color: "#fff", borderRadius: 28, padding: "18px 20px", marginBottom: 14, boxShadow: t.shadow }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: t.inkText }}>Pantry</div>
      <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-.02em", lineHeight: 1.2, margin: "4px 0 6px" }}>{headline}</div>
      <div style={{ fontSize: 13.5, color: t.inkText, lineHeight: 1.45 }}>{sub}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
        {nextDate
          ? <>
              <div style={{ fontSize: 14, flex: 1, minWidth: 0 }}>Next shop: <b>{niceDate(nextDate)}</b>{nextRestart ? ", full restock" : ""}</div>
              <Btn size="sm" kind="ghost" style={{ background: "rgba(255,255,255,.12)", color: "#fff", border: "none" }} onClick={onChange}>Change</Btn>
            </>
          : <Btn kind="good" size="md" style={{ width: "100%" }} onClick={onPlan}>Plan a shop</Btn>}
      </div>
    </div>
  );
}

/** What picking this delivery date means, in one line or two. */
function Consequence({ t, info }) {
  if (!info) return null;
  const box = { background: t.cardHi || "#F1F0F7", borderRadius: 14, padding: "10px 12px", fontSize: 13.5, lineHeight: 1.5, color: t.soft };
  if (info.kind === "first") return <div style={box}>Nothing is in Pantry yet, so this is the full list with the stock-up.</div>;
  if (info.kind === "match") return <div style={box}>Arrives when the food runs out. Nothing carries over and no day is uncovered.</div>;
  if (info.kind === "earlier") {
    return <div style={box}>{info.days} day{info.days === 1 ? "" : "s"} before the food runs out. {info.carried ? `${info.carried} meal${info.carried === 1 ? "" : "s"} still to eat carry into the new plan; the rest of Pantry is taken off the list.` : "What is left in Pantry is taken off the list."}</div>;
  }
  const un = info.uncovered || [];
  const list = un.slice(0, 3).map((u) => `${niceDate(u.date)} ${u.slots.map((sl) => SLOT[sl]).join(" and ")}`);
  const made = info.covered || 0;
  return (
    <div style={box}>
      {info.days} day{info.days === 1 ? "" : "s"} after the food runs out. {made ? `${made} meal${made === 1 ? "" : "s"} go into Plan${info.homeMeals ? `, ${info.homeMeals} from the freezer and the rest from Pantry` : ", made from Pantry"}, ready to tick.` : "Nothing in Pantry or the freezer can make a meal for those days."}
      {info.long && <div style={{ marginTop: 4 }}>Only the first 7 days are planned.</div>}
      {un.length > 0 && <div style={{ color: "#A8580F", fontWeight: 600, marginTop: 4 }}>Cannot cover: {list.join("; ")}{un.length > 3 ? ` and ${un.length - 3} more day${un.length - 3 === 1 ? "" : "s"}` : ""}.</div>}
    </div>
  );
}

/** A bottom sheet, 75% of the screen at most, that scrolls inside. Delivery date and type, nothing else. */
export function PlanShopSheet({ ui, today, suggested, initial, canRestock, preview, onConfirm, onClose }) {
  const { t, Btn } = ui;
  const [date, setDate] = useState(initial || suggested || today);
  const [restart, setRestart] = useState(false);
  const valid = date && date >= today;
  const info = valid ? preview(date) : null;
  const seg = (on) => ({ flex: 1, padding: "10px 8px", borderRadius: 14, border: `1.5px solid ${on ? t.peri : t.line}`, background: on ? t.cardHi : "#fff", color: t.text, font: "inherit", fontSize: 14.5, fontWeight: 600, textAlign: "center" });
  return (
    <div onClick={onClose} data-testid="plan-shop-overlay" style={{ position: "fixed", inset: "env(safe-area-inset-top) 0 var(--bar-h) 0", background: "rgba(23,26,74,.45)", zIndex: 250, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div role="dialog" aria-modal="true" aria-label="Plan a shop" onClick={(e) => e.stopPropagation()} data-testid="plan-shop-sheet"
        style={{ background: t.panel, borderRadius: "28px 28px 0 0", width: "100%", maxWidth: 440, maxHeight: "min(75dvh, 100%)", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 -8px 40px rgba(23,26,74,.25)" }}>
        <div style={{ overflowY: "auto", overscrollBehavior: "contain", padding: "20px 20px 6px", flex: "1 1 auto", minHeight: 0 }}>
          <h3 style={{ margin: "0 0 14px", fontSize: 21, fontWeight: 600, letterSpacing: "-.015em" }}>Plan a shop</h3>
          <label htmlFor="delivery-date" style={{ fontSize: 12, fontWeight: 700, color: t.peri, display: "block", marginBottom: 4 }}>Delivery date</label>
          <input id="delivery-date" type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)}
            style={{ font: "inherit", fontSize: 16, padding: "10px 12px", borderRadius: 14, border: `1.5px solid ${t.line}`, background: "#fff", color: t.text, width: "100%", boxSizing: "border-box", marginBottom: 14 }} />
          <div style={{ fontSize: 12, fontWeight: 700, color: t.peri, marginBottom: 4 }}>Type</div>
          <div style={{ display: "flex", gap: 8, marginBottom: 14 }} role="group" aria-label="Shop type">
            <button onClick={() => setRestart(false)} aria-pressed={!restart} style={seg(!restart)}>Regular</button>
            <button onClick={() => setRestart(true)} aria-pressed={restart} style={seg(restart)}>Full restock</button>
          </div>
          <Consequence t={t} info={info} />
          <div style={{ height: 8 }} />
        </div>
        <div style={{ display: "flex", gap: 8, padding: "10px 20px 20px", flex: "0 0 auto" }}>
          <Btn kind="primary" size="lg" style={{ flex: 1 }} disabled={!valid} onClick={() => onConfirm(date, restart)}>Plan for {valid ? niceDate(date) : "…"}</Btn>
          <Btn size="lg" onClick={onClose}>Cancel</Btn>
        </div>
      </div>
    </div>
  );
}
