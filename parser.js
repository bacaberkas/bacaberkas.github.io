// Fungsi murni: teks OCR -> data. Tidak menyentuh jaringan atau penyimpanan.
import { distance, fixRegion } from './wilayah.js';
const DIGIT = { O: '0', o: '0', D: '0', Q: '0', I: '1', l: '1', '|': '1', i: '1', L: '1', Z: '2', z: '2', A: '4', S: '5', s: '5', G: '6', b: '6', T: '7', B: '8', g: '9', q: '9' };

export const toDigits = (s) => [...s].map((c) => DIGIT[c] ?? c).join('').replace(/\D/g, '');

export function pageType(text) {
  const t = text.toUpperCase();
  // Halaman berjudul jelas dicek dulu: formulir registrasi juga memuat tulisan "Passport No."
  if (/GUEST FOLIO/.test(t)) return 'folio';
  if (/REGISTRATION FORM/.test(t)) return 'registrasi';
  if (/SURAT IZIN MENGEMUDI|DRIVING LICEN[SC]E|\b\d{4}-\d{4}-\d{6}\b/.test(t)) return 'sim';
  if (/\bNIK\b|PROVINSI|KEWARGANEGARAAN/.test(t)) return 'ktp';
  // Label rusak pada KTP buram: cukup bila ada beberapa ciri lain.
  if ([/KABUPATEN/, /KE.?.?DESA/, /KECAMATAN/, /AGAMA/, /STATUS PERKAWINAN/, /BERLAKU HINGGA/].filter((r) => r.test(t)).length >= 3) return 'ktp';
  if (/^\s*P[A-Z<][A-Z]{3}[A-Z<]*<</m.test(t) || /REPUBLIC OF|(PASSPORT|PASPOR)(?!\s*N)/.test(t)) return 'paspor';
  if (/AGODA|TIKET|TRAVELOKA|E-?VOUCHER|BOOKING ID|ITINERARY/.test(t)) return 'voucher';
  return 'lain';
}

export function parseVoucher(text) {
  const tiket = text.match(/Itinerary\s*ID\s*[:\-]?\s*(\d{6,12})/i);
  if (tiket) return { idPesan: tiket[1], ota: 'Tiket.com' };
  const loka = /traveloka/i.test(text) && text.match(/Itinerary\s*ID[\s\S]{0,40}?\b(\d{9,12})\b/i);
  if (loka) return { idPesan: loka[1], ota: 'Traveloka' };
  const agoda = text.match(/(?:ID\s*Pesanan(?:\s*Agoda)?|Booking\s*ID)\D{0,40}?(\d{8,12})/i);
  return agoda ? { idPesan: agoda[1], ota: 'Agoda' } : {};
}

export function parseFolio(text) {
  const nama = text.match(/Guest\s*Name\s*[:;]?\s*(.+)/i);
  const bill = text.match(/Bill\s*No\s*[:;.]?\s*(\d+)/i);
  return {
    namaTamu: nama ? nama[1].replace(/^(MRS?|MS|MISS)[.,]?\s+/i, '').replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim() : '',
    bill: bill ? bill[1] : '',
  };
}

const value = (text, label) => {
  const m = text.match(new RegExp(`^\\W*(?:${label})\\s*[:;=]?\\s*(.+)$`, 'im'));
  return m ? m[1].replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9.)]+$/g, '').trim() : '';
};

// Format: JALAN, RT.002, RW.006, KELURAHAN, KECAMATAN, KOTA, PROVINSI
const joinAddress = ({ jalan, rt, kel, kec, kota, prov }) => {
  const m = rt?.match(/^\D*(\d{3})\D{0,3}(\d{3})(?!\d)/);
  const rtrw = m ? `RT.${m[1]}, RW.${m[2]}` : rt && `RT/RW ${rt}`;
  return [jalan, rtrw, kel, kec, kota, prov].filter(Boolean).join(', ');
};

