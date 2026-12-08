# SuroboyoRoute — Aplikasi Navigasi Multi-Tujuan 3D (Sesuai Urutan vs Greedy)

**SuroboyoRoute** adalah aplikasi web navigasi **multi-tujuan** (*multi-stop*, mirip **Grab / Gojek**) yang dibuat sederhana dan bersih dalam **4 file inti** (`index.html`, `styles.css`, `routing.js`, `app.js`) agar mudah dipelajari dan dijelaskan baris demi baris saat presentasi.

Pengguna dapat menentukan **1 Titik Awal (`A`)** dan **banyak Titik Tujuan (`1, 2, 3, ...`)** melalui kotak pencarian lokasi maupun klik langsung di peta, lalu membandingkan rute **1. Sesuai Urutan** dengan **2. Otomatis (Greedy Algorithm)** di atas peta **Visual 3D**.

---

## Pratinjau Aplikasi

![Tampilan Aplikasi Navigasi Multi-Tujuan 3D SuroboyoRoute](docs/preview-aplikasi.png)

---

## Fitur Sesuai Ketentuan Tugas

| Ketentuan | Implementasi di SuroboyoRoute |
| :--- | :--- |
| **Multi-Tujuan (`1` Awal + `>1` Tujuan)** | Pengguna memilih 1 Titik Awal (`A`) dan menambahkan banyak Titik Tujuan lewat **kotak pencarian lokasi** (`#inputCari`, terhubung ke ArcGIS/Photon Geocoding + daftar tempat Surabaya) atau **klik langsung di peta**. Urutan tujuan juga dapat diubah naik/turun atau dihapus. |
| **Cara 1 — Sesuai Urutan** | Fungsi `ruteSesuaiUrutan()` mengunjungi tujuan persis mengikuti urutan yang dimasukkan pengguna (`Awal -> Tujuan 1 -> Tujuan 2 -> ...`). |
| **Cara 2 — Otomatis (Greedy Algorithm)** | Fungsi `ruteOtomatisGreedy()` mengabaikan urutan input pengguna. Dari posisi saat ini, aplikasi selalu mencari tujuan yang paling dekat lebih dulu lewat `hitungJarakKm()`, berpindah ke titik tersebut, dan mengulanginya hingga seluruh tujuan selesai dikunjungi. |
| **Output Wajib Kedua Cara** | Menampilkan **garis rute di peta** + badge urutan (`A, 1, 2, 3...`), **urutan kunjungan titik tujuan**, serta **jarak tiap ruas dan jarak total (km)**. |
| **Kreasi Visual 3D** | Menggunakan **MapLibre GL JS (WebGL 3D)** dengan peta asli Esri yang dimiringkan (`58°`), pilar 3D (`fill-extrusion`) di setiap titik lokasi, rute bercahaya, toggle **Mode 3D / Mode 2D**, dan tombol **Putar 360°**. |

---

## Diagram Alur Algoritma (`Mermaid Flowchart`)

```mermaid
flowchart TD
    Start["Mulai: 1 Titik Awal (A) & Daftar Tujuan"] --> Pilih{"Pilih Cara Menjalankan Rute"}

    Pilih -->|"1. Sesuai Urutan"| Seq["Susun urutan = [Awal, Tujuan1, Tujuan2, ...]"]
    Seq --> Hitung1["Hitung jarak tiap pasangan berurutan via hitungJarakKm()"]
    Hitung1 --> Tampil["Tampilkan Garis Rute di Peta 3D, Urutan Kunjungan, Jarak Tiap Ruas & Total"]

    Pilih -->|"2. Otomatis (Greedy)"| Init["posisi = Awal, sisa = salinan Daftar Tujuan"]
    Init --> Cek{"Masih ada titik di sisa?"}
    Cek -->|"Ya"| Cari["Bandingkan hitungJarakKm(posisi, kandidat) untuk semua sisa"]
    Cari --> Ambil["Ambil kandidat dengan jarak terkecil"]
    Ambil --> Pindah["Masukkan ke urutan, hapus dari sisa, posisi = terpilih"]
    Pindah --> Cek
    Cek -->|"Tidak"| Tampil
```

