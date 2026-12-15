// Kommentare und Reaktionen über Supabase (REST, ohne Anmeldung für Besucher)
window.Social = (() => {
  "use strict";
  const cfg = (window.TRIP && window.TRIP.supabase) || {};
  const EMOJIS = ["❤️", "😍", "😂", "😮", "🙌"];
  const enabled = !!(cfg.url && cfg.key);
  const H = { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ago = iso => {
    const m = Math.round((Date.now() - new Date(iso)) / 6e4);
    if (m < 1) return "gerade eben";
    if (m < 60) return `vor ${m} Min.`;
    const h = Math.round(m / 60);
    if (h < 24) return `vor ${h} Std.`;
    return new Date(iso).toLocaleDateString("de-AT", { day: "numeric", month: "short" });
  };
  const mine = () => JSON.parse(localStorage.getItem("thai-reacted") || "{}");
  const saveMine = o => localStorage.setItem("thai-reacted", JSON.stringify(o));

  async function api(path, opts = {}) {
    const r = await fetch(`${cfg.url}/rest/v1/${path}`, { ...opts, headers: { ...H, ...(opts.headers || {}) } });
    if (!r.ok) throw new Error(await r.text());
    return r.status === 204 ? null : r.json();
  }

  function commentHTML(c, fresh) {
    return `<li class="comment${fresh ? " fresh" : ""}"><div class="c-head"><b>${esc(c.name)}</b><span>${ago(c.created_at)}</span></div><p>${esc(c.body)}</p></li>`;
  }

  async function init() {
    const boxes = [...document.querySelectorAll(".social[data-entry]")];
    if (!enabled || !boxes.length) return;
    const ids = boxes.map(b => b.dataset.entry);
    const list = ids.map(encodeURIComponent).join(",");
    let comments = [], reactions = [];
    try {
      [comments, reactions] = await Promise.all([
        api(`comments?select=*&entry_id=in.(${list})&order=created_at.asc`),
        api(`reactions?select=*&entry_id=in.(${list})`)
      ]);
    } catch (e) { console.warn("Kommentare nicht erreichbar", e); }

    boxes.forEach(box => {
      const id = box.dataset.entry;
      const my = mine()[id] || [];
      const counts = Object.fromEntries(reactions.filter(r => r.entry_id === id).map(r => [r.emoji, r.count]));
      const cs = comments.filter(c => c.entry_id === id);
      box.innerHTML = `
        <div class="reacts">${EMOJIS.map(e => `
          <button class="react${my.includes(e) ? " on" : ""}" data-e="${e}" aria-label="Reaktion ${e}">
            <span class="re">${e}</span><span class="rc">${counts[e] || ""}</span></button>`).join("")}
          <button class="c-toggle" aria-expanded="false">💬 <span class="cc">${cs.length || ""}</span> ${cs.length === 1 ? "Kommentar" : "Kommentare"}</button>
        </div>
        <div class="c-panel"><div class="c-inner">
          <ul class="c-list">${cs.map(c => commentHTML(c)).join("")}</ul>
          <form class="c-form">
            <input name="name" placeholder="Dein Name" maxlength="40" required value="${esc(localStorage.getItem("thai-name") || "")}">
            <textarea name="body" placeholder="Schreib uns was …" maxlength="1000" rows="2" required></textarea>
            <button type="submit">Senden</button>
          </form>
        </div></div>`;

      // Reaktionen
      box.querySelectorAll(".react").forEach(btn => btn.addEventListener("click", async () => {
        const e = btn.dataset.e, all = mine(), arr = all[id] || [];
        const on = !arr.includes(e), delta = on ? 1 : -1;
        const rc = btn.querySelector(".rc");
        const before = +rc.textContent || 0;
        rc.textContent = Math.max(0, before + delta) || "";
        btn.classList.toggle("on", on);
        btn.classList.remove("pop"); void btn.offsetWidth; btn.classList.add("pop");
        if (on) burst(btn, e);
        all[id] = on ? [...arr, e] : arr.filter(x => x !== e); saveMine(all);
        try {
          const n = await api("rpc/react", { method: "POST", body: JSON.stringify({ p_entry: id, p_emoji: e, p_delta: delta }) });
          rc.textContent = n || "";
        } catch { rc.textContent = before || ""; btn.classList.toggle("on", !on); all[id] = arr; saveMine(all); }
      }));

      // Kommentare auf/zu
      const tg = box.querySelector(".c-toggle"), panel = box.querySelector(".c-panel");
      tg.addEventListener("click", () => {
        const open = !box.classList.contains("open");
        box.classList.toggle("open", open);
        tg.setAttribute("aria-expanded", open);
        if (open) setTimeout(() => box.querySelector(cs.length ? "textarea" : "input").focus({ preventScroll: true }), 350);
      });

      // Kommentar senden
      const form = box.querySelector(".c-form");
      form.addEventListener("submit", async ev => {
        ev.preventDefault();
        const name = form.name.value.trim(), body = form.body.value.trim();
        if (!name || !body) return;
        const btn = form.querySelector("button");
        btn.disabled = true; btn.textContent = "…";
        try {
          const [c] = await api("comments", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ entry_id: id, name, body }) });
          localStorage.setItem("thai-name", name);
          box.querySelector(".c-list").insertAdjacentHTML("beforeend", commentHTML(c, true));
          form.body.value = "";
          const cc = box.querySelector(".cc"); cc.textContent = (+cc.textContent || 0) + 1;
          btn.textContent = "Danke! 🧡";
        } catch { btn.textContent = "Fehler, nochmal?"; }
        setTimeout(() => { btn.disabled = false; btn.textContent = "Senden"; }, 1800);
      });
    });
  }

  // Kleine Emoji-Explosion
  function burst(el, e) {
    const r = el.getBoundingClientRect();
    for (let i = 0; i < 6; i++) {
      const s = document.createElement("span");
      s.className = "burst"; s.textContent = e;
      const a = (Math.PI * 2 * i) / 6 + Math.random() * .5, d = 30 + Math.random() * 25;
      s.style.left = r.left + r.width / 2 + "px"; s.style.top = r.top + r.height / 2 + "px";
      s.style.setProperty("--x", Math.cos(a) * d + "px"); s.style.setProperty("--y", Math.sin(a) * d - 20 + "px");
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 800);
    }
  }

  return { init, enabled };
})();
