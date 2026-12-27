// Real data shapes from the app: meals, targets, packs, home stock.
export const today = { dow: "Sunday", date: "27 December", week: "Week 1" };
export const targets = { kcal: 2554, protein: 174, carbs: 292, fat: 77, fibre: 32 };
export const eaten = { kcal: 824, protein: 39, carbs: 92, fat: 31 };
export const meals = [
  { slot: "Breakfast", time: "08:00", name: "Peanut butter sourdough & yoghurt", short: "PB sourdough & yoghurt", mins: 4, kcal: 824, protein: 39, kind: "bowl", done: true },
  { slot: "Lunch", time: "12:30", name: "Peri-peri chicken & guacamole sourdough sandwich", short: "Peri-peri chicken sandwich", mins: 12, kcal: 846, protein: 62, kind: "sandwich" },
  { slot: "Dinner", time: "18:30", name: "Gochujang chicken stew with rice", short: "Gochujang chicken stew", mins: 22, kcal: 818, protein: 74, kind: "pan" },
  { slot: "Shake", time: "21:00", name: "Whey shake", short: "Whey shake", mins: 1, kcal: 120, protein: 24, kind: "shake" },
];
export const recipe = {
  name: meals[1].name, mins: 12, kcal: 846, protein: 62, carbs: 78, fat: 29,
  ingredients: [
    ["Sourdough, Jason’s", "2 slices"],
    ["Cooked chicken breast", "1 fillet, 120 g"],
    ["Peri-peri sauce", "2 tbsp"],
    ["Guacamole", "3 tbsp"],
    ["Greek yoghurt 10%", "2 tbsp"],
    ["Frozen peppers", "a handful"],
  ],
  steps: [
    { t: "Slice the chicken into strips and toss with the peri-peri sauce.", hob: null },
    { t: "Fry the strips and the peppers for 5 minutes, turning once.", hob: "Pan on 6 of 9" },
    { t: "Toast the sourdough while the chicken rests.", hob: null },
    { t: "Spread guacamole and yoghurt, pile on the chicken and peppers, close.", hob: null },
  ],
};
export const shop = {
  weekly: "£67.45", till: "£78.43", got: 17, total: 31,
  aisles: [
    { name: "Chilled", items: [
      ["Chicken breast fillets", "1.1 kg", "£7.60", true],
      ["Greek yoghurt 10%", "1 kg", "£2.80", true],
      ["Guacamole", "2 x 150 g", "£3.50", false],
      ["Semi-skimmed milk", "2 L", "£1.55", false],
    ]},
    { name: "Frozen", items: [
      ["Mixed peppers", "650 g", "£1.80", true],
      ["Gochujang paste", "1 jar", "£2.60", false],
    ]},
    { name: "Bakery", items: [
      ["Jason’s sourdough", "1 loaf", "£3.80", false],
      ["Brioche burger buns", "4 pack", "£1.70", true],
    ]},
    { name: "Cupboard", items: [
      ["Jasmine rice pouches", "6 x 250 g", "£5.40", false],
      ["Pip & Nut peanut butter", "1 kg", "£6.50", true],
    ]},
  ],
};
export const home = {
  left: 29, carbPackets: 12, window: "11 Jan to 31 Mar",
  mains: [["Butter chicken", 10, 380, 20], ["Palak paneer", 8, 380, 20], ["Butter paneer", 6, 380, 20]],
  daals: [["Kaali daal", 5, 230, 11]],
  carbs: [["Parathas", 12, 420, 9]],
};
export const goals = {
  goal: "Recomp", goals: ["Maintain", "Recomp", "Lean down", "Cut", "Lean bulk", "Bulk"],
  weight: "72.5", training: 5, budget: "68", cook: 30,
  out: [["Saturday dinner", true], ["Wednesday lunch", true], ["Friday dinner", false]],
};
