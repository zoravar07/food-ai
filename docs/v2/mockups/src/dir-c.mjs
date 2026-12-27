// Direction C: Bento. Asymmetric tiles, a deep navy "ink" tile as the anchor, a dial for the day, centre log action.
import { ic } from "./icons.mjs"; import { fmt } from "./rings.mjs"; import * as I from "./illus.mjs";
import { today, targets, eaten, meals, recipe, shop, home, goals } from "./data.mjs";
export const blurb = "Asymmetric tiles. One deep navy tile anchors each screen: the dial on Plan, the trolley on Shop, the freezer on Home. A tab bar with a raised centre button that logs a meal.";

export const theme = "#EFEEF7";
export const css = `
:root{--bg:#EFEEF7;--surface:#fff;--text:#161838;--text-2:#484B6E;--text-3:#686B8C;--hair:#E1E0EE;--accent:#6D4AFF;--accent-soft:#E8E2FF;--ink:#171A4A;--ink-2:#232766;--ink-text:#fff;--ink-text-2:#C4C6EE;--mint:#2CB67D;--amber:#E39B2B;--stage-bg:#E1DFEE;
--il-ghost:#E2DEF7;--il-line:#A9A6D0;--il-surface:#fff;--il-fill:#D6D2EE;--il-fill-soft:#EAE6FA;--il-stroke-soft:#8F8CB8;--il-accent:#6D4AFF;--il-accent-soft:#DDD6FF;--il-shadow-c:#171A4A;--il-shadow-o:.16;--ease:cubic-bezier(.23,1,.32,1)}
h1{font-size:30px;line-height:1.1;font-weight:600;letter-spacing:-.025em}
.head{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px}
.head small{display:block;font-size:14px;color:var(--text-2);margin-bottom:2px}
.av{width:44px;height:44px;border-radius:22px;background:var(--ink);color:#fff;display:grid;place-items:center;font-weight:600;font-size:16px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.t{border-radius:26px;background:var(--surface);padding:16px;box-shadow:0 1px 2px rgba(23,26,74,.05),0 8px 24px rgba(23,26,74,.07);position:relative;overflow:hidden}
.t.ink{background:linear-gradient(160deg,var(--ink-2),var(--ink));color:var(--ink-text)}
.t.ink .mut{color:var(--ink-text-2)}
.t.soft{background:var(--accent-soft)}
.span2{grid-column:1/-1}
.mut{color:var(--text-2);font-size:13px}
.num{font-size:34px;font-weight:600;letter-spacing:-.03em;line-height:1}
.num small{font-size:14px;font-weight:400;opacity:.75;letter-spacing:0}
.dial{display:grid;grid-template-columns:200px 1fr;gap:6px;align-items:center;padding:18px 16px 18px 12px}
.dial svg{display:block}
.dial .c{display:grid;gap:14px}
.dial .c b{display:block;font-size:22px;font-weight:600;letter-spacing:-.02em}
.dial .c span{font-size:13px;color:var(--ink-text-2)}
.dc{position:absolute;left:12px;top:18px;width:200px;height:150px;display:grid;place-items:center;text-align:center;pointer-events:none}
.dc b{font-size:38px;font-weight:600;letter-spacing:-.03em;display:block;line-height:1}.dc span{font-size:13px;color:var(--ink-text-2)}
.cook{display:grid;grid-template-columns:1fr 92px;gap:10px;padding:18px}
.cook .art{width:92px;height:92px;align-self:end}
.cook h2{font-size:20px;line-height:1.2;font-weight:600;letter-spacing:-.015em;margin:6px 0 10px}
.tag{display:inline-flex;height:26px;align-items:center;padding:0 10px;border-radius:13px;background:var(--accent-soft);color:#4B2FCC;font-size:13px;font-weight:600}
.btn{display:inline-flex;align-items:center;gap:8px;height:48px;padding:0 20px;border-radius:24px;background:var(--accent);color:#fff;font-weight:600;font-size:16px;transition:transform .16s var(--ease)}.btn:active{transform:scale(.97)}
.btn.w{background:#fff;color:var(--ink)}
.mini .num{font-size:28px;margin-top:6px}
.mini .bar{height:6px;border-radius:3px;background:var(--hair);margin-top:12px;overflow:hidden}.mini .bar i{display:block;height:100%;border-radius:3px}
.ml{display:grid;grid-template-columns:44px 1fr 24px;gap:12px;align-items:center;padding:10px 4px}
.ml+.ml{border-top:1px solid var(--hair)}
.ml .art{width:44px;height:44px;border-radius:12px;background:var(--accent-soft);padding:2px}
.ml b{display:block;font-size:15px;font-weight:600;line-height:1.25}.ml small{font-size:13px;color:var(--text-2)}
.ml .ck{width:24px;height:24px;border-radius:12px;border:1.5px solid #B9B8D4;display:grid;place-items:center;color:#fff}
.ml .ck.on{background:var(--mint);border-color:var(--mint)}
.bar2{position:absolute;left:14px;right:14px;bottom:calc(var(--sab) + 10px);height:68px;border-radius:34px;background:#fff;box-shadow:0 0 0 1px rgba(23,26,74,.05),0 16px 40px rgba(23,26,74,.18);display:grid;grid-template-columns:1fr 1fr 76px 1fr 1fr;align-items:center;z-index:20;padding:0 6px}
.bar2 a{display:flex;flex-direction:column;align-items:center;gap:2px;height:56px;justify-content:center;font-size:11px;font-weight:600;color:var(--text-3);position:relative}
.bar2 a[aria-current]{color:var(--accent)}
.bar2 a[aria-current]:after{content:"";position:absolute;bottom:2px;width:5px;height:5px;border-radius:3px;background:var(--accent)}
.bar2 .log{width:64px;height:64px;border-radius:32px;background:var(--accent);color:#fff;display:grid;place-items:center;margin:-22px auto 0;box-shadow:0 10px 24px rgba(109,74,255,.45),0 0 0 6px var(--bg);transition:transform .16s var(--ease)}
.bar2 .log:active{transform:scale(.94)}
.pillrow{display:flex;gap:8px;overflow-x:auto;margin:0 -20px 14px;padding:0 20px;scrollbar-width:none}
.pillrow a{flex:none;height:38px;padding:0 16px;border-radius:19px;background:#fff;display:flex;align-items:center;font-size:14px;font-weight:600;color:var(--text-2);box-shadow:0 1px 2px rgba(23,26,74,.06)}
.pillrow a[aria-current]{background:var(--ink);color:#fff}
.trolley{padding:20px;display:grid;grid-template-columns:1fr auto;align-items:center;gap:10px}
.trolley .num{font-size:40px}
.donut{width:76px;height:76px}
.aisle-h{display:flex;justify-content:space-between;align-items:center;margin:20px 4px 8px;font-weight:600;font-size:17px}.aisle-h small{font-weight:400;font-size:13px;color:var(--text-3)}
.si{display:grid;grid-template-columns:38px 1fr auto;gap:10px;align-items:center;min-height:56px;padding:0 4px}
.si+.si{border-top:1px solid var(--hair)}
.si .ck{width:28px;height:28px;border-radius:9px;border:1.5px solid #B9B8D4;display:grid;place-items:center;color:#fff;margin-left:4px}.si.on .ck{background:var(--accent);border-color:var(--accent)}
.si b{font-weight:400;font-size:16px}.si.on b{color:var(--text-3);text-decoration:line-through}.si small{display:block;font-size:13px;color:var(--text-3)}.si .p{font-size:15px;color:var(--text-2)}
.freeze{padding:20px}
.freeze .big{font-size:64px;font-weight:600;letter-spacing:-.04em;line-height:1}
.ice{position:absolute;inset:0;pointer-events:none;background:radial-gradient(80% 60% at 85% 0,rgba(180,200,255,.35),transparent 70%),repeating-linear-gradient(120deg,rgba(255,255,255,.07) 0 1px,transparent 1px 8px)}
.freeze>*{position:relative}
.pk{padding:16px}
.pk .n{font-size:40px;font-weight:600;letter-spacing:-.03em;line-height:1}
.pk b{display:block;font-size:16px;font-weight:600;margin-top:8px}.pk small{font-size:13px;color:var(--text-2)}
.dots{display:flex;flex-wrap:wrap;gap:4px;margin:12px 0}.dots i{width:10px;height:10px;border-radius:5px;background:var(--ink)}.dots i.e{background:var(--hair)}
.ate{height:40px;width:100%;border-radius:20px;background:var(--accent-soft);color:#4B2FCC;font-weight:600;font-size:14px}
.gt{padding:18px}
.gl{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.gl a{height:56px;border-radius:18px;background:var(--bg);display:grid;place-items:center;font-size:14px;font-weight:600;color:var(--text-2);text-align:center;line-height:1.1}
.gl a[aria-current]{background:var(--ink);color:#fff}
.kv{display:flex;justify-content:space-between;align-items:center;min-height:50px}.kv+.kv{border-top:1px solid var(--hair)}.kv em{font-style:normal;color:var(--text-2)}
.sw{width:51px;height:31px;border-radius:16px;background:#D5D3E3;position:relative}.sw:after{content:"";position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:14px;background:#fff;box-shadow:0 2px 4px rgba(23,26,74,.25);transition:transform .3s var(--ease)}.sw.on{background:var(--mint)}.sw.on:after{transform:translateX(20px)}
.hs{font-size:15px;font-weight:600;margin:0 0 10px}
.rhero{position:absolute;left:0;right:0;top:0;height:330px;background:linear-gradient(160deg,var(--ink-2),var(--ink));padding:calc(var(--sat) + 44px) 60px 0}
.rhero .il{filter:drop-shadow(0 12px 18px rgba(0,0,0,.3))}
.back{position:absolute;top:calc(var(--sat) + 4px);left:14px;width:44px;height:44px;border-radius:22px;background:rgba(255,255,255,.14);color:#fff;display:grid;place-items:center;z-index:5}
.rbody{position:relative;margin-top:290px;padding:0}
.rstats{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:10px;margin-bottom:12px}
.rstats .t{padding:14px}.rstats .num{font-size:26px}
.step{display:grid;grid-template-columns:36px 1fr;gap:12px;padding:14px 0}.step+.step{border-top:1px solid var(--hair)}
.step i{width:36px;height:36px;border-radius:12px;background:var(--ink);color:#fff;display:grid;place-items:center;font-style:normal;font-weight:600}
.step p{font-size:16px;line-height:1.45}
.hobp{display:inline-flex;gap:6px;align-items:center;margin-top:8px;height:28px;padding:0 10px;border-radius:14px;background:#FFF1DC;color:#8A5200;font-size:13px;font-weight:600}
.rdock{position:absolute;left:16px;right:16px;bottom:calc(var(--sab) + 12px);display:grid;grid-template-columns:1fr 1.3fr;gap:10px;z-index:20}
.rdock a{height:58px;border-radius:29px;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:600;font-size:17px;box-shadow:0 14px 34px rgba(23,26,74,.25)}
.rdock .a{background:#fff;color:var(--ink)}.rdock .b{background:var(--accent);color:#fff}
.homescr{position:absolute;inset:0;background:linear-gradient(170deg,#1A1D55,#3B2E9A);padding:calc(var(--sat) + 40px) 22px}
.apps{display:grid;grid-template-columns:repeat(4,1fr);gap:22px 14px;justify-items:center}
.apps div{width:68px;display:grid;gap:6px;justify-items:center;font-size:11px;color:#fff}.apps div i{width:68px;height:68px;border-radius:16px;background:rgba(255,255,255,.16)}
.idc{position:absolute;left:14px;right:14px;bottom:calc(var(--sab) + 14px);background:#fff;border-radius:26px;padding:18px 20px}
.idc .sizes{display:flex;gap:14px;align-items:flex-end;margin-bottom:12px}.idc p{font-size:14px;color:var(--text-2);line-height:1.45}
`;
export const appIcon = (s = 120, r = 0.225) => `<svg class="appicon" width="${s}" height="${s}" viewBox="0 0 120 120" role="img" aria-label="zofood app icon"><defs><linearGradient id="ig${s}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A2E80"/><stop offset="1" stop-color="#171A4A"/></linearGradient></defs><rect width="120" height="120" rx="${120*r}" fill="url(#ig${s})"/><circle cx="60" cy="60" r="38" fill="none" stroke="#6D4AFF" stroke-width="9" stroke-dasharray="170 240" stroke-linecap="round" transform="rotate(-210 60 60)"/><path d="M45 44h30L45 76h30" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const bar = (cur) => `<nav class="bar2" aria-label="Main">${[["plan","Plan","calendar-dots"],["shop","Shop","shopping-bag"]].map(([id,l,i]) => `<a href="#${id}" ${cur===id?'aria-current="page"':""}>${ic(i,24)}<span>${l}</span></a>`).join("")}<a class="log" href="#plan" aria-label="Log a meal" style="height:64px">${ic("plus",30)}</a>${[["home","Home","snowflake"],["goals","Goals","target"]].map(([id,l,i]) => `<a href="#${id}" ${cur===id?'aria-current="page"':""}>${ic(i,24)}<span>${l}</span></a>`).join("")}</nav>`;

function arc(f, r = 76, w = 14) {
  const cx = 100, cy = 100, a0 = Math.PI * 0.8, sweep = Math.PI * 1.4;
  const pt = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0, y0] = pt(a0), [x1, y1] = pt(a0 + sweep), [x2, y2] = pt(a0 + sweep * Math.min(1, f));
  const large = (v) => (v > Math.PI ? 1 : 0);
  return `<svg width="200" height="170" viewBox="0 0 200 170" role="img" aria-label="${Math.round(f*100)} percent of today's calories"><path d="M${x0} ${y0}A${r} ${r} 0 ${large(sweep)} 1 ${x1} ${y1}" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="${w}" stroke-linecap="round"/><path d="M${x0} ${y0}A${r} ${r} 0 ${large(sweep*f)} 1 ${x2} ${y2}" fill="none" stroke="#9C84FF" stroke-width="${w}" stroke-linecap="round"/><circle cx="${x2}" cy="${y2}" r="${w/2+3}" fill="none" stroke="#fff" stroke-width="3"/></svg>`;
}

export function screens() {
  const d = meals[1];
  const mini = (lab, v, t, u, col) => `<div class="t mini"><div class="mut">${lab}</div><div class="num">${v}<small> ${u}</small></div><div class="bar"><i style="width:${v/t*100}%;background:${col}"></i></div><div class="mut" style="margin-top:6px">of ${t} ${u}</div></div>`;
  const ml = (m, on) => `<li class="ml"><div class="art">${I.byKind[m.kind]("c-"+m.kind+m.slot)}</div><div><b>${m.short}</b><small>${m.time}, ${m.kcal} kcal</small></div><span class="ck ${on?"on":""}">${on?ic("check",14):""}</span></li>`;
  const plan = `<div class="scroll"><div class="head"><div><small>${today.dow} ${today.date}</small><h1>Today</h1></div><div class="av" aria-label="Profile">Z</div></div>
