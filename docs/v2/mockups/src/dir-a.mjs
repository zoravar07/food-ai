// Direction A: Porcelain. Apple-native. Leading device: concentric rings and one "cook next" card.
import { ic } from "./icons.mjs"; import { rings, fmt } from "./rings.mjs"; import * as I from "./illus.mjs";
import { today, targets, eaten, meals, recipe, shop, home, goals } from "./data.mjs";

export const theme = "#F6F5FA";
export const css = `
:root{--bg:#F6F5FA;--surface:#fff;--text:#14152B;--text-2:#4A4D66;--text-3:#6B6E86;--hairline:#E4E3EE;--accent:#4B3FA8;--accent-press:#3F348F;--accent-soft:#E9E6F8;--accent-ink:#3A2F8F;--success:#2E7D5B;--success-soft:#E3F2EA;--warn:#B5651D;--warn-soft:#FBEFE3;--track:#ECEAF5;
--shadow-1:0 1px 2px rgba(20,21,43,.04),0 6px 20px rgba(20,21,43,.06);--shadow-2:0 2px 4px rgba(20,21,43,.05),0 14px 36px rgba(20,21,43,.1);
--il-ghost:#DCD7F3;--il-line:#BDB8D6;--il-surface:#fff;--il-fill:#C4BEE6;--il-fill-soft:#ECE9F7;--il-stroke-soft:#8F8AB0;--il-accent:#4B3FA8;--il-accent-soft:#E2DEF7;--il-shadow-c:#2A2260;--il-shadow-o:.16;
--r-card:22px;--ease:cubic-bezier(.23,1,.32,1)}
h1{font-size:34px;line-height:1.1;font-weight:600;letter-spacing:-.025em}
h2{font-size:20px;line-height:1.25;font-weight:600;letter-spacing:-.015em}
h3{font-size:20px;font-weight:600;letter-spacing:-.015em}
.sub{font-size:15px;color:var(--text-2)}
.top{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:18px}
.top .sub{margin-bottom:2px}
.chip{display:inline-flex;align-items:center;gap:4px;height:36px;padding:0 12px 0 14px;border-radius:18px;background:var(--surface);box-shadow:var(--shadow-1);font-size:14px;font-weight:600;color:var(--accent-ink)}
.card{background:var(--surface);border-radius:var(--r-card);box-shadow:var(--shadow-1)}
.press{transition:transform .16s var(--ease)}.press:active{transform:scale(.97)}
.next{padding:18px 18px 18px;margin-bottom:16px;display:grid;grid-template-columns:104px 1fr;gap:4px 16px;box-shadow:var(--shadow-2)}
.next .art{width:104px;height:104px;border-radius:18px;background:var(--accent-soft);padding:6px}
.pill{display:inline-flex;align-items:center;height:26px;padding:0 10px;border-radius:13px;background:var(--accent-soft);color:var(--accent-ink);font-size:13px;font-weight:600}
.next h2{margin:8px 0 6px;font-size:19px}
.meta{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:13px;color:var(--text-2)}
.meta span{display:inline-flex;align-items:center;gap:4px}
.cta{grid-column:1/-1;margin-top:14px;height:52px;border-radius:26px;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 8px 0 22px;font-size:17px;font-weight:600;transition:transform .16s var(--ease),background .16s}
.cta:active{transform:scale(.98);background:var(--accent-press)}
.cta i{width:38px;height:38px;border-radius:19px;background:rgba(255,255,255,.18);display:grid;place-items:center}
.ringcard{display:grid;grid-template-columns:132px 1fr;gap:18px;align-items:center;padding:20px;margin-bottom:22px}
.legend{display:grid;gap:12px}
.legend div{display:grid;gap:1px}
.legend b{font-size:13px;font-weight:600;display:flex;align-items:center;gap:6px;color:var(--text-2)}
.legend b:before{content:"";width:8px;height:8px;border-radius:4px;background:var(--c)}
.legend span{font-size:20px;font-weight:600;letter-spacing:-.01em}
.legend small{font-size:13px;font-weight:400;color:var(--text-3)}
.rows{padding:6px 0}
.row{display:grid;grid-template-columns:52px 1fr 44px;gap:12px;align-items:center;padding:10px 12px 10px 14px;min-height:72px}
.row+.row{border-top:1px solid var(--hairline);margin:0 14px;padding-left:0;padding-right:0}
.row .art{width:52px;height:52px;border-radius:14px;background:var(--accent-soft);padding:3px}
.row b{display:block;font-size:16px;font-weight:600;line-height:1.25}
.row small{display:block;font-size:13px;color:var(--text-2);margin-top:2px}
.tick{width:44px;height:44px;border-radius:22px;display:grid;place-items:center;color:var(--text-3)}
.tick i{width:28px;height:28px;border-radius:14px;border:1.5px solid var(--hairline);box-shadow:inset 0 0 0 1px #D8D6E6;display:grid;place-items:center}
.tick.on i{background:var(--success);border-color:var(--success);box-shadow:none;color:#fff}
.sec{display:flex;justify-content:space-between;align-items:baseline;margin:0 4px 10px}
.sec a{font-size:15px;color:var(--accent);font-weight:600}
.tonal{display:flex;gap:10px;margin-top:18px}
.tonal a{flex:1;height:48px;border-radius:24px;background:var(--accent-soft);color:var(--accent-ink);font-size:15px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:6px;text-align:center}
.tabbar{position:absolute;left:16px;right:16px;bottom:calc(var(--sab) + 12px);height:66px;border-radius:33px;background:rgba(255,255,255,.8);-webkit-backdrop-filter:blur(24px) saturate(180%);backdrop-filter:blur(24px) saturate(180%);box-shadow:0 0 0 1px rgba(20,21,43,.05),var(--shadow-2);display:grid;grid-template-columns:repeat(4,1fr);padding:6px;z-index:20}
.tabbar a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border-radius:27px;font-size:11px;font-weight:600;color:var(--text-3);transition:background .2s var(--ease),color .2s}
.tabbar a[aria-current]{background:var(--accent-soft);color:var(--accent-ink)}
/* shop */
.seg{display:grid;grid-template-columns:1fr 1fr;padding:3px;background:#E9E7F2;border-radius:12px;margin-bottom:16px}
.seg a{height:34px;border-radius:9px;display:grid;place-items:center;font-size:14px;font-weight:600;color:var(--text-2)}
.seg a[aria-current]{background:#fff;color:var(--text);box-shadow:0 1px 3px rgba(20,21,43,.12)}
.summary{padding:18px 20px;margin-bottom:22px}
.summary .big{font-size:30px;font-weight:600;letter-spacing:-.02em}
.summary p{font-size:14px;color:var(--text-2);margin:2px 0 14px}
.bar{height:8px;border-radius:4px;background:var(--track);overflow:hidden}.bar i{display:block;height:100%;border-radius:4px;background:var(--accent)}
.bar-l{display:flex;justify-content:space-between;font-size:13px;color:var(--text-2);margin-top:8px}
.aisle{margin-bottom:20px}
.aisle h3{margin:0 4px 8px;font-size:17px}
.item{display:grid;grid-template-columns:44px 1fr auto;align-items:center;min-height:56px;padding-right:16px}
.item+.item{border-top:1px solid var(--hairline);margin-left:14px;padding-left:0}
.item b{font-size:16px;font-weight:400}.item small{display:block;font-size:13px;color:var(--text-3)}
.item .p{font-size:15px;color:var(--text-2)}
.item.on b{color:var(--text-3);text-decoration:line-through;text-decoration-color:#B9B8CC}
.pile{display:flex;align-items:center;justify-content:space-between;padding:16px 18px;margin-bottom:18px;color:var(--success);font-weight:600;background:var(--success-soft);border-radius:var(--r-card)}
.btn-primary{height:52px;border-radius:26px;background:var(--accent);color:#fff;font-size:17px;font-weight:600;width:100%;display:flex;align-items:center;justify-content:center}
.btn-ghost{height:48px;border-radius:24px;color:var(--accent);font-weight:600;font-size:16px;width:100%;display:flex;align-items:center;justify-content:center}
/* home */
.frost{position:relative;overflow:hidden;padding:22px 22px 22px;margin-bottom:22px;background:linear-gradient(180deg,#F7FAFF,#EEF1FB)}
.frost:before{content:"";position:absolute;inset:0;background:radial-gradient(120% 70% at 20% -10%,rgba(255,255,255,.95),transparent 60%),repeating-linear-gradient(115deg,rgba(255,255,255,.5) 0 1px,transparent 1px 7px);opacity:.9;pointer-events:none}
.frost>*{position:relative}
.frost .big{font-size:56px;font-weight:600;letter-spacing:-.03em;line-height:1}
.frost p{font-size:15px;color:var(--text-2);margin-top:6px}
.frost .more{margin-top:14px;display:inline-flex;gap:6px;align-items:center;font-size:14px;color:var(--accent-ink);font-weight:600;background:rgba(255,255,255,.75);padding:7px 12px;border-radius:16px}
.pack{display:grid;grid-template-columns:1fr auto auto;gap:12px;align-items:center;padding:12px 12px 12px 18px;min-height:68px}
.pack+.pack{border-top:1px solid var(--hairline);margin:0 14px;padding-left:4px;padding-right:0}
.pack b{font-size:16px;font-weight:600;display:block}.pack small{font-size:13px;color:var(--text-3)}
.pack .n{font-size:28px;font-weight:600;letter-spacing:-.02em;min-width:36px;text-align:right}
.mini{height:40px;padding:0 16px;border-radius:20px;background:var(--accent-soft);color:var(--accent-ink);font-weight:600;font-size:14px}
.gh{margin:0 4px 8px;font-size:15px;font-weight:600;color:var(--text-2)}
/* goals */
.gcard{padding:20px;margin-bottom:22px}
.mbars{display:grid;gap:12px;margin-top:14px}
.mb{display:grid;grid-template-columns:70px 1fr 64px;gap:10px;align-items:center;font-size:13px;color:var(--text-2)}
.mb b{font-weight:600;color:var(--text);text-align:right;font-size:14px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chips a{height:40px;padding:0 16px;border-radius:20px;background:var(--surface);box-shadow:var(--shadow-1);display:flex;align-items:center;font-size:15px;font-weight:600;color:var(--text-2)}
.chips a[aria-current]{background:var(--accent);color:#fff}
.group{margin-bottom:22px}
.field{display:flex;justify-content:space-between;align-items:center;min-height:52px;padding:0 18px;font-size:16px}
.field+.field{border-top:1px solid var(--hairline);margin:0 0 0 18px;padding-left:0}
.field em{font-style:normal;color:var(--text-2)}
.sw{width:51px;height:31px;border-radius:16px;background:#D5D3E3;position:relative;transition:background .2s}
.sw:after{content:"";position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:14px;background:#fff;box-shadow:0 2px 4px rgba(20,21,43,.25);transition:transform .3s var(--ease)}
.sw.on{background:var(--success)}.sw.on:after{transform:translateX(20px)}
/* recipe */
.hero{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,#E9E6F8,#F6F5FA);padding:calc(var(--sat) + 40px) 70px 0}
.back{position:absolute;top:calc(var(--sat) + 4px);left:16px;width:44px;height:44px;border-radius:22px;background:rgba(255,255,255,.85);box-shadow:var(--shadow-1);display:grid;place-items:center;z-index:5}
.sheet{position:relative;margin-top:248px;padding:24px 20px 0;background:var(--bg);border-radius:30px 30px 0 0;box-shadow:0 -10px 30px rgba(20,21,43,.05)}
.facts{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:16px 0 22px}
.facts div{background:var(--surface);border-radius:16px;box-shadow:var(--shadow-1);padding:10px 8px;text-align:center}
.facts b{display:block;font-size:18px;font-weight:600}.facts small{font-size:12px;color:var(--text-3)}
.ing li{display:flex;justify-content:space-between;padding:12px 18px;font-size:16px}.ing li+li{border-top:1px solid var(--hairline);margin-left:18px;padding-left:0}.ing em{font-style:normal;color:var(--text-2)}
.steps{display:grid;gap:14px;counter-reset:s}
.steps li{display:grid;grid-template-columns:32px 1fr;gap:12px;font-size:16px;line-height:1.45;counter-increment:s}
.steps li:before{content:counter(s);width:32px;height:32px;border-radius:16px;background:var(--accent-soft);color:var(--accent-ink);font-weight:600;display:grid;place-items:center;font-size:15px}
.hob{display:inline-flex;margin-top:6px;height:26px;align-items:center;padding:0 10px;border-radius:13px;background:var(--warn-soft);color:var(--warn);font-size:13px;font-weight:600}
.dock{position:absolute;left:16px;right:16px;bottom:calc(var(--sab) + 12px);display:grid;grid-template-columns:1fr 1.4fr;gap:10px;z-index:20}
.dock .btn-primary,.dock .btn-tonal{height:56px;border-radius:28px;box-shadow:var(--shadow-2)}
.btn-tonal{background:#fff;color:var(--accent-ink);font-weight:600;font-size:16px;display:flex;align-items:center;justify-content:center}
/* identity */
.homescr{position:absolute;inset:0;background:linear-gradient(160deg,#CFC9F3,#F2D9E6 55%,#FBE7D6);padding:calc(var(--sat) + 40px) 22px}
.apps{display:grid;grid-template-columns:repeat(4,1fr);gap:22px 14px;justify-items:center}
.apps div{width:68px;display:grid;gap:6px;justify-items:center;font-size:11px;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.25)}
.apps div i{width:68px;height:68px;border-radius:16px;background:rgba(255,255,255,.55)}
.apps div.me i{background:none;box-shadow:0 6px 14px rgba(20,21,43,.28)}
.idcard{position:absolute;left:16px;right:16px;bottom:calc(var(--sab) + 18px);padding:18px 20px;display:grid;gap:12px}
.idcard .sizes{display:flex;align-items:flex-end;gap:14px}
.idcard p{font-size:14px;color:var(--text-2);line-height:1.45}
`;

