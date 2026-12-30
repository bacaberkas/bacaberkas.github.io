// Fungsi murni: teks halaman depan jurnal -> judul, penulis, tahun, dan seterusnya. Kotak: { text, x, y, x2, y2, page }.
export const KOLOM = [['judulArtikel', 'Judul'], ['penulis', 'Penulis'], ['tahun', 'Tahun'], ['jurnal', 'Nama jurnal'], ['volume', 'Volume(nomor), halaman'], ['doi', 'DOI'], ['abstrak', 'Abstrak']];
export const SENDIRI = [['metode', 'Metode'], ['temuan', 'Hasil penelitian'], ['catatan', 'Catatan']];

const ABSTRAK = /^\W*(a\s?b\s?s\s?t\s?r\s?a\s?(k|c\s?t)|intisari|ringkasan|summary|resumo|resumen)\b[\s:.—–-]*/i;
const KUNCI = /^\W*(kata[\s-]*kunci|key\s?-?words?|index terms|palavras|palabras)/i;
const AKHIR_ABSTRAK = /^\W*((\d+|I)?[\s.]*(pendahuluan|introduction|latar belakang)\W*$|article (info|history)|how to cite|copyright|©)/i;
// Harus ada huruf besarnya: "abstrak" di tengah kalimat bukan judul bagian.
const kepalaAbstrak = (s) => /[A-Z]/.test(s.match(ABSTRAK)?.[0] ?? '');
const NAMA_JURNAL = /\b(jurnal|journal|proceedings?|prosiding|bul+etin|majalah|transactions|procedia)\b/i;
const LEMBAGA = /universit|fakultas|jurusan|program studi|prodi\b|departe?men|institut|sekolah|\bsm[pka] |\bcv\b|\bpt\b|politeknik|\bdosen\b|\bbagian\b|mahasiswa|\brsud\b|info artikel|article info|akademi|faculty|school|college|hospital|rumah sakit|laborator|e-?mail|@|https?:|\bjl\b|\bjalan\b|korespond|correspond/i;
const tinggi = (b) => b.y2 - b.y;
const rapikan = (s) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

// Potongan teks yang sebaris dan berdekatan digabung; jarak lebar berarti kolom lain.
export function gabungBaris(items) {
  const baris = [], baru = [];
  for (const b of items) {
    if (!b.text.trim()) continue;
    const last = baris.at(-1);
    const h = last && Math.max(tinggi(last), tinggi(b));
    // Huruf tebal di sebagian PDF dibuat dengan menulis teks yang sama beberapa kali di tempat yang sama.
    if (baru.some((o) => o.page === b.page && o.text.includes(b.text) && Math.abs(o.y - b.y) < h * 0.2 && b.x > o.x - h * 0.3 && b.x2 < o.x2 + h * 0.3)) continue;
    baru.push(b); if (baru.length > 20) baru.shift();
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
  if (/[A-Za-z\d]-$/.test(a) && /^[A-Z\d]/.test(b)) return a + b;
  if (!potong || !/^[a-z]/.test(b)) return a ? `${a} ${b}` : b;
  return b.startsWith(potong[1]) ? a + b : a.slice(0, -1) + b;
}, '');

export const adaAbstrak = (baris) => baris.some((b) => kepalaAbstrak(b.text) || KUNCI.test(b.text));

// Isi PDF sering tidak berurutan (nomor halaman di kaki bisa muncul lebih dulu): urutkan dari atas, lalu kiri.
function urutkan(baris) {
  const hasil = [];
  for (const b of [...baris].sort((p, q) => p.y - q.y)) {
    const awal = hasil.at(-1)?.[0];
    if (awal && b.y - awal.y < tinggi(awal) * 0.4) hasil.at(-1).push(b); else hasil.push([b]);
  }
  return hasil.flatMap((l) => l.sort((p, q) => p.x - q.x));
}

