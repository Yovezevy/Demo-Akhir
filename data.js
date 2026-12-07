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

  // Daftar 30 tempat populer Surabaya (Mall, Kampus, Stasiun, Rumah Sakit, Wisata)
  // Digunakan agar pengguna bisa langsung mencari tujuan tanpa menambah titik manual
  const PLACES = [
    { name: "Tunjungan Plaza",            lat: -7.2623, lon: 112.7393, desc: "Jl. Basuki Rahmat, Genteng" },
    { name: "Pakuwon Mall",               lat: -7.2896, lon: 112.6754, desc: "Jl. Puncak Indah Lontar, Wiyung" },
    { name: "Galaxy Mall",                lat: -7.2756, lon: 112.7810, desc: "Jl. Dharmahusada Indah Timur, Mulyorejo" },
    { name: "Royal Plaza",                lat: -7.3094, lon: 112.7347, desc: "Jl. Ahmad Yani No. 16-18, Wonokromo" },
    { name: "Ciputra World Surabaya",     lat: -7.2913, lon: 112.7196, desc: "Jl. Mayjen Sungkono No. 89, Dukuh Pakis" },
    { name: "Grand City Mall",            lat: -7.2619, lon: 112.7503, desc: "Jl. Walikota Mustajab, Gubeng" },
    { name: "Plaza Surabaya (Delta)",     lat: -7.2652, lon: 112.7483, desc: "Jl. Pemuda No. 33-37, Embong Kaliasin" },
    { name: "Plaza Marina",               lat: -7.3204, lon: 112.7478, desc: "Jl. Margorejo Indah No. 97, Wonocolo" },
    { name: "Pakuwon City Mall",          lat: -7.2738, lon: 112.8058, desc: "Jl. Kejawan Putih Mutiara, Mulyorejo" },
    { name: "Lenmarc Mall",               lat: -7.2852, lon: 112.6836, desc: "Jl. Mayjen Jonosewojo, Sambikerep" },
    { name: "City of Tomorrow (CITO)",    lat: -7.3489, lon: 112.7294, desc: "Jl. Ahmad Yani No. 288, Gayungan" },
    { name: "BG Junction",                lat: -7.2535, lon: 112.7327, desc: "Jl. Bubutan No. 1-7, Bubutan" },
    { name: "Unair Kampus A",             lat: -7.2657, lon: 112.7586, desc: "Jl. Mayjen Prof. Dr. Moestopo, Tambaksari" },
    { name: "Unair Kampus B",             lat: -7.2722, lon: 112.7589, desc: "Jl. Airlangga No. 4-6, Gubeng" },
    { name: "Unair Kampus C",             lat: -7.2683, lon: 112.7847, desc: "Jl. Dr. Ir. H. Soekarno, Mulyorejo" },
    { name: "Unesa Lidah Wetan",          lat: -7.3016, lon: 112.6716, desc: "Jl. Raya Kampus Unesa, Lakarsantri" },
    { name: "Unesa Ketintang",            lat: -7.3159, lon: 112.7267, desc: "Jl. Ketintang, Gayungan" },
    { name: "UPN Veteran Jatim",          lat: -7.3335, lon: 112.7885, desc: "Jl. Raya Rungkut Madya, Gunung Anyar" },
    { name: "Universitas Kristen Petra",  lat: -7.3396, lon: 112.7375, desc: "Jl. Siwalankerto No. 121, Wonocolo" },
    { name: "Ubaya Tenggilis",            lat: -7.3204, lon: 112.7676, desc: "Jl. Raya Kalirungkut, Tenggilis Mejoyo" },
    { name: "Universitas Ciputra",        lat: -7.2866, lon: 112.6321, desc: "CitraLand CBD Boulevard, Sambikerep" },
    { name: "RSUD Dr. Soetomo",           lat: -7.2685, lon: 112.7579, desc: "Jl. Mayjen Prof. Dr. Moestopo, Gubeng" },
    { name: "RSPremier Surabaya",         lat: -7.3065, lon: 112.7647, desc: "Jl. Nginden Intan Barat, Sukolilo" },
    { name: "Taman Bungkul",              lat: -7.2914, lon: 112.7398, desc: "Jl. Taman Bungkul, Darmo" },
    { name: "Masjid Al Akbar Surabaya",   lat: -7.3364, lon: 112.7155, desc: "Jl. Masjid Al-Akbar Timur, Jambangan" },
    { name: "Wisata Religi Ampel",        lat: -7.2300, lon: 112.7429, desc: "Jl. Ampel Masjid, Semampir" },
    { name: "Balai Kota Surabaya",        lat: -7.2591, lon: 112.7470, desc: "Jl. Taman Surya No. 1, Genteng" },
    { name: "House of Sampoerna",         lat: -7.2307, lon: 112.7343, desc: "Taman Sampoerna No. 6, Krembangan" },
    { name: "Terminal Purabaya Bungurasih", lat: -7.3517, lon: 112.7248, desc: "Jl. Letjen Sutoyo, Waru" },
    { name: "Stasiun Pasar Turi",         lat: -7.2484, lon: 112.7311, desc: "Jl. Semarang No. 1, Bubutan" },
    { name: "Stasiun Wonokromo",          lat: -7.3029, lon: 112.7380, desc: "Jl. Stasiun Wonokromo, Wonokromo" }
  ];

  function createDefaultGraph() {
    const graph = new window.SurabayaAlgorithms.RouteGraph();
    for (const [name, info] of Object.entries(NODES)) graph.addNode(name, info);
    for (const [src, dst, distance, roadName, waypoints] of ROUTES) {
      graph.addEdge(src, dst, distance, roadName, waypoints);
    }
    return graph;
  }

  return { NODES, ROUTES, PLACES, createDefaultGraph };
})();
