// PaddleOCR berjalan di browser (worker terpisah). Model dan mesin dimuat dari folder program.
import { toLines, nikBox, nameBoxes, addressArea, ktpRows } from './kotak.js';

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

export async function read(canvas) {
  const [result] = await (await getEngine()).predict(canvas);
  const lines = toLines(result.items);
  return { text: lines.map((l) => l.map((b) => b.text).join(' ')).join('\n'), boxes: lines.flat() };
}

export function newCanvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  return c;
}

// Tiap piksel menjadi abu-abu; `warna` memilih nilainya dari merah, hijau, biru.
export function toGray(c, warna) {
  const g = c.getContext('2d'), img = g.getImageData(0, 0, c.width, c.height), p = img.data;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = warna(p[i], p[i + 1], p[i + 2]);
  g.putImageData(img, 0, 0);
}

function crop(canvas, x, y, w, h) {
  const c = newCanvas(w, h);
  c.getContext('2d').drawImage(canvas, x, y, c.width, c.height, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.92);
}

// Potongan gambar di sekitar kotak teks, untuk dicocokkan mata di atas kolomnya.
function cropBoxes(canvas, list) {
  const x = Math.min(...list.map((b) => b.x)), y = Math.min(...list.map((b) => b.y));
  const pad = (list[0].y2 - list[0].y) * 0.2;
  return crop(canvas, x - pad, y - pad, Math.max(...list.map((b) => b.x2)) - x + pad * 2, Math.max(...list.map((b) => b.y2)) - y + pad * 2);
}

export function nikCrop(canvas, boxes) {
  const b = nikBox(boxes);
  return b ? cropBoxes(canvas, [b]) : '';
}

// SIM: "RT 1/23" kadang terbaca "RT 123"; baris itu dibaca ulang sendirian.
export async function rereadSim(canvas, boxes, text) {
  const b = boxes.find((x) => /^\W*(\d\W+)?RT\W*\d{3,4}(?![\d\/])/.test(x.text));
  if (!b) return text;
  const h = b.y2 - b.y;
  const c = newCanvas((b.x2 - b.x + h) * 1.5 + 60, h * 1.8 + 60);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(canvas, b.x - h * 0.5, b.y - h * 0.1, b.x2 - b.x + h, h * 1.2, 30, 30, (b.x2 - b.x + h) * 1.5, h * 1.8);
  const ulang = (await read(c)).text.replace(/\n/g, ' ');
  // Hanya angka RT/RW yang diganti; nama daerah di baris itu tetap dari bacaan utama.
  const angka = ulang.match(/\d{1,3}\s*\/\s*\d{1,3}/)?.[0];
  return angka ? text.replace(b.text, b.text.replace(/\d{3,4}/, angka)) : text;
}

// Satu baris dibaca sendirian di atas latar putih.
async function readLine(canvas, b, scale = 1.3, warna) {
  if (!b) return '';
  const h = b.y2 - b.y, w = b.x2 - b.x + h * 0.5;
  const c = newCanvas(w * scale + 60, h * 1.2 * scale / 1.3 + 60);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(canvas, b.x - h * 0.25, b.y - h * 0.1, w, h * 1.2, 30, 30, w * scale, h * 1.2 * scale / 1.3);
  if (warna) toGray(c, warna);
  return (await read(c)).text.replace(/\n/g, ' ');
}

// Baris yang sering salah dibaca ulang dengan beberapa olahan warna; hasilnya dipilih di parser.
async function readVariants(canvas, b) {
  const out = [];
  for (const warna of [undefined, Math.max, (r, g, biru) => biru]) {
    for (const scale of [1.3, 1]) out.push(await readLine(canvas, b, scale, warna));
  }
  return out.filter(Boolean);
}

// Baris-baris penting KTP dibaca ulang masing-masing sendirian, plus potongan fotonya.
export async function rereadLines(canvas, boxes) {
  const baris = ktpRows(boxes);
  const line = (b) => readLine(canvas, b);
  let jalanBaris;
  if (baris.jalanDua) {
    const isi = [];
    for (const b of baris.jalanDua) isi.push((await line(b)).replace(/^\W+/, ''));
    jalanBaris = isi.join(' ');
  } else jalanBaris = await line(baris.jalan);
  const nama = nameBoxes(boxes, baris.nama), alamat = addressArea(boxes);
  return {
    jalanDua: Boolean(baris.jalanDua),
    // Kotak sumber tiap data, untuk sorotan di foto.
    kotak: { nik: baris.nik && [baris.nik], nama, alamat: alamat?.isi },
    namaFoto: nama.length ? cropBoxes(canvas, nama) : '',
    alamatFoto: alamat ? crop(canvas, alamat.x, alamat.y, alamat.x2 - alamat.x, alamat.y2 - alamat.y) : '',
    rtBaris: await readVariants(canvas, baris.rt), lahirBaris: await readVariants(canvas, baris.lahir),
    namaBaris: await line(baris.nama), jalanBaris, nikBaris: await line(baris.nik),
    kelBaris: await line(baris.kel), kecBaris: await line(baris.kec), kotaBaris: await line(baris.kota),
  };
}
