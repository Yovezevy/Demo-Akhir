/**
 * ============================================================================
 * app.js — Pengendali Utama SuroboyoRoute (4 Tab Demo)
 * ============================================================================
 *   1. State Graf & Data Surabaya
 *   2. Kontrol Tab & Tema Terang/Gelap
 *   3. Peta Multi-Tujuan 2D/3D (MapLibre + Jaringan Jalan + Simulasi Kurir)
 *   4. Pencarian Lokasi Otomatis (Lokal + ArcGIS + Sambung Graf)
 *   5. Visualisasi SVG Tab Graph & Tab Tree (SPT / MST)
 *   6. Simulasi Langkah Demi Langkah Tab Dijkstra
 */

(() => {
  const {
    buatGrafAwal,
    sambungTitikBaru,
    daftarSisiUnik,
    hitungJarakKm,
    dijkstra,
    buatTreeSPT,
    buatTreeMST,
    ruteSesuaiUrutan,
    ruteOtomatisGreedy,
  } = window.Routing;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const KETERANGAN_TEMPAT = {
    "Tanjung Perak": "Pelabuhan Surabaya Utara",
    "Tugu Pahlawan": "Monumen Pusat Kota",
    "Pakuwon Mall": "Jl. Puncak Indah Lontar, Barat",
    "Tunjungan Plaza": "Jl. Basuki Rahmat, Pusat",
    "Stasiun Gubeng": "Stasiun Kereta Api Gubeng",
    "Unair Kampus C": "Mulyorejo, Surabaya Timur",
    "Galaxy Mall": "Jl. Dharmahusada Indah Timur",
    "ITS Sukolilo": "Kampus ITS Sukolilo",
    "Kebun Binatang (KBS)": "Wonokromo, Surabaya Selatan",
    "Royal Plaza": "Jl. Ahmad Yani, Wonokromo",
    "Bundaran Waru": "Gerbang Selatan / Bungurasih",
    "Bandara Juanda": "Bandar Udara Internasional Juanda",
  };

  function buatKodeSimpul(nama) {
    const khusus = {
      "Tanjung Perak": "TPR",
      "Tugu Pahlawan": "TPH",
      "Pakuwon Mall": "PKW",
      "Tunjungan Plaza": "TP",
      "Stasiun Gubeng": "GBG",
      "Unair Kampus C": "UARC",
      "Galaxy Mall": "GM",
      "ITS Sukolilo": "ITS",
      "Kebun Binatang (KBS)": "KBS",
      "Royal Plaza": "RPL",
      "Bundaran Waru": "WRU",
      "Bandara Juanda": "JND",
    };
    if (khusus[nama]) return khusus[nama];
    return nama.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter(Boolean).slice(0, 3).map((w) => w[0].toUpperCase()).join("") || "PTS";
  }

  // --------------------------------------------------------------------------
  // 1. STATE GRAF & DATA AWAL
  // --------------------------------------------------------------------------
  const grafAwal = buatGrafAwal();
  const ambilSimpul = (nama) => ({ ...grafAwal.nodes.get(nama) });

  const state = {
    graf: grafAwal,
    tabAktif: "navigasi",
    awal: ambilSimpul("Tunjungan Plaza"),
    tujuan: [
      ambilSimpul("Bandara Juanda"),
      ambilSimpul("ITS Sukolilo"),
      ambilSimpul("Pakuwon Mall"),
    ],
    mode: "urutan",
    is3d: true,
    orbit: false,
    sedangPilihAwal: false,
    pinKe: 1,
    peta: null,
    petaSiap: false,
    markers: [],
    hasilAktif: null,
    sim: { progres: 0, jalan: false, rafId: null, lastTs: 0, kurir: null },
    graphDipilih: "Tunjungan Plaza",
    treeType: "SPT",
    treeRoot: "Tunjungan Plaza",
    dijk: { asal: "Tunjungan Plaza", tujuan: "Bandara Juanda", hasil: null, stepIdx: 0, timer: null },
  };

  // --------------------------------------------------------------------------
  // 2. KONTROL TAB & TEMA
  // --------------------------------------------------------------------------
  function initTabs() {
    const tabBar = document.querySelector(".tab-bar");
    const buttons = Array.from(tabBar.querySelectorAll('[role="tab"]'));
    const panels = {
      navigasi: $("panel-navigasi"),
      graph: $("panel-graph"),
      tree: $("panel-tree"),
      dijkstra: $("panel-dijkstra"),
    };

    const bukaTab = (key) => {
      state.tabAktif = key;
      buttons.forEach((b) => {
        const aktif = b.id === `tab-${key}`;
        b.setAttribute("aria-selected", String(aktif));
        if (aktif) b.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
      Object.entries(panels).forEach(([k, panel]) => {
        panel.hidden = k !== key;
      });
      if (key === "navigasi") {
        setTimeout(() => state.peta?.resize(), 50);
      } else if (key === "graph") {
        renderGraphTab();
      } else if (key === "tree") {
        sinkronDropdownGraf();
        renderTreeTab();
      } else if (key === "dijkstra") {
        sinkronDropdownGraf();
        renderDijkstraTab();
      }
    };

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => bukaTab(btn.id.replace("tab-", "")));
    });

    // Fallback navigasi keyboard ArrowLeft / ArrowRight untuk browser tanpa focusgroup native
    tabBar.addEventListener("keydown", (e) => {
      const idx = buttons.indexOf(document.activeElement);
      if (idx < 0) return;
      let next = idx;
      if (e.key === "ArrowRight") next = (idx + 1) % buttons.length;
      else if (e.key === "ArrowLeft") next = (idx - 1 + buttons.length) % buttons.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = buttons.length - 1;
      else return;
      e.preventDefault();
      buttons[next].focus();
      bukaTab(buttons[next].id.replace("tab-", ""));
    });
  }

  function initTema() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    $("btnTheme").addEventListener("click", () => {
      const gelapSaatIni = meta.content === "dark" || (meta.content !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
      const baru = gelapSaatIni ? "light" : "dark";
      meta.content = baru;
      try { localStorage.setItem("color-scheme", baru); } catch {}
    });
  }

  // --------------------------------------------------------------------------
  // 3. PETA MAPLIBRE 2D/3D + JARINGAN JALAN + SIMULASI KURIR
  // --------------------------------------------------------------------------
  function initPeta() {
    const styleBase = {
      version: 8,
      sources: {
        basemap: {
          type: "raster",
          tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"],
          tileSize: 256,
          maxzoom: 18,
          attribution: "Peta © Esri Surabaya",
        },
        corridors: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        rute:      { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        ruteProgres: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        pilar3d:   { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      },
      layers: [
        { id: "basemap", type: "raster", source: "basemap", paint: { "raster-saturation": -0.25 } },
        {
          id: "corridors-line", type: "line", source: "corridors",
          paint: { "line-color": "#4D5A36", "line-width": 2, "line-opacity": 0.42, "line-dasharray": [2, 2] },
        },
        {
          id: "rute-glow", type: "line", source: "rute",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#FFFDF5", "line-width": 9, "line-opacity": 0.85 },
        },
        {
          id: "rute-line", type: "line", source: "rute",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#2D6A4F", "line-width": 4.5 },
        },
        {
          id: "rute-progres-line", type: "line", source: "ruteProgres",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#D99B26", "line-width": 6 },
        },
        {
          id: "pilar-3d", type: "fill-extrusion", source: "pilar3d",
          paint: {
            "fill-extrusion-color": ["get", "color"],
            "fill-extrusion-height": ["get", "height"],
            "fill-extrusion-opacity": 0.88,
          },
        },
      ],
    };

    const peta = new maplibregl.Map({
      container: "peta",
      style: styleBase,
      center: [112.742, -7.292],
      zoom: 11.4,
      pitch: 46,
      bearing: -12,
      antialias: true,
    });
    peta.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");

    peta.on("load", () => {
      state.petaSiap = true;
      perbaruiSemua();
    });

    peta.on("click", (e) => {
      const klik = { lat: Number(e.lngLat.lat.toFixed(5)), lng: Number(e.lngLat.lng.toFixed(5)) };
      const terdekat = Array.from(state.graf.nodes.values()).find((t) => hitungJarakKm(klik, t) <= 0.65);
      const titik = terdekat ? { ...terdekat } : { nama: `Titik Peta #${state.pinKe++}`, lat: klik.lat, lng: klik.lng };
      tambahTitikDariPeta(titik);
    });

    state.peta = peta;
  }

  function tambahTitikDariPeta(titik) {
    sambungTitikBaru(state.graf, titik);
    sinkronDropdownGraf();

    if (state.sedangPilihAwal) {
      state.awal = { ...state.graf.nodes.get(titik.nama) };
      state.sedangPilihAwal = false;
      $("btnPilihAwal").classList.remove("active");
      $("infoPeta").textContent = "Mode: Klik peta untuk menambah titik tujuan.";
    } else if (!state.awal) {
      state.awal = { ...state.graf.nodes.get(titik.nama) };
    } else if (state.awal.nama !== titik.nama && !state.tujuan.some((t) => t.nama === titik.nama)) {
      state.tujuan.push({ ...state.graf.nodes.get(titik.nama) });
    }
    perbaruiSemua();
  }

  function buatPilar3D(daftarTitik) {
    const r = 0.0020;
    return {
      type: "FeatureCollection",
      features: daftarTitik.map((t, i) => ({
        type: "Feature",
        properties: { height: i === 0 ? 540 : 440, color: i === 0 ? "#2D6A4F" : "#B54132" },
        geometry: {
          type: "Polygon",
          coordinates: [[[t.lng - r, t.lat - r], [t.lng + r, t.lat - r], [t.lng + r, t.lat + r], [t.lng - r, t.lat + r], [t.lng - r, t.lat - r]]],
        },
      })),
    };
  }

  // --------------------------------------------------------------------------
  // 4. PENCARIAN LOKASI OTOMATIS (LOKAL + ARCGIS GEOCODING API)
  // --------------------------------------------------------------------------
  function daftarLokal(q) {
    const semua = Array.from(state.graf.nodes.values()).map((n) => ({
      nama: n.nama,
      lat: n.lat,
      lng: n.lng,
      ket: KETERANGAN_TEMPAT[n.nama] || "Simpul Graf Jalan Surabaya",
    }));
    const cocok = q ? semua.filter((t) => t.nama.toLowerCase().includes(q) || t.ket.toLowerCase().includes(q)) : semua;
    return cocok.slice(0, 6);
  }

  async function cariLokasi(query, signal) {
    const q = (query || "").trim().toLowerCase();
    const lokal = daftarLokal(q);
    if (q.length < 2) return lokal;

    let hasilOnline = [];
    try {
      const url = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(query + " Surabaya")}&location=112.74,-7.28&searchExtent=112.50,-7.48,112.90,-7.12&outFields=PlaceName,Place_addr&maxLocations=5&f=json`;
      const res = await fetch(url, { signal });
      if (res.ok) {
        const data = await res.json();
        hasilOnline = (data.candidates || [])
          .filter((c) => c.location && c.address)
          .map((c) => ({
            nama: (c.attributes?.PlaceName || c.address.split(",")[0]).trim(),
            lat: c.location.y,
            lng: c.location.x,
            ket: c.attributes?.Place_addr || c.address,
          }));
      }
    } catch {}

    const unik = [];
    const seen = new Set();
    for (const item of [...lokal, ...hasilOnline]) {
      const k = item.nama.toLowerCase();
      if (!seen.has(k)) { seen.add(k); unik.push(item); }
      if (unik.length >= 6) break;
    }
    return unik;
  }

  function pasangPencarian() {
    const input = $("inputCari");
    const listEl = $("hasilCari");
    let items = [];
    let aktifIdx = -1;
    let timer = null;
    let ctrl = null;

    const tutup = () => { listEl.hidden = true; input.setAttribute("aria-expanded", "false"); aktifIdx = -1; };
    const pilih = (item) => {
      tutup();
      input.value = "";
      tambahTitikDariPeta({ nama: item.nama, lat: item.lat, lng: item.lng });
      state.peta?.flyTo({ center: [item.lng, item.lat], duration: 650 });
    };

    const gambarSaran = (daftar) => {
      items = daftar;
      aktifIdx = daftar.length ? 0 : -1;
      if (!daftar.length) return tutup();
      listEl.innerHTML = daftar.map((t, i) => `
        <li><button type="button" class="suggest-btn ${i === 0 ? "is-active" : ""}" data-i="${i}">
          <strong>${esc(t.nama)}</strong><small>${esc(t.ket)}</small>
        </button></li>`).join("");
      listEl.hidden = false;
      input.setAttribute("aria-expanded", "true");
      listEl.querySelectorAll(".suggest-btn").forEach((b) => b.addEventListener("click", () => pilih(items[Number(b.dataset.i)])));
    };

    const jalankanCari = () => {
      clearTimeout(timer);
      if (ctrl) ctrl.abort();
      const q = input.value.trim().toLowerCase();
      gambarSaran(daftarLokal(q));
      if (q.length >= 2) {
        timer = setTimeout(async () => {
          ctrl = new AbortController();
          const gabungan = await cariLokasi(input.value, ctrl.signal);
          if (document.activeElement === input) gambarSaran(gabungan);
        }, 240);
      }
    };

    input.addEventListener("focus", jalankanCari);
    input.addEventListener("input", jalankanCari);
    input.addEventListener("keydown", (e) => {
      if (e.isComposing || listEl.hidden || !items.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); aktifIdx = (aktifIdx + 1) % items.length; }
      else if (e.key === "ArrowUp") { e.preventDefault(); aktifIdx = (aktifIdx - 1 + items.length) % items.length; }
      else if (e.key === "Enter" && aktifIdx >= 0) { e.preventDefault(); return pilih(items[aktifIdx]); }
      else if (e.key === "Escape") return tutup();
      else return;
      listEl.querySelectorAll(".suggest-btn").forEach((b, i) => b.classList.toggle("is-active", i === aktifIdx));
    });

    document.addEventListener("pointerdown", (e) => {
      if (!input.contains(e.target) && !listEl.contains(e.target)) tutup();
    });
  }

  // --------------------------------------------------------------------------
  // 5. HITUNG RUTE & SIMULASI KURIR (TAB NAVIGASI)
  // --------------------------------------------------------------------------
  function tukarTujuan(idx, arah) {
    const baru = idx + arah;
    if (baru < 0 || baru >= state.tujuan.length) return;
    [state.tujuan[idx], state.tujuan[baru]] = [state.tujuan[baru], state.tujuan[idx]];
    perbaruiSemua();
  }

  function perbaruiSemua() {
    $("labelAwal").textContent = state.awal ? state.awal.nama : "Belum dipilih";
    $("jumlahTujuan").textContent = String(state.tujuan.length);
    $("penjelasanMode").textContent = state.mode === "greedy"
      ? "Otomatis (Greedy): selalu menuju titik belum dikunjungi yang terdekat di graf."
      : "Sesuai Urutan: mengunjungi titik sesuai nomor urut daftar Anda via Dijkstra.";

    $("daftarTujuan").innerHTML = state.tujuan.length
      ? state.tujuan.map((t, i) => `
          <li class="stop-item">
            <span class="stop-badge">${i + 1}</span>
            <span class="stop-name">${esc(t.nama)}</span>
            <div class="stop-actions">
              <button type="button" class="mini-btn" data-naik="${i}" aria-label="Naikkan ${esc(t.nama)}" ${i === 0 ? "disabled" : ""}><svg width="12" height="12"><use href="#icon-arrow-up"></use></svg></button>
              <button type="button" class="mini-btn" data-turun="${i}" aria-label="Turunkan ${esc(t.nama)}" ${i === state.tujuan.length - 1 ? "disabled" : ""}><svg width="12" height="12"><use href="#icon-arrow-down"></use></svg></button>
              <button type="button" class="mini-btn hapus" data-hapus="${i}" aria-label="Hapus ${esc(t.nama)}"><svg width="12" height="12"><use href="#icon-trash"></use></svg></button>
            </div>
          </li>`).join("")
      : `<li style="font-size:12px;color:var(--text-muted);padding:4px 0;">Belum ada tujuan. Cari lokasi atau klik peta.</li>`;

    $("daftarTujuan").querySelectorAll("[data-naik]").forEach((b) => b.addEventListener("click", () => tukarTujuan(Number(b.dataset.naik), -1)));
    $("daftarTujuan").querySelectorAll("[data-turun]").forEach((b) => b.addEventListener("click", () => tukarTujuan(Number(b.dataset.turun), 1)));
    $("daftarTujuan").querySelectorAll("[data-hapus]").forEach((b) => b.addEventListener("click", () => {
      state.tujuan.splice(Number(b.dataset.hapus), 1);
      perbaruiSemua();
    }));

    const hasilUrutan = state.awal && state.tujuan.length ? ruteSesuaiUrutan(state.graf, state.awal, state.tujuan) : { urutan: [], koordinat: [], ruas: [], totalKm: 0 };
    const hasilGreedy = state.awal && state.tujuan.length ? ruteOtomatisGreedy(state.graf, state.awal, state.tujuan) : { urutan: [], koordinat: [], ruas: [], totalKm: 0 };
    const aktif = state.mode === "greedy" ? hasilGreedy : hasilUrutan;
    state.hasilAktif = aktif;

    if (!aktif.urutan.length) {
      $("hasilRute").innerHTML = `<p style="margin:0;font-size:12.5px;color:var(--text-muted);">Pilih 1 Titik Awal dan minimal 1 Titik Tujuan.</p>`;
    } else {
      const selisih = Number((hasilUrutan.totalKm - hasilGreedy.totalKm).toFixed(1));
      const chips = aktif.urutan.map((t, i) => `<span class="chip">${i === 0 ? "A" : i}. ${esc(t.nama)}</span>`).join(" &rarr; ");
      const ruasHtml = aktif.ruas.map((r, i) => `
        <li class="ruas-item" data-ruas-idx="${i}">
          <div>
            <strong>Ruas ${i + 1}:</strong> ${esc(r.dari.nama)} &rarr; ${esc(r.ke.nama)}
            <span class="ruas-lewat">Lewat: ${r.lewat.map(esc).join(" -> ")}</span>
          </div>
          <span class="ruas-km">${r.jarakKm} km</span>
        </li>`).join("");

      $("hasilRute").innerHTML = `
        <div class="compare-line">
          Sesuai Urutan: <strong>${hasilUrutan.totalKm} km</strong> &bull; Greedy: <strong>${hasilGreedy.totalKm} km</strong>
          ${selisih > 0 ? `<br><span style="color:var(--origin);font-weight:700;">Greedy hemat ${selisih} km</span>` : ""}
        </div>
        <div class="summary-box">
          <div class="summary-top">
            <span>Total (${aktif.mode === "greedy" ? "Greedy" : "Sesuai Urutan"})</span>
            <strong>${aktif.totalKm} km</strong>
          </div>
          <div class="urutan-chips">${chips}</div>
        </div>
        <ol class="ruas-list" role="list">${ruasHtml}</ol>`;
    }

    if (state.peta && state.petaSiap) {
      const koridorFeatures = daftarSisiUnik(state.graf).map((e) => {
        const a = state.graf.nodes.get(e.dari);
        const b = state.graf.nodes.get(e.ke);
        return { type: "Feature", geometry: { type: "LineString", coordinates: [[a.lng, a.lat], [b.lng, b.lat]] } };
      });
      state.peta.getSource("corridors").setData({ type: "FeatureCollection", features: koridorFeatures });

      state.peta.getSource("rute").setData({
        type: "FeatureCollection",
        features: aktif.koordinat.length > 1 ? [{ type: "Feature", geometry: { type: "LineString", coordinates: aktif.koordinat } }] : [],
      });

      const titikPin = aktif.urutan.length ? aktif.urutan : (state.awal ? [state.awal, ...state.tujuan] : []);
      state.peta.getSource("pilar3d").setData(buatPilar3D(titikPin));

      state.markers.forEach((m) => m.remove());
      state.markers = titikPin.map((t, idx) => {
        const el = document.createElement("div");
        el.className = `stop-pill ${idx === 0 ? "awal" : "tujuan"}`;
        el.innerHTML = `<span>${idx === 0 ? "A" : idx}</span><span>${esc(t.nama)}</span>`;
        return new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([t.lng, t.lat]).addTo(state.peta);
      });
    }

    ulangSimulasi(false);
    if (state.tabAktif === "graph") renderGraphTab();
  }

  function titikKurirPadaProgres(hasil, progres) {
    const pts = hasil.koordinat;
    if (!pts || pts.length < 2) return null;
    const segLen = [];
    let totalSeg = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = hitungJarakKm({ lng: pts[i][0], lat: pts[i][1] }, { lng: pts[i + 1][0], lat: pts[i + 1][1] });
      segLen.push(d);
      totalSeg += d;
    }
    let sisa = progres * totalSeg;
    const jejak = [pts[0]];
    let pos = pts[0];
    for (let i = 0; i < segLen.length; i++) {
      const len = segLen[i];
      if (sisa <= len || i === segLen.length - 1) {
        const f = len > 0 ? Math.min(1, sisa / len) : 1;
        pos = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
        jejak.push(pos);
        break;
      }
      jejak.push(pts[i + 1]);
      sisa -= len;
    }

    // Tentukan ruas aktif untuk sorot daftar di sidebar
    let sisaRuas = progres * hasil.totalKm;
    let ruasIdx = 0;
    for (let i = 0; i < hasil.ruas.length; i++) {
      ruasIdx = i;
      if (sisaRuas <= hasil.ruas[i].jarakKm) break;
      sisaRuas -= hasil.ruas[i].jarakKm;
    }
    return { pos, jejak, ruasIdx };
  }

  function updatePosisiSimulasi() {
    const hasil = state.hasilAktif;
    $("simSlider").value = String(Math.round(state.sim.progres * 1000));

    if (!hasil || !hasil.ruas.length) {
      $("simStatus").textContent = "Pilih titik awal dan tujuan untuk memulai simulasi.";
      $("simJarak").textContent = "0.0 / 0.0 km";
      if (state.sim.kurir) { state.sim.kurir.remove(); state.sim.kurir = null; }
      if (state.peta && state.petaSiap) state.peta.getSource("ruteProgres").setData({ type: "FeatureCollection", features: [] });
      return;
    }

    const info = titikKurirPadaProgres(hasil, state.sim.progres);
    if (!info) return;

    const kmJalan = Number((state.sim.progres * hasil.totalKm).toFixed(1));
    $("simJarak").textContent = `${kmJalan} / ${hasil.totalKm} km`;

    if (state.peta && state.petaSiap) {
      state.peta.getSource("ruteProgres").setData({
        type: "FeatureCollection",
        features: state.sim.progres > 0 ? [{ type: "Feature", geometry: { type: "LineString", coordinates: info.jejak } }] : [],
      });
      if (!state.sim.kurir) {
        const el = document.createElement("div");
        el.className = "kurir-marker";
        state.sim.kurir = new maplibregl.Marker({ element: el }).setLngLat(info.pos).addTo(state.peta);
      } else {
        state.sim.kurir.setLngLat(info.pos);
      }
    }

    document.querySelectorAll(".ruas-item").forEach((li) => {
      li.classList.toggle("sedang-jalan", state.sim.progres > 0 && state.sim.progres < 1 && Number(li.dataset.ruasIdx) === info.ruasIdx);
    });

    if (state.sim.progres >= 1) {
      $("simStatus").textContent = `Selesai! Semua ${hasil.ruas.length} tujuan dikunjungi (${hasil.totalKm} km).`;
    } else if (state.sim.progres === 0) {
      $("simStatus").textContent = `Siap jalan dari ${hasil.urutan[0].nama}`;
    } else {
      $("simStatus").textContent = `Ruas ${info.ruasIdx + 1}: Menuju ${hasil.ruas[info.ruasIdx].ke.nama}`;
    }
  }

  function mulaiSimulasi() {
    if (!state.hasilAktif?.ruas.length || state.sim.rafId) return;
    if (state.sim.progres >= 1) state.sim.progres = 0;
    state.sim.jalan = true;
    state.sim.lastTs = performance.now();
    $("btnSimPlay").querySelector("span").textContent = "Jeda";

    const loop = (ts) => {
      if (!state.sim.jalan) { state.sim.rafId = null; return; }
      const dt = (ts - state.sim.lastTs) / 1000;
      state.sim.lastTs = ts;
      state.sim.progres = Math.min(1, state.sim.progres + dt * 0.16);
      updatePosisiSimulasi();
      if (state.sim.progres >= 1) jedaSimulasi();
      else state.sim.rafId = requestAnimationFrame(loop);
    };
    state.sim.rafId = requestAnimationFrame(loop);
  }

  function jedaSimulasi() {
    state.sim.jalan = false;
    if (state.sim.rafId) { cancelAnimationFrame(state.sim.rafId); state.sim.rafId = null; }
    $("btnSimPlay").querySelector("span").textContent = "Simulasi";
  }

  function ulangSimulasi(autoPlay = false) {
    jedaSimulasi();
    state.sim.progres = 0;
    updatePosisiSimulasi();
    if (autoPlay) mulaiSimulasi();
  }

  // --------------------------------------------------------------------------
  // 6. TAB GRAPH & TAB TREE (SPT / MST)
  // --------------------------------------------------------------------------
  function buatEdgeSvg(x1, y1, x2, y2, bobotKm, cls) {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    return `
      <line class="g-edge ${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />
      <rect class="g-weight-bg" x="${mx - 15}" y="${my - 9}" width="30" height="18" rx="5" />
      <text class="g-weight-txt" x="${mx}" y="${my}">${bobotKm}</text>`;
  }

  function buatNodeSvg(nama, x, y, cls, extraAttrs = "", pos = "bottom") {
    const kode = buatKodeSimpul(nama);
    const lebarLabel = Math.max(54, nama.length * 6.3 + 12);
    let lx = x;
    let ly = y > 430 ? y - 24 : y + 32;
    let anchor = "middle";
    let rxLeft = lx - lebarLabel / 2;

    if (pos === "top") {
      ly = y - 25;
    } else if (pos === "left") {
      lx = x - 24;
      ly = y + 4;
      anchor = "end";
      rxLeft = lx - lebarLabel + 4;
    } else if (pos === "right") {
      lx = x + 24;
      ly = y + 4;
      anchor = "start";
      rxLeft = lx - 4;
    }

    return `
      <g class="g-node ${cls}" ${extraAttrs}>
        <circle cx="${x}" cy="${y}" r="18" />
        <text class="g-node-code" x="${x}" y="${y}">${esc(kode)}</text>
        <rect class="g-node-label-bg" x="${rxLeft}" y="${ly - 11}" width="${lebarLabel}" height="16" />
        <text class="g-node-label" style="text-anchor:${anchor}" x="${lx}" y="${ly}">${esc(nama)}</text>
      </g>`;
  }

  function pasangSisiAktifSet(hasil) {
    const set = new Set();
    if (!hasil?.jalurLengkap) return set;
    for (let i = 0; i < hasil.jalurLengkap.length - 1; i++) {
      set.add([hasil.jalurLengkap[i], hasil.jalurLengkap[i + 1]].sort().join("|"));
    }
    return set;
  }

  function renderGraphTab() {
    const sisi = daftarSisiUnik(state.graf);
    const jalurAktif = pasangSisiAktifSet(state.hasilAktif);
    const tujuanSet = new Set(state.tujuan.map((t) => t.nama));

    $("graphStats").innerHTML = `
      <div class="stat-card"><span>Simpul (Vertices)</span><strong>${state.graf.nodes.size}</strong></div>
      <div class="stat-card"><span>Ruas Jalan (Edges)</span><strong>${sisi.length}</strong></div>`;

    const svgEdges = sisi.map((e) => {
      const a = state.graf.nodes.get(e.dari);
      const b = state.graf.nodes.get(e.ke);
      const kunci = [e.dari, e.ke].sort().join("|");
      return buatEdgeSvg(a.x, a.y, b.x, b.y, e.jarakKm, jalurAktif.has(kunci) ? "is-highlight" : "");
    }).join("");

    const svgNodes = Array.from(state.graf.nodes.values()).map((n) => {
      let cls = "";
      if (n.nama === state.graphDipilih) cls += " is-selected";
      if (state.awal && n.nama === state.awal.nama) cls += " is-origin";
      else if (tujuanSet.has(n.nama)) cls += " is-dest";
      return buatNodeSvg(n.nama, n.x, n.y, cls, `data-node="${esc(n.nama)}" tabindex="0" role="button" aria-label="Pilih simpul ${esc(n.nama)}"`, n.pos);
    }).join("");

    $("svgGraph").innerHTML = svgEdges + svgNodes;
    $("svgGraph").querySelectorAll("[data-node]").forEach((el) => {
      const pilih = () => { state.graphDipilih = el.dataset.node; renderGraphTab(); };
      el.addEventListener("click", pilih);
      el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pilih(); } });
    });

    const aktifNama = state.graf.nodes.has(state.graphDipilih) ? state.graphDipilih : state.awal?.nama;
    const tetangga = [...(state.graf.adj.get(aktifNama) || [])].sort((a, b) => a.jarakKm - b.jarakKm);
    $("graphSelectedInfo").innerHTML = `Simpul <strong>${esc(aktifNama)}</strong> memiliki <strong>${tetangga.length}</strong> ruas terhubung:`;
    $("graphAdjList").innerHTML = tetangga.map((t) => `
      <li class="adj-item">
        <span>${esc(aktifNama)} &harr; <strong>${esc(t.ke)}</strong></span>
        <span class="ruas-km">${t.jarakKm} km</span>
      </li>`).join("");
  }

  function renderTreeTab() {
    const tree = state.treeType === "MST"
      ? buatTreeMST(state.graf, state.treeRoot)
      : buatTreeSPT(state.graf, state.treeRoot);

    $("treeCanvasTitle").textContent = state.treeType === "MST"
      ? `Minimum Spanning Tree (Prim) dari ${tree.root}`
      : `Shortest-Path Tree (Dijkstra) dari ${tree.root}`;
    $("treeDesc").textContent = state.treeType === "MST"
      ? "MST menghubungkan seluruh simpul dengan total panjang jaringan jalan paling hemat."
      : "SPT membentuk jalur terpendek dari Root menuju setiap simpul lain di Surabaya.";

    $("treeStats").innerHTML = `
      <div class="stat-card"><span>Sisi Tree (N-1)</span><strong>${tree.edges.length} / ${state.graf.nodes.size - 1}</strong></div>
      <div class="stat-card"><span>Total Bobot Tree</span><strong>${tree.totalKm} km</strong></div>`;

    $("treeEdgeList").innerHTML = tree.edges.map((e) => `
      <li class="adj-item">
        <span>${esc(e.dari)} &rarr; <strong>${esc(e.ke)}</strong></span>
        <span class="ruas-km">${e.jarakKm} km</span>
      </li>`).join("");

    // Susun koordinat hierarki Tree per level (y) dan urutan anak agar rapi
    const perLevel = new Map();
    const maxLevel = Math.max(0, ...Array.from(tree.levels.values()));
    for (const [nama, lvl] of tree.levels.entries()) {
      if (!perLevel.has(lvl)) perLevel.set(lvl, []);
      perLevel.get(lvl).push(nama);
    }

    const pos = new Map();
    const yStart = 55;
    const yStep = maxLevel > 0 ? 375 / maxLevel : 0;
    for (let lvl = 0; lvl <= maxLevel; lvl++) {
      const daftar = perLevel.get(lvl) || [];
      if (lvl > 0) {
        const parentOf = new Map(tree.edges.map((e) => [e.ke, e.dari]));
        daftar.sort((a, b) => (pos.get(parentOf.get(a))?.x || 0) - (pos.get(parentOf.get(b))?.x || 0));
      }
      const gap = 760 / (daftar.length + 1);
      daftar.forEach((nama, i) => {
        pos.set(nama, { x: Math.round(gap * (i + 1)), y: Math.round(yStart + lvl * yStep) });
      });
    }

    const svgEdges = tree.edges.map((e) => {
      const a = pos.get(e.dari);
      const b = pos.get(e.ke);
      return buatEdgeSvg(a.x, a.y, b.x, b.y, e.jarakKm, "is-tree-edge");
    }).join("");

    const svgNodes = Array.from(pos.entries()).map(([nama, p]) =>
      buatNodeSvg(nama, p.x, p.y, nama === tree.root ? "is-origin" : "", "")
    ).join("");

    $("svgTree").innerHTML = svgEdges + svgNodes;
  }

  // --------------------------------------------------------------------------
  // 7. SIMULASI LANGKAH DEMI LANGKAH TAB DIJKSTRA
  // --------------------------------------------------------------------------
  function hentikanTimerDijkstra() {
    if (state.dijk.timer) { clearInterval(state.dijk.timer); state.dijk.timer = null; }
    $("btnDijkPlay").querySelector("span").textContent = "Putar";
  }

  function hitungUlangDijkstra() {
    hentikanTimerDijkstra();
    state.dijk.hasil = dijkstra(state.graf, state.dijk.asal, state.dijk.tujuan);
    state.dijk.stepIdx = 0;
    renderDijkstraTab();
  }

  function renderDijkstraTab() {
    if (!state.dijk.hasil) state.dijk.hasil = dijkstra(state.graf, state.dijk.asal, state.dijk.tujuan);
    const { hasil, stepIdx } = state.dijk;
    const step = hasil.langkah[stepIdx] || hasil.langkah[0];
    const selesai = stepIdx >= hasil.langkah.length - 1;

    $("dijkCanvasTitle").textContent = `Dijkstra: ${state.dijk.asal} -> ${state.dijk.tujuan} (Langkah ${stepIdx + 1}/${hasil.langkah.length})`;
    $("dijkLog").innerHTML = selesai && hasil.ditemukan
      ? `<strong>Selesai (${hasil.totalKm} km):</strong> ${hasil.jalur.map(esc).join(" &rarr; ")}`
      : esc(step ? step.pesan : "Siap menjalankan algoritma Dijkstra.");

    $("dijkTableBody").innerHTML = Array.from(state.graf.nodes.keys()).map((nama) => {
      const d = step?.dist.get(nama);
      const p = step?.parent.get(nama);
      const terkunci = step?.visited.has(nama);
      const sedangCek = nama === step?.aktif || nama === step?.tetangga;
      const status = terkunci ? "Terkunci" : sedangCek ? "Dicek" : "Antre";
      return `
        <tr class="${sedangCek ? "is-row-active" : ""}">
          <td>${esc(nama)}</td>
          <td class="mono">${Number.isFinite(d) ? d + " km" : "&infin;"}</td>
          <td>${p ? esc(buatKodeSimpul(p)) : "-"}</td>
          <td>${status}</td>
        </tr>`;
    }).join("");

    const pathEdges = new Set();
    if (selesai && hasil.ruas) {
      hasil.ruas.forEach((r) => pathEdges.add([r.dari, r.ke].sort().join("|")));
    }
    const cekEdge = step?.aktif && step?.tetangga ? [step.aktif, step.tetangga].sort().join("|") : "";

    const svgEdges = daftarSisiUnik(state.graf).map((e) => {
      const a = state.graf.nodes.get(e.dari);
      const b = state.graf.nodes.get(e.ke);
      const kunci = [e.dari, e.ke].sort().join("|");
      let cls = "";
      if (pathEdges.has(kunci)) cls = "is-dijk-path";
      else if (kunci === cekEdge) cls = "is-checking";
      return buatEdgeSvg(a.x, a.y, b.x, b.y, e.jarakKm, cls);
    }).join("");

    const svgNodes = Array.from(state.graf.nodes.values()).map((n) => {
      let cls = "";
      if (n.nama === step?.aktif || n.nama === step?.tetangga) cls = "is-active";
      else if (step?.visited.has(n.nama)) cls = "is-visited";
      else if (n.nama === state.dijk.tujuan) cls = "is-dest";
      return buatNodeSvg(n.nama, n.x, n.y, cls, "", n.pos);
    }).join("");

    $("svgDijkstra").innerHTML = svgEdges + svgNodes;
  }

  function sinkronDropdownGraf() {
    const opsiHtml = Array.from(state.graf.nodes.keys())
      .map((n) => `<option value="${esc(n)}">${esc(n)}</option>`)
      .join("");
    ["selectTreeRoot", "selectDijkAsal", "selectDijkTujuan"].forEach((id) => {
      const sel = $(id);
      if (!sel) return;
      const lama = sel.value;
      sel.innerHTML = opsiHtml;
      if (state.graf.nodes.has(lama)) sel.value = lama;
    });
    $("selectTreeRoot").value = state.treeRoot;
    $("selectDijkAsal").value = state.dijk.asal;
    $("selectDijkTujuan").value = state.dijk.tujuan;
  }

  // --------------------------------------------------------------------------
  // 8. INISIALISASI & EVENT TOMBOL
  // --------------------------------------------------------------------------
  document.addEventListener("DOMContentLoaded", () => {
    initTema();
    initTabs();
    initPeta();
    pasangPencarian();
    sinkronDropdownGraf();

    // Toggle cara menjalankan rute
    document.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.mode = btn.dataset.mode;
        document.querySelectorAll("[data-mode]").forEach((b) => {
          const aktif = b === btn;
          b.classList.toggle("active", aktif);
          b.setAttribute("aria-pressed", String(aktif));
        });
        perbaruiSemua();
      });
    });

    // Tombol kontrol titik
    $("btnPilihAwal").addEventListener("click", () => {
      state.sedangPilihAwal = !state.sedangPilihAwal;
      $("btnPilihAwal").classList.toggle("active", state.sedangPilihAwal);
      $("infoPeta").textContent = state.sedangPilihAwal
        ? "Mode Ganti Awal: Klik pin atau lokasi mana saja di peta."
        : "Mode: Klik peta untuk menambah titik tujuan.";
    });

    $("btnReset").addEventListener("click", () => {
      state.awal = ambilSimpul("Tunjungan Plaza");
      state.tujuan = [ambilSimpul("Bandara Juanda"), ambilSimpul("ITS Sukolilo"), ambilSimpul("Pakuwon Mall")];
      perbaruiSemua();
    });

    $("btnHapusSemua").addEventListener("click", () => { state.tujuan = []; perbaruiSemua(); });

    // Kontrol 3D & Putar 360
    $("btn3D").addEventListener("click", () => {
      state.is3d = !state.is3d;
      $("btn3D").setAttribute("aria-pressed", String(state.is3d));
      $("btn3D").classList.toggle("active", state.is3d);
      state.peta?.easeTo({ pitch: state.is3d ? 46 : 0, duration: 500 });
    });

    $("btnOrbit").addEventListener("click", () => {
      state.orbit = !state.orbit;
      $("btnOrbit").setAttribute("aria-pressed", String(state.orbit));
      $("btnOrbit").classList.toggle("active", state.orbit);
      const putar = () => {
        if (!state.orbit || !state.peta) return;
        state.peta.setBearing((state.peta.getBearing() + 0.35) % 360);
        requestAnimationFrame(putar);
      };
      if (state.orbit) requestAnimationFrame(putar);
    });

    // Kontrol Simulasi Kurir
    $("btnSimPlay").addEventListener("click", () => (state.sim.jalan ? jedaSimulasi() : mulaiSimulasi()));
    $("btnSimUlang").addEventListener("click", () => ulangSimulasi(true));
    $("simSlider").addEventListener("input", () => {
      jedaSimulasi();
      state.sim.progres = Number($("simSlider").value) / 1000;
      updatePosisiSimulasi();
    });

    // Kontrol Tab Tree
    $("selectTreeRoot").addEventListener("change", (e) => {
      state.treeRoot = e.target.value;
      renderTreeTab();
    });
    document.querySelectorAll("[data-tree-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.treeType = btn.dataset.treeType;
        document.querySelectorAll("[data-tree-type]").forEach((b) => {
          const aktif = b === btn;
          b.classList.toggle("active", aktif);
          b.setAttribute("aria-pressed", String(aktif));
        });
        renderTreeTab();
      });
    });

    // Kontrol Tab Dijkstra
    $("selectDijkAsal").addEventListener("change", (e) => { state.dijk.asal = e.target.value; hitungUlangDijkstra(); });
    $("selectDijkTujuan").addEventListener("change", (e) => { state.dijk.tujuan = e.target.value; hitungUlangDijkstra(); });
    $("btnDijkStep").addEventListener("click", () => {
      hentikanTimerDijkstra();
      const maxIdx = (state.dijk.hasil?.langkah.length || 1) - 1;
      if (state.dijk.stepIdx < maxIdx) { state.dijk.stepIdx++; renderDijkstraTab(); }
    });
    $("btnDijkReset").addEventListener("click", () => { hentikanTimerDijkstra(); state.dijk.stepIdx = 0; renderDijkstraTab(); });
    $("btnDijkPlay").addEventListener("click", () => {
      if (state.dijk.timer) return hentikanTimerDijkstra();
      const maxIdx = (state.dijk.hasil?.langkah.length || 1) - 1;
      if (state.dijk.stepIdx >= maxIdx) state.dijk.stepIdx = 0;
      $("btnDijkPlay").querySelector("span").textContent = "Jeda";
      state.dijk.timer = setInterval(() => {
        if (state.dijk.stepIdx >= maxIdx) return hentikanTimerDijkstra();
        state.dijk.stepIdx++;
        renderDijkstraTab();
        if (state.dijk.stepIdx >= maxIdx) hentikanTimerDijkstra();
      }, 750);
    });

    perbaruiSemua();
  });
})();
