// Semua jurnal di sini fiktif.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gabungBaris, sambung, uraiJurnal, judulCocok, peringatanJurnal, daftarPustaka, KOLOM, SENDIRI } from '../jurnal.js';
import { dataResmi } from '../crossref.js';
import { EN } from '../i18n.js';

const b = (text, x, y, h = 10, w = text.length * h * 0.5) => ({ text, x, y, x2: x + w, y2: y + h, page: 0 });
const isi = Array.from({ length: 12 }, (_, i) => b('Kalimat isi artikel yang panjangnya biasa saja', 50, 400 + i * 14));

test('jurnal Indonesia: semua kolom terbaca', () => {
  const { data, kotak } = uraiJurnal([[
    b('JURNAL CONTOH PARIWISATA', 50, 10, 24), b('Vol. 8 No. 2, Juli 2023, hal. 101-115', 50, 40), b('https://doi.org/10.5555/contoh.2023.0801.', 50, 52),
    b('Pengaruh Kualitas Layanan terhadap', 80, 90, 18), b('Loyalitas Tamu Hotel', 120, 112, 18),
    b('Rahma Contoh1*, Bagas Fiktif2, dan Lia Umpama1', 90, 140, 12), b('1Universitas Contoh, Indonesia', 100, 156),
    b('Abstrak', 260, 200, 10, 40), b('Penelitian ini menguji kuali-', 60, 214, 10, 440), b('tas layanan pada tahun 2019.', 60, 228, 10, 200), b('Kata kunci: layanan', 60, 242), ...isi,
  ]], 2026);
  assert.deepEqual(data, { judulArtikel: 'Pengaruh Kualitas Layanan terhadap Loyalitas Tamu Hotel', penulis: 'Rahma Contoh; Bagas Fiktif; Lia Umpama', tahun: '2023',
    jurnal: 'JURNAL CONTOH PARIWISATA', volume: '8(2), 101–115', doi: '10.5555/contoh.2023.0801', abstrak: 'Penelitian ini menguji kualitas layanan pada tahun 2019.' });
  assert.equal(kotak.judulArtikel.length, 2);
});

test('abstrak bersebelahan dengan info artikel; hanya kolomnya yang diambil', () => {
  const { data } = uraiJurnal([[
    b('Example Journal of Hospitality 14 (2022) 45-60', 50, 10), b('Digital Records in Small Hotels', 50, 50, 20), b('Alex Sample a, Jordan Placeholder b', 50, 80, 12), b('a Example University', 50, 96),
    b('ARTICLE INFO', 50, 140), b('ABSTRACT', 250, 140), b('Received 2 May 2021', 50, 156, 10, 120), b('This study describes three hotels.', 250, 156, 10, 260), b('Records', 50, 170, 10, 60), b('Staff saved time.', 250, 170, 10, 90), ...isi,
  ]], 2026);
  assert.equal(data.abstrak, 'This study describes three hotels. Staff saved time.');
  assert.equal(data.penulis, 'Alex Sample; Jordan Placeholder');
  assert.equal(data.judulArtikel, 'Digital Records in Small Hotels');
  assert.equal(data.jurnal, 'Example Journal of Hospitality');
  assert.equal(data.doi, '');
});

test('abstrak pendek di kiri judul yang ada di tengah', () => {
  const { data } = uraiJurnal([[b('Persepsi Mahasiswa Fiktif Daring', 50, 50, 18), b('Abstrak', 280, 100), b('Studi ini singkat.', 60, 114), b('Tamat.', 60, 128), b('Kata kunci: contoh', 60, 142), ...isi]]);
  assert.equal(data.abstrak, 'Studi ini singkat. Tamat.');
});

test('nama jurnal sebaris dengan alamat situs', () => {
  const nama = (teks) => uraiJurnal([[b(teks, 50, 10), ...isi]], 2026).data.jurnal;
  assert.equal(nama('Jurnal Contoh Vol. 8 No. 2, 2023 https://doi.org/10.5555/a'), 'Jurnal Contoh');
  assert.equal(nama('https://jurnal.contoh.test/index.php/jurnal'), '');
});

