# SuroboyoRoute — Aplikasi Navigasi Multi-Tujuan 3D (Sesuai Urutan vs Greedy)

**SuroboyoRoute** adalah aplikasi web navigasi **multi-tujuan** (*multi-stop routing*, mirip fitur multi-tujuan pada **Grab / Gojek**) untuk wilayah Kota Surabaya. Proyek ini dibangun dalam **4 file kode yang ringkas dan mudah dijelaskan** (`index.html`, `styles.css`, `routing.js`, `app.js`) dengan tetap menghadirkan peta asli **Visual 3D**, pencarian lokasi otomatis, serta perbandingan langsung metode **Sesuai Urutan** dan **Otomatis (Greedy Algorithm)**.

---

## Pratinjau Aplikasi & Simulasi Animasi

### 1. Tampilan Utama Aplikasi (Peta Visual 3D, Pencarian Lokasi & Simulasi Perjalanan)
Pengguna dapat memilih **1 Titik Awal (`A`)** dan **lebih dari 1 Titik Tujuan (`1, 2, 3, ...`)** melalui kotak pencarian lokasi (`#inputCari`) atau klik langsung pada peta 3D, lengkap dengan garis rute bercahaya, pilar gedung 3D, urutan kunjungan, jarak tiap ruas & total, serta tombol **Putar Simulasi** yang menggerakkan kurir (`.kurir-marker`) beserta jejak progres menyala langsung di peta.

![Tampilan Aplikasi Navigasi Multi-Tujuan 3D SuroboyoRoute](docs/preview-aplikasi.png)

### 2. Simulasi Perbandingan: `Sesuai Urutan` vs `Otomatis (Greedy)`
Animasi berikut memperlihatkan bagaimana rute **Otomatis (Greedy)** menyelesaikan kunjungan ke `Stasiun Gubeng` (`1.71 km`) → `ITS Sukolilo` (`4.80 km`) → `Bandara Juanda` (`10.49 km`) dalam total **17.00 km**, jauh lebih singkat dibandingkan **Sesuai Urutan** yang menempuh **31.36 km** (**hemat 14.36 km**).

![Simulasi Perbandingan Sesuai Urutan vs Otomatis Greedy](docs/simulasi-demo.gif)

---

## Pemenuhan Ketentuan & Fitur Wajib

| Aspek Tugas | Implementasi pada SuroboyoRoute |
| :--- | :--- |
| **Multi-Tujuan (`1` Awal + `>1` Tujuan)** | Pengguna dapat menetapkan **1 Titik Awal (`A`)** lewat `#btnSetAwal` (Ganti Awal di Peta) atau klik pertama setelah `Reset Semua`, lalu menambahkan beberapa **Titik Tujuan** lewat pencarian `#inputCari` atau klik area mana pun di peta. Urutan daftar tujuan (`#daftarTujuan`) dapat digeser naik/turun atau dihapus satuan. |
| **Cara 1 — Sesuai Urutan** | `ruteSesuaiUrutan()` mengunjungi setiap tujuan persis sesuai urutan daftar yang dimasukkan pengguna (`A -> 1 -> 2 -> 3 ...`). |
| **Cara 2 — Otomatis (Greedy Algorithm)** | `ruteOtomatisGreedy()` mengabaikan urutan input pengguna. Dari posisi saat ini, sistem selalu mencari titik tujuan terdekat lebih dulu lewat `hitungJarakKm()`, berpindah ke titik tersebut, dan mengulanginya hingga semua tujuan selesai dikunjungi. |
| **Output untuk Kedua Cara** | Menampilkan **garis rute di peta** + badge bernomor (`A, 1, 2, 3...`), **urutan kunjungan titik tujuan**, serta **rincian jarak tiap ruas dan jarak total (km)**. |
| **Kreasi Visual 3D & Simulasi Peta** | Menggunakan **MapLibre GL JS v4.7.1 (WebGL 3D)** di atas peta jalan Esri pada kemiringan `58°`, pilar 3D (`fill-extrusion`), toggle **Mode 3D / Mode 2D**, **Putar 360°**, serta **Simulasi Perjalanan Interaktif** (`#btnSimPlay`, `#simSlider`) yang menampilkan pergerakan kendaraan, jejak rute menyala, dan sorotan ruas aktif secara *real-time*. |

---

## Stack Teknologi

