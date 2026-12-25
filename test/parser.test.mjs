// Semua data di sini fiktif.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pageType, parseKtp, parsePassport, parseVoucher, checkNik, mrzDigit, sameName, buildRecord, warnings, tidyName, ktpScore, reviewGroup } from '../parser.js';
import { cardBox, streetBoxes, toMark, boxWith, nikBox, nameBoxes, addressArea, ktpRows } from '../kotak.js';

const ktp = `PROVINSI CONTOH
KOTA FIKTIF
NIK : 99O1015708900001
Nama : SITI CONTOH LESTARI
Tempat/Tgl Lahir : FIKTIF, 17-08-1990
Jenis Kelamin : PEREMPUAN
Alamat : JL. MAWAR 1
RT/RW : 001/002
Kel/Desa : SUKACONTOH
Kecamatan : PERCOBAAN
Kewarganegaraan : WNI`;

test('KTP: field terbaca dan O dikoreksi jadi 0', () => {
  const r = parseKtp(ktp);
  assert.equal(r.nik, '9901015708900001');
  assert.equal(r.nama, 'SITI CONTOH LESTARI');
  assert.equal(r.alamat, 'JL. MAWAR 1, RT.001, RW.002, SUKACONTOH, PERCOBAAN, FIKTIF');
  assert.deepEqual(checkNik(r.nik, r.tglLahir, r.jk), []);
  assert.equal(pageType(ktp), 'ktp');
});

test('NIK salah digit ketahuan', () => {
  assert.equal(checkNik('9901015808900001', '17-08-1990', 'P').length, 1);
  assert.equal(checkNik('123', '17-08-1990', 'P')[0], 'NIK harus 16 digit');
});

test('Paspor: MRZ dengan check digit', () => {
  const no = 'X1234567<';
  const line2 = `${no}${mrzDigit(no)}XXX900817${mrzDigit('900817')}F`.padEnd(44, '<');
  const r = parsePassport(`PASSPORT\nP<XXXSAMPLE<<JANE<DOE<<<<<<<<<<<<<<<<<<<<<<<\n${line2}`);
  assert.equal(r.nik, 'X1234567');
  assert.equal(r.nama, 'JANE DOE SAMPLE');
  assert.equal(r.tglLahir, '17-08-1990');
  assert.deepEqual(r.warn, []);
});

test('Voucher Agoda dan Tiket', () => {
  assert.equal(parseVoucher('ID Pesanan Agoda 1000000001 - DIKONFIRMASI').idPesan, '1000000001');
  assert.equal(parseVoucher('Room Type 1  Itinerary ID 20000002').idPesan, '20000002');
});

test('Nama beda ditandai', () => {
  assert.ok(sameName("SA'AH BINTE CONTOH", 'Saah Contoh'));
  const r = buildRecord('1 BUDI FIKTIF.pdf', [{ type: 'ktp', text: ktp }]);
  assert.ok(warnings(r).some((w) => w.startsWith('Nama di dokumen beda')));
});

test('Formulir registrasi bukan paspor, data tetap dari KTP', () => {
  const reg = 'REGISTRATION FORM\nTitle Last Name First Name Passport No.\nNationality IDN';
  assert.equal(pageType(reg), 'registrasi');
  assert.equal(pageType('Guest Folio\nPassport'), 'folio');
  // Sekalipun judul formulir gagal terbaca, KTP tetap diutamakan.
  const r = buildRecord('1 SITI.pdf', [{ type: 'paspor', text: 'Passport No.' }, { type: 'ktp', text: ktp }]);
  assert.equal(r.nik, '9901015708900001');
  assert.equal(pageType('Title Last Name Passport No. Nationality'), 'lain');
});

