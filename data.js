/**
 * ============================================================================
 * data.js — Data Peta & Jaringan Jalan Kota Surabaya
 * ============================================================================
 * File ini menyimpan:
 *   1. NODES  : 16 titik lokasi strategis di Surabaya beserta koordinat GPS
 *   2. ROUTES : 31 ruas jalan utama & tol beserta jarak (km), waktu tempuh,
 *               tarif tol, dan titik lengkung jalan (waypoints) untuk peta asli
 *   3. createDefaultGraph() : Membangun objek graf awal dari data di atas
 */

window.SurabayaData = (() => {
  // Daftar 16 simpul (node) lokasi penting di Surabaya
  const NODES = {
    "Tanjung Perak": {
      lat: -7.2015,
      lon: 112.7320,
      region: "Surabaya Utara",
      category: "Pelabuhan",
      desc: "Kawasan Pelabuhan Tanjung Perak & Terminal Penumpang Gapura Surya"
    },
    "Suramadu": {
      lat: -7.2070,
      lon: 112.7785,
      region: "Surabaya Utara",
      category: "Gerbang",
      desc: "Akses Jembatan Suramadu sisi Surabaya (Kedung Cowek)"
    },
    "Kota Lama": {
      lat: -7.2325,
      lon: 112.7435,
      region: "Surabaya Utara",
      category: "Pusat Sejarah",
      desc: "Kawasan Jembatan Merah, Kya-Kya Kembang Jepun & Ampel"
    },
    "Tugu Pahlawan": {
      lat: -7.2475,
      lon: 112.7320,
      region: "Surabaya Pusat",
      category: "Landmark",
      desc: "Monumen Tugu Pahlawan & Stasiun Surabaya Pasar Turi"
    },
    "Margomulyo": {
      lat: -7.2440,
      lon: 112.6815,
      region: "Surabaya Barat",
      category: "Industri / Tol",
      desc: "Koridor Pergudangan Margomulyo & Simpang Susun Tol Tandes"
    },
    "Kenjeran": {
      lat: -7.2470,
      lon: 112.7940,
      region: "Surabaya Timur",
      category: "Wisata",
      desc: "Pantai Kenjeran & Awal Koridor MERR Utara"
    },
    "Tunjungan": {
      lat: -7.2625,
      lon: 112.7380,
      region: "Surabaya Pusat",
      category: "Komersial",
      desc: "Jl. Tunjungan, Balai Kota & Kawasan Bisnis Pusat"
    },
    "Stasiun Gubeng": {
      lat: -7.2655,
      lon: 112.7545,
      region: "Surabaya Pusat",
      category: "Transit",
      desc: "Stasiun Kereta Api Gubeng, Monkasel & Jl. Pemuda"
    },
    "ITS Sukolilo": {
      lat: -7.2825,
      lon: 112.7945,
      region: "Surabaya Timur",
      category: "Pendidikan",
      desc: "Kampus ITS Sukolilo, Bundaran ITS & Koridor MERR Tengah"
    },
    "Bundaran Satelit": {
      lat: -7.2855,
      lon: 112.6995,
      region: "Surabaya Barat",
      category: "Simpul Tol",
      desc: "Simpang Bundaran Satelit, Jl. HR Muhammad & Mayjen Sungkono"
    },
    "CitraLand": {
      lat: -7.2875,
      lon: 112.6425,
      region: "Surabaya Barat",
      category: "Perumahan",
      desc: "Kawasan CitraLand, G-Walk & Universitas Ciputra"
    },
    "Kebun Binatang (KBS)": {
      lat: -7.2965,
      lon: 112.7370,
      region: "Surabaya Selatan",
      category: "Transit / Landmark",
      desc: "Kebun Binatang Surabaya, Terminal Joyoboyo & Wonokromo"
    },
    "Wiyung": {
      lat: -7.3145,
      lon: 112.6915,
      region: "Surabaya Barat",
      category: "Hunian",
      desc: "Simpang Menganti Wiyung & Akses Surabaya Barat-Selatan"
    },
    "Rungkut (SIER)": {
      lat: -7.3315,
      lon: 112.7875,
      region: "Surabaya Timur",
      category: "Industri / Kampus",
      desc: "Kawasan Industri Rungkut (SIER), MERR Selatan & UPN Veteran"
    },
    "Bundaran Waru": {
      lat: -7.3485,
      lon: 112.7285,
      region: "Surabaya Selatan",
      category: "Gerbang Selatan",
      desc: "Bundaran Waru (CITO), Terminal Purabaya Bungurasih & Gerbang Tol"
    },
    "Bandara Juanda": {
      lat: -7.3765,
      lon: 112.7865,
      region: "Surabaya Selatan",
      category: "Bandara",
      desc: "Bandar Udara Internasional Juanda (T1 & T2) via Tol / MERR"
    }
  };

  // Daftar 31 ruas jalan dua arah (edge) di Surabaya
  // Format: [asal, tujuan, jarakKm, waktuNormalMnt, waktuSibukMnt, namaJalan, isTol, tarifTolRp, titikLengkung]
  const ROUTES = [
    ["Tanjung Perak", "Kota Lama", 3.8, 10, 16, "Jl. Perak Timur – Rajawali", false, 0, [[-7.217, 112.738]]],
    ["Tanjung Perak", "Margomulyo", 6.5, 11, 14, "Tol Perak – Tandes", true, 6500, [[-7.216, 112.719], [-7.234, 112.695]]],
    ["Tanjung Perak", "Suramadu", 6.2, 12, 17, "Jl. Hang Tuah – Kedung Cowek", false, 0, [[-7.206, 112.755]]],

    ["Suramadu", "Kenjeran", 5.4, 10, 14, "Jl. Kedung Cowek – Pantai Kenjeran", false, 0, [[-7.224, 112.790]]],
    ["Suramadu", "Kota Lama", 6.0, 13, 21, "Jl. Kapasan – Pogot", false, 0, [[-7.221, 112.761]]],

    ["Kota Lama", "Tugu Pahlawan", 2.2, 7, 13, "Jl. Pahlawan – Kebon Rojo", false, 0, null],
    ["Kota Lama", "Kenjeran", 7.5, 16, 25, "Jl. Raya Kenjeran", false, 0, [[-7.241, 112.769]]],

    ["Tugu Pahlawan", "Margomulyo", 6.8, 14, 22, "Jl. Dupak – Demak", false, 0, [[-7.245, 112.707]]],
    ["Tugu Pahlawan", "Tunjungan", 2.3, 7, 15, "Jl. Kramat Gantung – Tunjungan", false, 0, null],
    ["Tugu Pahlawan", "Stasiun Gubeng", 3.6, 10, 18, "Jl. Kusuma Bangsa – Pemuda", false, 0, [[-7.255, 112.747]]],

    ["Margomulyo", "Bundaran Satelit", 5.8, 9, 12, "Tol Surabaya–Gresik / Satelit", true, 6000, [[-7.262, 112.690]]],
    ["Margomulyo", "CitraLand", 7.9, 15, 21, "Jl. Kandangan – Manukan", false, 0, [[-7.263, 112.658]]],

    ["Tunjungan", "Stasiun Gubeng", 2.1, 6, 13, "Jl. Embong Malang – Pemuda", false, 0, null],
    ["Tunjungan", "Bundaran Satelit", 5.6, 13, 23, "Jl. Mayjen Sungkono", false, 0, [[-7.277, 112.719]]],
    ["Tunjungan", "Kebun Binatang (KBS)", 4.2, 11, 22, "Jl. Basuki Rahmat – Raya Darmo", false, 0, [[-7.276, 112.741], [-7.287, 112.739]]],

    ["Stasiun Gubeng", "ITS Sukolilo", 5.9, 14, 22, "Jl. Kertajaya Indah", false, 0, [[-7.274, 112.775]]],
    ["Stasiun Gubeng", "Kebun Binatang (KBS)", 4.0, 11, 19, "Jl. Sulawesi – Ngagel", false, 0, [[-7.282, 112.746]]],

    ["Kenjeran", "ITS Sukolilo", 4.8, 9, 13, "Jl. Ir. Soekarno (MERR Utara)", false, 0, [[-7.265, 112.794]]],
    ["ITS Sukolilo", "Rungkut (SIER)", 6.4, 12, 17, "Jl. Ir. Soekarno (MERR Selatan)", false, 0, [[-7.308, 112.791]]],

    ["Bundaran Satelit", "CitraLand", 6.2, 12, 18, "Jl. HR Muhammad – CitraLand", false, 0, [[-7.286, 112.671]]],
    ["Bundaran Satelit", "Kebun Binatang (KBS)", 4.8, 11, 20, "Jl. Mayjen Sungkono – Kutai", false, 0, [[-7.291, 112.719]]],
    ["Bundaran Satelit", "Wiyung", 3.9, 8, 13, "Jl. Raya Menganti – Babatan", false, 0, null],
    ["Bundaran Satelit", "Bundaran Waru", 9.5, 11, 15, "Tol Satelit – Waru", true, 7500, [[-7.311, 112.708], [-7.335, 112.717]]],

    ["CitraLand", "Wiyung", 5.4, 11, 16, "Jl. Lidah Wetan – Lakarsantri", false, 0, [[-7.302, 112.665]]],

    ["Kebun Binatang (KBS)", "Wiyung", 6.5, 15, 25, "Jl. Gunungsari – Wiyung", false, 0, [[-7.307, 112.714]]],
    ["Kebun Binatang (KBS)", "Rungkut (SIER)", 7.2, 16, 26, "Jl. Jagir Wonokromo – Panjang Jiwo", false, 0, [[-7.313, 112.765]]],
    ["Kebun Binatang (KBS)", "Bundaran Waru", 6.8, 14, 29, "Jl. Ahmad Yani", false, 0, [[-7.321, 112.734], [-7.336, 112.731]]],

    ["Wiyung", "Bundaran Waru", 7.8, 14, 21, "Jl. Karangpilang – Pagesangan", false, 0, [[-7.332, 112.708]]],
    ["Rungkut (SIER)", "Bundaran Waru", 7.4, 15, 23, "Jl. Raya Rungkut – Waru", false, 0, [[-7.342, 112.759]]],
    ["Rungkut (SIER)", "Bandara Juanda", 8.2, 14, 19, "Jl. MERR – Pondok Tjandra", false, 0, [[-7.354, 112.790], [-7.367, 112.789]]],
    ["Bundaran Waru", "Bandara Juanda", 7.6, 10, 13, "Tol Waru – Juanda", true, 9500, [[-7.356, 112.753], [-7.367, 112.775]]]
  ];

  /** Membentuk objek graf awal lengkap dengan seluruh lokasi dan ruas jalan */
  function createDefaultGraph() {
    const graph = new window.SurabayaAlgorithms.RouteGraph();
    for (const [name, info] of Object.entries(NODES)) {
      graph.addNode(name, info);
    }
    for (const [src, dst, dist, normalMin, rushMin, roadName, isToll, tollFee, waypoints] of ROUTES) {
      graph.addEdge(src, dst, {
        distance: dist,
        normalTime: normalMin,
        rushTime: rushMin,
        roadName,
        isToll,
        tollFee,
        waypoints
      });
    }
    return graph;
  }

  return { NODES, ROUTES, createDefaultGraph };
})();
