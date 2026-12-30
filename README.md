# Baca Berkas

Membaca PDF jurnal (judul, penulis, DOI, abstrak) atau berkas tamu hotel (folio, voucher, KTP/paspor/SIM) di browser. Hasil scan dibaca dengan PaddleOCR. Kiri dokumen, kanan data,
lalu Download Excel atau Copy semua. Tidak ada database; data hilang saat tab ditutup.

## Coba di laptop (tanpa Google)

    node serve.mjs

Buka http://localhost:5178 di Chrome, lalu pilih file PDF.

## Aktifkan baca dari Google Drive (sekali saja)

1. Buka https://console.cloud.google.com dan buat project baru.
2. APIs & Services > Library > aktifkan **Google Drive API**.
3. APIs & Services > OAuth consent screen: pilih External, isi nama aplikasi,
   lalu tambahkan email pemakai di bagian **Test users** (maksimal 100).
4. Credentials > Create credentials > OAuth client ID > Web application.
   Di **Authorized JavaScript origins** tambahkan `http://localhost:5178`
   dan alamat hosting (contoh `https://namaanda.github.io`).
5. Salin Client ID ke `config.js`.

Akses yang diminta hanya baca (`drive.readonly`). Saat login, Google menampilkan
peringatan "aplikasi belum diverifikasi"; itu wajar untuk aplikasi pribadi.

## Tanpa login (folder publik)

Credentials > Create credentials > API key. Batasi ke **Google Drive API** dan alamat program
(HTTP referrer), lalu salin ke `API_KEY` di `config.js`. Hanya folder "Anyone with the link" yang
terbaca, dan siapa pun yang punya link itu bisa melihat isinya.

## Online dan update

Unggah **isi folder ini** ke repository GitHub, lalu hubungkan ke GitHub Pages,
Netlify, atau Cloudflare Pages. Jangan pernah memasukkan PDF tamu ke repository.

Setiap rilis: naikkan angka di `version.json`. Tab yang masih terbuka akan
menampilkan "Versi baru tersedia".

Nama wilayah: `vendor/wilayah.json`, diolah dari github.com/cahyadsn/wilayah (MIT, lihat `vendor/LICENSE-wilayah`).

## Tes

    npm test            # fungsi murni, kurang dari satu detik
    npm run test:alur   # alur utama di Chrome sungguhan: pilih file, baca, cek, hasil, Excel

GitHub menjalankan keduanya setiap ada push atau pull request (`.github/workflows/tes.yml`).

## PaddleOCR (`vendor/paddle`)

| Berkas | Asal |
|---|---|
| `paddle.mjs`, `assets/worker-entry-*.js` | npm `@paddleocr/paddleocr-js` 0.4.2 (`paddle.mjs` = `dist/index.mjs` yang sudah dibundel) |
| `ort/ort-wasm-simd-threaded.jsep.*` | npm `onnxruntime-web` 1.31.1, folder `dist` (JS di dalam PaddleOCR dibangun dengan 1.24.3; pasangan ini sudah diuji jalan) |
| `det.tar`, `rec.tar` | Model `PP-OCRv6_small_det` dan `PP-OCRv6_small_rec` |

Hanya varian `jsep` yang dipakai, baik dengan WebGPU maupun prosesor; varian `ort-wasm` lain tidak perlu disalin.
Aturan `'unsafe-eval'` di `index.html` dibutuhkan OpenCV di dalam PaddleOCR (`new Function`).

Memperbarui: ganti semua berkas di atas dari versi yang sepasang, sesuaikan nama `worker-entry-*` di `ocr.js`,
lalu baca `test/contoh.pdf` di Chrome dan pastikan datanya tetap sama.

## Susunan kode

| Berkas | Isi |
|---|---|
| `app.js` | Tampilan dan tombol |
| `reader.js` | PDF menjadi satu baris data |
| `ocr.js` | PaddleOCR dan potongan foto |
| `kotak.js` | Letak kotak teks menjadi baris KTP dan sorotan (fungsi murni, dites) |
| `parser.js`, `wilayah.js` | Teks menjadi data (dites) |
| `jurnal.js` | Halaman depan jurnal menjadi data, dan daftar pustaka (fungsi murni, dites) |
| `crossref.js` | Data resmi terbitan; hanya nomor DOI yang dikirim |
| `drive.js` | Google Drive |
| `i18n.js` | Terjemahan Inggris; teks Indonesia di kode menjadi kuncinya |
| `bingkai.js` | Menyembunyikan halaman bila dimuat di dalam situs lain |
| `theme.js` | Tema: ikut sistem, terang, atau gelap |
| `stats.js` | Statistik pemakaian anonim (Umami), tanpa data tamu |
| `xlsx.js` | Penulis Excel |
