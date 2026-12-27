// Direction B: Ink. Typographic and structural. Leading device: a sentence headline, a day timeline,
// ledger-style rows, packet strips. No card grid anywhere; separation comes from space and hairlines.
import { ic } from "./icons.mjs"; import { fmt } from "./rings.mjs"; import * as I from "./illus.mjs";
import { today, targets, eaten, meals, recipe, shop, home, goals } from "./data.mjs";
export const blurb = "Typographic. Today opens with a sentence, not a widget. The day is a timeline, macros are ruled bars with the planned rest of the day shown, shopping reads like a till receipt, the freezer is drawn as packets. Dark ink dock.";

export const theme = "#F3F2F8";
export const css = `
:root{--bg:#F3F2F8;--surface:#fff;--text:#0E1033;--text-2:#44476A;--text-3:#666A88;--hair:rgba(14,16,51,.12);--accent:#5B3FD6;--accent-soft:#ECE8FB;--accent-ink:#3B25A8;--ok:#1F7A55;--warn:#A85A12;--stage-bg:#E4E2EE;
--il-ghost:#ECEAF6;--il-line:#9A9CBD;--il-surface:#fff;--il-fill:#DCDAEE;--il-fill-soft:#EFEDF8;--il-stroke-soft:#8C8FB4;--il-accent:#5B3FD6;--il-accent-soft:#E5DFFA;--il-shadow-c:#0E1033;--il-shadow-o:.12;--ease:cubic-bezier(.23,1,.32,1)}
h1{font-size:36px;line-height:1.08;font-weight:600;letter-spacing:-.03em;text-wrap:balance}
h2{font-size:22px;line-height:1.2;font-weight:600;letter-spacing:-.02em}
.date{font-size:15px;color:var(--text-2);margin-bottom:10px;display:flex;justify-content:space-between}
.date a{color:var(--accent);font-weight:600}
.lede{font-size:17px;color:var(--text-2);margin:12px 0 24px;line-height:1.45;max-width:34ch}
.ruled{display:grid;gap:15px;margin-bottom:30px}
.rl{display:grid;grid-template-columns:76px 1fr auto;gap:12px;align-items:center;font-size:15px}
.rl span{color:var(--text-2)}.rl b{font-weight:600;font-size:15px}.rl b small{font-weight:400;color:var(--text-3);font-size:13px}
.track{position:relative;height:6px;border-radius:3px;background:repeating-linear-gradient(90deg,transparent 0 calc(25% - 1px),var(--bg) calc(25% - 1px) 25%),#DAD8EA}
.track i{position:absolute;inset:0 auto 0 0;border-radius:3px;background:var(--text)}
.track u{position:absolute;inset:0 auto 0 0;border-radius:3px;background:#B7B3DE}
.tl{position:relative;padding-left:0}
.tl:before{content:"";position:absolute;left:67px;top:12px;bottom:12px;width:1px;background:var(--hair)}
.ev{display:grid;grid-template-columns:50px 36px 1fr;align-items:start;padding:0 0 26px}
.ev time{font-size:14px;color:var(--text-2);padding-top:2px;text-align:right;padding-right:10px}
.node{position:relative;z-index:1;width:17px;height:17px;margin:3px 0 0 9px;border-radius:50%;background:var(--bg);border:1.5px solid #8C8FB4}
.ev.done .node{background:var(--text);border-color:var(--text)}
.ev.next .node{background:var(--accent);border-color:var(--accent);box-shadow:0 0 0 5px rgba(91,63,214,.16)}
.ev b{font-size:17px;font-weight:600;display:block;line-height:1.3}
.ev small{display:block;font-size:14px;color:var(--text-2);margin-top:2px}
.ev.done b{color:var(--text-3);font-weight:400}
.ev.next{padding-bottom:30px}
.ev.next .box{display:grid;grid-template-columns:1fr 84px;gap:8px;align-items:center}
.ev.next b{font-size:20px;letter-spacing:-.01em}
.go{display:inline-flex;align-items:center;gap:8px;margin-top:12px;height:44px;padding:0 18px 0 20px;border-radius:22px;background:var(--text);color:#fff;font-weight:600;font-size:16px;transition:transform .16s var(--ease)}
.go:active{transform:scale(.97)}
.links{display:grid;border-top:1px solid var(--hair);margin-top:6px}
.links a{display:flex;justify-content:space-between;align-items:center;min-height:54px;border-bottom:1px solid var(--hair);font-size:16px}
.links a span{display:flex;align-items:center;gap:12px}
.dock{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--sab) + 12px);height:64px;padding:8px;border-radius:32px;background:var(--text);display:flex;gap:4px;z-index:20;box-shadow:0 14px 34px rgba(14,16,51,.34)}
.dock a{height:48px;min-width:48px;padding:0 13px;border-radius:24px;display:flex;align-items:center;justify-content:center;gap:8px;color:rgba(255,255,255,.62);font-size:15px;font-weight:600;transition:background .25s var(--ease),color .25s var(--ease)}
.dock a[aria-current]{background:#fff;color:var(--text);padding:0 18px 0 14px}
.dock a span{display:none}.dock a[aria-current] span{display:inline}
/* shop receipt */
.steps5{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;margin:14px 0 6px}
.steps5 i{height:6px;border-radius:3px;background:#DAD8EA;position:relative;overflow:hidden}.steps5 i u{position:absolute;inset:0 auto 0 0;background:var(--text)}
.steps5l{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;font-size:12px;color:var(--text-3);margin-bottom:26px}
.sh{display:flex;justify-content:space-between;align-items:baseline;margin:22px 0 4px;font-size:15px;font-weight:600}.sh small{font-weight:400;color:var(--text-3);font-size:13px}
.ln{display:grid;grid-template-columns:44px 1fr auto;align-items:center;min-height:50px}
.ln .cb{width:44px;height:44px;display:grid;place-items:center}
.cb i{width:22px;height:22px;border-radius:7px;border:1.5px solid #8C8FB4;display:grid;place-items:center;color:#fff}
.on .cb i{background:var(--text);border-color:var(--text)}
.ln .nm{display:flex;align-items:baseline;gap:8px;min-width:0}
.ln .nm span{font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ln .nm small{font-size:13px;color:var(--text-3);white-space:nowrap}
.ln .nm:after{content:"";flex:1;min-width:12px;border-bottom:1px dotted #A9ABC8;transform:translateY(-4px)}
.ln .pr{font-size:15px;padding-left:8px}
.on .nm span{color:var(--text-3);text-decoration:line-through}
.tot{margin-top:28px;border-top:1.5px solid var(--text);padding-top:12px;display:grid;gap:6px}
.tot div{display:flex;justify-content:space-between;font-size:15px;color:var(--text-2)}.tot div:first-child{color:var(--text);font-size:19px;font-weight:600}
.cta2{margin-top:20px;height:54px;border-radius:27px;background:var(--accent);color:#fff;font-size:17px;font-weight:600;display:flex;align-items:center;justify-content:center;width:100%}
.tabs2{display:flex;gap:22px;margin:16px 0 0;font-size:16px;color:var(--text-3);font-weight:600}.tabs2 a[aria-current]{color:var(--text);box-shadow:0 2px 0 var(--text);padding-bottom:6px}
/* home packets */
.frostband{position:relative}
.frostband:before{content:"";position:absolute;left:-20px;right:-20px;top:-70px;height:300px;pointer-events:none;background:radial-gradient(90% 60% at 30% 0,rgba(255,255,255,.95),rgba(255,255,255,0) 70%),repeating-linear-gradient(118deg,rgba(255,255,255,.7) 0 1px,transparent 1px 9px),repeating-linear-gradient(62deg,rgba(255,255,255,.5) 0 1px,transparent 1px 13px);-webkit-mask-image:linear-gradient(180deg,#000 30%,transparent);mask-image:linear-gradient(180deg,#000 30%,transparent)}
.frostband>*{position:relative}
.count{display:flex;align-items:baseline;gap:10px;margin:6px 0 4px}.count b{font-size:72px;line-height:1;letter-spacing:-.04em;font-weight:600}.count span{font-size:17px;color:var(--text-2)}
.vr{padding:18px 0;border-top:1px solid var(--hair)}
.vr .h{display:flex;justify-content:space-between;align-items:baseline}
.vr .h b{font-size:18px;font-weight:600;letter-spacing:-.01em}.vr .h em{font-style:normal;font-size:22px;font-weight:600}
.vr small{display:block;font-size:13px;color:var(--text-3);margin:2px 0 10px}
.strip{display:flex;flex-wrap:wrap;gap:4px}.strip i{width:20px;height:26px;border-radius:5px;background:var(--text)}.strip i.e{background:transparent;border:1.5px dashed #A9ABC8}
.vr .act{display:flex;gap:8px;margin-top:12px}
.vr .act a{height:44px;padding:0 18px;border-radius:22px;border:1.5px solid var(--text);display:flex;align-items:center;font-size:15px;font-weight:600}
.vr .act a.q{border-color:var(--hair);color:var(--text-2)}
/* goals */
.mad{font-size:26px;line-height:1.5;letter-spacing:-.02em;font-weight:400;margin:8px 0 26px}
.mad u{text-decoration:none;font-weight:600;border-bottom:2px solid var(--accent);padding-bottom:1px}
.axis{position:relative;margin:34px 6px 40px;height:44px}
.axis:before{content:"";position:absolute;left:0;right:0;top:12px;height:3px;border-radius:2px;background:#DAD8EA}
.axis i{position:absolute;top:6px;width:2px;height:15px;background:#A9ABC8;margin-left:-1px}
.axis .th{position:absolute;top:0;left:calc(var(--p)*1%);width:28px;height:28px;margin-left:-14px;border-radius:14px;background:#fff;box-shadow:0 0 0 1.5px var(--text),0 4px 10px rgba(14,16,51,.2)}
.axis span{position:absolute;top:34px;font-size:12px;color:var(--text-3);transform:translateX(-50%);white-space:nowrap}
.axis span.on{color:var(--text);font-weight:600}
.spec{margin-bottom:26px}.spec .rl{grid-template-columns:70px 1fr auto}
.pins{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:28px}
.pins label{display:block;border:1.5px solid var(--hair);border-radius:16px;padding:12px 14px;font-size:13px;color:var(--text-3)}.pins label b{display:block;font-size:22px;color:var(--text);margin-top:2px;font-weight:600}
.matrix{display:grid;grid-template-columns:52px repeat(7,1fr);gap:6px;align-items:center;font-size:13px;color:var(--text-2);margin-top:12px}
.matrix i{height:38px;border-radius:10px;border:1.5px solid var(--hair);display:block}
.matrix i.on{background:var(--accent);border-color:var(--accent)}
.gh{font-size:13px;color:var(--text-3);margin:0 0 6px}
/* recipe */
.rtop{display:grid;grid-template-columns:1fr 92px;gap:10px;align-items:end;margin-top:54px}
.stack{display:flex;height:10px;border-radius:5px;overflow:hidden;gap:2px;margin:20px 0 8px}.stack i{display:block}
.slbl{display:flex;justify-content:space-between;font-size:13px;color:var(--text-2);margin-bottom:26px}
.two{display:grid;grid-template-columns:1fr auto;border-top:1px solid var(--hair)}
.two>*{padding:13px 0;border-bottom:1px solid var(--hair);font-size:16px}.two>em{font-style:normal;color:var(--text-2);text-align:right}
.mstep{display:grid;grid-template-columns:48px 1fr;gap:8px;padding:16px 0;border-bottom:1px solid var(--hair)}
.mstep b{font-size:40px;line-height:.95;font-weight:600;color:#C9C6E6;letter-spacing:-.04em}
.mstep p{font-size:17px;line-height:1.45}
.pips{display:flex;align-items:center;gap:5px;margin-top:10px;font-size:13px;color:var(--warn);font-weight:600}.pips i{width:8px;height:8px;border-radius:4px;background:#E7DACB}.pips i.on{background:var(--warn)}
.back{position:absolute;top:calc(var(--sat) + 4px);left:14px;width:44px;height:44px;display:grid;place-items:center;z-index:5}
.rdock{position:absolute;left:20px;right:20px;bottom:calc(var(--sab) + 12px);display:grid;grid-template-columns:1fr 56px;gap:10px;z-index:20}
.rdock a{height:56px;border-radius:28px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:17px;font-weight:600}
.rdock .p{background:var(--text);color:#fff;box-shadow:0 14px 34px rgba(14,16,51,.3)}.rdock .s{background:#fff;box-shadow:0 0 0 1.5px var(--text) inset}
.homescr{position:absolute;inset:0;background:#DCD7F5;padding:calc(var(--sat) + 40px) 22px}
.apps{display:grid;grid-template-columns:repeat(4,1fr);gap:22px 14px;justify-items:center}
.apps div{width:68px;display:grid;gap:6px;justify-items:center;font-size:11px;color:var(--text)}.apps div i{width:68px;height:68px;border-radius:16px;background:rgba(255,255,255,.6)}
.idc{position:absolute;left:0;right:0;bottom:0;background:#fff;border-radius:28px 28px 0 0;padding:22px 22px calc(var(--sab) + 22px)}
.idc .sizes{display:flex;gap:14px;align-items:flex-end;margin-bottom:12px}.idc p{font-size:14px;color:var(--text-2);line-height:1.45}
`;
export const appIcon = (s = 120, r = 0.225) => `<svg class="appicon" width="${s}" height="${s}" viewBox="0 0 120 120" role="img" aria-label="zofood app icon"><rect width="120" height="120" rx="${120*r}" fill="#0E1033"/><path d="M31 66h58a29 29 0 0 1-58 0z" fill="#7C5CFF"/><path d="M38 31h44L38 66h44" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="square" stroke-linejoin="miter"/><circle cx="92" cy="30" r="5" fill="#fff"/></svg>`;
const dock = (cur) => `<nav class="dock" aria-label="Main">${[["plan","Plan","calendar-dots"],["shop","Shop","shopping-bag"],["home","Home","snowflake"],["goals","Goals","target"]].map(([id,l,i]) => `<a href="#${id}" ${cur===id?'aria-current="page"':""} aria-label="${l}">${ic(i,24)}<span>${l}</span></a>`).join("")}</nav>`;
const bar = (lab, v, t, plan, unit = "") => `<div class="rl"><span>${lab}</span><div class="track"><u style="width:${Math.min(100,plan/t*100)}%"></u><i style="width:${v/t*100}%"></i></div><b>${fmt(v)}${unit} <small>of ${fmt(t)}</small></b></div>`;

