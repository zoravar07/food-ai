import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, useMotionValue, useMotionTemplate, useSpring, useTransform, useReducedMotion, useScroll, AnimatePresence } from "motion/react";

/* Motion tokens (docs/v2/MOTION_PLAN.md). Nothing here ever delays a state change:
   state is set first, these only animate toward it. Every spring retargets from
   its live value and velocity, so a second tap mid-flight is fine. */
export const EASE = [0.23, 1, 0.32, 1];
export const SPRING = { type: "spring", bounce: 0, duration: 0.45 };
export const SPRING_SOFT = { stiffness: 120, damping: 22, mass: 1 };

export { useReducedMotion, AnimatePresence, motion };

/* A number whose digits roll to the new value. Tabular, so columns never shift. */
export function Roll({ value, locale = "en-GB" }) {
  const reduce = useReducedMotion();
  const s = Math.round(value).toLocaleString(locale);
  const chars = s.split("");
  return (
    <span aria-label={s} role="text" style={{ display: "inline-flex", height: "1.15em", overflow: "hidden", lineHeight: "1.15em", verticalAlign: "bottom", fontVariantNumeric: "tabular-nums" }}>
      {chars.map((c, i) => {
        const fromRight = chars.length - 1 - i;     // keep a column's identity when a digit is added
        if (!/\d/.test(c)) return <span key={"s" + fromRight} aria-hidden="true">{c}</span>;
        return (
          <span key={"d" + fromRight} aria-hidden="true" style={{ display: "inline-block", height: "1.15em", overflow: "hidden", width: "0.6em" }}>
            <motion.span initial={false} animate={{ y: `${-Number(c) * 10}%` }} transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 28 }} style={{ display: "block" }}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <span key={n} style={{ display: "block", height: "1.15em", textAlign: "center" }}>{n}</span>)}
            </motion.span>
          </span>
        );
      })}
    </span>
  );
}

/* A bar that grows with a spring. scaleX on a clipped track keeps it off the layout path. */
export function Bar({ pct, color, height = 6, track = "#E1E0EE" }) {
  const reduce = useReducedMotion();
  const p = Math.max(0, Math.min(1, pct));
  return (
    <div style={{ height, borderRadius: height / 2, background: track, overflow: "hidden" }}>
      <motion.div initial={false} animate={{ scaleX: p }} transition={reduce ? { duration: 0 } : SPRING} style={{ height: "100%", width: "100%", background: color, transformOrigin: "0 50%", borderRadius: height / 2 }} />
    </div>
  );
}

/* The dial arc. f is 0..1; the path is rebuilt from a spring each frame. */
export function useArc(f, { r, cx, cy, a0, sweep }) {
  const reduce = useReducedMotion();
  const sp = useSpring(f, SPRING_SOFT);
  useEffect(() => { if (reduce) sp.jump(f); else sp.set(f); }, [f, reduce, sp]);
  const pt = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const d = useTransform(sp, (v) => {
    const c = Math.max(0, Math.min(1, v));
    if (c < 0.004) return "M0 0";
    const [x0, y0] = pt(a0), [x2, y2] = pt(a0 + sweep * c);
    return `M${x0} ${y0}A${r} ${r} 0 ${sweep * c > Math.PI ? 1 : 0} 1 ${x2} ${y2}`;
  });
  const ex = useTransform(sp, (v) => pt(a0 + sweep * Math.max(0.0001, Math.min(1, v)))[0]);
  const ey = useTransform(sp, (v) => pt(a0 + sweep * Math.max(0.0001, Math.min(1, v)))[1]);
  return { d, ex, ey };
}

/* Swiping the day list: follows the finger, decides by where the flick is heading,
   rubber-bands where there is nowhere to go. */
export function SwipeDay({ id, dir, canPrev, canNext, onStep, children }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={id}
      initial={reduce ? false : { x: dir * 44, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={reduce ? { duration: 0 } : SPRING}
      drag={reduce ? false : "x"}
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: canNext ? 0.9 : 0.14, right: canPrev ? 0.9 : 0.14 }}
      onDragEnd={(_, info) => {
        const projected = info.offset.x + info.velocity.x * 0.2;   // where the flick would land
        if (projected < -90 && canNext) onStep(1);
        else if (projected > 90 && canPrev) onStep(-1);
      }}
    >
      {children}
    </motion.div>
  );
}

