// The Home tab, and the sheet for logging home food from anywhere.
// Logic lives in lib/homeStock.js and lib/store.js; App.jsx owns the data and
// the logging actions, so a home meal can land in the day's log from here or
// from a plan card the same way.
import React, { useState, useRef } from "react";
import { Frost, Roll } from "./Motion.jsx";
import * as store from "../lib/store.js";
import { KINDS, REASONS, ADJUST, DEFAULT_WINDOW, summarise, packetMacros, parseBulk, projectStock, runOutWarnings, HOME_PER_WEEK, dietOf, familyOf, PARATHAS_PER_MEAL } from "../lib/homeStock.js";
import { makeHomeMeal } from "../lib/mealPlanner.js";

const fmtDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const msg = (e) => (e && e.message) || "Couldn't save that. Try again.";

const inputStyle = (t) => ({ background: t.cardHi, color: t.text, border: `1px solid ${t.line}`, borderRadius: 10, padding: "10px 12px", fontSize: 15, width: "100%", fontFamily: "inherit" });

/** A number with minus and plus, so "two in one go" is one action, not two taps. */
export function Stepper({ t, value, onChange, min = 0, max = 99, big = false }) {
  const b = { width: big ? 44 : 36, height: big ? 44 : 36, borderRadius: 12, border: `1px solid ${t.line}`, background: t.cardHi, color: t.text, fontSize: big ? 22 : 18, fontWeight: 600, lineHeight: 1 };
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: big ? 12 : 8 }}>
      <button type="button" aria-label="one less" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} style={{ ...b, opacity: value <= min ? .35 : 1 }}>−</button>
      <span style={{ minWidth: 28, textAlign: "center", fontVariantNumeric: "tabular-nums", fontSize: big ? 24 : 18, fontWeight: 700 }}>{value}</span>
      <button type="button" aria-label="one more" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} style={{ ...b, opacity: value >= max ? .35 : 1 }}>+</button>
    </div>
  );
}

/**
 * Pick packets and how many of each. Used on the Home tab ("I ate...") and on a
 * plan card ("had home food instead"). `buttons` are the ways to finish:
 * each gets the chosen packets and their macros.
 */
export function HomeFoodSheet({ ui, title, body, varieties, counts, preselect = {}, buttons, extra, onClose }) {
  const { t, Btn, Modal } = ui;
  const [sel, setSel] = useState(preselect);
  const visible = varieties.filter((v) => (counts[v.id] || 0) > 0);
  const packets = Object.entries(sel).filter(([, n]) => n > 0).map(([varietyId, n]) => ({ varietyId, n, name: varieties.find((v) => v.id === varietyId)?.name }));
  const mac = packetMacros(packets, varieties);
  const guess = packets.some((p) => !varieties.find((v) => v.id === p.varietyId)?.verified);
  return (
    <Modal title={title} body={body} onClose={onClose}>
      <div style={{ width: "100%", display: "grid", gap: 10 }}>
        {visible.length === 0 && <div style={{ fontSize: 14, color: t.dim }}>Nothing left in the freezer.</div>}
        <div style={{ display: "grid", gap: 8, maxHeight: "40dvh", overflowY: "auto" }}>
          {visible.map((v) => (
            <div key={v.id} style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, border: `1px solid ${(sel[v.id] || 0) > 0 ? t.peri : t.line}`, borderRadius: 12, padding: "8px 10px 8px 12px" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.name}</div>
                <div style={{ fontSize: 11.5, color: t.dim }}>{counts[v.id]} left{v.kind === "carb" ? " · carb" : v.kind === "daal" ? " · daal" : ""}</div>
              </div>
              <Stepper t={t} value={sel[v.id] || 0} max={counts[v.id]} onChange={(n) => setSel({ ...sel, [v.id]: n })} />
            </div>
          ))}
        </div>
        <div style={{ fontVariantNumeric: "tabular-nums", fontSize: 13, color: packets.length ? t.text : t.dim }}>
          {packets.length ? `${Math.round(mac.kcal)} kcal · ${Math.round(mac.protein)}g protein${guess ? " · estimate" : ""}` : "Pick what you had"}
        </div>
        {extra}
        <div style={{ display: "grid", gap: 8 }}>
          {buttons.map((b) => (
            <Btn key={b.label} kind={b.kind || "primary"} size="lg" disabled={!packets.length} onClick={() => b.onClick(packets, mac)}>{b.label}</Btn>
          ))}
          <Btn size="md" onClick={onClose}>Cancel</Btn>
        </div>
      </div>
    </Modal>
  );
}