// Nama provinsi dicocokkan tanpa spasi, karena OCR sering menempelkannya (JAWATIMUR).
const PROVINCES = ['ACEH', 'SUMATERA UTARA', 'SUMATERA BARAT', 'RIAU', 'KEPULAUAN RIAU', 'JAMBI', 'SUMATERA SELATAN', 'KEPULAUAN BANGKA BELITUNG', 'BENGKULU', 'LAMPUNG', 'DKI JAKARTA', 'BANTEN', 'JAWA BARAT', 'JAWA TENGAH', 'DI YOGYAKARTA', 'DAERAH ISTIMEWA YOGYAKARTA', 'JAWA TIMUR', 'BALI', 'NUSA TENGGARA BARAT', 'NUSA TENGGARA TIMUR', 'KALIMANTAN BARAT', 'KALIMANTAN TENGAH', 'KALIMANTAN SELATAN', 'KALIMANTAN TIMUR', 'KALIMANTAN UTARA', 'SULAWESI UTARA', 'GORONTALO', 'SULAWESI TENGAH', 'SULAWESI BARAT', 'SULAWESI SELATAN', 'SULAWESI TENGGARA', 'MALUKU', 'MALUKU UTARA', 'PAPUA', 'PAPUA BARAT', 'PAPUA SELATAN', 'PAPUA TENGAH', 'PAPUA PEGUNUNGAN', 'PAPUA BARAT DAYA'];
const squash = (s) => s.toUpperCase().replace(/[^A-Z]/g, '');
const CITY = /^\W*(KOTA|KAB[A-Z]{2,6}EN)/i;
const cityName = (s) => spaceStreet(s.toUpperCase().replace(CITY, '').replace(/^\s*ADM(INISTRASI|\.)?/, '').replace(/[^A-Z .]/g, '').trim());
const parseRegion = (text) => {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => /^\W*P[A-Z]{1,3}V[I1L]NS/i.test(l));
  const found = i < 0 ? '' : squash(lines[i].replace(/^.*?NS[I1L]/i, ''));
  const [best] = found.length < 3 ? [] : PROVINCES.map((p) => [p, distance(squash(p), found)]).sort((a, b) => a[1] - b[1]);
  const prov = best && best[1] <= Math.min(3, found.length / 3) ? best[0] : '';
  const line = lines.find((l) => CITY.test(l)) ?? (prov === 'DKI JAKARTA' ? lines[i + 1] ?? '' : '');
  return { prov, kota: cityName(line) };
};

// `b` sama dengan `a` tetapi ada 1-2 huruf yang hilang.
const lostLetters = (a, b) => {
  if (a.length - b.length < 1 || a.length - b.length > 2 || b.length < 5) return false;
  let i = 0;
  for (const c of a) if (c === b[i]) i++;
  return i === b.length;
};

// Nilai tersering (seri: yang terpanjang), lalu diganti bacaan yang lebih lengkap bila ada.
const bare = (s) => s.replace(/[^A-Z0-9]/g, '');
const spaces = (s) => s.split(' ').length;
const pick = (list) => {
  const groups = new Map();
  for (const v of list.filter(Boolean)) {
    const g = groups.get(bare(v)) ?? { n: 0, v };
    g.n++;
    if (spaces(v) > spaces(g.v)) g.v = v;
    groups.set(bare(v), g);
  }
  const ranked = [...groups.values()].sort((a, b) => b.n - a.n || b.v.length - a.v.length).map((g) => g.v);
  return ranked.find((v) => lostLetters(v, ranked[0])) ?? ranked[0] ?? '';
};

// OCR sering menghilangkan spasi di nama jalan: pisahkan kata arah/umum dan angka yang menempel.
const spaceStreet = (s) => s
  .replace(/([A-Z]{4,})(BARAT|TIMUR|UTARA|SELATAN|TENGAH|RAYA|DALAM)(?![A-Z])/g, '$1 $2')
  .replace(/([A-Z]{3,})(?=\d)/g, '$1 ');