test('Nama berantakan dirapikan hanya bila cocok dengan nama tamu', () => {
  const page = (n) => [{ type: 'folio', text: 'Guest Name : MRS. Siti, Contoh Lestari' }, { type: 'ktp', text: `Nama : ${n}` }];
  assert.equal(buildRecord('1.pdf', page('— “““TSITICONTOHLESTARI A')).nama, 'SITI CONTOH LESTARI');
  assert.equal(buildRecord('1.pdf', page('— BUDI FIKTIF')).nama, 'BUDI FIKTIF');
});

test('NIK yang tidak cocok tanggal lahir diberi tanda cek manual', () => {
  const nik = (text) => buildRecord('1.pdf', [{ type: 'ktp', text }]).nik;
  const bad = buildRecord('1.pdf', [{ type: 'ktp', text: ktp.replace('15708900001', '15808900001') }]);
  assert.equal(bad.nik, '9901015808900001');
  assert.ok(warnings(bad).some((w) => /cek manual/.test(w)));
  assert.equal(nik(ktp), '9901015708900001');
});

test('Alamat: label salah eja tetap terbaca, format baru', () => {
  const noisy = 'PROVINSI CONTOH\nKOTA FIKTIF\nAlamal JL.MAWAR 47\nRTFW 001/016\nKeVDosa SUKACONTOH\nKecamatan-:PERCOBAAN';
  assert.equal(parseKtp(noisy).alamat, 'JL. MAWAR 47, RT.001, RW.016, SUKACONTOH, PERCOBAAN, FIKTIF');
  const r = buildRecord('1.pdf', [{ type: 'ktp', text: 'Alamat JL. MAWAR 47', alts: [noisy] }]);
  assert.equal(r.alamat, 'JL. MAWAR 47, RT.001, RW.016, SUKACONTOH, PERCOBAAN, FIKTIF');
});

test('Alamat: dari beberapa bacaan dipilih yang tersering, lalu yang terlengkap', () => {
  const kel = (k) => `Kel/Desa ${k}`;
  const r = buildRecord('1.pdf', [{ type: 'ktp', text: kel('SUKACNTOH'), alts: [kel('SUKACONTOH'), kel('SUKCONTOH')] }]);
  assert.equal(r.alamat, 'SUKACONTOH');
});

test('Alamat: bacaan yang hurufnya hilang kalah dari yang lengkap walau lebih sering', () => {
  const kel = (k) => `Kel/Desa ${k}`;
  const r = buildRecord('1.pdf', [{ type: 'ktp', text: kel('SUKACNTOH'), alts: [kel('SUKACNTOH'), kel('SUKACONTOH')] }]);
  assert.equal(r.alamat, 'SUKACONTOH');
});

test('Nama jalan: spasi yang hilang dikembalikan', () => {
  const jalan = (s) => parseKtp(`Alamat ${s}`).alamat;
  assert.equal(jalan('JL.MAWARBARAT1/47'), 'JL. MAWAR BARAT 1/47');
  assert.equal(jalan('JL. SURAYA12'), 'JL. SURAYA 12');
  assert.equal(jalan('PERUM MAWAR BLOK D-20'), 'PERUM MAWAR BLOK D-20');
});

test('Nama: label salah eja, dan baris yang dibaca ulang diutamakan', () => {
  const nama = (text, extra) => buildRecord('1.pdf', [{ type: 'ktp', text, ...extra }]).nama;
  assert.equal(nama('NIK 1\nName :BUDI FIKTIF'), 'BUDI FIKTIF');
  assert.equal(nama('NIK 1\nName :BUDIFIKTIF', { namaBaris: ':BUDI FIKTIF' }), 'BUDI FIKTIF');
  assert.equal(nama('Agama ISLAM\nAnmat JL.MAWAR 1'), '');
});

test('petik dari nama tercetak, dan Kecamatan salah baca', () => {
  const l1 = 'P<SGPBINTE<CONTOH<<SAADAH'.padEnd(44, '<');
  const l2 = 'X1234567<0SGP8001011F3001011'.padEnd(44, '<');
  assert.equal(parsePassport(`SA'ADAH BINTECONTOH\n${l1}\n${l2}`).nama, "SA'ADAH BINTE CONTOH");
  assert.equal(parseKtp('Keca.natan FIKTIF').kec, 'FIKTIF');
});