/** Paste a list, check it, add it all. */
/**
 * Change one planned home meal: swap a dish, swap the carb, or drop the second dish (a sweet potato goes beside
 * a single dish). `counts` is what the freezer has free for this meal, including the meal's own packets.
 * Two dishes of one family, or two meats, are not offered.
 */
export function HomeMealSheet({ ui, meal, varieties, counts, onSave, onClose }) {
  const { t, Btn, Modal } = ui;
  const live = varieties.filter((v) => !v.archived && v.kind !== "carb");
  const par = varieties.find((v) => !v.archived && v.kind === "carb");
  const byId = (id) => varieties.find((v) => v.id === id);
  const [dishIds, setDishIds] = useState(meal.packets.filter((k) => byId(k.varietyId)?.kind !== "carb").map((k) => k.varietyId));
  const [carb, setCarb] = useState(meal.carb || "parathas");
  const free = (id) => counts[id] || 0;
  const canParathas = par && free(par.id) >= PARATHAS_PER_MEAL;
  const optionsFor = (slot) => {
    const other = byId(dishIds[slot === 0 ? 1 : 0]);
    return live.filter((v) => free(v.id) > 0 && (!other || (familyOf(v) !== familyOf(other) && !(dietOf(other) === "meat" && dietOf(v) === "meat"))));
  };
  const carbNow = carb === "parathas" && !canParathas ? "rice" : carb;
  const packets = [...dishIds.map((id) => ({ varietyId: id, name: byId(id)?.name, n: 1 })), ...(carbNow === "parathas" && par ? [{ varietyId: par.id, name: par.name, n: PARATHAS_PER_MEAL }] : [])];
  const built = makeHomeMeal(varieties, packets, carbNow, dishIds.length === 1);
  const chip = (on, disabled) => ({ padding: "9px 13px", borderRadius: 12, fontSize: 14, fontWeight: 600, fontFamily: "inherit", border: `1.5px solid ${on ? t.peri : t.line}`, background: on ? t.cardHi : t.card, color: disabled ? t.dim : t.text, opacity: disabled ? 0.45 : 1 });
  const slotRow = (slot) => (
    <div>
      <div style={{ fontSize: 12.5, color: t.soft, fontWeight: 600, marginBottom: 6 }}>{slot === 0 ? "First dish" : "Second dish"}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {optionsFor(slot).map((v) => <button key={v.id} type="button" style={chip(dishIds[slot] === v.id)} onClick={() => setDishIds(slot === 0 ? [v.id, ...dishIds.slice(1)] : [dishIds[0], v.id])}>{v.name}</button>)}
        {slot === 1 && <button type="button" style={chip(dishIds.length === 1)} onClick={() => setDishIds(dishIds.slice(0, 1))}>No second dish</button>}
      </div>
    </div>
  );
  return (
    <Modal title="Change this home meal" body="Only dishes that are in the freezer. A single dish comes with a sweet potato." onClose={onClose}>
      <div style={{ width: "100%", display: "grid", gap: 14 }}>
        {slotRow(0)}
        {dishIds.length > 1 ? slotRow(1) : (
          <Btn size="sm" kind="ghost" disabled={live.every((v) => !optionsFor(1).some((o) => o.id === v.id && !dishIds.includes(o.id)))} onClick={() => { const o = optionsFor(1).find((v) => !dishIds.includes(v.id)); if (o) setDishIds([...dishIds, o.id]); }}>Add a second dish</Btn>
        )}
        <div>
          <div style={{ fontSize: 12.5, color: t.soft, fontWeight: 600, marginBottom: 6 }}>With</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button type="button" disabled={!canParathas} style={chip(carbNow === "parathas", !canParathas)} onClick={() => setCarb("parathas")}>2 parathas</button>
            <button type="button" style={chip(carbNow === "rice")} onClick={() => setCarb("rice")}>Jasmine rice</button>
            <button type="button" style={chip(carbNow === "naan")} onClick={() => setCarb("naan")}>Naan</button>
          </div>
        </div>
        <div style={{ fontVariantNumeric: "tabular-nums", fontSize: 13.5, color: t.text }}>{`${built.kcal} kcal, ${built.protein}g protein`}{built.items.length ? <span style={{ color: t.soft }}>{` · goes on the shop list: ${built.items.map(([id]) => id === "sweet_potato" ? "sweet potato" : id).join(", ")}`}</span> : null}</div>
        <Btn kind="primary" size="lg" disabled={!dishIds.length} onClick={() => onSave(built)}>Use this</Btn>
      </div>
    </Modal>
  );
}

