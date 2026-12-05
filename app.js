/**
 * ============================================================================
 * app.js — Logika Utama & Pengendali Antarmuka SuroboyoRoute
 * ============================================================================
 * Kode dibagi menjadi 7 bagian utama agar mudah dipahami saat demo:
 *   1. Konfigurasi & State Aplikasi
 *   2. Navigasi Halaman (SPA), Menu Mobile & Tema Gelap/Terang
 *   3. Halaman Home & Direktori Surabaya
 *   4. Peta Skematik SVG & Kontrol Zoom/Geser
 *   5. Peta Asli Surabaya (Leaflet + Esri ArcGIS)
 *   6. Perhitungan Rute, Simulasi Algoritma, Salin & Cetak
 *   7. Riwayat, Favorit & Kelola Data Graf (CRUD + JSON)
 */

(() => {
  const { createDefaultGraph } = window.SurabayaData;
  const {
    RouteGraph, makeEdgeKey, dijkstra, aStar,
    bellmanFord, kShortestPaths, runMultiStop, compareAlgorithms
  } = window.SurabayaAlgorithms;

  // --------------------------------------------------------------------------
  // 1. KONFIGURASI & STATE APLIKASI
  // --------------------------------------------------------------------------
  const STORAGE_KEY = "suroboyowise_graph_v2";
  const THEME_KEY = "color-scheme";
  const HISTORY_KEY = "suroboyowise_history_v1";
  const BLOCKED_KEY = "suroboyowise_blocked_v1";

  const VIEW_TITLES = {
    home: "Home | SuroboyoRoute — Rute Tercepat Surabaya",
    rute: "Peta & Cari Rute | SuroboyoRoute",
    direktori: "Direktori Surabaya | SuroboyoRoute",
    algoritma: "Algoritma Graf | SuroboyoRoute"
  };

  const POPULAR_CORRIDORS = [
    { from: "Tanjung Perak", to: "Bandara Juanda", desc: "Pelabuhan Utara menuju Bandara via Tol / MERR" },
    { from: "Tunjungan", to: "ITS Sukolilo", desc: "Pusat Kota menuju Kawasan Kampus Timur" },
    { from: "CitraLand", to: "Stasiun Gubeng", desc: "Surabaya Barat menuju Stasiun Pusat" },
    { from: "Suramadu", to: "Bundaran Waru", desc: "Gerbang Madura menuju Pintu Selatan" }
  ];

  // Sumber tile Esri (tidak diblokir di browser lokal & tanpa API key)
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

  // Batas koordinat GPS untuk proyeksi ke kanvas SVG (920 x 620)
  const BOUNDS = { latMax: -7.192, latMin: -7.392, lonMin: 112.630, lonMax: 112.820 };

  const state = {
    graph: loadGraph(),
    view: "home",
    mapType: "svg",       // "svg" | "osm" (Leaflet Esri)
    basemap: "street",    // "street" | "topo" | "satellite"
    vehicle: "car",       // "car" | "motorcycle" | "bus"
    mode: "normalTime",   // "normalTime" | "rushTime" | "distance"
    algo: "dijkstra",     // "dijkstra" | "astar" | "bellman" | "compare" | "kshortest"
    avoidToll: false,
    blockedEdges: loadBlockedEdges(),
    blockRoadMode: false,
    pickingCoords: false,
    pickStep: "origin",
    lastResult: null,
    alternatives: [],
    selectedAltIdx: 0,
    viewBox: { x: 0, y: 0, w: 920, h: 620 },
    sim: { trace: [], stepIdx: -1, playing: false, timer: null },
    leaflet: { map: null, basemaps: {}, layers: null, tileOk: 0, tileErr: 0 }
  };

  // Helper singkat untuk ambil elemen DOM & format Rupiah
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
        if (g.getNodeNames().length > 0) return g;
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
    } catch {
      return new Set();
    }
  }

  function saveBlockedEdges() {
    try { localStorage.setItem(BLOCKED_KEY, JSON.stringify(Array.from(state.blockedEdges))); } catch {}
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

    // Tutup menu mobile setelah klik link
    $("site-menu").classList.remove("open");
    $("menuButton").setAttribute("aria-expanded", "false");

    if (valid === "direktori") renderDirectory();
    if (valid === "rute" && state.mapType === "osm" && state.leaflet.map) {
      setTimeout(() => state.leaflet.map.invalidateSize(), 60);
    }
  }

  function initThemeAndNav() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const updateThemeBtn = () => {
      const isDark = meta.content === "dark" ||
        (meta.content === "light dark" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      $("btnTheme").setAttribute("aria-label", isDark ? "Ganti ke mode terang" : "Ganti ke mode gelap");
    };
    updateThemeBtn();

    $("btnTheme").addEventListener("click", () => {
      const next = meta.content === "dark" ? "light" : "dark";
      meta.content = next;
      try { localStorage.setItem(THEME_KEY, next); } catch {}
      updateThemeBtn();
    });

    // Menu mobile toggle
    $("menuButton").addEventListener("click", () => {
      const open = $("site-menu").classList.toggle("open");
      $("menuButton").setAttribute("aria-expanded", String(open));
    });

    // Semua link navigasi antar halaman
    document.querySelectorAll("[data-view], [data-nav]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        const target = el.dataset.view || el.dataset.nav;
        if (el.dataset.presetAlgo) setAlgo(el.dataset.presetAlgo);
        navigateTo(target);
        if (target === "rute" && el.dataset.presetAlgo) calculateAndRender();
      });
    });

    window.addEventListener("hashchange", () => navigateTo(window.location.hash.replace("#", "")));

    // Tab di panel kiri (Hasil / Riwayat / Kelola Peta)
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchSidebarTab(btn.dataset.tab));
    });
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
    $("homeMetaLine").textContent = `${nodes.length} titik lokasi • ${edges.length} ruas arteri & tol • Peta Skematik & Peta Asli Surabaya`;

    // Isi dropdown Pencarian Cepat di Home
    ["homeOrigin", "homeDest"].forEach((id, i) => {
      const sel = $(id);
      const prev = sel.value;
      sel.innerHTML = nodes.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("");
      if (nodes.includes(prev)) sel.value = prev;
      else sel.value = i === 0 ? (nodes.includes("Tanjung Perak") ? "Tanjung Perak" : nodes[0]) : (nodes.includes("Bandara Juanda") ? "Bandara Juanda" : nodes[nodes.length - 1]);
    });

    // Gambar ilustrasi graf tipis di belakang judul Home
    const svg = $("homeBackdropSvg");
    const toBgXY = (lat, lon) => ({
      x: 40 + ((lon - BOUNDS.lonMin) / (BOUNDS.lonMax - BOUNDS.lonMin)) * 560,
      y: 25 + ((BOUNDS.latMax - lat) / (BOUNDS.latMax - BOUNDS.latMin)) * 310
    });
    let html = "";
    edges.forEach((e) => {
      const a = toBgXY(state.graph.nodes.get(e.from).lat, state.graph.nodes.get(e.from).lon);
      const b = toBgXY(state.graph.nodes.get(e.to).lat, state.graph.nodes.get(e.to).lon);
      html += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" class="hero-backdrop-edge ${e.isToll ? "toll" : ""}" />`;
    });
    nodes.forEach((name) => {
      const meta = state.graph.nodes.get(name);
      const p = toBgXY(meta.lat, meta.lon);
      html += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" class="hero-backdrop-node" />`;
    });
    svg.innerHTML = html;

    // Render 4 kartu Rute Populer tanpa kotak badge berlebihan
    const grid = $("homePopularGrid");
    grid.innerHTML = POPULAR_CORRIDORS.map((item) => {
      const res = dijkstra(state.graph, item.from, item.to, { mode: "normalTime", vehicle: "car" });
      const metrics = res.found ? `${res.totalDistance} km • ${res.totalNormalTime} mnt` : "Belum terhubung";
      return `
        <button type="button" class="popular-card" data-pop-from="${escapeHtml(item.from)}" data-pop-to="${escapeHtml(item.to)}">
          <span class="popular-route-title">${escapeHtml(item.from)} → ${escapeHtml(item.to)}</span>
          <span class="popular-route-sub">${escapeHtml(item.desc)}</span>
          <span class="popular-route-meta">${metrics}</span>
        </button>`;
    }).join("");

    grid.querySelectorAll(".popular-card").forEach((card) => {
      card.addEventListener("click", () => {
        loadPresetRoute(card.dataset.popFrom, card.dataset.popTo);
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
      const matchRegion = region === "all" || (region === "Custom" ? m.category === "Simpul Kustom" : m.region === region);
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
  // 4. PETA SKEMATIK SVG & KONTROL ZOOM/GESER
  // --------------------------------------------------------------------------
  function latLonToSvg(lat, lon) {
    const x = 60 + ((lon - BOUNDS.lonMin) / (BOUNDS.lonMax - BOUNDS.lonMin)) * 800;
    const y = 60 + ((BOUNDS.latMax - lat) / (BOUNDS.latMax - BOUNDS.latMin)) * 500;
    return { x, y };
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
    vb.w = nw;
    vb.h = nh;
    applyViewBox();
  }

  function renderSvgGrid() {
    let lines = "";
    for (let x = 0; x <= 920; x += 46) lines += `<line x1="${x}" y1="0" x2="${x}" y2="620" class="grid-line" />`;
    for (let y = 0; y <= 620; y += 46) lines += `<line x1="0" y1="${y}" x2="920" y2="${y}" class="grid-line" />`;
    $("layerGrid").innerHTML = lines;
  }

  function getActiveEdgeKeys() {
    const keys = new Set();
    const res = state.lastResult;
    if (res?.found && res.path.length > 1) {
      for (let i = 0; i < res.path.length - 1; i++) keys.add(makeEdgeKey(res.path[i], res.path[i + 1]));
    }
    return keys;
  }

  function renderSvgMap() {
    const edgesLayer = $("layerEdges");
    const routeLayer = $("layerActiveRoute");
    const simLayer = $("layerSimOverlay");
    const labelsLayer = $("layerEdgeLabels");
    const nodesLayer = $("layerNodes");

    const origin = $("selectOrigin").value;
    const waypoint = $("selectWaypoint").value;
    const dest = $("selectDest").value;
    const activeNodes = new Set(state.lastResult?.path || []);
    const activeKeys = getActiveEdgeKeys();

    // 1. Gambar semua ruas jalan
    let edgeHtml = "";
    let labelHtml = "";
    state.graph.getUniqueEdges().forEach((edge) => {
      const m1 = state.graph.nodes.get(edge.from);
      const m2 = state.graph.nodes.get(edge.to);
      const p1 = latLonToSvg(m1.lat, m1.lon);
      const p2 = latLonToSvg(m2.lat, m2.lon);
      const blocked = state.blockedEdges.has(edge.key);
      const cls = `edge-line ${edge.isToll ? "toll" : ""} ${blocked ? "blocked" : ""}`;

      edgeHtml += `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" class="${cls}" />`;
      edgeHtml += `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" class="edge-hit" data-edge-key="${escapeHtml(edge.key)}" data-road="${escapeHtml(edge.roadName)}" />`;

      if (activeKeys.has(edge.key) || blocked) {
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        const val = blocked ? "TUTUP" : (state.mode === "distance" ? `${edge.distance}km` : `${state.mode === "rushTime" ? edge.rushTime : edge.normalTime}m`);
        labelHtml += `<g transform="translate(${mx.toFixed(1)}, ${my.toFixed(1)})"><rect x="-20" y="-8" width="40" height="16" rx="6" class="edge-label-pill" /><text class="edge-label-text">${val}</text></g>`;
      }
    });
    edgesLayer.innerHTML = edgeHtml;
    labelsLayer.innerHTML = labelHtml;

    // 2. Gambar jalur rute tercepat menyala (glow)
    if (state.lastResult?.found && state.lastResult.path.length > 1) {
      const pts = state.lastResult.path.map((name) => {
        const m = state.graph.nodes.get(name);
        const p = latLonToSvg(m.lat, m.lon);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      }).join(" ");
      routeLayer.innerHTML = `<polyline points="${pts}" class="active-route-glow" /><polyline points="${pts}" class="active-route-core" />`;
    } else {
      routeLayer.innerHTML = "";
    }

    // 3. Gambar cincin simulasi algoritma jika sedang diputar
    const step = state.sim.trace[state.sim.stepIdx];
    if (step) {
      let simHtml = "";
      step.visited.forEach((n) => {
        const m = state.graph.nodes.get(n);
        if (!m) return;
        const p = latLonToSvg(m.lat, m.lon);
        const isCur = n === step.current;
        simHtml += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isCur ? 14 : 11}" class="sim-node-ring ${isCur ? "current" : "visited"}" />`;
      });
      simLayer.innerHTML = simHtml;
    } else {
      simLayer.innerHTML = "";
    }

    // 4. Gambar 16+ titik lokasi
    let nodeHtml = "";
    state.graph.getNodeNames().forEach((name) => {
      const m = state.graph.nodes.get(name);
      const p = latLonToSvg(m.lat, m.lon);
      const flags = [
        name === origin ? "is-origin" : "",
        name === dest ? "is-dest" : "",
        name === waypoint ? "is-waypoint" : "",
        activeNodes.has(name) ? "on-route" : ""
      ].filter(Boolean).join(" ");

      nodeHtml += `
        <g class="node-group ${flags}" data-node="${escapeHtml(name)}" transform="translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})">
          <circle r="7.5" class="node-circle" />
          <text y="-12" class="node-label">${escapeHtml(name)}</text>
        </g>`;
    });
    nodesLayer.innerHTML = nodeHtml;

    // Event klik titik & klik ruas jalan
    nodesLayer.querySelectorAll(".node-group").forEach((g) => {
      g.addEventListener("click", (e) => {
        e.stopPropagation();
        handleNodeClick(g.dataset.node);
      });
      g.addEventListener("mouseenter", () => showNodeTooltip(g.dataset.node, latLonToSvg(state.graph.nodes.get(g.dataset.node).lat, state.graph.nodes.get(g.dataset.node).lon)));
      g.addEventListener("mouseleave", () => { $("mapTooltip").hidden = true; });
    });

    edgesLayer.querySelectorAll(".edge-hit").forEach((line) => {
      line.addEventListener("click", (e) => {
        if (!state.blockRoadMode) return;
        e.stopPropagation();
        toggleBlockedEdge(line.dataset.edgeKey, line.dataset.road);
      });
    });

    if (state.mapType === "osm") renderLeafletLayers();
  }

  function showNodeTooltip(name, svgPos) {
    const m = state.graph.nodes.get(name);
    if (!m) return;
    const tip = $("mapTooltip");
    tip.innerHTML = `<strong>${escapeHtml(name)}</strong><br><small>${escapeHtml(m.region)} • ${escapeHtml(m.category)}</small>`;
    tip.style.left = `${Math.min(72, (svgPos.x / 920) * 100)}%`;
    tip.style.top = `${Math.min(75, (svgPos.y / 620) * 100)}%`;
    tip.hidden = false;
  }

  function initSvgInteractions() {
    const svg = $("surabayaMap");
    let drag = null;

    svg.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".node-group") || (state.blockRoadMode && e.target.closest(".edge-hit"))) return;
      if (state.pickingCoords) {
        const rect = svg.getBoundingClientRect();
        const x = state.viewBox.x + ((e.clientX - rect.left) / rect.width) * state.viewBox.w;
        const y = state.viewBox.y + ((e.clientY - rect.top) / rect.height) * state.viewBox.h;
        const ll = svgToLatLon(x, y);
        $("newNodeLat").value = ll.lat;
        $("newNodeLon").value = ll.lon;
        state.pickingCoords = false;
        $("btnPickCoords").setAttribute("aria-pressed", "false");
        showToast(`Koordinat diambil: ${ll.lat}, ${ll.lon}`);
        return;
      }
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
      const dx = ((e.clientX - drag.x) / rect.width) * state.viewBox.w;
      const dy = ((e.clientY - drag.y) / rect.height) * state.viewBox.h;
      state.viewBox.x = drag.vx - dx;
      state.viewBox.y = drag.vy - dy;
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
  // 5. PETA ASLI SURABAYA (LEAFLET + ESRI ARCGIS TILES)
  // --------------------------------------------------------------------------
  function switchMapMode(type) {
    state.mapType = type;
    $("btnViewSvg").setAttribute("aria-pressed", String(type === "svg"));
    $("btnViewOsm").setAttribute("aria-pressed", String(type === "osm"));
    $("svgMapContainer").hidden = type !== "svg";
    $("leafletMapContainer").hidden = type !== "osm";

    if (type === "osm") {
      initLeafletMap();
      setTimeout(() => state.leaflet.map?.invalidateSize(), 60);
      renderLeafletLayers();
    }
  }

  function initLeafletMap() {
    if (state.leaflet.map || typeof L === "undefined") return;
    const map = L.map("leafletMap", { zoomControl: false }).setView([-7.275, 112.735], 12);

    Object.entries(ESRI_TILES).forEach(([key, cfg]) => {
      const layer = L.tileLayer(cfg.url, { maxZoom: 18, attribution: cfg.attr });
      layer.on("tileload", () => {
        state.leaflet.tileOk++;
        $("leafletOfflineNotice").hidden = true;
      });
      layer.on("tileerror", () => {
        state.leaflet.tileErr++;
        if (state.leaflet.tileOk === 0 && state.leaflet.tileErr >= 6) {
          $("leafletOfflineNotice").hidden = false;
        }
      });
      state.leaflet.basemaps[key] = layer;
    });

    state.leaflet.basemaps[state.basemap].addTo(map);
    state.leaflet.layers = L.layerGroup().addTo(map);
    state.leaflet.map = map;
  }

  function switchBasemap(key) {
    if (!state.leaflet.map || !state.leaflet.basemaps[key]) return;
    Object.values(state.leaflet.basemaps).forEach((l) => {
      if (state.leaflet.map.hasLayer(l)) state.leaflet.map.removeLayer(l);
    });
    state.basemap = key;
    state.leaflet.basemaps[key].addTo(state.leaflet.map);
    document.querySelectorAll(".bm-btn").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.basemap === key));
    });
  }

  function renderLeafletLayers() {
    const group = state.leaflet.layers;
    if (!group || typeof L === "undefined") return;
    group.clearLayers();

    const activeKeys = getActiveEdgeKeys();
    const origin = $("selectOrigin").value;
    const waypoint = $("selectWaypoint").value;
    const dest = $("selectDest").value;

    // 1. Gambar ruas jalan (termasuk kurva waypoints)
    state.graph.getUniqueEdges().forEach((edge) => {
      const m1 = state.graph.nodes.get(edge.from);
      const m2 = state.graph.nodes.get(edge.to);
      const coords = [[m1.lat, m1.lon], ...(edge.waypoints || []), [m2.lat, m2.lon]];
      const isBlocked = state.blockedEdges.has(edge.key);
      const isActive = activeKeys.has(edge.key);

      const line = L.polyline(coords, {
        color: isBlocked ? "#B54132" : isActive ? "#22543D" : (edge.isToll ? "#89986D" : "#6E7958"),
        weight: isActive ? 6 : 3,
        opacity: isActive ? 0.95 : 0.65,
        dashArray: isBlocked ? "6 6" : (edge.isToll ? "8 5" : null)
      }).addTo(group);

      line.on("click", () => {
        if (state.blockRoadMode) toggleBlockedEdge(edge.key, edge.roadName);
      });
    });

    // 2. Gambar penanda (marker) 16 titik lokasi
    state.graph.getNodeNames().forEach((name) => {
      const m = state.graph.nodes.get(name);
      const color = name === origin ? "#2D6A4F" : name === dest ? "#B54132" : name === waypoint ? "#B06D18" : "#89986D";
      const marker = L.circleMarker([m.lat, m.lon], {
        radius: (name === origin || name === dest) ? 9 : 6.5,
        color: "#FFFDF5",
        weight: 2,
        fillColor: color,
        fillOpacity: 1
      }).addTo(group);

      marker.bindTooltip(name, { direction: "top" });
      marker.on("click", () => handleNodeClick(name));
    });
  }

  // --------------------------------------------------------------------------
  // 6. PERHITUNGAN RUTE, SIMULASI ALGORITMA, SALIN & CETAK
  // --------------------------------------------------------------------------
  function getRouteOptions() {
    return {
      mode: state.mode,
      vehicle: state.vehicle,
      avoidToll: state.avoidToll,
      blockedEdges: state.blockedEdges
    };
  }

  function handleNodeClick(name) {
    if (state.pickStep === "origin") {
      $("selectOrigin").value = name;
      state.pickStep = "dest";
      $("mapPickHint").textContent = "Klik titik tujuan";
      showToast(`Asal dipilih: ${name}`);
    } else {
      if (name === $("selectOrigin").value) return showToast("Tujuan tidak boleh sama dengan asal");
      $("selectDest").value = name;
      state.pickStep = "origin";
      $("mapPickHint").textContent = "Klik titik di peta";
      calculateAndRender();
    }
    renderSvgMap();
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

    const vMap = { car: "Mobil", motorcycle: "Motor", bus: "Bus" };
    const mMap = { normalTime: "Waktu Normal", rushTime: "Jam Sibuk", distance: "Jarak Terdekat" };
    $("activeModeBadge").textContent = `${vMap[state.vehicle]} • ${mMap[state.mode]}`;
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

  function loadPresetRoute(from, to) {
    if (!state.graph.hasNode(from) || !state.graph.hasNode(to)) return;
    $("selectOrigin").value = from;
    $("selectWaypoint").value = "";
    $("selectDest").value = to;
    calculateAndRender();
  }

  function calculateAndRender() {
    const src = $("selectOrigin").value;
    const wp = $("selectWaypoint").value;
    const dst = $("selectDest").value;
    if (!src || !dst || src === dst) {
      showToast("Pilih titik asal dan tujuan yang berbeda");
      return;
    }

    stopSimulation();
    const opts = getRouteOptions();
    const container = $("resultContainer");

    if (state.algo === "compare") {
      const list = compareAlgorithms(state.graph, src, dst, opts, wp);
      state.lastResult = list[0];
      state.alternatives = [];
      renderComparisonResult(list, container);
      $("simPanel").hidden = true;
    } else if (state.algo === "kshortest") {
      const alts = wp ? [runMultiStop(dijkstra, state.graph, src, wp, dst, opts)] : kShortestPaths(state.graph, src, dst, 3, opts);
      state.alternatives = alts;
      state.selectedAltIdx = 0;
      state.lastResult = alts[0] || null;
      renderSingleOrAltResult(alts, container);
      $("simPanel").hidden = true;
    } else {
      const fn = state.algo === "astar" ? aStar : state.algo === "bellman" ? bellmanFord : dijkstra;
      const res = wp ? runMultiStop(fn, state.graph, src, wp, dst, opts) : fn(state.graph, src, dst, opts);
      state.lastResult = res;
      state.alternatives = [];
      renderSingleOrAltResult([res], container);
      setupSimulation(res.trace);
    }

    $("resultActionsBar").hidden = !(state.lastResult?.found);
    updateFavoriteBtn();
    if (state.lastResult?.found) addToHistory(src, wp, dst, state.lastResult);
    renderSvgMap();
  }

  function renderSummaryCard(res) {
    if (!res?.found) {
      return `<div class="empty-state">Tidak ditemukan rute yang valid (cek ruas jalan yang ditutup atau gunakan Mobil jika butuh tol).</div>`;
    }
    const costText = res.vehicle === "bus"
      ? `Tiket Suroboyo Bus: <strong>${rp(res.transitFare)}</strong>`
      : `Estimasi Biaya: BBM ${rp(res.fuelCost)}${res.tollCost ? ` + Tol ${rp(res.tollCost)}` : ""} = <strong>${rp(res.totalTripCost)}</strong>`;

    const chips = res.path.map((n) => `<span class="node-chip">${escapeHtml(n)}</span>`).join(" → ");
    const stepsHtml = res.steps.map((s, i) => `
      <li class="step-item">
        <strong>${i + 1}. ${escapeHtml(s.from)} → ${escapeHtml(s.to)}</strong> (${escapeHtml(s.roadName)})
        <div class="step-meta">${s.distance} km • ${s.normalTime} mnt normal / ${s.rushTime} mnt sibuk ${s.isToll ? `• Tol ${rp(s.tollFee)}` : ""}</div>
      </li>`).join("");

    return `
      <div class="summary-box">
        <div class="summary-title">
          <span>${escapeHtml(res.path[0])} → ${escapeHtml(res.path[res.path.length - 1])}</span>
          <span class="algo-badge">${escapeHtml(res.algorithm)}</span>
        </div>
        <div class="summary-metrics">
          <div class="metric"><strong>${res.totalDistance} km</strong><span>Total Jarak</span></div>
          <div class="metric"><strong>${res.totalNormalTime} mnt</strong><span>Normal</span></div>
          <div class="metric"><strong>${res.totalRushTime} mnt</strong><span>Jam Sibuk</span></div>
        </div>
        <div class="summary-cost">${costText}</div>
        <div class="summary-path-chips">${chips}</div>
      </div>
      <ol class="steps-list">${stepsHtml}</ol>`;
  }

  function renderSingleOrAltResult(list, container) {
    if (!list.length || !list[0].found) {
      container.innerHTML = renderSummaryCard(null);
      return;
    }
    let altHtml = "";
    if (list.length > 1) {
      altHtml = list.map((r, i) => `
        <button type="button" class="alt-card ${i === state.selectedAltIdx ? "selected" : ""}" data-alt-idx="${i}">
          <div class="alt-head">
            <span>${i === 0 ? "Rute Terbaik" : escapeHtml(r.algorithm)}</span>
            <span>${r.totalDistance} km • ${r.totalNormalTime} mnt</span>
          </div>
          <div class="alt-path">${r.path.map(escapeHtml).join(" → ")}</div>
        </button>`).join("");
    }
    container.innerHTML = renderSummaryCard(list[state.selectedAltIdx] || list[0]) + altHtml;

    container.querySelectorAll(".alt-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedAltIdx = Number(btn.dataset.altIdx);
        state.lastResult = state.alternatives[state.selectedAltIdx];
        renderSingleOrAltResult(state.alternatives, container);
        renderSvgMap();
      });
    });
  }

  function renderComparisonResult(list, container) {
    const rows = list.map((r) => `
      <tr>
        <td><strong>${escapeHtml(r.algorithm)}</strong></td>
        <td class="mono-cell">${r.found ? `${r.totalDistance} km / ${r.totalNormalTime} mnt` : "-"}</td>
        <td class="mono-cell">${r.nodesVisited} simpul</td>
        <td class="mono-cell">${r.iterations}x</td>
        <td class="mono-cell">${r.execTimeMs} ms</td>
      </tr>`).join("");

    container.innerHTML = renderSummaryCard(list[0]) + `
      <div class="compare-table-wrap" style="margin-top:10px;">
        <table class="compare-table">
          <thead><tr><th>Algoritma</th><th>Hasil</th><th>Dikunjungi</th><th>Iterasi</th><th>Waktu</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  }

  // Simulasi langkah demi langkah
  function setupSimulation(trace) {
    state.sim = { trace: trace || [], stepIdx: -1, playing: false, timer: null };
    $("simPanel").hidden = !(trace && trace.length);
    $("simCounter").textContent = `Langkah 0 / ${state.sim.trace.length}`;
    $("simNarration").textContent = "Tekan Putar atau Langkah untuk melihat urutan simpul yang diperiksa.";
  }

  function stopSimulation() {
    clearInterval(state.sim.timer);
    state.sim.playing = false;
    $("btnSimPlay").querySelector(".sim-play-text").textContent = "Putar";
  }

  function stepSimulation() {
    if (!state.sim.trace.length) return;
    if (state.sim.stepIdx < state.sim.trace.length - 1) {
      state.sim.stepIdx++;
      const s = state.sim.trace[state.sim.stepIdx];
      $("simCounter").textContent = `Langkah ${s.stepNo} / ${state.sim.trace.length}`;
      $("simNarration").textContent = s.message;
      renderSvgMap();
    } else {
      stopSimulation();
    }
  }

  // --------------------------------------------------------------------------
  // 7. RIWAYAT, FAVORIT & KELOLA DATA GRAF (CRUD + JSON)
  // --------------------------------------------------------------------------
  function getHistoryData() {
    try {
      const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || "{}");
      return { favorites: raw.favorites || [], history: raw.history || [] };
    } catch { return { favorites: [], history: [] }; }
  }

  function saveHistoryData(data) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(data)); } catch {}
  }

  function addToHistory(src, wp, dst, res) {
    const data = getHistoryData();
    const item = { src, wp, dst, vehicle: state.vehicle, mode: state.mode, summary: `${res.totalDistance} km • ${res.totalNormalTime} mnt` };
    data.history = [item, ...data.history.filter((h) => !(h.src === src && h.dst === dst && h.wp === wp))].slice(0, 8);
    saveHistoryData(data);
    renderHistoryAndFavorites();
  }

  function updateFavoriteBtn() {
    const src = $("selectOrigin").value, dst = $("selectDest").value, wp = $("selectWaypoint").value;
    const isFav = getHistoryData().favorites.some((f) => f.src === src && f.dst === dst && f.wp === wp);
    $("btnSaveFavorite").setAttribute("aria-pressed", String(isFav));
  }

  function renderHistoryAndFavorites() {
    const { favorites, history } = getHistoryData();
    const drawList = (items, emptyText, isFav) => {
      if (!items.length) return `<div class="empty-state">${emptyText}</div>`;
      return items.map((it, idx) => `
        <div class="history-item">
          <button type="button" class="history-main" data-load-idx="${idx}" data-is-fav="${isFav}">
            <strong>${escapeHtml(it.src)}${it.wp ? ` → ${escapeHtml(it.wp)}` : ""} → ${escapeHtml(it.dst)}</strong>
            <small>${escapeHtml(it.summary)} • ${escapeHtml(it.vehicle)}</small>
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
        $("selectOrigin").value = item.src;
        $("selectWaypoint").value = item.wp || "";
        $("selectDest").value = item.dst;
        setVehicle(item.vehicle || "car");
        setMode(item.mode || "normalTime");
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
    if (state.lastResult) calculateAndRender();
    else renderSvgMap();
    showToast(state.blockedEdges.has(edgeKey) ? `Ruas ditutup: ${roadName || edgeKey}` : `Ruas dibuka kembali`);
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

    ["selectOrigin", "selectDest", "edgeFrom", "edgeTo", "delEdgeFrom", "delEdgeTo", "delNodeSelect"].forEach((id) => {
      const sel = $(id);
      const prev = sel.value;
      sel.innerHTML = optsHtml;
      if (nodes.includes(prev)) sel.value = prev;
    });

    $("selectWaypoint").innerHTML = `<option value="">-- Langsung (Tanpa Singgah) --</option>` + optsHtml;

    if (!$("selectOrigin").value || $("selectOrigin").value === $("selectDest").value) {
      $("selectOrigin").value = nodes.includes("Tanjung Perak") ? "Tanjung Perak" : nodes[0];
      $("selectDest").value = nodes.includes("Bandara Juanda") ? "Bandara Juanda" : nodes[nodes.length - 1];
    }

    // Isi daftar ruas untuk simulasi tutup jalan
    $("selectBlockEdge").innerHTML = state.graph.getUniqueEdges().map((e) =>
      `<option value="${escapeHtml(e.key)}">${escapeHtml(e.roadName)} (${escapeHtml(e.from)} ↔ ${escapeHtml(e.to)})</option>`
    ).join("");
  }

  function bindAllEvents() {
    // Quick Search dari Home
    $("homeQuickForm").addEventListener("submit", (e) => {
      e.preventDefault();
      $("selectOrigin").value = $("homeOrigin").value;
      $("selectWaypoint").value = "";
      $("selectDest").value = $("homeDest").value;
      setVehicle($("homeVehicle").value);
      setMode($("homeMode").value);
      navigateTo("rute");
      calculateAndRender();
    });

    $("btnSwap").addEventListener("click", () => {
      const a = $("selectOrigin").value;
      $("selectOrigin").value = $("selectDest").value;
      $("selectDest").value = a;
      calculateAndRender();
    });

    document.querySelectorAll("[data-vehicle]").forEach((b) => b.addEventListener("click", () => { setVehicle(b.dataset.vehicle); calculateAndRender(); }));
    document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => { setMode(b.dataset.mode); calculateAndRender(); }));
    document.querySelectorAll("[data-algo]").forEach((b) => b.addEventListener("click", () => { setAlgo(b.dataset.algo); calculateAndRender(); }));

    $("checkAvoidToll").addEventListener("change", (e) => { state.avoidToll = e.target.checked; calculateAndRender(); });
    $("btnFindRoute").addEventListener("click", calculateAndRender);

    document.querySelectorAll(".preset-chip").forEach((c) => {
      c.addEventListener("click", () => loadPresetRoute(c.dataset.from, c.dataset.to));
    });

    // Favorit, Riwayat, Salin & Cetak
    $("btnSaveFavorite").addEventListener("click", () => {
      const src = $("selectOrigin").value, dst = $("selectDest").value, wp = $("selectWaypoint").value;
      if (!state.lastResult?.found) return showToast("Hitung rute terlebih dahulu");
      const data = getHistoryData();
      const idx = data.favorites.findIndex((f) => f.src === src && f.dst === dst && f.wp === wp);
      if (idx >= 0) {
        data.favorites.splice(idx, 1);
        showToast("Dihapus dari favorit");
      } else {
        data.favorites.unshift({ src, wp, dst, vehicle: state.vehicle, mode: state.mode, summary: `${state.lastResult.totalDistance} km • ${state.lastResult.totalNormalTime} mnt` });
        showToast("Disimpan ke favorit");
      }
      saveHistoryData(data);
      updateFavoriteBtn();
      renderHistoryAndFavorites();
    });

    $("btnClearHistory").addEventListener("click", () => {
      const data = getHistoryData();
      data.history = [];
      saveHistoryData(data);
      renderHistoryAndFavorites();
      showToast("Riwayat pencarian dihapus");
    });

    $("btnCopyRoute").addEventListener("click", async () => {
      const r = state.lastResult;
      if (!r?.found) return;
      const text = `Rute SuroboyoRoute (${r.algorithm}): ${r.path.join(" -> ")} | ${r.totalDistance} km, ${r.totalNormalTime} mnt normal (${r.totalRushTime} mnt sibuk) | Biaya: ${rp(r.totalTripCost)}`;
      try { await navigator.clipboard.writeText(text); } catch {}
      $("btnCopyRoute").dataset.copied = "true";
      $("copyBtnText").textContent = "Tersalin";
      setTimeout(() => { $("btnCopyRoute").dataset.copied = "false"; $("copyBtnText").textContent = "Salin Rute"; }, 2000);
    });
    $("btnPrintRoute").addEventListener("click", () => window.print());

    // Kontrol Simulasi
    $("btnSimNext").addEventListener("click", () => { stopSimulation(); stepSimulation(); });
    $("btnSimReset").addEventListener("click", () => { stopSimulation(); setupSimulation(state.sim.trace); renderSvgMap(); });
    $("btnSimPlay").addEventListener("click", () => {
      if (state.sim.playing) return stopSimulation();
      if (state.sim.stepIdx >= state.sim.trace.length - 1) state.sim.stepIdx = -1;
      state.sim.playing = true;
      $("btnSimPlay").querySelector(".sim-play-text").textContent = "Jeda";
      stepSimulation();
      state.sim.timer = setInterval(stepSimulation, Number($("simSpeed").value));
    });

    // Toolbar Peta (SVG/Asli, Zoom, Blokir Jalan)
    $("btnViewSvg").addEventListener("click", () => switchMapMode("svg"));
    $("btnViewOsm").addEventListener("click", () => switchMapMode("osm"));
    $("btnFallbackSvg").addEventListener("click", () => switchMapMode("svg"));
    document.querySelectorAll(".bm-btn").forEach((b) => b.addEventListener("click", () => switchBasemap(b.dataset.basemap)));

    $("btnZoomIn").addEventListener("click", () => state.mapType === "osm" ? state.leaflet.map?.zoomIn() : zoomSvg(0.8));
    $("btnZoomOut").addEventListener("click", () => state.mapType === "osm" ? state.leaflet.map?.zoomOut() : zoomSvg(1.25));
    $("btnZoomReset").addEventListener("click", () => {
      if (state.mapType === "osm") state.leaflet.map?.setView([-7.275, 112.735], 12);
      else { state.viewBox = { x: 0, y: 0, w: 920, h: 620 }; applyViewBox(); }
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
      state.blockedEdges.clear();
      saveBlockedEdges();
      renderBlockedUI();
      calculateAndRender();
      showToast("Semua penutupan jalan dibuka");
    });

    // CRUD Tambah/Hapus Lokasi & Jalan + Export/Import JSON
    $("btnPickCoords").addEventListener("click", () => {
      state.pickingCoords = !state.pickingCoords;
      $("btnPickCoords").setAttribute("aria-pressed", String(state.pickingCoords));
      if (state.pickingCoords) { switchMapMode("svg"); showToast("Klik di kanvas peta skematik untuk ambil koordinat"); }
    });

    $("formAddEdge").addEventListener("submit", (e) => {
      e.preventDefault();
      const from = $("edgeFrom").value, to = $("edgeTo").value;
      if (from === to) return showToast("Lokasi asal dan tujuan harus berbeda");
      state.graph.addEdge(from, to, {
        roadName: $("edgeRoad").value,
        distance: $("edgeDist").value,
        normalTime: $("edgeNormal").value,
        rushTime: $("edgeRush").value,
        isToll: $("edgeToll").checked,
        tollFee: $("edgeToll").checked ? $("edgeTollFee").value : 0
      });
      saveGraph(); populateAllSelects(); renderHome(); calculateAndRender();
      showToast(`Ruas ${from} ↔ ${to} disimpan`);
    });

    $("formAddNode").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("newNodeName").value.trim();
      if (!name) return;
      state.graph.addNode(name, {
        lat: Number($("newNodeLat").value),
        lon: Number($("newNodeLon").value),
        region: $("newNodeRegion").value,
        category: $("newNodeCategory").value || "Simpul Kustom",
        desc: "Lokasi tambahan pengguna"
      });
      saveGraph(); populateAllSelects(); renderHome(); renderSvgMap();
      $("newNodeName").value = "";
      showToast(`Lokasi "${name}" ditambahkan`);
    });

    $("btnDeleteEdge").addEventListener("click", () => {
      state.graph.removeEdge($("delEdgeFrom").value, $("delEdgeTo").value);
      saveGraph(); populateAllSelects(); renderHome(); calculateAndRender();
      showToast("Ruas jalan dihapus");
    });

    $("btnDeleteNode").addEventListener("click", () => {
      const target = $("delNodeSelect").value;
      if (state.graph.getNodeNames().length <= 2) return showToast("Minimal harus tersisa 2 lokasi");
      state.graph.removeNode(target);
      saveGraph(); populateAllSelects(); renderHome(); calculateAndRender();
      showToast(`Lokasi "${target}" dihapus`);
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
        state.graph = g;
        saveGraph(); populateAllSelects(); renderHome(); calculateAndRender();
        showToast("Data graf JSON berhasil dimuat");
      }).catch(() => showToast("File JSON tidak valid"));
      e.target.value = "";
    });

    $("btnReset").addEventListener("click", () => {
      state.graph = createDefaultGraph();
      state.blockedEdges.clear();
      saveGraph(); saveBlockedEdges();
      populateAllSelects(); renderBlockedUI(); renderHome(); calculateAndRender();
      showToast("Data peta dikembalikan ke setelan awal Surabaya");
    });

    // Filter Direktori Surabaya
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
  // INISIALISASI APLIKASI SAAT HALAMAN SELESAI DIMUAT
  // --------------------------------------------------------------------------
  function init() {
    initThemeAndNav();
    renderSvgGrid();
    populateAllSelects();
    syncVehicleRules();
    renderBlockedUI();
    renderHome();
    renderHistoryAndFavorites();
    initSvgInteractions();
    bindAllEvents();
    calculateAndRender();
    navigateTo(window.location.hash.replace("#", "") || "home");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
