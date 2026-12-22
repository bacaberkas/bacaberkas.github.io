// Membuat PDF contoh berisi data FIKTIF untuk menguji program.
import { writeFileSync } from 'node:fs';

const pages = [
  ['GUEST FOLIO', 'Guest Name : MRS. Siti, Contoh Lestari', 'Room No. : 0000', 'Bill No : 1001 / 1'],
  ['ID Pesanan Agoda 1000000001 - DIKONFIRMASI', 'agoda Booking confirmation', 'Customer First Name Siti'],
  ['PROVINSI CONTOH', 'KOTA FIKTIF', 'NIK : 9901015708900001', 'Nama : SITI CONTOH LESTARI', 'Tempat/Tgl Lahir : FIKTIF, 17-08-1990', 'Jenis Kelamin : PEREMPUAN', 'Alamat : JL. MAWAR NO 1', 'RT/RW : 001/002', 'Kel/Desa : SUKACONTOH', 'Kecamatan : PERCOBAAN', 'Kewarganegaraan : WNI'],
];

const objs = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
const kids = pages.map((lines) => {
  const body = `BT /F1 20 Tf 32 TL 40 440 Td ${lines.map((l) => `(${l}) Tj T*`).join(' ')} ET`;
  const id = objs.length + 1;
  objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 480]/Resources<</Font<</F1 3 0 R>>>>/Contents ${id + 1} 0 R>>`, `<</Length ${body.length}>>\nstream\n${body}\nendstream`);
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
writeFileSync(new URL('./contoh.pdf', import.meta.url), pdf);
