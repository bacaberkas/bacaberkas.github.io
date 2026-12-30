// Bahasa tampilan. Teks Indonesia di kode menjadi kuncinya; di sini hanya terjemahan Inggrisnya.
// Isi dokumen dan data tamu tidak pernah diterjemahkan.
export const EN = {
  // Kepala halaman dan proses baca
  'Cek': 'Check',
  'Hasil': 'Results',
  'Mulai baru': 'Start over',
  'Alt + ↑ / ↓ untuk pindah file': 'Alt + ↑ / ↓ to change file',
  'Bisa dipakai dengan keyboard?': 'Can I use it with a keyboard?',
  'Bisa. Tab untuk berpindah tombol dan Enter untuk menekannya. Setelah file dibaca: Alt + ↑ / ↓ untuk pindah file, Alt + 1 untuk halaman Cek, Alt + 2 untuk halaman Hasil. Di Mac, tombol Alt bernama Option. Di Safari, pakai Option + Tab untuk berpindah tombol.': 'Yes. Use Tab to move between buttons and Enter to press them. After files are read: Alt + ↑ / ↓ changes file, Alt + 1 opens the Check page, Alt + 2 opens the Results page. On a Mac, the Alt key is called Option. In Safari, use Option + Tab to move between buttons.',
  'Tema:': 'Theme:', 'Sistem': 'System', 'Terang': 'Light', 'Gelap': 'Dark',
  'Riwayat update': 'Update history',
  'Proses membaca': 'Reading progress',
  'Versi baru tersedia. Download hasil Anda dulu, lalu muat ulang halaman.': 'A new version is available. Download your results first, then reload the page.',
  'Tutup': 'Close',
  '{done}/{total} dicek': '{done}/{total} checked',
  '{n} detik': '{n} sec',
  '{m} menit {n} detik': '{m} min {n} sec',
  '· sisa sekitar {waktu}': '· about {waktu} left',
  '· sisa beberapa detik': '· a few seconds left',
  'Membaca file ke-{file} ({n} dari {total}), {tahap}': 'Reading file {file} ({n} of {total}), {tahap}',
  'mengambil file': 'fetching file',
  'halaman {n}/{total}': 'page {n}/{total}',
  'Menghentikan…': 'Stopping…',
  'Dihentikan.': 'Stopped.',
  'Dihentikan: Google Drive menolak {n} unduhan berturut-turut, biasanya karena terlalu banyak unduhan dari jaringan ini. Coba lagi beberapa jam lagi, atau unduh folder dari Drive lalu pilih PDF-nya lewat tombol pilih file.': 'Stopped: Google Drive refused {n} downloads in a row, usually because of too many downloads from this network. Try again in a few hours, or download the folder from Drive and choose the PDFs from your computer.',
  'File ke-{dari} sampai {sampai} dari {total}: {n} berhasil dibaca.': 'Files {dari} to {sampai} of {total}: {n} read successfully.',
  'Belum ada file yang selesai dibaca.': 'No files have been read yet.',
  '{n} gagal: {daftar}.': '{n} failed: {daftar}.',
  'Lanjut file {dari}–{sampai}': 'Continue with files {dari}–{sampai}',
  'Hanya ada {n} file, tidak bisa mulai dari file ke-{dari}.': 'There are only {n} files, so reading cannot start from file {dari}.',

  // Halaman awal
  'Data hanya ada selama tab ini terbuka. Tidak ada yang disimpan.': 'Data exists only while this tab is open. Nothing is stored.',
  'Maksimal 100 PDF per sesi (urut nama). Setelah selesai, Download Excel lalu lanjut ke file berikutnya.': 'Up to 100 PDFs per session (sorted by name). When done, download the Excel file and continue with the next files.',
  'Jumlah file yang dibaca': 'Number of files to read',
  'Mulai dari file ke- (untuk melanjutkan)': 'Start from file number (to continue)',
  'Baca data dari PDF': 'Read data from PDFs',
  'Mau baca apa?': 'What do you want to read?',
  'Jurnal': 'Journal articles',
  'Judul, penulis, tahun, DOI, abstrak': 'Title, authors, year, DOI, abstract',
  'Tamu hotel': 'Hotel guests',
  'NIK, nama, alamat, ID pemesanan': 'ID number, name, address, booking ID',
  'Kalau jurnalnya punya DOI, hanya nomor DOI itu yang dikirim ke Crossref untuk mengambil data resminya.': 'If an article has a DOI, only that DOI is sent to Crossref to get its official details.',
  'Taruh file PDF di sini': 'Drop PDF files here',
  'Pilih dari komputer': 'Choose from computer',
  'Atau link folder Google Drive': 'Or a Google Drive folder link',
  'Hanya file PDF yang bisa dibaca.': 'Only PDF files can be read.',
  'Baca folder': 'Read folder',
  'Folder tertutup? Login Google': 'Private folder? Sign in with Google',
  'Link folder tidak dikenali.': 'Folder link not recognized.',
  'Login Google belum diatur (lihat README). Sementara pakai pilihan file.': 'Google sign-in is not set up yet (see README). Choose files from your computer for now.',
  'Tanya jawab': 'Questions and answers',
  'Apakah data saya disimpan?': 'Is my data stored?',
  'Tidak. PDF dibaca di browser Anda dan hasilnya hilang saat tab ditutup. Browser hanya mengingat pilihan tema, bahasa, dan nomor versi update yang sudah Anda baca. Untuk statistik pemakaian, tombol yang ditekan, jumlah file, lama membaca, dan jenis perangkat dikirim ke Umami (server di Uni Eropa), tanpa isi dokumen, nama file, atau cookie. Khusus jurnal, nomor DOI dikirim ke Crossref untuk mengambil data resmi terbitannya.': 'No. PDFs are read in your browser and the results are gone when the tab closes. The browser only remembers your theme, your language, and the last update you have read. For usage statistics, the buttons pressed, number of files, reading time, and device type are sent to Umami (servers in the European Union), without document contents, file names, or cookies. For journal articles only, the DOI is sent to Crossref to get the official publication details.',
  'File apa yang bisa dibaca?': 'Which files can be read?',
  'Jurnal: PDF artikel, termasuk hasil scan. Tamu hotel: PDF hasil scan yang berisi KTP, paspor, atau SIM, serta voucher pemesanan.': 'Journal articles: article PDFs, including scans. Hotel guests: scanned PDFs containing an Indonesian ID card (KTP), passport, or driving licence (SIM), plus the booking voucher.',
  'Apakah hasilnya pasti benar?': 'Are the results always correct?',
  'Tidak. Foto yang buram atau tertutup bisa salah terbaca, dan tata letak tiap jurnal berbeda. Cocokkan hasilnya dengan dokumen sebelum dipakai.': 'No. Blurry or covered photos can be misread, and every journal has a different layout. Compare the results with the document before using them.',
  'Kenapa folder Drive saya gagal dibaca?': 'Why can my Drive folder not be read?',
  'Pastikan aksesnya "Siapa saja yang memiliki link", atau pakai Login Google. Google juga bisa menolak sementara bila unduhan terlalu banyak; pilih PDF dari komputer sebagai gantinya.': 'Make sure access is set to "Anyone with the link", or sign in with Google. Google may also refuse temporarily after too many downloads; choose the PDFs from your computer instead.',

  // Halaman cek
  'Daftar file': 'File list',
  'Dicek': 'Checked',
  'Dokumen': 'Document',
  'Halaman dokumen': 'Document page',
  'Perkecil': 'Zoom out',
  'Perbesar': 'Zoom in',
  'Putar': 'Rotate',
  'Sebelumnya': 'Previous',
  'Berikutnya': 'Next',
  'Sudah dicek, lanjut': 'Checked, next',
  'folder {nama}': 'folder {nama}',
  'registrasi': 'registration',
  'paspor': 'passport',
  'lain': 'other',
  'NIK / No. Paspor / No. SIM': 'NIK / Passport no. / Licence no.',
  'Nama': 'Name',
  'Alamat': 'Address',
  'ID Pemesanan': 'Booking ID',
  'Potongan foto nama': 'Photo crop of the name',
  'Potongan foto NIK': 'Photo crop of the ID number',
  'Potongan foto alamat': 'Photo crop of the address',
  'Tersalin': 'Copied',
  'Gagal': 'Failed',

  // Jurnal
  'Jurnal {n} dari {total}': 'Article {n} of {total}',
  'Halaman {n}': 'Page {n}',
  'Judul': 'Title', 'Penulis': 'Authors', 'Tahun': 'Year', 'Nama jurnal': 'Journal', 'Volume(nomor), halaman': 'Volume(issue), pages', 'DOI': 'DOI', 'Abstrak': 'Abstract',
  'Metode': 'Method', 'Hasil penelitian': 'Findings', 'Catatan': 'Notes',
  'Isi sendiri (opsional)': 'Fill in yourself (optional)',
  'Diisi dari data resmi DOI': 'Filled in from the official DOI record',
  'Tanpa DOI': 'No DOI',
  'Tanpa DOI: cocokkan semua kolom dengan PDF': 'No DOI: compare every field with the PDF',
  'Data resmi DOI tidak cocok dengan judul di PDF: cek semua kolom': 'The official DOI record does not match the title in the PDF: check every field',
  'Data resmi DOI tidak bisa diambil: cocokkan semua kolom dengan PDF': 'The official DOI record could not be fetched: compare every field with the PDF',
  'Sepertinya bukan jurnal. Untuk KTP atau voucher, pilih Tamu hotel di halaman awal': 'This does not look like a journal article. For ID cards or vouchers, choose Hotel guests on the start page',
  'Judul tidak terbaca': 'Title not readable',
  'Penulis tidak terbaca': 'Authors not readable',
  'Abstrak tidak terbaca': 'Abstract not readable',
  'Salin daftar pustaka': 'Copy reference list',

  // Peringatan dari parser.js
  'NIK harus 16 digit': 'NIK must have 16 digits',
  'Tanggal di dalam NIK tidak masuk akal': 'The date inside the NIK is not valid',
  'Tanggal lahir tidak terbaca, NIK belum bisa divalidasi': 'Date of birth not readable, so the NIK cannot be validated yet',
  'NIK tidak cocok dengan tanggal lahir': 'NIK does not match the date of birth',
  'NIK tidak cocok dengan jenis kelamin': 'NIK does not match the gender',
  'Nomor paspor gagal cek kode MRZ': 'Passport number failed the MRZ check',
  'Tanggal lahir gagal cek kode MRZ': 'Date of birth failed the MRZ check',
  'Identitas dari SIM: nomor di atas nomor SIM, bukan NIK': 'Identity taken from a driving licence: this is the licence number, not the NIK',
  'KTP/paspor/SIM tidak ditemukan': 'No ID card, passport, or driving licence found',
  'NIK tidak terbaca, ketik dari foto': 'NIK not readable, type it from the photo',
  'NIK meragukan: cek manual dengan foto': 'NIK is uncertain: check it against the photo',
  'Cocokkan NIK angka per angka dengan foto': 'Compare the NIK digit by digit with the photo',
  'Nama di dokumen beda dengan tamu "{kutipan}"': 'Name on the document differs from guest "{kutipan}"',
  'Nama tidak terbaca': 'Name not readable',
  'Nama meragukan: cocokkan dengan foto': 'Name is uncertain: compare it with the photo',
  'Alamat meragukan: cocokkan dengan foto': 'Address uncertain: compare with the photo',
  'Nama daerah belum dikoreksi (daftar wilayah gagal dimuat): cocokkan alamat dengan foto': 'Area names not corrected (the region list failed to load): compare the address with the photo',
  'ID pemesanan tidak terbaca': 'Booking ID not readable',
  'Sudah dicek': 'Checked',
  'Belum dicek': 'Not checked',

  // Tabel hasil
  'Tampilkan': 'Show',
  'Semua': 'All',
  'Perlu dicek': 'Needs checking',
  'Tanpa identitas': 'No ID document',
  'Copy semua': 'Copy all',
  'No Bill': 'Bill no.',
  'Nama Tamu': 'Guest name',
  'NIK / No Paspor': 'NIK / Passport no.',
  '{n} dari {total} ditampilkan. Excel dan Copy tetap memuat semua.': 'Showing {n} of {total}. Excel and Copy still include everything.',
  'Tersalin.': 'Copied.',
  'Gagal menyalin. Coba lagi.': 'Could not copy. Try again.',
  'Masih ada yang belum dicek. Lanjutkan?': 'Some files have not been checked yet. Continue?',
  'Sudah Download Excel? Hasil sesi ini akan dihapus dari layar.': 'Have you downloaded the Excel file? The results of this session will be cleared from the screen.',
  'Sudah Download Excel? Hasil sesi ini akan dihapus.': 'Have you downloaded the Excel file? The results of this session will be deleted.',

  // Riwayat update dan Google Drive
  'Berhasil': 'Done',
  'Belum berhasil / perlu dicek': 'Not working yet / needs checking',
  'Google Drive menolak ({kode})': 'Google Drive refused the request ({kode})',
  'Tidak ada PDF di folder itu maupun subfoldernya.': 'There are no PDFs in that folder or its subfolders.',
  'Tidak ada PDF, atau folder tidak publik. Coba login Google.': 'No PDFs found, or the folder is not public. Try signing in with Google.',
  'Login Google belum termuat. Cek internet lalu coba lagi.': 'Google sign-in has not loaded. Check your connection and try again.',
  'Login dibatalkan.': 'Sign-in cancelled.',
  'Login Google gagal ({kode}). Coba klik lagi.': 'Google sign-in failed ({kode}). Try clicking again.',
};

