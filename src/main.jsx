import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

// Day one after a data reset in Supabase. Anything this device remembered about the old plans
// (the shop and pantry "already checked today" flags, cached database reads in the service
// worker) is dropped once, so the first open shows the database and nothing else. His settings
// (hv-prefs), the sign-in and the profile are untouched. Bump EPOCH after any future reset.
const EPOCH = "2026-12-reset";
try {
  if (localStorage.getItem("hv-epoch") !== EPOCH) {
    ["hv_pantry_check", "hv_shop_check"].forEach((k) => localStorage.removeItem(k));
    if (window.caches) caches.keys().then((ks) => ks.filter((k) => k.endsWith("-data")).forEach((k) => caches.delete(k)));
    localStorage.setItem("hv-epoch", EPOCH);
  }
} catch {}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
