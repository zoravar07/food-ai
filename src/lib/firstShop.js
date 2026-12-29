// The first shop carries the cupboard stock-up, so its till is allowed above the weekly cap, but not without
// limit. Past the ceiling, the stock-up items that add most to the till (over their share of this week) are
// left out of the plan and wait for the second shop. Leaving one out means no meal this week uses it, so the
// list still matches the meals exactly.
import { generateWeek, mergeBlocked, excludeIngredients } from "./mealPlanner.js";
import { buildGroceryList } from "./groceryListGenerator.js";

export const FIRST_SHOP_TILL_MAX = 90;

export function generateFirstShop(targets, budgetCap, attempts, options = {}, ceiling = FIRST_SHOP_TILL_MAX, rounds = 12) {
  const base = options.blocked || {};
  const pushed = [];
  let best = null;
  for (let r = 0; r < rounds; r++) {
    const blocked = pushed.length ? mergeBlocked(base, excludeIngredients(pushed)) : base;
    const plan = generateWeek(targets, budgetCap, attempts, { ...options, blocked });
    const list = buildGroceryList(plan, options.leftovers || {});
    if (!best || list.estimatedTotal < best.till) best = { plan, till: list.estimatedTotal, pushed: [...pushed], list };
    if (list.estimatedTotal <= ceiling) { best = { plan, till: list.estimatedTotal, pushed: [...pushed], list }; break; }
    const next = list.items
      .filter((i) => i.longLife && !pushed.includes(i.id))
      .sort((a, b) => (b.estCost - b.weeklyCost) - (a.estCost - a.weeklyCost))[0];
    if (!next) break;
    pushed.push(next.id);
  }
  best.plan.pushed = best.pushed;   // ingredient ids left for the second shop
  best.plan.till = best.till;
  return best.plan;
}
