// The flexible-week sheets: what you can do with a meal, the warning when a change would push food past its
// date, the portion choice, and the quick check before a shop. All the maths lives in lib/weekOps.js and
// lib/quantities.js; these only show it. Every row is one tap, and App.jsx keeps the undo.
import React, { useState } from "react";
import { candidates, mealAt, packetsFree, SIMPLE } from "../lib/weekOps.js";
import { isLive, PORTIONS, itemsOf, SCOOPED, CHECK_LEVELS, levelFor, fullOf } from "../lib/quantities.js";
import { allIngredients } from "../lib/foodDatabase.js";

const MAIN = ["Breakfast", "Lunch", "Dinner"];
const nameOf = (id) => (allIngredients.find((x) => x.id === id)?.name || id).replace(/^Frozen |^Fresh /, "").toLowerCase();
const dayLabel = (state, di) => state.plan[di]?.day || `Day ${di + 1}`;

function Row({ t, title, sub, onClick, disabled, tone }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      style={{ width: "100%", minHeight: 52, textAlign: "left", background: t.card, border: `1px solid ${t.line}`, borderRadius: 16, padding: "10px 14px", display: "block", opacity: disabled ? 0.5 : 1, color: tone || t.text, fontFamily: "inherit" }}>
      <div style={{ fontSize: 15.5, fontWeight: 600, lineHeight: 1.25 }}>{title}</div>
      {sub && <div style={{ fontSize: 13, color: t.soft, marginTop: 2, lineHeight: 1.35 }}>{sub}</div>}
    </button>
  );
}
const Label = ({ t, children }) => <div style={{ fontSize: 11.5, fontWeight: 700, color: t.soft, margin: "14px 0 6px" }}>{children}</div>;