function cariJudul(baris) {
  const urut = baris.map(tinggi).sort((a, b) => a - b);
  const biasa = urut[Math.floor(urut.length / 2)];
  const akhir = baris.findIndex((b) => kepalaAbstrak(b.text));
  const blok = [];
  for (const b of akhir < 0 ? baris : baris.slice(0, akhir)) {
    const last = blok.at(-1)?.at(-1);
    const sebaris = last && Math.abs(b.y - last.y) < tinggi(last) * 0.4 && b.x - last.x2 < tinggi(last) * 4; // kata yang direnggangkan
    const sama = last && Math.abs(tinggi(b) - tinggi(last)) < tinggi(last) * 0.15 && (sebaris || (b.y > last.y && b.y - last.y2 < tinggi(last)))
      && !(/\p{L}\d/u.test(b.text) && sepertiNama(b.text));
    if (sama) blok.at(-1).push(b); else blok.push([b]);
  }
  const ukuran = (l) => l.reduce((n, b) => n + tinggi(b), 0) / l.length;
  const kata = (l) => l.map((b) => b.text).join(' ').split(' ').filter((k) => /[\p{L}\d]{2}/u.test(k)).length;
  const calon = blok.filter((l) => kata(l) >= 3 && !l.some((b) => /@|https?:|\bissn\b/i.test(b.text)) && !(kata(l) < 8 && /\b(19|20)\d\d\W*$/.test(l[0].text)) && !/^\W*(vol(ume)?|no|hal|e-?issn|p-?issn|issn|http|www|doi|article info|received|diterima)\b/i.test(l[0].text)
    && !/\bvol(ume)?\b/i.test(l[0].text) && !(NAMA_JURNAL.test(l[0].text) && kata(l) < 9));
  const semuaBesar = calon.filter((l) => ukuran(l) > biasa * 1.1), panjang = semuaBesar.filter((l) => kata(l) >= 4);
  const besar = panjang.length ? panjang : semuaBesar;
  // Ukuran yang hampir sama: yang paling atas. Judul seukuran isi: blok pertama sebelum abstrak.
  if (!besar.length) return akhir < 0 ? [] : calon.find((l) => kata(l) >= 4) ?? [];
  const terbesar = Math.max(...besar.map(ukuran));
  return besar.find((l) => ukuran(l) >= terbesar * 0.88);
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
  let sebelum = '', lembaga = false;
  for (const b of baris.slice(mulai, mulai + 30)) {
    if (kepalaAbstrak(b.text) || KUNCI.test(b.text)) break;
    if (LEMBAGA.test(b.text)) lembaga = true;
    else if (sepertiNama(b.text) && !/\b(19|20)\d\d\b/.test(b.text) && !NAMA_JURNAL.test(b.text)) {
      // Setelah nama kampus, hanya nama yang bertanda angka atau didahului email; selain itu kota atau negara.
      if (!lembaga || (/@/.test(sebelum) && b.text.split(' ').length < 7)) hasil.push(b);
    } else if (hasil.length && !lembaga) break;
    sebelum = b.text;
  }
  return hasil;
}

function cariAbstrak(baris) {
  const kepala2 = baris.filter((b) => kepalaAbstrak(b.text));
  let kepala = kepala2.find((b) => /^\W*(abstrak|intisari)/i.test(b.text)) ?? kepala2[0];
  if (!kepala) return tanpaJudul(baris);
  const sisa = kepala.text.replace(ABSTRAK, '');
  const kotak = sisa ? [kepala] : [], teks = sisa ? [sisa] : [];
  // Judul "Abstrak" di tengah dengan isi pendek di kiri: tidak ada baris tepat di bawahnya, jadi pakai baris terdekat.
  const lebar = (k) => {
    const dekat = baris.filter((b) => b.page === k.page && b.y > k.y2 - tinggi(k) * 0.3 && b.y - k.y2 < tinggi(k) * 2.5);
    return dekat.length && !dekat.some((b) => b.x <= k.x2 && b.x2 >= k.x) ? { x: Math.min(k.x, dekat[0].x), x2: k.x2 } : k;
  };
  let kolom = sisa ? kepala : lebar(kepala), atas = kepala;
  for (const b of baris) {
    if (b === kepala || b.y < atas.y - tinggi(b) * 0.3 || b.page !== kepala.page || b.x > kolom.x2 || b.x2 < kolom.x) continue;
    if (kepalaAbstrak(b.text) && !teks.length) { kepala = atas = b; kolom = lebar(b); continue; } // "ABSTRACT" lalu "Abstrak"
    if (AKHIR_ABSTRAK.test(b.text) || KUNCI.test(b.text) || kepalaAbstrak(b.text) || (teks.length && b.y - atas.y2 > tinggi(b) * 2.5)) break;
    // Baris isi pertama menentukan lebar kolomnya.
    if (!teks.length || (teks.length === 1 && sisa)) kolom = { x: Math.min(kolom.x, b.x), x2: Math.max(kolom.x2, b.x2) };
    kotak.push(b); teks.push(b.text); atas = b;
  }
  return { teks: sambung(teks), kotak };
}

// Abstrak tanpa judul: paragraf tepat di atas "Keywords".
function tanpaJudul(baris) {
  const i = baris.findIndex((b) => KUNCI.test(b.text)), kotak = [];
  for (let n = i - 1, bawah = baris[i]; n >= 0; n--) {
    const b = baris[n];
    if (b.x > bawah.x2 || b.x2 < bawah.x) continue;
    if (bawah.y - b.y2 > tinggi(b) * (kotak.length ? 0.8 : 2.5) || Math.abs(tinggi(b) - tinggi(bawah)) > tinggi(b) * 0.15) break;
    kotak.unshift(b); bawah = b;
  }
  return kotak.length < 3 ? { teks: '', kotak: [] } : { teks: sambung(kotak.map((b) => b.text)), kotak };
}

const cocok = (baris, pola) => { for (const b of baris) { const m = b.text.match(pola); if (m) return [b, m]; } return []; };

