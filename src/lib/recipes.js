// Detailed recipes — written so you can actually follow them without guessing.

// Hob settings for his 1-9 induction hob. These are estimates, not measured
// on his hob: induction ranges differ by make and pan. A step writes {key}
// where a setting goes, and the recipe page shows the number with a button to
// correct it. A correction is stored per technique, so fixing "browning mince"
// once fixes it in every recipe that browns mince.
import { generateAll } from "./engine/generate.js";
import { EXTRA_HOB } from "./engine/patterns.js";

export const HOB = {
  boil: { label: "Bringing pasta water to the boil", level: 9 },
  pasta: { label: "Keeping pasta at a rolling boil", level: 7 },
  stirfry: { label: "Stir-frying rice", level: 9 },
  mince: { label: "Browning mince", level: 8 },
  strips: { label: "Frying chicken strips or cubes", level: 7 },
  fillet: { label: "Frying a whole or butterflied chicken breast", level: 6 },
  burger: { label: "Frying burgers", level: 6 },
  spinach: { label: "Cooking the water out of frozen spinach", level: 6 },
  eggs_fry: { label: "Frying eggs", level: 5 },
  bun: { label: "Toasting a bun in the pan", level: 5 },
  naan: { label: "Warming naan in a dry pan", level: 5 },
  noodles: { label: "Stir-frying wok noodles", level: 8 },
  gnocchi: { label: "Pan-crisping gnocchi", level: 6 },
  salmon: { label: "Frying salmon skin-side down", level: 6 },
  prawns: { label: "Searing prawns", level: 8 },
  simmer: { label: "Simmering a sauce", level: 3 },
  eggs_soft: { label: "Soft scrambled eggs", level: 3 },
};

