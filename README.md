# SuroboyoRoute — Navigasi Multi-Tujuan 3D, Graf Jalan Surabaya, Tree & Dijkstra

**SuroboyoRoute** adalah aplikasi web navigasi **multi-tujuan** (*multi-stop routing*, mirip fitur multi-tujuan pada **Grab / Gojek**) untuk wilayah Kota Surabaya, sekaligus media visualisasi struktur data **Graph**, **Tree** (*Shortest-Path Tree* & *Minimum Spanning Tree*), dan **Algoritma Dijkstra**. Proyek ini dikemas dalam **4 file kode inti** (`routing.js`, `index.html`, `styles.css`, `app.js`) sehingga mudah dipelajari dan dipresentasikan saat demo.

---

## Pratinjau Aplikasi & Simulasi

### 1. Tab Simulasi Navigasi (Peta Posisi Tetap, Klik Simpul & Kurir Interaktif)
Pada mode **Posisi Tetap** (`#btnKunciPeta`), seluruh **12 simpul lokasi Surabaya** (`.map-node-wrap`) dan **22 angka bobot jarak ruas jalan** (`.map-weight-pill`) tampil sekaligus di atas peta 2D datar yang kameranya terkunci agar mudah didemokan dan dibaca sekilas. Pengguna cukup mengklik lingkaran simpul langsung di peta untuk menetapkan **Titik Awal (`A`)** atau memilih/membatalkan **Titik Tujuan (`1, 2, 3, ...`)**, dilengkapi garis rute berwarna unik per ruas (`WARNA_RUAS`), daftar simpul yang dilewati (`Lewat: ...`), toggle **Visual 3D**, serta kontrol simulasi kurir (`#btnSimPlay`, `#simSlider`).

![Tampilan Aplikasi Navigasi Multi-Tujuan 3D SuroboyoRoute](docs/preview-aplikasi.png)

### 2. Tab Graph, Tree, dan Simulasi Dijkstra Langkah demi Langkah
Selain peta 3D, pengguna dapat mengeksplorasi struktur data graf yang sama melalui 3 tab interaktif: **Graph** (12 simpul & 22 ruas berbobot + klik simpul untuk melihat *Adjacency List*), **Tree** (hierarki *Shortest-Path Tree* & *Minimum Spanning Tree Prim*), serta **Dijkstra** (simulasi langkah demi langkah lengkap dengan pembaruan tabel `dist[]` dan `parent[]`).

![Diagram Graf Kota Surabaya pada Tab Graph](docs/preview-graf.png)

### 3. Simulasi Perbandingan: `Sesuai Urutan` vs `Otomatis (Greedy)`

![Simulasi Perbandingan Sesuai Urutan vs Otomatis Greedy](docs/simulasi-demo.gif)

### 4. Video Demo Lengkap Aplikasi
- [Tonton / Unduh Video Demo Aplikasi (MP4)](docs/demo-aplikasi.mp4)
- Tautan langsung (raw): https://github.com/Yovezevy/Demo-Akhir/raw/main/docs/demo-aplikasi.mp4

---

## Pemenuhan Ketentuan & Fitur Utama

| Aspek / Modul | Implementasi pada SuroboyoRoute |
| :--- | :--- |
| **Multi-Tujuan (`1` Awal + `>1` Tujuan)** | Menetapkan **1 Titik Awal (`A`)** melalui `#btnPilihAwal`, lalu mengklik langsung salah satu dari **12 lingkaran simpul tetap** di peta (`.map-node-wrap`) atau mencari lewat `#inputCari` untuk memilih maupun membatalkan **Titik Tujuan**. |
| **Mode Posisi Tetap (`#btnKunciPeta`)** | Mengunci *pan*, *zoom*, dan rotasi kamera peta (`terapkanKunciPeta()`) agar ke-12 simpul dan 22 bobot jarak tetap stabil di layar; tombol **Posisi Tetap** dapat dibuka sewaktu-waktu bila ingin menggeser peta atau memiringkan ke **Visual 3D**. |
| **Cara 1 — Sesuai Urutan** | `ruteSesuaiUrutan()` mengunjungi titik persis sesuai urutan daftar pengguna (`A -> 1 -> 2 -> 3 ...`), dan jarak tiap ruasnya dihitung lewat `dijkstra()`. |
| **Cara 2 — Otomatis (Greedy Algorithm)** | `ruteOtomatisGreedy()` mengabaikan urutan input pengguna: dari posisi saat ini, aplikasi selalu mencari tujuan belum dikunjungi yang memiliki total jarak `dijkstra()` terpendek terlebih dulu hingga seluruh tujuan selesai. |
| **Tab Graph** | Menampilkan diagram SVG **Undirected Weighted Graph** (`12` simpul awal & `22` ruas jalan Surabaya dalam `km`), menyorot jalur aktif, serta menampilkan *Adjacency List* saat simpul diklik. |
| **Tab Tree (SPT & MST)** | Menurunkan struktur pohon tanpa siklus (`N` simpul, `N-1` sisi) dari akar terpilih (*Root*): **`buatTreeSPT()`** (*Shortest-Path Tree* dari Dijkstra) dan **`buatTreeMST()`** (*Minimum Spanning Tree* dengan algoritma Prim). |
| **Tab Dijkstra (Step-by-Step)** | Memvisualisasikan proses algoritma `dijkstra()` langkah demi langkah (`Putar`, `Langkah`, `Ulang`): pemilihan simpul belum terkunci terdekat, relaksasi sisi tetangga, pembaruan tabel `dist[]` & `parent[]`, hingga jalur akhir terpendek. |
| **Kreasi Visual 3D & Simulasi Peta** | Menggunakan **MapLibre GL JS v4.7.1 (WebGL 3D)** di atas basemap Esri *World Street Map*, jaringan koridor graf Surabaya, pilar gedung 3D (`fill-extrusion`), kontrol **Putar 360°**, dan animasi kurir di peta. |

