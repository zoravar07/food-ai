// api/zopro/summary.js — GET /api/zopro/summary
// Read-only summary for Zopro: today, spend, 7 and 30 day trends. Same Bearer key and the same
// Supabase service key as /api/zopro/days, every query filtered to ZOPRO_USER_ID. Neither key is
// ever logged or returned. /api/zopro/days is not touched.
import { createClient } from "@supabase/supabase-js";
import { zoproSummary } from "../../src/lib/zoproSummary.js";
import { addDays } from "../../src/lib/zopro.js";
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
      const { data, error } = await db.from("meal_logs").select("id,log_date,slot,status,meal_name,kcal,protein,note,eaten_at,timezone,meal_slot,category")
        .eq("user_id", ZOPRO_USER_ID).gte("eaten_at", from.toISOString()).lt("eaten_at", to.toISOString());
      if (error) throw error;
      return data;
    },
    async getProfile() {
      const { data, error } = await db.from("profile").select("*").eq("user_id", ZOPRO_USER_ID).maybeSingle();
      if (error) throw error;
      const p = data || {};
      return { where_am_i: p.where_am_i, budget_cap: p.budget_cap, targets: targetsFor(p, p.target_override || {}) };
    },
    async getPlan() {
      const { data, error } = await db.from("weeks").select("week_start,plan").eq("user_id", ZOPRO_USER_ID).order("created_at", { ascending: false }).limit(1);
      if (error) throw error;
      const w = data?.[0]; if (!w) return null;
      const days = {};
      (w.plan || []).forEach((d, i) => { days[addDays(String(w.week_start).slice(0, 10), i)] = d.meals; });
      return { days };
    },
    async fetchShops(since) {
      const { data, error } = await db.from("grocery_shops").select("shop_date,created_at,estimated_total,actual_total,kind:items->>kind").eq("user_id", ZOPRO_USER_ID).gte("shop_date", since);
      if (error) throw error;
      return data;
    },
  };
  try {
    const out = await zoproSummary({ method: req.method, headers: req.headers }, deps);
    res.setHeader("Cache-Control", "no-store");
    return res.status(out.status).json(out.body);
  } catch {
    return res.status(502).json({ error: "upstream error" });
  }
}
