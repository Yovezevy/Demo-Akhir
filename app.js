/**
 * ============================================================================
 * app.js — Pengendali Utama SuroboyoRoute (MapLibre 2D/3D + Simulasi)
 * ============================================================================
 * Dibagi menjadi 5 bagian ringkas agar mudah dijelaskan saat demo:
 *   1. State & Data Skenario
 *   2. Navigasi Halaman (SPA) & Tema
 *   3. Daftar Multi-Tujuan (Tambah, Hapus, Urutkan) & Hitung Rute
 *   4. Peta Interaktif 2D & Visual 3D WebGL (MapLibre + Gedung 3D)
 *   5. Simulasi Video Interaktif (Sesuai Urutan vs Otomatis Greedy)
 */

(() => {
  const { NODES, PLACES = [], createDefaultGraph } = window.SurabayaData;
  const {
    connectCustomPoint, solveSequentialMultiStop, solveGreedyMultiStop
  } = window.SurabayaAlgorithms;

  // Gabungan 16 titik jaringan + 31 tempat populer Surabaya untuk pencarian instan
  const LOCAL_PLACES = [
    ...Object.entries(NODES).map(([name, m]) => ({ name, lat: m.lat, lon: m.lon, desc: `${m.region} • ${m.desc}` })),
    ...PLACES
  ];

  // --------------------------------------------------------------------------
  // 1. STATE & DATA SKENARIO
  // --------------------------------------------------------------------------
  const MULTI_SCENARIOS = [
    { title: "Kurir Pusat ke Timur & Bandara", desc: "Tunjungan -> Juanda -> Gubeng -> ITS", origin: "Tunjungan", destinations: ["Bandara Juanda", "Stasiun Gubeng", "ITS Sukolilo"] },
    { title: "Pelabuhan ke Selatan & Utara",   desc: "Perak -> Waru -> Kota Lama -> Kenjeran", origin: "Tanjung Perak", destinations: ["Bundaran Waru", "Kota Lama", "Kenjeran"] },
    { title: "Antar Barat ke Tenggara",       desc: "CitraLand -> Rungkut -> Wiyung -> Satelit", origin: "CitraLand", destinations: ["Rungkut (SIER)", "Wiyung", "Bundaran Satelit"] },
    { title: "Keliling Pusat & Jembatan",     desc: "Tugu Pahlawan -> Suramadu -> KBS -> Kota Lama", origin: "Tugu Pahlawan", destinations: ["Suramadu", "Kebun Binatang (KBS)", "Kota Lama"] }
  ];

  const BOUNDS = { latMax: -7.192, latMin: -7.392, lonMin: 112.630, lonMax: 112.820 };

  const state = {
    graph: createDefaultGraph(),
    view: "home",
    origin: "Tunjungan",
    destinations: ["Bandara Juanda", "Stasiun Gubeng", "ITS Sukolilo"],
    orderMode: "greedy",   // "sequential" | "greedy"
    is3d: true,
    basemap: "street",     // "street" | "satellite"
    orbit3d: false,
    pickingOrigin: false,
    pinCount: 1,
    seqResult: null,
    greedyResult: null,
    activeResult: null,
    map: null,
    mapReady: false,
    markers: [],
    courierMarker: null,
    animProgress: 0,
    mapRafId: null,
    videoSim: { playing: false, progress: 0, speed: 1, rafId: null, lastTs: 0, seq: null, greedy: null, skipped: false }
  };

  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => { el.hidden = true; }, 2500);
  }

  // --------------------------------------------------------------------------
  // 2. NAVIGASI HALAMAN (SPA) & TEMA
  // --------------------------------------------------------------------------
  function navigateTo(viewName) {
    const valid = ["home", "rute", "penjelasan"].includes(viewName) ? viewName : "home";
    state.view = valid;

    document.querySelectorAll(".app-view").forEach((s) => { s.hidden = s.id !== `view-${valid}`; });
    document.querySelectorAll(".site-menu a").forEach((a) => {
      if (a.dataset.view === valid) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    $("site-menu").classList.remove("open");
    $("menuButton").setAttribute("aria-expanded", "false");

    if (valid === "rute") {
      initMap();
      setTimeout(() => { state.map?.resize(); updateMapLayers(); startMapAnimation(); }, 60);
    } else {
      stopMapAnimation();
    }

    if (valid === "penjelasan") { prepareVideoScenario(); drawVideoFrame(); }
    else pauseVideoSim();
  }

  function initNavAndTheme() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    $("btnTheme").addEventListener("click", () => {
      const next = meta.content === "dark" ? "light" : "dark";
      meta.content = next;
      try { localStorage.setItem("color-scheme", next); } catch {}
      if (state.view === "penjelasan") drawVideoFrame();
    });

    $("menuButton").addEventListener("click", () => {
      const open = $("site-menu").classList.toggle("open");
      $("menuButton").setAttribute("aria-expanded", String(open));
    });

    document.querySelectorAll("[data-view], [data-nav]").forEach((el) => {
      el.addEventListener("click", (e) => { e.preventDefault(); navigateTo(el.dataset.view || el.dataset.nav); });
    });
    window.addEventListener("hashchange", () => navigateTo(window.location.hash.replace("#", "")));
  }

  function renderHome() {
    $("placesDatalist").innerHTML = LOCAL_PLACES
      .map((p) => `<option value="${esc(p.name)}">${esc(p.desc)}</option>`)
      .join("");

    // Gambar graf tipis di belakang judul Home
    const toXY = (lat, lon) => ({
      x: 40 + ((lon - BOUNDS.lonMin) / (BOUNDS.lonMax - BOUNDS.lonMin)) * 560,
      y: 25 + ((BOUNDS.latMax - lat) / (BOUNDS.latMax - BOUNDS.latMin)) * 310
    });
    let svg = "";
    state.graph.getUniqueEdges().forEach((e) => {
      const a = toXY(state.graph.nodes.get(e.from).lat, state.graph.nodes.get(e.from).lon);
      const b = toXY(state.graph.nodes.get(e.to).lat, state.graph.nodes.get(e.to).lon);
      svg += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" class="hero-backdrop-edge" />`;
    });
    state.graph.getNodeNames().forEach((n) => {
      const p = toXY(state.graph.nodes.get(n).lat, state.graph.nodes.get(n).lon);
      svg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" class="hero-backdrop-node" />`;
    });
    $("homeBackdropSvg").innerHTML = svg;

    // Render 4 kartu skenario di Home
    $("homePopularGrid").innerHTML = MULTI_SCENARIOS.map((sc, i) => {
      const s = solveSequentialMultiStop(state.graph, sc.origin, sc.destinations);
      const g = solveGreedyMultiStop(state.graph, sc.origin, sc.destinations);
      return `
        <button type="button" class="popular-card" data-sc="${i}">
          <span class="popular-route-title">${esc(sc.title)}</span>
          <span class="popular-route-sub">${esc(sc.desc)}</span>
          <span class="popular-route-meta">Urutan ${s.totalDistance} km • Greedy ${g.totalDistance} km</span>
        </button>`;
    }).join("");

    $("homePopularGrid").querySelectorAll(".popular-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sc = MULTI_SCENARIOS[Number(btn.dataset.sc)];
        state.origin = sc.origin;
        state.destinations = [...sc.destinations];
        $("searchOrigin").value = state.origin;
        renderDestinationsList();
        calculateAndRender();
        navigateTo("rute");
      });
    });
  }

  // --------------------------------------------------------------------------
  // 3. PENCARIAN LOKASI OTOMATIS, DAFTAR MULTI-TUJUAN & PERHITUNGAN RUTE
  // --------------------------------------------------------------------------
  /** Pastikan lokasi hasil pencarian tersambung otomatis ke graf jalan */
  function ensurePlaceInGraph(place) {
    if (!place || !place.name) return;
    if (!state.graph.hasNode(place.name)) {
      connectCustomPoint(state.graph, place.name, place.lat, place.lon, place.desc || "Surabaya");
    }
  }

  /** Cari lokasi dari daftar tempat Surabaya + API geocoding langsung (hybrid) */
  async function searchLocations(query, signal) {
    const q = (query || "").trim().toLowerCase();
    const localHits = (q
      ? LOCAL_PLACES.filter((p) => p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q))
      : LOCAL_PLACES.slice(0, 6)
    ).slice(0, 6);

    if (q.length < 2) return localHits;

    let remoteHits = [];
    try {
      const url = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(query + " Surabaya")}&location=112.74,-7.28&searchExtent=112.50,-7.48,112.90,-7.12&outFields=PlaceName,Place_addr&maxLocations=6&f=json`;
      const res = await fetch(url, { signal });
      if (res.ok) {
        const data = await res.json();
        remoteHits = (data.candidates || [])
          .filter((c) => c.location && c.address)
          .map((c) => ({
            name: (c.attributes?.PlaceName || c.address.split(",")[0]).trim(),
            lat: c.location.y,
            lon: c.location.x,
            desc: c.attributes?.Place_addr || c.address
          }));
      }
    } catch (err) {
      if (err?.name === "AbortError") return localHits;
    }

    if (!remoteHits.length) {
      try {
        const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query + " Surabaya")}&lat=-7.28&lon=112.74&limit=5`, { signal });
        if (res.ok) {
          const data = await res.json();
          remoteHits = (data.features || []).map((f) => ({
            name: (f.properties?.name || f.properties?.street || query).trim(),
            lat: f.geometry.coordinates[1],
            lon: f.geometry.coordinates[0],
            desc: [f.properties?.street, f.properties?.district, f.properties?.city].filter(Boolean).join(", ") || "Surabaya"
          }));
        }
      } catch {}
    }

    const merged = [];
    const seen = new Set();
    for (const item of [...localHits, ...remoteHits]) {
      const key = item.name.toLowerCase();
      if (!seen.has(key)) { seen.add(key); merged.push(item); }
      if (merged.length >= 8) break;
    }
    return merged;
  }

  /** Resolusi teks tempat di form Home menjadi objek lokasi pada graf */
  async function resolvePlaceByName(text) {
    const clean = (text || "").trim();
    if (!clean) return null;
    if (state.graph.hasNode(clean)) return clean;
    const local = LOCAL_PLACES.find((p) => p.name.toLowerCase() === clean.toLowerCase());
    if (local) { ensurePlaceInGraph(local); return local.name; }
    const hits = await searchLocations(clean);
    if (hits.length) { ensurePlaceInGraph(hits[0]); return hits[0].name; }
    return null;
  }

  /** Pasang autocomplete interaktif pada input pencarian lokasi */
  function attachSearchInput(inputEl, listEl, onSelect) {
    let items = [];
    let activeIdx = -1;
    let debounceTimer = null;
    let ctrl = null;

    const closeList = () => {
      listEl.hidden = true;
      inputEl.setAttribute("aria-expanded", "false");
      activeIdx = -1;
    };

    const renderList = (results) => {
      items = results;
      activeIdx = results.length ? 0 : -1;
      if (!results.length) return closeList();
      listEl.innerHTML = results.map((p, i) => `
        <li>
          <button type="button" class="suggest-btn ${i === activeIdx ? "is-active" : ""}" data-sidx="${i}">
            <strong>${esc(p.name)}</strong>
            <small>${esc(p.desc)}</small>
          </button>
        </li>`).join("");
      listEl.hidden = false;
      inputEl.setAttribute("aria-expanded", "true");
      listEl.querySelectorAll(".suggest-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const picked = items[Number(btn.dataset.sidx)];
          if (picked) { closeList(); onSelect(picked); }
        });
      });
    };

    const triggerSearch = () => {
      clearTimeout(debounceTimer);
      if (ctrl) ctrl.abort();
      const q = inputEl.value;
      const quick = LOCAL_PLACES.filter((p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()) || p.desc.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6);
      renderList(quick);

      if (q.trim().length >= 2) {
        debounceTimer = setTimeout(async () => {
          ctrl = new AbortController();
          const merged = await searchLocations(q, ctrl.signal);
          if (document.activeElement === inputEl) renderList(merged);
        }, 230);
      }
    };

    inputEl.addEventListener("focus", triggerSearch);
    inputEl.addEventListener("input", triggerSearch);
    inputEl.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (listEl.hidden || !items.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
      } else if (e.key === "Enter" && activeIdx >= 0) {
        e.preventDefault();
        const picked = items[activeIdx];
        closeList();
        onSelect(picked);
        return;
      } else if (e.key === "Escape") {
        return closeList();
      } else return;

      listEl.querySelectorAll(".suggest-btn").forEach((b, i) => b.classList.toggle("is-active", i === activeIdx));
    });

    document.addEventListener("pointerdown", (e) => {
      if (!e.target.closest(".search-box-wrap") || (!inputEl.contains(e.target) && !listEl.contains(e.target))) {
        closeList();
      }
    });
  }

  function renderDestinationsList() {
    const list = $("destinationsList");
    $("destCountLabel").textContent = String(state.destinations.length);
    if (!state.destinations.length) {
      list.innerHTML = `<li class="empty-state">Belum ada tujuan. Klik lokasi di peta untuk menambah tujuan.</li>`;
      return;
    }

    list.innerHTML = state.destinations.map((dest, idx) => `
      <li class="dest-stop-item">
        <span class="dest-badge">${idx + 1}</span>
        <span class="dest-stop-name" title="${esc(dest)}">${esc(dest)}</span>
        <div class="dest-stop-actions">
          <button type="button" class="btn-icon-mini" data-move="-1" data-idx="${idx}" aria-label="Naikkan ${esc(dest)}" ${idx === 0 ? "disabled" : ""}>
            <svg class="ui-icon" width="12" height="12" aria-hidden="true"><use href="#icon-arrow-up"></use></svg>
          </button>
          <button type="button" class="btn-icon-mini" data-move="1" data-idx="${idx}" aria-label="Turunkan ${esc(dest)}" ${idx === state.destinations.length - 1 ? "disabled" : ""}>
            <svg class="ui-icon" width="12" height="12" aria-hidden="true"><use href="#icon-arrow-down"></use></svg>
          </button>
          <button type="button" class="btn-icon-mini del" data-remove="${idx}" aria-label="Hapus ${esc(dest)}">
            <svg class="ui-icon" width="12" height="12" aria-hidden="true"><use href="#icon-trash"></use></svg>
          </button>
        </div>
      </li>`).join("");

    list.querySelectorAll("[data-move]").forEach((b) => b.addEventListener("click", () => moveDestination(Number(b.dataset.idx), Number(b.dataset.move))));
    list.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", () => {
      state.destinations.splice(Number(b.dataset.remove), 1);
      renderDestinationsList();
      calculateAndRender();
    }));
  }

  /** Tukar urutan tujuan langsung di DOM memakai moveBefore + View Transition */
  function moveDestination(idx, delta) {
    const target = idx + delta;
    if (target < 0 || target >= state.destinations.length) return;
    const list = $("destinationsList");
    const items = Array.from(list.children);
    [state.destinations[idx], state.destinations[target]] = [state.destinations[target], state.destinations[idx]];
    [items[idx], items[target]] = [items[target], items[idx]];

    const applyReorder = () => {
      const move = Object.hasOwn(Element.prototype, "moveBefore") ? (n) => list.moveBefore(n, null) : (n) => list.append(n);
      items.forEach((li, i) => {
        li.querySelector(".dest-badge").textContent = String(i + 1);
        const up = li.querySelector('[data-move="-1"]'), down = li.querySelector('[data-move="1"]'), del = li.querySelector("[data-remove]");
        up.dataset.idx = down.dataset.idx = del.dataset.remove = String(i);
        up.disabled = i === 0;
        down.disabled = i === items.length - 1;
        move(li);
      });
    };

    if (list.startViewTransition) list.startViewTransition(applyReorder);
    else if (document.startViewTransition) document.startViewTransition(applyReorder);
    else applyReorder();

    $("reorderStatus").textContent = `Urutan tujuan diperbarui: ${state.destinations.join(", ")}`;
    calculateAndRender();
  }

  function setOrderMode(mode) {
    state.orderMode = mode;
    document.querySelectorAll("[data-ordermode]").forEach((b) => {
      const active = b.dataset.ordermode === mode;
      b.classList.toggle("active", active);
      b.setAttribute("aria-checked", String(active));
    });
    $("activeModeBadge").textContent = `${state.is3d ? "Visual 3D" : "Peta 2D"} • ${mode === "greedy" ? "Greedy" : "Sesuai Urutan"}`;
  }

  function calculateAndRender() {
    if (!state.origin || !state.destinations.length) {
      state.seqResult = state.greedyResult = state.activeResult = null;
      $("orderCompareBanner").hidden = $("greedyLogBox").hidden = true;
      $("resultContainer").innerHTML = `<div class="empty-state">Pilih 1 Titik Awal dan minimal 1 Titik Tujuan lewat pencarian atau klik peta.</div>`;
      updateMapLayers();
      return;
    }

    // Hitung kedua cara sekaligus agar perbandingan selalu terlihat
    state.seqResult = solveSequentialMultiStop(state.graph, state.origin, state.destinations);
    state.greedyResult = solveGreedyMultiStop(state.graph, state.origin, state.destinations);
    state.activeResult = state.orderMode === "greedy" ? state.greedyResult : state.seqResult;

    const s = state.seqResult, g = state.greedyResult;
    if (s.found && g.found) {
      const diff = Number((s.totalDistance - g.totalDistance).toFixed(1));
      $("orderCompareBanner").innerHTML = `
        <div class="compare-banner-row">
          <span>1. Sesuai Urutan: <strong>${s.totalDistance} km</strong></span>
          <span>2. Otomatis Greedy: <strong>${g.totalDistance} km</strong></span>
        </div>
        <div>${diff > 0 ? `<span class="compare-highlight">Otomatis (Greedy) hemat ${diff} km</span>` : "Kedua metode memiliki jarak yang sama"}</div>`;
      $("orderCompareBanner").hidden = false;
    }

    const res = state.activeResult;
    if (res?.found && res.orderMode === "greedy") {
      $("greedyLogBox").innerHTML = `
        <h3>Langkah Keputusan Greedy (Terdekat Dulu)</h3>
        <ol class="greedy-log-list">${res.greedyDecisions.map((d) =>
          `<li>Dari <strong>${esc(d.from)}</strong> -> pilih <strong>${esc(d.chosen)}</strong> (${d.chosenDistance} km)</li>`
        ).join("")}</ol>`;
      $("greedyLogBox").hidden = false;
    } else {
      $("greedyLogBox").hidden = true;
    }

    if (!res?.found) {
      $("resultContainer").innerHTML = `<div class="empty-state">Rute tidak ditemukan.</div>`;
    } else {
      const seqChips = res.stopSequence.map((n, i) =>
        `<span class="node-chip"><span class="node-chip-badge">${i === 0 ? "A" : i}</span>${esc(n)}</span>`
      ).join(" → ");

      const legsHtml = res.legs.map((leg) => `
        <div class="leg-block">
          <div class="leg-head"><span>Etape ${leg.legNo}: ${esc(leg.from)} → ${esc(leg.to)}</span><span class="leg-dist">${leg.distance} km</span></div>
          <ol class="steps-list">${leg.steps.map((st, idx) =>
            `<li class="step-item"><strong>Ruas ${idx + 1}:</strong> ${esc(st.from)} → ${esc(st.to)} (${esc(st.roadName)})<div class="step-meta">${st.distance} km</div></li>`
          ).join("")}</ol>
        </div>`).join("");

      $("resultContainer").innerHTML = `
        <div class="summary-box">
          <div class="summary-title"><span>Ringkasan Rute</span><span class="algo-badge">${res.orderMode === "greedy" ? "Otomatis Greedy" : "Sesuai Urutan"}</span></div>
          <div class="summary-metrics">
            <div class="metric"><strong>${res.totalDistance} km</strong><span>Jarak Total</span></div>
            <div class="metric"><strong>${res.visitOrder.length} titik</strong><span>Jumlah Tujuan</span></div>
          </div>
          <div><span class="control-label" style="margin-bottom:4px;">Urutan Kunjungan:</span><div class="summary-path-chips">${seqChips}</div></div>
        </div>
        ${legsHtml}`;
    }

    state.animProgress = 0;
    updateMapLayers();
  }

  // --------------------------------------------------------------------------
  // 4. PETA INTERAKTIF 2D & VISUAL 3D WEBGL (MAPLIBRE GL JS)
  // --------------------------------------------------------------------------
  function buildCity3dGeoJSON() {
    const activeStops = new Set(state.activeResult?.stopSequence || [state.origin, ...state.destinations]);
    const features = [];

    // 1. Tower 3D pada setiap lokasi Surabaya + blok bangunan kota sekitarnya
    state.graph.getNodeNames().forEach((name, idx) => {
      const m = state.graph.nodes.get(name);
      const isOrigin = name === state.origin;
      const isActive = activeStops.has(name);
      const r = isActive ? 0.0020 : 0.0014;
      const color = isOrigin ? "#2D6A4F" : isActive ? "#B54132" : "#89986D";
      const height = isActive ? 540 : 210;

      features.push({
        type: "Feature",
        properties: { height, color },
        geometry: {
          type: "Polygon",
          coordinates: [[
            [m.lon - r, m.lat - r], [m.lon + r, m.lat - r],
            [m.lon + r, m.lat + r], [m.lon - r, m.lat + r], [m.lon - r, m.lat - r]
          ]]
        }
      });

      // Tambah 3 blok bangunan dekoratif 3D di sekitar lokasi utama agar kota terasa hidup
      if (idx < 16) {
        [[-0.0042, 0.0028, 170], [0.0045, -0.0025, 240], [-0.0025, -0.0044, 140]].forEach(([dx, dy, bh]) => {
          const br = 0.0011;
          features.push({
            type: "Feature",
            properties: { height: bh, color: "#9CAB84" },
            geometry: {
              type: "Polygon",
              coordinates: [[
                [m.lon + dx - br, m.lat + dy - br], [m.lon + dx + br, m.lat + dy - br],
                [m.lon + dx + br, m.lat + dy + br], [m.lon + dx - br, m.lat + dy + br], [m.lon + dx - br, m.lat + dy - br]
              ]]
            }
          });
        });
      }
    });
    return { type: "FeatureCollection", features };
  }

  function initMap() {
    if (state.map || typeof maplibregl === "undefined") return;
    try {
      const map = new maplibregl.Map({
        container: "surabayaMap3d",
        center: [112.742, -7.292],
        zoom: 11.7,
        pitch: state.is3d ? 58 : 0,
        bearing: state.is3d ? -22 : 0,
        maxPitch: 75,
        style: {
          version: 8,
          light: { anchor: "viewport", color: "#FFFDF5", intensity: 0.48 },
          sources: {
            "esri-street": {
              type: "raster", tileSize: 256,
              tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"]
            },
            "esri-satellite": {
              type: "raster", tileSize: 256,
              tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"]
            },
            corridors: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
            buildings3d: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
            route: { type: "geojson", data: { type: "FeatureCollection", features: [] } }
          },
          layers: [
            { id: "layer-street", type: "raster", source: "esri-street" },
            { id: "layer-satellite", type: "raster", source: "esri-satellite", layout: { visibility: "none" } },
            { id: "layer-corridors", type: "line", source: "corridors", paint: { "line-color": "#6E7A58", "line-width": 2.4, "line-opacity": 0.55 } },
            {
              id: "layer-3d-buildings", type: "fill-extrusion", source: "buildings3d",
              paint: {
                "fill-extrusion-color": ["get", "color"],
                "fill-extrusion-height": ["get", "height"],
                "fill-extrusion-base": 0,
                "fill-extrusion-opacity": 0.88
              }
            },
            { id: "layer-route-glow", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#2D6A4F", "line-width": 10, "line-opacity": 0.35 } },
            { id: "layer-route-core", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#1B4332", "line-width": 4.5 } },
            { id: "layer-route-dash", type: "line", source: "route", paint: { "line-color": "#C5D89D", "line-width": 2, "line-dasharray": [2, 2] } }
          ]
        }
      });

      map.on("load", () => { state.mapReady = true; updateMapLayers(); startMapAnimation(); });
      map.on("mousemove", (e) => { $("statusCoords").textContent = `${e.lngLat.lat.toFixed(4)}, ${e.lngLat.lng.toFixed(4)}`; });
      map.on("mousedown", () => { if (state.orbit3d) toggleOrbit(false); });

      // Klik area kosong di peta untuk menambahkan titik bebas baru
      map.on("click", (e) => {
        const pinName = `Pin Peta #${state.pinCount++}`;
        connectCustomPoint(state.graph, pinName, e.lngLat.lat, e.lngLat.lng);
        renderHome();

        if (state.pickingOrigin) {
          state.origin = pinName;
          $("searchOrigin").value = pinName;
          state.pickingOrigin = false;
          $("btnPickOrigin").setAttribute("aria-pressed", "false");
          $("mapPickBanner").textContent = "Klik penanda atau area peta untuk tambah tujuan";
          showToast(`Titik Awal di ${pinName}`);
        } else {
          state.destinations.push(pinName);
          renderDestinationsList();
          showToast(`Ditambahkan: ${pinName}`);
        }
        calculateAndRender();
      });

      state.map = map;
    } catch {
      $("webglFallback").hidden = false;
    }
  }

  function updateMapLayers() {
    if (!state.map || !state.mapReady) return;

    // Update garis seluruh jalan & rute aktif
    const edgeFeatures = state.graph.getUniqueEdges().map((e) => {
      const a = state.graph.nodes.get(e.from), b = state.graph.nodes.get(e.to);
      const pts = [[a.lon, a.lat], ...(e.waypoints || []).map((w) => [w[1], w[0]]), [b.lon, b.lat]];
      return { type: "Feature", geometry: { type: "LineString", coordinates: pts } };
    });
    state.map.getSource("corridors").setData({ type: "FeatureCollection", features: edgeFeatures });
    state.map.getSource("buildings3d").setData(buildCity3dGeoJSON());

    const routeCoords = state.activeResult?.found ? state.activeResult.routeCoords : [];
    state.map.getSource("route").setData({
      type: "FeatureCollection",
      features: routeCoords.length > 1 ? [{ type: "Feature", geometry: { type: "LineString", coordinates: routeCoords } }] : []
    });

    // Render ulang penanda HTML rapi (A, 1, 2, 3...)
    state.markers.forEach((m) => m.remove());
    state.markers = [];

    const seq = state.activeResult?.found ? state.activeResult.stopSequence : [state.origin, ...state.destinations];
    const stopCodes = new Map();
    seq.forEach((n, i) => {
      const code = i === 0 ? "A" : String(i);
      stopCodes.set(n, stopCodes.has(n) ? `${stopCodes.get(n)},${code}` : code);
    });

    state.graph.getNodeNames().forEach((name) => {
      const meta = state.graph.nodes.get(name);
      const code = stopCodes.get(name);
      const el = document.createElement("div");

      if (code) {
        const isOrigin = name === state.origin;
        el.className = `stop-pill-marker ${isOrigin ? "origin" : "dest"}`;
        el.innerHTML = `<span class="stop-pill-num">${esc(code)}</span><span>${esc(name)}</span>`;
      } else {
        el.className = "node-dot-marker";
        el.dataset.label = name;
      }

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (state.pickingOrigin) {
          state.origin = name; $("searchOrigin").value = name;
          state.pickingOrigin = false; $("btnPickOrigin").setAttribute("aria-pressed", "false");
          showToast(`Titik Awal: ${name}`);
        } else {
          state.destinations.push(name); renderDestinationsList();
          showToast(`Tujuan #${state.destinations.length}: ${name}`);
        }
        calculateAndRender();
      });

      const marker = new maplibregl.Marker({ element: el, anchor: code ? "bottom" : "center" })
        .setLngLat([meta.lon, meta.lat])
        .addTo(state.map);
      state.markers.push(marker);
    });
  }

  function startMapAnimation() {
    if (state.mapRafId) return;
    if (!state.courierMarker && state.map && typeof maplibregl !== "undefined") {
      const el = document.createElement("div");
      el.className = "courier-marker";
      state.courierMarker = new maplibregl.Marker({ element: el }).setLngLat([112.738, -7.262]).addTo(state.map);
    }

    const tick = () => {
      if (state.view !== "rute") { state.mapRafId = null; return; }
      if (state.orbit3d && state.map) state.map.setBearing((state.map.getBearing() + 0.16) % 360);

      const coords = state.activeResult?.routeCoords;
      if (coords && coords.length > 1 && state.courierMarker) {
        state.animProgress = (state.animProgress + 0.0025) % 1;
        const pos = state.animProgress * (coords.length - 1);
        const i = Math.min(coords.length - 2, Math.floor(pos));
        const f = pos - i;
        state.courierMarker.setLngLat([
          coords[i][0] + (coords[i + 1][0] - coords[i][0]) * f,
          coords[i][1] + (coords[i + 1][1] - coords[i][1]) * f
        ]);
      }
      state.mapRafId = requestAnimationFrame(tick);
    };
    state.mapRafId = requestAnimationFrame(tick);
  }

  function stopMapAnimation() {
    if (state.mapRafId) { cancelAnimationFrame(state.mapRafId); state.mapRafId = null; }
  }

  function setMapDimension(is3d) {
    state.is3d = is3d;
    $("btnMode3d").setAttribute("aria-pressed", String(is3d));
    $("btnMode2d").setAttribute("aria-pressed", String(!is3d));
    setOrderMode(state.orderMode);
    if (!state.map) return;
    if (!is3d) toggleOrbit(false);
    state.map.easeTo({ pitch: is3d ? 58 : 0, bearing: is3d ? -22 : 0, duration: 550 });
    state.map.setPaintProperty("layer-3d-buildings", "fill-extrusion-opacity", is3d ? 0.88 : 0.25);
  }

  function toggleOrbit(forceVal) {
    state.orbit3d = typeof forceVal === "boolean" ? forceVal : !state.orbit3d;
    $("btnOrbit3d").setAttribute("aria-pressed", String(state.orbit3d));
    if (state.orbit3d && !state.is3d) setMapDimension(true);
  }

  // --------------------------------------------------------------------------
  // 5. SIMULASI VIDEO INTERAKTIF (SESUAI URUTAN VS GREEDY)
  // --------------------------------------------------------------------------
  function prepareVideoScenario() {
    const val = $("vidScenarioSelect").value;
    const sc = val === "current" && state.destinations.length
      ? { origin: state.origin, destinations: state.destinations }
      : (MULTI_SCENARIOS[Number(val) || 0]);

    state.videoSim.seq = solveSequentialMultiStop(state.graph, sc.origin, sc.destinations);
    state.videoSim.greedy = solveGreedyMultiStop(state.graph, sc.origin, sc.destinations);
    syncScrubberUI();
  }

  function syncScrubberUI() {
    const val = Math.round(state.videoSim.progress * 1000);
    const scrubber = $("simVideoScrubber");
    scrubber.value = String(val);
    scrubber.style.setProperty("--progress", `${(val / 10).toFixed(1)}%`);
    $("vidTimeLabel").textContent = `${Math.round(state.videoSim.progress * 100)}%`;
  }

  function drawVideoFrame() {
    const canvas = $("simVideoCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d"), w = canvas.width, h = canvas.height;
    const dark = document.querySelector('meta[name="color-scheme"]')?.content === "dark";
    const { seq, greedy, progress } = state.videoSim;

    ctx.fillStyle = dark ? "#181D13" : "#FAF6E6";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = dark ? "#3B4430" : "#D6CFAF"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();

    const maxDist = Math.max(seq?.totalDistance || 1, greedy?.totalDistance || 1);
    const drawPanel = (ox, title, res, accent) => {
      const toXY = (lat, lon) => ({
        x: ox + 28 + ((lon - BOUNDS.lonMin) / (BOUNDS.lonMax - BOUNDS.lonMin)) * (w / 2 - 56),
        y: 62 + ((BOUNDS.latMax - lat) / (BOUNDS.latMax - BOUNDS.latMin)) * (h - 102)
      });

      ctx.fillStyle = dark ? "#F6F0D7" : "#242A1D";
      ctx.font = "700 15.5px 'Fraunces', serif"; ctx.textAlign = "left";
      ctx.fillText(title, ox + 18, 30);

      const ratio = res?.found ? Math.min(1, (progress * maxDist) / Math.max(0.1, res.totalDistance)) : 0;
      ctx.fillStyle = accent; ctx.font = "700 13px 'JetBrains Mono', monospace"; ctx.textAlign = "right";
      ctx.fillText(`${res?.found ? (res.totalDistance * ratio).toFixed(1) : "0.0"} / ${res?.totalDistance || 0} km`, ox + w / 2 - 18, 30);

      ctx.strokeStyle = dark ? "#313928" : "#DFD8BC"; ctx.lineWidth = 1.4;
      state.graph.getUniqueEdges().forEach((e) => {
        const p1 = toXY(state.graph.nodes.get(e.from).lat, state.graph.nodes.get(e.from).lon);
        const p2 = toXY(state.graph.nodes.get(e.to).lat, state.graph.nodes.get(e.to).lon);
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      });
      if (!res?.found) return;

      ctx.strokeStyle = accent; ctx.lineWidth = 3.5;
      ctx.beginPath();
      res.path.forEach((n, i) => {
        const p = toXY(state.graph.nodes.get(n).lat, state.graph.nodes.get(n).lon);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();

      res.stopSequence.forEach((name, idx) => {
        const p = toXY(state.graph.nodes.get(name).lat, state.graph.nodes.get(name).lon);
        ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? "#2D6A4F" : "#B54132"; ctx.fill();
        ctx.strokeStyle = "#FFFDF5"; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.fillStyle = "#FFFDF5"; ctx.font = "700 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(idx === 0 ? "A" : String(idx), p.x, p.y);
      });

      // Titik kendaraan bergerak berdasarkan sisa jarak
      let rem = ratio * res.totalDistance, pos = toXY(state.graph.nodes.get(res.path[0]).lat, state.graph.nodes.get(res.path[0]).lon);
      for (const s of res.steps) {
        if (rem <= s.distance) {
          const a = state.graph.nodes.get(s.from), b = state.graph.nodes.get(s.to), f = s.distance ? rem / s.distance : 0;
          pos = toXY(a.lat + (b.lat - a.lat) * f, a.lon + (b.lon - a.lon) * f);
          break;
        }
        rem -= s.distance;
        pos = toXY(state.graph.nodes.get(s.to).lat, state.graph.nodes.get(s.to).lon);
      }
      ctx.beginPath(); ctx.arc(pos.x, pos.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = "#F4B956"; ctx.fill(); ctx.strokeStyle = "#242A1D"; ctx.lineWidth = 2; ctx.stroke();
    };

    drawPanel(0, "1. Sesuai Urutan (Input Asli)", seq, "#B54132");
    drawPanel(w / 2, "2. Otomatis (Greedy Algorithm)", greedy, "#2D6A4F");

    if (seq?.found && greedy?.found) {
      const diff = Number((seq.totalDistance - greedy.totalDistance).toFixed(1));
      $("vidCaption").textContent = progress === 0
        ? "Tekan Putar untuk melihat perbandingan kecepatan selesai kedua metode."
        : progress < 0.99
          ? `Berjalan (${Math.round(progress * 100)}%): Greedy -> ${greedy.visitOrder.join(" -> ")} | Urutan -> ${seq.visitOrder.join(" -> ")}`
          : `Selesai! Otomatis (Greedy) ${greedy.totalDistance} km — hemat ${diff} km dibanding Sesuai Urutan (${seq.totalDistance} km).`;
    }
  }

  function startVideoSim() {
    if (state.videoSim.rafId || state.videoSim.skipped) return;
    if (state.videoSim.progress >= 1) state.videoSim.progress = 0;
    state.videoSim.playing = true;
    state.videoSim.lastTs = performance.now();
    $("labelVidPlay").textContent = "Jeda";

    const loop = (ts) => {
      if (!state.videoSim.playing || state.view !== "penjelasan" || state.videoSim.skipped) { state.videoSim.rafId = null; return; }
      const dt = (ts - state.videoSim.lastTs) / 1000;
      state.videoSim.lastTs = ts;
      state.videoSim.progress = Math.min(1, state.videoSim.progress + dt * 0.16 * state.videoSim.speed);
      syncScrubberUI();
      drawVideoFrame();
      if (state.videoSim.progress >= 1) pauseVideoSim();
      else state.videoSim.rafId = requestAnimationFrame(loop);
    };
    state.videoSim.rafId = requestAnimationFrame(loop);
  }

  function pauseVideoSim() {
    state.videoSim.playing = false;
    $("labelVidPlay").textContent = "Putar";
    if (state.videoSim.rafId) { cancelAnimationFrame(state.videoSim.rafId); state.videoSim.rafId = null; }
  }

  function bindAllEvents() {
    $("homeQuickForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const orig = await resolvePlaceByName($("homeOrigin").value);
      const dests = [];
      for (const id of ["homeDest1", "homeDest2", "homeDest3"]) {
        const resolved = await resolvePlaceByName($(id).value);
        if (resolved) dests.push(resolved);
      }
      if (!orig || !dests.length) return showToast("Lokasi tidak ditemukan di Surabaya");
      state.origin = orig;
      state.destinations = dests;
      $("searchOrigin").value = orig;
      setOrderMode($("homeOrderMode").value);
      renderDestinationsList();
      calculateAndRender();
      navigateTo("rute");
    });

    // Pencarian Titik Awal & Tambah Tujuan Otomatis (tanpa tombol + Tambah)
    attachSearchInput($("searchOrigin"), $("suggestOrigin"), (place) => {
      ensurePlaceInGraph(place);
      state.origin = place.name;
      $("searchOrigin").value = place.name;
      calculateAndRender();
      state.map?.flyTo({ center: [place.lon, place.lat], duration: 700 });
      showToast(`Titik Awal: ${place.name}`);
    });

    attachSearchInput($("searchDest"), $("suggestDest"), (place) => {
      ensurePlaceInGraph(place);
      state.destinations.push(place.name);
      $("searchDest").value = "";
      renderDestinationsList();
      calculateAndRender();
      state.map?.flyTo({ center: [place.lon, place.lat], duration: 700 });
      showToast(`Tujuan #${state.destinations.length}: ${place.name}`);
    });

    $("btnClearDests").addEventListener("click", () => { state.destinations = []; renderDestinationsList(); calculateAndRender(); });
    $("btnPickOrigin").addEventListener("click", () => {
      state.pickingOrigin = !state.pickingOrigin;
      $("btnPickOrigin").setAttribute("aria-pressed", String(state.pickingOrigin));
      $("mapPickBanner").textContent = state.pickingOrigin ? "Klik titik di peta untuk memilih Titik Awal (A)" : "Klik penanda atau area peta untuk tambah tujuan";
    });

    document.querySelectorAll("[data-ordermode]").forEach((b) => b.addEventListener("click", () => { setOrderMode(b.dataset.ordermode); calculateAndRender(); }));
    $("btnMode3d").addEventListener("click", () => setMapDimension(true));
    $("btnMode2d").addEventListener("click", () => setMapDimension(false));
    $("btnOrbit3d").addEventListener("click", () => toggleOrbit());

    document.querySelectorAll("[data-basemap]").forEach((b) => b.addEventListener("click", () => {
      const bm = b.dataset.basemap;
      state.basemap = bm;
      document.querySelectorAll("[data-basemap]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.basemap === bm)));
      if (state.map) {
        state.map.setLayoutProperty("layer-street", "visibility", bm === "street" ? "visible" : "none");
        state.map.setLayoutProperty("layer-satellite", "visibility", bm === "satellite" ? "visible" : "none");
      }
    }));

    $("btnZoomIn").addEventListener("click", () => state.map?.zoomIn());
    $("btnZoomOut").addEventListener("click", () => state.map?.zoomOut());
    $("btnZoomReset").addEventListener("click", () => {
      toggleOrbit(false);
      state.map?.easeTo({ center: [112.742, -7.292], zoom: 11.7, pitch: state.is3d ? 58 : 0, bearing: state.is3d ? -22 : 0 });
    });

    // Kontrol Simulasi Video
    $("btnVidPlay").addEventListener("click", () => (state.videoSim.playing ? pauseVideoSim() : startVideoSim()));
    $("btnVidRestart").addEventListener("click", () => { pauseVideoSim(); state.videoSim.progress = 0; syncScrubberUI(); drawVideoFrame(); startVideoSim(); });
    $("simVideoScrubber").addEventListener("input", (e) => { pauseVideoSim(); state.videoSim.progress = Number(e.target.value) / 1000; syncScrubberUI(); drawVideoFrame(); });
    $("vidSpeed").addEventListener("change", (e) => { state.videoSim.speed = Number(e.target.value) || 1; });
    $("vidScenarioSelect").addEventListener("change", () => { pauseVideoSim(); state.videoSim.progress = 0; prepareVideoScenario(); drawVideoFrame(); });

    const vidBox = $("simVideoPlayer");
    vidBox.addEventListener("contentvisibilityautostatechange", (ev) => { state.videoSim.skipped = ev.skipped; if (ev.skipped) pauseVideoSim(); });
    if (!("contentVisibility" in document.documentElement.style)) {
      new IntersectionObserver((entries) => { state.videoSim.skipped = !entries[0].isIntersecting; if (state.videoSim.skipped) pauseVideoSim(); }).observe(vidBox);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initNavAndTheme();
    renderHome();
    $("searchOrigin").value = state.origin;
    renderDestinationsList();
    setOrderMode("greedy");
    bindAllEvents();
    calculateAndRender();
    navigateTo(window.location.hash.replace("#", "") || "home");
  });
})();