// halaman: daftar baris per halaman (paling banyak tiga halaman depan).
export function uraiJurnal(halaman, tahunIni = new Date().getFullYear()) {
  // Baris asli tidak pernah sepanjang ini; tanpa batas, PDF yang sengaja dirusak bisa membuat tab macet.
  halaman = halaman.map((h) => h.map((b) => ({ ...b, text: b.text.slice(0, 500) }))).map(urutkan);
  const depan = halaman.find(adaAbstrak) ?? halaman[0] ?? [];
  let judul = cariJudul(depan), asal = depan;
  if (!judul.length && halaman[0]) { asal = halaman[0]; judul = cariJudul(asal); }
  const penulis = cariPenulis(asal, judul), abstrak = cariAbstrak(depan);
  // Data terbitan ada di kepala atau kaki halaman, bukan di dalam judul atau abstrak.
  const pinggir = [depan, ...halaman.filter((h) => h !== depan)].flat().filter((b) => !judul.includes(b) && !abstrak.kotak.includes(b));
  // Kepala dan kaki halaman: di atas judul, atau di tepi atas dan bawah.
  const bawah = halaman.map((h) => Math.max(0, ...h.map((b) => b.y2)));
  const nomorHalaman = (b) => halaman.findIndex((h) => h.includes(b));
  const tepi = pinggir.filter((b) => (asal.includes(b) && judul[0] && b.y < judul[0].y) || b.y < bawah[nomorHalaman(b)] * 0.09 || b.y2 > bawah[nomorHalaman(b)] * 0.93);
  const [bDoi, mDoi] = cocok([...depan.filter((b) => /doi/i.test(b.text)), ...depan, ...tepi, ...halaman.flat().filter((b) => /doi\.org/i.test(b.text))], /\b10\.\d{4,9}\/[^\s"<>,;]+/);
  // Kepala halaman dulu: di kaki halaman bisa ada catatan kaki yang menyebut jurnal lain.
  const dariAtas = [...tepi].sort((a, b) => a.y - b.y);
  let [bJurnal, mJurnal] = cocok(dariAtas.map((b) => ({ ...b, text: b.text.replace(/\S*(https?:|www\.|@)\S*/g, ' ').trim() })).filter((b) => NAMA_JURNAL.test(b.text) && !/^\W*(copyright|©|how to cite|published|diterbitkan)/i.test(b.text)),
    /^[\W\d]*(.{4,90}?)\W*(?=$|\bvol|\bno(mor)?\b[.\s]*\d|\b[ep]?-?issn|\(e-|\(?\b(19|20)\d\d\b)/i);
  // Nama tanpa kata "jurnal": yang tertulis tepat sebelum volumenya.
  if (!bJurnal) [bJurnal, mJurnal] = cocok(tepi, /^\W*([A-Z][^\d|]{6,80}?)[\s,.|]*\b(?:vol(?:ume)?|v)\b[.\s]*\d/i);
  if (!bJurnal) [bJurnal, mJurnal] = cocok(tepi, /^\W*([A-Z][^\d|]{6,80}?)[\s,.]*\(?(?:19|20)\d\d\)?\s*[;,]\s*\d/);
  const [bVol, mVol] = cocok(pinggir, /\b(?:vol(?:ume)?|v(?=\.\s?\d))\b[.:\s]*(\d+|[IVXL]+\b)/i);
  const nomor = bVol?.text.match(/\b(?:no|nomor|number|issue|edisi|n(?=\.))\b[.:\s]*(\d+)/i) ?? bVol?.text.match(/\bvol\D*\d+\s*\((\d+)\)/i);
  const hal = cocok(pinggir, /\b(?:hal(?:aman)?|hlm|pp?|pages?)\b[.:\s]*(\d+)\s*[-–—]\s*(\d+)/i)[1];
  const TAHUN = /\b((?:19|20)\d\d)\b/;
  // Tahun hanya dari kepala atau kaki halaman dan keterangan terbit; tahun di isi artikel hampir selalu tahun lain.
  const diAtas = tepi.filter((b) => judul[0] && asal.includes(b) && b.y < judul[0].y);
  const terbit = pinggir.filter((b) => /©|copyright|\bpubli|\bterbit|\bditerbitkan|\baccepted|\bditerima|\bdisetujui/i.test(b.text));
  const bervolume = dariAtas.filter((b) => /\bvol|\bv\.\s?\d|\bissn|\bno\b/i.test(b.text) || NAMA_JURNAL.test(b.text));
  const [bTahun, mTahun] = cocok([...diAtas, ...bervolume, ...terbit].filter((b) => +(b.text.match(TAHUN)?.[1] ?? 9999) <= tahunIni + 1), TAHUN);
  return {
    data: {
      judulArtikel: sambung(judul.map((b) => b.text)),
      penulis: pecahNama(penulis.map((b) => b.text).join(', ')).join('; '),
      tahun: mTahun?.[1] ?? '',
      jurnal: mJurnal?.[1].replace(/(\s\d+)?[\s,|:–-]*$/, '') ?? '',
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
