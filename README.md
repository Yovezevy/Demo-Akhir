# SuroboyoRoute — Aplikasi Navigasi Multi-Tujuan 3D Surabaya

Aplikasi web navigasi **multi-tujuan** (*multi-stop*, mirip **Grab / Gojek**) untuk Kota Surabaya. Pengguna memilih **1 Titik Awal** dan **lebih dari 1 Titik Tujuan** langsung di peta asli, lalu memilih cara menjalankan rute: **Sesuai Urutan** atau **Otomatis (Greedy Algorithm)**, lengkap dengan tampilan **Visual 3D WebGL** dan **Simulasi Video Interaktif**.

---

## Ketentuan & Fitur Utama

1. **Multi-Tujuan di Peta (`1` Awal + Banyak Tujuan)**
   - Klik penanda lokasi di peta atau klik area mana pun di peta untuk menambahkan titik tujuan baru (`connectCustomPoint()` otomatis menyambungkan pin bebas ke 2 ruas jalan terdekat).
   - Urutan daftar tujuan dapat dinaikkan, diturunkan, atau dihapus kapan saja.
2. **Dua Cara Menjalankan Rute**
   - **Cara 1 — Sesuai Urutan (`solveSequentialMultiStop`)**: Tujuan dikunjungi persis mengikuti urutan yang dimasukkan pengguna (`Awal -> Tujuan 1 -> Tujuan 2 -> ...`).
   - **Cara 2 — Otomatis / Greedy Algorithm (`solveGreedyMultiStop`)**: Urutan input diabaikan. Dari posisi saat ini, sistem mencari titik tujuan terdekat lebih dulu lewat Dijkstra, bergerak ke titik itu, lalu mengulanginya hingga semua tujuan terkunjungi.
3. **Output untuk Kedua Cara**
   - **Garis rute di peta** + badge urutan (`A`, `1`, `2`, `3...`).
   - **Urutan kunjungan** beserta log langkah keputusan Greedy & perbandingan kilometer.
   - **Jarak tiap ruas jalan dan jarak total** per etape.
4. **Fitur Kreasi — Visual 3D Kota Surabaya (MapLibre GL JS)**
   - Menggunakan peta 3D WebGL (`pitch: 58°`) dengan tile nyata Esri (*Jalan* & *Satelit*), gedung 3D (`fill-extrusion`), garis rute bercahaya, kendaraan animasi, dan tombol **Putar 360°**.
5. **Simulasi Video Interaktif (`#penjelasan`)**
   - Pemutar animasi layar terbelah yang mempertandingkan pergerakan **Sesuai Urutan** (kiri) vs **Otomatis Greedy** (kanan) lengkap dengan tombol **Putar/Jeda**, **Ulang**, **Timeline Scrubber**, pengatur kecepatan, dan teks narasi.

---

## Diagram Alur (Mermaid Flowchart)

```mermaid
flowchart TD
    Start["Mulai: 1 Titik Awal (A) & Daftar Tujuan D"] --> Mode{"Pilih Cara Menjalankan"}
    Mode -->|"1. Sesuai Urutan"| Seq["Ambil D[0], D[1], ..., D[n] berurutan"]
    Seq --> Dijk1["Hitung jalur terpendek tiap etape via dijkstra()"]
    Dijk1 --> Out["Tampilkan Garis Rute, Urutan Kunjungan, Jarak Tiap Ruas & Total"]

    Mode -->|"2. Otomatis (Greedy)"| Init["pos = Titik Awal (A), sisa = semua tujuan"]
    Init --> Check{"Masih ada sisa?"}
    Check -->|"Ya"| Eval["Hitung dijkstra() dari pos ke tiap kandidat di sisa"]
    Eval --> Pick["Pilih kandidat dengan jarak terdekat dulu"]
    Pick --> Move["Catat ke rute, hapus dari sisa, pos = tujuan terpilih"]
    Move --> Check
    Check -->|"Tidak"| Out
```

---

## Contoh Studi Kasus (Tunjungan -> Juanda, Gubeng, ITS)

| Metode | Urutan Kunjungan | Jarak per Etape | Jarak Total |
| :--- | :--- | :--- | :--- |
| **1. Sesuai Urutan** | `Tunjungan` → `Bandara Juanda` → `Stasiun Gubeng` → `ITS Sukolilo` | `18.6 km` + `18.4 km` + `5.9 km` | **42.9 km** |
| **2. Otomatis (Greedy)** | `Tunjungan` → `Stasiun Gubeng` → `ITS Sukolilo` → `Bandara Juanda` | `2.1 km` + `5.9 km` + `14.6 km` | **22.6 km** |

**Otomatis (Greedy)** menghemat **20.3 km** karena menyinggahi titik terdekat (`Stasiun Gubeng` dan `ITS Sukolilo`) lebih dahulu sebelum ke selatan menuju `Bandara Juanda`.

---

## Struktur Kode (Ringkas & Siap Demo)

| File | Isi & Tugas | Fungsi / Simbol Utama |
| :--- | :--- | :--- |
| `data.js` | Data jalan Surabaya | `NODES` (16 titik), `ROUTES` (31 ruas), `createDefaultGraph()` |
| `algorithms.js` | Graf & algoritma rute | `RouteGraph`, `connectCustomPoint()`, `dijkstra()`, `solveSequentialMultiStop()`, `solveGreedyMultiStop()` |
| `index.html` | 3 halaman SPA & ikon SVG | `#view-home`, `#view-rute`, `#view-penjelasan`, `#surabayaMap3d`, `#simVideoCanvas` |
| `styles.css` | Warna tema, marker 3D & responsif | `.stop-pill-marker`, `.node-dot-marker`, `.dest-stop-item` |
| `app.js` | Pengendali peta 2D/3D & simulasi | `moveDestination()`, `calculateAndRender()`, `initMap()`, `buildCity3dGeoJSON()`, `drawVideoFrame()` |

---

## Cara Menjalankan

```bash
py -m http.server 8000
```
Lalu buka `http://localhost:8000/` di browser.