<div class="grid">
<section class="t ink span2 dial" style="padding:0;display:block;height:190px"><div style="position:absolute;left:8px;top:14px">${arc(eaten.kcal/targets.kcal)}</div><div class="dc"><div><b>${fmt(eaten.kcal)}</b><span>of ${fmt(targets.kcal)} kcal</span></div></div><div style="position:absolute;right:20px;top:34px;display:grid;gap:18px;width:130px"><div><div class="mut" style="font-size:13px;color:var(--ink-text-2)">Left today</div><b style="font-size:24px;font-weight:600">${fmt(targets.kcal-eaten.kcal)}</b></div><div><div style="font-size:13px;color:var(--ink-text-2)">Protein</div><b style="font-size:24px;font-weight:600">${eaten.protein}<span style="font-size:14px;font-weight:400;color:var(--ink-text-2)"> / ${targets.protein} g</span></b></div></div></section>
<section class="t span2 cook"><div><span class="tag">Cook next, ${d.time}</span><h2>${d.name}</h2><a class="btn" href="#recipe">${ic("play",18)}Start cooking</a></div><div class="art">${I.sandwich("c-next")}</div></section>
${mini("Carbs",eaten.carbs,targets.carbs,"g","#6D4AFF")}${mini("Fat",eaten.fat,targets.fat,"g","#E39B2B")}
<section class="t span2" style="padding:8px 16px"><ul>${ml(meals[0],true)}${ml(meals[2])}${ml(meals[3])}</ul></section>
<a class="t soft span2" href="#home" style="display:flex;align-items:center;gap:12px;padding:14px 18px;font-weight:600;color:#4B2FCC">${ic("snowflake",24)}<span style="flex:1">Had home food instead</span>${ic("caret-right",18)}</a>
</div></div>${bar("plan")}`;

  const donut = (f) => { const r=30,c=2*Math.PI*r; return `<svg class="donut" viewBox="0 0 76 76" role="img" aria-label="${Math.round(f*100)} percent bought"><circle cx="38" cy="38" r="${r}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="9"/><circle cx="38" cy="38" r="${r}" fill="none" stroke="#9C84FF" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(f*c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 38 38)"/></svg>`; };
  const si = ([n,p,pr,on]) => `<li class="si ${on?"on":""}"><button class="ck" aria-label="${on?"Got it":"Tick off"}">${on?ic("check",16):""}</button><div><b>${n}</b><small>${p}</small></div><span class="p">${pr}</span></li>`;
  const shopS = `<div class="scroll"><div class="head"><div><small>Week of 27 December</small><h1>Shop</h1></div></div>
<section class="t ink trolley"><div><div class="mut">In the trolley</div><div class="num">${shop.got}<small> of ${shop.total}</small></div><div class="mut" style="margin-top:10px">${shop.till} at the till, ${shop.weekly} a week of food</div></div>${donut(shop.got/shop.total)}</section>
<div class="pillrow" style="margin-top:14px">${["To buy","In the kitchen"].map((x,i) => `<a href="#shop" ${i===0?'aria-current="true"':""}>${x}</a>`).join("")}</div>
${shop.aisles.map((a) => `<div class="aisle-h"><span>${a.name}</span><small>${a.items.filter((x)=>x[3]).length} of ${a.items.length}</small></div><section class="t" style="padding:4px 12px"><ul>${a.items.map(si).join("")}</ul></section>`).join("")}
<a class="btn" style="width:100%;justify-content:center;margin-top:22px;height:54px;border-radius:27px" href="#shop">Groceries done</a></div>${bar("shop")}`;

  const pk = ([n,c,k,p], on) => `<div class="t pk"><div class="n">${c}</div><b>${n}</b><small>${k} kcal, ${p} g</small><div class="dots" aria-label="${c} left">${[...Array(Math.min(c+2,12))].map((_, i) => `<i class="${i<c?"":"e"}"></i>`).join("")}</div>${on?`<button class="ate">I ate</button>`:""}</div>`;
  const homeS = `<div class="scroll"><div class="head"><div><small>${home.window}</small><h1>Home meals</h1></div></div>
<div class="grid">
<section class="t ink span2 freeze"><div class="ice"></div><div class="mut">In the freezer</div><div class="big">${home.left}</div><div class="mut" style="margin-top:8px">packets, plus ${home.carbPackets} paratha packets</div></section>
${pk(home.mains[0],1)}${pk(home.mains[1],1)}${pk(home.mains[2],1)}${pk(home.daals[0],1)}
<section class="t span2" style="display:grid;grid-template-columns:1fr auto;align-items:center;padding:16px"><div><b style="font-size:16px">Parathas</b><div class="mut">A carb, never a meal</div></div><div class="num">${home.carbs[0][1]}</div></section>
<a class="btn span2" href="#home" style="justify-content:center;height:54px;border-radius:27px">Add everything at once</a>
</div></div>${bar("home")}`;

  const goalS = `<div class="scroll"><div class="head"><div><small>Targets update as you change things</small><h1>Goals</h1></div></div>
<div class="grid">
<section class="t ink span2" style="padding:20px"><div class="mut">Every day</div><div class="num" style="font-size:44px;margin:4px 0 14px">${fmt(targets.kcal)}<small> kcal</small></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${[["Protein",targets.protein],["Carbs",targets.carbs],["Fat",targets.fat]].map(([n,v]) => `<div style="background:rgba(255,255,255,.1);border-radius:16px;padding:12px"><div style="font-size:13px;color:var(--ink-text-2)">${n}</div><b style="font-size:20px;font-weight:600">${v} g</b></div>`).join("")}</div></section>
<section class="t span2 gt"><div class="hs">Goal</div><div class="gl">${goals.goals.map((g) => `<a href="#goals" ${g===goals.goal?'aria-current="true"':""}>${g}</a>`).join("")}</div></section>
<section class="t span2 gt"><div class="kv"><span>Weight</span><em>${goals.weight} kg</em></div><div class="kv"><span>Training days</span><em>${goals.training} a week</em></div><div class="kv"><span>Budget</span><em>£${goals.budget} a week</em></div><div class="kv"><span>Longest cook</span><em>${goals.cook} min</em></div></section>
<section class="t span2 gt"><div class="hs">Eating out</div>${goals.out.map(([n,on]) => `<div class="kv"><span>${n}</span><button class="sw ${on?"on":""}" role="switch" aria-checked="${on}" aria-label="${n}"></button></div>`).join("")}</section>
</div></div>${bar("goals")}`;

  const recipeS = `<div class="rhero"><div style="height:100%">${I.sandwich("c-rec")}</div></div><a class="back" href="#plan" aria-label="Back">${ic("caret-left",22)}</a>
<div class="scroll" style="padding-bottom:130px"><div class="rbody"><h1 style="margin-bottom:14px;font-size:26px">${recipe.name}</h1>
<div class="rstats"><div class="t ink"><div class="mut">Energy</div><div class="num">${recipe.kcal}<small> kcal</small></div></div><div class="t"><div class="mut">Protein</div><div class="num">${recipe.protein}<small> g</small></div></div><div class="t"><div class="mut">Time</div><div class="num">${recipe.mins}<small> min</small></div></div></div>
<section class="t" style="padding:8px 18px;margin-bottom:12px"><div class="hs" style="margin:10px 0 2px">Ingredients</div>${recipe.ingredients.map(([n,q]) => `<div class="kv"><span>${n}</span><em>${q}</em></div>`).join("")}</section>
<section class="t" style="padding:8px 18px"><div class="hs" style="margin:10px 0 2px">Method</div>${recipe.steps.map((s,i) => `<div class="step"><i>${i+1}</i><div><p>${s.t}</p>${s.hob?`<span class="hobp">${ic("fire",14)}${s.hob}</span>`:""}</div></div>`).join("")}</section></div></div>
<div class="rdock"><a class="a" href="#plan">${ic("check",22)}I ate this</a><a class="b" href="#recipe">${ic("play",20)}Cook mode</a></div>`;

  const idS = `<div class="homescr"><div class="apps">${[...Array(7)].map(() => `<div><i></i></div>`).join("")}<div>${appIcon(68,.235)}<span>zofood</span></div>${[...Array(8)].map(() => `<div><i></i></div>`).join("")}</div></div>
<div class="idc"><div class="sizes">${appIcon(76)}${appIcon(48)}${appIcon(29)}</div><p><b>z inside a dial.</b> The open arc is the day filling up. Navy ground, violet arc, white z.</p></div>`;
  return [
    { id: "plan", caption: "Plan, today", html: plan }, { id: "shop", caption: "Shop", html: shopS }, { id: "home", caption: "Home", html: homeS },
    { id: "goals", caption: "Goals", html: goalS }, { id: "recipe", caption: "Recipe", html: recipeS, sb: "#fff" }, { id: "identity", caption: "Icon and tab bar", html: idS, sb: "#fff" },
  ];
}