---

## Contoh Studi Kasus & Rincian Perhitungan

Misalkan pengguna berangkat dari **`Tunjungan Plaza` (`A`)** menuju 3 tujuan yang dimasukkan berurutan:
1. `Bandara Juanda`
2. `Stasiun Gubeng`
3. `ITS Sukolilo`

| Cara Menjalankan | Urutan Kunjungan | Jarak Tiap Ruas (`hitungJarakKm`) | Jarak Total |
| :--- | :--- | :--- | :--- |
| **1. Sesuai Urutan** | `A. Tunjungan Plaza` → `1. Bandara Juanda` → `2. Stasiun Gubeng` → `3. ITS Sukolilo` | Ruas 1 (`13.72 km`) + Ruas 2 (`12.84 km`) + Ruas 3 (`4.8 km`) | **31.36 km** |
| **2. Otomatis (Greedy)** | `A. Tunjungan Plaza` → `1. Stasiun Gubeng` → `2. ITS Sukolilo` → `3. Bandara Juanda` | Ruas 1 (`1.71 km`) + Ruas 2 (`4.8 km`) + Ruas 3 (`10.49 km`) | **17 km** |

> Dengan **Otomatis (Greedy Algorithm)**, aplikasi menyinggahi lokasi terdekat lebih dulu (`Stasiun Gubeng` `1.71 km` → `ITS Sukolilo` `4.8 km` → `Bandara Juanda` `10.49 km`) sehingga **menghemat 14.36 km** dibanding urutan awal.

---

## Struktur Kode Ringkas (Hanya 4 File Utama)

Semua logika dipisahkan secara rapi tanpa framework rumit supaya mudah dijelaskan saat demo:

| File | Jumlah Baris | Penjelasan Isi & Fungsi |
| :--- | :---: | :--- |
| [routing.js](routing.js) | **64 baris** | Inti algoritma: `hitungJarakKm()` (Formula Haversine), `ruteSesuaiUrutan()`, dan `ruteOtomatisGreedy()`. |
| [index.html](index.html) | **135 baris** | Satu halaman bersih berisi pencarian `#inputCari`, `#daftarTujuan`, tombol mode, `#hasilRute`, dan kanvas `#peta`. |
| [styles.css](styles.css) | **133 baris** | Tema warna `#F6F0D7`, `#C5D89D`, `#9CAB84`, `#89986D`, mode Terang/Gelap (`light-dark()`), marker `.stop-pill`, dan responsif. |
| [app.js](app.js) | **357 baris** | 5 bagian berurutan: *State Awal*, `initPeta()` (MapLibre 2D/3D + pilar 3D), `cariLokasi()` (pencarian lokal + ArcGIS/Photon), `perbaruiSemua()` (hitung rute & update peta), serta event tombol. |

---

## Cara Menjalankan & Urutan Demo

Jalankan server statis sederhana di folder proyek:

```bash
py -m http.server 8000
```

Lalu buka `http://localhost:8000/` di browser.

### Urutan Demo 2 Menit:
1. Tunjukkan hasil default (`Tunjungan Plaza` → 3 tujuan): klik **1. Sesuai Urutan** (`31.36 km`) lalu **2. Otomatis (Greedy)** (`17 km`, hemat `14.36 km`) dan tunjukkan perubahan garis rute di peta serta rincian jarak tiap ruas.
2. Ketik nama tempat di **Cari Lokasi** (misalnya `"Pakuwon Mall"`) atau klik langsung titik mana saja di peta untuk membuktikan penambahan tujuan otomatis.
3. Putar kamera **Mode 3D** (klik kanan + geser atau tekan **Putar 360°**), lalu bandingkan sebentar dengan **Mode 2D**.
4. Buka [routing.js](routing.js) (`64` baris) untuk menjelaskan fungsi `hitungJarakKm()`, `ruteSesuaiUrutan()`, dan `ruteOtomatisGreedy()` secara langsung.