/** What you can do with one meal. `state` is the engine state; `onDo(fn)` runs fn(state) and applies the result. */
export function MealSheet({ ui, state, at, onDo, onClose }) {
  const { t, Btn, Modal } = ui;
  const [view, setView] = useState("menu");
  const meal = mealAt(state, at.di, at.slot);
  if (!meal) return null;
  const live = isLive(meal), blocked = state.blocks?.[`${at.di}|${at.slot}`];
  const where = `${dayLabel(state, at.di)} ${at.slot.toLowerCase()}`;
  const go = (fn) => { onDo(fn); onClose(); };
  const free = packetsFree(state), packets = Object.values(free).some((n) => n > 0);

  let body = null, title = meal.name;
  if (view === "menu") {
    body = (
      <div style={{ display: "grid", gap: 8 }}>
        {live ? (
          <>
            <Row t={t} title="Move to another day or slot" sub="Whatever is there swaps into this place." onClick={() => setView("move")} />
            <Row t={t} title="Swap with another planned meal" onClick={() => setView("swap")} />
            <Row t={t} title="Eaten out" sub="Its food stays in the kitchen." onClick={() => go((s, o) => o.eatOut(s, at))} />
            <Row t={t} title="Home packet instead" sub={packets ? "Takes one from the freezer. Its food stays in the kitchen." : "None left in the freezer. I will offer something simple."} onClick={() => go((s, o) => o.homePacket(s, at))} />
            <Row t={t} title="Skip, not hungry" sub="Its food stays in the kitchen." onClick={() => go((s, o) => o.skip(s, at))} />
            <Row t={t} title="Something simple instead" sub="Made from what is in the kitchen." onClick={() => setView("simple")} />
            <Row t={t} title="Replace with another meal" sub="Only meals the kitchen can make." onClick={() => setView("replace")} />
          </>
        ) : (
          <>
            <Row t={t} title="Put it back on the plan" sub={meal.was?.name ? `Back to ${meal.was.name}.` : null} disabled={!meal.was} onClick={() => go((s, o) => o.putBack(s, at))} />
            {!meal.home && <Row t={t} title="Home packet instead" onClick={() => go((s, o) => o.homePacket(s, at))} />}
            <Row t={t} title="Something simple instead" onClick={() => setView("simple")} />
          </>
        )}
        <Label t={t}>Plan ahead for this slot</Label>
        {blocked
          ? <Row t={t} title={`Marked ${blocked}. Clear the mark`} onClick={() => go((s, o) => o.clearBlock(s, at))} />
          : [["out", "Dinner out", "Nothing planned here."], ["event", "Event", "Nothing planned here."], ["late", "Late", "A home packet, or something simple."]].map(([k, l, sub]) => (
              <Row key={k} t={t} title={`${l === "Dinner out" ? (at.slot === "Dinner" ? "Dinner out" : `${at.slot} out`) : l}`} sub={sub} onClick={() => go((s, o) => o.setBlock(s, at, k))} />
            ))}
      </div>
    );
  } else if (view === "move") {
    title = `Move ${meal.name}`;
    body = (
      <div style={{ display: "grid", gap: 10 }}>
        {state.plan.map((d, di) => di < state.today ? null : (
          <div key={di}>
            <div style={{ fontSize: 12, fontWeight: 700, color: t.soft, marginBottom: 4 }}>{dayLabel(state, di)}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
              {MAIN.map((sl) => {
                const here = di === at.di && sl === at.slot, other = mealAt(state, di, sl), bk = state.blocks?.[`${di}|${sl}`];
                const off = here || !other || Boolean(bk);
                return (
                  <button key={sl} type="button" disabled={off} onClick={() => go((s, o) => o.moveMeal(s, at, { di, slot: sl }))}
                    style={{ minHeight: 56, borderRadius: 14, border: `1px solid ${here ? t.peri : t.line}`, background: here ? t.cardHi : t.card, padding: "6px 6px", opacity: off && !here ? 0.45 : 1, textAlign: "center", fontFamily: "inherit", color: t.text }}>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>{sl}</div>
                    <div style={{ fontSize: 11, color: t.soft, lineHeight: 1.2, marginTop: 2, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{bk ? bk : here ? "this one" : other && (isLive(other) ? other.name : other.name)}</div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  } else if (view === "swap") {
    title = `Swap ${meal.name} with`;
    const rows = state.plan.flatMap((d, di) => di < state.today ? [] : d.meals.filter((m) => MAIN.includes(m.slot) && isLive(m) && !(di === at.di && m.slot === at.slot)).map((m) => ({ di, slot: m.slot, m })));
    body = (
      <div style={{ display: "grid", gap: 8 }}>
        {rows.length === 0 && <div style={{ fontSize: 14, color: t.soft }}>No other planned meals to swap with.</div>}
        {rows.map((r) => <Row key={`${r.di}|${r.slot}`} t={t} title={r.m.name} sub={`${dayLabel(state, r.di)} ${r.slot.toLowerCase()}`} onClick={() => go((s, o) => o.swapMeals(s, at, { di: r.di, slot: r.slot }))} />)}
      </div>
    );
  } else if (view === "simple") {
    title = "Something simple";
    const c = candidates(state, at), ids = new Set(SIMPLE.map((x) => x.id));
    const ok = c.covered.filter((x) => ids.has(x.id)), borrow = c.borrow.filter((b) => ids.has(b.tpl.id));
    body = (
      <div style={{ display: "grid", gap: 8 }}>
        {ok.length === 0 && borrow.length === 0 && <div style={{ fontSize: 14, color: t.soft }}>The kitchen cannot make any of the simple meals right now.</div>}
        {ok.map((x) => <Row key={x.id} t={t} title={x.name} sub={`${x.time} min. From what is free in the kitchen.`} onClick={() => go((s, o) => o.simpleInstead(s, at, x.id))} />)}
        {borrow.map((b) => <Row key={b.tpl.id} t={t} title={b.tpl.name} sub={`Uses food held for ${[...new Set(b.takes.flatMap((x) => (x.from || []).map((f) => `${dayLabel(state, f.di)} ${f.slot.toLowerCase()}`)))].join(" and ")}. I will swap that meal for one the kitchen still covers.`} onClick={() => go((s, o) => o.simpleInstead(s, at, b.tpl.id))} />)}
      </div>
    );
  } else if (view === "replace") {
    title = `Replace ${meal.name}`;
    const c = candidates(state, at), ids = new Set(SIMPLE.map((x) => x.id));
    const ok = c.covered.filter((x) => !ids.has(x.id)), borrow = c.borrow.filter((b) => !ids.has(b.tpl.id));
    body = (
      <div style={{ display: "grid", gap: 8 }}>
        {ok.length === 0 && borrow.length === 0 && <div style={{ fontSize: 14, color: t.soft }}>Nothing else in the library can be made from what is in the kitchen. Try something simple.</div>}
        {ok.length > 0 && <Label t={t}>The kitchen covers these</Label>}
        {ok.map((x) => <Row key={x.id} t={t} title={x.name} sub={`${x.time} min`} onClick={() => go((s, o) => o.replaceWith(s, at, x.id))} />)}
        {borrow.length > 0 && <Label t={t}>These use food held for another meal</Label>}
        {borrow.map((b) => <Row key={b.tpl.id} t={t} title={b.tpl.name}
          sub={`Takes the ${b.takes.map((x) => nameOf(x.id)).join(" and ")} held for ${[...new Set(b.takes.flatMap((x) => (x.from || []).map((f) => `${dayLabel(state, f.di)} ${f.slot.toLowerCase()} (${f.name})`)))].join(" and ")}. That meal is swapped for one the kitchen still covers.`}
          onClick={() => go((s, o) => o.replaceWith(s, at, b.tpl.id))} />)}
      </div>
    );
  }

  return (
    <Modal title={title} body={view === "menu" ? `${where}.` : null} extra={body} onClose={onClose}>
      {view !== "menu" ? <Btn size="lg" style={{ flex: 1 }} onClick={() => setView("menu")}>Back</Btn> : null}
      <Btn size="lg" style={{ flex: 1 }} onClick={onClose}>Close</Btn>
    </Modal>
  );
}

/** The heads-up after a change: what would go off or run short, and the closest options that work. */
export function WarnSheet({ ui, warnings, onChoose, onKeep }) {
  const { t, Btn, Modal } = ui;
  const list = warnings.filter((w) => w.type === "late" || w.type === "short" || w.type === "noPackets" || w.type === "nothingSimple" || w.type === "reflow");
  const other = warnings.filter((w) => w.type === "borrow" || w.type === "swapped");
  return (
    <Modal title="Heads up" onClose={onKeep}
      body="Your change is made and nothing else has moved. Here is what it affects, and what you can do about it."
      extra={
        <div style={{ display: "grid", gap: 12 }}>
          {other.map((w, i) => <div key={i} style={{ fontSize: 14, color: t.soft, lineHeight: 1.45 }}>{w.text}</div>)}
          {list.map((w, i) => (
            <div key={i} style={{ background: t.cardHi, borderRadius: 16, padding: "12px 14px" }}>
              <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35, marginBottom: 8 }}>{w.text}</div>
              {w.changes && <ul style={{ margin: "0 0 10px", paddingLeft: 18, fontSize: 14, lineHeight: 1.5, color: t.soft }}>{w.changes.map((c, k) => <li key={k}>{c}</li>)}</ul>}
              <div style={{ display: "grid", gap: 6 }}>
                {w.options.map((o) => <button key={o.kind + (o.id || "")} type="button" onClick={() => onChoose(w, o.kind)} style={{ width: "100%", minHeight: 48, textAlign: "left", background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "10px 12px", fontSize: 14.5, fontWeight: 600, lineHeight: 1.3, color: t.text, fontFamily: "inherit" }}>{o.text}</button>)}
              </div>
            </div>
          ))}
        </div>
      }>
      <Btn size="lg" style={{ flex: 1 }} onClick={onKeep}>Keep it as it is</Btn>
    </Modal>
  );
}

/** Small, normal or big, for a meal with scooped items (yoghurt, granola, milk, oats). */
export function PortionSheet({ ui, meal, onPick, onClose }) {
  const { t, Btn, Modal } = ui;
  const scooped = (meal.items || []).filter(([id]) => SCOOPED.has(id));
  return (
    <Modal title="How much did you have?" body={`${meal.name}. The yoghurt, granola and milk are scooped, so say how big the portion was.`} onClose={onClose}
      extra={
        <div style={{ display: "grid", gap: 8 }}>
          {Object.entries(PORTIONS).map(([k, f]) => (
            <Row key={k} t={t} title={k === "small" ? "Small" : k === "big" ? "Big" : "Normal"}
              sub={scooped.map(([id, q]) => `${nameOf(id)} ${Math.round(q * f)} g`).join(", ")} onClick={() => onPick(k)} />
          ))}
        </div>
      }>
      <Btn size="lg" style={{ flex: 1 }} onClick={onClose}>Cancel</Btn>
    </Modal>
  );
}

/** Before each shop: how much is left of the scooped things. Resets the estimates; the list uses the corrected amounts. */
export function ShopCheckSheet({ ui, rows, onDone, onSkip }) {
  const { t, Btn, Modal } = ui;
  const [ans, setAns] = useState(() => Object.fromEntries(rows.map((r) => [r.id, levelFor(r.id, r.qty, r.row)])));
  const LV = [["none", "None"], ["bit", "A bit"], ["half", "Half"], ["most", "Most"]];
  return (
    <Modal title="Before you shop" body="How much is left of these? It corrects my guess, so the list buys the right amount." onClose={onSkip}
      extra={
        <div style={{ display: "grid", gap: 10 }}>
          {rows.map((r) => (
            <div key={r.id}>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>{r.name}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                {LV.map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setAns({ ...ans, [r.id]: k })}
                    style={{ minHeight: 44, borderRadius: 12, border: `1.5px solid ${ans[r.id] === k ? t.peri : t.line}`, background: ans[r.id] === k ? t.cardHi : t.card, fontWeight: ans[r.id] === k ? 700 : 500, fontSize: 14, color: t.text, fontFamily: "inherit" }}>{l}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
      }>
      <Btn kind="primary" size="lg" style={{ flex: 1 }} onClick={() => onDone(ans)}>Done</Btn>
      <Btn size="lg" onClick={onSkip}>Skip</Btn>
    </Modal>
  );
}

export { CHECK_LEVELS, fullOf, itemsOf };
