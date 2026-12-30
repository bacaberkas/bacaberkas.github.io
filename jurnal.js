// Fungsi murni: teks halaman depan jurnal -> judul, penulis, tahun, dan seterusnya. Kotak: { text, x, y, x2, y2, page }.
export const KOLOM = [['judulArtikel', 'Judul'], ['penulis', 'Penulis'], ['tahun', 'Tahun'], ['jurnal', 'Nama jurnal'], ['volume', 'Volume(nomor), halaman'], ['doi', 'DOI'], ['abstrak', 'Abstrak']];
export const SENDIRI = [['metode', 'Metode'], ['temuan', 'Hasil penelitian'], ['catatan', 'Catatan']];

const ABSTRAK = /^\W*(a\s?b\s?s\s?t\s?r\s?a\s?(k|c\s?t)|intisari|ringkasan|summary)\b[\s:.—–-]*/i;
const AKHIR_ABSTRAK = /^\W*(kata[\s-]*kunci|key\s?-?words?|index terms|(\d+|I)?[\s.]*(pendahuluan|introduction|latar belakang)\b|article (info|history)|how to cite|copyright|©)/i;
const NAMA_JURNAL = /\b(jurnal|journal|proceedings?|prosiding|bul+etin|majalah|transactions|procedia)\b/i;
const LEMBAGA = /universit|fakultas|jurusan|program studi|prodi\b|departe?men|institut|sekolah|politeknik|akademi|faculty|school|college|hospital|rumah sakit|laborator|e-?mail|@|https?:|\bjl\b|\bjalan\b|korespond|correspond/i;
const tinggi = (b) => b.y2 - b.y;
const rapikan = (s) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

// Potongan teks yang sebaris dan berdekatan digabung; jarak lebar berarti kolom lain.
export function gabungBaris(items) {
  const baris = [];
  for (const b of items) {
    if (!b.text.trim()) continue;
    const last = baris.at(-1);
    const h = last && Math.max(tinggi(last), tinggi(b));
    const sela = last && b.x - last.x2;
    if (last && last.page === b.page && Math.abs(b.y + b.y2 - last.y - last.y2) < h && sela < h * 1.2 && sela > -h * 0.5) {
      // Huruf kecil di atas nama (tanda lembaga) dibuang; angkanya dibuang di pecahNama.
      if (tinggi(b) < tinggi(last) * 0.8 && /^[a-e*,\s]+$/.test(b.text)) continue;
      last.text += (sela > h * 0.12 ? ' ' : '') + b.text;
      last.x2 = Math.max(last.x2, b.x2);
      // Angka kecil di atas nama tidak mengubah tinggi baris.
      if (b.y2 - b.y >= tinggi(last) * 0.8) { last.y = Math.min(last.y, b.y); last.y2 = Math.max(last.y2, b.y2); }
    } else baris.push({ ...b });
  }
  return baris.map((b) => ({ ...b, text: rapikan(b.text) }));
}

// Kata yang terpotong di ujung baris disambung lagi; kata ulang (anak-anak) tetap memakai tanda hubung.
export const sambung = (teks) => teks.reduce((a, b) => {
  const potong = a.match(/([a-z]+)-$/);
  if (!potong || !/^[a-z]/.test(b)) return a ? `${a} ${b}` : b;
  return b.startsWith(potong[1]) ? a + b : a.slice(0, -1) + b;
}, '');

export const adaAbstrak = (baris) => baris.some((b) => ABSTRAK.test(b.text));

function cariJudul(baris) {
  const urut = baris.map(tinggi).sort((a, b) => a - b);
  const biasa = urut[Math.floor(urut.length / 2)];
  const akhir = baris.findIndex((b) => ABSTRAK.test(b.text));
  const blok = [];
  for (const b of akhir < 0 ? baris : baris.slice(0, akhir)) {
    const last = blok.at(-1)?.at(-1);
    const sama = last && Math.abs(tinggi(b) - tinggi(last)) < tinggi(last) * 0.15 && b.y > last.y && b.y - last.y2 < tinggi(last);
    if (sama) blok.at(-1).push(b); else blok.push([b]);
  }
  const ukuran = (l) => l.reduce((n, b) => n + tinggi(b), 0) / l.length;
  const kata = (l) => l.map((b) => b.text).join(' ').split(' ').length;
  return blok.filter((l) => ukuran(l) > biasa * 1.1 && kata(l) >= 3 && !/^(vol|no|e-?issn|p-?issn|issn|http|www|article info)/i.test(l[0].text)
    && !(NAMA_JURNAL.test(l[0].text) && kata(l) < 9)).sort((a, b) => ukuran(b) - ukuran(a))[0] ?? [];
}

