# SuroboyoRoute — Aplikasi Navigasi Multi-Tujuan 3D Surabaya

**SuroboyoRoute** adalah aplikasi web navigasi **multi-tujuan** (*multi-stop*, mirip fitur multi-tujuan pada **Grab / Gojek**) untuk wilayah Kota Surabaya. Pengguna cukup memilih **1 Titik Awal (`A`)** dan **banyak Titik Tujuan (`1, 2, 3, ...`)** melalui kotak pencarian lokasi otomatis maupun klik langsung di peta, lalu membandingkan hasil rute antara metode **1. Sesuai Urutan** dan **2. Otomatis (Greedy Algorithm)** di atas peta **Visual 3D WebGL** serta pemutar **Simulasi Video Interaktif**.

---

## Pratinjau Aplikasi

### 1. Peta Navigasi 3D WebGL & Pencarian Lokasi Otomatis
Pengguna dapat mengetik nama tempat, mall, kampus, atau jalan di Surabaya (otomatis terhubung ke jaringan jalan tanpa input titik manual) dan langsung melihat garis rute bercahaya, gedung 3D (*fill-extrusion*), serta perbandingan jarak antar metode.

![Tampilan Peta Navigasi 3D WebGL dan Pencarian Lokasi Otomatis](docs/preview-peta-3d.png)

### 2. Simulasi Video Interaktif (Sesuai Urutan vs Otomatis Greedy)
Pemutar simulasi layar terbelah pada halaman **Penjelasan & Simulasi** membandingkan pergerakan kurir secara *real-time* lengkap dengan kontrol **Putar/Jeda**, **Ulang**, **Timeline Scrubber**, pengatur kecepatan (`0.5x`, `1x`, `2x`), dan narasi langkah.

![Simulasi Video Interaktif Membandingkan Sesuai Urutan dan Greedy Algorithm](docs/preview-simulasi.png)

---

## Pemenuhan Ketentuan & Fitur Utama

| Aspek Ketentuan | Implementasi di SuroboyoRoute |
| :--- | :--- |
| **Bentuk & Stack** | Web App (*Single-Page Application* statis): **HTML5**, **CSS3**, **Vanilla JavaScript (ES6+)**, dan **MapLibre GL JS v4.7.1** (*WebGL 3D*). |
| **Layanan Peta Gratis** | Menggunakan **Esri World Street Map** & **Esri World Imagery (Satelit)** tanpa API key, serta **ArcGIS World Geocoding** (*fallback* Photon) untuk pencarian alamat/tempat Surabaya. |
| **Multi-Tujuan (`1` Awal + `>1` Tujuan)** | Tersedia kotak pencarian cepat (`#searchOrigin` & `#searchDest`), klik penanda lokasi di peta, serta klik area bebas di peta (`connectCustomPoint()`). Daftar tujuan dapat dinaikkan, diturunkan, atau dihapus kapan saja. |
| **Cara 1 — Sesuai Urutan** | `solveSequentialMultiStop()` mengunjungi titik tujuan persis mengikuti urutan yang dimasukkan pengguna (`A -> 1 -> 2 -> 3 ...`). |
| **Cara 2 — Otomatis (Greedy)** | `solveGreedyMultiStop()` mengabaikan urutan input; dari posisi saat ini selalu menuju titik tujuan yang jarak jalannya paling dekat lebih dulu (*Nearest Neighbor*), lalu mengulanginya sampai semua tujuan selesai. |
| **Output Kedua Metode** | Menampilkan **garis rute di peta** + badge urutan (`A, 1, 2, 3...`), **urutan kunjungan** + log keputusan Greedy, serta **jarak tiap ruas jalan & jarak total (km)**. |
| **Fitur Kreasi** | **Visual 3D Kota Surabaya** (sudut miring `58°`, gedung 3D `fill-extrusion`, kendaraan animasi, tombol **Putar 360°**) dan **Simulasi Video Interaktif**. |

---

## Penjelasan Algoritma & Diagram Alur

Setiap perpindahan antartitik dihitung jalur terpendeknya pada graf jalan Kota Surabaya (`16` titik simpul utama & `31` koridor jalan) menggunakan **Algoritma Dijkstra** (`dijkstra()`), kemudian dirangkai menjadi perjalanan multi-tujuan melalui dua pendekatan:

