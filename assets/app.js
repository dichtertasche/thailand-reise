(() => {
  "use strict";
  const T = window.TRIP;
  // SHA-256 von "0000". Neues Passwort: Hash erzeugen und hier eintragen.
  const PASS_HASH = "9af15b336e6a9619928537df30b2e6a2376569fcf9d7e773eccede65606529a0";
  const KEY = "thai-ok";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  /* ---------------- Passwort ---------------- */
  async function sha256(str) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
  }

  function unlock() {
    document.body.classList.remove("locked");
    $("#gate").classList.add("out");
    $("#app").removeAttribute("aria-hidden");
    setTimeout(() => $("#gate").remove(), 900);
    start();
  }

  function setupGate() {
    if (localStorage.getItem(KEY) === PASS_HASH) return unlock();
    const inputs = $$("#pin input");
    inputs[0].focus();
    inputs.forEach((inp, i) => {
      inp.addEventListener("input", () => {
        inp.value = inp.value.replace(/\D/g, "").slice(-1);
        if (inp.value && i < inputs.length - 1) inputs[i + 1].focus();
        check();
      });
      inp.addEventListener("keydown", e => {
        if (e.key === "Backspace" && !inp.value && i > 0) inputs[i - 1].focus();
      });
      inp.addEventListener("paste", e => {
        const digits = (e.clipboardData.getData("text").match(/\d/g) || []).slice(0, 4);
        if (!digits.length) return;
        e.preventDefault();
        digits.forEach((d, k) => inputs[k] && (inputs[k].value = d));
        check();
      });
    });
    async function check() {
      const code = inputs.map(x => x.value).join("");
      if (code.length < inputs.length) return;
      if (await sha256(code) === PASS_HASH) {
        localStorage.setItem(KEY, PASS_HASH);
        unlock();
      } else {
        const pin = $("#pin");
        pin.classList.remove("shake"); void pin.offsetWidth; pin.classList.add("shake");
        $("#gate-error").textContent = "Leider falsch, versuch's nochmal.";
        inputs.forEach(x => (x.value = ""));
        inputs[0].focus();
      }
    }
  }

  /* ---------------- Hilfen ---------------- */
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const todayISO = () => new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD lokal
  const reached = () => {
    const t = todayISO();
    const r = T.stops.filter(s => s.date <= t);
    return r.length ? r : [T.stops[0]];
  };
  const currentStop = () => [...reached()].reverse().find(s => !s.via) || T.stops[0];

  function km(a, b) {
    const R = 6371, rad = x => x * Math.PI / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // Sanft gebogene Linie zwischen zwei Punkten (für Flüge)
  function arc(a, b, n = 80) {
    const mx = (a.lat + b.lat) / 2, my = (a.lng + b.lng) / 2;
    const dx = b.lat - a.lat, dy = b.lng - a.lng;
    const c = { lat: mx + dy * 0.18, lng: my - dx * 0.18 };
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      pts.push([u * u * a.lat + 2 * u * t * c.lat + t * t * b.lat, u * u * a.lng + 2 * u * t * c.lng + t * t * b.lng]);
    }
    return pts;
  }

  const fmtDate = iso => new Date(iso).toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long" });

  /* ---------------- Karte ---------------- */
  let map;
  function setupMap() {
    const touch = matchMedia("(pointer: coarse)").matches;
    map = L.map("map", {
      zoomControl: false, attributionControl: true, scrollWheelZoom: false,
      dragging: !touch, tap: false, zoomSnap: 0.25
    });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19
    }).addTo(map);

    const stops = T.stops;
    const small = innerWidth < 600;
    map.fitBounds(L.latLngBounds(stops.map(s => [s.lat, s.lng])), {
      paddingTopLeft: small ? [30, 90] : [80, 80],
      paddingBottomRight: small ? [90, innerHeight * 0.4] : [120, innerHeight * 0.35]
    });

    const cur = currentStop();
    const doneUntil = reached().length - 1;
    const markers = stops.map(s => {
      const cls = ["pin-marker", s.via ? "via" : "", s.id === cur.id ? "current" : ""].join(" ");
      const m = L.marker([s.lat, s.lng], {
        icon: L.divIcon({ className: "", html: `<div class="${cls}"></div>`, iconSize: [16, 16], iconAnchor: [8, 8] })
      }).addTo(map);
      if (!s.via) m.bindTooltip(s.name, { permanent: true, direction: "right", offset: [10, 0], className: "pin-label" });
      return m;
    });

    // Strecke nacheinander zeichnen
    const show = i => { const el = markers[i].getElement()?.firstChild; el && el.classList.add("show"); };
    show(0);
    let seg = 1;
    const drawNext = () => {
      if (seg >= stops.length) return;
      const a = stops[seg - 1], b = stops[seg];
      const pts = b.type === "ground" ? [[a.lat, a.lng], [b.lat, b.lng]] : arc(a, b);
      const future = seg > doneUntil;
      const line = L.polyline([], {
        color: future ? "#b9afa3" : "#e2703a", weight: 2.5, opacity: .9,
        className: future ? "route-line" : "", lineCap: "round"
      }).addTo(map);
      const dur = 1400, t0 = performance.now();
      const step = now => {
        const p = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - p, 3);
        line.setLatLngs(pts.slice(0, Math.max(2, Math.ceil(e * pts.length))));
        if (p < 1) requestAnimationFrame(step);
        else { show(seg); seg++; setTimeout(drawNext, 150); }
      };
      requestAnimationFrame(step);
    };
    setTimeout(drawNext, 700);
    setupPlane();
  }

  /* ---------------- Flug ---------------- */
  const F = T.flight;
  const phase = () => {
    if (!F) return "none";
    const now = Date.now(), d = Date.parse(F.depart), a = Date.parse(F.arrive);
    return now < d ? "before" : now < a ? "flying" : "after";
  };
  const flightProgress = () => Math.min(1, Math.max(0, (Date.now() - Date.parse(F.depart)) / (Date.parse(F.arrive) - Date.parse(F.depart))));

  function flightPath() {
    const ids = [F.from, F.via, F.to].filter(Boolean);
    const st = ids.map(id => T.stops.find(s => s.id === id));
    let pts = [];
    for (let i = 1; i < st.length; i++) pts = pts.concat(arc(st[i - 1], st[i], 120).slice(i > 1 ? 1 : 0));
    // kumulierte Längen für gleichmäßige Bewegung
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + km({ lat: pts[i - 1][0], lng: pts[i - 1][1] }, { lat: pts[i][0], lng: pts[i][1] }));
    return { pts, len };
  }

  function setupPlane() {
    if (phase() !== "flying") return;
    const { pts, len } = flightPath(), total = len[len.length - 1];
    const icon = L.divIcon({ className: "", html: '<div class="plane"><span>✈️</span></div>', iconSize: [34, 34], iconAnchor: [17, 17] });
    const plane = L.marker(pts[0], { icon, zIndexOffset: 1000, interactive: false });
    const trail = L.polyline([], { color: "#e2703a", weight: 3, opacity: 1, lineCap: "round" }).addTo(map);
    const place = (p) => {
      const target = p * total;
      let i = len.findIndex(l => l >= target); if (i < 1) i = 1;
      const f = (target - len[i - 1]) / ((len[i] - len[i - 1]) || 1);
      const a = pts[i - 1], b = pts[i];
      const pos = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      plane.setLatLng(pos);
      trail.setLatLngs(pts.slice(0, i).concat([pos]));
      const A = map.latLngToLayerPoint(a), B = map.latLngToLayerPoint(b);
      const ang = Math.atan2(B.y - A.y, B.x - A.x) * 180 / Math.PI + 45; // Emoji zeigt nach rechts oben
      const el = plane.getElement()?.querySelector("span");
      if (el) el.style.transform = `rotate(${ang}deg)`;
    };
    // Einflug-Animation vom Start bis zur aktuellen Position
    setTimeout(() => {
      plane.addTo(map);
      const goal = flightProgress(), t0 = performance.now(), dur = 2600;
      const step = now => {
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        place(goal * e);
        if (k < 1) requestAnimationFrame(step);
        else setInterval(() => place(flightProgress()), 30000);
      };
      requestAnimationFrame(step);
    }, 700 + 1550 * (T.stops.length - 1));
    map.on("zoomend", () => place(flightProgress()));
  }

  function setupFlightCard() {
    const ph = phase();
    if (ph === "before") {
      $("#now-label").textContent = "Abflug nach Bangkok in";
      $("#now-place").hidden = true;
      const cd = $("#countdown"); cd.hidden = false;
      const unit = (v, l) => `<span class="cd-u"><b>${String(v).padStart(2, "0")}</b><small>${l}</small></span>`;
      let last = "";
      const tick = () => {
        let ms = Date.parse(F.depart) - Date.now();
        if (ms <= 0) { location.reload(); return; }
        const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
        const html = (d ? unit(d, "Tag" + (d > 1 ? "e" : "")) : "") + unit(h, "Std") + unit(m, "Min") + unit(s, "Sek");
        if (html === last) return;
        cd.innerHTML = html; last = html;
        const sec = cd.lastElementChild.querySelector("b"); sec.classList.add("tick");
      };
      tick(); setInterval(tick, 1000);
    } else if (ph === "flying") {
      $("#now-label").textContent = "Gerade sind wir";
      $("#now-place").textContent = "in der Luft ✈️";
      const fl = $("#flight"); fl.hidden = false;
      const upd = () => {
        const p = flightProgress();
        if (p >= 1) { location.reload(); return; }
        fl.style.setProperty("--p", p.toFixed(4));
        const left = Date.parse(F.arrive) - Date.now();
        $("#fl-pct").textContent = `noch ${Math.floor(left / 36e5)} h ${Math.floor(left / 6e4) % 60} min`;
      };
      upd(); setInterval(upd, 30000);
    }
  }

  function flyTo(stopId) {
    const s = T.stops.find(x => x.id === stopId);
    if (!s || !map) return;
    scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(() => map.flyTo([s.lat, s.lng], 11, { duration: 2 }), 400);
  }

  /* ---------------- Jetzt + Zahlen ---------------- */
  const WMO = {
    0: "☀️", 1: "🌤️", 2: "⛅", 3: "☁️", 45: "🌫️", 48: "🌫️", 51: "🌦️", 53: "🌦️", 55: "🌧️",
    61: "🌧️", 63: "🌧️", 65: "🌧️", 80: "🌦️", 81: "🌧️", 82: "⛈️", 95: "⛈️", 96: "⛈️", 99: "⛈️"
  };
  async function setupNow() {
    const s = currentStop(), home = T.stops[0];
    $("#now-place").textContent = s.name;
    // "Dort" = aktueller Ort, oder solange wir noch daheim sind: das nächste Ziel
    const there = s.id !== home.id ? s : T.stops.find(x => !x.via && x.id !== home.id) || s;
    const places = there.id === home.id ? [home] : [there, home];
    const flag = { "Thailand": "🇹🇭", "Österreich": "🇦🇹", "VAE": "🇦🇪" };
    const box = $("#clocks");
    box.innerHTML = places.map((p, i) => `
      <div class="clock${i ? " home" : ""}" data-id="${p.id}">
        <p class="label">${flag[p.country] || "📍"} ${esc(p.name)}</p>
        <p class="big"><span class="c-time">--:--</span> <span class="c-wx"></span></p>
        ${i ? "" : '<p class="c-diff"></p>'}
      </div>`).join("");
    const offset = tz => {
      const d = new Date(), f = z => new Date(d.toLocaleString("en-US", { timeZone: z }));
      return Math.round((f(tz) - f(home.tz || "Europe/Vienna")) / 36e5);
    };
    const tick = () => places.forEach(p => {
      const el = box.querySelector(`[data-id="${p.id}"]`);
      el.querySelector(".c-time").textContent = new Date().toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit", timeZone: p.tz || "Europe/Vienna" });
      const diff = el.querySelector(".c-diff");
      if (diff && p.id !== home.id) { const o = offset(p.tz); diff.textContent = o ? `${o > 0 ? "+" : ""}${o} h zu Wien` : "gleiche Zeit wie Wien"; }
    });
    tick(); setInterval(tick, 15000);
    places.forEach(async p => {
      try {
        const d = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lng}&current=temperature_2m,weather_code&timezone=auto`).then(r => r.json());
        box.querySelector(`[data-id="${p.id}"] .c-wx`).textContent = `${WMO[d.current.weather_code] || "🌡️"} ${Math.round(d.current.temperature_2m)}°`;
      } catch { /* ohne Wetter weiter */ }
    });
  }


  function setupStats() {
    const r = reached();
    let dist = 0;
    for (let i = 1; i < r.length; i++) dist += km(r[i - 1], r[i]);
    const days = Math.max(0, Math.floor((new Date(todayISO()) - new Date(T.start)) / 864e5) + 1);
    const places = r.filter(s => !s.via && s !== T.stops[0]).length;
    const vals = { days, km: Math.round(dist), places };
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      io.disconnect();
      $$("[data-count]").forEach(el => {
        const to = vals[el.dataset.count], t0 = performance.now(), dur = 1600;
        const f = now => {
          const p = Math.min(1, (now - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - p, 4)));
          el.textContent = v.toLocaleString("de-AT");
          if (p < 1) requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      });
    }), { threshold: .4 });
    io.observe($("#stats"));
  }

  /* ---------------- Tagebuch ---------------- */

  function renderFeed() {
    const feed = $("#feed");
    const entries = [...T.entries].sort((a, b) => b.date.localeCompare(a.date));
    feed.innerHTML = entries.map(e => {
      const n = e.photos.length;
      const photos = n ? `<div class="photos n${Math.min(n, 4)}">${e.photos.map(p => `
        <figure class="photo"><img loading="lazy" src="${esc(p.src)}" alt="${esc(p.caption)}">
        ${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ""}</figure>`).join("")}</div>` : "";
      return `<article class="day" id="${esc(e.id)}">
        <span class="day-dot"></span>
        <div class="day-meta"><span>${fmtDate(e.date)}</span>
          ${e.place ? `<button class="chip" data-stop="${esc(e.stop)}">📍 ${esc(e.place)}</button>` : ""}</div>
        <h3>${esc(e.title)}</h3>
        <p class="day-text">${esc(e.text)}</p>
        ${photos}
        <div class="social" data-entry="${esc(e.id)}"></div>
      </article>`;
    }).join("");

    $$(".chip", feed).forEach(c => c.addEventListener("click", () => flyTo(c.dataset.stop)));
    $$(".photo", feed).forEach(f => f.addEventListener("click", () => openLightbox(f)));
    window.Social && window.Social.init();
  }

  function openLightbox(fig) {
    const lb = $("#lightbox"), img = fig.querySelector("img");
    $("img", lb).src = img.src;
    $("figcaption", lb).textContent = img.alt;
    lb.hidden = false;
  }
  function setupLightbox() {
    const lb = $("#lightbox");
    const close = () => (lb.hidden = true);
    lb.addEventListener("click", e => { if (e.target === lb || e.target.classList.contains("lb-close")) close(); });
    addEventListener("keydown", e => e.key === "Escape" && close());
  }

  /* ---------------- Scroll-Bewegung ---------------- */
  function setupMotion() {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { threshold: .15, rootMargin: "0px 0px -8% 0px" });
    $$(".reveal, .day").forEach(el => io.observe(el));

    const feed = $("#feed");
    const onScroll = () => {
      const r = feed.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (innerHeight * 0.7 - r.top) / r.height));
      feed.style.setProperty("--progress", p.toFixed(3));
      // leichter Parallax-Effekt auf der Karte
      const y = Math.min(scrollY, innerHeight);
      $("#map").style.transform = `translateY(${y * 0.35}px)`;
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------------- Start ---------------- */
  let started = false;
  function start() {
    if (started) return; started = true;
    setupMap();
    renderFeed();
    setupNow();
    setupFlightCard();
    setupStats();
    setupLightbox();
    setupMotion();
  }

  setupGate();
})();
