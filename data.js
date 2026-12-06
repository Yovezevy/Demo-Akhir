/**
 * ============================================================================
 * data.js — Data Lokasi & Jaringan Jalan Surabaya
 * ============================================================================
 * 1. NODES  : 16 titik lokasi di Surabaya (koordinat lat, lon, wilayah)
 * 2. ROUTES : 31 ruas jalan dua arah [asal, tujuan, jarakKm, namaJalan, lengkung]
 * 3. createDefaultGraph() : Mengubah data mentah di atas menjadi objek RouteGraph
 */

window.SurabayaData = (() => {
  const NODES = {
    "Tanjung Perak":       { lat: -7.2015, lon: 112.7320, region: "Surabaya Utara",   desc: "Pelabuhan Tanjung Perak" },
    "Suramadu":            { lat: -7.2070, lon: 112.7785, region: "Surabaya Utara",   desc: "Jembatan Suramadu sisi Surabaya" },
    "Kota Lama":           { lat: -7.2325, lon: 112.7435, region: "Surabaya Utara",   desc: "Jembatan Merah & Kembang Jepun" },
    "Tugu Pahlawan":       { lat: -7.2475, lon: 112.7320, region: "Surabaya Pusat",   desc: "Monumen Tugu Pahlawan & Pasar Turi" },
    "Margomulyo":          { lat: -7.2440, lon: 112.6815, region: "Surabaya Barat",   desc: "Kawasan Industri Margomulyo" },
    "Kenjeran":            { lat: -7.2470, lon: 112.7940, region: "Surabaya Timur",   desc: "Pantai Kenjeran & MERR Utara" },
    "Tunjungan":           { lat: -7.2625, lon: 112.7380, region: "Surabaya Pusat",   desc: "Jl. Tunjungan & Balai Kota" },
    "Stasiun Gubeng":      { lat: -7.2655, lon: 112.7545, region: "Surabaya Pusat",   desc: "Stasiun Gubeng & Jl. Pemuda" },
    "ITS Sukolilo":        { lat: -7.2825, lon: 112.7945, region: "Surabaya Timur",   desc: "Kampus ITS & MERR Tengah" },
    "Bundaran Satelit":    { lat: -7.2855, lon: 112.6995, region: "Surabaya Barat",   desc: "Bundaran Satelit & HR Muhammad" },
    "CitraLand":           { lat: -7.2875, lon: 112.6425, region: "Surabaya Barat",   desc: "CitraLand & G-Walk" },
    "Kebun Binatang (KBS)":{ lat: -7.2965, lon: 112.7370, region: "Surabaya Selatan", desc: "KBS & Terminal Joyoboyo" },
    "Wiyung":              { lat: -7.3145, lon: 112.6915, region: "Surabaya Barat",   desc: "Simpang Menganti Wiyung" },
    "Rungkut (SIER)":      { lat: -7.3315, lon: 112.7875, region: "Surabaya Timur",   desc: "Kawasan Industri SIER & UPN" },
    "Bundaran Waru":       { lat: -7.3485, lon: 112.7285, region: "Surabaya Selatan", desc: "Bundaran Waru & Bungurasih" },
    "Bandara Juanda":      { lat: -7.3765, lon: 112.7865, region: "Surabaya Selatan", desc: "Bandara Internasional Juanda" }
  };

  // [asal, tujuan, jarakKm, namaJalan, waypoints]
  const ROUTES = [
    ["Tanjung Perak", "Kota Lama", 3.8, "Jl. Perak Timur – Rajawali", [[-7.217, 112.738]]],
    ["Tanjung Perak", "Margomulyo", 6.5, "Tol Perak – Tandes", [[-7.216, 112.719], [-7.234, 112.695]]],
    ["Tanjung Perak", "Suramadu", 6.2, "Jl. Hang Tuah – Kedung Cowek", [[-7.206, 112.755]]],
    ["Suramadu", "Kenjeran", 5.4, "Jl. Kedung Cowek – Kenjeran", [[-7.224, 112.790]]],
    ["Suramadu", "Kota Lama", 6.0, "Jl. Kapasan – Pogot", [[-7.221, 112.761]]],
    ["Kota Lama", "Tugu Pahlawan", 2.2, "Jl. Pahlawan – Kebon Rojo", null],
    ["Kota Lama", "Kenjeran", 7.5, "Jl. Raya Kenjeran", [[-7.241, 112.769]]],
    ["Tugu Pahlawan", "Margomulyo", 6.8, "Jl. Dupak – Demak", [[-7.245, 112.707]]],
    ["Tugu Pahlawan", "Tunjungan", 2.3, "Jl. Kramat Gantung – Tunjungan", null],
    ["Tugu Pahlawan", "Stasiun Gubeng", 3.6, "Jl. Kusuma Bangsa – Pemuda", [[-7.255, 112.747]]],
    ["Margomulyo", "Bundaran Satelit", 5.8, "Tol Surabaya–Gresik / Satelit", [[-7.262, 112.690]]],
    ["Margomulyo", "CitraLand", 7.9, "Jl. Kandangan – Manukan", [[-7.263, 112.658]]],
    ["Tunjungan", "Stasiun Gubeng", 2.1, "Jl. Embong Malang – Pemuda", null],
    ["Tunjungan", "Bundaran Satelit", 5.6, "Jl. Mayjen Sungkono", [[-7.277, 112.719]]],
    ["Tunjungan", "Kebun Binatang (KBS)", 4.2, "Jl. Basuki Rahmat – Darmo", [[-7.276, 112.741], [-7.287, 112.739]]],
    ["Stasiun Gubeng", "ITS Sukolilo", 5.9, "Jl. Kertajaya Indah", [[-7.274, 112.775]]],
    ["Stasiun Gubeng", "Kebun Binatang (KBS)", 4.0, "Jl. Sulawesi – Ngagel", [[-7.282, 112.746]]],
    ["Kenjeran", "ITS Sukolilo", 4.8, "Jl. Ir. Soekarno (MERR Utara)", [[-7.265, 112.794]]],
    ["ITS Sukolilo", "Rungkut (SIER)", 6.4, "Jl. Ir. Soekarno (MERR Selatan)", [[-7.308, 112.791]]],
    ["Bundaran Satelit", "CitraLand", 6.2, "Jl. HR Muhammad – CitraLand", [[-7.286, 112.671]]],
    ["Bundaran Satelit", "Kebun Binatang (KBS)", 4.8, "Jl. Sungkono – Kutai", [[-7.291, 112.719]]],
    ["Bundaran Satelit", "Wiyung", 3.9, "Jl. Menganti – Babatan", null],
    ["Bundaran Satelit", "Bundaran Waru", 9.5, "Tol Satelit – Waru", [[-7.311, 112.708], [-7.335, 112.717]]],
    ["CitraLand", "Wiyung", 5.4, "Jl. Lidah Wetan – Lakarsantri", [[-7.302, 112.665]]],
    ["Kebun Binatang (KBS)", "Wiyung", 6.5, "Jl. Gunungsari – Wiyung", [[-7.307, 112.714]]],
    ["Kebun Binatang (KBS)", "Rungkut (SIER)", 7.2, "Jl. Jagir – Panjang Jiwo", [[-7.313, 112.765]]],
    ["Kebun Binatang (KBS)", "Bundaran Waru", 6.8, "Jl. Ahmad Yani", [[-7.321, 112.734], [-7.336, 112.731]]],
    ["Wiyung", "Bundaran Waru", 7.8, "Jl. Karangpilang – Pagesangan", [[-7.332, 112.708]]],
    ["Rungkut (SIER)", "Bundaran Waru", 7.4, "Jl. Raya Rungkut – Waru", [[-7.342, 112.759]]],
    ["Rungkut (SIER)", "Bandara Juanda", 8.2, "Jl. MERR – Pondok Tjandra", [[-7.354, 112.790], [-7.367, 112.789]]],
    ["Bundaran Waru", "Bandara Juanda", 7.6, "Tol Waru – Juanda", [[-7.356, 112.753], [-7.367, 112.775]]]
  ];

  function createDefaultGraph() {
    const graph = new window.SurabayaAlgorithms.RouteGraph();
    for (const [name, info] of Object.entries(NODES)) graph.addNode(name, info);
    for (const [src, dst, distance, roadName, waypoints] of ROUTES) {
      graph.addEdge(src, dst, distance, roadName, waypoints);
    }
    return graph;
  }

  return { NODES, ROUTES, createDefaultGraph };
})();