const GELAR = /^(dr|prof|ir|drs|dra|s|m|ph|st|mt|mm|se|msi|mkom|skom)\.?$|^(S|M|Ph|Dr|A)\.\s?[A-Z][A-Za-z.]*$/;
// "Rahma Contoh1*, Bagas Fiktif2 dan Lia" -> nama yang dipisah titik koma.
function pecahNama(teks) {
  return teks.replace(/[\d*†‡§¶⁎∗()]+/g, ',').split(/\s*[,;&]\s*|\s+(?:dan|and)\s+/i).map((n) => n.replace(/^(dan|and)\s+/i, '').replace(/^[\s.]+|(\s+[a-e])?\s*$/g, ''))
    .filter((n) => n.length > 2 && !GELAR.test(n));
}
const sepertiNama = (teks) => teks.length > 3 && !/[?!:]/.test(teks) && teks.replace(/\b(dan|and|de|van|der|den|von|bin|binti|al|el)\b/g, '').split(/[\s,;&]+/).every((k) => !/^[a-z]{2,}/.test(k));

function cariPenulis(baris, judul) {
  if (!judul.length) return [];
  const mulai = baris.indexOf(judul.at(-1)) + 1, hasil = [];
  for (const b of baris.slice(mulai, mulai + 12)) {
    if (ABSTRAK.test(b.text) || LEMBAGA.test(b.text)) break;
    if (sepertiNama(b.text) && !/\b(19|20)\d\d\b/.test(b.text) && !NAMA_JURNAL.test(b.text)) hasil.push(b);
    else if (hasil.length) break;
  }
  return hasil;
}

function cariAbstrak(baris) {
  const i = baris.findIndex((b) => ABSTRAK.test(b.text));
  if (i < 0) return { teks: '', kotak: [] };
  const kepala = baris[i], sisa = kepala.text.replace(ABSTRAK, '');
  const kotak = sisa ? [kepala] : [], teks = sisa ? [sisa] : [];
  let kolom = kepala, atas = kepala;
  // Judul "Abstrak" di tengah dengan isi pendek di kiri: tidak ada baris tepat di bawahnya, jadi pakai baris terdekat.
  const dekat = sisa ? [] : baris.filter((b) => b.page === kepala.page && b.y > kepala.y2 - tinggi(kepala) * 0.3 && b.y - kepala.y2 < tinggi(kepala) * 2.5);
  if (dekat.length && !dekat.some((b) => b.x <= kepala.x2 && b.x2 >= kepala.x)) kolom = { x: Math.min(kepala.x, dekat[0].x), x2: kepala.x2 };
  for (const b of baris) {
    if (b.y <= atas.y || b.page !== kepala.page || b.x > kolom.x2 || b.x2 < kolom.x) continue;
    if (AKHIR_ABSTRAK.test(b.text) || ABSTRAK.test(b.text) || (teks.length && b.y - atas.y2 > tinggi(b) * 2.5)) break;
    // Judul "Abstrak" sering di tengah; baris isi pertama menentukan lebar kolomnya.
    if (!teks.length || (teks.length === 1 && sisa)) kolom = { x: Math.min(kolom.x, b.x), x2: Math.max(kolom.x2, b.x2) };
    kotak.push(b); teks.push(b.text); atas = b;
  }
  return { teks: sambung(teks), kotak };
}

const cocok = (baris, pola) => { for (const b of baris) { const m = b.text.match(pola); if (m) return [b, m]; } return []; };

