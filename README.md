# Aset BMN — Inventaris Transfer Masuk BMN

Aplikasi web progresif (**PWA**) untuk pencatatan, distribusi **BAST**, pengarsipan dokumen, dan pelaporan **Barang Milik Negara (BMN) Masuk** dari awal surat diterima hingga menjadi arsip siap lapor.

<p align="center">
  <a href="https://ofy424.github.io/aset-bmn/" target="_blank" rel="noopener">
    <img src="docs/demo-button.png" alt="Buka Live Demo Interaktif Aset BMN" width="520" />
  </a>
</p>

<p align="center">
  <img src="docs/showcase-promo.jpg" alt="Showcase Aset BMN versi Desktop Web PC dan Smartphone" width="100%" />
</p>

---

## Kredensial Akun Demo (Simulasi Lokal)

Live Demo di GitHub Pages berjalan sepenuhnya dalam **Mode Demo Terisolasi** menggunakan data simulasi lokal (`localStorage` browser). Anda dapat mengklik tombol **"Isi Otomatis Akun Demo"** pada halaman login atau memasukkan kredensial berikut secara manual:

| Peran | Username | Password | Hak Akses |
| :--- | :--- | :--- | :--- |
| **Admin Demo** | `admin.demo` | `123456` | Akses penuh (tambah BMN, OCR, buat surat balasan, kirim BAST, kelola bidang, akun, & laporan) |
| **User Demo** | `user.demo` | `123456` | Hanya melihat beranda, detail, arsip, pratinjau dokumen, & cetak/ekspor laporan |

> **Disclaimer:** Seluruh data pada Mode Demo bersifat simulasi lokal di browser pengguna (`localStorage`), terpisah sepenuhnya dari server maupun database produksi, dan dapat direset kapan saja dengan menghapus data situs pada browser.

---

## Alur Kerja Lengkap Aplikasi (Workflow End-to-End)

```mermaid
flowchart LR
  A["1. Surat Masuk & Scan OCR"] --> B["2. Pencatatan Multi-Barang"]
  B --> C["3. Surat Balasan (Opsional)"]
  B --> D["4. Kirim ke Bidang & BAST"]
  C --> D
  D --> E["5. Unggah e-Sign & Galeri Foto"]
  E --> F["6. Arsip Pintar"]
  F --> G["7. Laporan Excel & Cetak PDF"]
```

### 1. Penerimaan Surat Masuk & Scan OCR Otomatis
- Admin membuka menu **+ Tambah** untuk mencatat surat transfer BMN yang baru diterima.
- Admin dapat mengunggah **file surat masuk** (JPG, PNG, WEBP, atau PDF maksimal **6 MB**) pada panel **Scan Surat Otomatis (OCR)**.
- Mesin OCR (**Tesseract.js** untuk gambar / hasil render, dan **PDF.js** untuk teks PDF maksimal 2 halaman pertama) secara otomatis mengekstrak usulan:
  - **Nomor Surat Masuk** & **Tanggal Surat** (dikonversi otomatis ke format tanggal standar).
  - **Perihal / Hal Surat** (mendukung teks multi-baris).
  - **Instansi Pengirim** (dicocokkan otomatis dengan daftar instansi yang dikelola admin).
  - **Tembusan** (ditampilkan sebagai *textarea* agar mudah diedit sebelum dicetak ke Surat Balasan).
  - **Bidang Tujuan** & **Daftar Barang** (nama barang, jumlah, dan satuan).
- Seluruh hasil OCR bersifat draf dan dapat diperiksa maupun disunting langsung oleh admin.

### 2. Pencatatan Multi-Barang & Penyimpanan Draf Otomatis
- Satu surat masuk (`SuratId`) dapat menampung **banyak baris barang** sekaligus (dengan kolom Nama Barang, Merk/Tipe opsional, Jumlah, dan Satuan).
- Admin dapat melampirkan **dokumen surat masuk** serta hingga **10 foto BMN** per unggahan (gambar otomatis dikompresi di browser sebelum dikirim).
- **Draf form otomatis:** Isian teks pada form Tambah BMN, Surat Balasan, dan Kirim ke Bidang tersimpan otomatis di `localStorage` / `sessionStorage`, sehingga data tidak hilang jika modal tertutup atau halaman dimuat ulang.
- Setelah disimpan, seluruh barang berstatus **Menunggu Dikirim** dan tampil berkelompok per surat di halaman **BMN Masuk**.