---

## Alur Algoritma & Struktur Data

```mermaid
flowchart TD
    Graf["Graf Jalan Surabaya: 12 Simpul & 22 Sisi Berbobot (buatGrafAwal)"] --> Djk["dijkstra(graf, asal, tujuan) -> jalur, totalKm, langkah[]"]

    Djk --> Tab1["Tab 1: Simulasi Navigasi"]
    Djk --> Tab2["Tab 2: Diagram Graph & Adjacency List"]
    Djk --> Tab3["Tab 3: Tree — buatTreeSPT() & buatTreeMST()"]
    Djk --> Tab4["Tab 4: Simulasi Langkah Dijkstra (dist[] & parent[])"]

    Tab1 --> Urutan["1. Sesuai Urutan — ruteSesuaiUrutan()"]
    Tab1 --> Greedy["2. Otomatis (Greedy) — ruteOtomatisGreedy()"]
```

### Studi Kasus Default (`Tunjungan Plaza` -> `Bandara Juanda`, `ITS Sukolilo`, `Pakuwon Mall`)

| Cara Menjalankan | Urutan Kunjungan | Rincian & Lintasan Simpul (`Lewat`) | Total Jarak |
| :--- | :--- | :--- | :---: |
| **1. Sesuai Urutan** | `A. Tunjungan Plaza` -> `1. Bandara Juanda` -> `2. ITS Sukolilo` -> `3. Pakuwon Mall` | Melewati jalur terpendek tiap pasang berurutan lewat Dijkstra (`16.8 km` + `12.6 km` + `16.0 km`) | **45.4 km** |
| **2. Otomatis (Greedy)** | `A. Tunjungan Plaza` -> `1. Pakuwon Mall` -> `2. ITS Sukolilo` -> `3. Bandara Juanda` | Selalu memilih titik belum dikunjungi terdekat terlebih dahulu (`7.9 km` + `16.0 km` + `12.6 km`) | **36.5 km** |

> Dengan strategi **Otomatis (Greedy)** yang mengambil rute ke `Pakuwon Mall` lebih dulu sebelum ke timur dan selatan, jarak perjalanan **hemat 8.9 km**.

---

## Bedah Struktur Kode (4 File Utama)

| File | Ukuran | Fungsi & Isi Utama |
| :--- | :---: | :--- |
| [routing.js](routing.js) | **383 baris** | `SIMPUL_AWAL` (`12` simpul), `SISI_AWAL` (`22` sisi), `buatGrafAwal()`, `dijkstra()` (beserta rekaman `langkah[]`), `buatTreeSPT()`, `buatTreeMST()`, `ruteSesuaiUrutan()`, dan `ruteOtomatisGreedy()`. |
| [index.html](index.html) | **352 baris** | Header navigasi 4 tab aksesibel (`focusgroup="tablist nomemory"`, `aria-selected`, `role="tabpanel"`), kontrol **Posisi Tetap** (`#btnKunciPeta`), legenda peta (`.map-legend`), serta panel **Graph**, **Tree**, dan **Dijkstra**. |
| [styles.css](styles.css) | **301 baris** | Palet `#F6F0D7` (krem), `#C5D89D` (sage), `#9CAB84` (olive), `#89986D`, dukungan `light-dark()`, gaya simpul tetap peta (`.map-node-wrap`, `.map-weight-pill`), tabel `dist[]`, dan diagram SVG. |
| [app.js](app.js) | **968 baris** | Kontrol tab, MapLibre 2D/3D **Posisi Tetap** (`BATAS_SURABAYA`, `terapkanKunciPeta()`, `gambarBobotSisiPeta()`, `pilihSimpulTetap()`, rute multi-warna `WARNA_RUAS`), pencarian 12 simpul tetap, simulasi kurir, serta renderer `#svgGraph`, `#svgTree`, dan `#svgDijkstra`. |

---

## Cara Menjalankan & Panduan Demo Presentasi

Jalankan server HTTP statis di direktori proyek:

```bash
py -m http.server 8000
```

Buka **`http://localhost:8000/`** di browser modern (Chrome / Edge / Firefox).

### Alur Demo Singkat:
1. **Tab Simulasi Navigasi**: Tunjukkan perbandingan default **Sesuai Urutan (`45.4 km`)** vs **Otomatis Greedy (`36.5 km`, hemat `8.9 km`)**, lihat jalur `Lewat: ...` di sidebar, nyalakan **Simulasi** untuk menggerakkan kurir di atas peta 3D, serta uji pencarian lokasi `#inputCari`.
2. **Tab Graph**: Jelaskan representasi **12 simpul & 22 ruas jalan** kota Surabaya, klik salah satu simpul seperti `Stasiun Gubeng` untuk membedah *Adjacency List*-nya di panel kiri.
3. **Tab Tree**: Bandingkan **Shortest-Path Tree (`49.7 km`)** vs **Minimum Spanning Tree (`42.8 km`)** dari akar `Tunjungan Plaza` dan lihat susunan hierarki levelnya.
4. **Tab Dijkstra**: Jalankan animasi **Putar** / **Langkah** untuk menunjukkan cara algoritma Dijkstra mengunci simpul minimum dan memperbarui tabel `dist[]` serta `parent[]` hingga menemukan jalur `Tunjungan Plaza -> Kebun Binatang (KBS) -> Royal Plaza -> Bandara Juanda` (`16.8 km`).