// halaman: daftar baris per halaman (paling banyak tiga halaman depan).
export function uraiJurnal(halaman, tahunIni = new Date().getFullYear()) {
  // Baris asli tidak pernah sepanjang ini; tanpa batas, PDF yang sengaja dirusak bisa membuat tab macet.
  halaman = halaman.map((h) => h.map((b) => ({ ...b, text: b.text.slice(0, 500) })));
  const depan = halaman.find(adaAbstrak) ?? halaman[0] ?? [];
  let judul = cariJudul(depan), asal = depan;
  if (!judul.length && halaman[0]) { asal = halaman[0]; judul = cariJudul(asal); }
  const penulis = cariPenulis(asal, judul), abstrak = cariAbstrak(depan);
  // Data terbitan ada di kepala atau kaki halaman, bukan di dalam judul atau abstrak.
  const pinggir = [depan, ...halaman.filter((h) => h !== depan)].flat().filter((b) => !judul.includes(b) && !abstrak.kotak.includes(b));
  const semua = [depan, ...halaman.filter((h) => h !== depan)].flat();
  const [bDoi, mDoi] = cocok(semua.filter((b) => /doi/i.test(b.text)).concat(depan), /\b10\.\d{4,9}\/[^\s"<>,;]+/);
  const [bJurnal, mJurnal] = cocok(pinggir.map((b) => ({ ...b, text: b.text.replace(/\S*(https?:|www\.|@)\S*/g, ' ').trim() })).filter((b) => NAMA_JURNAL.test(b.text) && !/^\W*(copyright|©|how to cite|published|diterbitkan)/i.test(b.text)),
    /^\W*(.{4,90}?)\W*(?=$|\bvol|\bno(mor)?\b[.\s]*\d|\b[ep]?-?issn|\(?\b(19|20)\d\d\b)/i);
  const [bVol, mVol] = cocok(pinggir, /\bvol(?:ume)?\b[.:\s]*(\d+|[IVXL]+\b)/i);
  const nomor = bVol?.text.match(/\b(?:no|nomor|number|issue|edisi)\b[.:\s]*(\d+)/i) ?? bVol?.text.match(/\bvol\D*\d+\s*\((\d+)\)/i);
  const hal = cocok(pinggir, /\b(?:hal(?:aman)?|hlm|pp?|pages?)\b[.:\s]*(\d+)\s*[-–—]\s*(\d+)/i)[1];
  const TAHUN = /\b((?:19|20)\d\d)\b/;
  const bertanda = pinggir.filter((b) => /\bvol|\bno\b|©|copyright|issn|publi|terbit|accepted|diterima|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|january|february|march|may|june|july|august|october|december/i.test(b.text) || NAMA_JURNAL.test(b.text));
  const [bTahun, mTahun] = cocok(bertanda.filter((b) => +(b.text.match(TAHUN)?.[1] ?? 9999) <= tahunIni + 1), TAHUN);
  return {
    data: {
      judulArtikel: sambung(judul.map((b) => b.text)),
      penulis: pecahNama(penulis.map((b) => b.text).join(', ')).join('; '),
      tahun: mTahun?.[1] ?? '',
      jurnal: mJurnal?.[1].replace(/[\s,|:–-]+$/, '') ?? '',
      volume: [mVol && mVol[1] + (nomor ? `(${nomor[1]})` : ''), hal && `${hal[1]}–${hal[2]}`].filter(Boolean).join(', '),
      doi: mDoi?.[0].replace(/[.)\]]+$/, '') ?? '',
      abstrak: abstrak.teks,
    },
    kotak: { judulArtikel: judul, penulis, tahun: [bTahun], jurnal: [bJurnal], volume: [bVol], doi: [bDoi], abstrak: abstrak.kotak },
  };
}

// Data resmi hanya dipakai bila judulnya memang ada di halaman depan; DOI di catatan kaki bisa milik artikel lain.
const kata = (s) => s.normalize('NFKC').toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? [];
export function judulCocok(judul, teks) {
  const ada = new Set(kata(teks)), dicari = kata(judul);
  return dicari.length > 0 && dicari.filter((k) => ada.has(k)).length / dicari.length >= 0.7;
}

export function peringatanJurnal(r) {
  const w = [];
  if (!r.judulArtikel && !r.abstrak) w.push('Sepertinya bukan jurnal. Untuk KTP atau voucher, pilih Tamu hotel di halaman awal');
  if (!r.doi) w.push('Tanpa DOI: cocokkan semua kolom dengan PDF');
  else if (r.resmi === 'beda') w.push('Data resmi DOI tidak cocok dengan judul di PDF: cek semua kolom');
  else if (r.resmi === 'gagal') w.push('Data resmi DOI tidak bisa diambil: cocokkan semua kolom dengan PDF');
  if (!r.judulArtikel) w.push('Judul tidak terbaca');
  if (!r.penulis) w.push('Penulis tidak terbaca');
  if (!r.abstrak) w.push('Abstrak tidak terbaca');
  return w;
}

// Gaya APA: nama belakang dulu, nama depan disingkat.
function namaApa(nama) {
  if (nama.includes(',')) return nama;
  const k = nama.split(' ');
  let i = k.length - 1;
  while (i > 1 && /^(van|der|den|de|von|bin|binti|al|el)$/i.test(k[i - 1])) i--;
  return i < 1 ? nama : `${k.slice(i).join(' ')}, ${k.slice(0, i).map((x) => `${x[0].toUpperCase()}.`).join(' ')}`;
}
export function daftarPustaka(records) {
  return records.map((r) => {
    const p = r.penulis.split(/\s*;\s*/).filter(Boolean).map(namaApa);
    const penulis = p.length > 1 ? `${p.slice(0, -1).join(', ')}, & ${p.at(-1)}` : p[0] ?? '';
    const terbitan = [r.jurnal, r.volume].filter(Boolean).join(', ');
    const judul = r.judulArtikel.replace(/\.$/, '');
    const tahun = `(${r.tahun || 'n.d.'}).`;
    return [penulis ? `${penulis} ${tahun} ${judul}.` : `${judul}. ${tahun}`, terbitan && `${terbitan}.`, r.doi && `https://doi.org/${r.doi}`].filter(Boolean).join(' ');
  }).sort((a, b) => a.localeCompare(b)).join('\n');
}
