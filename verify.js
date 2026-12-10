// Finishes the emailed sign-in link and hands the proof to the waiting Contact Me window. Kept in its own file so the site's Content-Security-Policy can refuse inline scripts.
(async () => {
  const KEY = "AIzaSyAHb5rOYR0knifNMFUfh6RQZpvj4kkJu5M", PROJECT = "resume-41921";
  const q = new URLSearchParams(location.search), sid = q.get("s") || "", email = q.get("e") || "", code = q.get("oobCode") || "";
  const $ = (id) => document.getElementById(id);
  const show = (ic, h, t, back) => { $("ic").textContent = ic; $("h").textContent = h; $("t").textContent = t; $("back").hidden = !back; };
  history.replaceState(null, "", location.pathname);
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(sid) || !email || !code || q.get("mode") !== "signIn") return show("⚠️", "This link isn't valid", "Open Contact Me on the site and ask for a new verification email.", true);
  // nothing is used up until a person clicks: email security scanners open links and run scripts, but don't press buttons
  show("✉️", "Confirm your email", `Verify ${email} so your message can be sent? Only press this if you asked for this email yourself.`, false);
  $("go").hidden = false;
  await new Promise((ok) => $("go").addEventListener("click", ok, { once: true }));
  $("go").hidden = true; show("⏳", "Verifying your email…", "One moment.", false);
  let handoff = false;
  try {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithEmailLink?key=${KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, oobCode: code }) });
    const j = await r.json();
    if (!r.ok || !j.idToken) throw new Error(j.error?.message || "failed");
    handoff = true;
    const w = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/verify?documentId=${sid}&key=${KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields: { email: { stringValue: j.email }, idToken: { stringValue: j.idToken }, exp: { integerValue: String(Date.now() + 50 * 60 * 1000) } } }) });
    if (!w.ok) throw new Error("HANDOFF");
    show("✅", "Email verified", "You can close this tab. The Contact Me window you left open will unlock by itself so you can send your message.", true);
  } catch (e) {
    if (handoff) return show("⚠️", "Verified, but the contact window didn't get it", "Please go back to Contact Me and ask for a new verification email.", true);
    show("⚠️", "This link has expired", "It may have been used already or is older than an hour. Open Contact Me and ask for a new one.", true);
  }
})();