export function screens() {
  const d = meals[1];
  const ev = (m, cls) => `<div class="ev ${cls}"><time>${m.time}</time><span class="node"></span><div>${cls==="next"?`<div class="box"><div><small>${m.slot}, ${m.mins} min</small><b>${m.name}</b><small>${m.kcal} kcal, ${m.protein} g protein</small><a class="go" href="#recipe">Start cooking ${ic("arrow-right",18)}</a></div><div style="width:84px;height:84px">${I.sandwich("b-next")}</div></div>`:`<b>${m.short}</b><small>${m.slot}${cls==="done"?", eaten":""}, ${m.kcal} kcal</small>`}</div></div>`;
  const plan = `<div class="scroll"><div class="date"><span>${today.dow} ${today.date}</span><a href="#plan">${today.week}</a></div>
<h1>Lunch is up next, in 40 minutes.</h1><p class="lede">You've had breakfast. The rest of today's plan keeps you on target.</p>
<div class="ruled" aria-label="Eaten so far, with the planned rest of the day lighter">${bar("Calories", eaten.kcal, targets.kcal, 2608)}${bar("Protein", eaten.protein, targets.protein, 199, " g")}${bar("Carbs", eaten.carbs, targets.carbs, 262, " g")}${bar("Fat", eaten.fat, targets.fat, 84, " g")}</div>
<div class="tl">${ev(meals[0],"done")}${ev(meals[1],"next")}${ev(meals[2],"")}${ev(meals[3],"")}</div>
<div class="links"><a href="#home"><span>${ic("snowflake",22)}Had home food instead</span>${ic("caret-right",18)}</a><a href="#plan"><span>${ic("plus",22)}Log something else</span>${ic("caret-right",18)}</a></div></div>${dock("plan")}`;

  const line = ([n,p,pr,on]) => `<li class="ln ${on?"on":""}"><button class="cb" aria-label="${on?"Got it":"Tick off"}"><i>${on?ic("check",15):""}</i></button><div class="nm"><span>${n}</span><small>${p}</small></div><span class="pr">${pr}</span></li>`;
  const shopS = `<div class="scroll"><div class="date"><span>Week of 27 December</span></div><h1>Shop</h1>
<nav class="tabs2" aria-label="View"><a href="#shop" aria-current="page">To buy</a><a href="#shop">In the kitchen</a></nav>
<div class="steps5" aria-label="Progress by aisle">${shop.aisles.map((a) => `<i><u style="width:${a.items.filter((x)=>x[3]).length/a.items.length*100}%"></u></i>`).join("")}</div><div class="steps5l">${shop.aisles.map((a) => `<span>${a.name}</span>`).join("")}</div>
${shop.aisles.map((a) => `<div class="sh"><span>${a.name}</span><small>${a.items.filter((x)=>x[3]).length} of ${a.items.length}</small></div><ul>${a.items.map(line).join("")}</ul>`).join("")}
<div class="tot"><div><span>At the till</span><span>${shop.till}</span></div><div><span>Cost of this week's food</span><span>${shop.weekly}</span></div><div><span>Budget</span><span>£68.00</span></div></div>
<button class="cta2">Groceries done</button></div>${dock("shop")}`;

  const vr = ([n, c, k, p], start, kind) => `<div class="vr"><div class="h"><b>${n}</b><em>${c}</em></div><small>${k} kcal, ${p} g protein${kind==="carb"?", a carb, never a meal":""}</small><div class="strip" aria-label="${c} of ${start} left">${[...Array(start)].map((_, i) => `<i class="${i<c?"":"e"}"></i>`).join("")}</div>${kind==="carb"?"":`<div class="act"><a href="#home">I ate</a><a class="q" href="#home">Gave away</a></div>`}</div>`;
  const homeS = `<div class="scroll"><div class="frostband"><div class="date"><span>${home.window}</span></div><h1>Home meals</h1><div class="count"><b>${home.left}</b><span>packets left, and ${home.carbPackets} paratha packets</span></div></div>
<div style="margin-top:22px">${vr(home.mains[0],12)}${vr(home.mains[1],10)}${vr(home.mains[2],6)}${vr(home.daals[0],8)}${vr(home.carbs[0],12,"carb")}</div>
<div class="links" style="margin-top:8px"><a href="#home"><span>${ic("plus",22)}Add everything at once</span>${ic("caret-right",18)}</a></div></div>${dock("home")}`;

  const pos = (i) => i * 20;
  const goalS = `<div class="scroll"><div class="date"><span>Targets update as you change things</span></div><h1>Goals</h1>
<p class="mad">I weigh <u>${goals.weight} kg</u>, train <u>${goals.training} days</u> a week, and want to <u>recomp</u>.</p>
<div class="gh">Goal, from cutting to bulking</div><div class="axis" style="--p:${pos(1)}">${goals.goals.map((g,i) => `<i style="left:${pos(i)}%"></i><span class="${g===goals.goal?"on":""}" style="left:${pos(i)}%">${({"Lean down":"Lean","Lean bulk":"L bulk"})[g]||g}</span>`).join("")}<div class="th"></div></div>
<div class="spec"><h2 style="margin-bottom:14px">${fmt(targets.kcal)} kcal a day</h2><div class="ruled" style="margin:0">${bar("Protein",174,200,174,"")}${bar("Carbs",292,400,292,"")}${bar("Fat",77,110,77,"")}</div></div>
<div class="gh">Pin your own numbers, or leave them automatic</div><div class="pins"><label>Calories<b>Auto</b></label><label>Protein<b>Auto</b></label></div>
<div class="gh">Budget and cooking</div><div class="two" style="margin-bottom:26px"><span>Weekly budget</span><em>£${goals.budget}</em><span>Longest cook</span><em>${goals.cook} min</em></div>
<div class="gh">Eating out, lunch row then dinner row</div><div class="matrix" aria-label="Eating out"><span></span>${["M","T","W","T","F","S","S"].map((x) => `<span style="text-align:center">${x}</span>`).join("")}<span>Lunch</span>${[0,0,1,0,0,0,0].map((o) => `<i class="${o?"on":""}"></i>`).join("")}<span>Dinner</span>${[0,0,0,0,0,1,0].map((o) => `<i class="${o?"on":""}"></i>`).join("")}</div></div>${dock("goals")}`;

  const hob = (n) => `<div class="pips" aria-label="Hob ${n} of 9">${ic("fire",14)} ${[...Array(9)].map((_, i) => `<i class="${i<n?"on":""}"></i>`).join("")} <span>${n} of 9</span></div>`;
  const recipeS = `<a class="back" href="#plan" aria-label="Back">${ic("caret-left",24)}</a><div class="scroll" style="padding-bottom:130px"><div class="rtop"><div><div class="date" style="margin:0 0 8px"><span>Lunch, ${recipe.mins} min</span></div><h1 style="font-size:30px">${recipe.name}</h1></div><div style="width:92px;height:92px">${I.sandwich("b-rec")}</div></div>
<div class="stack" aria-label="Protein, carbs and fat"><i style="flex:${recipe.protein*4};background:var(--text)"></i><i style="flex:${recipe.carbs*4};background:var(--accent)"></i><i style="flex:${recipe.fat*9};background:#B7B3DE"></i></div>
<div class="slbl"><span>${recipe.kcal} kcal</span><span>${recipe.protein} g protein</span><span>${recipe.carbs} g carbs</span><span>${recipe.fat} g fat</span></div>
<h2 style="margin-bottom:8px">Ingredients</h2><div class="two" style="margin-bottom:30px">${recipe.ingredients.map(([n,q]) => `<span>${n}</span><em>${q}</em>`).join("")}</div>
<h2 style="margin-bottom:4px">Method</h2>${recipe.steps.map((s,i) => `<div class="mstep"><b>${i+1}</b><div><p>${s.t}</p>${s.hob?hob(6):""}</div></div>`).join("")}</div>
<div class="rdock"><a class="p" href="#recipe">${ic("play",20)}Cook mode</a><a class="s" href="#plan" aria-label="I ate this">${ic("check",24)}</a></div>`;

  const idS = `<div class="homescr"><div class="apps">${[...Array(7)].map(() => `<div><i></i></div>`).join("")}<div>${appIcon(68,.235)}<span>zofood</span></div>${[...Array(8)].map(() => `<div><i></i></div>`).join("")}</div></div>
<div class="idc"><div class="sizes">${appIcon(76)}${appIcon(48)}${appIcon(29)}</div><p><b>z over a bowl.</b> Hard-cornered white z, violet bowl, one steam dot. Ink ground keeps it loud on a light home screen.</p></div>`;
  return [
    { id: "plan", caption: "Plan, today", html: plan }, { id: "shop", caption: "Shop", html: shopS }, { id: "home", caption: "Home", html: homeS },
    { id: "goals", caption: "Goals", html: goalS }, { id: "recipe", caption: "Recipe", html: recipeS }, { id: "identity", caption: "Icon and dock", html: idS },
  ];
}
