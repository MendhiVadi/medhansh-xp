// Renders the resume page from data.js. Kept in its own file so the site's Content-Security-Policy can refuse inline scripts.
(() => {
  const P = window.PROFILE || {}, L = P.links || {};
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const link = (u) => u ? `<a href="${esc(u)}">${esc(u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>` : "";
  const list = (a) => a?.length ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
  const sec = (t, body) => body ? `<h2>${t}</h2>${body}` : "";
  document.title = `${P.name} - Resume`;
  if (/embed=1/.test(location.search)) document.body.classList.add("embed");
  document.getElementById("r").innerHTML = `
    <header><div><h1>${esc(P.name)}</h1><div class="role">${esc(P.role)}${P.subtitle ? " · " + esc(P.subtitle) : ""}</div><div class="muted">${esc(P.location)}</div></div>
      <div class="contact">${L.email ? `<a href="mailto:${esc(L.email)}">${esc(L.email)}</a><br>` : ""}${[L.linkedin, L.github, L.website, L.yapless].filter(Boolean).map(link).join("<br>")}<br><a href="https://medhansh-xp.vercel.app/">medhansh-xp.vercel.app</a></div></header>
    ${sec("Summary", `<p>${esc(P.summary || (P.bio || []).join(" "))}</p>`)}
    ${sec("Experience", (P.experience || []).map((x) => `<div class="item"><div class="row"><b>${esc(x.title)} - ${esc(x.org)}</b><span class="muted">${esc(x.years)}</span></div>${x.location ? `<div class="muted">${esc(x.location)}</div>` : ""}${list(x.points)}</div>`).join(""))}
    ${sec("Projects", (P.projects || []).filter((p) => p.resume !== false).map((p) => `<div class="item"><div class="row"><b>${esc(p.name)}</b><span class="muted">${esc((p.stack || []).join(" · "))}</span></div><p>${esc(p.desc)}</p>${[p.github, p.url].filter(Boolean).length ? `<div class="muted">${[p.github, p.url].filter(Boolean).map(link).join(" &nbsp;|&nbsp; ")}</div>` : ""}</div>`).join(""))}
    ${sec("Education", (P.education || []).map((e) => `<div class="item"><div class="row"><b>${esc(e.school)}</b><span class="muted">${esc(e.years)}</span></div><div>${esc(e.degree)}${e.detail ? ` <span class="muted">· ${esc(e.detail)}</span>` : ""}</div>${list(e.points)}</div>`).join(""))}
    ${sec("Skills", Object.keys(P.skills || {}).length ? `<div class="skills">${Object.entries(P.skills).map(([k, v]) => `<div><b>${esc(k)}:</b> ${(v || []).map(esc).join(", ")}</div>`).join("")}</div>` : "")}
    ${sec("Honors & Awards", P.achievements?.length ? `<ul class="two">${P.achievements.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : "")}
    ${sec("Certifications", list(P.certifications))}
    ${sec("Languages", P.languages?.length ? `<p>${P.languages.map(esc).join(" · ")}</p>` : "")}`;
})();
  
