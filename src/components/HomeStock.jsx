// The Home tab: freezer stock of home-cooked packets. Logic lives in
// lib/homeStock.js and lib/store.js; this file is only the screen.
import React, { useState, useEffect, useCallback } from "react";
import * as store from "../lib/store.js";
import { KINDS, REASONS, ADJUST, DEFAULT_WINDOW, summarise } from "../lib/homeStock.js";

const kindLabel = Object.fromEntries(KINDS);
const fmtDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const msg = (e) => (e && e.message) || "Couldn't save that. Try again.";

export default function HomeStock({ ui, flash, today, profile }) {
  const { t, Btn, Modal, Section, Empty } = ui;
  const [varieties, setVarieties] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [edit, setEdit] = useState(null);       // variety being edited
  const [adding, setAdding] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const win = store.prefFrom(profile, "home_window", DEFAULT_WINDOW);

  const load = useCallback(async () => {
    try {
      const [v, l] = await Promise.all([store.getHomeVarieties(), store.getHomeLog(1000)]);
      setVarieties(v); setLedger(l);
    } catch (e) {
      // The two tables come from docs/v2/home_meals.sql. Until it has been run
      // there is nothing to load, which is a setup step, not a fault.
      if (/home_varieties|home_stock_log|42P01|schema cache/i.test(`${e?.code} ${e?.message}`)) setNeedsSetup(true);
      else flash(msg(e));
    }
    setLoaded(true);
  }, [flash]);
  useEffect(() => { load(); }, [load]);

  if (needsSetup) {
    return (
      <>
        <h2 style={{ fontSize: 21, fontWeight: 700, margin: "0 0 12px" }}>Home meals</h2>
        <div style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 16, padding: "16px 18px", fontSize: 14.5, lineHeight: 1.6, color: t.soft }}>
          <div style={{ color: t.text, fontWeight: 600, marginBottom: 6 }}>One database step first</div>
          Open the Supabase SQL editor, paste in the file <b style={{ color: t.text }}>docs/v2/home_meals.sql</b>, and run it once. Then reload this page.
        </div>
      </>
    );
  }

  const s = summarise({ varieties, ledger, today, window: win });
  const groups = ["main", "daal", "carb"].map((k) => [k, varieties.filter((v) => v.kind === k)]).filter(([, a]) => a.length);

  const input = { background: t.cardHi, color: t.text, border: `1px solid ${t.line}`, borderRadius: 10, padding: "10px 12px", fontSize: 15, width: "100%", fontFamily: "inherit" };
  const num = { fontVariantNumeric: "tabular-nums", fontFamily: "'JetBrains Mono',monospace" };

  async function ateOne(v) {
    try { await store.adjustHomeStock({ variety: v, delta: -1, reason: "eaten", date: today }); await load(); flash(`${v.name}: one packet off`); }
    catch (e) { flash(msg(e)); }
  }

  const rateLine = () => {
    if (s.phase === "after") return "The window has ended.";
    const per = s.rate.perWeek, src = s.rate.source === "logged" ? "your pace" : "an assumed pace of 3-4 meals a week";
    const lasts = s.weeksAtRate ? `${s.weeksAtRate} weeks` : "a long time";
    const end = s.leftoverAtEnd > 0 ? `${s.leftoverAtEnd} packets would be left on ${fmtDate(win.end)}.` : `They'd run out around ${s.runsOutOn ? fmtDate(s.runsOutOn) : fmtDate(win.end)}.`;
    return `At ${per} packets a week (${src}) the stock lasts about ${lasts}. ${end}`;
  };

  return (
    <>
      <h2 style={{ fontSize: 21, fontWeight: 700, margin: "0 0 4px" }}>Home meals</h2>
      <p style={{ fontSize: 13.5, color: t.soft, margin: "0 0 16px" }}>Packets in the freezer. {s.phase === "before" ? `Planning with them starts ${fmtDate(win.start)}.` : `Planned from ${fmtDate(win.start)} to ${fmtDate(win.end)}.`}</p>

      <div style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 16, padding: "16px 18px", marginBottom: 22 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span style={{ ...num, fontSize: 40, fontWeight: 700 }}>{s.packetsLeft}</span>
          <span style={{ fontSize: 14, color: t.soft }}>packets left</span>
          <span style={{ marginLeft: "auto", fontSize: 13, color: t.dim }}>+ {s.carbPacketsLeft} paratha packets</span>
        </div>
        {loaded && varieties.length > 0 && (
          <>
            <div style={{ fontSize: 13.5, color: t.soft, lineHeight: 1.5, marginTop: 8 }}>{rateLine()}</div>
            {s.phase !== "after" && s.aheadOfPace && (
              <div style={{ fontSize: 13.5, color: t.amber, lineHeight: 1.5, marginTop: 6 }}>
                To use them all by {fmtDate(win.end)} you'd need about {s.paceNeeded} packets a week.
              </div>
            )}
          </>
        )}
      </div>

      {loaded && varieties.length === 0 && (
        <Empty>Nothing here yet. Add each kind of packet you have, with how many, and I'll count them down as you eat.</Empty>
      )}

      {groups.map(([k, list]) => (
        <Section key={k} title={k === "carb" ? "Carbs" : k === "daal" ? "Daals" : "Mains"}
          note={k === "carb" ? "One packet is the carb for one home meal. Never planned as a meal." : k === "daal" ? "Goes beside a main now and then." : null}>
          {list.map((v) => (
            <div key={v.id} style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "12px 14px" }}>
              <button onClick={() => setEdit(v)} style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: "none", color: t.text, padding: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.name}</div>
                <div style={{ fontSize: 12, color: t.dim, marginTop: 2 }}>
                  {Math.round(v.kcal)} kcal · {Math.round(v.protein)}g protein{!v.verified && <span style={{ color: t.amber }}> · est.</span>}
                </div>
              </button>
              <span style={{ ...num, fontSize: 26, fontWeight: 700, minWidth: 34, textAlign: "right" }}>{s.counts[v.id] || 0}</span>
              <Btn size="sm" kind="solid" disabled={!(s.counts[v.id] > 0)} onClick={() => ateOne(v)}>Ate one</Btn>
            </div>
          ))}
        </Section>
      ))}

      <Btn kind="primary" size="lg" style={{ width: "100%", marginBottom: 26 }} onClick={() => setAdding(true)}>Add a kind of packet</Btn>

      <Section title="Where they went" note="Newest first. Removing a line puts the packets back.">
        {ledger.length === 0 && <Empty>No changes yet.</Empty>}
        {(showAll ? ledger : ledger.slice(0, 12)).map((e) => (
          <HistoryRow key={e.id} e={e} t={t} onRemove={async () => { try { await store.deleteHomeLogEntry(e.id); await load(); } catch (x) { flash(msg(x)); } }} />
        ))}
        {ledger.length > 12 && !showAll && <Btn kind="ghost" size="sm" onClick={() => setShowAll(true)}>Show all {ledger.length}</Btn>}
      </Section>

      <Section title="Dates" note="Planning with the stock only happens between these two dates.">
        {["start", "end"].map((k) => (
          <label key={k} style={{ display: "flex", alignItems: "center", gap: 12, background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "12px 14px" }}>
            <span style={{ flex: 1, fontSize: 14.5 }}>{k === "start" ? "First day" : "Last day"}</span>
            <input type="date" value={win[k]} onChange={async (e) => { if (e.target.value) { await store.savePref("home_window", { ...win, [k]: e.target.value }); flash("Dates saved"); } }}
              style={{ ...input, width: 160, textAlign: "right" }} />
          </label>
        ))}
      </Section>

      {adding && <AddSheet ui={ui} input={input} onClose={() => setAdding(false)} today={today}
        onSave={async (f) => { try { await store.addHomeVariety({ ...f, date: today }); setAdding(false); await load(); flash(`Added ${f.name}`); } catch (e) { flash(msg(e)); } }} />}
      {edit && <EditSheet ui={ui} input={input} v={edit} count={s.counts[edit.id] || 0} today={today} onClose={() => setEdit(null)}
        onChange={async () => { await load(); }} flash={flash} />}
    </>
  );
}

