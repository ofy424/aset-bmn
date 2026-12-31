# BMN Ambon — Pengelolaan Barang Milik Negara Masuk

Aplikasi web progresif (**PWA**) untuk pencatatan, distribusi **BAST**, pengarsipan, dan pelaporan **Barang Milik Negara (BMN) Masuk** di lingkungan **Kejaksaan Negeri Ambon**.

<p align="center">
  <a href="https://ofy424.github.io/aset-bmn/" target="_blank" rel="noopener">
    <img src="docs/demo-button.png" alt="Buka Live Demo Interaktif BMN Ambon" width="520" />
  </a>
</p>

<p align="center">
  <img src="docs/showcase-promo.jpg" alt="Showcase BMN Ambon versi Desktop Web PC dan Smartphone" width="100%" />
</p>

---

## Kredensial Akun Demo (Simulasi Lokal)

Live Demo di GitHub Pages berjalan sepenuhnya dalam **Mode Demo Terisolasi** menggunakan data simulasi lokal (`localStorage` browser). Anda dapat mengklik tombol **"Isi Otomatis Akun Demo"** pada halaman login atau memasukkan kredensial berikut secara manual:

| Peran | Username | Password | Hak Akses |
| :--- | :--- | :--- | :--- |
| **Admin Demo** | `admin.demo` | `123456` | Akses penuh (tambah BMN, OCR, kirim BAST, kelola bidang, akun, & laporan) |
| **User Demo** | `user.demo` | `123456` | Hanya melihat beranda, arsip, pratinjau, & laporan |

> **Disclaimer:** Seluruh data pada Mode Demo bersifat simulasi lokal di browser pengguna (`localStorage`), terpisah sepenuhnya dari server maupun database produksi, dan dapat direset kapan saja dengan menghapus data situs pada browser.

---

## Fitur Utama

- **Beranda & Analitik Real-Time:** Ringkasan jumlah jenis BMN, total unit, status menunggu/terkirim, serta grafik batang distribusi BMN per bidang (**BIN**, **INTEL**, **PIDUM**, **PIDSUS**, **DATUN**, **PAPBB**).
- **Scan OCR Surat Masuk (Foto & PDF):** Ekstraksi otomatis nomor surat, tanggal surat, perihal, tembusan, bidang tujuan, dan daftar barang langsung dari foto atau 2 halaman pertama PDF menggunakan **Tesseract.js** & **PDF.js**.
- **Pencatatan Multi-Barang & Draft Otomatis:** Satu surat masuk mendukung banyak baris barang sekaligus, dengan penyimpanan draf otomatis di browser.
- **Serah Terima BAST Multi-Bidang:** Satu surat dapat didistribusikan ke satu atau beberapa bidang sekaligus (termasuk pemecahan kuantitas per bidang), menghasilkan dokumen BAST per bidang.
- **Surat Balasan & Dokumen e-Sign:** Dukungan pembuatan draf Surat Balasan, galeri foto BMN, dan pengunggahan dokumen bertanda tangan elektronik.
- **Arsip Pintar & Sortir:** Pencarian instan multi-kata dengan highlight hasil, filter bidang/status/rentang tanggal, serta 7 opsi pengurutan.
- **Laporan Excel & Cetak PDF:** Ekspor laporan terfilter ke `.xlsx` (**SheetJS**) dan cetak PDF dengan kop surat (laporan umum maupun terpisah per bidang).
- **PWA Fullscreen & Auto-Login:** Dapat dipasang di perangkat mobile/desktop dengan dukungan *Service Worker* serta pemulihan sesi otomatis langsung ke Beranda saat sesi masih aktif.

---

## Teknologi yang Digunakan

- **Frontend:** Vanilla JavaScript (ES5/ES6 IIFE), HTML5, CSS3, Tailwind CSS (CDN)
- **Ikon & Visualisasi:** Lucide Icons, Chart.js
- **OCR & Dokumen:** Tesseract.js, PDF.js, SheetJS (`xlsx`)
- **PWA:** Web App Manifest (`display: fullscreen`), Service Worker (`sw.js`)
- **Backend Produksi (Opsional/Terpisah):** Google Apps Script Web App (`/exec`) + Google Sheets + Google Drive

---

## Cara Menjalankan di Lokal

### 1. Mode Demo (Tanpa Backend)
Aplikasi statis dapat langsung dijalankan di browser melalui server statis apa pun:

```bash
# Salin konfigurasi contoh (biarkan APPS_SCRIPT_URL kosong untuk mode demo)
cp config.example.js config.js

# Jalankan server lokal (contoh menggunakan Python atau Node)
npx serve .
# atau
python -m http.server 8080
```

Buka `http://localhost:8080/?demo=1` di browser, lalu klik **"Isi Otomatis Akun Demo"** → **Masuk**.

### 2. Mode Produksi (Terhubung ke Google Apps Script)
1. Salin `config.example.js` menjadi `config.js`.
2. Isi `APPS_SCRIPT_URL` dengan URL Web App Google Apps Script (`/exec`) Anda:
   ```js
   window.BMN_CONFIG = {
     APPS_SCRIPT_URL: "https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec"
   };
   ```
3. Deploy folder ini ke Cloudflare Pages atau server statis pilihan Anda.

---

## Panduan Deploy GitHub Pages

Repository ini dilengkapi workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) yang otomatis men-deploy versi **Mode Demo Terisolasi** ke GitHub Pages setiap kali ada `push` ke branch `main`, menggunakan `config.example.js` sebagai `config.js` agar endpoint produksi tetap aman dan terpisah.