function BulkSheet({ ui, existing, onSave, onClose }) {
  const { t, Btn, Modal } = ui;
  const [text, setText] = useState("");
  const [rows, setRows] = useState(null);
  const input = inputStyle(t);
  const have = new Set(existing.map((v) => v.name.trim().toLowerCase()));
  return (
    <Modal title="Add everything at once" onClose={onClose}>
      <div style={{ width: "100%", display: "grid", gap: 10 }}>
        {!rows ? (
          <>
            <div style={{ fontSize: 13.5, color: t.soft, lineHeight: 1.5 }}>One kind per line, with how many. For example:<br /><span style={{ fontVariantNumeric: "tabular-nums", fontSize: 12.5, color: t.dim }}>Palak paneer 8<br />Kaali daal 6<br />Parathas 12</span></div>
            <textarea autoFocus rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Palak paneer 8\nButter paneer 6\nKaali daal 10 (daal)"} style={{ ...input, lineHeight: 1.5, resize: "vertical" }} />
            <div style={{ display: "flex", gap: 8 }}>
              <Btn kind="primary" size="lg" style={{ flex: 1 }} disabled={!text.trim()} onClick={() => setRows(parseBulk(text))}>Check it</Btn>
              <Btn size="lg" onClick={onClose}>Cancel</Btn>
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 13.5, color: t.soft }}>Check the kind and count on each line.</div>
            <div style={{ display: "grid", gap: 8, maxHeight: "44dvh", overflowY: "auto" }}>
              {rows.map((r, i) => {
                const dup = have.has(r.name.toLowerCase());
                return (
                  <div key={i} style={{ background: t.card, border: `1px solid ${dup || !r.count ? t.amber : t.line}`, borderRadius: 12, padding: "9px 10px", display: "grid", gap: 6 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <input value={r.name} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} style={{ ...input, padding: "8px 10px" }} />
                      <button onClick={() => setRows(rows.filter((_, j) => j !== i))} style={{ background: "none", border: "none", color: t.dim, fontSize: 20 }}>×</button>
                    </div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
                      <select value={r.kind} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, kind: e.target.value } : x)))} style={{ ...input, width: 110, padding: "8px 10px" }}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                      <Stepper t={t} value={r.count} onChange={(n) => setRows(rows.map((x, j) => (j === i ? { ...x, count: n } : x)))} max={999} />
                    </div>
                    {dup && <div style={{ fontSize: 12, color: t.amber }}>Already in the list, so this line is skipped.</div>}
                    {!dup && !r.count && <div style={{ fontSize: 12, color: t.amber }}>No count yet. It will start at 0.</div>}
                  </div>
                );
              })}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn kind="primary" size="lg" style={{ flex: 1 }} disabled={!rows.some((r) => !have.has(r.name.toLowerCase()))} onClick={() => onSave(rows.filter((r) => !have.has(r.name.toLowerCase())))}>
                Add {rows.filter((r) => !have.has(r.name.toLowerCase())).length}
              </Btn>
              <Btn size="lg" onClick={() => setRows(null)}>Back</Btn>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

