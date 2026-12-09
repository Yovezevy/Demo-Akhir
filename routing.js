/**
 * routing.js — Graf Jalan Surabaya, Tree (SPT & MST), Dijkstra, dan Rute Multi-Tujuan
 * Satu sumber data graf dipakai oleh ke-4 tab: Simulasi Navigasi, Graph, Tree, dan Dijkstra.
 */

const SIMPUL_AWAL = [
  { nama: "Tanjung Perak", lat: -7.2041, lng: 112.7327, x: 245, y: 66, pos: "top" },
  { nama: "Tugu Pahlawan", lat: -7.2458, lng: 112.7378, x: 255, y: 145, pos: "right" },
  { nama: "Pakuwon Mall", lat: -7.2892, lng: 112.6756, x: 92, y: 235, pos: "bottom" },
  { nama: "Tunjungan Plaza", lat: -7.2624, lng: 112.7383, x: 265, y: 225, pos: "right" },
  { nama: "Stasiun Gubeng", lat: -7.2654, lng: 112.7520, x: 415, y: 195, pos: "top" },
  { nama: "Unair Kampus C", lat: -7.2673, lng: 112.7848, x: 565, y: 112, pos: "top" },
  { nama: "Galaxy Mall", lat: -7.2756, lng: 112.7810, x: 545, y: 215, pos: "bottom" },
  { nama: "ITS Sukolilo", lat: -7.2823, lng: 112.7949, x: 668, y: 275, pos: "bottom" },
  { nama: "Kebun Binatang (KBS)", lat: -7.2960, lng: 112.7370, x: 272, y: 312, pos: "left" },
  { nama: "Royal Plaza", lat: -7.3088, lng: 112.7347, x: 358, y: 375, pos: "bottom" },
  { nama: "Bundaran Waru", lat: -7.3422, lng: 112.7289, x: 225, y: 440, pos: "bottom" },
  { nama: "Bandara Juanda", lat: -7.3798, lng: 112.7868, x: 605, y: 432, pos: "top" },
];

const SISI_AWAL = [
  ["Tanjung Perak", "Tugu Pahlawan", 4.9],
  ["Tanjung Perak", "Stasiun Gubeng", 7.4],
  ["Tugu Pahlawan", "Pakuwon Mall", 8.5],
  ["Tugu Pahlawan", "Tunjungan Plaza", 2.1],
  ["Tugu Pahlawan", "Stasiun Gubeng", 3.2],
  ["Pakuwon Mall", "Tunjungan Plaza", 7.9],
  ["Pakuwon Mall", "Kebun Binatang (KBS)", 7.2],
  ["Pakuwon Mall", "Bundaran Waru", 9.4],
  ["Tunjungan Plaza", "Stasiun Gubeng", 2.0],
  ["Tunjungan Plaza", "Kebun Binatang (KBS)", 4.1],
  ["Stasiun Gubeng", "Unair Kampus C", 4.2],
  ["Stasiun Gubeng", "Galaxy Mall", 3.8],
  ["Stasiun Gubeng", "Royal Plaza", 5.6],
  ["Unair Kampus C", "Galaxy Mall", 1.6],
  ["Unair Kampus C", "ITS Sukolilo", 2.9],
  ["Galaxy Mall", "ITS Sukolilo", 2.3],
  ["ITS Sukolilo", "Bandara Juanda", 12.6],
  ["Kebun Binatang (KBS)", "Royal Plaza", 1.9],
  ["Kebun Binatang (KBS)", "Bundaran Waru", 5.7],
  ["Royal Plaza", "Bundaran Waru", 4.5],
  ["Royal Plaza", "Bandara Juanda", 10.8],
  ["Bundaran Waru", "Bandara Juanda", 8.4],
];

const KE_RAD = (d) => (d * Math.PI) / 180;
const BULAT = (n) => Math.round(n * 10) / 10;

