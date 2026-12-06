/**
 * ============================================================================
 * app.js — Pengendali Utama Aplikasi Navigasi Multi-Tujuan SuroboyoRoute
 * ============================================================================
 * Struktur kode dibagi menjadi 8 bagian berurutan agar mudah dijelaskan saat demo:
 *   1. Konfigurasi, State Utama & Helper Umum
 *   2. Navigasi Halaman (SPA), Menu Mobile & Tema
 *   3. Halaman Home & Direktori Surabaya
 *   4. Daftar Multi-Tujuan (Tambah, Hapus, Urutkan Naik/Turun) & Perhitungan Rute
 *   5. Peta Asli Surabaya (Leaflet + Esri) & Klik Pin Bebas
 *   6. Peta Skematik SVG & Kontrol Zoom/Geser
 *   7. Mode Kreasi: Visual 3D Kota Surabaya (HTML5 Canvas Perspektif)
 *   8. Simulasi Video Interaktif (Sesuai Urutan vs Greedy) & Kelola Graf (CRUD/JSON)
 */

(() => {
  const { createDefaultGraph } = window.SurabayaData;
  const {
    RouteGraph, makeEdgeKey, connectCustomPoint,
    dijkstra, aStar, bellmanFord,
    solveSequentialMultiStop, solveGreedyMultiStop
  } = window.SurabayaAlgorithms;

  // --------------------------------------------------------------------------
  // 1. KONFIGURASI, STATE UTAMA & HELPER UMUM
  // --------------------------------------------------------------------------
  const STORAGE_KEY = "suroboyowise_graph_v3";
  const THEME_KEY = "color-scheme";
  const HISTORY_KEY = "suroboyowise_multi_history_v1";
  const BLOCKED_KEY = "suroboyowise_blocked_v1";

  const VIEW_TITLES = {
    home: "Home | SuroboyoRoute — Navigasi Multi-Tujuan Surabaya",
    rute: "Navigasi Multi-Tujuan | SuroboyoRoute",
    penjelasan: "Penjelasan & Simulasi | SuroboyoRoute",
    direktori: "Direktori Surabaya | SuroboyoRoute"
  };

  // 3 Skenario awal untuk Home & Simulasi Video Interaktif
  const MULTI_SCENARIOS = [
    {
      title: "Kurir Pusat ke Timur & Bandara",
      desc: "Tunjungan -> Juanda -> Gubeng -> ITS",
      origin: "Tunjungan",
      destinations: ["Bandara Juanda", "Stasiun Gubeng", "ITS Sukolilo"]
    },
    {
      title: "Pelabuhan ke Selatan & Utara",
      desc: "Perak -> Waru -> Kota Lama -> Kenjeran",
      origin: "Tanjung Perak",
      destinations: ["Bundaran Waru", "Kota Lama", "Kenjeran"]
    },
    {
      title: "Antar Barat ke Tenggara",
      desc: "CitraLand -> Rungkut -> Wiyung -> Satelit",
      origin: "CitraLand",
      destinations: ["Rungkut (SIER)", "Wiyung", "Bundaran Satelit"]
    },
    {
      title: "Keliling Pusat & Jembatan",
      desc: "Tugu Pahlawan -> Suramadu -> KBS -> Kota Lama",
      origin: "Tugu Pahlawan",
      destinations: ["Suramadu", "Kebun Binatang (KBS)", "Kota Lama"]
    }
  ];

  // Tile Esri ArcGIS (bekerja normal di browser lokal tanpa blokir 403 / API key)
  const ESRI_TILES = {
    street: {
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      attr: "Tiles &copy; Esri"
    },
    topo: {
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
      attr: "Tiles &copy; Esri"
    },
    satellite: {
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      attr: "Tiles &copy; Esri, Maxar"
    }
  };

  const BOUNDS = { latMax: -7.192, latMin: -7.392, lonMin: 112.630, lonMax: 112.820 };

  const state = {
    graph: loadGraph(),
    view: "home",
    mapType: "osm",          // "osm" | "svg" | "3d"
    basemap: "street",
    orderMode: "greedy",     // "sequential" (Sesuai Urutan) | "greedy" (Otomatis Greedy)
    vehicle: "car",
    mode: "distance",        // Default bobot Jarak (km) agar hasil Greedy vs Urutan konsisten
    algo: "dijkstra",        // "dijkstra" | "astar" | "bellman"
    avoidToll: false,
    blockedEdges: loadBlockedEdges(),
    blockRoadMode: false,
    pickingOrigin: false,
    customPinCounter: 1,

    // State Multi-Tujuan Default (kontras jelas: 42.9 km vs 22.6 km)
    origin: "Tunjungan",
    destinations: ["Bandara Juanda", "Stasiun Gubeng", "ITS Sukolilo"],
    seqResult: null,
    greedyResult: null,
    activeResult: null,

    viewBox: { x: 0, y: 0, w: 920, h: 620 },
    leaflet: { map: null, basemaps: {}, layers: null, tileOk: 0, tileErr: 0 },
    scene3d: {
      yaw: -0.45, pitch: 0.62, zoom: 1.05,
      animating: true, t: 0, rafId: null, projectedNodes: [], skipped: false
    },
    videoSim: {
      playing: false, progress: 0, speed: 1, rafId: null, lastTs: 0,
      seq: null, greedy: null, skipped: false
    }
  };

  const $ = (id) => document.getElementById(id);
  const rp = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function loadGraph() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const g = RouteGraph.fromJSON(JSON.parse(raw));
        if (g.getNodeNames().length >= 2) return g;
      }
    } catch {}
    return createDefaultGraph();
  }

  function saveGraph() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.graph.toJSON())); } catch {}
  }

  function loadBlockedEdges() {
    try {
      const raw = localStorage.getItem(BLOCKED_KEY);
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch { return new Set(); }
  }

  function saveBlockedEdges() {
    try { localStorage.setItem(BLOCKED_KEY, JSON.stringify(Array.from(state.blockedEdges))); } catch {}
  }

  function getSelectedAlgoFn() {
    if (state.algo === "astar") return aStar;
    if (state.algo === "bellman") return bellmanFord;
    return dijkstra;
  }

  // --------------------------------------------------------------------------
  // 2. NAVIGASI HALAMAN (SPA), MENU MOBILE & TEMA
  // --------------------------------------------------------------------------
  function navigateTo(viewName) {
    const valid = VIEW_TITLES[viewName] ? viewName : "home";
    state.view = valid;

    document.querySelectorAll(".app-view").forEach((sec) => {
      sec.hidden = sec.id !== `view-${valid}`;
    });
    document.querySelectorAll(".site-menu a[data-view]").forEach((link) => {
      if (link.dataset.view === valid) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });

    document.title = VIEW_TITLES[valid];
    if (window.location.hash !== `#${valid}`) history.replaceState(null, "", `#${valid}`);

    $("site-menu").classList.remove("open");
    $("menuButton").setAttribute("aria-expanded", "false");

    if (valid === "direktori") renderDirectory();
    if (valid === "rute") {
      if (state.mapType === "osm") {
        initLeafletMap();
        setTimeout(() => { state.leaflet.map?.invalidateSize(); renderLeafletLayers(); }, 60);
      } else if (state.mapType === "3d") {
        start3dLoop();
      }
    } else {
      stop3dLoop();
    }

    if (valid === "penjelasan") {
      prepareVideoScenario();
      drawVideoFrame();
    } else {
      pauseVideoSim();
    }
  }

  function initThemeAndNav() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const syncThemeAria = () => {
      const isDark = meta.content === "dark" ||
        (meta.content === "light dark" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      $("btnTheme").setAttribute("aria-label", isDark ? "Ganti ke mode terang" : "Ganti ke mode gelap");
    };
    syncThemeAria();

    $("btnTheme").addEventListener("click", () => {
      const next = meta.content === "dark" ? "light" : "dark";
      meta.content = next;
      try { localStorage.setItem(THEME_KEY, next); } catch {}
      syncThemeAria();
      if (state.view === "penjelasan") drawVideoFrame();
      if (state.view === "rute" && state.mapType === "3d") draw3dScene();
    });

    $("menuButton").addEventListener("click", () => {
      const open = $("site-menu").classList.toggle("open");
      $("menuButton").setAttribute("aria-expanded", String(open));
    });

    document.querySelectorAll("[data-view], [data-nav]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        navigateTo(el.dataset.view || el.dataset.nav);
      });
    });

    window.addEventListener("hashchange", () => navigateTo(window.location.hash.replace("#", "")));
    document.querySelectorAll(".tab-btn").forEach((b) => b.addEventListener("click", () => switchSidebarTab(b.dataset.tab)));
  }

  function switchSidebarTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.setAttribute("aria-selected", String(b.dataset.tab === tabName));
    });
    $("tabResult").hidden = tabName !== "result";
    $("tabHistory").hidden = tabName !== "history";
    $("tabManage").hidden = tabName !== "manage";
  }

  // --------------------------------------------------------------------------
  // 3. HALAMAN HOME & DIREKTORI SURABAYA
  // --------------------------------------------------------------------------
  function renderHome() {
    const nodes = state.graph.getNodeNames();
    const edges = state.graph.getUniqueEdges();
    $("homeMetaLine").textContent = `${nodes.length} lokasi • ${edges.length} ruas jalan • Peta Asli, Skematik & Visual 3D`;

    const fillSelect = (id, defaultVal, optional = false) => {
      const sel = $(id);
      const prev = sel.value;
      const base = optional ? `<option value="">-- Tidak Perlu --</option>` : "";
      sel.innerHTML = base + nodes.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("");
      if (prev && (nodes.includes(prev) || (optional && prev === ""))) sel.value = prev;
      else if (nodes.includes(defaultVal)) sel.value = defaultVal;
    };
    fillSelect("homeOrigin", "Tunjungan");
    fillSelect("homeDest1", "Bandara Juanda");
    fillSelect("homeDest2", "Stasiun Gubeng");
    fillSelect("homeDest3", "ITS Sukolilo", true);

    // Ilustrasi graf latar belakang di Home
    const toBgXY = (lat, lon) => ({
      x: 40 + ((lon - BOUNDS.lonMin) / (BOUNDS.lonMax - BOUNDS.lonMin)) * 560,
      y: 25 + ((BOUNDS.latMax - lat) / (BOUNDS.latMax - BOUNDS.latMin)) * 310
    });
    let svgHtml = "";
    edges.forEach((e) => {
      const a = toBgXY(state.graph.nodes.get(e.from).lat, state.graph.nodes.get(e.from).lon);
      const b = toBgXY(state.graph.nodes.get(e.to).lat, state.graph.nodes.get(e.to).lon);
      svgHtml += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" class="hero-backdrop-edge ${e.isToll ? "toll" : ""}" />`;
    });
    nodes.forEach((n) => {
      const m = state.graph.nodes.get(n);
      const p = toBgXY(m.lat, m.lon);
      svgHtml += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" class="hero-backdrop-node" />`;
    });
    $("homeBackdropSvg").innerHTML = svgHtml;

    // 4 Kartu Skenario Multi-Tujuan dengan perbandingan Urutan vs Greedy
    const grid = $("homePopularGrid");
    grid.innerHTML = MULTI_SCENARIOS.map((sc, idx) => {
      const sRes = solveSequentialMultiStop(state.graph, sc.origin, sc.destinations, "distance", dijkstra);
      const gRes = solveGreedyMultiStop(state.graph, sc.origin, sc.destinations, "distance", dijkstra);
      const meta = (sRes.found && gRes.found)
        ? `Urutan ${sRes.totalDistance} km • Greedy ${gRes.totalDistance} km`
        : "Skenario Multi-Tujuan";
      return `
        <button type="button" class="popular-card" data-scenario-idx="${idx}">
          <span class="popular-route-title">${escapeHtml(sc.title)}</span>
          <span class="popular-route-sub">${escapeHtml(sc.desc)}</span>
          <span class="popular-route-meta">${meta}</span>
        </button>`;
    }).join("");

    grid.querySelectorAll(".popular-card").forEach((card) => {
      card.addEventListener("click", () => {
        const sc = MULTI_SCENARIOS[Number(card.dataset.scenarioIdx)];
        state.origin = sc.origin;
        state.destinations = [...sc.destinations];
        $("selectOrigin").value = state.origin;
        renderDestinationsList();
        calculateAndRender();
        navigateTo("rute");
      });
    });
  }

  let dirRoadFilter = "all";
  function renderDirectory() {
    const query = ($("dirSearch").value || "").trim().toLowerCase();
    const region = $("dirRegion").value;

    const nodes = state.graph.getNodeNames().filter((name) => {
      const m = state.graph.nodes.get(name);
      const matchText = !query || name.toLowerCase().includes(query) || m.desc.toLowerCase().includes(query);
      const matchRegion = region === "all" || (region === "Custom" ? m.category === "Pin Kustom" : m.region === region);
      return matchText && matchRegion;
    });

    $("dirNodesGrid").innerHTML = nodes.map((name) => {
      const m = state.graph.nodes.get(name);
      return `
        <article class="dir-node-card">
          <span class="dir-node-meta">${escapeHtml(m.region)} • ${escapeHtml(m.category)}</span>
          <h3>${escapeHtml(name)}</h3>
          <p>${escapeHtml(m.desc)}</p>
          <span class="dir-node-coords">${m.lat.toFixed(4)}, ${m.lon.toFixed(4)}</span>
        </article>`;
    }).join("") || `<div class="empty-state">Tidak ada lokasi yang cocok.</div>`;

    const edges = state.graph.getUniqueEdges().filter((e) => {
      const matchType = dirRoadFilter === "all" || (dirRoadFilter === "toll" ? e.isToll : !e.isToll);
      const matchText = !query || e.roadName.toLowerCase().includes(query) || e.from.toLowerCase().includes(query) || e.to.toLowerCase().includes(query);
      return matchType && matchText;
    });

    $("dirEdgesTbody").innerHTML = edges.map((e) => `
      <tr>
        <td><strong>${escapeHtml(e.roadName)}</strong></td>
        <td>${escapeHtml(e.from)} ↔ ${escapeHtml(e.to)}</td>
        <td>${e.isToll ? `Tol (${rp(e.tollFee)})` : "Arteri"}</td>
        <td class="mono-cell">${e.distance} km</td>
        <td class="mono-cell">${e.normalTime} mnt</td>
        <td class="mono-cell">${e.rushTime} mnt</td>
      </tr>`).join("") || `<tr><td colspan="6">Tidak ada ruas jalan yang cocok.</td></tr>`;
  }

  // --------------------------------------------------------------------------
  // 4. DAFTAR MULTI-TUJUAN & PERHITUNGAN RUTE (SESUAI URUTAN VS GREEDY)
  // --------------------------------------------------------------------------
  function renderDestinationsList() {
    const list = $("destinationsList");
    $("destCountLabel").textContent = String(state.destinations.length);

    if (!state.destinations.length) {
      list.innerHTML = `<li class="empty-state">Belum ada tujuan. Klik lokasi di peta atau tekan + Tambah.</li>`;
      return;
    }

    list.innerHTML = state.destinations.map((dest, idx) => `
      <li class="dest-stop-item" data-idx="${idx}">
        <span class="dest-badge">${idx + 1}</span>
        <span class="dest-stop-name" title="${escapeHtml(dest)}">${escapeHtml(dest)}</span>
        <div class="dest-stop-actions">
          <button type="button" class="btn-icon-mini" data-move="-1" data-idx="${idx}" aria-label="Naikkan ${escapeHtml(dest)}" ${idx === 0 ? "disabled" : ""}>
            <svg class="ui-icon" width="12" height="12" aria-hidden="true"><use href="#icon-arrow-up"></use></svg>
          </button>
          <button type="button" class="btn-icon-mini" data-move="1" data-idx="${idx}" aria-label="Turunkan ${escapeHtml(dest)}" ${idx === state.destinations.length - 1 ? "disabled" : ""}>
            <svg class="ui-icon" width="12" height="12" aria-hidden="true"><use href="#icon-arrow-down"></use></svg>
          </button>
          <button type="button" class="btn-icon-mini del" data-remove="${idx}" aria-label="Hapus ${escapeHtml(dest)}">
            <svg class="ui-icon" width="12" height="12" aria-hidden="true"><use href="#icon-trash"></use></svg>
          </button>
        </div>
      </li>`).join("");

    list.querySelectorAll("[data-move]").forEach((btn) => {
      btn.addEventListener("click", () => {
        moveDestination(Number(btn.dataset.idx), Number(btn.dataset.move));
      });
    });
    list.querySelectorAll("[data-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.remove);
        state.destinations.splice(idx, 1);
        renderDestinationsList();
        calculateAndRender();
      });
    });
  }

  /** Reorder node DOM yang sudah ada memakai moveBefore + View Transition (pola dynamic-sort) */
  function moveDestination(idx, delta) {
    const target = idx + delta;
    if (target < 0 || target >= state.destinations.length) return;

    const list = $("destinationsList");
    const items = Array.from(list.children);
    if (items.length !== state.destinations.length) {
      renderDestinationsList();
      return;
    }

    // Tukar pada array data
    [state.destinations[idx], state.destinations[target]] = [state.destinations[target], state.destinations[idx]];
    // Tukar referensi elemen <li> yang sama persis di DOM
    [items[idx], items[target]] = [items[target], items[idx]];

    const applyReorder = () => {
      const move = Object.hasOwn(Element.prototype, "moveBefore")
        ? (node) => list.moveBefore(node, null)
        : (node) => list.append(node);

      items.forEach((li, i) => {
        li.dataset.idx = String(i);
        li.querySelector(".dest-badge").textContent = String(i + 1);
        const upBtn = li.querySelector('[data-move="-1"]');
        const downBtn = li.querySelector('[data-move="1"]');
        const delBtn = li.querySelector("[data-remove]");
        upBtn.dataset.idx = String(i);
        downBtn.dataset.idx = String(i);
        delBtn.dataset.remove = String(i);
        upBtn.disabled = i === 0;
        downBtn.disabled = i === items.length - 1;
        move(li);
      });
    };

    if (list.startViewTransition) list.startViewTransition(applyReorder);
    else if (document.startViewTransition) document.startViewTransition(applyReorder);
    else applyReorder();

    $("reorderStatus").textContent = `Urutan tujuan diperbarui: ${state.destinations.join(", ")}`;
    calculateAndRender();
  }

  function addDestinationStop(name) {
    if (!name || !state.graph.hasNode(name)) return;
    if (name === state.origin && state.destinations.length === 0) {
      return showToast("Tujuan pertama sebaiknya berbeda dari Titik Awal");
    }
    state.destinations.push(name);
    renderDestinationsList();
    calculateAndRender();
    showToast(`Ditambahkan ke Tujuan #${state.destinations.length}: ${name}`);
  }

  function setOrderMode(mode) {
    state.orderMode = mode;
    document.querySelectorAll("[data-ordermode]").forEach((b) => {
      const active = b.dataset.ordermode === mode;
      b.classList.toggle("active", active);
      b.setAttribute("aria-checked", String(active));
    });
    syncVehicleRules();
  }

  function setVehicle(v) {
    state.vehicle = v;
    document.querySelectorAll("[data-vehicle]").forEach((b) => {
      const active = b.dataset.vehicle === v;
      b.classList.toggle("active", active);
      b.setAttribute("aria-checked", String(active));
    });
    syncVehicleRules();
  }

  function setMode(m) {
    state.mode = m;
    document.querySelectorAll("[data-mode]").forEach((b) => {
      const active = b.dataset.mode === m;
      b.classList.toggle("active", active);
      b.setAttribute("aria-checked", String(active));
    });
    syncVehicleRules();
  }

  function setAlgo(a) {
    state.algo = a;
    document.querySelectorAll("[data-algo]").forEach((b) => {
      const active = b.dataset.algo === a;
      b.classList.toggle("active", active);
      b.setAttribute("aria-checked", String(active));
    });
  }

  function syncVehicleRules() {
    const check = $("checkAvoidToll");
    const label = check.closest(".checkbox-row");
    const locked = state.vehicle === "motorcycle" || state.vehicle === "bus";

    if (locked) {
      check.checked = true;
      check.disabled = true;
      state.avoidToll = true;
      label.classList.add("disabled");
      $("avoidTollLabelText").textContent = state.vehicle === "motorcycle"
        ? "Hindari Tol (Wajib Motor)"
        : "Hindari Tol (Suroboyo Bus)";
    } else {
      check.disabled = false;
      state.avoidToll = check.checked;
      label.classList.remove("disabled");
      $("avoidTollLabelText").textContent = "Hindari Jalan Tol";
    }

    const oMap = { sequential: "Sesuai Urutan", greedy: "Otomatis (Greedy)" };
    const vMap = { car: "Mobil", motorcycle: "Motor", bus: "Bus" };
    $("activeModeBadge").textContent = `${oMap[state.orderMode]} • ${vMap[state.vehicle]}`;
  }

  function getRouteOptions() {
    return {
      mode: state.mode,
      vehicle: state.vehicle,
      avoidToll: state.avoidToll,
      blockedEdges: state.blockedEdges
    };
  }

  function calculateAndRender() {
    state.origin = $("selectOrigin").value;
    const container = $("resultContainer");

    if (!state.origin || !state.destinations.length) {
      state.seqResult = null;
      state.greedyResult = null;
      state.activeResult = null;
      $("orderCompareBanner").hidden = true;
      $("greedyLogBox").hidden = true;
      $("resultActionsBar").hidden = true;
      container.innerHTML = `<div class="empty-state">Pilih 1 Titik Awal dan minimal 1 Titik Tujuan di peta atau dropdown.</div>`;
      renderActiveVisuals();
      return;
    }

    const opts = getRouteOptions();
    const fn = getSelectedAlgoFn();

    // Hitung kedua cara sekaligus agar perbandingan jarak selalu terlihat akurat
    state.seqResult = solveSequentialMultiStop(state.graph, state.origin, state.destinations, opts, fn);
    state.greedyResult = solveGreedyMultiStop(state.graph, state.origin, state.destinations, opts, fn);
    state.activeResult = state.orderMode === "greedy" ? state.greedyResult : state.seqResult;

    renderOrderCompareBanner();
    renderGreedyLog();
    renderMultiStopDetails(state.activeResult, container);

    $("resultActionsBar").hidden = !(state.activeResult?.found);
    updateFavoriteBtn();
    if (state.activeResult?.found) addToHistory(state.origin, state.destinations, state.activeResult);
    renderActiveVisuals();
  }

  function renderOrderCompareBanner() {
    const banner = $("orderCompareBanner");
    const s = state.seqResult;
    const g = state.greedyResult;
    if (!s?.found || !g?.found) {
      banner.hidden = true;
      return;
    }

    const diff = Number((s.totalDistance - g.totalDistance).toFixed(1));
    const saveNote = diff > 0
      ? `<span class="compare-highlight">Otomatis (Greedy) hemat ${diff} km dibanding Sesuai Urutan</span>`
      : diff === 0
        ? `<span>Jarak Sesuai Urutan dan Otomatis (Greedy) sama (${s.totalDistance} km)</span>`
        : `<span>Urutan input lebih pendek ${Math.abs(diff)} km</span>`;

    banner.innerHTML = `
      <div class="compare-banner-row">
        <span>1. Sesuai Urutan: <strong>${s.totalDistance} km</strong></span>
        <span>2. Otomatis (Greedy): <strong>${g.totalDistance} km</strong></span>
      </div>
      <div>${saveNote}</div>`;
    banner.hidden = false;
  }

  function renderGreedyLog() {
    const box = $("greedyLogBox");
    const res = state.activeResult;
    if (!res?.found || res.orderMode !== "greedy" || !res.greedyDecisions.length) {
      box.hidden = true;
      return;
    }

    const items = res.greedyDecisions.map((d) => {
      const cands = d.candidates.map((c) => `${escapeHtml(c.name)} (${c.distance} km)`).join(", ");
      return `<li>Dari <strong>${escapeHtml(d.from)}</strong>: pilih <strong>${escapeHtml(d.chosen)}</strong> (${d.chosenDistance} km) <small>[kandidat: ${cands}]</small></li>`;
    }).join("");

    box.innerHTML = `<h3>Keputusan Greedy Algorithm (Terdekat Lebih Dulu)</h3><ol class="greedy-log-list">${items}</ol>`;
    box.hidden = false;
  }

  function renderMultiStopDetails(res, container) {
    if (!res?.found) {
      container.innerHTML = `<div class="empty-state">Tidak ditemukan jalur antar semua titik (cek jalan yang ditutup atau gunakan Mobil jika melewati tol).</div>`;
      return;
    }

    const badgeLabel = res.orderMode === "greedy" ? "Otomatis (Greedy)" : "Sesuai Urutan";
    const costText = res.vehicle === "bus"
      ? `Tiket Suroboyo Bus: <strong>${rp(res.transitFare)}</strong>`
      : `Estimasi Biaya: BBM ${rp(res.fuelCost)}${res.tollCost ? ` + Tol ${rp(res.tollCost)}` : ""} = <strong>${rp(res.totalTripCost)}</strong>`;

    // Urutan kunjungan bernomor: [A] Awal -> [1] Tujuan1 -> [2] Tujuan2
    const seqChips = res.stopSequence.map((stopName, i) => `
      <span class="node-chip">
        <span class="node-chip-badge">${i === 0 ? "A" : i}</span>
        <span>${escapeHtml(stopName)}</span>
      </span>`).join(" → ");

    // Rincian jarak tiap etape dan jarak tiap ruas jalan
    const legsHtml = res.legs.map((leg) => {
      const segs = leg.steps.map((s, idx) => `
        <li class="step-item">
          <strong>Ruas ${idx + 1}:</strong> ${escapeHtml(s.from)} → ${escapeHtml(s.to)} <em>(${escapeHtml(s.roadName)})</em>
          <div class="step-meta">${s.distance} km • ${s.normalTime} mnt normal / ${s.rushTime} mnt sibuk${s.isToll ? ` • Tol ${rp(s.tollFee)}` : ""}</div>
        </li>`).join("");

      return `
        <div class="leg-block">
          <div class="leg-head">
            <span>Etape ${leg.legNo}: ${escapeHtml(leg.from)} → ${escapeHtml(leg.to)}</span>
            <span class="leg-dist">${leg.distance} km</span>
          </div>
          <ol class="steps-list">${segs || '<li class="step-item">Titik sama (0 km)</li>'}</ol>
        </div>`;
    }).join("");

    container.innerHTML = `
      <div class="summary-box">
        <div class="summary-title">
          <span>Hasil Rute Multi-Tujuan</span>
          <span class="algo-badge">${badgeLabel} • ${escapeHtml(res.algorithm)}</span>
        </div>
        <div class="summary-metrics">
          <div class="metric"><strong>${res.totalDistance} km</strong><span>Jarak Total</span></div>
          <div class="metric"><strong>${res.visitOrder.length} titik</strong><span>Jumlah Tujuan</span></div>
          <div class="metric"><strong>${res.totalNormalTime} mnt</strong><span>Estimasi Waktu</span></div>
        </div>
        <div class="summary-cost">${costText}</div>
        <div>
          <span class="control-label" style="margin-bottom:4px;">Urutan Kunjungan:</span>
          <div class="summary-path-chips">${seqChips}</div>
        </div>
      </div>
      ${legsHtml}`;
  }

  function renderActiveVisuals() {
    renderSvgMap();
    if (state.mapType === "osm") renderLeafletLayers();
    if (state.mapType === "3d") draw3dScene();
  }

  // Membuat peta label badge: { origin: "A", destIdxMap: Map<name, number[]> }
  function getStopLabelsMap() {
    const seq = state.activeResult?.found ? state.activeResult.stopSequence : [state.origin, ...state.destinations];
    const map = new Map();
    seq.forEach((name, idx) => {
      const code = idx === 0 ? "A" : String(idx);
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(code);
    });
    return map;
  }

  // --------------------------------------------------------------------------
  // 5. PETA ASLI SURABAYA (LEAFLET + ESRI) & KLIK PIN BEBAS
  // --------------------------------------------------------------------------
  function switchMapMode(type) {
    state.mapType = type;
    $("btnViewOsm").setAttribute("aria-pressed", String(type === "osm"));
    $("btnViewSvg").setAttribute("aria-pressed", String(type === "svg"));
    $("btnView3d").setAttribute("aria-pressed", String(type === "3d"));

    $("leafletMapContainer").hidden = type !== "osm";
    $("svgMapContainer").hidden = type !== "svg";
    $("map3dContainer").hidden = type !== "3d";

    if (type === "osm") {
      stop3dLoop();
      initLeafletMap();
      setTimeout(() => { state.leaflet.map?.invalidateSize(); renderLeafletLayers(); }, 60);
    } else if (type === "svg") {
      stop3dLoop();
      renderSvgMap();
    } else if (type === "3d") {
      start3dLoop();
    }
  }

  function initLeafletMap() {
    if (state.leaflet.map || typeof L === "undefined") return;
    const map = L.map("leafletMap", { zoomControl: false }).setView([-7.285, 112.735], 12);

    Object.entries(ESRI_TILES).forEach(([key, cfg]) => {
      const layer = L.tileLayer(cfg.url, { maxZoom: 18, attribution: cfg.attr });
      layer.on("tileload", () => { state.leaflet.tileOk++; $("leafletOfflineNotice").hidden = true; });
      layer.on("tileerror", () => {
        state.leaflet.tileErr++;
        if (state.leaflet.tileOk === 0 && state.leaflet.tileErr >= 6) $("leafletOfflineNotice").hidden = false;
      });
      state.leaflet.basemaps[key] = layer;
    });

    state.leaflet.basemaps[state.basemap].addTo(map);
    state.leaflet.layers = L.layerGroup().addTo(map);

    // Klik area bebas di peta asli untuk menambah titik koordinat baru
    map.on("click", (e) => {
      if (state.blockRoadMode) return;
      const { lat, lng } = e.latlng;
      const pinName = `Pin Peta #${state.customPinCounter++}`;
      connectCustomPoint(state.graph, pinName, lat, lng);
      saveGraph();
      populateAllSelects();
      renderHome();

      if (state.pickingOrigin) {
        state.origin = pinName;
        $("selectOrigin").value = pinName;
        state.pickingOrigin = false;
        $("btnPickOrigin").setAttribute("aria-pressed", "false");
        $("mapPickBanner").textContent = "Klik titik atau area peta untuk tambah tujuan";
        showToast(`Titik Awal ditetapkan di ${pinName}`);
      } else {
        state.destinations.push(pinName);
        renderDestinationsList();
        showToast(`Titik tujuan bebas ditambahkan: ${pinName}`);
      }
      calculateAndRender();
    });

    map.on("mousemove", (e) => {
      $("statusCoords").textContent = `Surabaya • ${Math.abs(e.latlng.lat).toFixed(4)}° S, ${e.latlng.lng.toFixed(4)}° E`;
    });

    state.leaflet.map = map;
  }

  function switchBasemap(key) {
    if (!state.leaflet.map || !state.leaflet.basemaps[key]) return;
    Object.values(state.leaflet.basemaps).forEach((l) => {
      if (state.leaflet.map.hasLayer(l)) state.leaflet.map.removeLayer(l);
    });
    state.basemap = key;
    state.leaflet.basemaps[key].addTo(state.leaflet.map);
    document.querySelectorAll(".bm-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.basemap === key)));
  }

  function getActiveEdgeKeys() {
    const keys = new Set();
    const res = state.activeResult;
    if (res?.found && res.path.length > 1) {
      for (let i = 0; i < res.path.length - 1; i++) keys.add(makeEdgeKey(res.path[i], res.path[i + 1]));
    }
    return keys;
  }

  function renderLeafletLayers() {
    const group = state.leaflet.layers;
    if (!group || typeof L === "undefined") return;
    group.clearLayers();

    const activeKeys = getActiveEdgeKeys();
    const labelMap = getStopLabelsMap();

    // 1. Gambar ruas jaringan dasar & rute aktif
    state.graph.getUniqueEdges().forEach((edge) => {
      const m1 = state.graph.nodes.get(edge.from);
      const m2 = state.graph.nodes.get(edge.to);
      const coords = [[m1.lat, m1.lon], ...(edge.waypoints || []), [m2.lat, m2.lon]];
      const isBlocked = state.blockedEdges.has(edge.key);
      const isActive = activeKeys.has(edge.key);

      const line = L.polyline(coords, {
        color: isBlocked ? "#B54132" : isActive ? "#22543D" : (edge.isToll ? "#89986D" : "#7B8666"),
        weight: isActive ? 6.5 : 3,
        opacity: isActive ? 0.96 : 0.55,
        dashArray: isBlocked ? "6 6" : (edge.isToll ? "8 5" : null)
      }).addTo(group);

      line.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (state.blockRoadMode) toggleBlockedEdge(edge.key, edge.roadName);
      });
    });

    // 2. Gambar lokasi beserta badge urutan A, 1, 2, 3...
    state.graph.getNodeNames().forEach((name) => {
      const m = state.graph.nodes.get(name);
      const codes = labelMap.get(name);

      let marker;
      if (codes && codes.length) {
        const badgeStr = codes.join(",");
        const isOriginOnly = codes.length === 1 && codes[0] === "A";
        const icon = L.divIcon({
          className: "",
          iconSize: [26, 26],
          iconAnchor: [13, 13],
          html: `<div class="map-stop-badge ${isOriginOnly ? "origin" : "dest"}">${escapeHtml(badgeStr)}</div>`
        });
        marker = L.marker([m.lat, m.lon], { icon }).addTo(group);
      } else {
        marker = L.circleMarker([m.lat, m.lon], {
          radius: 6.5, color: "#FFFDF5", weight: 2, fillColor: "#89986D", fillOpacity: 0.95
        }).addTo(group);
      }

      marker.bindTooltip(`${name}${codes ? ` [${codes.join(",")}]` : ""}`, { direction: "top" });
      marker.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
        handleMapNodePick(name);
      });
    });
  }

  function handleMapNodePick(name) {
    if (state.pickingOrigin) {
      state.origin = name;
      $("selectOrigin").value = name;
      state.pickingOrigin = false;
      $("btnPickOrigin").setAttribute("aria-pressed", "false");
      $("mapPickBanner").textContent = "Klik titik atau area peta untuk tambah tujuan";
      calculateAndRender();
      showToast(`Titik Awal diubah ke: ${name}`);
    } else {
      addDestinationStop(name);
    }
  }

  // --------------------------------------------------------------------------
  // 6. PETA SKEMATIK SVG & KONTROL ZOOM/GESER
  // --------------------------------------------------------------------------
  function latLonToSvg(lat, lon) {
    return {
      x: 60 + ((lon - BOUNDS.lonMin) / (BOUNDS.lonMax - BOUNDS.lonMin)) * 800,
      y: 60 + ((BOUNDS.latMax - lat) / (BOUNDS.latMax - BOUNDS.latMin)) * 500
    };
  }

  function svgToLatLon(x, y) {
    const lon = BOUNDS.lonMin + ((x - 60) / 800) * (BOUNDS.lonMax - BOUNDS.lonMin);
    const lat = BOUNDS.latMax - ((y - 60) / 500) * (BOUNDS.latMax - BOUNDS.latMin);
    return { lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)) };
  }

  function applyViewBox() {
    const { x, y, w, h } = state.viewBox;
    $("surabayaMap").setAttribute("viewBox", `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
  }

  function zoomSvg(factor) {
    const vb = state.viewBox;
    const nw = Math.min(920, Math.max(280, vb.w * factor));
    const nh = (nw / 920) * 620;
    vb.x = Math.max(-120, Math.min(920 - nw + 120, vb.x + (vb.w - nw) / 2));
    vb.y = Math.max(-90, Math.min(620 - nh + 90, vb.y + (vb.h - nh) / 2));
    vb.w = nw; vb.h = nh;
    applyViewBox();
  }

  function renderSvgGrid() {
    let lines = "";
    for (let x = 0; x <= 920; x += 46) lines += `<line x1="${x}" y1="0" x2="${x}" y2="620" class="grid-line" />`;
    for (let y = 0; y <= 620; y += 46) lines += `<line x1="0" y1="${y}" x2="920" y2="${y}" class="grid-line" />`;
    $("layerGrid").innerHTML = lines;
  }

  function renderSvgMap() {
    const labelMap = getStopLabelsMap();
    const activeKeys = getActiveEdgeKeys();
    const activeNodes = new Set(state.activeResult?.path || []);

    let edgeHtml = "";
    let labelHtml = "";
    state.graph.getUniqueEdges().forEach((edge) => {
      const m1 = state.graph.nodes.get(edge.from), m2 = state.graph.nodes.get(edge.to);
      const p1 = latLonToSvg(m1.lat, m1.lon), p2 = latLonToSvg(m2.lat, m2.lon);
      const blocked = state.blockedEdges.has(edge.key);
      const cls = `edge-line ${edge.isToll ? "toll" : ""} ${blocked ? "blocked" : ""}`;

      edgeHtml += `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" class="${cls}" />`;
      edgeHtml += `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" class="edge-hit" data-edge-key="${escapeHtml(edge.key)}" data-road="${escapeHtml(edge.roadName)}" />`;

      if (activeKeys.has(edge.key) || blocked) {
        const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
        const val = blocked ? "TUTUP" : `${edge.distance}km`;
        labelHtml += `<g transform="translate(${mx.toFixed(1)}, ${my.toFixed(1)})"><rect x="-20" y="-8" width="40" height="16" rx="6" class="edge-label-pill" /><text class="edge-label-text">${val}</text></g>`;
      }
    });
    $("layerEdges").innerHTML = edgeHtml;
    $("layerEdgeLabels").innerHTML = labelHtml;

    if (state.activeResult?.found && state.activeResult.path.length > 1) {
      const pts = state.activeResult.path.map((name) => {
        const m = state.graph.nodes.get(name);
        const p = latLonToSvg(m.lat, m.lon);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      }).join(" ");
      $("layerActiveRoute").innerHTML = `<polyline points="${pts}" class="active-route-glow" /><polyline points="${pts}" class="active-route-core" />`;
    } else {
      $("layerActiveRoute").innerHTML = "";
    }

    let nodeHtml = "";
    state.graph.getNodeNames().forEach((name) => {
      const m = state.graph.nodes.get(name);
      const p = latLonToSvg(m.lat, m.lon);
      const codes = labelMap.get(name);
      const isOrigin = name === state.origin;
      const isDest = codes && codes.some((c) => c !== "A");
      const cls = [
        isOrigin ? "is-origin" : "",
        isDest ? "is-dest" : "",
        activeNodes.has(name) ? "on-route" : ""
      ].filter(Boolean).join(" ");

      const badgeText = codes ? `<text class="node-stop-num">${escapeHtml(codes.join(","))}</text>` : "";
      nodeHtml += `
        <g class="node-group ${cls}" data-node="${escapeHtml(name)}" transform="translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})">
          <circle r="${codes ? 11 : 7.5}" class="node-circle" />
          ${badgeText}
          <text y="-15" class="node-label">${escapeHtml(name)}</text>
        </g>`;
    });
    $("layerNodes").innerHTML = nodeHtml;

    $("layerNodes").querySelectorAll(".node-group").forEach((g) => {
      g.addEventListener("click", (e) => { e.stopPropagation(); handleMapNodePick(g.dataset.node); });
      g.addEventListener("mouseenter", () => {
        const name = g.dataset.node;
        const m = state.graph.nodes.get(name);
        const pos = latLonToSvg(m.lat, m.lon);
        const tip = $("mapTooltip");
        tip.innerHTML = `<strong>${escapeHtml(name)}</strong><br><small>${escapeHtml(m.region)} • Klik untuk jadikan tujuan</small>`;
        tip.style.left = `${Math.min(72, (pos.x / 920) * 100)}%`;
        tip.style.top = `${Math.min(75, (pos.y / 620) * 100)}%`;
        tip.hidden = false;
      });
      g.addEventListener("mouseleave", () => { $("mapTooltip").hidden = true; });
    });

    $("layerEdges").querySelectorAll(".edge-hit").forEach((line) => {
      line.addEventListener("click", (e) => {
        if (!state.blockRoadMode) return;
        e.stopPropagation();
        toggleBlockedEdge(line.dataset.edgeKey, line.dataset.road);
      });
    });
  }

  function initSvgInteractions() {
    const svg = $("surabayaMap");
    let drag = null;
    svg.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".node-group") || (state.blockRoadMode && e.target.closest(".edge-hit"))) return;
      drag = { x: e.clientX, y: e.clientY, vx: state.viewBox.x, vy: state.viewBox.y };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener("pointermove", (e) => {
      const rect = svg.getBoundingClientRect();
      const sx = state.viewBox.x + ((e.clientX - rect.left) / rect.width) * state.viewBox.w;
      const sy = state.viewBox.y + ((e.clientY - rect.top) / rect.height) * state.viewBox.h;
      const ll = svgToLatLon(sx, sy);
      $("statusCoords").textContent = `Surabaya • ${Math.abs(ll.lat).toFixed(4)}° S, ${ll.lon.toFixed(4)}° E`;
      if (!drag) return;
      state.viewBox.x = drag.vx - ((e.clientX - drag.x) / rect.width) * state.viewBox.w;
      state.viewBox.y = drag.vy - ((e.clientY - drag.y) / rect.height) * state.viewBox.h;
      applyViewBox();
    });
    svg.addEventListener("pointerup", () => { drag = null; });
    svg.addEventListener("wheel", (e) => {
      if (state.mapType !== "svg") return;
      e.preventDefault();
      zoomSvg(e.deltaY > 0 ? 1.12 : 0.88);
    }, { passive: false });
  }

  // --------------------------------------------------------------------------
  // 7. MODE KREASI: VISUAL 3D KOTA SURABAYA (PERSPECTIVE CANVAS)
  // --------------------------------------------------------------------------
  function project3D(lon, lat, elev, w, h) {
    // Normalisasi ke ruang 3D berpusat di tengah Surabaya [-1..1]
    const nx = ((lon - 112.725) / 0.095);
    const nz = ((lat + 7.285) / 0.095);
    const ny = elev;

    const cy = Math.cos(state.scene3d.yaw), sy = Math.sin(state.scene3d.yaw);
    const cp = Math.cos(state.scene3d.pitch), sp = Math.sin(state.scene3d.pitch);

    // Rotasi horizontal (yaw) lalu vertikal (pitch)
    const rx = nx * cy - nz * sy;
    const rz1 = nx * sy + nz * cy;
    const ry = ny * cp - rz1 * sp;
    const rz = ny * sp + rz1 * cp;

    const camDist = 3.25 / state.scene3d.zoom;
    const scale = (Math.min(w, h) * 0.82) / Math.max(0.6, camDist + rz);
    return {
      x: w / 2 + rx * scale,
      y: h * 0.56 - ry * scale,
      depth: rz,
      scale
    };
  }

  function draw3dScene() {
    const canvas = $("surabaya3dCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height;
    const dark = document.querySelector('meta[name="color-scheme"]')?.content === "dark";

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = dark ? "#151911" : "#F3EDD3";
    ctx.fillRect(0, 0, w, h);

    // 1. Lantai Dasar Peta 3D Surabaya & Grid
    const corners = [
      project3D(112.62, -7.18, 0, w, h),
      project3D(112.83, -7.18, 0, w, h),
      project3D(112.83, -7.40, 0, w, h),
      project3D(112.62, -7.40, 0, w, h)
    ];
    ctx.beginPath();
    corners.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
    ctx.closePath();
    ctx.fillStyle = dark ? "#1E2418" : "#FAF6E6";
    ctx.fill();
    ctx.strokeStyle = dark ? "#3A442F" : "#C5C0A3";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Grid 3D
    ctx.strokeStyle = dark ? "rgba(156,171,132,0.14)" : "rgba(137,152,109,0.22)";
    ctx.lineWidth = 1;
    for (let gx = 112.64; gx <= 112.82; gx += 0.03) {
      const a = project3D(gx, -7.18, 0, w, h), b = project3D(gx, -7.40, 0, w, h);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (let gz = -7.38; gz <= -7.20; gz += 0.03) {
      const a = project3D(112.62, gz, 0, w, h), b = project3D(112.83, gz, 0, w, h);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    // 2. Garis jalan datar di dasar 3D
    const activeKeys = getActiveEdgeKeys();
    state.graph.getUniqueEdges().forEach((e) => {
      const m1 = state.graph.nodes.get(e.from), m2 = state.graph.nodes.get(e.to);
      const p1 = project3D(m1.lon, m1.lat, 0.005, w, h);
      const p2 = project3D(m2.lon, m2.lat, 0.005, w, h);
      const isAct = activeKeys.has(e.key);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = isAct ? (dark ? "#C5D89D" : "#2D6A4F") : (dark ? "#465239" : "#C8C1A0");
      ctx.lineWidth = isAct ? 4 : 1.6;
      ctx.stroke();
    });

    // 3. Lengkungan Jalur Udara 3D antar Titik Tujuan (Etape) + Kendaraan Bergerak
    const res = state.activeResult;
    if (res?.found && res.path.length > 1) {
      // Gambar jalur melayang (elevasi 0.05) + bayangan
      ctx.beginPath();
      res.path.forEach((n, idx) => {
        const m = state.graph.nodes.get(n);
        const p = project3D(m.lon, m.lat, 0.07, w, h);
        if (idx === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = dark ? "#7ED9A4" : "#22543D";
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Kendaraan 3D berjalan sepanjang fullPath
      const path = res.path;
      const segPos = state.scene3d.t * (path.length - 1);
      const idx = Math.min(path.length - 2, Math.floor(segPos));
      const frac = segPos - idx;
      const ma = state.graph.nodes.get(path[idx]), mb = state.graph.nodes.get(path[idx + 1]);
      const vLon = ma.lon + (mb.lon - ma.lon) * frac;
      const vLat = ma.lat + (mb.lat - ma.lat) * frac;
      const veh = project3D(vLon, vLat, 0.11, w, h);

      ctx.beginPath();
      ctx.arc(veh.x, veh.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = "#F4B956";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#FFFDF5";
      ctx.stroke();
    }

    // 4. Pilar Gedung 3D untuk setiap Lokasi (diurutkan dari belakang ke depan / Painter's Algorithm)
    const labelMap = getStopLabelsMap();
    const sortedNodes = state.graph.getNodeNames().map((name) => {
      const m = state.graph.nodes.get(name);
      const codes = labelMap.get(name);
      const height = codes ? 0.18 : 0.07;
      const base = project3D(m.lon, m.lat, 0, w, h);
      const top = project3D(m.lon, m.lat, height, w, h);
      return { name, codes, base, top };
    }).sort((a, b) => b.base.depth - a.base.depth);

    state.scene3d.projectedNodes = sortedNodes;

    sortedNodes.forEach(({ name, codes, base, top }) => {
      const isOrigin = name === state.origin;
      const isDest = codes && codes.some((c) => c !== "A");
      const color = isOrigin ? "#2D6A4F" : isDest ? "#B54132" : "#89986D";
      const bw = codes ? 14 : 9;

      // Badan pilar 3D sederhana
      ctx.fillStyle = color;
      ctx.strokeStyle = dark ? "#161A12" : "#FFFDF5";
      ctx.lineWidth = 1.2;
      ctx.fillRect(top.x - bw / 2, top.y, bw, Math.max(4, base.y - top.y));
      ctx.strokeRect(top.x - bw / 2, top.y, bw, Math.max(4, base.y - top.y));

      // Kepala / Badge di puncak pilar
      if (codes) {
        ctx.beginPath();
        ctx.arc(top.x, top.y - 10, 11, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = "#FFFDF5";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = "#FFFDF5";
        ctx.font = "700 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(codes.join(","), top.x, top.y - 10);
      }

      ctx.fillStyle = dark ? "#F6F0D7" : "#242A1D";
      ctx.font = "600 10.5px 'Outfit', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(name, top.x, top.y - (codes ? 26 : 8));
    });
  }

  function start3dLoop() {
    if (state.scene3d.rafId || state.scene3d.skipped) return;
    const tick = () => {
      if (state.mapType !== "3d" || state.view !== "rute" || state.scene3d.skipped) {
        state.scene3d.rafId = null;
        return;
      }
      if (state.scene3d.animating) {
        state.scene3d.t = (state.scene3d.t + 0.0028) % 1;
      }
      draw3dScene();
      state.scene3d.rafId = requestAnimationFrame(tick);
    };
    state.scene3d.rafId = requestAnimationFrame(tick);
  }

  function stop3dLoop() {
    if (state.scene3d.rafId) {
      cancelAnimationFrame(state.scene3d.rafId);
      state.scene3d.rafId = null;
    }
  }

  function init3dInteractions() {
    const canvas = $("surabaya3dCanvas");
    let drag = null;
    let moved = false;

    canvas.addEventListener("pointerdown", (e) => {
      drag = { x: e.clientX, y: e.clientY, yaw: state.scene3d.yaw, pitch: state.scene3d.pitch };
      moved = false;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      state.scene3d.yaw = drag.yaw + dx * 0.007;
      state.scene3d.pitch = Math.max(0.2, Math.min(1.3, drag.pitch + dy * 0.006));
      draw3dScene();
    });
    canvas.addEventListener("pointerup", (e) => {
      if (!moved && drag) {
        const rect = canvas.getBoundingClientRect();
        const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
        const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
        // Cek apakah klik mengenai puncak pilar gedung 3D
        const hit = state.scene3d.projectedNodes.find((n) => Math.hypot(cx - n.top.x, cy - n.top.y) < 22);
        if (hit) handleMapNodePick(hit.name);
      }
      drag = null;
    });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      state.scene3d.zoom = Math.max(0.65, Math.min(2.1, state.scene3d.zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
      draw3dScene();
    }, { passive: false });

    // Hemat baterai: hentikan render 3D saat off-screen (contentvisibilityautostatechange + fallback)
    const box3d = $("map3dContainer");
    box3d.addEventListener("contentvisibilityautostatechange", (ev) => {
      state.scene3d.skipped = ev.skipped;
      if (ev.skipped) stop3dLoop();
      else if (state.mapType === "3d" && state.view === "rute") start3dLoop();
    });
    if (!("contentVisibility" in document.documentElement.style)) {
      new IntersectionObserver((entries) => {
        state.scene3d.skipped = !entries[0].isIntersecting;
        if (state.scene3d.skipped) stop3dLoop();
        else if (state.mapType === "3d" && state.view === "rute") start3dLoop();
      }).observe(box3d);
    }
  }

  // --------------------------------------------------------------------------
  // 8. SIMULASI VIDEO INTERAKTIF (SESUAI URUTAN VS GREEDY) & CRUD/RIWAYAT
  // --------------------------------------------------------------------------
  function prepareVideoScenario() {
    const val = $("vidScenarioSelect").value;
    let origin, dests;
    if (val === "current" && state.destinations.length) {
      origin = state.origin;
      dests = state.destinations;
    } else {
      const sc = MULTI_SCENARIOS[Number(val) || 0];
      origin = sc.origin;
      dests = sc.destinations;
    }
    state.videoSim.seq = solveSequentialMultiStop(state.graph, origin, dests, "distance", dijkstra);
    state.videoSim.greedy = solveGreedyMultiStop(state.graph, origin, dests, "distance", dijkstra);
    syncScrubberUI();
  }

  function syncScrubberUI() {
    const pct = Math.round(state.videoSim.progress * 1000);
    const scrubber = $("simVideoScrubber");
    scrubber.value = String(pct);
    scrubber.style.setProperty("--progress", `${(pct / 10).toFixed(1)}%`);
    $("vidTimeLabel").textContent = `${Math.round(state.videoSim.progress * 100)}%`;
  }

  function getPointAtProgress(res, progress) {
    if (!res?.found || res.path.length < 2) return null;
    const total = res.totalDistance || 1;
    let targetDist = progress * total;
    for (const step of res.steps) {
      if (targetDist <= step.distance) {
        const m1 = state.graph.nodes.get(step.from), m2 = state.graph.nodes.get(step.to);
        const f = step.distance > 0 ? targetDist / step.distance : 0;
        return { lat: m1.lat + (m2.lat - m1.lat) * f, lon: m1.lon + (m2.lon - m1.lon) * f, road: step.roadName };
      }
      targetDist -= step.distance;
    }
    const last = state.graph.nodes.get(res.path[res.path.length - 1]);
    return { lat: last.lat, lon: last.lon, road: "Tiba di tujuan akhir" };
  }

  function drawVideoFrame() {
    const canvas = $("simVideoCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height;
    const dark = document.querySelector('meta[name="color-scheme"]')?.content === "dark";
    const { seq, greedy, progress } = state.videoSim;

    ctx.fillStyle = dark ? "#181D13" : "#FAF6E6";
    ctx.fillRect(0, 0, w, h);

    // Garis pemisah tengah layar (Kiri: Sesuai Urutan, Kanan: Otomatis Greedy)
    ctx.strokeStyle = dark ? "#3B4430" : "#D6CFAF";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();

    const maxDist = Math.max(seq?.totalDistance || 1, greedy?.totalDistance || 1);
    const drawHalf = (offsetX, title, res, accent) => {
      const pad = 28;
      const boxW = w / 2 - pad * 2;
      const boxH = h - 105;
      const toXY = (lat, lon) => ({
        x: offsetX + pad + ((lon - BOUNDS.lonMin) / (BOUNDS.lonMax - BOUNDS.lonMin)) * boxW,
        y: 65 + ((BOUNDS.latMax - lat) / (BOUNDS.latMax - BOUNDS.latMin)) * boxH
      });

      // Header panel
      ctx.fillStyle = dark ? "#F6F0D7" : "#242A1D";
      ctx.font = "700 16px 'Fraunces', serif";
      ctx.textAlign = "left";
      ctx.fillText(title, offsetX + 20, 30);

      // Progress lokal terhadap jarak terpanjang
      const ratio = res?.found ? Math.min(1, (progress * maxDist) / Math.max(0.1, res.totalDistance)) : 0;
      const curKm = res?.found ? (res.totalDistance * ratio).toFixed(1) : "0.0";
      ctx.fillStyle = accent;
      ctx.font = "700 13px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(`${curKm} / ${res?.totalDistance || 0} km`, offsetX + w / 2 - 20, 30);

      // Jaringan jalan tipis latar
      ctx.strokeStyle = dark ? "#313928" : "#DFD8BC";
      ctx.lineWidth = 1.4;
      state.graph.getUniqueEdges().forEach((e) => {
        const p1 = toXY(state.graph.nodes.get(e.from).lat, state.graph.nodes.get(e.from).lon);
        const p2 = toXY(state.graph.nodes.get(e.to).lat, state.graph.nodes.get(e.to).lon);
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      });

      if (!res?.found) return;

      // Garis seluruh rute
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      res.path.forEach((n, i) => {
        const p = toXY(state.graph.nodes.get(n).lat, state.graph.nodes.get(n).lon);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();

      // Badge titik kunjungan (A, 1, 2, 3...)
      res.stopSequence.forEach((name, idx) => {
        const m = state.graph.nodes.get(name);
        const p = toXY(m.lat, m.lon);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? "#2D6A4F" : "#B54132";
        ctx.fill();
        ctx.strokeStyle = "#FFFDF5"; ctx.lineWidth = 1.8; ctx.stroke();

        ctx.fillStyle = "#FFFDF5";
        ctx.font = "700 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(idx === 0 ? "A" : String(idx), p.x, p.y);
      });

      // Kurir bergerak
      const pos = getPointAtProgress(res, ratio);
      if (pos) {
        const cp = toXY(pos.lat, pos.lon);
        ctx.beginPath(); ctx.arc(cp.x, cp.y, 8, 0, Math.PI * 2);
        ctx.fillStyle = "#F4B956"; ctx.fill();
        ctx.strokeStyle = "#242A1D"; ctx.lineWidth = 2; ctx.stroke();
      }

      // Status selesai / berjalan di bawah
      ctx.fillStyle = dark ? "#C2CCB0" : "#565F4A";
      ctx.font = "600 11.5px 'Outfit', sans-serif";
      ctx.textAlign = "left";
      const footerTxt = ratio >= 1
        ? `SELESAI! Total jarak: ${res.totalDistance} km (${res.visitOrder.join(" -> ")})`
        : `Urutan: ${res.stopSequence.join(" -> ")}`;
      ctx.fillText(footerTxt.slice(0, 58), offsetX + 20, h - 18);
    };

    drawHalf(0, "1. Sesuai Urutan (Input Asli)", seq, "#B54132");
    drawHalf(w / 2, "2. Otomatis (Greedy Algorithm)", greedy, "#2D6A4F");

    // Update teks narasi sinkron timeline
    if (seq?.found && greedy?.found) {
      const diff = Number((seq.totalDistance - greedy.totalDistance).toFixed(1));
      if (progress === 0) {
        $("vidCaption").textContent = "Siap mulai: perhatikan bagaimana Greedy memilih titik terdekat dulu sehingga selesai jauh lebih cepat.";
      } else if (progress < 0.99) {
        $("vidCaption").textContent = `Berjalan (${Math.round(progress * 100)}%): Greedy mengurutkan kunjungan menjadi ${greedy.visitOrder.join(" -> ")} sementara Sesuai Urutan tetap ${seq.visitOrder.join(" -> ")}.`;
      } else {
        $("vidCaption").textContent = diff > 0
          ? `Simulasi selesai: Otomatis (Greedy) menempuh ${greedy.totalDistance} km — hemat ${diff} km dibanding Sesuai Urutan (${seq.totalDistance} km).`
          : `Simulasi selesai: Sesuai Urutan ${seq.totalDistance} km, Otomatis (Greedy) ${greedy.totalDistance} km.`;
      }
    }
  }

  function startVideoSim() {
    if (state.videoSim.rafId || state.videoSim.skipped) return;
    if (state.videoSim.progress >= 1) state.videoSim.progress = 0;
    state.videoSim.playing = true;
    state.videoSim.lastTs = performance.now();
    $("labelVidPlay").textContent = "Jeda";

    const loop = (ts) => {
      if (!state.videoSim.playing || state.view !== "penjelasan" || state.videoSim.skipped) {
        state.videoSim.rafId = null;
        return;
      }
      const dt = (ts - state.videoSim.lastTs) / 1000;
      state.videoSim.lastTs = ts;
      state.videoSim.progress = Math.min(1, state.videoSim.progress + dt * 0.14 * state.videoSim.speed);
      syncScrubberUI();
      drawVideoFrame();
      if (state.videoSim.progress >= 1) {
        pauseVideoSim();
      } else {
        state.videoSim.rafId = requestAnimationFrame(loop);
      }
    };
    state.videoSim.rafId = requestAnimationFrame(loop);
  }

  function pauseVideoSim() {
    state.videoSim.playing = false;
    $("labelVidPlay").textContent = "Putar";
    if (state.videoSim.rafId) {
      cancelAnimationFrame(state.videoSim.rafId);
      state.videoSim.rafId = null;
    }
  }

  function initVideoSimControls() {
    $("btnVidPlay").addEventListener("click", () => {
      if (state.videoSim.playing) pauseVideoSim();
      else startVideoSim();
    });
    $("btnVidRestart").addEventListener("click", () => {
      pauseVideoSim();
      state.videoSim.progress = 0;
      syncScrubberUI();
      drawVideoFrame();
      startVideoSim();
    });
    $("simVideoScrubber").addEventListener("input", (e) => {
      pauseVideoSim();
      state.videoSim.progress = Number(e.target.value) / 1000;
      syncScrubberUI();
      drawVideoFrame();
    });
    $("vidSpeed").addEventListener("change", (e) => { state.videoSim.speed = Number(e.target.value) || 1; });
    $("vidScenarioSelect").addEventListener("change", () => {
      pauseVideoSim();
      state.videoSim.progress = 0;
      prepareVideoScenario();
      drawVideoFrame();
    });

    const vidBox = $("simVideoPlayer");
    vidBox.addEventListener("contentvisibilityautostatechange", (ev) => {
      state.videoSim.skipped = ev.skipped;
      if (ev.skipped) pauseVideoSim();
    });
    if (!("contentVisibility" in document.documentElement.style)) {
      new IntersectionObserver((entries) => {
        state.videoSim.skipped = !entries[0].isIntersecting;
        if (state.videoSim.skipped) pauseVideoSim();
      }).observe(vidBox);
    }
  }

  // Riwayat, Favorit & CRUD Peta
  function getHistoryData() {
    try {
      const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || "{}");
      return { favorites: raw.favorites || [], history: raw.history || [] };
    } catch { return { favorites: [], history: [] }; }
  }
  function saveHistoryData(data) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(data)); } catch {}
  }

  function addToHistory(origin, destinations, res) {
    const data = getHistoryData();
    const key = `${origin}|${destinations.join(",")}|${res.orderMode}`;
    const item = {
      key, origin, destinations: [...destinations], orderMode: res.orderMode, vehicle: state.vehicle,
      summary: `${res.totalDistance} km • ${res.visitOrder.length} tujuan • ${res.orderMode === "greedy" ? "Greedy" : "Sesuai Urutan"}`
    };
    data.history = [item, ...data.history.filter((h) => h.key !== key)].slice(0, 8);
    saveHistoryData(data);
    renderHistoryAndFavorites();
  }

  function updateFavoriteBtn() {
    const key = `${state.origin}|${state.destinations.join(",")}|${state.orderMode}`;
    const isFav = getHistoryData().favorites.some((f) => f.key === key);
    $("btnSaveFavorite").setAttribute("aria-pressed", String(isFav));
  }

  function renderHistoryAndFavorites() {
    const { favorites, history } = getHistoryData();
    const drawList = (items, emptyText, isFav) => {
      if (!items.length) return `<div class="empty-state">${emptyText}</div>`;
      return items.map((it, idx) => `
        <div class="history-item">
          <button type="button" class="history-main" data-load-idx="${idx}" data-is-fav="${isFav}">
            <strong>${escapeHtml(it.origin)} → ${escapeHtml(it.destinations.join(", "))}</strong>
            <small>${escapeHtml(it.summary)}</small>
          </button>
          <button type="button" class="btn-del-mini" data-del-idx="${idx}" data-is-fav="${isFav}" aria-label="Hapus">×</button>
        </div>`).join("");
    };

    $("favoritesList").innerHTML = drawList(favorites, "Belum ada rute favorit.", true);
    $("historyList").innerHTML = drawList(history, "Belum ada riwayat pencarian.", false);

    document.querySelectorAll(".history-main").forEach((b) => {
      b.addEventListener("click", () => {
        const list = b.dataset.isFav === "true" ? getHistoryData().favorites : getHistoryData().history;
        const item = list[Number(b.dataset.loadIdx)];
        if (!item) return;
        state.origin = item.origin;
        state.destinations = [...item.destinations];
        $("selectOrigin").value = item.origin;
        setOrderMode(item.orderMode || "greedy");
        setVehicle(item.vehicle || "car");
        renderDestinationsList();
        calculateAndRender();
        switchSidebarTab("result");
      });
    });

    document.querySelectorAll(".btn-del-mini").forEach((b) => {
      b.addEventListener("click", () => {
        const data = getHistoryData();
        const key = b.dataset.isFav === "true" ? "favorites" : "history";
        data[key].splice(Number(b.dataset.delIdx), 1);
        saveHistoryData(data);
        renderHistoryAndFavorites();
        updateFavoriteBtn();
      });
    });
  }

  function toggleBlockedEdge(edgeKey, roadName = "") {
    if (state.blockedEdges.has(edgeKey)) state.blockedEdges.delete(edgeKey);
    else state.blockedEdges.add(edgeKey);
    saveBlockedEdges();
    renderBlockedUI();
    calculateAndRender();
    showToast(state.blockedEdges.has(edgeKey) ? `Ruas ditutup: ${roadName || edgeKey}` : "Ruas dibuka kembali");
  }

  function renderBlockedUI() {
    const count = state.blockedEdges.size;
    $("blockedStatusWrap").hidden = count === 0;
    $("blockedCountText").textContent = `${count} ruas ditutup`;

    const edges = state.graph.getUniqueEdges();
    $("blockedEdgesList").innerHTML = Array.from(state.blockedEdges).map((k) => {
      const e = edges.find((x) => x.key === k);
      const label = e ? e.roadName : k.replace("||", " ↔ ");
      return `<button type="button" class="blocked-chip" data-unblock="${escapeHtml(k)}">${escapeHtml(label)} ×</button>`;
    }).join("");

    $("blockedEdgesList").querySelectorAll("[data-unblock]").forEach((btn) => {
      btn.addEventListener("click", () => toggleBlockedEdge(btn.dataset.unblock));
    });
  }

  function populateAllSelects() {
    const nodes = state.graph.getNodeNames();
    const optsHtml = nodes.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("");

    ["selectOrigin", "selectAddDest", "edgeFrom", "edgeTo"].forEach((id) => {
      const sel = $(id);
      const prev = sel.value;
      sel.innerHTML = optsHtml;
      if (nodes.includes(prev)) sel.value = prev;
    });

    if (nodes.includes(state.origin)) $("selectOrigin").value = state.origin;
    if (nodes.includes("ITS Sukolilo") && !$("selectAddDest").value) $("selectAddDest").value = "ITS Sukolilo";

    $("selectBlockEdge").innerHTML = state.graph.getUniqueEdges().map((e) =>
      `<option value="${escapeHtml(e.key)}">${escapeHtml(e.roadName)} (${escapeHtml(e.from)} ↔ ${escapeHtml(e.to)})</option>`
    ).join("");
  }

  function bindAllEvents() {
    $("homeQuickForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.origin = $("homeOrigin").value;
      const list = [$("homeDest1").value, $("homeDest2").value];
      if ($("homeDest3").value) list.push($("homeDest3").value);
      state.destinations = list;
      $("selectOrigin").value = state.origin;
      setOrderMode($("homeOrderMode").value);
      renderDestinationsList();
      navigateTo("rute");
      calculateAndRender();
    });

    $("selectOrigin").addEventListener("change", () => { state.origin = $("selectOrigin").value; calculateAndRender(); });
    $("btnAddDest").addEventListener("click", () => addDestinationStop($("selectAddDest").value));
    $("btnClearDests").addEventListener("click", () => {
      state.destinations = [];
      renderDestinationsList();
      calculateAndRender();
    });

    $("btnPickOrigin").addEventListener("click", () => {
      state.pickingOrigin = !state.pickingOrigin;
      $("btnPickOrigin").setAttribute("aria-pressed", String(state.pickingOrigin));
      $("mapPickBanner").textContent = state.pickingOrigin
        ? "Mode Pilih Awal aktif: klik titik di peta untuk mengganti Titik Awal (A)"
        : "Klik titik atau area peta untuk tambah tujuan";
    });

    document.querySelectorAll("[data-ordermode]").forEach((b) => b.addEventListener("click", () => { setOrderMode(b.dataset.ordermode); calculateAndRender(); }));
    document.querySelectorAll("[data-vehicle]").forEach((b) => b.addEventListener("click", () => { setVehicle(b.dataset.vehicle); calculateAndRender(); }));
    document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => { setMode(b.dataset.mode); calculateAndRender(); }));
    document.querySelectorAll("[data-algo]").forEach((b) => b.addEventListener("click", () => { setAlgo(b.dataset.algo); calculateAndRender(); }));

    $("checkAvoidToll").addEventListener("change", (e) => { state.avoidToll = e.target.checked; calculateAndRender(); });
    $("btnFindRoute").addEventListener("click", calculateAndRender);

    $("btnSaveFavorite").addEventListener("click", () => {
      if (!state.activeResult?.found) return showToast("Hitung rute terlebih dahulu");
      const data = getHistoryData();
      const key = `${state.origin}|${state.destinations.join(",")}|${state.orderMode}`;
      const idx = data.favorites.findIndex((f) => f.key === key);
      if (idx >= 0) {
        data.favorites.splice(idx, 1);
        showToast("Dihapus dari favorit");
      } else {
        data.favorites.unshift({
          key, origin: state.origin, destinations: [...state.destinations],
          orderMode: state.orderMode, vehicle: state.vehicle,
          summary: `${state.activeResult.totalDistance} km • ${state.activeResult.visitOrder.length} tujuan`
        });
        showToast("Disimpan ke favorit");
      }
      saveHistoryData(data);
      updateFavoriteBtn();
      renderHistoryAndFavorites();
    });

    $("btnClearHistory").addEventListener("click", () => {
      const data = getHistoryData(); data.history = [];
      saveHistoryData(data); renderHistoryAndFavorites();
      showToast("Riwayat pencarian dihapus");
    });

    $("btnCopyRoute").addEventListener("click", async () => {
      const r = state.activeResult;
      if (!r?.found) return;
      const text = `SuroboyoRoute (${r.orderMode === "greedy" ? "Otomatis Greedy" : "Sesuai Urutan"}): ${r.stopSequence.join(" -> ")} | Total Jarak: ${r.totalDistance} km | Estimasi: ${r.totalNormalTime} mnt | Biaya: ${rp(r.totalTripCost)}`;
      try { await navigator.clipboard.writeText(text); } catch {}
      $("btnCopyRoute").dataset.copied = "true";
      $("copyBtnText").textContent = "Tersalin";
      setTimeout(() => { $("btnCopyRoute").dataset.copied = "false"; $("copyBtnText").textContent = "Salin Rute"; }, 2000);
    });
    $("btnPrintRoute").addEventListener("click", () => window.print());

    // Kontrol Mode Peta (Asli / Skematik / 3D)
    $("btnViewOsm").addEventListener("click", () => switchMapMode("osm"));
    $("btnViewSvg").addEventListener("click", () => switchMapMode("svg"));
    $("btnView3d").addEventListener("click", () => switchMapMode("3d"));
    $("btnFallbackSvg").addEventListener("click", () => switchMapMode("svg"));
    document.querySelectorAll(".bm-btn").forEach((b) => b.addEventListener("click", () => switchBasemap(b.dataset.basemap)));

    $("btnZoomIn").addEventListener("click", () => {
      if (state.mapType === "osm") state.leaflet.map?.zoomIn();
      else if (state.mapType === "3d") { state.scene3d.zoom = Math.min(2.1, state.scene3d.zoom * 1.15); draw3dScene(); }
      else zoomSvg(0.8);
    });
    $("btnZoomOut").addEventListener("click", () => {
      if (state.mapType === "osm") state.leaflet.map?.zoomOut();
      else if (state.mapType === "3d") { state.scene3d.zoom = Math.max(0.65, state.scene3d.zoom * 0.87); draw3dScene(); }
      else zoomSvg(1.25);
    });
    $("btnZoomReset").addEventListener("click", () => {
      if (state.mapType === "osm") state.leaflet.map?.setView([-7.285, 112.735], 12);
      else if (state.mapType === "3d") { state.scene3d.yaw = -0.45; state.scene3d.pitch = 0.62; state.scene3d.zoom = 1.05; draw3dScene(); }
      else { state.viewBox = { x: 0, y: 0, w: 920, h: 620 }; applyViewBox(); }
    });

    $("btnToggle3dAnim").addEventListener("click", () => {
      state.scene3d.animating = !state.scene3d.animating;
      $("label3dAnim").textContent = state.scene3d.animating ? "Jeda Animasi 3D" : "Putar Animasi 3D";
    });

    $("btnBlockRoadMode").addEventListener("click", () => {
      state.blockRoadMode = !state.blockRoadMode;
      $("btnBlockRoadMode").setAttribute("aria-pressed", String(state.blockRoadMode));
      showToast(state.blockRoadMode ? "Mode Tutup Jalan aktif: klik ruas jalan di peta" : "Mode Tutup Jalan dimatikan");
    });

    $("btnToggleBlockEdge").addEventListener("click", () => {
      const sel = $("selectBlockEdge");
      if (sel.value) toggleBlockedEdge(sel.value, sel.options[sel.selectedIndex].text);
    });
    $("btnClearBlocked").addEventListener("click", () => {
      state.blockedEdges.clear(); saveBlockedEdges(); renderBlockedUI(); calculateAndRender();
      showToast("Semua penutupan jalan dibuka");
    });

    $("formAddEdge").addEventListener("submit", (e) => {
      e.preventDefault();
      const from = $("edgeFrom").value, to = $("edgeTo").value;
      if (from === to) return showToast("Lokasi asal dan tujuan harus berbeda");
      state.graph.addEdge(from, to, {
        roadName: $("edgeRoad").value, distance: $("edgeDist").value,
        normalTime: $("edgeNormal").value, rushTime: $("edgeRush").value,
        isToll: $("edgeToll").checked, tollFee: $("edgeToll").checked ? $("edgeTollFee").value : 0
      });
      saveGraph(); populateAllSelects(); renderHome(); calculateAndRender();
      showToast(`Ruas ${from} ↔ ${to} disimpan`);
    });

    $("formAddNode").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("newNodeName").value.trim();
      if (!name) return;
      state.graph.addNode(name, {
        lat: Number($("newNodeLat").value), lon: Number($("newNodeLon").value),
        region: $("newNodeRegion").value, category: $("newNodeCategory").value || "Landmark",
        desc: "Lokasi tambahan pengguna"
      });
      saveGraph(); populateAllSelects(); renderHome(); renderActiveVisuals();
      $("newNodeName").value = "";
      showToast(`Lokasi "${name}" ditambahkan`);
    });

    $("btnExport").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.graph.toJSON(), null, 2)], { type: "application/json" });
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "suroboyowise-graf.json" });
      a.click(); URL.revokeObjectURL(a.href);
    });
    $("fileImport").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      file.text().then((txt) => {
        const g = RouteGraph.fromJSON(JSON.parse(txt));
        if (g.getNodeNames().length < 2) throw new Error();
        state.graph = g; saveGraph(); populateAllSelects(); renderHome(); calculateAndRender();
        showToast("Data graf JSON berhasil dimuat");
      }).catch(() => showToast("File JSON tidak valid"));
      e.target.value = "";
    });
    $("btnReset").addEventListener("click", () => {
      state.graph = createDefaultGraph();
      state.blockedEdges.clear();
      state.origin = "Tunjungan";
      state.destinations = ["Bandara Juanda", "Stasiun Gubeng", "ITS Sukolilo"];
      saveGraph(); saveBlockedEdges();
      populateAllSelects(); renderBlockedUI(); renderDestinationsList(); renderHome(); calculateAndRender();
      showToast("Data peta dikembalikan ke setelan awal Surabaya");
    });

    $("dirSearch").addEventListener("input", renderDirectory);
    $("dirRegion").addEventListener("change", renderDirectory);
    document.querySelectorAll(".dir-type-btn").forEach((b) => {
      b.addEventListener("click", () => {
        dirRoadFilter = b.dataset.roadtype;
        document.querySelectorAll(".dir-type-btn").forEach((x) => x.classList.toggle("active", x === b));
        renderDirectory();
      });
    });
  }

  // --------------------------------------------------------------------------
  // INISIALISASI APLIKASI
  // --------------------------------------------------------------------------
  function init() {
    initThemeAndNav();
    renderSvgGrid();
    populateAllSelects();
    renderDestinationsList();
    syncVehicleRules();
    renderBlockedUI();
    renderHome();
    renderHistoryAndFavorites();
    initSvgInteractions();
    init3dInteractions();
    initVideoSimControls();
    bindAllEvents();
    calculateAndRender();
    navigateTo(window.location.hash.replace("#", "") || "home");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
