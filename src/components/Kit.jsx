import React from "react";

/* Phosphor Light icons, inlined. Colour comes from currentColor. */
const PATHS = {"calendar-dots": "M208,34H182V24a6,6,0,0,0-12,0V34H86V24a6,6,0,0,0-12,0V34H48A14,14,0,0,0,34,48V208a14,14,0,0,0,14,14H208a14,14,0,0,0,14-14V48A14,14,0,0,0,208,34ZM48,46H74V56a6,6,0,0,0,12,0V46h84V56a6,6,0,0,0,12,0V46h26a2,2,0,0,1,2,2V82H46V48A2,2,0,0,1,48,46ZM208,210H48a2,2,0,0,1-2-2V94H210V208A2,2,0,0,1,208,210Zm-70-78a10,10,0,1,1-10-10A10,10,0,0,1,138,132Zm44,0a10,10,0,1,1-10-10A10,10,0,0,1,182,132ZM94,172a10,10,0,1,1-10-10A10,10,0,0,1,94,172Zm44,0a10,10,0,1,1-10-10A10,10,0,0,1,138,172Zm44,0a10,10,0,1,1-10-10A10,10,0,0,1,182,172Z", "shopping-bag": "M216,42H40A14,14,0,0,0,26,56V200a14,14,0,0,0,14,14H216a14,14,0,0,0,14-14V56A14,14,0,0,0,216,42Zm2,158a2,2,0,0,1-2,2H40a2,2,0,0,1-2-2V56a2,2,0,0,1,2-2H216a2,2,0,0,1,2,2ZM174,88a46,46,0,0,1-92,0,6,6,0,0,1,12,0,34,34,0,0,0,68,0,6,6,0,0,1,12,0Z", "snowflake": "M221.83,150.57a6,6,0,0,1-4.4,7.26l-26.62,6.54,7,26.08a6,6,0,0,1-4.24,7.35,6.4,6.4,0,0,1-1.55.2,6,6,0,0,1-5.8-4.45L178.27,164,134,138.39v51.13l22.24,22.24a6,6,0,1,1-8.48,8.48L128,200.49l-19.76,19.75a6,6,0,0,1-8.48-8.48L122,189.52V138.39L77.73,164l-7.93,29.6A6,6,0,0,1,64,198a6.4,6.4,0,0,1-1.55-.2,6,6,0,0,1-4.24-7.35l7-26.08-26.62-6.54a6,6,0,0,1,2.86-11.66l30.23,7.43L116,128,71.66,102.4l-30.23,7.43A5.88,5.88,0,0,1,40,110a6,6,0,0,1-1.43-11.83l26.62-6.54-7-26.08a6,6,0,1,1,11.59-3.1l7.93,29.6L122,117.61V66.48L99.76,44.24a6,6,0,0,1,8.48-8.48L128,55.51l19.76-19.75a6,6,0,0,1,8.48,8.48L134,66.48v51.13l44.27-25.56,7.93-29.6a6,6,0,1,1,11.59,3.1l-7,26.08,26.62,6.54A6,6,0,0,1,216,110a5.88,5.88,0,0,1-1.43-.17l-30.23-7.43L140,128l44.34,25.6,30.23-7.43A6,6,0,0,1,221.83,150.57Z", "target": "M220.06,84a102.06,102.06,0,1,1-24.31-32.27l24-24a6,6,0,0,1,8.48,8.49l-96,96a6,6,0,1,1-8.48-8.49l29.39-29.4a42,42,0,1,0,16.78,31.24,6,6,0,1,1,12-.68A54,54,0,1,1,161.7,85.83l25.54-25.55a89.91,89.91,0,1,0,22,28.93A6,6,0,1,1,220.06,84Z", "plus": "M222,128a6,6,0,0,1-6,6H134v82a6,6,0,0,1-12,0V134H40a6,6,0,0,1,0-12h82V40a6,6,0,0,1,12,0v82h82A6,6,0,0,1,222,128Z", "caret-left": "M164.24,203.76a6,6,0,1,1-8.48,8.48l-80-80a6,6,0,0,1,0-8.48l80-80a6,6,0,0,1,8.48,8.48L88.49,128Z", "caret-right": "M180.24,132.24l-80,80a6,6,0,0,1-8.48-8.48L167.51,128,91.76,52.24a6,6,0,0,1,8.48-8.48l80,80A6,6,0,0,1,180.24,132.24Z", "check": "M228.24,76.24l-128,128a6,6,0,0,1-8.48,0l-56-56a6,6,0,0,1,8.48-8.48L96,191.51,219.76,67.76a6,6,0,0,1,8.48,8.48Z", "play": "M231.36,116.19,87.28,28.06a14,14,0,0,0-14.18-.27A13.69,13.69,0,0,0,66,39.87V216.13a13.69,13.69,0,0,0,7.1,12.08,14,14,0,0,0,14.18-.27l144.08-88.13a13.82,13.82,0,0,0,0-23.62Zm-6.26,13.38L81,217.7a2,2,0,0,1-2.06,0,1.78,1.78,0,0,1-1-1.61V39.87a1.78,1.78,0,0,1,1-1.61A2.06,2.06,0,0,1,80,38a2,2,0,0,1,1,.31L225.1,126.43a1.82,1.82,0,0,1,0,3.14Z", "fire": "M181.92,153A55.58,55.58,0,0,1,137,197.92a7,7,0,0,1-1,.08,6,6,0,0,1-1-11.92c17.38-2.92,32.13-17.68,35.08-35.08a6,6,0,1,1,11.84,2ZM214,144a86,86,0,0,1-172,0c0-27.47,10.85-55.61,32.25-83.64a6,6,0,0,1,9-.67l26.34,25.56,23.09-63.31a6,6,0,0,1,9.47-2.56C163.72,37.33,214,85.4,214,144Zm-12,0c0-48.4-38.65-89.84-61.07-109.8L117.64,98.06a6,6,0,0,1-9.82,2.25l-28-27.22C62.67,97.13,54,121,54,144a74,74,0,0,0,148,0Z", "clock": "M128,26A102,102,0,1,0,230,128,102.12,102.12,0,0,0,128,26Zm0,192a90,90,0,1,1,90-90A90.1,90.1,0,0,1,128,218Zm62-90a6,6,0,0,1-6,6H128a6,6,0,0,1-6-6V72a6,6,0,0,1,12,0v50h50A6,6,0,0,1,190,128Z", "arrow-right": "M220.24,132.24l-72,72a6,6,0,0,1-8.48-8.48L201.51,134H40a6,6,0,0,1,0-12H201.51L139.76,60.24a6,6,0,0,1,8.48-8.48l72,72A6,6,0,0,1,220.24,132.24Z", "x": "M204.24,195.76a6,6,0,1,1-8.48,8.48L128,136.49,60.24,204.24a6,6,0,0,1-8.48-8.48L119.51,128,51.76,60.24a6,6,0,0,1,8.48-8.48L128,119.51l67.76-67.75a6,6,0,0,1,8.48,8.48L136.49,128Z"};
export function Icon({ name, size = 24 }) {
  return <svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false" style={{ display: "block", flex: "none" }}><path d={PATHS[name]} /></svg>;
}

