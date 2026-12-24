# Baca Berkas

Membaca PDF berkas tamu (folio, voucher, KTP/paspor/SIM) di browser dengan PaddleOCR. Kiri dokumen, kanan data,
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

    npm test

## Susunan kode

| Berkas | Isi |
|---|---|
| `app.js` | Tampilan dan tombol |
| `reader.js` | PDF menjadi satu baris data |
| `ocr.js` | PaddleOCR dan potongan foto |
| `parser.js`, `wilayah.js` | Teks menjadi data (fungsi murni, dites) |
| `drive.js` | Google Drive |
| `i18n.js` | Terjemahan Inggris; teks Indonesia di kode menjadi kuncinya |
| `xlsx.js` | Penulis Excel |
