// src/lib/shopLog.js
// Shop records: one row in grocery_shops each time Delivered is tapped. The table has no column for the
// kind of shop, so `items` holds { kind, lines } for new rows. Older rows hold a plain array of items;
// both read the same way here.

export const SHOP_KINDS = { first: "First shop", restart: "Big restart", normal: "Normal shop" };

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** What goes into `items` for one Delivered tap. Prices are the till estimate, whole packs. */
export function shopRecord(kind, picked) {
  return {
    kind: SHOP_KINDS[kind] ? kind : "normal",
    lines: picked.map((i) => ({ id: i.id, name: i.name, qty: i.display || "", packs: i.packs ?? null, price: r2(i.estCost) })),
  };
}

export const shopKind = (row) => (row?.items && !Array.isArray(row.items) && SHOP_KINDS[row.items.kind] ? row.items.kind : "normal");

export function shopLines(row) {
  const raw = Array.isArray(row?.items) ? row.items : row?.items?.lines || [];
  return raw.map((i) => ({
    id: i.id, name: i.name || i.id || "Item",
    qty: i.qty || i.display || (i.toBuy ? `${i.toBuy}${i.unit || ""}` : ""),
    price: r2(i.price ?? i.estCost),
  }));
}

/** The figure that counts: what was typed in from the receipt, else the estimate. */
export const shopSpend = (row) => r2(row?.actual_total ?? row?.estimated_total);
export const hasActual = (row) => row?.actual_total != null && row.actual_total !== "";

const day = (row) => String(row.shop_date).slice(0, 10);

/** Rows newest first, grouped by month with a total each: [{ month: "2026-12", total, shops: [...] }]. */
export function byMonth(rows) {
  const sorted = [...rows].sort((a, b) => day(b).localeCompare(day(a)) || String(b.created_at || "").localeCompare(String(a.created_at || "")));
  const out = [];
  for (const r of sorted) {
    const m = day(r).slice(0, 7);
    let g = out[out.length - 1];
    if (!g || g.month !== m) { g = { month: m, total: 0, shops: [] }; out.push(g); }
    g.shops.push(r); g.total = r2(g.total + shopSpend(r));
  }
  return out;
}

export const monthTotal = (rows, month) => r2(rows.filter((r) => day(r).slice(0, 7) === month).reduce((t, r) => t + shopSpend(r), 0));