// Menghitung jarak garis lurus antar dua koordinat (km) untuk penyambungan titik baru.
function hitungJarakKm(a, b) {
  const R = 6371;
  const dLat = KE_RAD(b.lat - a.lat);
  const dLng = KE_RAD(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(KE_RAD(a.lat)) * Math.cos(KE_RAD(b.lat)) * Math.sin(dLng / 2) ** 2;
  return BULAT(2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s)));
}

// Menambah simpul ke graf (beserta proyeksi x, y SVG jika ditambahkan dari peta/pencarian).
function tambahSimpul(graf, titik) {
  if (graf.nodes.has(titik.nama)) return graf.nodes.get(titik.nama);
  const x = typeof titik.x === "number" ? titik.x : Math.round(((titik.lng - 112.66) / 0.15) * 600 + 80);
  const y = typeof titik.y === "number" ? titik.y : Math.round(((-7.19 - titik.lat) / 0.21) * 390 + 55);
  const simpul = {
    nama: titik.nama,
    lat: titik.lat,
    lng: titik.lng,
    x: Math.max(55, Math.min(705, x)),
    y: Math.max(45, Math.min(455, y)),
    pos: titik.pos || "bottom",
  };
  graf.nodes.set(titik.nama, simpul);
  if (!graf.adj.has(titik.nama)) graf.adj.set(titik.nama, []);
  return simpul;
}

// Menambah sisi dua arah (undirected weighted edge) tanpa duplikasi.
function tambahSisi(graf, dari, ke, jarakKm) {
  if (!graf.adj.has(dari) || !graf.adj.has(ke) || dari === ke) return;
  const cekDanPush = (a, b) => {
    const daftar = graf.adj.get(a);
    if (!daftar.some((e) => e.ke === b)) daftar.push({ ke: b, jarakKm });
  };
  cekDanPush(dari, ke);
  cekDanPush(ke, dari);
}

// Membangun graf jalan Surabaya awal berisi 12 simpul dan 22 ruas berbobot.
function buatGrafAwal() {
  const graf = { nodes: new Map(), adj: new Map() };
  SIMPUL_AWAL.forEach((s) => tambahSimpul(graf, s));
  SISI_AWAL.forEach(([a, b, km]) => tambahSisi(graf, a, b, km));
  return graf;
}