### 3. Pembuatan Surat Balasan (Opsional)
- Pada kartu surat aktif di **BMN Masuk**, admin dapat menekan **Buat Surat Balasan**.
- Admin mengisi **Nomor Surat Balasan resmi**, **Tanggal Surat**, **Instansi/Jabatan Pengirim**, serta **Kota Tujuan**, lalu membuat draf dokumen (Google Docs pada mode produksi atau pratinjau dokumen pada mode demo) beserta tabel lampiran barang dan daftar tembusan.
- Setelah Surat Balasan dibuat, tersedia tombol pintas untuk langsung melanjutkan ke proses **Kirim ke Bidang**.

### 4. Distribusi ke Bidang & Pembuatan BAST
- Admin menekan **Kirim ke Bidang** pada surat yang masih memiliki barang berstatus *Menunggu*:
  - **Mode Satu Bidang:** Seluruh barang pada surat dikirim ke satu bidang tujuan dengan **1 BAST**.
  - **Mode Multi-Bidang (Berbeda-beda per Bidang):** Admin dapat mengarahkan tiap barang—atau bahkan **memecah jumlah satu jenis barang**—ke beberapa bidang tujuan sekaligus (total alokasi wajib sama dengan jumlah barang asal). Sistem membuat **1 BAST terpisah untuk tiap bidang**.
- Setiap formulir BAST per bidang mencakup:
  - **Tanggal BAST**, **Nomor BAST** (opsional), **Penerima Bidang**, **Catatan Serah Terima**, serta **Keterangan per Barang** untuk kolom keterangan pada dokumen BAST.
  - Tombol **Buat Draf BAST** per bidang (dapat dibuat parsial tanpa mengubah status BMN terlebih dahulu).
  - Unggahan file **Surat BAST** dan **Foto Serah Terima**.
- Setelah dikonfirmasi, status barang berubah menjadi **Terkirim**. Jika baru sebagian barang terkirim, surat berstatus **Sebagian Terkirim** dan tetap berada di **BMN Masuk** sampai seluruh barang selesai didistribusikan.

### 5. Pemindahan ke Arsip, e-Sign & Galeri Foto
- Begitu **seluruh barang** dalam satu surat berstatus **Terkirim**, surat otomatis berpindah dari **BMN Masuk** ke halaman **Arsip**.
- Melalui tombol **Detail** pada arsip, admin dapat:
  - Melihat riwayat lengkap surat, rincian barang, serta data BAST per bidang.
  - Menambah **Foto BMN** tambahan ke galeri surat.
  - Mengunggah dokumen **e-Sign** (Surat Balasan bertanda tangan elektronik maupun BAST bertanda tangan elektronik), yang otomatis menggantikan versi draf sebelumnya.
  - Membuka **Pratinjau Dokumen** langsung di dalam modal (gambar maupun PDF).

### 6. Pencarian Arsip Pintar & Pengurutan
- Halaman **Arsip** menyediakan **pencarian instan multi-kata** lintas seluruh kolom (nomor surat, perihal, nama barang, bidang, penerima, nomor BAST, catatan, hingga petugas) lengkap dengan *highlight* kata kunci.
- Tersedia filter berdasarkan **Bidang**, **Status**, dan **Rentang Tanggal Masuk**, serta **7 opsi sortir** (Tanggal Masuk terbaru/terlama, Tanggal Surat terbaru/terlama, Nomor Surat A–Z/Z–A, dan Terakhir Diperbarui) dengan paginasi *Muat lebih banyak*.

### 7. Pelaporan (Filter, Ekspor Excel & Cetak PDF)
- Halaman **Laporan** mendukung filter berdasarkan **Periode** (*Semua Periode*, *Bulanan*, *Tahunan*), **Bulan**, **Tahun**, **Bidang**, dan **Status**, serta tombol **"Pakai Filter Arsip"** untuk menyalin filter aktif dari halaman Arsip.
- **Ringkasan & Pratinjau:** Menampilkan total jenis barang, total unit, jumlah terkirim, jumlah menunggu, dan tabel pratinjau 12 kolom.
- **Ekspor Excel (`.xlsx`):** Menggunakan **SheetJS** untuk menghasilkan file Excel berisi 2 sheet (`Info Laporan` + `BMN Masuk` 19 kolom lengkap).
- **Cetak / Simpan PDF:**
  - **Cetak Laporan Umum:** Menghasilkan halaman cetak A4 *landscape* lengkap dengan kop laporan, tabel rincian, ringkasan, waktu cetak, nama pencetak, dan kolom tanda tangan.
  - **Cetak Laporan Per Bidang:** Menghasilkan laporan terpisah untuk setiap bidang yang memiliki data terfilter, masing-masing dimulai pada halaman baru (*page break*).

