// Fungsi murni: letak kotak teks hasil OCR -> baris, bagian KTP, dan sorotan. Kotak: { text, x, y, x2, y2 }.

// Label RT/RW sering salah eja: "RTFW", "AT/EW", "R1/RW".
const LABEL_KEC = /^\s*K[ea]c/i; // "Kacamatan"
const LABEL_RT = /^\s*(RT|[RA][TI1]\W{0,2}[A-Z]?W)/i;

// Potongan teks digabung menjadi baris: yang tingginya sejajar, diurutkan kiri ke kanan.
export function toLines(items) {
  const boxes = items.map(({ text, poly }) => {
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    return { text, x: Math.min(...xs), y: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
  }).sort((a, b) => a.y + a.y2 - b.y - b.y2);
  const lines = [];
  for (const b of boxes) {
    const last = lines.at(-1)?.at(-1);
    if (last && (b.y + b.y2) / 2 - (last.y + last.y2) / 2 < (last.y2 - last.y) * 0.5) lines.at(-1).push(b);
    else lines.push([b]);
  }
  return lines.map((l) => l.sort((a, b) => a.x - b.x));
}

// Kartu yang hanya mengisi sebagian halaman (mis. bersebelahan dengan struk) dipotong lalu dibaca ulang.
// Lebarnya diperkirakan dari judul provinsi, yang berada di tengah kartu.
export function cardBox(boxes, width) {
  const judul = boxes.find((b) => /P[A-Z]{1,3}V[I1L]NS/i.test(b.text));
  const label = boxes.find((b) => /^\s*N[I1l]K/.test(b.text));
  if (!judul || !label) return null;
  const separuh = (judul.x + judul.x2) / 2 - label.x;
  const x = Math.max(0, label.x - separuh * 0.1);
  const w = Math.min(width - x, separuh * 2.2);
  if (separuh <= 0 || w > width * 0.75) return null;
  return { x, y: Math.max(0, judul.y - (judul.y2 - judul.y)), w, h: w * 0.68 };
}

export const nikBox = (boxes) => boxes.find((b) => b.text.replace(/\D/g, '').length >= 14);

// Nama panjang berlanjut ke baris di bawahnya, sebelum Tempat/Tgl Lahir.
export function nameBoxes(boxes, nama) {
  if (!nama) return [];
  const h = nama.y2 - nama.y;
  const lanjut = boxes.find((b) => b.y > nama.y + h * 0.6 && b.y < nama.y2 + h * 0.6 && Math.abs(b.x - nama.x) < h * 1.5
    && !/\d{4}|^\W*Temp/i.test(b.text));
  return lanjut ? [nama, lanjut] : [nama];
}

// Baris jalan: diawali JL, atau nilai tepat di atas RT/RW (mis. PERUM ...).
function streetRow(boxes) {
  const jl = boxes.find((b) => /(^|:)\s*J[UI]?L\b/.test(b.text));
  const rt = boxes.find((b) => LABEL_RT.test(b.text));
  if (jl || !rt) return jl;
  const h = rt.y2 - rt.y;
  return boxes.filter((b) => b.x > rt.x2 && b.y < rt.y - h / 2 && b.y > rt.y - h * 2).sort((a, b) => b.y - a.y)[0];
}

// Bagian Alamat sampai Kecamatan, tanpa label dan pas foto.
export function addressArea(boxes) {
  const top = boxes.find((b) => /^\s*A[a-z]{1,3}a([tl]|[a-z]\b)/.test(b.text)) ?? boxes.find((b) => LABEL_RT.test(b.text));
  const bottom = boxes.find((b) => LABEL_KEC.test(b.text));
  if (!top || !bottom || bottom.y2 <= top.y) return null;
  const h = top.y2 - top.y;
  const potongan = streetBoxes(boxes);
  const jalan = potongan.length ? potongan : [streetRow(boxes)].filter(Boolean);
  const area = boxes.filter((b) => b.y2 > top.y - h * 0.3 && b.y < bottom.y2);
  // Nilai berada di kanan label; batasi lebar supaya pas foto tidak ikut.
  // Label dan nilai yang menyatu dalam satu kotak: ambil seluruh barisnya.
  const kanan = area.filter((b) => b.x > top.x2);
  const values = kanan.length ? kanan : area;
  // Label Alamat tidak terbaca: mulai lebih tinggi agar baris jalan di atas RT tidak terpotong.
  const atas = LABEL_RT.test(top.text) ? 1.8 : 0.5;
  const x = Math.max(0, Math.min(...values.map((b) => b.x)) - h);
  const y = Math.max(0, Math.min(top.y - h * atas, ...jalan.map((b) => b.y - h * 0.3)));
  // isi: hanya kotak nilainya, untuk sorotan yang pas (tanpa baris jenis kelamin di atasnya).
  const isi = [...new Set([...jalan, ...values.filter((b) => (b.y + b.y2) / 2 > top.y && (b.y + b.y2) / 2 < bottom.y2)])];
  return { isi, x, y, x2: Math.max(...[...values, ...jalan].map((b) => b.x2)) + h, y2: bottom.y2 + h * 0.3 };
}

// Baris KTP yang dibaca ulang sendirian. Yang tidak ditemukan bernilai undefined.
export function ktpRows(boxes) {
  const nik = nikBox(boxes);
  // Nilai di kanan label, pada baris yang sama.
  const after = (label) => {
    const l = boxes.find((b) => label.test(b.text));
    return l && boxes.find((b) => b.x > l.x2 && Math.abs((b.y + b.y2) - (l.y + l.y2)) < l.y2 - l.y);
  };
  // Nama: baris huruf besar pertama di bawah NIK.
  const tanpaLabel = (b) => b.text.replace(/^[A-Za-z]{3,6}\s*(?=:)/, '');
  const nama = nik && boxes.filter((b) => b.y > nik.y2 - (nik.y2 - nik.y) * 0.3 && /^[:\s]*[A-Z .,'’]{4,}$/.test(tanpaLabel(b)))
    .sort((a, b) => a.y - b.y)[0];
  const jalan = streetRow(boxes);
  const bagian = streetBoxes(boxes);
  return {
    nik, nama, jalan,
    // Alamat dua baris: semua potongannya, untuk dibaca satu per satu lalu digabung.
    jalanDua: bagian.length > 1 && bagian.at(-1).y - bagian[0].y > (bagian[0].y2 - bagian[0].y) * 0.6 ? bagian : null,
    rt: boxes.find((b) => /\d{3}\s*[\/:]\s*\d{3}/.test(b.text)) ?? after(LABEL_RT),
    lahir: boxes.filter((b) => /\d{2}\W{0,2}\d{2}\W{1,2}(19|20)\d{2}/.test(b.text)).sort((a, b) => a.y - b.y)[0],
    kel: after(/^\s*K[ea].{0,3}D/i),
    kec: after(LABEL_KEC),
    kota: boxes.find((b) => /^\s*(KOTA|KABUPATEN)/i.test(b.text)),
  };
}

// Semua potongan nilai alamat: di kolom kanan, di antara baris jenis kelamin dan RT/RW (bisa dua baris).
export function streetBoxes(boxes) {
  const rt = boxes.find((b) => LABEL_RT.test(b.text));
  const jk = boxes.find((b) => /PEREMPUAN|LAKI/i.test(b.text));
  if (!rt || !jk) return [];
  const mid = (b) => (b.y + b.y2) / 2, h = rt.y2 - rt.y;
  return boxes.filter((b) => b.x > rt.x2 && mid(b) > mid(jk) + h * 0.7 && mid(b) < mid(rt) - h * 0.7)
    .sort((a, b) => (Math.abs(mid(a) - mid(b)) < h * 0.5 ? a.x - b.x : a.y - b.y));
}

// Letak sekumpulan kotak teks di gambar halaman, dalam persen, untuk sorotan di layar.
// asal: letak dan pembesaran potongan kartu bila teksnya dibaca dari potongan.
export function toMark(boxes, width, height, asal = { x: 0, y: 0, scale: 1 }) {
  if (!boxes?.length) return null;
  const pad = Math.min(...boxes.map((b) => b.y2 - b.y)) * 0.15;
  const x = Math.min(...boxes.map((b) => b.x)) - pad, y = Math.min(...boxes.map((b) => b.y)) - pad;
  const x2 = Math.max(...boxes.map((b) => b.x2)) + pad, y2 = Math.max(...boxes.map((b) => b.y2)) + pad;
  const pct = (v, total) => (v / asal.scale / total) * 100;
  return { x: pct(x + asal.x * asal.scale, width), y: pct(y + asal.y * asal.scale, height), w: pct(x2 - x, width), h: pct(y2 - y, height) };
}

// Kotak yang memuat sebuah nilai (ID pemesanan, nomor paspor/SIM, nama), tanpa peduli spasi dan tanda baca.
export function boxWith(boxes, value) {
  const bersih = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cari = bersih(value);
  return cari.length < 4 ? undefined : boxes.find((b) => bersih(b.text).includes(cari));
}
