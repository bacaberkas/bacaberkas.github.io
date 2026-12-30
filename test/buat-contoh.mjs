// Membuat PDF contoh berisi data FIKTIF untuk menguji program.
import { writeFileSync } from 'node:fs';

const pages = [
  ['GUEST FOLIO', 'Guest Name : MRS. Siti, Contoh Lestari', 'Room No. : 0000', 'Bill No : 1001 / 1'],
  ['ID Pesanan Agoda 1000000001 - DIKONFIRMASI', 'agoda Booking confirmation', 'Customer First Name Siti'],
  ['PROVINSI CONTOH', 'KOTA FIKTIF', 'NIK : 9901015708900001', 'Nama : SITI CONTOH LESTARI', 'Tempat/Tgl Lahir : FIKTIF, 17-08-1990', 'Jenis Kelamin : PEREMPUAN', 'Alamat : JL. MAWAR NO 1', 'RT/RW : 001/002', 'Kel/Desa : SUKACONTOH', 'Kecamatan : PERCOBAAN', 'Kewarganegaraan : WNI'],
];

// isi: perintah teks PDF per halaman; ukuran: lebar dan tinggi halaman.
function tulis(nama, isi, ukuran) {
const objs = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
const kids = isi.map((body) => {
  const id = objs.length + 1;
  objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${ukuran}]/Resources<</Font<</F1 3 0 R>>>>/Contents ${id + 1} 0 R>>`, `<</Length ${body.length}>>\nstream\n${body}\nendstream`);
  return `${id} 0 R`;
});
objs[1] = `<</Type/Pages/Kids[${kids.join(' ')}]/Count ${kids.length}>>`;

let pdf = '%PDF-1.4\n';
const offsets = objs.map((o, i) => {
  const at = pdf.length;
  pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  return at;
});
const xref = pdf.length;
pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
writeFileSync(new URL(nama, import.meta.url), pdf);
}

tulis('./contoh.pdf', pages.map((lines) => `BT /F1 20 Tf 32 TL 40 440 Td ${lines.map((l) => `(${l}) Tj T*`).join(' ')} ET`), '600 480');

// Jurnal fiktif: [ukuran huruf, x, y, teks].
const jurnal = (kepala, judul, penulis, abstrak) => {
  const baris = [[9, 60, 800, kepala], ...judul.map((s, i) => [17, 70, 750 - i * 21, s]), [11, 120, 700, penulis], [9, 160, 684, 'Universitas Contoh, Indonesia'],
    [10, 280, 650, 'Abstrak'], ...abstrak.map((s, i) => [10, 70, 634 - i * 13, s]), [10, 70, 580, 'Kata kunci: contoh, fiktif'], [11, 60, 550, 'PENDAHULUAN'],
    ...Array.from({ length: 30 }, (_, i) => [10, i < 15 ? 60 : 310, 530 - (i % 15) * 14, 'Kalimat isi artikel contoh yang fiktif ini.'])];
  return [baris, [[10, 60, 780, 'METODE'], [10, 60, 760, 'Halaman kedua artikel contoh.']]].map((h) => h.map(([u, x, y, s]) => `BT /F1 ${u} Tf ${x} ${y} Td (${s}) Tj ET`).join('\n'));
};
tulis('./contoh-jurnal-1.pdf', jurnal('Jurnal Contoh Pariwisata Vol. 8 No. 2, Juli 2023, hal. 101-115   https://doi.org/10.5555/contoh.2023.0801', ['Pengaruh Kualitas Layanan terhadap', 'Loyalitas Tamu Hotel'],
  'Rahma Contoh1*, Bagas Fiktif2', ['Penelitian ini menguji pengaruh kualitas layanan terhadap loyali-', 'tas tamu hotel dengan 120 responden.']), '595 842');
tulis('./contoh-jurnal-2.pdf', jurnal('Jurnal Contoh Pendidikan Vol. 3 No. 4, 2021', ['Persepsi Mahasiswa terhadap', 'Pembelajaran Daring'],
  'Sinta Umpama, Lia Misal', ['Studi ini menggambarkan persepsi mahasiswa', 'terhadap pembelajaran daring.']), '595 842');
