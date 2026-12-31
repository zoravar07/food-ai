// The ingredient decisions, in one place. Nothing here may reach a meal, the ingredient list, a
// product name or the shop list. The meal templates, the catalogue and scripts/rules-check.mjs all
// read this file, so a banned item cannot come back by another door.
//
//  - rice: jasmine or sticky only (no basmati)
//  - buns: seeded (no brioche)
//  - no tins, except coconut milk (so no tinned chickpeas, beans, tomatoes)
//  - no lemon juice
export const BANNED = [
  { why: "basmati rice (jasmine or sticky only)", test: /basmati/i },
  { why: "brioche buns", test: /brioche/i },
  { why: "tinned food (coconut milk is the only tin)", test: /tinned|\btin of\b|chickpea/i, except: /coconut/i },
  { why: "lemon juice", test: /lemon/i },
];
export const BANNED_IDS = new Set(["lemon_juice", "chickpeas", "kidney_beans", "baked_beans", "tinned_tomatoes", "tuna_tin"]);

/** Why `id` / `name` is not allowed, or null. */
export function bannedReason(id = "", name = "") {
  if (BANNED_IDS.has(id)) return `${id} is banned`;
  const text = `${id} ${name}`;
  for (const b of BANNED) if (b.test.test(text) && !(b.except && b.except.test(text))) return b.why;
  return null;
}