function HistoryRow({ e, t, onRemove }) {
  const [sure, setSure] = useState(false);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, border: `1px solid ${t.line}`, borderRadius: 12, padding: "10px 12px" }}>
      <span style={{ fontSize: 12, color: t.dim, width: 50 }}>{fmtDate(e.log_date)}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.variety_name}</div>
        <div style={{ fontSize: 12, color: t.dim }}>{REASONS[e.reason] || e.reason}{e.slot ? ` · ${e.slot.toLowerCase()}` : ""}{e.note ? ` · ${e.note}` : ""}</div>
      </div>
      <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 15, fontWeight: 700, color: e.delta > 0 ? t.teal : t.soft }}>{e.delta > 0 ? `+${e.delta}` : e.delta}</span>
      <button onClick={() => (sure ? onRemove() : (setSure(true), setTimeout(() => setSure(false), 2500)))}
        style={{ background: "none", border: "none", color: sure ? t.coral : t.dim, fontSize: sure ? 12 : 18, padding: "0 4px", minWidth: 28 }}>{sure ? "Sure?" : "×"}</button>
    </div>
  );
}

function AddSheet({ ui, input, onClose, onSave }) {
  const { t, Btn, Modal } = ui;
  const [name, setName] = useState("");
  const [kind, setKind] = useState("main");
  const [count, setCount] = useState("");
  return (
    <Modal title="Add a kind of packet" onClose={onClose}>
      <div style={{ width: "100%", display: "grid", gap: 10 }}>
        <input autoFocus placeholder="e.g. Butter chicken" value={name} onChange={(e) => setName(e.target.value)} style={input} />
        <select value={kind} onChange={(e) => setKind(e.target.value)} style={input}>
          {KINDS.map(([k, l]) => <option key={k} value={k}>{l}{k === "carb" ? " (parathas)" : ""}</option>)}
        </select>
        <input type="number" inputMode="numeric" min="0" placeholder="How many packets now?" value={count} onChange={(e) => setCount(e.target.value)} style={input} />
        <div style={{ fontSize: 12.5, color: t.dim }}>Macros start as a rough estimate. Open it afterwards to enter the real ones.</div>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn kind="primary" size="lg" style={{ flex: 1 }} onClick={() => onSave({ name, kind, count: Number(count) || 0 })}>Add</Btn>
          <Btn size="lg" onClick={onClose}>Cancel</Btn>
        </div>
      </div>
    </Modal>
  );
}

