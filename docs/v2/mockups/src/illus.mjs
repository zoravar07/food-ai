// Meal illustrations in spotkit's language: 160 box, one 0.5 hairline, one soft shadow,
// placeholder-shape fills, one accent. Spotkit's twelve layouts are for feature scenes,
// so the object compositions here are new; the tokens, stroke and shadow are its own.
const L = `stroke="var(--il-line)" stroke-width="0.5"`;
const defs = (id) => `<defs>
<filter id="lift-${id}" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="0" dy="3" stdDeviation="3.4" flood-color="var(--il-shadow-c)" flood-opacity="var(--il-shadow-o)"/></filter>
<clipPath id="cp-${id}"><path d="M44 78h72a36 36 0 0 1-72 0z"/></clipPath></defs>`;
const svg = (id, label, body, extra = "") => `<svg class="il" viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}">${defs(id)}${extra}${body}</svg>`;

export function bowl(id = "bowl") {
  return svg(id, "Breakfast bowl", `
  <circle cx="80" cy="84" r="58" fill="var(--il-ghost)" ${L}/>
  <g filter="url(#lift-${id})"><path d="M36 82h88a44 44 0 0 1-88 0z" fill="var(--il-surface)" ${L}/></g>
  <path d="M44 82c2-22 20-30 36-30s34 8 36 30z" fill="var(--il-fill-soft)" ${L}/>
  <g fill="var(--il-fill)"><circle cx="62" cy="68" r="4.2"/><circle cx="78" cy="62" r="3.4"/><circle cx="92" cy="69" r="4.6"/><circle cx="104" cy="75" r="3"/><circle cx="70" cy="76" r="3"/><circle cx="86" cy="76" r="2.6"/></g>
  <circle cx="97" cy="60" r="5.4" fill="var(--il-accent)"/>
  <rect x="104" y="30" width="7" height="46" rx="3.5" transform="rotate(28 107 53)" fill="var(--il-surface)" ${L}/>
  <rect x="52" y="104" width="40" height="5" rx="2.5" fill="var(--il-fill)"/>`);
}
export function sandwich(id = "sand") {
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
export function pan(id = "pan") {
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
export function shake(id = "shake") {
  return svg(id, "Whey shake bottle", `
  <ellipse cx="80" cy="134" rx="30" ry="5" fill="var(--il-ghost)"/>
  <g filter="url(#lift-${id})"><rect x="54" y="40" width="52" height="92" rx="16" fill="var(--il-surface)" ${L}/></g>
  <rect x="62" y="22" width="36" height="22" rx="7" fill="var(--il-fill)" ${L}/>
  <clipPath id="cl-${id}"><rect x="54" y="40" width="52" height="92" rx="16"/></clipPath>
  <g clip-path="url(#cl-${id})"><rect x="54" y="78" width="52" height="60" fill="var(--il-accent-soft)"/><rect x="54" y="78" width="52" height="0.5" fill="var(--il-line)"/></g>
  <rect x="64" y="94" width="24" height="5" rx="2.5" fill="var(--il-fill)"/><rect x="64" y="104" width="32" height="5" rx="2.5" fill="var(--il-fill)"/>
  <circle cx="92" cy="58" r="5" fill="var(--il-accent)"/>`);
}
export function freezer(id = "frz") {
  return svg(id, "Freezer drawer", `
  <rect x="20" y="22" width="120" height="116" rx="16" fill="var(--il-ghost)" ${L}/>
  <g filter="url(#lift-${id})"><rect x="30" y="34" width="100" height="42" rx="10" fill="var(--il-surface)" ${L}/></g>
  <rect x="30" y="84" width="100" height="42" rx="10" fill="var(--il-surface)" ${L}/>
  <rect x="62" y="50" width="36" height="5" rx="2.5" fill="var(--il-fill)"/><rect x="48" y="59" width="64" height="5" rx="2.5" fill="var(--il-fill)"/>
  <rect x="62" y="100" width="36" height="5" rx="2.5" fill="var(--il-fill)" opacity=".7"/>
  <circle cx="44" cy="46" r="4" fill="var(--il-accent)"/>`);
}
export function emptyPlan(id = "emp") {
  return svg(id, "Empty plan", `
  <rect x="26" y="26" width="108" height="108" rx="16" fill="var(--il-ghost)" ${L}/>
  <g filter="url(#lift-${id})"><rect x="36" y="42" width="88" height="30" rx="10" fill="var(--il-surface)" ${L}/></g>
  <rect x="36" y="82" width="88" height="30" rx="10" fill="none" ${L} stroke-dasharray="2.4 3"/>
  <rect x="48" y="53" width="26" height="4.6" rx="2.3" fill="var(--il-fill)"/><rect x="48" y="61" width="48" height="5.4" rx="2.7" fill="var(--il-fill)"/>
  <circle cx="80" cy="97" r="7" fill="var(--il-accent)"/><rect x="76.5" y="96.6" width="7" height="0.9" fill="#fff"/><rect x="79.55" y="93.6" width="0.9" height="7" fill="#fff"/>`);
}
export const byKind = { bowl, sandwich, pan, shake };
