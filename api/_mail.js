// Shared helpers for the contact functions (files starting with "_" are not routes on Vercel).
// Mail goes out through Gmail SMTP with an App Password:
//   GMAIL_USER          the Gmail address that sends (and receives) the mail
//   GMAIL_APP_PASSWORD  a 16-character App Password from myaccount.google.com/apppasswords
//   CONTACT_TO          optional: where verified messages are delivered (defaults to GMAIL_USER)
// The visitor's email is verified by Firebase Auth's sign-in link (api/otp.js asks Firebase to send it; api/contact.js checks the proof).
import nodemailer from "nodemailer";
import { createHmac } from "node:crypto";

export const configured = () => !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);

let transport;
export const mailer = () => (transport ||= nodemailer.createTransport({ service: "gmail", auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } }));

// a browser calling from another site (a copy of this one, say); this site's own pages are always same-origin
export const foreign = (req) => { const s = req.headers?.["sec-fetch-site"]; return !!s && s !== "same-origin"; };
export const send = (res, status, body) => { res.setHeader("Cache-Control", "no-store"); res.status(status).json(body); };
export const body = (req) => (req.body && typeof req.body === "object" ? req.body : (() => { try { return JSON.parse(req.body || "{}"); } catch { return {}; } })());
export const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Best-effort per-instance throttle (serverless instances are short-lived, so this only stops bursts)
const hits = new Map();
export function limited(k, max, windowMs) {
  const now = Date.now(), h = (hits.get(k) || []).filter((t) => now - t < windowMs);
  h.push(now); hits.set(k, h);
  return h.length > max;
}
export const throttled = (req, key, max, windowMs) => limited(key + ":" + String(req.headers["x-forwarded-for"] || "?").split(",")[0].trim(), max, windowMs);

const KEY = "AIzaSyAHb5rOYR0knifNMFUfh6RQZpvj4kkJu5M"; // the Firebase web key is public by design; firestore.rules is the gatekeeper

// A limit that survives restarts and spans instances: one counter per key and time window in Firestore, under a keyed
// hash so no address is stored. If Firestore can't answer, the request goes ahead: the burst throttle above still applies.
export const visitor = (req) => String(req.headers["x-forwarded-for"] || "?").split(",")[0].trim();
// "strict" is for sends that cost someone else something (verification emails): when the counter can't be read, refuse.
export async function overLimit(key, max, windowMs, strict = false) {
  const LIMITS = "https://firestore.googleapis.com/v1/projects/resume-41921/databases/(default)/documents/limits/";
  const bucket = Math.floor(Date.now() / windowMs);
  const id = createHmac("sha256", process.env.GMAIL_APP_PASSWORD || "xp-limits").update(`${key}|${bucket}`).digest("hex").slice(0, 40);
  const call = (opt = {}, q = "") => fetch(`${LIMITS}${id}?key=${KEY}${q}`, { ...opt, headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(2000) });
  const save = (n, exp, q) => call({ method: "PATCH", body: JSON.stringify({ fields: { n: { integerValue: String(n) }, exp: { integerValue: String(exp) } } }) }, q);
  try {
    // two tries: a request that loses a race to the same counter reads it again
    for (let i = 0; i < 2; i++) {
      const cur = await call();
      if (cur.status === 404) { if ((await save(1, (bucket + 1) * windowMs, "&currentDocument.exists=false")).ok) return false; continue; }
      if (!cur.ok) return strict;
      const j = await cur.json(), n = Number(j.fields.n.integerValue);
      if (n >= max) return true;
      if ((await save(n + 1, Number(j.fields.exp.integerValue), `&currentDocument.updateTime=${encodeURIComponent(j.updateTime)}`)).ok) return false;
    }
  } catch { return strict; }
  return strict;
}

// Firebase Auth (REST). The verification email is Firebase's sign-in link, sent from noreply@<project>.firebaseapp.com.
export const siteOrigin = (req) => `${/^localhost|^127\./.test(String(req.headers.host)) ? "http" : "https"}://${req.headers.host}`;
export async function firebase(method, payload, origin) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${method}?key=${KEY}`, { method: "POST", headers: { "Content-Type": "application/json", Referer: origin + "/" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || "firebase " + r.status);
  return j;
}