```mermaid
flowchart TD
    Start["Mulai: 1 Titik Awal (A) & Daftar Tujuan D"] --> Mode{"Pilih Cara Menjalankan Rute"}

    Mode -->|"1. Sesuai Urutan"| Seq["Ambil D[0], D[1], ..., D[n] sesuai daftar pengguna"]
    Seq --> Dijk1["Hitung jalur terpendek tiap etape via dijkstra()"]
    Dijk1 --> Out["Tampilkan Garis Rute, Urutan Kunjungan, Jarak Tiap Ruas & Total"]

    Mode -->|"2. Otomatis (Greedy)"| Init["pos = Titik Awal (A), sisa = semua tujuan D"]
    Init --> Check{"Masih ada tujuan di sisa?"}
    Check -->|"Ya"| Eval["Hitung dijkstra() dari pos ke tiap kandidat di sisa"]
    Eval --> Pick["Pilih kandidat dengan totalDistance terkecil"]
    Pick --> Move["Tambahkan ke rute, hapus dari sisa, pos = tujuan terpilih"]
    Move --> Check
    Check -->|"Tidak"| Out
```

### Cara Kerja Pencarian Lokasi Otomatis (`Hybrid Search`)
Saat pengguna mengetik di kotak **Titik Awal (A)** atau **Cari & Tambah Tujuan Otomatis**:
1. `searchLocations()` mencari secara instan (`0 ms`) pada `LOCAL_PLACES` (`16` simpul graf + `31` tempat populer seperti *Tunjungan Plaza*, *Pakuwon Mall*, *Unair Kampus A/B/C*, *Royal Plaza*, *RSUD Dr. Soetomo*, *Terminal Purabaya Bungurasih*).
2. Jika kueri minimal `2` huruf, aplikasi sekaligus mengambil kandidat alamat/tempat Surabaya dari **ArcGIS World Geocoding REST API** (dengan cadangan **Photon API**).
3. Ketika salah satu saran diklik, `ensurePlaceInGraph()` memanggil `connectCustomPoint()` untuk menyambungkan titik koordinat tersebut secara otomatis ke **3 simpul jalan terdekat** menggunakan formula *Haversine*, lalu langsung menghitung ulang kedua metode rute.

---

## Contoh Studi Kasus Nyata & Rincian Ruas

### Studi Kasus 1 — Skenario Default (`Tunjungan` ke `Bandara Juanda`, `Stasiun Gubeng`, `ITS Sukolilo`)

| Metode | Urutan Kunjungan Aktual | Rincian Etape & Ruas Jalan | Jarak Total |
| :--- | :--- | :--- | :--- |
| **1. Sesuai Urutan** | `A Tunjungan` → `1 Bandara Juanda` → `2 Stasiun Gubeng` → `3 ITS Sukolilo` | **Etape 1 (`18.6 km`)**: Jl. Basuki Rahmat–Darmo (`4.2 km`) → Jl. Ahmad Yani (`6.8 km`) → Tol Waru–Juanda (`7.6 km`)<br>**Etape 2 (`18.4 km`)**: Tol Waru–Juanda (`7.6 km`) → Jl. Ahmad Yani (`6.8 km`) → Jl. Sulawesi–Ngagel (`4.0 km`)<br>**Etape 3 (`5.9 km`)**: Jl. Kertajaya Indah (`5.9 km`) | **42.9 km** |
| **2. Otomatis (Greedy)** | `A Tunjungan` → `1 Stasiun Gubeng` → `2 ITS Sukolilo` → `3 Bandara Juanda` | **Etape 1 (`2.1 km`)**: Jl. Embong Malang–Pemuda (`2.1 km`)<br>**Etape 2 (`5.9 km`)**: Jl. Kertajaya Indah (`5.9 km`)<br>**Etape 3 (`14.6 km`)**: Jl. Ir. Soekarno MERR Selatan (`6.4 km`) → Jl. MERR–Pondok Tjandra (`8.2 km`) | **22.6 km** |

