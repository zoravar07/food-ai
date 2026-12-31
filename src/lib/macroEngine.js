// macroEngine.js
// Computes daily calorie & macro targets from the user's stats and goal.
// This replaces the hard-coded "2475 kcal / 180g protein" numbers used in the preview —
// in the real app these are DERIVED, and recalculate if stats change.

/**
 * @param {Object} profile
 * @param {number} profile.age
 * @param {number} profile.heightCm
 * @param {number} profile.weightKg
 * @param {"male"|"female"} profile.sex
 * @param {number} profile.trainingDaysPerWeek
 * @param {"maintain"|"mild_cut"|"cut"|"recomp"} profile.goal
 */
/** Daily protein target in grams. Fixed, not per kg. */
export const PROTEIN_TARGET_G = 170;

export function calculateTargets(profile) {
  // Accept both the stored profile (snake_case) and the legacy shape.
  const age = profile.age;
  const heightCm = profile.heightCm ?? profile.height_cm;
  const weightKg = profile.weightKg ?? profile.weight_kg;
  const sex = profile.sex;
  const trainingDaysPerWeek = profile.trainingDaysPerWeek ?? profile.training_days;
  const goal = profile.goal;

  // Mifflin-St Jeor BMR
  const bmr =
    sex === "male"
      ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;

  // Activity multiplier scales with training frequency (student lifestyle assumed moderately active on non-gym days)
  const activityMultiplier = trainingDaysPerWeek >= 5 ? 1.55 : trainingDaysPerWeek >= 3 ? 1.45 : 1.35;
  const maintenance = bmr * activityMultiplier;

  // Negative is a surplus. Bulks are modest: he is already lean and wants it to stay that way.
  const deficitPct = { maintain: 0, recomp: 0.08, mild_cut: 0.12, cut: 0.2, lean_bulk: -0.07, bulk: -0.12 }[goal] ?? 0.1;
  const targetKcal = Math.round(maintenance * (1 - deficitPct));

  // Protein: a fixed 170 g a day, set by the owner (Dec 2026). It was 2.4 g/kg, which came to 174 g at 72.5 kg.
  const proteinG = PROTEIN_TARGET_G;
  const proteinKcal = proteinG * 4;

  // Fat: ~27% of total calories (hormonal health floor)
  const fatKcal = Math.round(targetKcal * 0.27);
  const fatG = Math.round(fatKcal / 9);

  // Carbs: remainder
  const carbKcal = targetKcal - proteinKcal - fatKcal;
  const carbG = Math.round(carbKcal / 4);

  return {
    maintenanceKcal: Math.round(maintenance),
    targetKcal,
    protein: proteinG,
    fat: fatG,
    carbs: carbG,
    fiber: 32, // general target, g/day
    potassium: 4200, // mg/day, upper-normal range for a "debloat" emphasis
    sodium: 2200, // mg/day, moderate — not aggressively low since he trains and sweats
  };
}

// Example: 19M, 185cm, 72.5kg, trains 5x/week, mild recomp-style cut
// Estimate the full micro/macro picture for a day's meals.
export function analyseDay(meals, allIngredients) {
  let kcal = 0, protein = 0, carbs = 0, fat = 0, fibre = 0, potassium = 0, sodium = 0;
  meals.forEach((m) => {
    (m.items || []).forEach(([id, qty]) => {
      const ing = allIngredients.find((x) => x.id === id);
      if (!ing) return;
      const perUnit = ing.unit === "each" || ing.unit === "scoop";
      const f = perUnit ? qty : qty / 100;
      // Everything except kcal/protein is per 100g, so a counted item needs its
      // weight: 4 eggs used to log 40g of fat (10g per 100g × 4) instead of ~22g.
      const g = perUnit ? (qty * (ing.gPerUnit ?? 100)) / 100 : f;
      kcal += (perUnit ? (ing.kcalPerUnit ?? ing.kcal) : ing.kcal) * f;
      protein += (perUnit ? (ing.proteinPerUnit ?? ing.protein) : ing.protein) * f;
      carbs += (ing.carbs || 0) * g;
      fat += (ing.fat || 0) * g;
      fibre += (ing.fibre || 0) * g;
      potassium += (ing.potassium || 0) * g;
      sodium += (ing.sodium || 0) * g;
    });
  });
  return {
    kcal: Math.round(kcal), protein: Math.round(protein), carbs: Math.round(carbs),
    fat: Math.round(fat), fibre: Math.round(fibre),
    potassium: Math.round(potassium), sodium: Math.round(sodium),
  };
}

export const sampleProfile = {
  age: 19,
  heightCm: 185,
  weightKg: 72.5,
  sex: "male",
  trainingDaysPerWeek: 5,
  goal: "mild_cut",
};


export const GOALS = [
  ["maintain", "Maintain"],
  ["recomp", "Recomp (slow)"],
  ["mild_cut", "Lean down (gentle)"],
  ["cut", "Cut (aggressive)"],
  ["lean_bulk", "Lean bulk (gentle)"],
  ["bulk", "Bulk"],
];

/**
 * Manual targets. He can pin calories and/or protein; whatever he leaves
 * unpinned stays automatic. Fat stays at 27% of calories and carbs are the
 * remainder, exactly as in calculateTargets, so the four always add up.
 */
export function withOverrides(targets, ov = {}) {
  const kcal = Number(ov.kcal) > 0 ? Math.round(Number(ov.kcal)) : targets.targetKcal;
  const protein = Number(ov.protein) > 0 ? Math.round(Number(ov.protein)) : targets.protein;
  if (kcal === targets.targetKcal && protein === targets.protein) return targets;
  const fat = Math.round((kcal * 0.27) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { ...targets, targetKcal: kcal, protein, fat, carbs };
}

/** The one place targets are worked out: stats and goal, then any manual pins. */
export function targetsFor(profile, ov = {}) {
  return withOverrides(calculateTargets(profile), ov);
}