// Menyambungkan titik baru (hasil klik peta atau pencarian) ke 2 simpul graf terdekat.
function sambungTitikBaru(graf, titik) {
  if (graf.nodes.has(titik.nama)) return graf.nodes.get(titik.nama);
  const kandidat = Array.from(graf.nodes.values())
    .map((s) => ({ simpul: s, km: Math.max(0.4, BULAT(hitungJarakKm(titik, s) * 1.18)) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, 2);

  const baru = tambahSimpul(graf, titik);
  kandidat.forEach((k) => tambahSisi(graf, baru.nama, k.simpul.nama, k.km));
  return baru;
}

// Mengembalikan daftar sisi unik agar mudah digambar sebagai garis SVG / GeoJSON.
function daftarSisiUnik(graf) {
  const hasil = [];
  const sudah = new Set();
  for (const [dari, tetangga] of graf.adj.entries()) {
    for (const edge of tetangga) {
      const kunci = [dari, edge.ke].sort().join("|");
      if (!sudah.has(kunci)) {
        sudah.add(kunci);
        hasil.push({ dari, ke: edge.ke, jarakKm: edge.jarakKm });
      }
    }
  }
  return hasil;
}

// Algoritma Dijkstra: mencari jalur terpendek dari `asal` ke `tujuan` + rekaman tiap langkah.
function dijkstra(graf, asal, tujuan) {
  const dist = new Map();
  const parent = new Map();
  const visited = new Set();
  const semuaNama = Array.from(graf.nodes.keys());

  semuaNama.forEach((n) => {
    dist.set(n, Infinity);
    parent.set(n, null);
  });
  if (!dist.has(asal)) {
    return { ditemukan: false, jalur: [], ruas: [], totalKm: Infinity, dist, parent, langkah: [] };
  }
  dist.set(asal, 0);

  const langkah = [];
  const rekam = (pesan, aktif, tetangga, aksi) => {
    langkah.push({
      pesan,
      aktif,
      tetangga,
      aksi,
      visited: new Set(visited),
      dist: new Map(dist),
      parent: new Map(parent),
    });
  };

  rekam(`Inisialisasi: jarak ke ${asal} = 0 km, simpul lain = tak hingga.`, asal, null, "init");

  while (visited.size < semuaNama.length) {
    let u = null;
    let minD = Infinity;
    for (const n of semuaNama) {
      if (!visited.has(n) && dist.get(n) < minD) {
        minD = dist.get(n);
        u = n;
      }
    }
    if (!u || minD === Infinity) break;

    visited.add(u);
    rekam(`Pilih simpul belum terkunci terdekat: ${u} (${BULAT(minD)} km).`, u, null, "visit");

    if (tujuan && u === tujuan) {
      rekam(`Tujuan ${tujuan} tercapai dengan jarak minimum ${BULAT(minD)} km.`, u, null, "done");
      break;
    }

    for (const edge of graf.adj.get(u) || []) {
      if (visited.has(edge.ke)) continue;
      const kandidat = BULAT(dist.get(u) + edge.jarakKm);
      const lama = dist.get(edge.ke);
      if (kandidat < lama) {
        dist.set(edge.ke, kandidat);
        parent.set(edge.ke, u);
        rekam(
          `Relaksasi ${u} -> ${edge.ke}: ${BULAT(dist.get(u))} + ${edge.jarakKm} = ${kandidat} km (diperbarui).`,
          u,
          edge.ke,
          "relax"
        );
      } else {
        rekam(
          `Cek ${u} -> ${edge.ke}: ${kandidat} km >= ${BULAT(lama)} km (tetap).`,
          u,
          edge.ke,
          "skip"
        );
      }
    }
  }

  const jalur = [];
  const ruas = [];
  const jarakAkhir = dist.get(tujuan);
  if (tujuan && Number.isFinite(jarakAkhir)) {
    let cur = tujuan;
    while (cur) {
      jalur.unshift(cur);
      cur = parent.get(cur);
    }
    for (let i = 0; i < jalur.length - 1; i++) {
      const a = jalur[i];
      const b = jalur[i + 1];
      const e = (graf.adj.get(a) || []).find((x) => x.ke === b);
      ruas.push({ dari: a, ke: b, jarakKm: e ? e.jarakKm : 0 });
    }
  }

  return {
    ditemukan: Boolean(tujuan && jalur.length > 0 && jalur[0] === asal),
    jalur,
    ruas,
    totalKm: Number.isFinite(jarakAkhir) ? BULAT(jarakAkhir) : Infinity,
    dist,
    parent,
    langkah,
  };
}

// Menghitung kedalaman (level) setiap simpul dari akar agar Tree mudah digambar bertingkat.
function hitungLevelTree(root, edges, semuaNama) {
  const anak = new Map();
  semuaNama.forEach((n) => anak.set(n, []));
  edges.forEach((e) => anak.get(e.dari)?.push(e.ke));

  const levels = new Map();
  const queue = [{ nama: root, depth: 0 }];
  levels.set(root, 0);
  while (queue.length > 0) {
    const { nama, depth } = queue.shift();
    for (const child of anak.get(nama) || []) {
      if (!levels.has(child)) {
        levels.set(child, depth + 1);
        queue.push({ nama: child, depth: depth + 1 });
      }
    }
  }
  return levels;
}

// Shortest-Path Tree (SPT) menggunakan hasil parent[] Dijkstra dari titik akar.
function buatTreeSPT(graf, root) {
  const res = dijkstra(graf, root, null);
  const edges = [];
  let totalKm = 0;

  for (const [node, par] of res.parent.entries()) {
    if (!par) continue;
    const e = (graf.adj.get(par) || []).find((x) => x.ke === node);
    const jarakKm = e ? e.jarakKm : 0;
    edges.push({ dari: par, ke: node, jarakKm });
    totalKm = BULAT(totalKm + jarakKm);
  }

  return {
    jenis: "SPT",
    root,
    edges,
    levels: hitungLevelTree(root, edges, Array.from(graf.nodes.keys())),
    totalKm,
  };
}

// Minimum Spanning Tree (MST) dengan algoritma Prim dari titik akar.
function buatTreeMST(graf, root) {
  const semuaNama = Array.from(graf.nodes.keys());
  const inTree = new Set([root]);
  const edges = [];
  let totalKm = 0;

  while (inTree.size < semuaNama.length) {
    let best = null;
    for (const u of inTree) {
      for (const e of graf.adj.get(u) || []) {
        if (inTree.has(e.ke)) continue;
        if (!best || e.jarakKm < best.jarakKm) {
          best = { dari: u, ke: e.ke, jarakKm: e.jarakKm };
        }
      }
    }
    if (!best) break;
    inTree.add(best.ke);
    edges.push(best);
    totalKm = BULAT(totalKm + best.jarakKm);
  }

  return {
    jenis: "MST",
    root,
    edges,
    levels: hitungLevelTree(root, edges, semuaNama),
    totalKm,
  };
}

// Cara 1: Sesuai Urutan — mengunjungi titik sesuai urutan pengguna lewat jalur terpendek graf.
function ruteSesuaiUrutan(graf, awal, daftarTujuan) {
  const urutan = [awal, ...daftarTujuan];
  const ruas = [];
  const jalurLengkap = [awal.nama];
  let totalKm = 0;

  for (let i = 0; i < urutan.length - 1; i++) {
    const a = urutan[i];
    const b = urutan[i + 1];
    const sp = dijkstra(graf, a.nama, b.nama);
    if (sp.ditemukan) {
      ruas.push({ dari: a, ke: b, lewat: sp.jalur, jarakKm: sp.totalKm });
      jalurLengkap.push(...sp.jalur.slice(1));
      totalKm = BULAT(totalKm + sp.totalKm);
    }
  }

  const koordinat = jalurLengkap
    .map((nama) => graf.nodes.get(nama))
    .filter(Boolean)
    .map((s) => [s.lng, s.lat]);

  return { mode: "urutan", urutan, jalurLengkap, koordinat, ruas, totalKm };
}

// Cara 2: Otomatis (Greedy) — selalu memilih tujuan belum dikunjungi dengan jarak graf terpendek.
function ruteOtomatisGreedy(graf, awal, daftarTujuan) {
  const sisa = [...daftarTujuan];
  const urutan = [awal];
  const ruas = [];
  const jalurLengkap = [awal.nama];
  let posisi = awal;
  let totalKm = 0;

  while (sisa.length > 0) {
    let idxBest = 0;
    let spBest = dijkstra(graf, posisi.nama, sisa[0].nama);

    for (let i = 1; i < sisa.length; i++) {
      const spCek = dijkstra(graf, posisi.nama, sisa[i].nama);
      if (spCek.totalKm < spBest.totalKm) {
        spBest = spCek;
        idxBest = i;
      }
    }

    const berikutnya = sisa.splice(idxBest, 1)[0];
    if (spBest.ditemukan) {
      ruas.push({ dari: posisi, ke: berikutnya, lewat: spBest.jalur, jarakKm: spBest.totalKm });
      jalurLengkap.push(...spBest.jalur.slice(1));
      totalKm = BULAT(totalKm + spBest.totalKm);
    }
    urutan.push(berikutnya);
    posisi = berikutnya;
  }

  const koordinat = jalurLengkap
    .map((nama) => graf.nodes.get(nama))
    .filter(Boolean)
    .map((s) => [s.lng, s.lat]);

  return { mode: "greedy", urutan, jalurLengkap, koordinat, ruas, totalKm };
}

window.Routing = {
  SIMPUL_AWAL,
  SISI_AWAL,
  buatGrafAwal,
  tambahSimpul,
  tambahSisi,
  sambungTitikBaru,
  daftarSisiUnik,
  hitungJarakKm,
  dijkstra,
  buatTreeSPT,
  buatTreeMST,
  ruteSesuaiUrutan,
  ruteOtomatisGreedy,
};