test('format alamat dengan RT, RW, kota, dan provinsi', () => {
  const text = 'PROVINSIJAWATIMUR\nKOTA CONTOH\nNIK 1\nAlamat : JL. FIKTIF I/48\nRT/RW : 002/006\nKel/Desa : DESACONTOH\nKecamatan : PERCOBAAN';
  const r = buildRecord('1.pdf', [{ type: 'ktp', text, kelBaris: ':DESA CONTOH' }]);
  assert.equal(r.alamat, 'JL. FIKTIF I/48, RT.002, RW.006, DESA CONTOH, PERCOBAAN, CONTOH, JAWA TIMUR');
});

test('nama panjang tidak dipotong, judul salah baca, RT tanpa garis miring', () => {
  assert.equal(tidyName('BUDI FIKTIF PRAKOSO', 'BUDI FIKTIF P'), 'BUDI FIKTIF PRAKOSO');
  assert.equal(tidyName('BUDIFIKTIFF', 'Budi Fiktif'), 'BUDI FIKTIF');
  const text = 'PRCVINSIJAWATIUR\nKABUFATENCONTOH\nName :DR. BUDI\nFIKTIF, M.PD\nTempet/Tgl Lahir : X\nAlamat :JLMAWAR 1\nRTRW :001012';
  const r = buildRecord('1.pdf', [{ type: 'ktp', text }]);
  assert.equal(r.nama, 'DR. BUDI FIKTIF, M.PD');
  assert.equal(r.alamat, 'JL. MAWAR 1, RT.001, RW.012, CONTOH, JAWA TIMUR');
});

test('SIM model baru dan lama', () => {
  const baru = 'SURAT IZIN MENGEMUDI\nC\n1111-2222-000333\n1. BUDI FIKTIF\n2. KOTA, 03-04-1980\n3. .-PRIA\n4. DUSUN CONTOH 022/005\nDESA FIKTIF\n5. SWASTA\n6. JATIM';
  assert.equal(pageType(baru), 'sim');
  const a = buildRecord('1.pdf', [{ type: 'sim', text: baru }]);
  assert.deepEqual([a.nik, a.nama, a.alamat], ['1111-2222-000333', 'BUDI FIKTIF', 'DUSUN CONTOH, RT.022, RW.005, DESA FIKTIF']);
  assert.ok(warnings(a).some((w) => /nomor SIM, bukan NIK/.test(w)));
  const lama = 'SURAT IZIN MENGEMUDI A\nNama :BUDI FIKTIF PRIA\nAlamat: JL CONTOH 1\nRT:001/003DESA FIKTIF\nKOTA CONTOH\nTempat & :KOTA\nNo. SIM :111122223333';
  const b = buildRecord('1.pdf', [{ type: 'sim', text: lama }]);
  assert.deepEqual([b.nik, b.nama, b.alamat], ['111122223333', 'BUDI FIKTIF', 'JL CONTOH 1, RT.001, RW.003, DESA FIKTIF, KOTA CONTOH']);
});

test('voucher Traveloka', () => {
  assert.deepEqual(parseVoucher('traveloka Itinerary ID\nKota: Contoh 1000000009'), { idPesan: '1000000009', ota: 'Traveloka' });
});

test('KTP dengan label rusak tetap dikenali, skor dipakai untuk arah foto', () => {
  const text = 'KABUPATENCONTOH\nNama BUDI\nKerDesa X\nKecamatan Y\nAgama ISLAM';
  assert.equal(pageType(text), 'ktp');
  assert.ok(ktpScore('PROVINSI X\nNIK 1\nAlamat\nAgama') > ktpScore('amagA tamalA'));
});