let lang = 'id';
try { if (globalThis.localStorage?.getItem('bahasa') === 'en') lang = 'en'; } catch { /* penyimpanan diblokir */ }

export function t(text, vars = {}) {
  return ((lang === 'en' && EN[text]) || text).replace(/\{(\w+)\}/g, (all, key) => vars[key] ?? all);
}

// Peringatan parser bisa memuat nama tamu dalam tanda kutip; nama itu dibiarkan apa adanya.
export function tWarning(text) {
  const kutipan = text.match(/"(.*)"$/)?.[1];
  return kutipan === undefined ? t(text) : t(text.replace(/"(.*)"$/, '"{kutipan}"'), { kutipan });
}

export function setLang(value) {
  lang = value;
  try { globalThis.localStorage?.setItem('bahasa', value); } catch { /* berlaku sampai tab ditutup */ }
}

if (globalThis.document) {
  // Teks tetap di index.html dikumpulkan sekali, sebelum ada data tamu di halaman.
  const spots = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode, text = node.data.trim();
    if (Object.hasOwn(EN, text)) spots.push(() => { node.data = `${t(text)} `; });
  }
  for (const el of document.body.querySelectorAll('[aria-label], [alt]')) {
    for (const name of ['aria-label', 'alt']) {
      const text = el.getAttribute(name);
      if (text && Object.hasOwn(EN, text)) spots.push(() => el.setAttribute(name, t(text)));
    }
  }
  const apply = () => {
    document.documentElement.lang = lang;
    spots.forEach((f) => f());
  };
  if (lang === 'en') apply();
  document.getElementById('lang').addEventListener('click', () => {
    setLang(lang === 'en' ? 'id' : 'en');
    apply();
    document.dispatchEvent(new Event('bahasa')); // app.js menggambar ulang bagian yang berubah-ubah
  });
}
