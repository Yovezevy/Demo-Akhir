# SuroboyoRoute — Aplikasi Pencari Rute Tercepat Surabaya

Aplikasi web interaktif berbasis **HTML, CSS, dan Vanilla JavaScript** untuk mencari rute tercepat dan terdekat antar **16 titik strategis** serta **31 ruas jalan utama & tol** di Kota Surabaya.

## Struktur File
- `index.html` — Struktur 4 halaman SPA (*Home*, *Peta & Cari Rute*, *Direktori Surabaya*, *Algoritma*) dan kumpulan ikon SVG tipis.
- `styles.css` — Tema warna `#F6F0D7`, `#C5D89D`, `#9CAB84`, `#89986D`, dukungan mode terang/gelap (`light-dark()`), layout responsif, dan mode cetak.
- `data.js` — Dataset 16 lokasi Surabaya (`NODES`) lengkap dengan koordinat GPS serta 31 ruas jalan & tol (`ROUTES`).
- `algorithms.js` — Implementasi struktur data `RouteGraph` beserta algoritma **Dijkstra**, **A* (Heuristic Haversine)**, **Bellman-Ford**, **Yen's K-Shortest Paths**, dan **Multi-Stop**.
- `app.js` — Pengendali antarmuka pengguna (peta skematik SVG, peta asli Leaflet + Esri ArcGIS, simulasi langkah algoritma, blokir jalan, favorit/riwayat, dan CRUD JSON).

## Cara Menjalankan
Buka langsung `index.html` di browser modern atau jalankan server lokal:
```bash
py -m http.server 8000
```
Lalu buka `http://localhost:8000/`.
