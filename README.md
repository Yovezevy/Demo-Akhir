# SuroboyoRoute — Aplikasi Navigasi Multi-Tujuan Surabaya

Aplikasi web navigasi **multi-tujuan** (mirip fitur *multi-stop* pada **Grab / Gojek**) untuk wilayah Kota Surabaya. Pengguna dapat menentukan **1 Titik Awal** dan **lebih dari 1 Titik Tujuan** langsung di peta asli, peta skematik, atau tampilan **Visual 3D**, lalu memilih bagaimana rute dijalankan: **Sesuai Urutan** atau **Otomatis (Greedy Algorithm)**.

---

## Fitur Wajib yang Dipenuhi

1. **Pemilihan 1 Titik Awal & Banyak Titik Tujuan di Peta**
   - Klik langsung marker lokasi mana pun di peta untuk menambahkannya ke **Daftar Titik Tujuan**.
   - Klik area bebas di **Peta Asli (Leaflet + Esri ArcGIS)** akan otomatis membuat titik koordinat baru (`Pin Peta #N`) dan menyambungkannya ke 2 ruas jalan terdekat lewat `connectCustomPoint()`.
   - Pengguna dapat menambah, menghapus, serta menukar urutan tujuan naik/turun kapan saja.
2. **Dua Cara Menjalankan Rute Multi-Tujuan**
   - **Cara 1 — Sesuai Urutan (`solveSequentialMultiStop`)**: Titik tujuan dikunjungi satu per satu persis sesuai urutan yang dimasukkan pengguna (`Awal -> Tujuan 1 -> Tujuan 2 -> ...`).
   - **Cara 2 — Otomatis / Greedy Algorithm (`solveGreedyMultiStop`)**: Urutan input pengguna diabaikan. Dari posisi saat ini, aplikasi selalu mencari tujuan yang jarak jalannya paling dekat lebih dulu (*Nearest Neighbor*), berpindah ke titik tersebut, dan mengulanginya hingga semua tujuan terkunjungi.
3. **Output Lengkap untuk Kedua Cara**
   - **Garis rute di peta** beserta badge angka urutan kunjungan (`A` untuk Titik Awal, `1, 2, 3...` untuk urutan kunjungan).
   - **Urutan kunjungan titik tujuan** (dilengkapi log keputusan Greedy & perbandingan total kilometer kedua metode).
   - **Jarak tiap ruas jalan dan jarak total** yang dihitung per etape dan dijumlahkan secara transparan.

---

## Fitur Kreasi & Simulasi Video Interaktif

- **Visual 3D Kota Surabaya (`Visual 3D`)**: Kanvas HTML5 `<canvas id="surabaya3dCanvas">` dengan proyeksi perspektif 3D murni (*yaw/pitch orbit*, zoom scroll, pilar 3D per lokasi, jalur rute melayang, dan kendaraan animasi 3D yang bergerak sepanjang etape).
- **Halaman Penjelasan & Simulasi Video Interaktif (`#penjelasan`)**: Menyediakan pemutar simulasi video interaktif berbasis kanvas (`#simVideoCanvas`) dengan tombol **Putar/Jeda**, **Ulang**, **Timeline Scrubber**, kontrol kecepatan (`0.5x`, `1x`, `2x`), dan narasi langsung yang mempertandingkan pergerakan **Sesuai Urutan** (kiri) vs **Otomatis Greedy** (kanan) secara *real-time*.

---

## Alur Logika Kedua Metode (`Mermaid Flowchart`)

```mermaid
flowchart TD
    Start["Mulai: 1 Titik Awal (A) & Daftar Tujuan D"] --> Mode{"Pilih Cara Menjalankan"}
    Mode -->|"1. Sesuai Urutan"| Seq["Ambil D[0], D[1], ..., D[n] sesuai daftar input"]
    Seq --> SegSeq["Hitung jalur terpendek tiap etape via Dijkstra / A*"]
    SegSeq --> Out["Tampilkan Garis Rute, Urutan Kunjungan, Jarak Tiap Ruas & Total"]

    Mode -->|"2. Otomatis (Greedy)"| Init["pos = Titik Awal (A), sisa = semua tujuan"]
    Init --> Check{"Masih ada sisa?"}
    Check -->|"Ya"| Eval["Hitung jarak jalan dari pos ke tiap kandidat di sisa"]
    Eval --> Pick["Pilih kandidat dengan total jarak terpendek lebih dulu"]
    Pick --> Move["Catat ke rute, hapus dari sisa, pos = tujuan terpilih"]
    Move --> Check
    Check -->|"Tidak"| Out
```

---

## Contoh Studi Kasus Nyata di Aplikasi

Misalkan pengguna berangkat dari **Tunjungan** dengan 3 tujuan yang dimasukkan berurutan:
1. `Bandara Juanda`
2. `Stasiun Gubeng`
3. `ITS Sukolilo`

| Metode | Urutan Kunjungan Aktual | Rincian Jarak per Etape | Jarak Total |
| :--- | :--- | :--- | :--- |
| **1. Sesuai Urutan** | `Tunjungan` → `Bandara Juanda` → `Stasiun Gubeng` → `ITS Sukolilo` | `18.6 km` + `18.4 km` + `5.9 km` | **42.9 km** |
| **2. Otomatis (Greedy)** | `Tunjungan` → `Stasiun Gubeng` → `ITS Sukolilo` → `Bandara Juanda` | `2.1 km` + `5.9 km` + `14.6 km` | **22.6 km** |

Dengan **Greedy Algorithm**, rute menjadi **20.3 km lebih pendek** karena aplikasi mengunjungi `Stasiun Gubeng` (`2.1 km` dari Tunjungan) dan `ITS Sukolilo` (`5.9 km`) terlebih dahulu sebelum menuju ke selatan ke `Bandara Juanda` (`14.6 km` via MERR–Rungkut).

---

## Penjelasan Struktur File & Fungsi Kode

| File | Peran Utama | Simbol / Fungsi Penting |
| :--- | :--- | :--- |
| `data.js` | Data jalan Kota Surabaya | `NODES` (16 lokasi GPS), `ROUTES` (31 koridor & tarif tol), `createDefaultGraph()` |
| `algorithms.js` | Mesin graf & algoritma rute | `RouteGraph`, `dijkstra()`, `aStar()`, `bellmanFord()`, `connectCustomPoint()`, `solveSequentialMultiStop()`, `solveGreedyMultiStop()` |
| `index.html` | Struktur 4 halaman SPA & ikon SVG | `#view-home`, `#view-rute`, `#view-penjelasan`, `#view-direktori`, `#simVideoCanvas`, `#surabaya3dCanvas` |
| `styles.css` | Tata letak, tema terang/gelap & responsif | Variabel `light-dark()`, aturan `.dest-stop-item`, `.heavy-canvas-block`, serta dukungan `@supports not` |
| `app.js` | Pengendali UI, Peta, 3D & Simulasi Video | `moveDestination()`, `calculateAndRender()`, `initLeafletMap()`, `renderSvgMap()`, `draw3dScene()`, `drawVideoFrame()` |

---

## Cara Menjalankan di Lokal

Karena seluruh kode berjalan 100% di sisi browser (*HTML, CSS, Vanilla JS*), cukup buka file `index.html` atau jalankan server statis:

```bash
py -m http.server 8000
```

Kemudian buka `http://localhost:8000/` melalui browser modern (Chrome/Edge/Firefox).