test('NIK yang tidak cocok tanggal lahir tetap diisi dan ditandai cek manual', () => {
  const r = buildRecord('1.pdf', [{ type: 'ktp', text: 'NIK : 9901015708900001\nTgl Lahir : X, 17-08-1905' }]);
  assert.equal(r.nik, '9901015708900001');
  assert.ok(warnings(r).some((w) => /cek manual/.test(w)));
});

test('KTP tertimpa struk: NIK tidak tercampur, judul provinsi bukan nama', () => {
  const r = buildRecord('1.pdf', [{ type: 'ktp', text: 'NIK :9901015708900001 TLE 2\nNama BUDI FIKTIF', namaBaris: 'PROVINSI CONTOH' }]);
  assert.deepEqual([r.nik, r.nama], ['9901015708900001', 'BUDI FIKTIF']);
});

test('filter tabel: perlu dicek dan tanpa identitas', () => {
  const base = { jenis: 'ktp', nik: '9901015708900001', nama: 'BUDI', tglLahir: '17-08-1990', jk: 'P', alamat: 'A, RT.001, RW.002, B, C, D, E', checked: false };
  assert.equal(reviewGroup(base), 'aman');
  assert.equal(reviewGroup({ ...base, nik: '' }), 'perlu');
  assert.equal(reviewGroup({ ...base, nikRagu: true }), 'perlu');
  assert.equal(reviewGroup({ ...base, alamat: 'A, B' }), 'perlu');
  assert.equal(reviewGroup({ ...base, nik: '', checked: true }), 'aman');
  assert.equal(reviewGroup({ ...base, jenis: '' }), 'tanpa');
});

test('SIM tanpa judul dikenali dari pola nomornya', () => {
  const text = 'C\nBUDI FIKTIF 1111-2222-000333\nNO4 KOTA, 03-04-1980 PRIA\n4 DUSUN CONTOH 022/005 DESA\nKOTA FIKTIF\n6 SWASTA';
  assert.equal(pageType(text), 'sim');
  const r = buildRecord('1.pdf', [{ type: 'sim', text }]);
  assert.deepEqual([r.nama, r.alamat], ['BUDI FIKTIF', 'DUSUN CONTOH, RT.022, RW.005, DESA, KOTA FIKTIF']);
});

test('RT/RW: dipilih yang tersering dari bacaan ulang barisnya', () => {
  const r = buildRecord('1.pdf', [{ type: 'ktp', text: 'RT/RW 881/004\nKel/Desa FIKTIF', rtBaris: ['RT/RW : 001:004', '001/004', '0014004'] }]);
  assert.equal(r.alamat, 'RT.001, RW.004, FIKTIF');
});

test('Tanggal lahir: baris yang dibaca ulang dipakai untuk mencocokkan NIK', () => {
  const r = buildRecord('1.pdf', [{ type: 'ktp', text: 'NIK : 9901015708900001\nTgl Lahir : X, 17-08-1905', lahirBaris: ['X, 17-08-1990'] }]);
  assert.deepEqual([r.tglLahir, r.nikRagu], ['17-08-1990', false]);
  assert.equal(parseKtp('Tgl Lahir : X, 17 08-1990\n01-02-2023').tglLahir, '17-08-1990');
});

test('NIK: satu angka tanggal yang rusak diisi dari tanggal lahir, tetap ditandai', () => {
  const r = buildRecord('1.pdf', [{ type: 'ktp', text: 'PEREMPUAN\n990101.708900001\nTgl Lahir : X, 17-08-1990' }]);
  assert.deepEqual([r.nik, r.nikRagu], ['9901015708900001', true]);
  assert.equal(buildRecord('1.pdf', [{ type: 'ktp', text: '990101.708900001' }]).nik, '');
});