const tab = (cur) => `<nav class="tabbar" aria-label="Main">${[["plan","Plan","calendar-dots"],["shop","Shop","shopping-bag"],["home","Home","snowflake"],["goals","Goals","target"]].map(([id,l,i]) => `<a href="#${id}" ${cur===id?'aria-current="page"':""}>${ic(i,24)}<span>${l}</span></a>`).join("")}</nav>`;

export const appIcon = (s = 120, r = 0.225) => `<svg class="appicon" width="${s}" height="${s}" viewBox="0 0 120 120" role="img" aria-label="zofood app icon"><rect width="120" height="120" rx="${120*r}" fill="#4B3FA8"/><g fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"><path d="M40 33h40L40 69h40"/></g><path d="M31 69h58a29 29 0 0 1-58 0z" fill="#fff"/><circle cx="60" cy="87" r="0" fill="#fff"/></svg>`;

export function screens() {
  const d = meals[1];
  const later = meals.filter((m) => !m.done && m.slot !== "Lunch");
  const doneM = meals[0];
  const row = (m, on) => `<li class="row"><div class="art">${I.byKind[m.kind](`a-${m.kind}-${m.slot}`)}</div><div><b>${m.short}</b><small>${m.slot}, ${m.time}. ${m.mins} min, ${m.kcal} kcal</small></div><button class="tick ${on?"on":""}" aria-label="${on?"Eaten":"Mark eaten"}"><i>${on?ic("check",18):""}</i></button></li>`;
  const plan = `<div class="scroll">
<div class="top"><div><div class="sub">${today.dow} ${today.date}</div><h1>Today</h1></div><a class="chip press" href="#plan">${today.week} ${ic("caret-right",14)}</a></div>
<article class="card next"><div class="art">${I.sandwich("a-next")}</div><div><span class="pill">Lunch, ${d.time}</span><h2>${d.name}</h2><div class="meta"><span>${ic("clock",16)}${d.mins} min</span><span>${d.kcal} kcal</span><span>${d.protein} g protein</span></div></div><a class="cta" href="#recipe">Start cooking<i>${ic("arrow-right",20)}</i></a></article>
<section class="card ringcard" aria-label="Eaten so far">${rings([[eaten.kcal/targets.kcal,58,11,"#4B3FA8"],[eaten.protein/targets.protein,44,11,"#C4457A"],[eaten.carbs/targets.carbs,30,11,"#2A8C8C"]],132,"var(--track)")}
<div class="legend"><div style="--c:#4B3FA8"><b>Calories</b><span>${fmt(eaten.kcal)} <small>of ${fmt(targets.kcal)}</small></span></div><div style="--c:#C4457A"><b>Protein</b><span>${eaten.protein} g <small>of ${targets.protein} g</small></span></div><div style="--c:#2A8C8C"><b>Carbs</b><span>${eaten.carbs} g <small>of ${targets.carbs} g</small></span></div></div></section>
<div class="sec"><h3>Later today</h3></div>
<ul class="card rows">${later.map((m) => row(m, false)).join("")}</ul>
<div class="sec" style="margin-top:22px"><h3>Done</h3></div>
<ul class="card rows">${row(doneM, true)}</ul>
<div class="tonal"><a class="press" href="#home">${ic("snowflake",18)}Had home food</a><a class="press" href="#plan">${ic("plus",18)}Log something else</a></div>
</div>${tab("plan")}`;

  const items = (a) => a.items.map(([n, p, pr, on]) => `<li class="item ${on?"on":""}"><button class="tick ${on?"on":""}" aria-label="${on?"Got it":"Tick off"}"><i>${on?ic("check",18):""}</i></button><div><b>${n}</b><small>${p}</small></div><span class="p">${pr}</span></li>`).join("");
  const shopS = `<div class="scroll"><div class="top"><div><div class="sub">Week of 27 December</div><h1>Shop</h1></div></div>
<nav class="seg" aria-label="View"><a href="#shop" aria-current="page">To buy</a><a href="#shop">In the kitchen</a></nav>
<section class="card summary"><div class="big">${shop.weekly}<span style="font-size:15px;font-weight:400;color:var(--text-2)"> a week</span></div><p>${shop.till} at the till this shop</p><div class="bar"><i style="width:${shop.got/shop.total*100}%"></i></div><div class="bar-l"><span>${shop.got} of ${shop.total} in the trolley</span><span>${shop.total-shop.got} to go</span></div></section>
${shop.aisles.map((a) => `<section class="aisle"><h3>${a.name}</h3><ul class="card">${items(a)}</ul></section>`).join("")}
<div class="pile"><span>Got it</span><span>${shop.got} items</span></div>
<button class="btn-primary press">Groceries done</button></div>${tab("shop")}`;

  const packRow = ([n, c, k, p], kind) => `<li class="pack"><div><b>${n}</b><small>${k} kcal, ${p} g protein</small></div><span class="n">${c}</span>${kind==="carb"?'<span style="width:84px"></span>':`<button class="mini press">I ate</button>`}</li>`;
  const homeS = `<div class="scroll"><div class="top"><div><div class="sub">${home.window}</div><h1>Home meals</h1></div></div>
<section class="card frost"><div class="big">${home.left}</div><p>packets left, plus ${home.carbPackets} paratha packets</p><span class="more">${ic("snowflake",16)}Tap to wipe the frost</span></section>
<div class="gh">Mains</div><ul class="card rows" style="margin-bottom:20px">${home.mains.map((m) => packRow(m)).join("")}</ul>
<div class="gh">Daals</div><ul class="card rows" style="margin-bottom:20px">${home.daals.map((m) => packRow(m)).join("")}</ul>
<div class="gh">Carbs</div><ul class="card rows" style="margin-bottom:22px">${home.carbs.map((m) => packRow(m, "carb")).join("")}</ul>
<button class="btn-primary press" style="margin-bottom:8px">Add everything at once</button><button class="btn-ghost">Add one kind</button></div>${tab("home")}`;

  const goalS = `<div class="scroll"><div class="top"><div><div class="sub">Targets update as you change things</div><h1>Goals</h1></div></div>
<section class="card gcard"><h2>${fmt(targets.kcal)} kcal a day</h2><div class="mbars">${[["Protein",targets.protein,"g",.98,"#C4457A"],["Carbs",targets.carbs,"g",.84,"#2A8C8C"],["Fat",targets.fat,"g",.7,"#4B3FA8"]].map(([n,v,u,f,c]) => `<div class="mb"><span>${n}</span><div class="bar"><i style="width:${f*100}%;background:${c}"></i></div><b>${v} ${u}</b></div>`).join("")}</div></section>
<div class="gh">Goal</div><div class="chips" style="margin-bottom:22px">${goals.goals.map((g) => `<a href="#goals" ${g===goals.goal?'aria-current="true"':""}>${g}</a>`).join("")}</div>
<div class="gh">You</div><div class="card group"><div class="field"><span>Weight</span><em>${goals.weight} kg</em></div><div class="field"><span>Training days</span><em>${goals.training} a week</em></div><div class="field"><span>Budget</span><em>£${goals.budget} a week</em></div><div class="field"><span>Longest cook</span><em>${goals.cook} min</em></div></div>
<div class="gh">Eating out</div><div class="card group">${goals.out.map(([n,on]) => `<div class="field"><span>${n}</span><button class="sw ${on?"on":""}" role="switch" aria-checked="${on}" aria-label="${n}"></button></div>`).join("")}</div></div>${tab("goals")}`;

  const recipeS = `<div class="hero"><div style="height:100%">${I.sandwich("a-rec")}</div></div><a class="back press" href="#plan" aria-label="Back">${ic("caret-left",22)}</a>
<div class="scroll" style="padding:0 0 130px"><div class="sheet"><span class="pill">Lunch</span><h1 style="font-size:28px;margin-top:10px">${recipe.name}</h1>
<div class="facts"><div><b>${recipe.mins}</b><small>min</small></div><div><b>${recipe.kcal}</b><small>kcal</small></div><div><b>${recipe.protein} g</b><small>protein</small></div><div><b>${recipe.carbs} g</b><small>carbs</small></div></div>
<div class="gh">Ingredients</div><ul class="card ing" style="margin-bottom:22px">${recipe.ingredients.map(([n,q]) => `<li><span>${n}</span><em>${q}</em></li>`).join("")}</ul>
<div class="gh">Method</div><ol class="steps">${recipe.steps.map((s) => `<li><div>${s.t}${s.hob?`<br><span class="hob">${ic("fire",14)}&nbsp;${s.hob}</span>`:""}</div></li>`).join("")}</ol></div></div>
<div class="dock"><a class="btn-tonal press" href="#plan">I ate this</a><a class="btn-primary press" href="#recipe" style="display:flex;align-items:center;justify-content:center;gap:8px">${ic("play",20)}Cook mode</a></div>`;

  const idS = `<div class="homescr"><div class="apps">${[...Array(7)].map(() => `<div><i></i><span></span></div>`).join("")}<div class="me">${appIcon(68, 0.235)}<span>zofood</span></div>${[...Array(8)].map(() => `<div><i></i><span></span></div>`).join("")}</div></div>
<div class="card idcard"><div class="sizes">${appIcon(76)}${appIcon(48)}${appIcon(29)}</div><p><b>z with a bowl.</b> The z's bottom bar is the rim of the bowl. One white shape on indigo, so it reads at 29 px.</p></div>`;

  return [
    { id: "plan", caption: "Plan, today", html: plan },
    { id: "shop", caption: "Shop", html: shopS },
    { id: "home", caption: "Home", html: homeS },
    { id: "goals", caption: "Goals", html: goalS },
    { id: "recipe", caption: "Recipe", html: recipeS },
    { id: "identity", caption: "Icon and tab bar", html: idS },
  ];
}