/* Meal and empty-state illustrations: hairline strokes, one soft shadow, placeholder
   shapes, one accent. Colours come from the --il-* variables in the global styles. */
const L = `stroke="var(--il-line)" stroke-width="0.5"`;
const defs = (id) => `<defs>
<filter id="lift-${id}" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="0" dy="3" stdDeviation="3.4" flood-color="var(--il-shadow-c)" flood-opacity="var(--il-shadow-o)"/></filter>
<clipPath id="cp-${id}"><path d="M44 78h72a36 36 0 0 1-72 0z"/></clipPath></defs>`;
const svg = (id, label, body, extra = "") => `<svg class="il" viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}">${defs(id)}${extra}${body}</svg>`;

function bowl(id = "bowl") {
  return svg(id, "Breakfast bowl", `
  <circle cx="80" cy="84" r="58" fill="var(--il-ghost)" ${L}/>
  <g filter="url(#lift-${id})"><path d="M36 82h88a44 44 0 0 1-88 0z" fill="var(--il-surface)" ${L}/></g>
  <path d="M44 82c2-22 20-30 36-30s34 8 36 30z" fill="var(--il-fill-soft)" ${L}/>
  <g fill="var(--il-fill)"><circle cx="62" cy="68" r="4.2"/><circle cx="78" cy="62" r="3.4"/><circle cx="92" cy="69" r="4.6"/><circle cx="104" cy="75" r="3"/><circle cx="70" cy="76" r="3"/><circle cx="86" cy="76" r="2.6"/></g>
  <circle cx="97" cy="60" r="5.4" fill="var(--il-accent)"/>
  <rect x="104" y="30" width="7" height="46" rx="3.5" transform="rotate(28 107 53)" fill="var(--il-surface)" ${L}/>
  <rect x="52" y="104" width="40" height="5" rx="2.5" fill="var(--il-fill)"/>`);
}
function sandwich(id = "sand") {
  return svg(id, "Sandwich", `
  <ellipse cx="80" cy="128" rx="46" ry="6" fill="var(--il-ghost)"/>
  <g filter="url(#lift-${id})">
   <path d="M34 66a46 20 0 0 1 92 0v6H34z" fill="var(--il-surface)" ${L}/>
   <rect x="30" y="72" width="100" height="11" rx="5.5" fill="var(--il-fill)"/>
   <path d="M30 88h100v7a5 5 0 0 1-5 5H35a5 5 0 0 1-5-5z" fill="var(--il-accent-soft)" ${L}/>
   <rect x="34" y="102" width="92" height="9" rx="4.5" fill="var(--il-fill-soft)" ${L}/>
   <path d="M34 114h92v4a8 8 0 0 1-8 8H42a8 8 0 0 1-8-8z" fill="var(--il-surface)" ${L}/>
  </g>
  <g fill="var(--il-stroke-soft)"><circle cx="56" cy="58" r="1.6"/><circle cx="74" cy="53" r="1.6"/><circle cx="92" cy="55" r="1.6"/><circle cx="106" cy="60" r="1.6"/></g>
  <rect x="44" y="90" width="26" height="4" rx="2" fill="var(--il-accent)"/>`);
}
function pan(id = "pan") {
  return svg(id, "Stew in a pan", `
  <g filter="url(#lift-${id})">
   <rect x="104" y="76" width="44" height="9" rx="4.5" fill="var(--il-surface)" ${L}/>
   <circle cx="74" cy="80" r="52" fill="var(--il-surface)" ${L}/>
  </g>
  <circle cx="74" cy="80" r="42" fill="var(--il-fill-soft)" ${L}/>
  <g fill="var(--il-fill)"><rect x="46" y="62" width="18" height="11" rx="5"/><rect x="70" y="52" width="16" height="11" rx="5" transform="rotate(14 78 57)"/><rect x="82" y="78" width="20" height="11" rx="5" transform="rotate(-10 92 83)"/><rect x="50" y="88" width="17" height="10" rx="5"/></g>
  <circle cx="92" cy="62" r="5" fill="var(--il-accent)"/><circle cx="62" cy="100" r="3.6" fill="var(--il-accent)"/>
  <g fill="none" ${L} stroke-linecap="round"><path d="M56 32c-5-6 5-9 0-15"/><path d="M76 30c-5-6 5-9 0-15"/></g>`);
}
function shake(id = "shake") {
  return svg(id, "Whey shake bottle", `
  <ellipse cx="80" cy="134" rx="30" ry="5" fill="var(--il-ghost)"/>
  <g filter="url(#lift-${id})"><rect x="54" y="40" width="52" height="92" rx="16" fill="var(--il-surface)" ${L}/></g>
  <rect x="62" y="22" width="36" height="22" rx="7" fill="var(--il-fill)" ${L}/>
  <clipPath id="cl-${id}"><rect x="54" y="40" width="52" height="92" rx="16"/></clipPath>
  <g clip-path="url(#cl-${id})"><rect x="54" y="78" width="52" height="60" fill="var(--il-accent-soft)"/><rect x="54" y="78" width="52" height="0.5" fill="var(--il-line)"/></g>
  <rect x="64" y="94" width="24" height="5" rx="2.5" fill="var(--il-fill)"/><rect x="64" y="104" width="32" height="5" rx="2.5" fill="var(--il-fill)"/>
  <circle cx="92" cy="58" r="5" fill="var(--il-accent)"/>`);
}
function freezer(id = "frz") {
  return svg(id, "Freezer drawer", `
  <rect x="20" y="22" width="120" height="116" rx="16" fill="var(--il-ghost)" ${L}/>
  <g filter="url(#lift-${id})"><rect x="30" y="34" width="100" height="42" rx="10" fill="var(--il-surface)" ${L}/></g>
  <rect x="30" y="84" width="100" height="42" rx="10" fill="var(--il-surface)" ${L}/>
  <rect x="62" y="50" width="36" height="5" rx="2.5" fill="var(--il-fill)"/><rect x="48" y="59" width="64" height="5" rx="2.5" fill="var(--il-fill)"/>
  <rect x="62" y="100" width="36" height="5" rx="2.5" fill="var(--il-fill)" opacity=".7"/>
  <circle cx="44" cy="46" r="4" fill="var(--il-accent)"/>`);
}
function emptyPlan(id = "emp") {
  return svg(id, "Empty plan", `
  <rect x="26" y="26" width="108" height="108" rx="16" fill="var(--il-ghost)" ${L}/>
  <g filter="url(#lift-${id})"><rect x="36" y="42" width="88" height="30" rx="10" fill="var(--il-surface)" ${L}/></g>
  <rect x="36" y="82" width="88" height="30" rx="10" fill="none" ${L} stroke-dasharray="2.4 3"/>
  <rect x="48" y="53" width="26" height="4.6" rx="2.3" fill="var(--il-fill)"/><rect x="48" y="61" width="48" height="5.4" rx="2.7" fill="var(--il-fill)"/>
  <circle cx="80" cy="97" r="7" fill="var(--il-accent)"/><rect x="76.5" y="96.6" width="7" height="0.9" fill="#fff"/><rect x="79.55" y="93.6" width="0.9" height="7" fill="#fff"/>`);
}