export default function HomeStock({ ui, flash, today, profile, home, reloadHome, logHomeFood }) {
  const { t, Btn, Modal, Section, Empty } = ui;
  const { varieties, ledger, loaded, needsSetup } = home;
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(false);
  const [bulk, setBulk] = useState(false);
  const [ate, setAte] = useState(null);         // { preselect }
  const [addToLog, setAddToLog] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const win = store.prefFrom(profile, "home_window", DEFAULT_WINDOW);
  const input = inputStyle(t);
  const num = { fontVariantNumeric: "tabular-nums" };
  const tileRef = useRef(null);

  if (needsSetup) {
    return (
      <>
        <h2 style={{ fontSize: 21, fontWeight: 700, margin: "0 0 12px" }}>Freezer</h2>
        <div style={{ background: t.card, boxShadow: t.shadow, borderRadius: 24, padding: "16px 18px", fontSize: 14.5, lineHeight: 1.6, color: t.soft }}>
          <div style={{ color: t.text, fontWeight: 600, marginBottom: 6 }}>One database step first</div>
          Open the Supabase SQL editor, paste in the file <b style={{ color: t.text }}>docs/v2/home_meals.sql</b>, and run it once. Then reload this page.
        </div>
      </>
    );
  }

  const s = summarise({ varieties, ledger, today, window: win });
  const proj = projectStock({ varieties, ledger, today, window: win });
  const warns = runOutWarnings({ varieties, ledger, today, window: win });
  const groups = ["main", "daal", "carb"].map((k) => [k, varieties.filter((v) => v.kind === k)]).filter(([, a]) => a.length);

  async function withUndo(fn, text, undo) {
    try { const r = await fn(); await reloadHome(); flash(text, undo ? async () => { await undo(r); await reloadHome(); } : undefined); }
    catch (e) { flash(msg(e)); }
  }

  return (
    <>
      <h2 style={{ fontSize: 32, fontWeight: 600, letterSpacing: "-.03em", margin: "6px 0 6px" }}>Freezer</h2>
      <p style={{ fontSize: 13.5, color: t.soft, margin: "0 0 16px" }}>Packets in the freezer. {s.phase === "before" ? `Planning with them starts ${fmtDate(win.start)}.` : `Planned from ${fmtDate(win.start)} to ${fmtDate(win.end)}.`}</p>

      <section ref={tileRef} className="tile ink" style={{ padding: "20px 20px 22px", marginBottom: 22, touchAction: "pan-y" }}>
        <Frost tileRef={tileRef} />
        <div style={{ position: "relative" }}>
          <div style={{ fontSize: 13, color: t.inkText }}>In the freezer</div>
          <div style={{ ...num, fontSize: 64, fontWeight: 600, letterSpacing: "-.04em", lineHeight: 1, margin: "4px 0 8px" }}><Roll value={s.packetsLeft} /></div>
          <div style={{ fontSize: 14, color: t.inkText }}>dish packets, plus {s.carbPacketsLeft} parathas</div>
          <div style={{ display: "inline-flex", marginTop: 16, padding: "6px 12px", borderRadius: 100, background: "rgba(255,255,255,.12)", fontSize: 12.5, color: t.inkText, ...num }}>{fmtDate(win.start)} to {fmtDate(win.end)}</div>
        </div>
      </section>

      {varieties.length > 0 && s.phase !== "after" && (
        <div style={{ background: t.card, boxShadow: t.shadow, borderRadius: 24, padding: "14px 16px", marginBottom: 22 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: t.text }}>
            {proj.lastsToEnd ? `Lasts to ${fmtDate(win.end)}` : `Runs out about ${fmtDate(proj.runOut)}`}
          </div>
          <div style={{ fontSize: 13, color: t.soft, marginTop: 3, lineHeight: 1.5 }}>
            {`${HOME_PER_WEEK} home meals a week, two dishes each. ${proj.meals} meals planned from the packets you have.`}
            {proj.parathasOutAt ? ` Parathas run out about ${fmtDate(proj.parathasOutAt)}, then rice and naan.` : ""}
          </div>
          {warns.map((w) => (
            <div key={w.varietyId} style={{ fontSize: 13, color: t.amber, marginTop: 8, fontWeight: 600 }}>
              {`${w.name} ${w.kind === "carb" ? "run" : "runs"} out about ${fmtDate(w.date)}.`}
            </div>
          ))}
        </div>
      )}

      {loaded && varieties.length === 0 && (
        <div style={{ marginBottom: 14 }}><Empty>Nothing here yet. Add everything you have in one go, or one kind at a time.</Empty></div>
      )}

      {groups.map(([k, list]) => (
        <Section key={k} title={k === "carb" ? "Carbs" : k === "daal" ? "Daals" : "Mains"}
          note={k === "carb" ? "Counted one by one. A home meal takes two while they last, then rice or naan. Never a meal on its own." : k === "daal" ? "A veg dish: goes with a meat dish, never with another of its own family." : "Meat and veg dishes. A meal pairs one meat with one veg, never two of one family."}>
          <div style={{ background: t.card, boxShadow: t.shadow, borderRadius: 24, overflow: "hidden" }}>
          {list.map((v, i) => (
            <div key={v.id} style={{ padding: "14px 16px", borderTop: i ? `1px solid ${t.line}` : "none" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button onClick={() => setEdit(v)} style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: "none", color: t.text, padding: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.name}</div>
                  <div style={{ fontSize: 12, color: t.dim, marginTop: 2 }}>
                    {Math.round(v.kcal)} kcal · {Math.round(v.protein)}g protein{v.kind === "carb" ? " each" : ""}{!v.verified && <span style={{ color: t.amber }}> · est.</span>}
                  </div>
                </button>
                <span style={{ ...num, fontSize: 22, fontWeight: 700, minWidth: 40, height: 40, borderRadius: 20, background: s.counts[v.id] > 0 ? t.cardHi : "#F1F0F7", color: s.counts[v.id] > 0 ? t.peri : t.dim, display: "grid", placeItems: "center" }}>{s.counts[v.id] || 0}</span>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                <Btn size="sm" kind="solid" disabled={!(s.counts[v.id] > 0)} onClick={() => logHomeFood({ packets: [{ varietyId: v.id, name: v.name, n: 1 }], mode: "extra" })}>Ate one off-plan</Btn>
                <Btn size="sm" kind="ghost" disabled={!(s.counts[v.id] > 0)} onClick={() => withUndo(() => store.adjustHomeStock({ variety: v, delta: -1, reason: "gave_away", date: today }), `One ${v.name.toLowerCase()} off the count`, (r) => store.deleteHomeLogEntry(r.id))}>Gave away / remove</Btn>
                <Btn size="sm" kind="ghost" disabled={!(s.counts[v.id] > 0)} onClick={() => { setAddToLog(true); setAte({ preselect: { [v.id]: 1 } }); }}>More…</Btn>
              </div>
            </div>
          ))}
          </div>
        </Section>
      ))}

      <div style={{ display: "grid", gap: 8, marginBottom: 26 }}>
        <Btn kind="primary" size="lg" onClick={() => setBulk(true)}>Add everything at once</Btn>
        <Btn kind="ghost" size="md" onClick={() => setAdding(true)}>Add one kind</Btn>
      </div>

      <Section title="Where they went" note="Newest first. Removing a line puts the packets back.">
        {ledger.length === 0 && <Empty>No changes yet.</Empty>}
        {ledger.length > 0 && <div style={{ background: t.card, boxShadow: t.shadow, borderRadius: 24, overflow: "hidden" }}>
          {(showAll ? ledger : ledger.slice(0, 12)).map((e, i) => (
            <HistoryRow key={e.id} first={!i} e={e} t={t} onRemove={() => withUndo(() => store.deleteHomeLogEntry(e.id), "Put back")} />
          ))}
        </div>}
        {ledger.length > 12 && !showAll && <Btn kind="ghost" size="sm" onClick={() => setShowAll(true)}>Show all {ledger.length}</Btn>}
      </Section>

      <Section title="Dates" note="Planning with the stock only happens between these two dates.">
        <div style={{ background: t.card, boxShadow: t.shadow, borderRadius: 24, overflow: "hidden" }}>
        {["start", "end"].map((k) => (
          <label key={k} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderTop: k === "end" ? `1px solid ${t.line}` : "none" }}>
            <span style={{ flex: 1, fontSize: 14.5 }}>{k === "start" ? "First day" : "Last day"}</span>
            <input type="date" value={win[k]} onChange={async (e) => { if (e.target.value) { await store.savePref("home_window", { ...win, [k]: e.target.value }); flash("Dates saved"); } }}
              style={{ ...input, width: 160, textAlign: "right" }} />
          </label>
        ))}
        </div>
      </Section>

      {bulk && <BulkSheet ui={ui} existing={varieties} onClose={() => setBulk(false)}
        onSave={async (rows) => {
          setBulk(false);
          try { for (const r of rows) await store.addHomeVariety({ name: r.name, kind: r.kind, count: r.count, date: today }); await reloadHome(); flash(`Added ${rows.length}`); }
          catch (e) { await reloadHome(); flash(msg(e)); }
        }} />}
      {adding && <AddSheet ui={ui} input={input} onClose={() => setAdding(false)}
        onSave={async (f) => { try { await store.addHomeVariety({ ...f, date: today }); setAdding(false); await reloadHome(); flash(`Added ${f.name}`); } catch (e) { flash(msg(e)); } }} />}
      {edit && <EditSheet ui={ui} input={input} v={edit} count={s.counts[edit.id] || 0} today={today} onClose={() => setEdit(null)} reloadHome={reloadHome} flash={flash} />}
      {ate && (
        <HomeFoodSheet ui={ui} title="What did you eat?" body="Pick how many of each." varieties={varieties} counts={s.counts} preselect={ate.preselect}
          extra={
            <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: t.soft }}>
              <input type="checkbox" checked={addToLog} onChange={(e) => setAddToLog(e.target.checked)} style={{ width: 20, height: 20 }} />
              Add it to today's log, so the macros count
            </label>
          }
          buttons={[{ label: addToLog ? "Log it and take them off" : "Take them off the count", onClick: (packets) => { setAte(null); logHomeFood({ packets, mode: addToLog ? "extra" : "stock" }); } }]}
          onClose={() => setAte(null)} />
      )}
    </>
  );
}

