// The first shop carries the cupboard stock-up, so its till is allowed above the weekly cap, but not without
// limit. Past the ceiling, the stock-up items that add most to the till (over their share of this week) are
// left out of the plan and wait for the second shop. Leaving one out means no meal this week uses it, so the
// list still matches the meals exactly.
import { generateWeek, mergeBlocked, excludeIngredients, ruleBreakTotal } from "./mealPlanner.js";
import { buildGroceryList } from "./groceryListGenerator.js";

export const FIRST_SHOP_TILL_MAX = 90;


export function generateFirstShop(targets, budgetCap, attempts, options = {}, ceiling = FIRST_SHOP_TILL_MAX, rounds = 14) {
  const base = options.blocked || {};
  const pushed = [];
  let best = null;
  // How bad a week is: the till over the ceiling counts most, then the weekly cap, then agreed rules.
  const bad = (plan, list) => Math.max(0, list.estimatedTotal - ceiling) * 100 + Math.max(0, list.weeklyCost - budgetCap) * 50 + ruleBreakTotal(plan, options.pins) * 20;
  for (let r = 0; r < rounds; r++) {
    const blocked = pushed.length ? mergeBlocked(base, excludeIngredients(pushed)) : base;
    const plan = generateWeek(targets, budgetCap, attempts, { ...options, blocked });
    const list = buildGroceryList(plan, options.leftovers || {});
    const score = bad(plan, list);
    if (!best || score < best.score) best = { plan, till: list.estimatedTotal, pushed: [...pushed], list, score };
    if (list.estimatedTotal <= ceiling && list.weeklyCost <= budgetCap && ruleBreakTotal(plan, options.pins) === 0) break;   // till under the ceiling, cap held, every rule kept: stop searching
    // Only a too-high till or a broken cap is fixed by leaving things out. A week that merely broke a rule gets
    // another roll with the same items, because taking items out makes repeats more likely, not less.
    const over = list.estimatedTotal - ceiling;
    if (over > 0 || list.weeklyCost > budgetCap) {
      // Leave out the stock-up items that save most at the till per meal they would take away.
      const cands = list.items
        .filter((i) => i.longLife && !pushed.includes(i.id))
        .sort((a, b) => (b.estCost - b.weeklyCost) / Math.max(1, (b.usedIn || []).length) - (a.estCost - a.weeklyCost) / Math.max(1, (a.usedIn || []).length));
      if (!cands.length) break;
      // One at a time normally, two when well over: every item left out shrinks the pool of meals, so go gently.
      cands.slice(0, over > 8 ? 2 : 1).forEach((i) => pushed.push(i.id));
    }
  }
  best.plan.pushed = best.pushed;   // ingredient ids left for the second shop
  best.plan.till = best.till;
  return best.plan;
}
