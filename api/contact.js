// POST { idToken, name, email, subject, message, website }
// Checks the visitor's Firebase ID token (from the emailed link) matches the email, then emails the message to the site owner. "website" is a hidden honeypot field.
import { foreign, configured, mailer, firebase, siteOrigin, send, body, str, esc, EMAIL, PHONE, throttled, overLimit, visitor } from "./_mail.js";

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return send(res, 405, { error: "Method not allowed" }); }
  if (foreign(req)) return send(res, 403, { error: "This form only works on the portfolio itself." });
  if (!configured()) return send(res, 503, { error: "Contact email isn't set up yet." });
  const b = body(req);
  if (str(b.website, 200)) return send(res, 200, { ok: true });
  const m = { name: str(b.name, 80), email: str(b.email, 120), phone: str(b.phone, 20), via: b.via === "phone" ? "phone" : "email", subject: str(b.subject, 140), message: str(b.message, 4000) };
  const errors = {};
  if (!m.name) errors.name = "Please enter your name.";
  if (!EMAIL.test(m.email)) errors.email = "Please enter a valid email address.";
  if (m.via === "phone" && !PHONE.test(m.phone)) errors.phone = "Please enter a valid phone number.";
  if (!m.subject) errors.subject = "Please add a subject.";
  if (m.message.length < 5) errors.message = "Please write a message.";
  if (Object.keys(errors).length) return send(res, 400, { error: "Please fix the highlighted fields.", errors });
  if (throttled(req, "contact-verify", 8, 15 * 60 * 1000) || (await overLimit("contact-ip:" + visitor(req), 20, 3600000))) return send(res, 429, { error: "Too many attempts. Try again later." });
  // the visitor opened Firebase's emailed link, which gave them an ID token; it must be for exactly this address
  let user;
  try { user = (await firebase("lookup", { idToken: str(b.idToken, 4000) }, siteOrigin(req))).users?.[0]; } catch { user = null; }
  if (!user?.emailVerified || String(user.email).toLowerCase() !== m.email.toLowerCase()) return send(res, 400, { error: "Your email isn't verified, or the link expired. Verify it again.", reverify: true });
  // counted only once the address is proven, so nobody can use up someone else's allowance
  if (await overLimit("contact-to:" + m.email.toLowerCase(), 5, 3600000)) return send(res, 429, { error: "Too many messages from this address. Try again later." });
  const reach = m.via === "phone" ? `Phone: ${m.phone} (preferred)\nEmail: ${m.email} (verified)` : `Email: ${m.email} (verified)${m.phone ? `\nPhone: ${m.phone}` : ""}`;
  try {
    await mailer().sendMail({
      from: `"Portfolio contact" <${process.env.GMAIL_USER}>`,
      to: EMAIL.test(process.env.CONTACT_TO || "") ? process.env.CONTACT_TO : process.env.GMAIL_USER,
      replyTo: { name: m.name, address: m.email },
      subject: `[Portfolio] ${m.subject}`,
      text: `${m.message}\n\n— ${m.name}\n${reach}\nPrefers: ${m.via}`,
      html: `<div style="font:14px Tahoma,Arial,sans-serif;color:#222"><p style="white-space:pre-wrap">${esc(m.message)}</p><hr><p><b>${esc(m.name)}</b><br>${esc(reach).replace(/\n/g, "<br>")}<br>Prefers to be contacted by <b>${m.via}</b></p></div>`,
    });
    return send(res, 200, { ok: true });
  } catch (e) {
    console.error("contact mail", e.message);
    return send(res, 502, { error: "Couldn't deliver the message. Please try again." });
  }
}
