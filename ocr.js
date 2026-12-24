// PaddleOCR berjalan di browser (worker terpisah). Model dan mesin dimuat dari folder program.
import { streetBoxes } from './parser.js';

const url = (p) => new URL(`./vendor/paddle/${p}`, import.meta.url).href;

// Worker dibuat dari blob: supaya ikut terkunci oleh aturan keamanan (CSP) halaman.
const createWorker = () => new Worker(URL.createObjectURL(new Blob([`import '${url('assets/worker-entry-C9UNuyOJ.js')}';`], { type: 'text/javascript' })), { type: 'module' });

let engine;
// Kartu grafis (WebGPU) jauh lebih cepat; tanpa itu memakai prosesor.
export const useGpu = Boolean(await navigator.gpu?.requestAdapter().catch(() => null));

// Mesinnya besar (10 MB), jadi baru diunduh saat pertama kali membaca.
const create = async (backend) => (await import('./vendor/paddle/paddle.mjs')).PaddleOCR.create({
  textDetectionModelName: 'PP-OCRv6_small_det',
  textDetectionModelAsset: { url: url('det.tar') },
  textRecognitionModelName: 'PP-OCRv6_small_rec',
  textRecognitionModelAsset: { url: url('rec.tar') },
  worker: { createWorker },
  ortOptions: { backend, wasmPaths: url('ort/'), numThreads: 1 },
});
function getEngine() {
  if (!engine) {
    engine = useGpu ? create('webgpu').catch(() => create('wasm')) : create('wasm');
    engine.catch(() => { engine = undefined; }); // gagal memuat: coba lagi di file berikutnya
  }
  return engine;
}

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

export async function read(canvas) {
  const [result] = await (await getEngine()).predict(canvas);
  const lines = toLines(result.items);
  return { text: lines.map((l) => l.map((b) => b.text).join(' ')).join('\n'), boxes: lines.flat() };
}

// Potongan gambar di sekitar kotak teks, untuk dicocokkan mata di atas kolomnya.
function cropBoxes(canvas, list) {
  const x = Math.min(...list.map((b) => b.x)), y = Math.min(...list.map((b) => b.y));
  const pad = (list[0].y2 - list[0].y) * 0.2;
  const c = document.createElement('canvas');
  c.width = Math.max(...list.map((b) => b.x2)) - x + pad * 2; c.height = Math.max(...list.map((b) => b.y2)) - y + pad * 2;
  c.getContext('2d').drawImage(canvas, x - pad, y - pad, c.width, c.height, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.92);
}

const nikBox = (boxes) => boxes.find((b) => b.text.replace(/\D/g, '').length >= 14);

export function nikCrop(canvas, boxes) {
  const b = nikBox(boxes);
  return b ? cropBoxes(canvas, [b]) : '';
}

// Nama panjang berlanjut ke baris di bawahnya, sebelum Tempat/Tgl Lahir.
function nameBoxes(boxes, nama) {
  if (!nama) return [];
  const h = nama.y2 - nama.y;
  const lanjut = boxes.find((b) => b.y > nama.y + h * 0.6 && b.y < nama.y2 + h * 0.6 && Math.abs(b.x - nama.x) < h * 1.5
    && !/\d{4}|^\W*Temp/i.test(b.text));
  return lanjut ? [nama, lanjut] : [nama];
}

// Bagian Alamat sampai Kecamatan, tanpa label dan pas foto.
function addressArea(boxes) {
  const top = boxes.find((b) => /^\s*A[a-z]{1,3}a[tl]/.test(b.text)) ?? boxes.find((b) => /^\s*RT/.test(b.text));
  const bottom = boxes.find((b) => /^\s*Kec/i.test(b.text));
  if (!top || !bottom || bottom.y2 <= top.y) return null;
  const h = top.y2 - top.y;
  const area = boxes.filter((b) => b.y2 > top.y - h * 0.3 && b.y < bottom.y2);
  // Nilai berada di kanan label; batasi lebar supaya pas foto tidak ikut.
  // Label dan nilai yang menyatu dalam satu kotak: ambil seluruh barisnya.
  const kanan = area.filter((b) => b.x > top.x2);
  const values = kanan.length ? kanan : area;
  // Label Alamat tidak terbaca: mulai lebih tinggi agar baris jalan di atas RT tidak terpotong.
  const atas = /^\s*RT/.test(top.text) ? 1.8 : 0.5;
  const x = Math.max(0, Math.min(...values.map((b) => b.x)) - h);
  const y = Math.max(0, Math.min(top.y - h * atas, ...streetBoxes(boxes).map((b) => b.y - h * 0.3)));
  // isi: hanya kotak nilainya, untuk sorotan yang pas (tanpa baris jenis kelamin di atasnya).
  const isi = [...values.filter((b) => (b.y + b.y2) / 2 > top.y), ...streetBoxes(boxes)];
  return { isi, x, y, x2: Math.max(...[...values, ...streetBoxes(boxes)].map((b) => b.x2)) + h, y2: bottom.y2 + h * 0.3 };
}

// Potongan alamat dan letaknya, untuk dicocokkan dengan mata.
function addressCrop(canvas, area) {
  if (!area) return '';
  const c = document.createElement('canvas');
  c.width = area.x2 - area.x; c.height = area.y2 - area.y;
  c.getContext('2d').drawImage(canvas, area.x, area.y, c.width, c.height, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.92);
}