test('kartu KTP kecil di halaman dipotong, kartu penuh tidak', () => {
  const box = (text, x, y, x2) => ({ text, x, y, x2, y2: y + 25 });
  const boxes = [box('PROVINSI CONTOH', 200, 250, 460), box('NIK', 40, 310, 95), box('STRUK', 800, 300, 900)];
  const c = cardBox(boxes, 1100);
  assert.ok(c.x >= 0 && c.x <= 40 && c.x + c.w >= 600 && c.x + c.w < 800);
  assert.ok(c.y <= 250 && c.y + c.h >= 650);
  assert.equal(cardBox(boxes, 700), null);
  assert.equal(cardBox([box('NIK', 40, 310, 95)], 1100), null);
});

test('Nama jalan: JL yang hilang diambil dari bacaan lain yang mirip', () => {
  const alamat = (text, extra) => buildRecord('1.pdf', [{ type: 'ktp', text, ...extra }]).alamat;
  assert.equal(alamat('Alamat LIKAN KENANGA 5', { jalanBaris: ':JL IKAN KENANGA 5' }), 'JL. IKAN KENANGA 5');
  assert.equal(alamat('Alamat L IKAN KENANGA 5'), 'JL. IKAN KENANGA 5');
  assert.equal(alamat('Alamat LINGKUNGAN MAWAR', { jalanBaris: 'JL. KENANGA 5' }), 'LINGKUNGAN MAWAR');
});

const tamu = (folio, nama, extra = {}) => buildRecord('1 X.pdf', [
  { type: 'folio', text: `Guest Name : ${folio}` },
  { type: 'ktp', text: `NIK : 9901015708900001\nNama : ${nama}\nTempat/Tgl Lahir : FIKTIF, 17-08-1990`, ...extra },
]);

test('kata nama dikoreksi dari folio: satu huruf salah dan kata yang menempel', () => {
  const r = tamu('MRS. AJENG PUTRI NAWANG', 'AUENG PUTRINAWANG CONTOH,');
  assert.equal(r.nama, 'AJENG PUTRI NAWANG CONTOH');
  assert.ok(r.namaRagu);
  assert.ok(warnings(r).some((w) => w.startsWith('Nama meragukan')));
});

test('kata yang jauh berbeda atau pendek tidak diganti', () => {
  const r = tamu('MR. BUDI SANTOSA', 'BUDE HARTONO');
  assert.equal(r.nama, 'BUDI HARTONO');
  assert.equal(tamu('MR. ADI WIRA', 'ADE HARTONO').nama, 'ADE HARTONO');
  assert.equal(tamu('MR. SLAMET', 'BUDI HARTONO').namaRagu, false);
});

test('gelar di baris kedua ikut terbaca', () => {
  const r = buildRecord('1 X.pdf', [{ type: 'ktp', text: 'NIK : 9901015708900001\nNama : SITI CONTOH LESTARI,\nS.Psi\nTempat/Tgl Lahir : FIKTIF, 17-08-1990' }]);
  assert.equal(r.nama, 'SITI CONTOH LESTARI S.Psi');
});

test('dua bacaan nama yang berbeda ditandai meragukan', () => {
  const r = tamu('MR. SLAMET', 'BUDI HARTONO', { namaBaris: ': BUDI HARTOMO' });
  assert.ok(r.namaRagu);
});

// Kotak teks KTP fiktif: label di kiri (x=0), nilai di kolom kanan (x=200).
const kotak = (text, x, y) => ({ text, x, y, x2: x + text.length * 10, y2: y + 20 });
const kartu = [
  kotak('enis kelamin', 0, 100), kotak(': PEREMPUAN', 200, 100), kotak('Gol. Darah', 400, 100),
  kotak('Jamat', 0, 130), kotak(': PRM CONTOH III JL.FIKTIF BLK', 200, 130),
  kotak('B/04', 215, 160),
  kotak('RT/RW', 40, 190), kotak(': 001/007', 200, 190),
];

