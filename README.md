# Aset BMN

Aplikasi web progresif (PWA) untuk mencatat surat transfer Barang Milik Negara (BMN) masuk, membuat draf surat balasan dan BAST per bidang, mengelola arsip dokumen, serta mencetak laporan Excel dan PDF.

**Live Demo:** [ofy424.github.io/aset-bmn](https://ofy424.github.io/aset-bmn/)

![Tampilan utama Aset BMN pada laptop dan ponsel dalam Mode Demo](docs/images/aset-bmn-hero.png)

## Daftar Isi

- [Mode Demo dan Kredensial](#mode-demo-dan-kredensial)
- [Fitur Aplikasi](#fitur-aplikasi)
- [Teknologi yang Dipakai](#teknologi-yang-dipakai)
- [Struktur Proyek](#struktur-proyek)
- [Cara Menjalankan di Lokal](#cara-menjalankan-di-lokal)
- [Deploy GitHub Pages](#deploy-github-pages)
- [Keterbatasan yang Diketahui](#keterbatasan-yang-diketahui)
- [Lisensi](#lisensi)

## Mode Demo dan Kredensial

Halaman GitHub Pages berjalan dalam **Mode Demo Terisolasi** menggunakan `localStorage` browser sebagai penyimpanan simulasi, tanpa terhubung ke server atau database produksi. Klik **"Isi Otomatis Akun Demo"** di halaman login atau gunakan akun berikut:

| Peran | Username | Password | Hak Akses |
|---|---|---|---|
| Admin Demo | `admin.demo` | `123456` | Akses penuh: tambah BMN, OCR, surat balasan, kirim BAST, pengaturan bidang, akun, dan laporan |
| User Demo | `user.demo` | `123456` | Akses baca: beranda, detail arsip, pratinjau dokumen, serta ekspor/cetak laporan |

## Fitur Aplikasi

### 1. Beranda, Analitik, dan Pengaturan

Beranda menampilkan ringkasan jumlah jenis BMN, total unit, status menunggu/terkirim, grafik batang distribusi unit per bidang (`UMUM`, `KEU`, `SDM`, `TI`, `OPS`, `ARSIP`), serta daftar aktivitas terbaru. Admin dapat mengatur daftar instansi pengirim, data bidang beserta pejabat penanda tangan, akun pengguna, serta melihat log aktivitas. Sesi login berlaku 24 jam dengan pemulihan otomatis saat aplikasi dibuka kembali.

### 2. Pencatatan Surat Masuk dan Scan OCR

![Form Tambah BMN dan panel Scan Surat Otomatis OCR pada tampilan ponsel](docs/images/aset-bmn-fitur-tambah.png)

Menu **+ Tambah** digunakan untuk mencatat surat masuk beserta beberapa baris barang sekaligus. Panel **Scan Surat Otomatis (OCR)** membaca foto (JPG/PNG/WEBP) atau maksimal dua halaman pertama PDF (batas ukuran 6 MB) untuk mengisi draf nomor surat, tanggal, perihal, instansi pengirim, tembusan, bidang tujuan, dan daftar barang. Isian form tersimpan sebagai draf otomatis di browser agar tidak hilang saat modal tertutup.

### 3. Surat Balasan dan Distribusi BAST

![Halaman BMN Masuk dengan daftar surat menunggu distribusi dan aksi BAST](docs/images/aset-bmn-fitur-bmn.png)

Surat yang memiliki barang berstatus *Menunggu* dikelompokkan di halaman **BMN Masuk**. Dari sini admin dapat membuat draf **Surat Balasan** lalu mengirim barang ke satu bidang atau memecah alokasi ke beberapa bidang sekaligus melalui **Kirim ke Bidang**. Sistem membuat satu BAST terpisah untuk tiap bidang tujuan; jika baru sebagian barang terkirim, surat berstatus *Sebagian Terkirim* hingga seluruh barang selesai didistribusikan.

### 4. Arsip Pintar, Galeri Foto, dan e-Sign

![Halaman Arsip dengan pencarian multi-kata, filter bidang, dan daftar dokumen](docs/images/aset-bmn-fitur-arsip.png)

Setelah seluruh barang pada satu surat berstatus *Terkirim*, surat otomatis berpindah ke halaman **Arsip**. Pengguna dapat mencari lintas kolom dengan beberapa kata kunci sekaligus, menyaring berdasarkan bidang, status, dan rentang tanggal masuk, serta memilih tujuh opsi pengurutan. Pada modal detail, admin dapat menambah foto BMN, mengunggah dokumen Surat Balasan atau BAST bertanda tangan elektronik (e-Sign), dan membuka pratinjau gambar/PDF langsung di aplikasi.

### 5. Laporan Excel dan Cetak PDF

![Halaman Laporan dengan filter periode, pratinjau tabel, ekspor Excel, dan cetak PDF](docs/images/aset-bmn-fitur-laporan.png)

Halaman **Laporan** menyaring data berdasarkan periode (semua, bulanan, tahunan), bidang, dan status, atau menyalin filter aktif dari halaman Arsip. Hasil filter dapat diekspor ke file `.xlsx` (dua sheet: `Info Laporan` dan `BMN Masuk` 19 kolom) maupun dicetak menjadi PDF A4 *landscape* untuk laporan umum atau terpisah per bidang.

## Teknologi yang Dipakai

- **Frontend:** HTML5, CSS3, Tailwind CSS (CDN), Vanilla JavaScript (`src/js/app.js`, `src/js/ocr.js`)
- **Ikon & Grafik:** Lucide Icons `0.469.0`, Chart.js `4.4.7`
- **OCR & Dokumen:** Tesseract.js, PDF.js, SheetJS (`xlsx` `0.20.3`)
- **PWA:** Web App Manifest (`display: fullscreen`) dan Service Worker (`sw.js`)
- **Backend Produksi (Opsional):** Google Apps Script Web App (`/exec`), Google Sheets, dan Google Drive melalui `config.js`

## Struktur Proyek

```text
.
├── .github/workflows/pages.yml   # Workflow deploy Mode Demo ke GitHub Pages
├── assets/                       # Ikon PWA dan banner aplikasi
├── docs/
│   ├── images/                   # Gambar showcase utama dan fitur (1600x900)
│   ├── screenshots/              # Screenshot sumber Mode Demo (1440x900 & 390x844)
│   └── templates/                # Template HTML & script render PNG
├── src/
│   ├── css/styles.css            # Gaya kustom dan aturan cetak A4 landscape
│   └── js/
│       ├── app.js                # Logika aplikasi dan penyimpanan Mode Demo lokal
│       └── ocr.js                # Parser teks OCR surat masuk
├── index.html                    # Markup SPA dan modal aplikasi
├── manifest.json                 # Web App Manifest
├── sw.js                         # Service Worker PWA
├── config.example.js             # Contoh konfigurasi endpoint (kosong = Mode Demo)
├── .env.example                  # Contoh variabel environment lokal
└── _headers                      # Header keamanan dan cache Cloudflare Pages
```

## Cara Menjalankan di Lokal

### 1. Mode Demo (Tanpa Backend)

1. Salin `config.example.js` menjadi `config.js` (biarkan `APPS_SCRIPT_URL: ""`).
2. Jalankan server statis dari folder root repository:
   ```powershell
   python -m http.server 8080
   ```
3. Buka `http://localhost:8080/?demo=1`, lalu klik **Isi Otomatis Akun Demo** dan **Masuk**.

### 2. Mode Produksi (Terhubung ke Google Apps Script)

1. Salin `config.example.js` menjadi `config.js` dan isi `APPS_SCRIPT_URL` dengan URL Web App (`/exec`) milik Anda.
2. Deploy folder repository ke Cloudflare Pages atau server statis pilihan Anda (`config.js` dikecualikan dari git melalui `.gitignore`).

## Deploy GitHub Pages

Workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) otomatis memublikasikan versi **Mode Demo Terisolasi** ke GitHub Pages setiap kali ada push ke branch `main`, dengan menyalin `config.example.js` menjadi `config.js`.

## Keterbatasan yang Diketahui

- **Belum ada test otomatis:** Repository belum memiliki unit test maupun end-to-end test; verifikasi dilakukan manual dan lewat inspeksi browser lokal.
- **Bergantung pada CDN saat online:** Tailwind CSS, Lucide Icons, Chart.js, Tesseract.js, PDF.js, dan SheetJS dimuat dari CDN eksternal, sehingga pemuatan awal memerlukan koneksi internet.
- **Penyimpanan Mode Demo lokal:** Data demo tersimpan di `localStorage` per browser dan akan hilang jika data situs dibersihkan.

## Lisensi

Repository ini tidak menggunakan lisensi open-source (hak cipta dilindungi pemilik). Kode dan aset disediakan sebagai portofolio publik untuk keperluan peninjauan karya, bukan untuk disalin atau didistribusikan ulang tanpa izin.