const secondLine = (text) => {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => /^\W*Temp/i.test(l));
  const l = lines[i - 1]?.trim() ?? '';
  // Baris lanjutan berupa huruf besar, atau gelar seperti S.Psi / M.Pd.
  return i > 1 && (/^[A-Z][A-Z .,'’]{3,}$/.test(l) || /^(?:[A-Z]{1,2}\.\s?[A-Z][A-Za-z]{0,4}\.?,?\s*)+$/.test(l)) && /^\W*Nam|^\s*:/i.test(lines[i - 2]) ? l : '';
};

// OCR kadang membaca tanda hubung pertama sebagai spasi.
const findDate = (text) => text.match(/(?<!\d)(\d{2})\s*[-–.\s]\s*(\d{2})\s*[-–.]\s*((?:19|20)\d{2})/)?.slice(1).join('-') ?? '';

export function parseKtp(text) {
  const nikLine = text.match(/N[I1l]K\s*[:;=]?\s*([0-9OoDQIl|iLZzASsGbTBgq ]{14,24})/);
  // Cadangan: baris yang isinya hampir hanya angka, mis. "5203072.06980001".
  const exact = text.match(/N[I1l]K\s*[:;=]?\s*(\d{16})(?!\d)/)?.[1];
  const nik = exact ?? (nikLine ? toDigits(nikLine[1]) : (text.match(/\b\d{16}\b/)?.[0]
    ?? text.split('\n').map((l) => (/^[\d .:]{16,22}$/.test(l) ? l.replace(/\D/g, '') : '')).find((d) => d.length === 16) ?? ''));
  const lahir = findDate(text);
  const jk = /PEREMPUAN/i.test(text) ? 'P' : /LAKI/i.test(text) ? 'L' : '';
  // Label sering salah eja ("Alamal", "RTFW", "KeVDosa"), jadi polanya dibuat longgar.
  const jalan = spaceStreet(value(text, 'A[a-z]{1,3}a[tl]').replace(/^(J[UI]?L(\b\.?\s*|(?=[A-Z]{3}))|L\s+(?=[A-Z]{3}))/i, 'JL. '));
  const rt = value(text, 'RT.{0,3}?W{1,2}') || (text.match(/(?<!\d)\d{3}\s*[\/:]\s*\d{3}(?!\d)/)?.[0] ?? '');
  const kel = value(text, 'K[ea][a-z]{0,2}\\W?D[a-z]{2,3}');
  const kec = value(text, 'K[ea]c[a-z.]{4,7}');
  const { kota, prov } = parseRegion(text);
  const alamat = joinAddress({ jalan, rt, kel, kec, kota, prov });
  return { jalan, rt, kel, kec, kota, prov, nik, nama: value(text, 'Nam[a-z]'), nama2: secondLine(text), tglLahir: lahir, jk, alamat };
}

// Mengembalikan daftar peringatan; kosong berarti cocok.
export function checkNik(nik, tglLahir = '', jk = '') {
  if (!/^\d{16}$/.test(nik)) return ['NIK harus 16 digit'];
  let dd = +nik.slice(6, 8);
  const nikJk = dd > 40 ? 'P' : 'L';
  if (dd > 40) dd -= 40;
  const mm = +nik.slice(8, 10);
  if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return ['Tanggal di dalam NIK tidak masuk akal'];
  const out = [];
  if (!tglLahir) out.push('Tanggal lahir tidak terbaca, NIK belum bisa divalidasi');
  else {
    const [d, m, y] = tglLahir.split('-');
    if (+d !== dd || +m !== mm || y.slice(2) !== nik.slice(10, 12)) out.push('NIK tidak cocok dengan tanggal lahir');
  }
  if (jk && jk !== nikJk) out.push('NIK tidak cocok dengan jenis kelamin');
  return out;
}

export function mrzDigit(s) {
  const w = [7, 3, 1];
  const v = (c) => (c === '<' ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55);
  return [...s].reduce((a, c, i) => a + v(c) * w[i % 3], 0) % 10;
}

// Baris MRZ tidak memuat tanda petik: ambil dari nama yang tercetak (mis. SA'ADAH).
const keepQuotes = (nama, text) => nama.split(' ').map((w) => {
  const found = text.toUpperCase().match(new RegExp(`\\b${[...w].join("['’]?")}`, 'g'));
  return found?.find((f) => /['’]/.test(f))?.replace(/’/g, "'") ?? w;
}).join(' ');

// Paspor: dua baris MRZ di bagian bawah, masing-masing 44 karakter.
export function parsePassport(text) {
  const lines = text.split('\n').map((l) => l.replace(/\s/g, '').toUpperCase()).filter((l) => l.length >= 28);
  const i = lines.findIndex((l) => /^P[A-Z<][A-Z]{3}.*<</.test(l));
  if (i < 0 || !lines[i + 1]) return {};
  const [a, b] = [lines[i], lines[i + 1]];
  const [last, first = ''] = a.slice(5).split('<<');
  const no = b.slice(0, 9).replace(/</g, '');
  const dob = toDigits(b.slice(13, 19));
  const warn = [];
  if (mrzDigit(b.slice(0, 9)) !== +toDigits(b[9] ?? '')) warn.push('Nomor paspor gagal cek kode MRZ');
  if (dob.length !== 6 || mrzDigit(dob) !== +toDigits(b[19] ?? '')) warn.push('Tanggal lahir gagal cek kode MRZ');
  const yy = +dob.slice(0, 2);
  const century = yy > new Date().getFullYear() % 100 ? '19' : '20';
  return {
    nik: no,
    nama: keepQuotes(`${first} ${last}`.replace(/</g, ' ').replace(/\s+/g, ' ').trim(), text),
    tglLahir: dob.length === 6 ? `${dob.slice(4)}-${dob.slice(2, 4)}-${century}${dob.slice(0, 2)}` : '',
    alamat: '',
    negara: a.slice(2, 5),
    warn,
  };
}

const words = (s) => s.toUpperCase().replace(/['’]/g, '').split(/[^A-Z]+/).filter((w) => w.length > 1);

// Nama dianggap sama bila minimal 2 kata sama (atau semua kata, untuk nama pendek).
export function sameName(a, b) {
  const x = new Set(words(a));
  const y = new Set(words(b));
  const n = [...x].filter((w) => y.has(w)).length;
  return n >= Math.min(2, x.size, y.size) && n > 0;
}

// Seberapa mirip teks dengan KTP yang terbaca tegak; dipakai memilih arah putaran foto.
export const ktpScore = (text) => ['PROVINSI', 'NIK', 'Nama', 'Tempat', 'Ala', 'Kecamatan', 'Agama', 'Perkawinan']
  .filter((w) => new RegExp(w, 'i').test(text)).length + (/^\W*PROVINSI/i.test(text) ? 3 : 0);

// SIM: model baru bernomor 1-6, model lama berlabel "Nama/Alamat/No. SIM".
export function parseSim(text) {
  const lines = text.split('\n').map((l) => l.trim());
  const nik = text.match(/\b\d{4}-\d{4}-\d{6}\b/)?.[0] ?? text.match(/No\.?\s*SIM\D{0,5}(\d{12,14})/i)?.[1] ?? '';
  const nama = (value(text, 'Nama') || lines.find((l) => /^1\s*[.,]/.test(l))?.replace(/^1\s*[.,]\s*/, '')
    || lines.find((l) => /\d{4}-\d{4}-\d{6}/.test(l))?.replace(/\d{4}-\d{4}-\d{6}/, '').trim() || '')
    .replace(/\s+(PRIA|WANITA)$/i, '');
  const old = lines.findIndex((l) => /^Alamat/i.test(l));
  const start = old >= 0 ? old : lines.findIndex((l) => /(PRIA|WANITA)$/i.test(l)) + 1;
  const end = lines.findIndex((l, i) => i > start && /^(Tempat|5\s*[.,]|6\s)/i.test(l));
  const alamat = start > 0 && end > start ? lines.slice(start, end)
    .map((l) => l.replace(/^Alamat\s*:?\s*|^4(?:\s*[.,]\s*|\s+(?=[A-Z]))/i, '')
      .replace(/(?:\bRT\s*:?\s*)?\b(\d{1,3})\s*\/\s*(\d{1,3})(?!\d)/i, (_, rt, rw) => `, RT.${rt.padStart(3, '0')}, RW.${rw.padStart(3, '0')}, `))
    .join(', ').replace(/(\s*,)+\s*/g, ', ').replace(/^, |, $/g, '') : '';
  return { nik, nama, alamat, warn: ['Identitas dari SIM: nomor di atas nomor SIM, bukan NIK'] };
}

// KTP diutamakan, lalu paspor, lalu SIM.
export const findIdPage = (pages) => ['ktp', 'paspor', 'sim'].map((t) => pages.find((p) => p.type === t)).find(Boolean);

// Nilai tersering di antara beberapa bacaan.
const often = (list) => {
  const n = new Map();
  for (const v of list.filter(Boolean)) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
};
const rtRw = (s) => {
  const m = s.match(/(?<!\d)(\d{3})\s*[\/:.\s]\s*(\d{3})(?!\d)/);
  return m ? `${m[1]}/${m[2]}` : '';
};
// Satu angka tanggal di dalam NIK yang rusak (terbaca titik) diisi dari tanggal lahir.
const patchNik = (s, tgl, jk) => {
  const t = s.replace(/^[^0-9]+|[^0-9]+$/g, '');
  const i = t.search(/\D/);
  if (!tgl || !jk || t.length !== 16 || (i !== 6 && i !== 7) || !/^\d+[.,:]\d+$/.test(t)) return '';
  const hari = String(+tgl.slice(0, 2) + (jk === 'P' ? 40 : 0)).padStart(2, '0');
  return t.slice(0, i) + hari[i - 6] + t.slice(i + 1);
};

// Isi baris yang dibaca ulang sendirian, tanpa label dan tanda baca di depannya.
const lineValue = (s = '') => s.replace(/^[^:]*:|^[^A-Z0-9]+/, '').trim();

// Nama dari baris yang dibaca ulang; ditandai ragu bila beda dengan bacaan pertama.
function chooseName(lama, baris = '') {
  const nama = lineValue(baris);
  if (!nama || /PROVINSI|KABUPATEN/.test(baris)) return { nama: lama, namaRagu: false };
  return { nama, namaRagu: Boolean(lama) && letters(lama) !== letters(nama) };
}

// Baris yang dibaca ulang mempertahankan spasinya, jadi dipakai bila isinya sama atau lebih lengkap.
function chooseStreet(lama, lainnya, page) {
  const ulang = spaceStreet(lineValue(page.jalanBaris).replace(/^J[UI]?L(\b\.?\s*|(?=[A-Z]{3}))/i, 'JL. '));
  const [a, b] = [bare(lama), bare(ulang)];
  const pakaiUlang = ulang && (page.jalanDua || !a || (a === b && spaces(ulang) >= spaces(lama)) || lostLetters(a, b) || lostLetters(b, a));
  const jalan = pakaiUlang ? ulang : lama;
  if (!jalan || jalan.startsWith('JL.')) return jalan;
  // "JL" mudah hilang (mis. LIKAN): bila bacaan lain yang mirip memuatnya, pakai bacaan itu.
  return [ulang, ...lainnya].find((v) => v.startsWith('JL.') && distance(bare(v), bare(jalan)) <= 4) ?? jalan;
}

// NIK yang cocok dengan tanggal lahir dari salah satu bacaan diutamakan; bila tidak ada, diisi tetapi ditandai `ragu`.
function chooseNik(reads, jk, page) {
  const allDates = [...reads.map((r) => r.tglLahir), ...(page.lahirBaris ?? []).map(findDate)].filter(Boolean);
  const niks = [...new Set([...reads.map((r) => r.nik), toDigits(lineValue(page.nikBaris))].filter((n) => /^\d{16}$/.test(n)))];
  for (const nik of niks) {
    const tglLahir = allDates.find((d) => !checkNik(nik, d, jk).length);
    if (tglLahir) return { nik, tglLahir, ragu: false };
  }
  const tglLahir = often(allDates);
  if (niks.length) return { nik: niks[0], tglLahir, ragu: allDates.length > 0 };
  const nik = [page.text, ...(page.alts ?? [])].flatMap((t) => t.split('\n')).map((l) => patchNik(l, tglLahir, jk)).find(Boolean) ?? '';
  return { nik, tglLahir, ragu: Boolean(nik) };
}

// Minimal dua bacaan berisi sama. Tanpa bacaan ulang (tidak ada `alts`) tidak dinilai.
const agreed = (page, nilai, bacaan, inti) => !page.alts || !nilai || bacaan.filter((v) => inti(v ?? '') === inti(nilai)).length >= 2;
const streetCore = (s) => bare(s).replace(/^JL/, '');

// Gabungkan beberapa bacaan satu KTP (`alts` = olahan gambar lain); alamat dipilih per bagian.
function readKtp(page, wilayah) {
  const reads = [page.text, ...(page.alts ?? [])].map(parseKtp);
  const first = (f) => reads.find((r) => r[f])?.[f] ?? '';
  const k = {};
  for (const f of ['jalan', 'rt', 'kel', 'kec', 'kota', 'prov']) k[f] = pick(reads.map((r) => r[f]));

  k.jalan = chooseStreet(k.jalan, reads.slice(1).map((r) => r.jalan), page);
  for (const [f, v] of [['kel', lineValue(page.kelBaris)], ['kec', lineValue(page.kecBaris)], ['kota', cityName(page.kotaBaris ?? '')]]) {
    if (v && (!k[f] || (bare(k[f]) === bare(v) && spaces(v) >= spaces(k[f])))) k[f] = v;
  }
  // Bacaan pertama diwakili hasil pilihan di atas.
  k.rt = often([k.rt, ...reads.slice(1).map((r) => r.rt), ...(page.rtBaris ?? [])].map(rtRw)) || k.rt;
  Object.assign(k, fixRegion({ kel: k.kel, kec: k.kec, kota: k.kota, prov: k.prov }, wilayah));

  const alamatRagu = !agreed(page, k.jalan, [...reads.map((r) => r.jalan), lineValue(page.jalanBaris)], streetCore);

  const { nama, namaRagu } = chooseName(reads[0].nama, page.namaBaris);
  k.nama = nama || first('nama');
  const second = first('nama2');
  if (k.nama && second && !bare(k.nama).includes(bare(second))) k.nama = `${k.nama} ${second}`;

  const namaSama = agreed(page, nama, [...reads.map((r) => r.nama), lineValue(page.namaBaris)], letters) && agreed(page, second, reads.map((r) => r.nama2), letters);

  const jk = first('jk');
  return { ...k, jk, namaRagu: namaRagu || !namaSama, alamatRagu, alamat: joinAddress(k), ...chooseNik(reads, jk, page) };
}

// Ejaan dari folio dipakai hanya bila isinya sama (beda paling banyak 2 huruf), bukan versi singkatnya.
const letters = (s) => s.toUpperCase().replace(/[^A-Z]/g, '');
export const tidyName = (nama, namaTamu) => {
  const [a, b] = [letters(nama), letters(namaTamu)];
  return !/['’]/.test(nama) && b.length > 5 && Math.abs(a.length - b.length) < 3 && distance(a, b) <= 2 ? namaTamu.toUpperCase() : nama;
};

// Perbaiki per kata dari folio: satu huruf salah pada kata yang sama panjang, atau dua kata yang menempel.
// Folio diketik manual dan bisa salah juga, jadi setiap penggantian ditandai untuk dicek.
export function fixWords(nama, namaTamu) {
  const folio = namaTamu.toUpperCase().split(/[^A-Z]+/).filter(Boolean);
  return nama.replace(/[A-Z]{4,}/g, (word) => {
    if (folio.includes(word)) return word;
    for (let i = 0; i + 1 < folio.length; i++) {
      const [a, b] = [folio[i], folio[i + 1]];
      if (a.length > 2 && b.length > 2 && distance(word, a + b) <= 1) return `${a} ${b}`;
    }
    return folio.find((f) => f.length === word.length && distance(word, f) === 1) ?? word;
  });
}

// pages: [{type, text, alts?, nikFoto?, namaBaris?, jalanBaris?}] -> satu baris data tamu
export function buildRecord(fileName, pages, wilayah) {
  const all = (t) => pages.filter((p) => p.type === t).map((p) => p.text).join('\n');
  const folio = parseFolio(all('folio'));
  const voucher = parseVoucher(all('voucher'));
  const idPage = findIdPage(pages);
  const id = !idPage ? {} : idPage.type === 'ktp' ? readKtp(idPage, wilayah) : idPage.type === 'sim' ? parseSim(idPage.text) : parsePassport(idPage.text);
  const namaTamu = folio.namaTamu || fileName.replace(/\.pdf$/i, '').replace(/^\d+[.\s]*/, '').trim();
  const rapi = tidyName(id.nama ?? '', namaTamu);
  const nama = fixWords(rapi, namaTamu);
  return {
    file: fileName,
    bill: folio.bill || fileName.match(/^\d+/)?.[0] || '',
    namaTamu,
    jenis: idPage?.type ?? '',
    nik: id.nik ?? '',
    nama,
    namaRagu: nama !== rapi || Boolean(id.namaRagu && rapi === id.nama),
    tglLahir: id.tglLahir ?? '',
    jk: id.jk ?? '',
    alamat: id.alamat ?? '',
    idPesan: voucher.idPesan ?? '',
    ota: voucher.ota ?? '',
    mrzWarn: id.warn ?? [],
    nikRagu: id.ragu ?? false,
    alamatRagu: id.alamatRagu ?? false,
    tanpaWilayah: idPage?.type === 'ktp' && wilayah === null, // null: daftar wilayah gagal diunduh
    nikFoto: idPage?.nikFoto ?? '',
    namaFoto: idPage?.namaFoto ?? '',
    alamatFoto: idPage?.alamatFoto ?? '',
    checked: false,
  };
}

export function warnings(r) {
  const out = [];
  if (!r.jenis) out.push('KTP/paspor/SIM tidak ditemukan');
  if (r.jenis === 'ktp') {
    if (!r.nik) out.push('NIK tidak terbaca, ketik dari foto');
    else out.push(...checkNik(r.nik, r.tglLahir, r.jk));
    if (r.nik && r.nikRagu) out.push('NIK meragukan: cek manual dengan foto');
    if (r.nik && !r.checked) out.push('Cocokkan NIK angka per angka dengan foto');
  }
  if (r.jenis === 'paspor' || r.jenis === 'sim') out.push(...r.mrzWarn);
  if (r.nama && r.namaTamu && !sameName(r.nama, r.namaTamu)) out.push(`Nama di dokumen beda dengan tamu "${r.namaTamu}"`);
  if (!r.nama) out.push('Nama tidak terbaca');
  else if (r.namaRagu && !r.checked) out.push('Nama meragukan: cocokkan dengan foto');
  if (r.alamatRagu && !r.checked) out.push('Alamat meragukan: cocokkan dengan foto');
  if (r.tanpaWilayah && !r.checked) out.push('Nama daerah belum dikoreksi (daftar wilayah gagal dimuat): cocokkan alamat dengan foto');
  if (!r.idPesan) out.push('ID pemesanan tidak terbaca');
  return out;
}

// Kelompok untuk filter tabel: 'tanpa' identitas, 'perlu' dicek, atau 'aman'.
export function reviewGroup(r) {
  if (!r.jenis) return 'tanpa';
  if (r.checked) return 'aman';
  const ktpRagu = r.jenis === 'ktp' && (checkNik(r.nik, r.tglLahir, r.jk).length || r.alamat.split(', ').length < 7);
  return !r.nik || r.nikRagu || !r.nama || r.namaRagu || r.alamatRagu || ktpRagu ? 'perlu' : 'aman';
}

export const status = (r, terjemah = (s) => s) => [r.checked ? 'Sudah dicek' : 'Belum dicek', ...warnings(r)].map(terjemah).join('; ');