test('alamat dua baris: kedua baris di atas RT diambil berurutan', () => {
  assert.deepEqual(streetBoxes(kartu).map((b) => b.text), [': PRM CONTOH III JL.FIKTIF BLK', 'B/04']);
  assert.deepEqual(streetBoxes(kartu.filter((b) => !/PEREMPUAN/.test(b.text))), []);
});

test('bacaan dua baris menggantikan jalan yang hanya berisi baris kedua', () => {
  const r = buildRecord('1 X.pdf', [{ type: 'ktp', text: 'NIK : 9901015708900001\nAlamat : B/04\nRT/RW : 001/007', jalanBaris: 'PRM CONTOH III JL.FIKTIF BLK B/04', jalanDua: true }]);
  assert.match(r.alamat, /^PRM CONTOH III JL\.\s?FIKTIF BLK B\/04, RT\.001/);
});

test('letak sorotan dalam persen, juga dari potongan kartu yang diperbesar', () => {
  const b = { x: 200, y: 100, x2: 600, y2: 100 + 1e-9 };
  const dekat = (a, e) => Object.keys(e).forEach((k) => assert.ok(Math.abs(a[k] - e[k]) < 1e-6, `${k}: ${a[k]}`));
  dekat(toMark([b], 1000, 500), { x: 20, y: 20, w: 40, h: 0 });
  // Potongan mulai di (100, 50) dan diperbesar 2x: 200 di potongan = 100 + 100 di halaman.
  dekat(toMark([b], 1000, 500, { x: 100, y: 50, scale: 2 }), { x: 20, y: 20, w: 20, h: 0 });
  assert.equal(toMark([], 1000, 500), null);
});

test('mencari kotak yang memuat nilai', () => {
  const boxes = [{ text: 'agoda' }, { text: 'ID Pesanan: 1000-000 001' }];
  assert.equal(boxWith(boxes, '1000000001'), boxes[1]);
  assert.equal(boxWith(boxes, '999999'), undefined);
  assert.equal(boxWith(boxes, ''), undefined);
});

// Kartu fiktif lengkap: tiap baris berisi label dan nilai yang terpisah.
const kartuPenuh = [
  kotak('PROVINSI JAWA CONTOH', 150, 0), kotak('KABUPATEN FIKTIF', 160, 30),
  kotak('NIK', 0, 60), kotak(': 9901015708900001', 200, 60),
  kotak('Nama', 0, 90), kotak(': SITI CONTOH', 200, 90),
  kotak('Tempat/Tgl Lahir', 0, 120), kotak(': FIKTIF, 17-08-1990', 200, 120),
  kotak('Jenis kelamin', 0, 150), kotak(': PEREMPUAN', 200, 150),
  kotak('Alamat', 0, 180), kotak(': PERUM CONTOH INDAH', 200, 180),
  kotak('RT/RW', 40, 210), kotak(': 001/007', 200, 210),
  kotak('Kel/Desa', 40, 240), kotak(': SUKAFIKTIF', 200, 240),
  kotak('Kecamatan', 40, 270), kotak(': CONTOHAN', 200, 270),
  kotak('Berlaku Hingga', 0, 330), kotak('17-08-2017', 600, 330),
];
const teks = (baris) => Object.fromEntries(Object.entries(baris).map(([k, b]) => [k, Array.isArray(b) ? b.map((x) => x.text) : b?.text]));
const ganti = (lama, baru) => kartuPenuh.map((b) => (b.text === lama ? { ...b, text: baru } : b));
const tanpa = (...isi) => kartuPenuh.filter((b) => !isi.includes(b.text));

test('baris KTP: setiap bagian ditemukan di tempatnya', () => {
  assert.deepEqual(teks(ktpRows(kartuPenuh)), {
    nik: ': 9901015708900001', nama: ': SITI CONTOH', jalan: ': PERUM CONTOH INDAH', jalanDua: undefined, rt: ': 001/007',
    lahir: ': FIKTIF, 17-08-1990', kel: ': SUKAFIKTIF', kec: ': CONTOHAN', kota: 'KABUPATEN FIKTIF',
  });
});