export const recipes = {
  greek_bowl: {
    blurb: "Thirty seconds of effort, 40g of protein. The oats stirred in make it filling enough to actually last until lunch.",
    steps: [
      "Spoon the yoghurt into a bowl — about two thirds full, leaving room to mix.",
      "Stir the oats straight in. Leave 2 minutes and they soften into it — skip this and it just tastes like plain yoghurt.",
      "Pile the berries on top. Frozen ones: microwave 30 seconds first, then tip the juice in too — it sweetens the whole bowl.",
      "Add a spoon of peanut butter and a drizzle of honey if you want it sweeter.",
    ],
    tip: "Make it the night before if mornings are tight — it's better after sitting, the oats go creamy.",
  },
  yoghurt_parfait: {
    blurb: "Same idea as the berry bowl but with banana — cheaper and more filling.",
    steps: [
      "Layer half the yoghurt in a bowl or glass.",
      "Add half the oats and half the sliced banana.",
      "Repeat with the rest, so you get layers rather than a mush.",
      "Finish with peanut butter and cinnamon.",
    ],
    tip: "Riper bananas are sweeter, so you won't need honey.",
  },
  protein_smoothie: {
    blurb: "Drink it on the way out the door. Oats make it a proper meal, not just a drink.",
    steps: [
      "Milk into the blender first. This matters — dry stuff on the bottom jams the blades.",
      "Add banana, oats, yoghurt and peanut butter.",
      "Blend 45 seconds. Stop when you can't see oat flecks; under-blending leaves it gritty.",
      "If it's too thick, add a splash more milk. Too thin, add more oats or half a frozen banana.",
    ],
    tip: "Freeze peeled bananas when they go spotty — makes the smoothie cold and thick without watery ice.",
  },
  berry_smoothie: {
    blurb: "Frozen strawberries make it thick and cold with no ice.",
    steps: [
      "Milk in first, then the frozen strawberries, yoghurt and peanut butter.",
      "Blend 45 seconds.",
      "Too thick, splash more milk.",
    ],
    tip: "Milk first or the frozen fruit jams the blades.",
  },
  scrambled_eggs: {
    blurb: "Proper scrambled eggs take three minutes and are miles better than the rubbery version.",
    steps: [
      "Crack the eggs into a bowl. Beat with a fork for about 15 seconds until the yolks and whites are fully combined and slightly frothy. Salt and pepper now.",
      "Put the toast on now — everything finishes at the same time.",
      "Butter in the pan on MEDIUM-LOW — about 3 out of 10 on the dial. Low heat is the whole secret; it should melt gently, not sizzle or brown.",
      "Pour the eggs in. Leave 20 seconds untouched, then push slowly from the edges to the middle. Repeat every 15 seconds or so — slow and lazy, not frantic stirring.",
      "Take them off while they still look slightly wet and glossy — around 2-3 minutes total. They carry on cooking in the hot pan, so if they look perfect in the pan they'll be dry on the plate.",
      "Grate cheese over, pile onto the toast.",
    ],
    tip: "High heat makes eggs squeaky and dry. If they're cooking fast, the pan's too hot.",
  },
  fried_eggs_avo: {
    blurb: "Crispy-edged fried eggs with proper smashed avocado.",
    steps: [
      "Toast the sourdough.",
      "Halve the avocado, scoop into a bowl, mash roughly with a fork. Add lime, salt and chilli flakes.",
      "Oil in a pan on medium-high, about 7 out of 10. Give it a minute, then crack the eggs in — they should sizzle immediately. No sizzle means the pan is too cold and they'll go rubbery.",
      "Fry 2-3 minutes. Tilt the pan and spoon the hot oil over the whites repeatedly — that sets the tops without flipping, so the yolks stay runny. Done when the whites are opaque and the edges are lacy and brown.",
      "Spread the avocado on the toast, slide the eggs on top, more chilli and salt.",
    ],
    tip: "Leave the avocado stone in any leftover mash and press cling film onto the surface — slows the browning.",
  },
  omelette: {
    blurb: "One pan, nine minutes, 40g protein.",
    steps: [
      "Beat the eggs with a splash of milk, salt and pepper.",
      "Wilt the spinach in a hot pan for 30 seconds, then tip it out.",
      "Turn the heat to medium, add butter, pour in the eggs.",
      "As the edges set, push them into the middle and tilt the pan so the runny egg fills the gap.",
      "When it's nearly set, add spinach and cheese to one half, fold over, slide out.",
      "Serve with toast.",
    ],
    tip: "Don't stir it like scrambled eggs — you want it to set as a sheet.",
  },
  shawarma_bowl: {
    blurb: "The spice mix does all the work. Charred edges are the point.",
    steps: [
      "Toss the thighs with cumin, paprika, garlic powder, salt and a good squeeze of lime. 10 minutes sitting is enough to make a difference; longer is better if you have it.",
      "Get the rice on.",
      "Get the pan properly hot — 8 out of 10, a drop of water should skitter. Lay the thighs in and LEAVE them 5-6 minutes. Every time you move them you reset the browning.",
      "Flip once, another 5 minutes. Done when the thickest part is white all the way through with no pink, and the edges have gone properly dark.",
      "Rest 2 minutes, slice.",
      "Build: rice, chicken, tomatoes, a big spoon of yoghurt, more lime.",
    ],
    tip: "Thighs are forgiving — an extra minute won't dry them out like breast would.",
  },
  teriyaki_chicken_bowl: {
    blurb: "One sachet, no bottle left in the cupboard. Fifteen minutes.",
    steps: [
      "Slice the chicken into strips. Pan on {strips}, spray of oil, chicken in for 5 to 6 minutes, turning once.",
      "Broccoli and the edamame in a covered bowl with a splash of water, 4 minutes in the microwave. Then the rice pouch, 2 minutes.",
      "Tear the teriyaki sachet into the chicken pan for the last minute and turn until glossy. Serve over the rice with the greens.",
    ],
    tip: "The sachet is salty-sweet already, so no extra soy.",
  },
  hoisin_beef_noodles: {
    blurb: "Mince, a hoisin sachet and a wok noodle pouch. One pan.",
    steps: [
      "Pan on {mince}, mince in, break it up and fry 5 to 6 minutes until browned.",
      "Broccoli into the pan with a splash of water, lid on, 3 minutes.",
      "Noodle pouch in, loosened with your fingers, then the hoisin sachet and the soy. Toss on {noodles} for 2 minutes until it clings.",
    ],
    tip: "Break the noodles apart before they go in or they stay in a lump.",
  },
  teriyaki_salmon_rice: {
    blurb: "The whole pack of salmon, glazed. Eat it the day you shop or freeze it.",
    steps: [
      "Pat the salmon dry. Pan on {salmon}, skin side down, 4 minutes without moving it, then flip for 2.",
      "Broccoli in a covered bowl with a splash of water, 4 minutes in the microwave. Rice pouch, 2 minutes.",
      "Tip the teriyaki sachet and the mirin into the pan, spoon it over the salmon for a minute. Serve with the rice and broccoli.",
    ],
    tip: "Skin side down first, and leave it alone. That is what makes the skin crisp.",
  },
  veg_egg_fried_rice: {
    blurb: "Three eggs, a rice pouch and whatever greens are in the freezer. Ten minutes.",
    steps: [
      "Broccoli and edamame in a covered bowl with a splash of water, 3 minutes in the microwave.",
      "Pan on {stirfry}, spray of oil. Beat the eggs, pour in and scramble for a minute until just set.",
      "Rice pouch in (squeeze it loose first), the greens, then the soy and sesame oil. Toss for 2 minutes until it steams.",
    ],
    tip: "Break the rice up in the bag before it goes in, and it fries instead of clumping.",
  },
  simple_egg_rice: {
    blurb: "The cheap fallback: eggs and a rice pouch, five minutes.",
    steps: [
      "Pan on {stirfry}, spray of oil. Eggs in and scramble for a minute.",
      "Rice pouch in, loosened by hand, then the soy sauce. Toss for 2 minutes until it steams.",
    ],
    tip: "Break the rice up in the bag first and it fries instead of clumping.",
  },
  simple_eggs_toast: {
    blurb: "Eggs on toast. Nothing to buy that is not already in the kitchen.",
    steps: [
      "Sourdough in the toaster.",
      "Pan on {eggs_soft}, a spray of oil. Eggs in, stir slowly for 2 minutes until just set.",
      "Pile onto the toast.",
    ],
    tip: "Take the pan off the heat while the eggs still look slightly wet. They finish cooking on the plate.",
  },
  simple_pasta: {
    blurb: "Pasta and sauce, made from what is left in the cupboard.",
    steps: [
      "Pan of water on {boil}. Pasta in once it is bubbling, then turn to {pasta}. 10 to 11 minutes.",
      "Sauce and the spinach into a pan on {simmer} for 3 minutes. Drain the pasta, toss it through.",
    ],
    tip: "Keep a cup of the pasta water. A splash loosens a thick sauce.",
  },
  simple_noodles: {
    blurb: "Wok noodles with soy and sesame. Two minutes of work.",
    steps: [
      "Edamame and broccoli in a covered bowl with a splash of water, 4 minutes in the microwave.",
      "Pan on {noodles}, spray of oil. Noodle pouch in, loosened by hand, then the greens.",
      "Soy sauce and the sesame oil. Toss for 2 minutes.",
    ],
    tip: "Soy goes in last so the noodles stay glossy rather than soggy.",
  },
  egg_noodles: {
    blurb: "Eggs and a wok noodle pouch. Cheap, quick, and 20g of protein from the eggs alone.",
    steps: [
      "Broccoli and spinach in a covered bowl with a splash of water, 3 minutes in the microwave.",
      "Pan on {noodles}, spray of oil. Eggs in, scramble for a minute.",
      "Noodle pouch in, loosened by hand, then the greens, the soy and the sesame oil. Toss for 2 minutes.",
    ],
    tip: "Soy goes in last so the noodles stay glossy rather than soggy.",
  },
  soy_sesame_bowl: {
    blurb: "Savoury, not sweet, and on the table in fifteen.",
    steps: [
      "Slice the chicken breast into strips so it cooks fast and evenly.",
      "Pan on {strips} for a minute, spray of oil, chicken in. 5 to 6 minutes, turning once, until golden.",
      "Broccoli and the edamame in a covered bowl with a splash of water, 4 minutes in the microwave. Then the rice pouch, 2 minutes.",
      "Soy sauce and the sesame oil into the chicken pan for the last 30 seconds, toss. Serve over the rice with the greens.",
    ],
    tip: "Soy goes in at the end. Early and it goes bitter in the hot pan.",
  },
  chicken_wrap: {
    blurb: "Fast, portable, big.",
    steps: [
      "Season the thighs with paprika, garlic powder, salt. Fry 5-6 minutes each side.",
      "Mix yoghurt with grated garlic, lime and salt.",
      "Warm the tortillas 30 seconds a side in a dry pan — makes them fold without cracking.",
      "Slice chicken, load with avocado, cucumber and the sauce.",
      "Fold the bottom up first, then the sides, so it doesn't fall apart.",
    ],
    tip: "Don't overfill or you'll be eating it with a fork.",
  },
  quesadilla: {
    blurb: "Crisp outside, molten middle.",
    steps: [
      "Cook and slice the chicken, season well.",
      "Dry pan on medium. Lay one tortilla down.",
      "Scatter half the cheese, then chicken and peppers, then the rest of the cheese — cheese on both sides glues it shut.",
      "Top with the second tortilla, press down with a spatula.",
      "2-3 minutes a side until golden and the cheese has melted.",
      "Slide out, wait a minute, then cut into wedges.",
    ],
    tip: "Cutting it straight away makes the filling slide out. Give it a minute.",
  },
  egg_fried_rice: {
    blurb: "Microwave rice is better for this than fresh: it's already dry.",
    steps: [
      "Squeeze the rice pouch to break it up. Don't microwave it.",
      "Pan on {strips} for a minute. Sliced chicken in, 5 minutes until golden, then push it to one side.",
      "Crack the eggs into the empty side and scramble for a minute, then mix through.",
      "Broccoli, edamame and spinach straight in, 2 minutes.",
      "Turn it up to {stirfry}. Rice in and stir-fry 3 minutes, keeping it moving. Soy sauce if you have it.",
    ],
    tip: "Highest heat the whole way. Low heat steams it and it goes claggy.",
  },
  mince_pasta: {
    blurb: "A quick ragu from a jar, better than it has any right to be.",
    steps: [
      "Kettle on. Boiled water into a pan on {boil} with a good pinch of salt. Once it's bubbling, pasta in and down to {pasta} for the time on the bag (rigatoni is usually 11 to 12 minutes).",
      "Second pan on {mince} for a minute. Mince in, leave it 2 minutes to catch before stirring, about 5 minutes in all.",
      "Jar of sauce in, down to {simmer}, 10 minutes while the pasta cooks.",
      "Frozen spinach into the sauce for the last 3 minutes.",
      "Save a mug of pasta water, drain, and toss the pasta through the sauce with a splash of it.",
    ],
    tip: "The starchy pasta water is what makes a jar sauce cling instead of sliding off.",
  },
  loaded_potato: {
    blurb: "Cheap, huge, and hits the macros without much effort.",
    steps: [
      "Prick the sweet potato all over with a fork — skipping this can make it burst. Microwave 8 minutes, then 10 minutes in a hot oven or air fryer at 200C to crisp the skin up.",
      "Brown the mince with cumin, paprika and garlic.",
      "Split the potato, fluff the inside with a fork.",
      "Load with mince, grate cheese over so it melts, then a spoon of yoghurt.",
    ],
    tip: "Microwave-only works but the skin stays soft. The oven finish is worth the ten minutes.",
  },
  salmon_greens_rice: {
    blurb: "Crispy skin is the whole point, and it's easier than people think.",
    steps: [
      "Rice on first.",
      "Pat the skin bone dry with kitchen paper — press, don't wipe. Any moisture left and the skin steams instead of crisping, which is the difference between good and disappointing.",
      "Season, then lay skin-side down in a hot oiled pan. Press flat for 10 seconds so it doesn't curl.",
      "Leave it 4 minutes, hands off. Watch the side of the fillet — you'll see the colour turn from translucent to pale, creeping upwards. When that line is about two thirds up, it's ready to flip.",
      "Flip and give it 2 more minutes. Done when a fork twisted gently into the thickest part separates the flakes easily. Slightly pink in the very middle is fine and better than overcooked.",
      "Stir-fry the broccoli in the same pan with a splash of soy and the sesame oil.",
    ],
    tip: "If it sticks when you try to flip it, it isn't ready. Give it another 30 seconds and it'll release itself.",
  },
  beef_tacos: {
    blurb: "Fast, messy, good.",
    steps: [
      "Brown the mince hard in a hot pan, breaking it up.",
      "Add cumin, paprika, chilli, garlic and a splash of water. Simmer 5 minutes.",
      "Warm the tortillas in a dry pan.",
      "Fill with mince, avocado, cheese, and a squeeze of lime.",
    ],
    tip: "Season the mince after it's browned. Salt early draws out water and it steams instead of frying.",
  },
  tikka_curry: {
    blurb: "Restaurant flavour without a long list of spices.",
    steps: [
      "Cut the chicken into chunks, mix with yoghurt, curry paste and lime. Leave 10 minutes.",
      "Rice on.",
      "Fry the chicken in a hot pan until charred at the edges, 6-7 minutes.",
      "Add tinned tomatoes, simmer 10 minutes until thick.",
      "Stir the spinach through until it wilts.",
      "Take off the heat, THEN stir in the last of the yoghurt.",
    ],
    tip: "Adding yoghurt to a boiling pan makes it split into grainy lumps. Off the heat, always.",
  },
  burgers_wedges: {
    blurb: "Friday burger. Shop patties and a seeded bun, wedges from the diced sweet potato.",
    steps: [
      "Tip the diced sweet potato onto a tray, a few sprays of oil, salt and paprika. Air fryer 18 minutes at 200C, or oven 25, shaking halfway.",
      "With 12 minutes left on the wedges: pan on {burger} for a minute, burgers in, 5 minutes a side. Don't press them, that squeezes the juice out.",
      "Burgers out to rest 2 minutes. Hob down to {bun}, bun cut-side down in the same pan, about a minute.",
      "Build: burger on the bottom half, then the lid.",
    ],
    tip: "A toasted bun doesn't go soggy under the guac. It's the minute that makes it taste like a restaurant burger.",
  },
  fajita_bowl: {
    blurb: "Charred peppers and chicken over lime rice.",
    steps: [
      "Slice chicken and peppers into strips.",
      "Toss with cumin, paprika, garlic, chilli and oil.",
      "Very hot pan. Cook in TWO batches — a crowded pan steams instead of charring.",
      "Rice with lime juice and chopped coriander stirred through.",
      "Build the bowl, cheese on top, more lime.",
    ],
    tip: "Wait until you see actual black bits before stirring. That char is the flavour.",
  },
  chicken_nuggets: {
    blurb: "Genuinely as good as the frozen ones, with triple the protein.",
    steps: [
      "Cut the chicken into nugget-sized chunks.",
      "Three bowls: flour, beaten egg, breadcrumbs seasoned with salt, paprika and garlic powder.",
      "Each piece goes flour, then egg, then breadcrumbs. Press the crumbs on firmly.",
      "Sweet potato fries into the air fryer first, 200C for 20 minutes.",
      "Nuggets 12-15 minutes at 200C, spray with oil, turn halfway. Or shallow-fry 3 minutes a side.",
    ],
    tip: "Keep one hand for dry bowls and one for the egg, or your fingers end up breaded.",
  },
  chicken_pasta: {
    blurb: "Creamy without cream. Twenty minutes, one pan and a pot.",
    steps: [
      "Kettle on. Boiled water into a pan on {boil}, salt it well. Once it's bubbling, rigatoni in and down to {pasta}. Frozen broccoli and spinach go in the same pot for the last 2 minutes.",
      "Second pan on {strips} for a minute, spray of oil. Sliced chicken in, 6 minutes, turning once, until golden.",
      "Save a mug of pasta water, then drain the pasta and veg.",
      "Turn the chicken pan's ring off and wait 30 seconds. Then stir in the yoghurt with a splash of pasta water. Into a hot pan it splits into grainy lumps; off the heat it goes silky.",
      "Toss the pasta through, lots of black pepper.",
    ],
    tip: "Cooking the veg in the pasta water means one less thing to wash up.",
  },
  salmon_pasta: {
    blurb: "Feels fancy, takes twenty minutes.",
    steps: [
      "Pasta on.",
      "Season the salmon, pan-fry 4 minutes skin-side down, 2 on the other. Flake into big chunks, discard skin if you like.",
      "Wilt spinach with garlic in the same pan.",
      "Drain pasta, keeping a mug of the water.",
      "Off the heat, stir yoghurt and pasta water into the pan to make a sauce.",
      "Fold pasta and salmon through gently — you want chunks, not mush. Lime and pepper.",
    ],
    tip: "Fold, don't stir, or the salmon disintegrates.",
  },
  chicken_thigh_traybake: {
    blurb: "Everything in one tray, oven does the work.",
    steps: [
      "Oven to 200C.",
      "Chop sweet potato and peppers into similar-sized chunks so they cook evenly.",
      "Toss everything with oil, paprika, cumin, garlic and salt in the tray.",
      "Nestle the chicken thighs in, skin up, and rub a bit more oil and salt on the skin.",
      "25-30 minutes. Don't crowd the tray — use two if you need to.",
      "Squeeze lime over the lot before serving.",
    ],
    tip: "Crowding is what stops things browning. Spread out = crisp, piled up = steamed.",
  },
  granola_bowl: {
    blurb: "Your usual. Two minutes, about 35g of protein before you've left the flat.",
    steps: [
      "Yoghurt in a bowl, granola on top.",
      "Milk round the edge.",
    ],
    tip: "Granola goes on last, right before eating, or it goes soft.",
  },
  granola_berry_bowl: {
    blurb: "Your usual with strawberries, for the days you fancy fruit.",
    steps: [
      "Frozen strawberries in a bowl, 30 seconds in the microwave so they soften and bleed a bit of juice.",
      "Yoghurt on top, then the granola.",
      "Splash of milk round the edge if you like it looser.",
    ],
    tip: "Granola goes on last, right before eating, or it goes soft.",
  },
  yoghurt_blueberries: {
    blurb: "Yoghurt and blueberries. Two minutes, no cooking.",
    steps: [
      "Blueberries in a bowl, 30 seconds in the microwave so they soften and bleed a little juice.",
      "Yoghurt on top, then the granola.",
    ],
    tip: "Granola goes on last, right before eating, or it goes soft.",
  },
  edamame_snack: {
    blurb: "A handful of fresh edamame. Nothing to cook.",
    steps: ["Tip a handful into a bowl.", "A pinch of salt if you like."],
    tip: "Chilled edamame keeps a few days, so eat the bag early in the week.",
  },
  carrot_hummus_snack: {
    blurb: "Carrot sticks and hummus.",
    steps: ["Cut the carrot into sticks.", "Dip."],
    tip: "",
  },
  eggs_sourdough: {
    blurb: "Eight minutes. Eggs, greens and proper toast.",
    steps: [
      "Sourdough in the toaster.",
      "Frozen spinach in a non-stick pan on {spinach}, stirring, about 2 minutes until the water has cooked off. Tip it out onto the toast.",
      "Whisk the eggs with the milk and a pinch of salt. Turn the hob down to {eggs_soft} and pour the eggs into the same pan. Leave them 20 seconds, then fold slowly from the edges every 15 seconds, 2 to 3 minutes in all.",
      "Off the heat while they still look a little wet, and onto the toast.",
    ],
    tip: "Take the eggs off while they still look slightly wet. They finish on the plate.",
  },
  pb_toast_breakfast: {
    blurb: "Four minutes, no pan. Toast and a bowl of yoghurt.",
    steps: [
      "Sourdough in the toaster.",
      "Peanut butter on while it's hot so it melts in.",
      "Yoghurt in a bowl on the side.",
    ],
    tip: "Pinch of flaky salt on the peanut butter.",
  },
  peri_chicken_sandwich: {
    blurb: "A Nando's-style sandwich. Twelve minutes, most of it the chicken cooking.",
    steps: [
      "Slice the chicken breast in half horizontally so it cooks fast. Rub with the seasoning.",
      "Pan on {fillet} for a minute, spray of oil. Chicken in, 4 minutes a side. Cut into the thickest part: no pink.",
      "Toast the sourdough. Guacamole on one slice, a handful of spinach (thawed, squeezed) on the other.",
      "Chicken in, peri-peri sauce over, close it.",
    ],
    tip: "Butterflying the chicken halves the cooking time and stops it drying out.",
  },
  egg_guac_toast: {
    blurb: "Eight minutes. Eggs for the protein, peri-peri for the kick.",
    steps: [
      "Spinach in a bowl with a splash of water, 1 minute in the microwave, squeezed dry.",
      "Pan on {eggs_fry}, spray of oil, eggs in. About 3 minutes, until the whites are set.",
      "Toast the sourdough, spinach on, then the eggs, peri-peri sauce over.",
    ],
    tip: "Squeeze the spinach properly or the toast goes soggy.",
  },
  pb_toast_snack: {
    blurb: "The cheap, filling one.",
    steps: ["Toast the sourdough.", "Peanut butter on while it's hot."],
    tip: "Good an hour or two before training.",
  },
  peri_rice_bowl: {
    blurb: "Nando's at home for a fraction of the price.",
    steps: [
      "Slice the chicken into strips and toss with the rub and a spray of oil.",
      "Pan on {strips} for a minute to heat (induction gets there fast). Chicken in and leave it 3 minutes, turn, 3 more. Cut the thickest strip: no pink.",
      "Microwave the rice pouch, 2 minutes. Broccoli covered in the microwave, 4 minutes.",
      "Rice and broccoli in the bowl, chicken on top, peri-peri sauce over.",
    ],
    tip: "Rub the chicken before you do anything else. Even ten minutes sitting makes a difference.",
  },
  tikka_naan: {
    blurb: "Takeaway curry in 22 minutes, scooped up with naan.",
    steps: [
      "Pan on {strips} for a minute, spray of oil. Cubed chicken in, 5 minutes, turning, until browned all over.",
      "Pour in the sauce and a splash of water. Down to {simmer}, lid on if you have one, 12 minutes.",
      "Stir the spinach through for the last minute until it wilts.",
      "Naan in a dry pan on {naan}, a minute a side, or 2 minutes in the oven.",
    ],
    tip: "Brown the chicken first, don't just simmer it raw in the sauce. That's where the flavour comes from.",
  },
  granola_snack: { blurb: "Dry, crunchy and ready.", steps: ["A handful of granola, straight from the box."], tip: "30g is about a small handful." },
  pepperoni_snack: { blurb: "Salty, high-protein, no cooking.", steps: ["Half the pack onto a plate."], tip: "Reseal the rest. It keeps for weeks unopened but only a few days once it's open." },
  cucumber_chilli: { blurb: "Barely any calories, high potassium, weirdly addictive.", steps: ["Slice the cucumber thickly.", "Squeeze over lime or lime.", "Sprinkle chilli powder and salt."], tip: "Tajín if you can find it — it's exactly this in a bottle." },
  coconut_banana: { blurb: "Potassium hit, good after training.", steps: ["Pour the coconut water.", "Eat the banana."], tip: "Coconut water has more potassium than a sports drink, without the sugar." },
  yoghurt_snack: { blurb: "20g protein for about 200 calories.", steps: ["Yoghurt in a bowl.", "A spoon of granola on top if you have it."], tip: "Buy the big tub — much cheaper than the small pots." },
  banana_pb: { blurb: "Two ingredients, actually filling.", steps: ["Slice the banana.", "Spoon peanut butter over, or dip."], tip: "Cinnamon on top makes it taste like dessert." },
  cheese_tomato: { blurb: "Savoury snack that isn't crisps.", steps: ["Cube the cheese.", "Halve the tomatoes.", "Salt, pepper, olive oil if you're feeling it."], tip: "Never keep tomatoes in the fridge — it kills the flavour." },
  mango_granola_bowl: {
    blurb: "Same as your usual, mango instead of strawberries.",
    steps: [
      "Frozen mango in a bowl, 40 seconds in the microwave.",
      "Yoghurt on top, then the granola.",
      "Splash of milk round the edge.",
    ],
    tip: "Granola last, right before eating.",
  },
  chilli_rice_lunch: {
    blurb: "A proper chilli in under 20 minutes.",
    steps: [
      "Pan on {mince} for a minute. Mince and rub in, break it up, then leave it 2 minutes to brown before you stir. About 5 minutes in all.",
      "Tip in the pasta sauce and frozen spinach. Down to {simmer}, 10 minutes, stirring now and then.",
      "Rice pouch, 2 minutes. Chilli over the top.",
    ],
    tip: "Let the mince catch and go brown before stirring. That colour is the flavour.",
  },
  coconut_mango: {
    blurb: "Potassium hit, good after training.",
    steps: [
      "Pour the coconut water.",
      "Mango chunks, thawed for 10 minutes or 30 seconds in the microwave.",
    ],
    tip: "Coconut water has more potassium than a sports drink.",
  },
  pb_yoghurt: {
    blurb: "Tastes like dessert, 15g of protein.",
    steps: [
      "Yoghurt in a bowl.",
      "Swirl the peanut butter through without fully mixing it.",
    ],
    tip: "Microwave the peanut butter for 10 seconds so it drizzles.",
  },
  strawberry_dessert: {
    blurb: "The after-dinner sweet thing, from the freezer.",
    steps: [
      "Frozen strawberries in a bowl, 60 seconds in the microwave.",
      "Let them sit a minute. They go jammy in their own juice.",
    ],
    tip: "Eat them half-thawed and they taste like sorbet.",
  },
  mango_dessert: {
    blurb: "Frozen mango, nothing else.",
    steps: [
      "Mango chunks in a bowl, 10 minutes on the side or 30 seconds in the microwave.",
    ],
    tip: "Half-thawed, it eats like sorbet.",
  },
  mango_strawberry_dessert: {
    blurb: "Two frozen fruits, one bowl.",
    steps: [
      "Both into a bowl, 45 seconds in the microwave.",
    ],
    tip: "Squeeze of lime if you have one.",
  },
  burger_greens: {
    blurb: "The quick burger night. Twelve minutes, no oven.",
    steps: [
      "Pan on {burger} for a minute. Burger in, 5 minutes a side. Don't press it.",
      "Frozen broccoli in a covered bowl with a splash of water, 4 minutes in the microwave. Salt and pepper.",
      "Burger out to rest. Hob down to {bun} and toast the bun cut-side down in the burger pan, about a minute.",
    ],
    tip: "Rest the burger 2 minutes before it goes in the bun.",
  },
  peri_chicken_wedges: {
    blurb: "A Nando's plate at home: chicken, wedges, greens.",
    steps: [
      "Diced sweet potato on a tray, spray of oil and salt. Air fryer 18 minutes at 200C.",
      "With 15 minutes left on the wedges: pan on {fillet} for a minute, rubbed chicken in, 6 to 7 minutes a side. A whole breast is thick, so cut into the middle to check: no pink.",
      "Frozen broccoli, covered, 4 minutes in the microwave.",
      "Peri-peri sauce over the chicken.",
    ],
    tip: "Rub the chicken before you start the wedges. Even 15 minutes helps.",
  },
  chilli_naan: {
    blurb: "Chilli, scooped up with naan instead of rice.",
    steps: [
      "Pan on {mince} for a minute. Mince and rub in, break it up, then leave it 2 minutes to brown before stirring.",
      "The pasta sauce and frozen spinach in. Down to {simmer}, 10 minutes.",
      "Naan in a dry pan on {naan}, a minute a side, or 2 minutes in the oven.",
    ],
    tip: "Let the mince catch and go brown before stirring.",
  },
  soy_rice_dinner: {
    blurb: "Fifteen minutes, mostly waiting for the pan.",
    steps: [
      "Chicken in strips. Pan on {strips} for a minute, spray of oil, chicken in, 6 minutes, turning once.",
      "Broccoli and edamame covered in the microwave, 4 minutes. Then the rice pouch, 2 minutes.",
      "Soy sauce and sesame oil into the chicken pan for the last 30 seconds.",
    ],
    tip: "Sauce in at the end so it coats instead of burning.",
  },
  chicken_noodle_lunch: {
    blurb: "A takeaway noodle box in twelve minutes, no boiling.",
    steps: [
      "Chicken in strips. Pan on {strips} for a minute, spray of oil, chicken in, 5 to 6 minutes, turning once.",
      "Broccoli and edamame in a covered bowl with a splash of water, 4 minutes in the microwave.",
      "Hob up to {noodles}. Noodle pouch in, straight from the packet, with the greens and soy sauce. Toss 2 minutes.",
      "Sesame oil over to finish.",
    ],
    tip: "Loosen the noodles with your fingers through the pouch before you open it.",
  },
  prawn_noodle_lunch: {
    blurb: "Ten minutes and most of it is waiting for the pan.",
    steps: [
      "Tip the prawns into a bowl of cold water to defrost, 10 minutes, then pat dry. Use half the bag; the rest goes back in the freezer.",
      "Broccoli covered in the microwave, 4 minutes.",
      "Pan on {prawns} for a minute, spray of oil, prawns in. 2 minutes a side until pink all the way through.",
      "Hob to {noodles}. Noodle pouch, broccoli and soy sauce in, toss 2 minutes. Sesame oil to finish.",
    ],
    tip: "Dry prawns sear, wet ones steam. Pat them properly.",
  },
  salmon_noodles: {
    blurb: "The whole pack of salmon, flaked through noodles.",
    steps: [
      "Pat the salmon dry. Pan on {salmon}, spray of oil, skin-side down, 4 minutes without touching it. Flip, 2 more.",
      "Broccoli and edamame covered in the microwave, 4 minutes.",
      "Take the salmon out and flake it. Hob to {noodles}, noodle pouch, greens and soy in, toss 2 minutes.",
      "Salmon back on top with the sesame oil.",
    ],
    tip: "Fold the salmon in last so it stays in chunks.",
  },
  xo_prawn_noodles: {
    blurb: "Your own XO sauce does all the work here.",
    steps: [
      "Defrost the prawns in cold water for 10 minutes, pat dry. Use half the bag.",
      "Broccoli covered in the microwave, 4 minutes.",
      "Pan on {prawns}, spray of oil, prawns in, 2 minutes a side.",
      "Hob to {noodles}. Noodle pouch, broccoli, soy and the XO sauce in. Toss 2 minutes until it all glistens.",
    ],
    tip: "XO is salty already, so go easy on the soy.",
  },
  prawn_fried_rice: {
    blurb: "Egg fried rice with prawns, twelve minutes.",
    steps: [
      "Defrost the prawns in cold water, 10 minutes, pat dry. Half the bag.",
      "Squeeze the rice pouch to break it up. Don't microwave it.",
      "Pan on {strips}, spray of oil, prawns in, 2 minutes a side, push to one side.",
      "Eggs into the empty side, scramble for a minute, then mix through. Broccoli and spinach in, 2 minutes.",
      "Hob to {stirfry}. Rice in, soy sauce over, stir-fry 3 minutes.",
    ],
    tip: "Highest heat the whole way so the rice fries instead of steaming.",
  },
  beef_noodles: {
    blurb: "Mince and broccoli in a soy glaze, noodles from the pouch.",
    steps: [
      "Pan on {mince} for a minute. Mince in, break it up, leave it 2 minutes to brown before you stir. About 5 minutes in all.",
      "Broccoli covered in the microwave, 4 minutes.",
      "Hob to {noodles}. Noodle pouch, broccoli and soy in with the mince, toss 2 minutes. Sesame oil to finish.",
    ],
    tip: "Let the mince catch before stirring. That colour is the flavour.",
  },
};

for (const [k, v] of Object.entries(EXTRA_HOB)) if (!HOB[k]) HOB[k] = v;

// Recipes for the pattern engine's meals, written by the engine from the same rules that built them.
for (const m of generateAll().meals) {
  if (m.engine.flavour === "breakfast" || recipes[m.id]) continue;
  recipes[m.id] = { blurb: `${m.time} minutes, one go.`, steps: m.recipe.steps, tip: "" };
}