function EditSheet({ ui, input, v, count, today, onClose, onChange, flash }) {
  const { t, Btn, Modal } = ui;
  const [f, setF] = useState({ name: v.name, kind: v.kind, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, verified: v.verified });
  const [reason, setReason] = useState("gave_away");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [sureDelete, setSureDelete] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "number" ? e.target.value : e.target.value });
  const spec = ADJUST.find((a) => a.reason === reason);

  async function save() {
    try {
      const nums = Object.fromEntries(["kcal", "protein", "carbs", "fat"].map((k) => [k, Math.max(0, Number(f[k]) || 0)]));
      const changed = ["kcal", "protein", "carbs", "fat"].some((k) => nums[k] !== Number(v[k]));
      await store.updateHomeVariety(v.id, { name: f.name.trim() || v.name, kind: f.kind, ...nums, verified: changed ? true : f.verified });
      await onChange(); onClose(); flash("Saved");
    } catch (e) { flash(msg(e)); }
  }
  async function adjust() {
    try {
      const n = Math.round(Math.abs(Number(amount)));
      if (!n) throw new Error("Enter how many packets.");
      let delta = spec.sign === 0 ? Number(amount) : spec.sign * n;
      await store.adjustHomeStock({ variety: v, delta, reason, note: note.trim() || null, date: today });
      setAmount(""); setNote(""); await onChange(); flash(`${v.name}: ${delta > 0 ? "+" : ""}${delta}`);
    } catch (e) { flash(msg(e)); }
  }
  async function remove() {
    try { await store.archiveHomeVariety(v.id); await onChange(); onClose(); flash(`Removed ${v.name}. Its history stays.`); } catch (e) { flash(msg(e)); }
  }

  const label = { fontSize: 11, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 4 };
  return (
    <Modal title={v.name} body={`${count} in the freezer`} onClose={onClose}>
      <div style={{ width: "100%", display: "grid", gap: 12, maxHeight: "62dvh", overflowY: "auto" }}>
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
        <Btn kind="primary" onClick={save}>Save changes</Btn>

        <div>
          <div style={label}>Adjust the count</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
            {ADJUST.map((a) => (
              <button key={a.reason} onClick={() => setReason(a.reason)}
                style={{ padding: "8px 12px", borderRadius: 100, border: `1px solid ${reason === a.reason ? t.peri : t.line}`, background: reason === a.reason ? "rgba(124,156,255,.15)" : "transparent", color: reason === a.reason ? t.peri : t.soft, fontSize: 13, fontWeight: 600 }}>{a.label}</button>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "118px 1fr", gap: 8, marginBottom: 8 }}>
            <input type="number" inputMode="numeric" placeholder={spec.sign === 0 ? "+/- n" : "how many"} value={amount} onChange={(e) => setAmount(e.target.value)} style={input} />
            <input placeholder="note (optional)" value={note} onChange={(e) => setNote(e.target.value)} style={input} />
          </div>
          <Btn kind="solid" style={{ width: "100%" }} onClick={adjust}>Apply</Btn>
        </div>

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