- **HTML5 & CSS3**: Antarmuka satu halaman dengan palet `#F6F0D7` (krem), `#C5D89D` (sage), `#9CAB84` (olive), `#89986D`, font Google (*Fraunces*, *Outfit*, *JetBrains Mono*), ikon SVG tipis (tanpa emoji), serta dukungan mode Terang/Gelap otomatis melalui fungsi CSS `light-dark()`.
- **Vanilla JavaScript (ES6+)**: Seluruh logika algoritma dan interaksi DOM ditulis murni tanpa framework berat supaya mudah dibedah saat demo.
- **MapLibre GL JS v4.7.1 + Esri World Street Map**: Library pemetaan WebGL 2D/3D gratis tanpa kebutuhan API key.
- **ArcGIS World Geocoding REST API (+ Photon API Fallback)**: Mengubah ketikan nama tempat/alamat di Surabaya menjadi koordinat GPS (`lat`, `lng`) secara langsung, dipadukan dengan daftar tempat populer lokal `TEMPAT_POPULER`.

---

## Penjelasan Algoritma & Diagram Alur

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

### 1. Perhitungan Jarak GPS (`hitungJarakKm` — Formula Haversine)
Karena titik lokasi berupa koordinat lintang (`lat`) dan bujur (`lng`) di permukaan bumi yang melengkung (dengan jari-jari rata-rata bumi `6371 km`), jarak antar dua titik dihitung menggunakan **Formula Haversine**:

```javascript
function hitungJarakKm(titikA, titikB) {
  const rad = (derajat) => (derajat * Math.PI) / 180;
  const dLat = rad(titikB.lat - titikA.lat);
  const dLng = rad(titikB.lng - titikA.lng);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(titikA.lat)) * Math.cos(rad(titikB.lat)) * Math.sin(dLng / 2) ** 2;

  return Number((6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))).toFixed(2));
}
```

### 2. Perbandingan Kedua Metode
- **Cara 1 — `ruteSesuaiUrutan(awal, daftarTujuan)` (`O(n)`)**: Melakukan 1 kali iterasi berurutan sepanjang array `[awal, ...daftarTujuan]` dan menjumlahkan jarak tiap ruasnya. Cocok saat urutan kunjungan bersifat wajib/mengikat.
- **Cara 2 — `ruteOtomatisGreedy(awal, daftarTujuan)` (`O(n^2)`)**: Menggunakan strategi *Greedy Nearest Neighbor* — pada setiap langkah selalu memilih tujuan tersisa yang jaraknya paling kecil dari posisi saat ini (`sisa.splice(idxTerdekat, 1)`). Sangat cepat dihitung secara *real-time* di browser dan efektif memangkas jarak total, dengan catatan tetap merupakan pendekatan heuristik lokal (tidak mencoba semua permutasi faktorial seperti *exact TSP*).

---

## Studi Kasus & Rincian Perhitungan

### Kasus 1 — Default Demo (`Tunjungan Plaza` → `Bandara Juanda`, `Stasiun Gubeng`, `ITS Sukolilo`)

| Cara Menjalankan | Urutan Kunjungan Aktual | Rincian Jarak Tiap Ruas | Jarak Total |
| :--- | :--- | :--- | :--- |
| **1. Sesuai Urutan** | `A. Tunjungan Plaza` → `1. Bandara Juanda` → `2. Stasiun Gubeng` → `3. ITS Sukolilo` | **Ruas 1**: `13.72 km` • **Ruas 2**: `12.84 km` • **Ruas 3**: `4.8 km` | **31.36 km** |
| **2. Otomatis (Greedy)** | `A. Tunjungan Plaza` → `1. Stasiun Gubeng` → `2. ITS Sukolilo` → `3. Bandara Juanda` | **Ruas 1**: `1.71 km` • **Ruas 2**: `4.8 km` • **Ruas 3**: `10.49 km` | **17 km** |

> Hasil: **Otomatis (Greedy)** menyinggahi lokasi di tengah & timur dulu sebelum menuju selatan (`Bandara Juanda`), sehingga **menghemat 14.36 km**.

