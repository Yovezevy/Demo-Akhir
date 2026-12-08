/**
 * ============================================================================
 * routing.js — Logika Perhitungan Jarak & Algoritma Rute Multi-Tujuan
 * ============================================================================
 * Berisi 3 fungsi sederhana agar mudah dijelaskan saat demo:
 *   1. hitungJarakKm(a, b)           : Hitung jarak antar 2 koordinat GPS (km)
 *   2. ruteSesuaiUrutan(awal, tujuan): Cara 1 — kunjungi sesuai daftar urutan input
 *   3. ruteOtomatisGreedy(awal, tujuan): Cara 2 — Greedy, selalu pilih titik terdekat dulu
 */

window.Routing = (() => {
  /** 1. Menghitung jarak antara 2 titik koordinat (Formula Haversine) */
  function hitungJarakKm(titikA, titikB) {
    const rad = (derajat) => (derajat * Math.PI) / 180;
    const dLat = rad(titikB.lat - titikA.lat);
    const dLng = rad(titikB.lng - titikA.lng);

    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(titikA.lat)) * Math.cos(rad(titikB.lat)) * Math.sin(dLng / 2) ** 2;

    return Number((6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))).toFixed(2));
  }

  /** 2. Cara 1: SESUAI URUTAN — titik tujuan dikunjungi sesuai urutan input pengguna */
  function ruteSesuaiUrutan(awal, daftarTujuan) {
    if (!awal || !daftarTujuan.length) return { mode: "urutan", urutan: [], ruas: [], totalKm: 0 };

    const urutan = [awal, ...daftarTujuan];
    const ruas = [];
    let totalKm = 0;

    for (let i = 0; i < urutan.length - 1; i++) {
      const dari = urutan[i];
      const ke = urutan[i + 1];
      const jarakKm = hitungJarakKm(dari, ke);
      ruas.push({ dari, ke, jarakKm });
      totalKm += jarakKm;
    }

    return { mode: "urutan", urutan, ruas, totalKm: Number(totalKm.toFixed(2)) };
  }

  /** 3. Cara 2: OTOMATIS (GREEDY) — abaikan urutan input, selalu pilih titik terdekat dulu */
  function ruteOtomatisGreedy(awal, daftarTujuan) {
    if (!awal || !daftarTujuan.length) return { mode: "greedy", urutan: [], ruas: [], totalKm: 0 };

    const sisa = [...daftarTujuan];
    const urutan = [awal];
    const ruas = [];
    let posisiSekarang = awal;
    let totalKm = 0;

    while (sisa.length > 0) {
      // Cari indeks titik tujuan terdekat dari posisi sekarang
      let idxTerdekat = 0;
      let jarakMin = hitungJarakKm(posisiSekarang, sisa[0]);

      for (let i = 1; i < sisa.length; i++) {
        const jarak = hitungJarakKm(posisiSekarang, sisa[i]);
        if (jarak < jarakMin) {
          jarakMin = jarak;
          idxTerdekat = i;
        }
      }

      const tujuanTerpilih = sisa.splice(idxTerdekat, 1)[0];
      ruas.push({ dari: posisiSekarang, ke: tujuanTerpilih, jarakKm: jarakMin });
      urutan.push(tujuanTerpilih);
      totalKm += jarakMin;
      posisiSekarang = tujuanTerpilih;
    }

    return { mode: "greedy", urutan, ruas, totalKm: Number(totalKm.toFixed(2)) };
  }

  return { hitungJarakKm, ruteSesuaiUrutan, ruteOtomatisGreedy };
})();