function HistoryRow({ e, t, first, onRemove }) {
  const [sure, setSure] = useState(false);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, padding: "12px 16px", borderTop: first ? "none" : `1px solid ${t.line}` }}>
      <span style={{ fontSize: 12, color: t.dim, width: 50 }}>{fmtDate(e.log_date)}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.variety_name}</div>
        <div style={{ fontSize: 12, color: t.dim }}>{REASONS[e.reason] || e.reason}{e.slot ? ` · ${e.slot.toLowerCase()}` : ""}{e.note ? ` · ${e.note}` : ""}</div>
      </div>
      <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 15, fontWeight: 700, color: e.delta > 0 ? t.teal : t.soft }}>{e.delta > 0 ? `+${e.delta}` : e.delta}</span>
      <button onClick={() => (sure ? onRemove() : (setSure(true), setTimeout(() => setSure(false), 2500)))}
        style={{ background: "none", border: "none", color: sure ? t.coral : t.dim, fontSize: sure ? 12 : 18, padding: "0 4px", minWidth: 28 }}>{sure ? "Sure?" : "×"}</button>
    </div>
  );
}

function AddSheet({ ui, input, onClose, onSave }) {
  const { t, Btn, Modal } = ui;
  const [name, setName] = useState("");
  const [kind, setKind] = useState("main");
  const [count, setCount] = useState(0);
  return (
    <Modal title="Add a kind of packet" onClose={onClose}>
      <div style={{ width: "100%", display: "grid", gap: 10 }}>
        <input autoFocus placeholder="e.g. Butter chicken" value={name} onChange={(e) => setName(e.target.value)} style={input} />
        <select value={kind} onChange={(e) => setKind(e.target.value)} style={input}>
          {KINDS.map(([k, l]) => <option key={k} value={k}>{l}{k === "carb" ? " (parathas)" : ""}</option>)}
        </select>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 14, color: t.soft }}>How many packets now?</span>
          <Stepper t={t} value={count} onChange={setCount} max={999} />
        </div>
        <div style={{ fontSize: 12.5, color: t.dim }}>Macros start as a rough estimate. Open it afterwards to enter the real ones.</div>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn kind="primary" size="lg" style={{ flex: 1 }} onClick={() => onSave({ name, kind, count })}>Add</Btn>
          <Btn size="lg" onClick={onClose}>Cancel</Btn>
        </div>
      </div>
    </Modal>
  );
}