// SIM: "RT 1/23" kadang terbaca "RT 123"; baris itu dibaca ulang sendirian.
export async function rereadSim(canvas, boxes, text) {
  const b = boxes.find((x) => /^\W*(\d\W+)?RT\W*\d{3,4}(?![\d\/])/.test(x.text));
  if (!b) return text;
  const h = b.y2 - b.y;
  const c = document.createElement('canvas');
  c.width = (b.x2 - b.x + h) * 1.5 + 60; c.height = h * 1.8 + 60;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(canvas, b.x - h * 0.5, b.y - h * 0.1, b.x2 - b.x + h, h * 1.2, 30, 30, (b.x2 - b.x + h) * 1.5, h * 1.8);
  const ulang = (await read(c)).text.replace(/\n/g, ' ');
  // Hanya angka RT/RW yang diganti; nama daerah di baris itu tetap dari bacaan utama.
  const angka = ulang.match(/\d{1,3}\s*\/\s*\d{1,3}/)?.[0];
  return angka ? text.replace(b.text, b.text.replace(/\d{3,4}/, angka)) : text;
}

// Cari baris nama (di bawah NIK) dan baris jalan, lalu baca ulang masing-masing sendirian.
export async function rereadLines(canvas, boxes) {
  const nik = nikBox(boxes);
  const value = (b) => b.text.replace(/^[A-Za-z]{3,6}\s*(?=:)/, '');
  const nama = nik && boxes.filter((b) => b.y > nik.y2 - (nik.y2 - nik.y) * 0.3 && /^[:\s]*[A-Z .,'’]{4,}$/.test(value(b)))
    .sort((a, b) => a.y - b.y)[0];
  // Baris jalan: diawali JL, atau nilai tepat di atas RT/RW (mis. PERUM ...).
  const rt = boxes.find((b) => /^\s*RT/.test(b.text));
  const jalan = boxes.find((b) => /(^|:)\s*J[UI]?L\b/.test(b.text))
    ?? (rt && boxes.filter((b) => b.x > rt.x2 && b.y < rt.y - (rt.y2 - rt.y) / 2 && b.y > rt.y - (rt.y2 - rt.y) * 2)
      .sort((a, b) => b.y - a.y)[0]);
  const line = async (b, scale = 1.3, pick) => {
    if (!b) return '';
    const h = b.y2 - b.y, w = b.x2 - b.x + h * 0.5;
    const c = document.createElement('canvas');
    c.width = w * scale + 60; c.height = h * 1.2 * scale / 1.3 + 60;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(canvas, b.x - h * 0.25, b.y - h * 0.1, w, h * 1.2, 30, 30, w * scale, h * 1.2 * scale / 1.3);
    if (pick) {
      const img = g.getImageData(0, 0, c.width, c.height), p = img.data;
      for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = pick(p[i], p[i + 1], p[i + 2]);
      g.putImageData(img, 0, 0);
    }
    return (await read(c)).text.replace(/\n/g, ' ');
  };
  // Baris yang sering salah dibaca ulang dengan beberapa olahan warna; hasilnya dipilih di parser.
  const variasi = async (b) => {
    const out = [];
    for (const pick of [undefined, Math.max, (r, g, biru) => biru]) {
      for (const scale of [1.3, 1]) out.push(await line(b, scale, pick));
    }
    return out.filter(Boolean);
  };
  // Nilai di kanan label, pada baris yang sama.
  const after = (label) => {
    const l = boxes.find((b) => label.test(b.text));
    return l && boxes.find((b) => b.x > l.x2 && Math.abs((b.y + b.y2) - (l.y + l.y2)) < l.y2 - l.y);
  };
  const barisRt = boxes.find((b) => /\d{3}\s*[\/:]\s*\d{3}/.test(b.text)) ?? after(/^\s*[RA][TI1]\W{0,2}[RA]?W/i);
  const barisLahir = boxes.filter((b) => /\d{2}\W{0,2}\d{2}\W{1,2}(19|20)\d{2}/.test(b.text)).sort((a, b) => a.y - b.y)[0];
  // Alamat dua baris: tiap potongan dibaca sendiri lalu digabung.
  const bagian = streetBoxes(boxes);
  const jalanDua = bagian.length > 1 && bagian.at(-1).y - bagian[0].y > (bagian[0].y2 - bagian[0].y) * 0.6;
  let jalanBaris = '';
  if (jalanDua) {
    const isi = [];
    for (const b of bagian) isi.push((await line(b)).replace(/^\W+/, ''));
    jalanBaris = isi.join(' ');
  } else jalanBaris = await line(jalan);
  const namaKotak = nameBoxes(boxes, nama), alamatKotak = addressArea(boxes);
  return {
    jalanDua,
    // Kotak sumber tiap data, untuk sorotan di foto.
    kotak: { nik: nik && [nik], nama: namaKotak, alamat: alamatKotak?.isi },
    namaFoto: namaKotak.length ? cropBoxes(canvas, namaKotak) : '',
    alamatFoto: addressCrop(canvas, alamatKotak),
    rtBaris: await variasi(barisRt), lahirBaris: await variasi(barisLahir),
    namaBaris: await line(nama), jalanBaris, nikBaris: await line(nik),
    kelBaris: await line(after(/^\s*Ke.{0,3}D/i)), kecBaris: await line(after(/^\s*Kec/i)),
    kotaBaris: await line(boxes.find((b) => /^\s*(KOTA|KABUPATEN)/i.test(b.text))),
  };
}