---

## Fitur Tambahan & Keamanan

- **Beranda & Analitik:** Menampilkan sapaan pengguna, 4 kartu statistik utama (*Jenis BMN*, *Total Unit*, *Menunggu*, *Terkirim*), grafik batang **Chart.js** distribusi unit per bidang (**BIN**, **INTEL**, **PIDUM**, **PIDSUS**, **DATUN**, **PAPBB**), dan 6 aktivitas terbaru.
- **Pengaturan Lengkap:**
  - **Admin:** Mengelola *Koneksi Server*, *Subjudul Aplikasi*, *Identitas Pimpinan/Penanda Tangan*, *Pihak Pertama BAST*, *Daftar Instansi Pengirim*, *Akun Pengguna* (Admin/User), *Data Bidang* (termasuk Nama, NIP, NRP, Pangkat Kasi), dan *Log Aktivitas* (200 aktivitas terakhir).
  - **Semua Pengguna:** Mengganti password akun masing-masing.
- **Sesi 24 Jam & Auto-Login Beranda:** Sesi tersimpan persisten dengan *sliding expiry* 24 jam. Saat pengguna membuka aplikasi kembali dalam kondisi masih login, aplikasi langsung masuk ke **Beranda** tanpa menampilkan layar login terlebih dahulu.
- **PWA Fullscreen:** Mendukung instalasi ke layar utama (*Add to Home Screen*) dengan tampilan `fullscreen`, *safe-area inset*, dan *Service Worker* (`sw.js`).

---

## Teknologi yang Digunakan

- **Frontend:** Vanilla JavaScript (ES5/ES6 IIFE), HTML5, CSS3, Tailwind CSS (CDN)
- **Ikon & Visualisasi:** Lucide Icons, Chart.js
- **OCR & Dokumen:** Tesseract.js, PDF.js, SheetJS (`xlsx`)
- **PWA:** Web App Manifest (`display: fullscreen`), Service Worker (`sw.js`)
- **Backend Produksi (Opsional/Terpisah):** Google Apps Script Web App (`/exec`) + Google Sheets + Google Drive

---

## Struktur Proyek

```text
.
├── .github/workflows/pages.yml   # Workflow deploy otomatis Mode Demo ke GitHub Pages
├── assets/                       # Ikon PWA (192, 512, maskable, apple-touch, favicon) & banner
├── docs/                         # Aset dokumentasi (showcase-promo.jpg & demo-button.png)
├── index.html                    # Markup SPA & seluruh modal aplikasi
├── app.js                        # Logika aplikasi frontend + Mode Demo lokal
├── ocr.js                        # Parser teks OCR surat masuk (UMD)
├── styles.css                    # Gaya kustom & print stylesheet A4 landscape
├── sw.js                         # Service Worker PWA
├── manifest.json                 # Web App Manifest
├── config.example.js             # Contoh konfigurasi URL backend (kosong = Mode Demo)
├── .env.example                  # Contoh variabel environment
└── _headers                      # Header keamanan & cache untuk Cloudflare Pages
```

---

## Cara Menjalankan di Lokal

### 1. Mode Demo (Tanpa Backend)
Aplikasi statis dapat langsung dijalankan di browser melalui server statis apa pun:

```bash
# Salin konfigurasi contoh (biarkan APPS_SCRIPT_URL kosong untuk mode demo)
cp config.example.js config.js

# Jalankan server lokal (contoh menggunakan Node atau Python)
npx serve .
# atau
python -m http.server 8080
```

Buka `http://localhost:8080/?demo=1` di browser, lalu klik **"Isi Otomatis Akun Demo"** → **Masuk**.

### 2. Mode Produksi (Terhubung ke Backend Apps Script)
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