test('baris KTP: nama yang menyatu dengan labelnya, dan tanpa NIK nama tidak ditebak', () => {
  assert.equal(ktpRows([...tanpa('Nama', ': SITI CONTOH'), kotak('Nama: SITI CONTOH', 0, 90)]).nama.text, 'Nama: SITI CONTOH');
  const r = ktpRows(tanpa(': 9901015708900001'));
  assert.equal(r.nik, undefined);
  assert.equal(r.nama, undefined);
});

test('baris KTP: jalan berawalan JL diutamakan, tanpa label RT tidak ditebak', () => {
  assert.equal(ktpRows(ganti(': PERUM CONTOH INDAH', ': JL. FIKTIF 9')).jalan.text, ': JL. FIKTIF 9');
  assert.equal(ktpRows(tanpa('RT/RW')).jalan, undefined);
});

test('baris KTP: RT/RW yang rusak dicari lewat labelnya', () => {
  assert.equal(ktpRows(ganti(': 001/007', ': 001007')).rt.text, ': 001007');
});

test('baris KTP: alamat dua baris diambil semua potongannya', () => {
  assert.deepEqual(teks(ktpRows(kartu)).jalanDua, [': PRM CONTOH III JL.FIKTIF BLK', 'B/04']);
});

test('nama dua baris: lanjutannya ikut, baris Tempat Lahir tidak', () => {
  const nama = kotak(': SITI CONTOH', 200, 90), lanjut = kotak('PUTRI FIKTIF', 205, 112);
  assert.deepEqual(nameBoxes([nama, lanjut], nama), [nama, lanjut]);
  assert.deepEqual(nameBoxes([nama, kotak('Tempat Lahir', 205, 112)], nama), [nama]);
  assert.deepEqual(nameBoxes([], undefined), []);
});

test('area alamat: hanya nilainya, dari jalan sampai kecamatan', () => {
  const nilai = [': PERUM CONTOH INDAH', ': 001/007', ': SUKAFIKTIF', ': CONTOHAN'];
  const a = addressArea(kartuPenuh);
  assert.deepEqual([...new Set(a.isi.map((b) => b.text))], nilai);
  assert.ok(a.x > 100 && a.y > 165 && a.y2 < 300);
  // Label Alamat tidak terbaca: baris jalan di atas RT tetap masuk.
  assert.ok(addressArea(tanpa('Alamat')).y <= 180);
  assert.equal(addressArea(tanpa('Kecamatan')), null);
});

test('area alamat: label dan nilai dalam satu kotak memakai seluruh barisnya', () => {
  const satu = [kotak('Alamat : JL. FIKTIF 9', 0, 180), kotak('RT/RW : 001/007', 0, 210), kotak('Kecamatan : CONTOHAN', 0, 240)];
  assert.deepEqual(addressArea(satu).isi, satu);
});

test('kotak NIK: minimal 14 angka', () => {
  assert.equal(nikBox([kotak('17-08-1990', 0, 0), kotak('99010157089000', 0, 30)]).text, '99010157089000');
});

test('daftar wilayah gagal dimuat: diperingatkan sampai dicek, hanya untuk KTP', () => {
  const ada = (r) => warnings(r).some((w) => /daftar wilayah gagal/.test(w));
  const ktp = [{ type: 'ktp', text: 'NIK : 9901015708900001' }];
  const r = buildRecord('1 X.pdf', ktp, null);
  assert.ok(ada(r));
  assert.ok(!ada({ ...r, checked: true }));
  assert.ok(!ada(buildRecord('1 X.pdf', ktp, [])));
  assert.ok(!ada(buildRecord('1 X.pdf', [{ type: 'folio', text: 'GUEST FOLIO' }], null)));
});

