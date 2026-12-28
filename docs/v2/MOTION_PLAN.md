# Motion plan (built on feat/motion, except cook mode)

Built: dial and rolling numbers, bars, recipe open and close, day swipe, shop tick flight, frost, recipe parallax, press states. Not built: cook mode (full-screen steps and timers), by decision.
Difference from the table below: the recipe grows out of the tapped card with a clip-path instead of a `layoutId` shared element, because the card stays mounted underneath and a shared element needs it to leave. Code is in `src/components/Motion.jsx`.

Stack: Motion for React (`motion/react`, about 35 kB gzipped) for springs, shared layout and
gestures. Plain CSS for presses and the frost. No GSAP: nothing here needs a timeline.
Everything animates transform or opacity, except the dial and rings, which animate an SVG
stroke offset (compositor-cheap at these sizes).

Tokens: press 160 ms ease-out `cubic-bezier(.23,1,.32,1)`; sheet in 260 ms, out 180 ms;
spring default `bounce 0` (critically damped), `bounce .2` only after a flick or drag.

## Signature moments

| Moment | What happens | Tech | Reduced motion |
|---|---|---|---|
| Ring and dial fill | Logging a meal moves the dial arc and the carbs, fat bars to the new value on a spring. The kcal number rolls (digits slide) to the new total. | Motion `animate` on stroke-dashoffset, rolling digits via transform | Arc jumps, number swaps |
| Meal card to recipe | The card's illustration and title are one shared element that grows into the recipe hero. Back reverses it, and can be grabbed mid-way. | Motion `layoutId` on illustration and title, route fade for the rest | Crossfade |
| Week swipe | The day list follows the finger 1:1, releases with the finger's velocity and settles on a spring. Past the first or last week it rubber-bands. Arrows stay. | Motion `drag="x"`, velocity projection | Arrows only, instant switch |
| Shop tick to pile | A ticked item shrinks and flies to the basket count in the header tile, the count ticks up by a digit roll. Ticking is never delayed: the state changes on touch-down and the flight is cosmetic. | Motion `layout` plus a short transform path | Item dims, count swaps |
| Frost on Home | Frost covers the freezer tile. It clears from the point you touch and as you scroll the tile away. Pure CSS mask and a tiny canvas noise texture, painted once. | CSS mask, one cached canvas | Frost shown already cleared |
| Cook mode | Full-screen, one step per page, swipe between steps. Timers are rings that visibly drain. Screen stays awake. | Motion drag, SVG ring, Wake Lock API | Steps change by tap, ring becomes a number |
| Press states | Every button and tile scales to 0.97 on touch-down, springs back on release. | CSS `:active` transition (already in) | Kept, it is feedback |
| Recipe parallax | The hero illustration moves at 0.6x of the scroll. | transform on scroll, one element | Static |

## Rules

- Nothing waits for an animation. Logging, ticking and undo change state first, then animate.
- Interruptible: every spring retargets from its current value and velocity.
- 60 fps target on an iPhone. Budget: at most two animated layers on screen at rest. Nothing animates while idle except the frost shimmer, which stops when off screen.
- `prefers-reduced-motion` has a designed fallback for each row above (right column).
- Finish by running the web-motion-auditor checks: keyboard, touch, reduced motion, interruption, resize, and a throttled-CPU frame trace.

## What I need from you

- Approve or cut any row.
- Cook mode is new behaviour, not just motion (full-screen steps, timers). Say if you want it in this pass or after.
