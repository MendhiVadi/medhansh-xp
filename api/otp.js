// POST { email, sid } -> Firebase emails the visitor a sign-in link (from noreply@<project>.firebaseapp.com).
// The link opens /verify.html, which finishes the sign-in and hands the proof to the waiting contact window through "sid".
// GET -> { enabled } so the site knows whether contact is available.
import { foreign, configured, firebase, siteOrigin, send, body, str, EMAIL, throttled, limited, overLimit, visitor } from "./_mail.js";

export default async function handler(req, res) {
  if (req.method === "GET") return send(res, 200, { enabled: configured() });
  if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return send(res, 405, { error: "Method not allowed" }); }
  if (foreign(req)) return send(res, 403, { error: "This form only works on the portfolio itself." });
  if (!configured()) return send(res, 503, { error: "Contact isn't set up yet." });
  const b = body(req), email = str(b.email, 120), sid = str(b.sid, 64);
  if (!EMAIL.test(email)) return send(res, 400, { error: "Please enter a valid email address.", field: "email" });
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(sid)) return send(res, 400, { error: "Something went wrong. Reload and try again." });
  const to = email.toLowerCase();
  if (throttled(req, "otp", 5, 15 * 60 * 1000) || limited("otp-to:" + to, 3, 15 * 60 * 1000)) return send(res, 429, { error: "Too many emails requested. Try again in a few minutes." });
  if ((await overLimit("otp-to:" + to, 6, 3600000, true)) || (await overLimit("otp-ip:" + visitor(req), 15, 3600000, true))) return send(res, 429, { error: "Too many emails requested. Try again later." });
  const origin = siteOrigin(req);
  try {
    await firebase("sendOobCode", { requestType: "EMAIL_SIGNIN", email, canHandleCodeInApp: true, continueUrl: `${origin}/verify.html?s=${sid}&e=${encodeURIComponent(email)}` }, origin);
    return send(res, 200, { ok: true });
  } catch (e) {
    console.error("otp send", e.message);
    return send(res, 502, { error: "Couldn't send the verification email. Please try again." });
  }
}