test('label Alamat dan RT/RW yang rusak tetap dikenali', () => {
  const rusak = kartuPenuh.map((b) => ({ ...b, text: { Alamat: 'Alamaa', 'RT/RW': 'AT/EW' }[b.text] ?? b.text }));
  assert.equal(ktpRows(rusak).jalan.text, ': PERUM CONTOH INDAH');
  assert.deepEqual(streetBoxes(rusak).map((b) => b.text), [': PERUM CONTOH INDAH']);
  assert.deepEqual(addressArea(rusak), addressArea(kartuPenuh));
  // Label Agama tidak boleh dianggap Alamat.
  assert.equal(addressArea([kotak('Agama', 0, 100), kotak(': X', 200, 100), kotak('Kecamatan', 0, 130)]), null);
});

test('label Kel/Desa dan Kecamatan yang rusak tetap dikenali', () => {
  const rusak = kartuPenuh.map((b) => ({ ...b, text: { 'Kel/Desa': 'Kal/Desa', Kecamatan: 'Kacamatan' }[b.text] ?? b.text }));
  assert.equal(ktpRows(rusak).kel.text, ': SUKAFIKTIF');
  assert.equal(ktpRows(rusak).kec.text, ': CONTOHAN');
  assert.deepEqual(addressArea(rusak), addressArea(kartuPenuh));
  assert.match(tamu('X', 'SITI', { text: 'NIK : 9901015708900001\nKal/Desa : SUKAFIKTIF\nKacamatan : CONTOHAN' }).alamat, /SUKAFIKTIF, CONTOHAN/);
});

test('area alamat: baris jalan ikut disorot walau label Alamat dan jenis kelamin rusak', () => {
  const rusak = tanpa('Alamat', ': PEREMPUAN');
  assert.ok(addressArea(rusak).isi.some((b) => b.text === ': PERUM CONTOH INDAH'));
});

test('nama dan jalan ditandai meragukan bila bacaannya tidak ada yang sama', () => {
  const baca = (nama, jalan) => `NIK : 9901015708900001\nNama : ${nama}\nTempat/Tgl Lahir : X, 17-08-1990\nAlamat : ${jalan}\nRT/RW : 001/002`;
  const buat = (n, j) => buildRecord('1 X.pdf', [{ type: 'ktp', text: baca(n[0], j[0]), alts: [baca(n[1], j[1]), baca(n[2], j[2])] }]);
  const sama = buat(['SITI CONTOH', 'SITI CONTOH', 'SITI CONTCH'], ['JL. MAWAR 3', 'MAWAR 3', 'JL. MAVAR 8']);
  assert.ok(!sama.namaRagu && !sama.alamatRagu);
  const beda = buat(['SITI CONTOH', 'SITI CONTCH', 'SITI GONTOH'], ['MAWAR 3', 'MAVAR 8', 'NAWAR B']);
  assert.ok(beda.namaRagu && beda.alamatRagu);
  assert.ok(warnings(beda).includes('Alamat meragukan: cocokkan dengan foto'));
  assert.equal(reviewGroup(beda), 'perlu');
  assert.ok(!warnings({ ...beda, checked: true }).some((w) => /meragukan: cocokkan/.test(w)));
});

test('Nama jalan: JL yang menempel di baris bacaan ulang dipisahkan', () => {
  const r = tamu('X', 'SITI', { text: 'NIK : 9901015708900001\nAlamat : JL.FIKTIF RAYA 9', jalanBaris: 'JLFIKTIF RAYA NO 9', jalanDua: true });
  assert.match(r.alamat, /^JL\. FIKTIF RAYA NO 9/);
});

test('area alamat: baris Agama di foto miring tidak ikut disorot', () => {
  const miring = [...kartuPenuh, kotak('Agama', 0, 300), { ...kotak(': CONTOH', 200, 288), y2: 308 }];
  assert.ok(!addressArea(miring).isi.some((b) => b.text === ': CONTOH'));
});
