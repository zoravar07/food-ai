// Concentric progress rings. Each ring: [fraction 0..1, radius, stroke width, colour var]
export function rings(specs, size = 132, trackVar = "var(--track)") {
  const c = size / 2;
  const parts = specs.map(([f, r, w, col], i) => {
    const len = 2 * Math.PI * r;
    const dash = Math.max(0.001, Math.min(1, f)) * len;
    return `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${trackVar}" stroke-width="${w}"/>
<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${dash.toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 ${c} ${c})"/>`;
  }).join("");
  return `<svg class="rings" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Progress rings">${parts}</svg>`;
}
export const fmt = (n) => n.toLocaleString("en-GB");