> Dengan **Otomatis (Greedy Algorithm)**, rute perjalanan jauh lebih efisien dan **menghemat 20.3 km** dibanding urutan awal.

### Studi Kasus 2 — Pencarian Lokasi Langsung (Bebas Pilih Tempat & Alamat)
Misalkan pengguna mengubah Titik Awal ke **`Tunjungan Plaza`** dan mencari **`Pakuwon Mall`** serta **`Jalan Raya Darmo`** via kotak pencarian:
- **1. Sesuai Urutan:** `70.7 km`
- **2. Otomatis (Greedy):** `47.7 km` (**hemat 23.0 km**)

---

## Struktur File & Referensi Fungsi (Untuk Presentasi / Demo)

Seluruh kode dirancang ringkas (*modular* tanpa *build tools*) agar mudah dibaca dan dijelaskan tiap bagiannya:

| File | Tugas Utama | Simbol / Fungsi Penting |
| :--- | :--- | :--- |
| [data.js](data.js) | Menyimpan dataset peta Kota Surabaya | `NODES` (`16` simpul koordinat GPS), `ROUTES` (`31` ruas dua arah & lengkung `waypoints`), `PLACES` (`31` tempat populer), `createDefaultGraph()` |
| [algorithms.js](algorithms.js) | Struktur data graf & algoritma pencarian rute | `RouteGraph`, `haversineKm()`, `connectCustomPoint()`, `dijkstra()`, `solveSequentialMultiStop()`, `solveGreedyMultiStop()` |
| [index.html](index.html) | Struktur 3 halaman SPA & ikon SVG tipis | `#view-home`, `#view-rute` (`#searchOrigin`, `#searchDest`, `#surabayaMap3d`), `#view-penjelasan` (`#simVideoCanvas`) |
| [styles.css](styles.css) | Tema `#F6F0D7`, `#C5D89D`, `#9CAB84`, `#89986D`, Dark/Light mode & UI peta | `.search-suggest-list`, `.stop-pill-marker`, `.node-dot-marker`, `.dest-stop-item` |
| [app.js](app.js) | Pencarian lokasi hybrid, peta 2D/3D MapLibre & simulasi video | `searchLocations()`, `attachSearchInput()`, `ensurePlaceInGraph()`, `moveDestination()`, `calculateAndRender()`, `initMap()`, `buildCity3dGeoJSON()`, `drawVideoFrame()` |

---

## Cara Menjalankan di Lokal

Karena aplikasi berjalan 100% di sisi *client* (*browser*), jalankan server statis sederhana di folder proyek:

```bash
py -m http.server 8000
```

Lalu buka alamat berikut melalui browser modern (Chrome / Edge / Firefox):

```text
http://localhost:8000/
```

---

## Panduan Alur Demo Singkat (2–3 Menit)

1. **Halaman Home:** Tunjukkan 4 skenario rute multi-tujuan dan form uji cepat dengan saran tempat otomatis (`datalist`).
2. **Pencarian Lokasi Otomatis (`Peta Navigasi`):** Ketik nama tempat seperti `"Pakuwon Mall"` atau nama jalan `"Jl. Darmo"` pada kolom **Cari & Tambah Tujuan Otomatis**, lalu klik saran — tunjukkan bahwa lokasi langsung masuk ke daftar tujuan, tersambung ke peta, dan dihitung ulang otomatis.
3. **Bandingkan Kedua Cara Wajib:** Klik bergantian tombol **1. Sesuai Urutan** dan **2. Otomatis (Greedy)** untuk memperlihatkan perubahan jalur di peta, urutan badge `A, 1, 2, 3...`, rincian jarak tiap etape/ruas, dan log keputusan Greedy.
4. **Eksplorasi Visual 3D:** Klik **Putar 360°**, ubah sudut kamera dengan klik-kanan + geser, atau ganti ke tampilan **Satelit** dan **Peta 2D**.
5. **Simulasi Video Interaktif (`Penjelasan & Simulasi`):** Tekan **Putar** untuk menampilkan perbandingan langsung kecepatan selesai antara **Sesuai Urutan** (kiri) dan **Greedy Algorithm** (kanan).
