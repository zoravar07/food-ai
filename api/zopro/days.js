// api/zopro/days.js — GET /api/zopro/days?from=YYYY-MM-DD&to=YYYY-MM-DD
// Read-only feed of the food log for Zopro. Bearer ZOPRO_KEY; reads Supabase with the service key,
// every query filtered to ZOPRO_USER_ID. The service key lives only in this function's environment:
// nothing under src/ may import it, and `npm run check` greps the built bundle to be sure.
import { createClient } from "@supabase/supabase-js";
import { zoproDays, addDays } from "../../src/lib/zopro.js";
import { targetsFor } from "../../src/lib/macroEngine.js";

export default async function handler(req, res) {
  const { ZOPRO_KEY, ZOPRO_USER_ID, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "GET only" }); }
  if (!ZOPRO_KEY || !ZOPRO_USER_ID || !SUPABASE_SERVICE_ROLE_KEY || !url) return res.status(500).json({ error: "not configured" });
  const db = createClient(url, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const deps = {
    key: ZOPRO_KEY,
    async fetchRows(from, to) {
      const { data, error } = await db.from("meal_logs").select("id,log_date,slot,status,meal_name,kcal,protein,carbs,fat,note,eaten_at,timezone,meal_slot,category,estimated")
        .eq("user_id", ZOPRO_USER_ID).gte("eaten_at", from.toISOString()).lt("eaten_at", to.toISOString());
      if (error) throw error;
      return data;
    },
    async getProfile() {
      const { data, error } = await db.from("profile").select("*").eq("user_id", ZOPRO_USER_ID).maybeSingle();
      if (error) throw error;
      const p = data || {};
      return { where_am_i: p.where_am_i, targets: targetsFor(p, p.target_override || {}) };
    },
    async getPlan(today) {
      const { data, error } = await db.from("weeks").select("week_start,plan").eq("user_id", ZOPRO_USER_ID).order("created_at", { ascending: false }).limit(1);
      if (error) throw error;
      const w = data?.[0]; if (!w) return null;
      const days = {};
      (w.plan || []).forEach((d, i) => { days[addDays(String(w.week_start).slice(0, 10), i)] = d.meals; });
      return { days };
    },
  };
  try {
    const out = await zoproDays({ method: req.method, headers: req.headers, query: req.query }, deps);
    res.setHeader("Cache-Control", "no-store");
    return res.status(out.status).json(out.body);
  } catch {
    return res.status(502).json({ error: "upstream error" });
  }
}