/* A small dot flies from a ticked box to the basket count. Cosmetic: the tick already happened. */
export function Flights({ flights, done }) {
  return (
    <AnimatePresence>
      {flights.map((f) => (
        <motion.span key={f.id} aria-hidden="true"
          initial={{ x: f.x0, y: f.y0, scale: 1, opacity: 1 }}
          animate={{ x: f.x1, y: f.y1, scale: 0.5, opacity: 0.9 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.42, ease: EASE }}
          onAnimationComplete={() => done(f.id)}
          style={{ position: "fixed", left: -9, top: -9, width: 18, height: 18, borderRadius: 9, background: "#2CB67D", pointerEvents: "none", zIndex: 300 }} />
      ))}
    </AnimatePresence>
  );
}

/* Count that gives a small pulse when it changes. */
export function Bump({ n, children }) {
  const reduce = useReducedMotion();
  const first = useRef(true);
  const [k, setK] = useState(0);
  useEffect(() => { if (first.current) { first.current = false; return; } setK((x) => x + 1); }, [n]);
  return <motion.span key={reduce ? 0 : k} initial={false} animate={reduce || k === 0 ? undefined : { scale: [1, 1.1, 1] }} transition={{ duration: 0.3, ease: EASE }} style={{ display: "inline-block" }}>{children}</motion.span>;
}

/* Frost over the freezer tile. Clears where a finger touches, and as the tile scrolls away. */
function noiseUrl() {
  const c = document.createElement("canvas"); c.width = c.height = 96;
  const g = c.getContext("2d"); const im = g.createImageData(96, 96);
  for (let i = 0; i < im.data.length; i += 4) { const v = 200 + Math.random() * 55; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = Math.random() * 34; }
  g.putImageData(im, 0, 0); return c.toDataURL();
}
export function Frost({ tileRef }) {
  const reduce = useReducedMotion();
  const noise = useMemo(() => (typeof document === "undefined" ? "" : noiseUrl()), []);
  const scroller = useRef(typeof document === "undefined" ? null : document.querySelector(".scroll"));
  const { scrollYProgress } = useScroll({ target: tileRef, container: scroller, offset: ["start 0.3", "end start"] });
  const veil = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  const mx = useMotionValue(0), my = useMotionValue(0), rad = useSpring(0, { stiffness: 90, damping: 18 });
  const mask = useMotionTemplate`radial-gradient(circle ${rad}px at ${mx}px ${my}px, transparent 0, transparent 45%, #000 100%)`;
  useEffect(() => {
    const el = tileRef.current; if (!el || reduce) return;
    const at = (e) => { const b = el.getBoundingClientRect(); mx.set(e.clientX - b.left); my.set(e.clientY - b.top); };
    const down = (e) => { at(e); rad.set(110); };
    const move = (e) => { if (e.buttons || e.pointerType === "touch") at(e); };
    const up = () => rad.set(0);
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("pointerleave", up);
    return () => { el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("pointerleave", up); };
  }, [tileRef, reduce, mx, my, rad]);
  if (reduce) return null;
  return (
    <motion.div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: veil, WebkitMaskImage: mask, maskImage: mask,
      background: `url(${noise}), radial-gradient(80% 60% at 85% 0, rgba(180,200,255,.38), transparent 70%), repeating-linear-gradient(120deg, rgba(255,255,255,.08) 0 1px, transparent 1px 8px), linear-gradient(180deg, rgba(210,222,255,.16), rgba(210,222,255,.05))` }} />
  );
}

/* Recipe page container: grows out of the card you tapped, and shrinks back into it. */
export function insetFrom(el) {
  if (!el || typeof window === "undefined") return null;
  const b = el.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  // A card scrolled off the screen still needs somewhere to grow from: pin it to the nearest edge.
  const top = Math.min(Math.max(0, b.top), vh - 96), bottom = Math.max(0, Math.min(vh - top - 96, vh - b.bottom));
  return `inset(${top}px ${Math.max(0, vw - b.right)}px ${bottom}px ${Math.max(0, b.left)}px round 24px)`;
}
export function RecipeShell({ from, innerRef, children, style }) {
  const reduce = useReducedMotion();
  const start = useMemo(() => insetFrom(from), [from]);
  const open = "inset(0px 0px 0px 0px round 0px)";
  const props = reduce || !start
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.15 } }
    : { initial: { clipPath: start, opacity: 0.6 }, animate: { clipPath: open, opacity: 1 }, exit: { clipPath: start, opacity: 0.6 }, transition: { duration: 0.34, ease: EASE } };
  return <motion.div ref={innerRef} {...props} style={style}>{children}</motion.div>;
}

/* The hero illustration drifts at 0.6x of the scroll. */
export function Parallax({ scrollRef, children, style }) {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll({ container: scrollRef });
  const y = useTransform(scrollY, (v) => Math.min(140, Math.max(0, v) * 0.4));
  return <motion.div style={{ ...style, y: reduce ? 0 : y }}>{children}</motion.div>;
}