### Kasus 2 — Tambah Tujuan dari Pencarian & Klik Peta (`+ Pakuwon Mall`, `+ Titik Peta #1`)
Ketika pengguna mengetik `Pakuwon Mall` di kotak pencarian lalu mengklik 1 titik tambahan di peta barat Surabaya:
- **1. Sesuai Urutan**: **50.33 km**
- **2. Otomatis (Greedy)**: **38.41 km** (**hemat 11.92 km**, dengan ruas ke-4 ke `Pakuwon Mall` `15.6 km` dan ruas ke-5 ke `Titik Peta #1` `5.81 km`)

---

## Bedah Struktur Kode (4 File Utama)

| File | Ukuran | Isi & Fungsi Kunci |
| :--- | :---: | :--- |
| [routing.js](routing.js) | **64 baris** | Inti algoritma: `hitungJarakKm()`, `ruteSesuaiUrutan()`, dan `ruteOtomatisGreedy()`. |
| [index.html](index.html) | **161 baris** | Halaman tunggal: `<search>` (`#inputCari` + `#hasilCari`), kontrol Titik Awal (`#labelAwal`, `#btnSetAwal`), `#daftarTujuan`, tombol mode (`[data-mode]`), `#hasilRute`, kanvas `#peta`, serta panel simulasi (`#simBar`). |
| [styles.css](styles.css) | **154 baris** | Token warna `light-dark()`, gaya dropdown saran `.suggest-list`, badge `.stop-pill`, kontrol `.sim-bar`, sorotan `.sedang-jalan`, serta layout responsif 2 kolom. |
| [app.js](app.js) | **461 baris** | `initPeta()` & `buatPilar3D()` (peta MapLibre 2D/3D + klik peta), `cariLokasi()` & `pasangPencarian()` (autocomplete lokal + ArcGIS/Photon), `perbaruiSemua()` (hitung rute & update peta), serta `updatePosisiSimulasi()` & `mulaiSimulasi()` (animasi kurir di peta). |

---

## Cara Menjalankan & Panduan Demo Presentasi

Jalankan server HTTP statis di direktori proyek:

```bash
py -m http.server 8000
```

Buka **`http://localhost:8000/`** di browser modern (Chrome / Edge / Firefox).

### Alur Demo 2 Menit:
1. **Perlihatkan Data Awal**: Saat dibuka, aplikasi sudah memuat `Tunjungan Plaza` menuju `Bandara Juanda`, `Stasiun Gubeng`, `ITS Sukolilo`. Klik **1. Sesuai Urutan** (`31.36 km`) lalu kembali ke **2. Otomatis (Greedy)** (`17 km`, hemat `14.36 km`) untuk menunjukkan perubahan garis rute di peta dan daftar ruas.
2. **Demonstrasi Pencarian & Klik Peta**: Ketik `"Pakuwon Mall"` di **Cari Lokasi**, pilih sarannya, lalu klik sembarang area di peta untuk menambah `Titik Peta #1` dan perhatikan jarak langsung dihitung ulang.
3. **Jalankan Simulasi & Eksplorasi 3D**: Tekan **Putar Simulasi** di bawah peta untuk melihat kurir berjalan, jejak garis menyala, dan sorotan ruas aktif; geser `#simSlider` untuk menguji posisi tertentu; lalu putar kamera **Mode 3D** dengan **Putar 360°** atau bandingkan dengan **Mode 2D**.
4. **Bedah Kode Singkat**: Buka [routing.js](routing.js) (`64` baris) dan jelaskan `hitungJarakKm()` serta perulangan `while (sisa.length > 0)` pada `ruteOtomatisGreedy()`.

### Tanya-Jawab Singkat saat Presentasi:
- **Kenapa jarak tidak sama persis dengan Google Maps jalan raya?** Aplikasi menghitung jarak garis lurus permukaan bumi via *Haversine* agar tetap sederhana, ringan, dan bebas dari batas kuota API *routing* berbayar, serta dapat memakai sembarang titik klik di peta.
- **Bagaimana jika ada lokasi kembar atau urutan tujuan ingin diubah manual?** Pengguna bisa memakai tombol panah naik/turun pada `#daftarTujuan` atau menghapus titik satuan, lalu melihat perubahan jaraknya di mode **Sesuai Urutan**.
- **Apa kelebihan dan kekurangan Greedy di sini?** Kelebihannya waktu komputasi sangat cepat (`O(n^2)`) dan langsung memilih tujuan terdekat di setiap langkah; kekurangannya pada jumlah titik sangat banyak hasilnya tidak selalu optimal global seperti pencarian semua kombinasi (*exact TSP*).