function EditSheet({ ui, input, v, count, today, onClose, reloadHome, flash }) {
  const { t, Btn, Modal } = ui;
  const [f, setF] = useState({ name: v.name, kind: v.kind, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, verified: v.verified });
  const [reason, setReason] = useState("gave_away");
  const [amount, setAmount] = useState(1);
  const [note, setNote] = useState("");
  const [sureDelete, setSureDelete] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const spec = ADJUST.find((a) => a.reason === reason);

  async function save() {
    try {
      const nums = Object.fromEntries(["kcal", "protein", "carbs", "fat"].map((k) => [k, Math.max(0, Number(f[k]) || 0)]));
      const changed = ["kcal", "protein", "carbs", "fat"].some((k) => nums[k] !== Number(v[k]));
      await store.updateHomeVariety(v.id, { name: f.name.trim() || v.name, kind: f.kind, ...nums, verified: changed ? true : f.verified });
      await reloadHome(); onClose(); flash("Saved");
    } catch (e) { flash(msg(e)); }
  }
  async function adjust() {
    try {
      const delta = spec.sign === 0 ? Number(amount) : spec.sign * Math.abs(Math.round(Number(amount)));
      if (!delta) throw new Error("Pick how many packets.");
      const row = await store.adjustHomeStock({ variety: v, delta, reason, note: note.trim() || null, date: today });
      await reloadHome(); onClose();
      flash(`${v.name}: ${delta > 0 ? "+" : ""}${delta}, ${spec.label.toLowerCase()}`, async () => { await store.deleteHomeLogEntry(row.id); await reloadHome(); });
    } catch (e) { flash(msg(e)); }
  }
  async function remove() {
    try { await store.archiveHomeVariety(v.id); await reloadHome(); onClose(); flash(`Removed ${v.name}. Its history stays.`, async () => { await store.updateHomeVariety(v.id, { archived: false }); await reloadHome(); }); } catch (e) { flash(msg(e)); }
  }

  const label = { fontSize: 11, fontWeight: 700, color: t.soft, marginBottom: 4 };
  return (
    <Modal title={v.name} body={`${count} in the freezer`} onClose={onClose}>
      <div style={{ width: "100%", display: "grid", gap: 12, maxHeight: "62dvh", overflowY: "auto" }}>
        <div>
          <div style={label}>Take some off or add some</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
            {ADJUST.map((a) => (
              <button key={a.reason} onClick={() => { setReason(a.reason); if (a.sign === 0) setAmount(1); }}
                style={{ padding: "8px 12px", borderRadius: 100, border: `1px solid ${reason === a.reason ? t.peri : t.line}`, background: reason === a.reason ? "rgba(109,74,255,.12)" : "transparent", color: reason === a.reason ? t.peri : t.soft, fontSize: 13, fontWeight: 600 }}>{a.label}</button>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <span style={{ fontSize: 13.5, color: t.soft }}>{spec.sign === 0 ? "Change by (use minus to take off)" : "How many packets"}</span>
            <Stepper t={t} value={amount} min={spec.sign === 0 ? -99 : 1} max={spec.sign < 0 ? Math.max(1, count) : 99} onChange={setAmount} big />
          </div>
          <input placeholder="note (optional), e.g. flatmate" value={note} onChange={(e) => setNote(e.target.value)} style={{ ...input, marginBottom: 8 }} />
          <Btn kind="primary" style={{ width: "100%" }} onClick={adjust}>{spec.sign < 0 ? `Take ${Math.abs(amount)} off` : spec.sign > 0 ? `Add ${amount}` : "Apply"}</Btn>
        </div>

        <div>
          <div style={label}>Name and kind</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 110px", gap: 8 }}>
            <input value={f.name} onChange={set("name")} style={input} />
            <select value={f.kind} onChange={set("kind")} style={input}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </div>
        </div>
        <div>
          <div style={label}>Per packet {!v.verified && <span style={{ color: t.amber, textTransform: "none", letterSpacing: 0 }}>· estimates</span>}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
            {[["kcal", "kcal"], ["protein", "protein g"], ["carbs", "carbs g"], ["fat", "fat g"]].map(([k, l]) => (
              <label key={k} style={{ fontSize: 11, color: t.dim }}>{l}
                <input type="number" inputMode="decimal" value={f[k]} onChange={set(k)} style={{ ...input, padding: "9px 8px", marginTop: 3 }} />
              </label>
            ))}
          </div>
        </div>
        <Btn kind="solid" onClick={save}>Save name and macros</Btn>

        <div style={{ display: "flex", gap: 8 }}>
          <Btn kind="danger" style={{ flex: 1 }} onClick={() => (sureDelete ? remove() : (setSureDelete(true), setTimeout(() => setSureDelete(false), 3000)))}>
            {sureDelete ? "Tap again to remove" : "Remove this kind"}
          </Btn>
          <Btn onClick={onClose}>Close</Btn>
        </div>
      </div>
    </Modal>
  );
}