const ART = { bowl, sandwich, pan, shake, emptyPlan };
export function Illus({ kind = "pan", id = "x" }) {
  return <span style={{ display: "block", width: "100%", height: "100%" }} dangerouslySetInnerHTML={{ __html: (ART[kind] || pan)(`${kind}-${id}`) }} />;
}
export function mealKind(m) {
  const n = `${m?.name || ""}`.toLowerCase();
  if (m?.slot === "Shake" || /whey|shake/.test(n)) return "shake";
  if (m?.slot === "Breakfast" || /granola|porridge|oat|yoghurt|toast/.test(n)) return "bowl";
  if (/sandwich|wrap|burger|bun|toastie|sourdough/.test(n)) return "sandwich";
  return "pan";
}

/* The day dial: the open arc fills as calories are logged. */
export function DayDial({ eaten, target, proteinEaten, proteinTarget }) {
  const f = Math.max(0, Math.min(1, eaten / (target || 1)));
  const r = 76, w = 14, cx = 100, cy = 100, a0 = Math.PI * 0.8, sweep = Math.PI * 1.4;
  const pt = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0, y0] = pt(a0), [x1, y1] = pt(a0 + sweep), [x2, y2] = pt(a0 + sweep * f);
  const left = Math.max(0, Math.round(target - eaten));
  return (
    <section className="tile ink" aria-label="Today so far" style={{ padding: 0, height: 190, position: "relative" }}>
      <svg width="200" height="170" viewBox="0 0 200 170" style={{ position: "absolute", left: 8, top: 14 }} role="img" aria-label={`${Math.round(f * 100)} percent of the day's calories`}>
        <path d={`M${x0} ${y0}A${r} ${r} 0 1 1 ${x1} ${y1}`} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth={w} strokeLinecap="round" />
        {f > 0.004 && <path d={`M${x0} ${y0}A${r} ${r} 0 ${sweep * f > Math.PI ? 1 : 0} 1 ${x2} ${y2}`} fill="none" stroke="#9C84FF" strokeWidth={w} strokeLinecap="round" />}
        <circle cx={f > 0.004 ? x2 : x0} cy={f > 0.004 ? y2 : y0} r={w / 2 + 3} fill="none" stroke="#fff" strokeWidth="3" />
      </svg>
      <div style={{ position: "absolute", left: 8, top: 14, width: 200, height: 150, display: "grid", placeItems: "center", textAlign: "center" }}>
        <div><b style={{ fontSize: 38, fontWeight: 600, letterSpacing: "-.03em", display: "block", lineHeight: 1 }}>{Math.round(eaten).toLocaleString("en-GB")}</b><span style={{ fontSize: 13, color: "#C4C6EE" }}>of {Math.round(target).toLocaleString("en-GB")} kcal</span></div>
      </div>
      <div style={{ position: "absolute", right: 20, top: 34, display: "grid", gap: 18, width: 130 }}>
        <div><div style={{ fontSize: 13, color: "#C4C6EE" }}>Left today</div><b style={{ fontSize: 24, fontWeight: 600 }}>{left.toLocaleString("en-GB")}</b></div>
        <div><div style={{ fontSize: 13, color: "#C4C6EE" }}>Protein</div><b style={{ fontSize: 24, fontWeight: 600 }}>{Math.round(proteinEaten)}<span style={{ fontSize: 14, fontWeight: 400, color: "#C4C6EE" }}> / {Math.round(proteinTarget)} g</span></b></div>
      </div>
    </section>
  );
}
