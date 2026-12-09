/**
 * ============================================================================
 * app.js — Pengendali Peta 2D/3D, Pencarian Lokasi & Rute Multi-Tujuan
 * ============================================================================
 * Terdiri dari 5 bagian sederhana agar mudah dijelaskan saat demo:
 *   1. State & Data Awal Surabaya
 *   2. Inisialisasi Peta 2D/3D (MapLibre GL JS)
 *   3. Pencarian Lokasi Otomatis (Lokal + ArcGIS Geocoding API)
 *   4. Hitung & Tampilkan Rute (Sesuai Urutan vs Otomatis Greedy)
 *   5. Event Tombol & Tema
 */

(() => {
  const { ruteSesuaiUrutan, ruteOtomatisGreedy } = window.Routing;

  // --------------------------------------------------------------------------
  // 1. STATE & DATA AWAL SURABAYA
  // --------------------------------------------------------------------------
  const TEMPAT_POPULER = [
    { nama: "Tunjungan Plaza", lat: -7.2623, lng: 112.7393, ket: "Jl. Basuki Rahmat, Surabaya Pusat" },
    { nama: "Bandara Juanda",  lat: -7.3765, lng: 112.7865, ket: "Bandar Udara Internasional Juanda" },
    { nama: "Stasiun Gubeng",  lat: -7.2655, lng: 112.7545, ket: "Stasiun Kereta Api Gubeng" },
    { nama: "ITS Sukolilo",    lat: -7.2825, lng: 112.7945, ket: "Kampus ITS Sukolilo" },
    { nama: "Pakuwon Mall",    lat: -7.2896, lng: 112.6754, ket: "Jl. Puncak Indah Lontar, Surabaya Barat" },
    { nama: "Unair Kampus C",  lat: -7.2683, lng: 112.7847, ket: "Mulyorejo, Surabaya Timur" },
    { nama: "Royal Plaza",     lat: -7.3094, lng: 112.7347, ket: "Jl. Ahmad Yani, Wonokromo" },
    { nama: "Galaxy Mall",     lat: -7.2756, lng: 112.7810, ket: "Dharmahusada, Mulyorejo" },
    { nama: "Tugu Pahlawan",   lat: -7.2475, lng: 112.7320, ket: "Pusat Kota Surabaya" },
    { nama: "Bundaran Waru",   lat: -7.3485, lng: 112.7285, ket: "Gerbang Selatan / Bungurasih" }
  ];

  const state = {
    awal: { ...TEMPAT_POPULER[0] }, // Default Titik Awal (A): Tunjungan Plaza
    tujuan: [                       // Default 3 Tujuan: kontras Sesuai Urutan vs Greedy
      { ...TEMPAT_POPULER[1] },     // 1. Bandara Juanda
      { ...TEMPAT_POPULER[2] },     // 2. Stasiun Gubeng
      { ...TEMPAT_POPULER[3] }      // 3. ITS Sukolilo
    ],
    mode: "greedy",                 // "urutan" | "greedy"
    is3d: true,
    orbit: false,
    sedangPilihAwal: false,
    pinKe: 1,
    peta: null,
    petaSiap: false,
    markers: [],
    hasilAktif: null,
    sim: { jalan: false, progres: 0, kecepatan: 1, rafId: null, lastTs: 0, kurir: null }
  };

  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // --------------------------------------------------------------------------
  // 2. INISIALISASI PETA 2D/3D (MAPLIBRE GL JS + ESRI)
  // --------------------------------------------------------------------------
  function initPeta() {
    const peta = new maplibregl.Map({
      container: "peta",
      center: [112.742, -7.295],
      zoom: 11.6,
      pitch: 58,
      bearing: -20,
      maxPitch: 75,
      style: {
        version: 8,
        light: { anchor: "viewport", color: "#FFFDF5", intensity: 0.48 },
        sources: {
          basemap: {
            type: "raster", tileSize: 256,
            tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"]
          },
          rute: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
          ruteProgres: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
          pilar3d: { type: "geojson", data: { type: "FeatureCollection", features: [] } }
        },
        layers: [
          { id: "layer-basemap", type: "raster", source: "basemap" },
          {
            id: "layer-pilar-3d", type: "fill-extrusion", source: "pilar3d",
            paint: {
              "fill-extrusion-color": ["get", "color"],
              "fill-extrusion-height": ["get", "height"],
              "fill-extrusion-base": 0,
              "fill-extrusion-opacity": 0.9
            }
          },
          { id: "layer-rute-glow", type: "line", source: "rute", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#2D6A4F", "line-width": 10, "line-opacity": 0.32 } },
          { id: "layer-rute-inti", type: "line", source: "rute", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#1B4332", "line-width": 4.5 } },
          { id: "layer-rute-garis", type: "line", source: "rute", paint: { "line-color": "#C5D89D", "line-width": 2, "line-dasharray": [2, 2] } },
          { id: "layer-rute-progres", type: "line", source: "ruteProgres", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#F4B956", "line-width": 6 } }
        ]
      }
    });

    peta.on("load", () => { state.petaSiap = true; perbaruiSemua(); });
    peta.on("mousedown", () => { if (state.orbit) toggleOrbit(false); });

    // Klik peta untuk menetapkan Titik Awal atau menambah Titik Tujuan baru
    peta.on("click", (e) => {
      const titik = { nama: `Titik Peta #${state.pinKe++}`, lat: e.lngLat.lat, lng: e.lngLat.lng };
      tambahTitikDariPeta(titik);
    });

    state.peta = peta;
  }

  function tambahTitikDariPeta(titik) {
    if (!state.awal || state.sedangPilihAwal) {
      state.awal = titik;
      state.sedangPilihAwal = false;
      $("btnSetAwal").setAttribute("aria-pressed", "false");
    } else {
      state.tujuan.push(titik);
    }
    perbaruiSemua();
  }

  /** Membuat bentuk poligon kotak kecil untuk pilar gedung 3D pada setiap titik */
  function buatPilar3D(daftarTitik) {
    const features = daftarTitik.map((t, i) => {
      const r = 0.0020;
      return {
        type: "Feature",
        properties: { height: i === 0 ? 560 : 460, color: i === 0 ? "#2D6A4F" : "#B54132" },
        geometry: {
          type: "Polygon",
          coordinates: [[[t.lng - r, t.lat - r], [t.lng + r, t.lat - r], [t.lng + r, t.lat + r], [t.lng - r, t.lat + r], [t.lng - r, t.lat - r]]]
        }
      };
    });
    return { type: "FeatureCollection", features };
  }

  // --------------------------------------------------------------------------
  // 3. PENCARIAN LOKASI OTOMATIS (LOKAL + ARCGIS GEOCODING API)
  // --------------------------------------------------------------------------
  async function cariLokasi(query, signal) {
    const q = (query || "").trim().toLowerCase();
    const lokal = (q ? TEMPAT_POPULER.filter((t) => t.nama.toLowerCase().includes(q) || t.ket.toLowerCase().includes(q)) : TEMPAT_POPULER.slice(0, 5)).slice(0, 5);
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
            ket: c.attributes?.Place_addr || c.address
          }));
      }
    } catch (err) {
      if (err?.name === "AbortError") return lokal;
    }

    if (!hasilOnline.length) {
      try {
        const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query + " Surabaya")}&lat=-7.28&lon=112.74&limit=5`, { signal });
        if (res.ok) {
          const data = await res.json();
          hasilOnline = (data.features || []).map((f) => ({
            nama: (f.properties?.name || f.properties?.street || query).trim(),
            lat: f.geometry.coordinates[1],
            lng: f.geometry.coordinates[0],
            ket: [f.properties?.street, f.properties?.district, "Surabaya"].filter(Boolean).join(", ")
          }));
        }
      } catch {}
    }

    // Gabungkan lokal + online tanpa duplikat nama
    const unik = [], seen = new Set();
    for (const item of [...lokal, ...hasilOnline]) {
      const k = item.nama.toLowerCase();
      if (!seen.has(k)) { seen.add(k); unik.push(item); }
      if (unik.length >= 6) break;
    }
    return unik;
  }

  function pasangPencarian() {
    const input = $("inputCari"), listEl = $("hasilCari");
    let items = [], aktifIdx = -1, timer = null, ctrl = null;

    const tutup = () => { listEl.hidden = true; input.setAttribute("aria-expanded", "false"); aktifIdx = -1; };
    const pilih = (item) => {
      tutup();
      input.value = "";
      tambahTitikDariPeta({ nama: item.nama, lat: item.lat, lng: item.lng });
      state.peta?.flyTo({ center: [item.lng, item.lat], duration: 650 });
    };

    const gambarSaran = (daftar) => {
      items = daftar; aktifIdx = daftar.length ? 0 : -1;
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
      gambarSaran((q ? TEMPAT_POPULER.filter((t) => t.nama.toLowerCase().includes(q)) : TEMPAT_POPULER).slice(0, 5));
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
  // 4. HITUNG & TAMPILKAN RUTE (SESUAI URUTAN VS OTOMATIS GREEDY)
  // --------------------------------------------------------------------------
  function perbaruiSemua() {
    $("labelAwal").textContent = state.awal ? state.awal.nama : "Belum dipilih (klik peta / cari)";
    $("jumlahTujuan").textContent = String(state.tujuan.length);

    // Render daftar tujuan di sidebar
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
      : `<li style="font-size:12px;color:var(--text-muted);padding:4px 0;">Belum ada tujuan. Cari tempat atau klik langsung di peta.</li>`;

    $("daftarTujuan").querySelectorAll("[data-naik]").forEach((b) => b.addEventListener("click", () => tukarTujuan(Number(b.dataset.naik), -1)));
    $("daftarTujuan").querySelectorAll("[data-turun]").forEach((b) => b.addEventListener("click", () => tukarTujuan(Number(b.dataset.turun), 1)));
    $("daftarTujuan").querySelectorAll("[data-hapus]").forEach((b) => b.addEventListener("click", () => {
      state.tujuan.splice(Number(b.dataset.hapus), 1);
      perbaruiSemua();
    }));

    // Hitung kedua metode agar perbandingan terlihat jelas
    const hasilUrutan = ruteSesuaiUrutan(state.awal, state.tujuan);
    const hasilGreedy = ruteOtomatisGreedy(state.awal, state.tujuan);
    const aktif = state.mode === "greedy" ? hasilGreedy : hasilUrutan;
    state.hasilAktif = aktif;

    if (!aktif.urutan.length) {
      $("hasilRute").innerHTML = `<p style="margin:0;font-size:12.5px;color:var(--text-muted);">Pilih 1 Titik Awal dan minimal 1 Titik Tujuan untuk melihat rute.</p>`;
    } else {
      const selisih = Number((hasilUrutan.totalKm - hasilGreedy.totalKm).toFixed(2));
      const chips = aktif.urutan.map((t, i) => `<span class="chip">${i === 0 ? "A" : i}. ${esc(t.nama)}</span>`).join(" → ");
      const ruasHtml = aktif.ruas.map((r, i) => `
        <li class="ruas-item" data-ruas-idx="${i}">
          <span><strong>Ruas ${i + 1}:</strong> ${esc(r.dari.nama)} → ${esc(r.ke.nama)}</span>
          <span class="ruas-km">${r.jarakKm} km</span>
        </li>`).join("");

      $("hasilRute").innerHTML = `
        <div class="compare-line">
          Urutan: <strong>${hasilUrutan.totalKm} km</strong> &bull; Greedy: <strong>${hasilGreedy.totalKm} km</strong>
          ${selisih > 0 ? `<br><span style="color:var(--origin);font-weight:700;">Greedy hemat ${selisih} km</span>` : ""}
        </div>
        <div class="summary-box">
          <div class="summary-top">
            <span>Jarak Total (${aktif.mode === "greedy" ? "Greedy" : "Sesuai Urutan"})</span>
            <strong>${aktif.totalKm} km</strong>
          </div>
          <div class="urutan-chips">${chips}</div>
        </div>
        <ol class="ruas-list" role="list">${ruasHtml}</ol>`;
    }

    // Update garis rute, pilar 3D, dan badge penanda pada MapLibre
    if (state.peta && state.petaSiap) {
      const coords = aktif.urutan.map((t) => [t.lng, t.lat]);
      state.peta.getSource("rute").setData({
        type: "FeatureCollection",
        features: coords.length > 1 ? [{ type: "Feature", geometry: { type: "LineString", coordinates: coords } }] : []
      });

      const semuaTitik = aktif.urutan.length ? aktif.urutan : (state.awal ? [state.awal, ...state.tujuan] : []);
      state.peta.getSource("pilar3d").setData(buatPilar3D(semuaTitik));

      state.markers.forEach((m) => m.remove());
      state.markers = semuaTitik.map((t, idx) => {
        const el = document.createElement("div");
        el.className = `stop-pill ${idx === 0 ? "awal" : "tujuan"}`;
        el.innerHTML = `<span>${idx === 0 ? "A" : idx}</span><span>${esc(t.nama)}</span>`;
        return new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([t.lng, t.lat]).addTo(state.peta);
      });
    }

    // Reset simulasi ke 0% setiap kali daftar titik atau mode berubah
    ulangSimulasi(false);
  }

  // --------------------------------------------------------------------------
  // 5. SIMULASI PERJALANAN INTERAKTIF LANGSUNG DI PETA
  // --------------------------------------------------------------------------
  function updatePosisiSimulasi() {
    const hasil = state.hasilAktif;
    const slider = $("simSlider");
    const val = Math.round(state.sim.progres * 1000);
    slider.value = String(val);
    slider.style.setProperty("--progress", `${(val / 10).toFixed(1)}%`);
    $("simPersen").textContent = `${Math.round(state.sim.progres * 100)}%`;

    if (!hasil || !hasil.ruas.length) {
      $("statusSimulasi").textContent = "Pilih titik awal dan tujuan untuk menjalankan simulasi.";
      if (state.sim.kurir) { state.sim.kurir.remove(); state.sim.kurir = null; }
      if (state.peta && state.petaSiap) state.peta.getSource("ruteProgres").setData({ type: "FeatureCollection", features: [] });
      return;
    }

    const jarakTempuh = state.sim.progres * hasil.totalKm;
    let sisa = jarakTempuh;
    let ruasAktifIdx = hasil.ruas.length - 1;
    let posLng = hasil.urutan[0].lng, posLat = hasil.urutan[0].lat;
    const jejak = [[hasil.urutan[0].lng, hasil.urutan[0].lat]];

    for (let i = 0; i < hasil.ruas.length; i++) {
      const r = hasil.ruas[i];
      if (sisa <= r.jarakKm || i === hasil.ruas.length - 1) {
        const f = r.jarakKm > 0 ? Math.min(1, sisa / r.jarakKm) : 1;
        posLng = r.dari.lng + (r.ke.lng - r.dari.lng) * f;
        posLat = r.dari.lat + (r.ke.lat - r.dari.lat) * f;
        jejak.push([posLng, posLat]);
        ruasAktifIdx = i;
        break;
      }
      jejak.push([r.ke.lng, r.ke.lat]);
      sisa -= r.jarakKm;
    }

    if (state.peta && state.petaSiap) {
      state.peta.getSource("ruteProgres").setData({
        type: "FeatureCollection",
        features: state.sim.progres > 0 ? [{ type: "Feature", geometry: { type: "LineString", coordinates: jejak } }] : []
      });
      if (!state.sim.kurir) {
        const el = document.createElement("div");
        el.className = "kurir-marker";
        state.sim.kurir = new maplibregl.Marker({ element: el }).setLngLat([posLng, posLat]).addTo(state.peta);
      } else {
        state.sim.kurir.setLngLat([posLng, posLat]);
      }
    }

    // Sorot ruas yang sedang dilalui kurir pada daftar di sidebar
    document.querySelectorAll(".ruas-item").forEach((li) => {
      li.classList.toggle("sedang-jalan", state.sim.progres > 0 && state.sim.progres < 1 && Number(li.dataset.ruasIdx) === ruasAktifIdx);
    });

    if (state.sim.progres >= 1) {
      $("statusSimulasi").textContent = `Simulasi selesai! Semua ${hasil.ruas.length} tujuan dikunjungi dengan jarak total ${hasil.totalKm} km.`;
    } else if (state.sim.progres === 0) {
      $("statusSimulasi").textContent = `Siap jalan dari ${hasil.urutan[0].nama} (${hasil.totalKm} km). Tekan Putar Simulasi.`;
    } else {
      const target = hasil.ruas[ruasAktifIdx].ke.nama;
      $("statusSimulasi").textContent = `Ruas ${ruasAktifIdx + 1}: Menuju ${target} • ${jarakTempuh.toFixed(2)} / ${hasil.totalKm} km`;
    }
  }

  function mulaiSimulasi() {
    if (!state.hasilAktif?.ruas.length || state.sim.rafId) return;
    if (state.sim.progres >= 1) state.sim.progres = 0;
    state.sim.jalan = true;
    state.sim.lastTs = performance.now();
    $("labelSimPlay").textContent = "Jeda";

    const loop = (ts) => {
      if (!state.sim.jalan) { state.sim.rafId = null; return; }
      const dt = (ts - state.sim.lastTs) / 1000;
      state.sim.lastTs = ts;
      state.sim.progres = Math.min(1, state.sim.progres + dt * 0.16 * state.sim.kecepatan);
      updatePosisiSimulasi();
      if (state.sim.progres >= 1) jedaSimulasi();
      else state.sim.rafId = requestAnimationFrame(loop);
    };
    state.sim.rafId = requestAnimationFrame(loop);
  }

  function jedaSimulasi() {
    state.sim.jalan = false;
    $("labelSimPlay").textContent = "Putar Simulasi";
    if (state.sim.rafId) { cancelAnimationFrame(state.sim.rafId); state.sim.rafId = null; }
  }

  function ulangSimulasi(langsungPutar = false) {
    jedaSimulasi();
    state.sim.progres = 0;
    updatePosisiSimulasi();
    if (langsungPutar) mulaiSimulasi();
  }

  function tukarTujuan(idx, arah) {
    const target = idx + arah;
    if (target < 0 || target >= state.tujuan.length) return;
    [state.tujuan[idx], state.tujuan[target]] = [state.tujuan[target], state.tujuan[idx]];
    perbaruiSemua();
  }

  function toggleOrbit(paksa) {
    state.orbit = typeof paksa === "boolean" ? paksa : !state.orbit;
    $("btnOrbit").setAttribute("aria-pressed", String(state.orbit));
    if (state.orbit) {
      if (!state.is3d) setDimensi3D(true);
      const putar = () => {
        if (!state.orbit || !state.peta) return;
        state.peta.setBearing((state.peta.getBearing() + 0.22) % 360);
        requestAnimationFrame(putar);
      };
      requestAnimationFrame(putar);
    }
  }

  function setDimensi3D(aktif3d) {
    state.is3d = aktif3d;
    $("btn3d").setAttribute("aria-pressed", String(aktif3d));
    $("btn2d").setAttribute("aria-pressed", String(!aktif3d));
    if (!aktif3d) toggleOrbit(false);
    state.peta?.easeTo({ pitch: aktif3d ? 58 : 0, bearing: aktif3d ? -20 : 0, duration: 500 });
    if (state.petaSiap) state.peta.setPaintProperty("layer-pilar-3d", "fill-extrusion-opacity", aktif3d ? 0.9 : 0.2);
  }

  // --------------------------------------------------------------------------
  // 5. EVENT TOMBOL & TEMA
  // --------------------------------------------------------------------------
  document.addEventListener("DOMContentLoaded", () => {
    initPeta();
    pasangPencarian();
    perbaruiSemua();

    document.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.mode = btn.dataset.mode;
        document.querySelectorAll("[data-mode]").forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.setAttribute("aria-checked", String(b === btn));
        });
        perbaruiSemua();
      });
    });

    $("btnSetAwal").addEventListener("click", () => {
      state.sedangPilihAwal = !state.sedangPilihAwal;
      $("btnSetAwal").setAttribute("aria-pressed", String(state.sedangPilihAwal));
    });

    $("btnReset").addEventListener("click", () => {
      state.awal = null;
      state.tujuan = [];
      state.sedangPilihAwal = true;
      $("btnSetAwal").setAttribute("aria-pressed", "true");
      perbaruiSemua();
    });

    $("btn3d").addEventListener("click", () => setDimensi3D(true));
    $("btn2d").addEventListener("click", () => setDimensi3D(false));
    $("btnOrbit").addEventListener("click", () => toggleOrbit());
    $("btnResetCam").addEventListener("click", () => {
      toggleOrbit(false);
      state.peta?.easeTo({ center: [112.742, -7.295], zoom: 11.6, pitch: state.is3d ? 58 : 0, bearing: state.is3d ? -20 : 0 });
    });

    $("btnTheme").addEventListener("click", () => {
      const meta = document.querySelector('meta[name="color-scheme"]');
      const next = meta.content === "dark" ? "light" : "dark";
      meta.content = next;
      try { localStorage.setItem("color-scheme", next); } catch {}
    });

    // Kontrol Simulasi Peta
    $("btnSimPlay").addEventListener("click", () => (state.sim.jalan ? jedaSimulasi() : mulaiSimulasi()));
    $("btnSimReset").addEventListener("click", () => ulangSimulasi(false));
    $("simSlider").addEventListener("input", (e) => {
      jedaSimulasi();
      state.sim.progres = Number(e.target.value) / 1000;
      updatePosisiSimulasi();
    });
    $("simSpeed").addEventListener("change", (e) => { state.sim.kecepatan = Number(e.target.value) || 1; });
  });
})();
