// The first shop carries the cupboard stock-up, so its till may sit above the weekly cap: aim for about £90,
// never past £95. The planner prices the shop as it builds the week (see buildWeek), so the till is known
// when the plan is done. Only if a week still lands over the hard cap, which a build with no valid cheaper
// swap can do, are stock-up items left for the second shop, as before.
import { generateWeek, mergeBlocked, excludeIngredients, FIRST_SHOP_AIM, FIRST_SHOP_HARD } from "./mealPlanner.js";
import { buildGroceryList } from "./groceryListGenerator.js";

export const FIRST_SHOP_TILL_MAX = FIRST_SHOP_HARD;

export function generateFirstShop(targets, budgetCap, attempts, options = {}, ceiling = FIRST_SHOP_HARD) {
  const base = options.blocked || {};
  const pushed = [];
  let plan = null, list = null;
  for (let r = 0; r < 4; r++) {
    const blocked = pushed.length ? mergeBlocked(base, excludeIngredients(pushed)) : base;
    plan = generateWeek(targets, budgetCap, attempts, { ...options, blocked, firstShopAim: FIRST_SHOP_AIM });
    list = buildGroceryList(plan, options.leftovers || {});
    if (list.estimatedTotal <= ceiling) break;
    const cands = list.items.filter((i) => i.longLife && !pushed.includes(i.id))
      .sort((a, b) => (b.estCost - b.weeklyCost) / Math.max(1, (b.usedIn || []).length) - (a.estCost - a.weeklyCost) / Math.max(1, (a.usedIn || []).length));
    if (!cands.length) break;
    pushed.push(cands[0].id);
  }
  plan.pushed = pushed;   // ingredient ids left for the second shop
  plan.till = list.estimatedTotal;
  return plan;
}