// Pola dari jurnal sungguhan, ditulis ulang dengan isi fiktif.
test('urutan teks acak, judul seukuran isi, nama diselingi kampus dan email', () => {
  const { data } = uraiJurnal([[
    b('Peran Contoh dalam Hal Fiktif..... 13431', 400, 1500, 12), b('Jurnal Contoh Ekonomi', 50, 10, 10), b('Vol. 9. No. 2 (2026)', 500, 10, 10),
    b('PERAN CONTOH DALAM HAL FIKTIF', 90, 50, 12), b('DAN HAL LAIN YANG DIBUAT', 100, 64, 12), b('Rahma Contoh1', 200, 100, 12), b('Universitas Contoh, Mataram, Indonesia', 150, 114, 12), b('rahma@contoh.test', 180, 128, 12),
    b('Bagas Fiktif2', 200, 150, 12), b('Universitas Contoh, Mataram, Indonesia', 150, 164, 12), b('bagas@contoh.test', 180, 178, 12),
    b('A B S T R A C T', 60, 200, 12), b('Abstrak', 60, 216, 12), b('Latar Belakang: isi pertama tahun 1999.', 60, 232, 12, 300), b('Hasil:', 60, 246, 12, 40), b('baik.', 160, 246, 12, 40), b('Keywords: contoh', 60, 262, 12),
    ...Array.from({ length: 14 }, (_, i) => b('Isi artikel yang menyebut tahun 2004 dan abstrak lain', 50, 300 + i * 16, 12)),
  ]], 2026);
  assert.deepEqual(data, { judulArtikel: 'PERAN CONTOH DALAM HAL FIKTIF DAN HAL LAIN YANG DIBUAT', penulis: 'Rahma Contoh; Bagas Fiktif', tahun: '2026', jurnal: 'Jurnal Contoh Ekonomi', volume: '9(2)', doi: '', abstrak: 'Latar Belakang: isi pertama tahun 1999. Hasil: baik.' });
});

test('tanpa judul Abstrak: paragraf di atas Keywords; DOI di halaman kedua', () => {
  const { data } = uraiJurnal([[
    b('Judul Artikel Contoh Yang Fiktif', 50, 40, 18), b('Alex Sample', 50, 66, 12), b('Example University', 50, 82, 12),
    b('First line of the study', 60, 130, 10, 400), b('second line of it', 60, 144, 10, 400), b('third line ends.', 60, 158, 10, 200), b('Keywords: sample', 60, 178), ...isi,
  ], [b('https://doi.org/10.5555/contoh.77', 50, 300), ...isi]]);
  assert.equal(data.abstrak, 'First line of the study second line of it third line ends.');
  assert.equal(data.doi, '10.5555/contoh.77');
});

test('huruf tebal yang ditulis berulang hanya dibaca sekali', () => {
  assert.deepEqual(gabungBaris([b('RINGKASAN', 0, 0), b('RINGKASAN', 1, 0), b('RINGKASAN', 0, 1), b('Isi', 0, 20)]).map((l) => l.text), ['RINGKASAN', 'Isi']);
});

test('baris raksasa di PDF rusak tidak membuat macet', () => {
  const mulai = performance.now();
  for (const s of ['a-', '10.1234/a.', 'http', 'jurnal ,', '1 ']) uraiJurnal([[b(s.repeat(50000), 0, 0), b('Abstrak', 0, 20), b(s.repeat(50000), 0, 40)]]);
  assert.ok(performance.now() - mulai < 2000);
});

