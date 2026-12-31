// What is in the kitchen, read from the pantry rows. Pure functions so the check can run them.
//
// A pantry row is real only if the food was bought. A row at quantity 0 is "Ran out" only when it
// has a purchase date (it was bought and used up). A row at 0 with no date was never bought, so it
// is not shown and the app deletes it.
const stocked = (p) => Number(p.quantity) > 0;
export const wasBought = (p) => Boolean(p.purchased_on);

export function kitchenSections(pantry = []) {
  return [
    { key: "out", label: "Ran out", items: pantry.filter((p) => !stocked(p) && wasBought(p)) },
    { key: "low", label: "Running low", items: pantry.filter((p) => p.low && stocked(p)) },
    { key: "fresh", label: "Fresh this week", items: pantry.filter((p) => !p.low && stocked(p) && p.category !== "cupboard") },
    { key: "cupboard", label: "Cupboard", items: pantry.filter((p) => !p.low && stocked(p) && p.category === "cupboard") },
  ];
}

/** Nothing in stock. The planner then assumes nothing, so the next shop is a first shop. */
export const kitchenEmpty = (pantry = []) => !pantry.some(stocked);

/** Nothing to show at all: the empty state ("Nothing in the kitchen yet. Do your first shop."). */
export const kitchenBlank = (pantry = []) => kitchenSections(pantry).every((s) => !s.items.length);

/** First shop or later shop. A first shop may reach £90 (stock-up); every later shop is held to £65. */
export function shopMode({ shopped = [], pantry = [], restart = false }) {
  const first = restart || shopped.length === 0 || kitchenEmpty(pantry);
  return { first, steady: !first };
}
