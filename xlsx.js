// Penulis .xlsx minimal. Semua sel ditulis sebagai teks, jadi NIK 16 digit tidak berubah.
const enc = new TextEncoder();
const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = (b) => (b.reduce((c, x) => CRC[(c ^ x) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
const le = (...pairs) => new Uint8Array(pairs.flatMap(([v, n]) => Array.from({ length: n }, (_, i) => (v >>> (8 * i)) & 255)));

function zip(files) {
  const parts = [], dir = [];
  let offset = 0;
  for (const [name, body] of files) {
    const n = enc.encode(name), d = enc.encode(body), crc = crc32(d);
    const local = le([0x04034b50, 4], [20, 2], [0, 2], [0, 2], [0, 2], [33, 2], [crc, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]);
    dir.push(le([0x02014b50, 4], [20, 2], [20, 2], [0, 2], [0, 2], [0, 2], [33, 2], [crc, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2], [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), n);
    parts.push(local, n, d);
    offset += local.length + n.length + d.length;
  }
  const size = dir.reduce((a, p) => a + p.length, 0);
  const end = le([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]);
  return [...parts, ...dir, end];
}

const esc = (s) => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NS = 'http://schemas.openxmlformats.org';

// widths: [[kolom awal, kolom akhir, lebar], ...]
export function xlsx(rows, name = 'Data Tamu', widths = [[1, 1, 8], [2, 6, 24], [7, 7, 50]]) {
  const sheet = rows.map((r) => `<row>${r.map((v) => `<c t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join('')}</row>`).join('');
  return new Blob(zip([
    ['[Content_Types].xml', `<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`],
    ['_rels/.rels', `<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', `<worksheet xmlns="${NS}/spreadsheetml/2006/main"><cols>${widths.map(([a, b, w]) => `<col min="${a}" max="${b}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${sheet}</sheetData></worksheet>`],
  ]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// Isi sel untuk ditempel ke Excel/Sheets. Awalan ' menjaga NIK tetap teks dan mencegah isian menjadi rumus;
// tanda kutip di awal ikut dijaga karena Excel membuangnya, sehingga "=1+1" bisa menjadi rumus.
export const selTempel = (v) => String(v).replace(/[\t\r\n]+/g, ' ').trim().replace(/^(?=[=+\-@"＝＋－＠]|\d{12,}$)/, "'");