test('halaman sampul dilewati, dan halaman kosong tidak membuat gagal', () => {
  const sampul = [b('Unduhan dari repositori contoh kampus', 50, 10, 30)];
  const depan = [b('Penerapan Check-in Mandiri Hotel', 50, 50, 20), b('Dimas Rekaan', 50, 80, 12), b('Abstract: Isi singkat.', 50, 120), ...isi];
  assert.equal(uraiJurnal([sampul, depan]).data.judulArtikel, 'Penerapan Check-in Mandiri Hotel');
  assert.equal(uraiJurnal([sampul, depan]).data.abstrak, 'Isi singkat.');
  assert.equal(uraiJurnal([[]]).data.judulArtikel, '');
  assert.equal(uraiJurnal([]).data.doi, '');
});

test('baris digabung per kolom dan potongan kata disambung', () => {
  assert.deepEqual(gabungBaris([b('Kolom', 0, 0), b('kiri', 28, 0), b('Kolom kanan', 200, 0)]).map((l) => l.text), ['Kolom kiri', 'Kolom kanan']);
  assert.equal(sambung(['pada anak-', 'anak dan orang tu-', 'a', 'di Asia-', 'Pasifik']), 'pada anak-anak dan orang tua di Asia-Pasifik');
});

test('data resmi hanya untuk artikel yang sama', () => {
  assert.ok(judulCocok('Digital Records in Small Hotels', 'DIGITAL RECORDS IN SMALL HOTELS: a case study'));
  assert.ok(!judulCocok('Deep Sea Fishing Methods', 'Digital Records in Small Hotels'));
  assert.ok(!judulCocok('', 'apa saja'));
});

test('Crossref: hanya DOI yang dikirim; gagal menjadi null', async (t) => {
  let diminta;
  t.mock.method(globalThis, 'fetch', async (url, o) => { diminta = [url, o]; return { ok: true, json: async () => ({ message: { title: ['Judul <i>Miring</i> &amp; Lain'], author: [{ given: 'Rahma', family: 'Contoh' }, { name: 'Tim Fiktif' }], issued: { 'date-parts': [[2023, 7]] }, 'container-title': ['Jurnal Contoh'], volume: '8', issue: '2', page: '101-115' } }) }; });
  assert.deepEqual(await dataResmi('10.5555/a b?c#d'), { judulArtikel: 'Judul Miring & Lain', penulis: 'Rahma Contoh; Tim Fiktif', tahun: '2023', jurnal: 'Jurnal Contoh', volume: '8(2), 101–115', abstrak: '' });
  assert.equal(diminta[0], 'https://api.crossref.org/works/10.5555%2Fa%20b%3Fc%23d');
  assert.equal(diminta[1].body, undefined);
  globalThis.fetch.mock.mockImplementation(async () => { throw new TypeError('putus'); });
  assert.equal(await dataResmi('10.5555/x'), null);
});

test('daftar pustaka gaya APA, urut abjad', () => {
  const r = (o) => ({ judulArtikel: 'Judul', penulis: '', tahun: '', jurnal: '', volume: '', doi: '', ...o });
  assert.equal(daftarPustaka([
    r({ penulis: 'Rahma Contoh; Jan van der Umpama', tahun: '2023', jurnal: 'Jurnal Contoh', volume: '8(2), 1–5', doi: '10.5555/a' }), r({ penulis: 'Aminah', judulArtikel: 'Lain.' }),
  ]), 'Aminah (n.d.). Lain.\nContoh, R., & van der Umpama, J. (2023). Judul. Jurnal Contoh, 8(2), 1–5. https://doi.org/10.5555/a');
});

test('peringatan dan nama kolom punya terjemahan Inggris', () => {
  const src = readFileSync(new URL('../jurnal.js', import.meta.url), 'utf8');
  const teks = [...[...src.matchAll(/w\.push\('(.+?)'\)/g)].map((m) => m[1]), ...[...KOLOM, ...SENDIRI].map((k) => k[1])];
  assert.deepEqual(teks.filter((s) => !EN[s]), []);
  assert.deepEqual(peringatanJurnal({ doi: '10.5555/a', resmi: 'ya', judulArtikel: 'a', penulis: 'b', abstrak: 'c' }), []);
  assert.equal(peringatanJurnal({}).length, 5);
});
