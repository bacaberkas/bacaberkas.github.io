// PaddleOCR berjalan di browser (worker terpisah). Model dan mesin dimuat dari folder program.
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

// Potongan gambar baris NIK, untuk dicocokkan mata di atas kolom NIK.
export function nikCrop(canvas, boxes) {
  const b = boxes.find((x) => x.text.replace(/\D/g, '').length >= 14);
  if (!b) return '';
  const pad = (b.y2 - b.y) * 0.2;
  const c = document.createElement('canvas');
  c.width = b.x2 - b.x + pad * 2; c.height = b.y2 - b.y + pad * 2;
  c.getContext('2d').drawImage(canvas, b.x - pad, b.y - pad, c.width, c.height, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.92);
}

// Potongan bagian Alamat sampai Kecamatan, untuk dicocokkan dengan mata.
export function addressCrop(canvas, boxes) {
  const top = boxes.find((b) => /^\s*A[a-z]{1,3}a[tl]/.test(b.text)) ?? boxes.find((b) => /^\s*RT/.test(b.text));
  const bottom = boxes.find((b) => /^\s*Kec/i.test(b.text));
  if (!top || !bottom || bottom.y2 <= top.y) return '';
  const h = top.y2 - top.y;
  const area = boxes.filter((b) => b.y2 > top.y - h * 0.3 && b.y < bottom.y2);
  // Nilai berada di kanan label; batasi lebar supaya pas foto tidak ikut.
  const values = area.filter((b) => b.x > top.x2);
  if (!values.length) return '';
  const x = Math.max(0, Math.min(...values.map((b) => b.x)) - h), y = Math.max(0, top.y - h * 0.5);
  const c = document.createElement('canvas');
  c.width = Math.max(...values.map((b) => b.x2)) - x + h; c.height = bottom.y2 - y + h * 0.3;
  c.getContext('2d').drawImage(canvas, x, y, c.width, c.height, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.92);
}

// Cari baris nama (di bawah NIK) dan baris jalan, lalu baca ulang masing-masing sendirian.
export async function rereadLines(canvas, boxes) {
  const nik = boxes.find((b) => b.text.replace(/\D/g, '').length >= 14);
  const value = (b) => b.text.replace(/^[A-Za-z]{3,6}\s*(?=:)/, '');
  const nama = nik && boxes.filter((b) => b.y > nik.y2 - (nik.y2 - nik.y) * 0.3 && /^[:\s]*[A-Z .,'’]{4,}$/.test(value(b)))
    .sort((a, b) => a.y - b.y)[0];
  // Baris jalan: diawali JL, atau nilai tepat di atas RT/RW (mis. PERUM ...).
  const rt = boxes.find((b) => /^\s*RT/.test(b.text));
  const jalan = boxes.find((b) => /(^|:)\s*J[UI]?L\b/.test(b.text))
    ?? (rt && boxes.filter((b) => b.x > rt.x2 && b.y < rt.y - (rt.y2 - rt.y) / 2 && b.y > rt.y - (rt.y2 - rt.y) * 2)
      .sort((a, b) => b.y - a.y)[0]);
  const line = async (b) => {
    if (!b) return '';
    const h = b.y2 - b.y, w = b.x2 - b.x + h * 0.5;
    const c = document.createElement('canvas');
    c.width = w * 1.3 + 60; c.height = h * 1.2 + 60;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(canvas, b.x - h * 0.25, b.y - h * 0.1, w, h * 1.2, 30, 30, w * 1.3, h * 1.2);
    return (await read(c)).text.replace(/\n/g, ' ');
  };
  // Nilai di kanan label, pada baris yang sama.
  const after = (label) => {
    const l = boxes.find((b) => label.test(b.text));
    return l && boxes.find((b) => b.x > l.x2 && Math.abs((b.y + b.y2) - (l.y + l.y2)) < l.y2 - l.y);
  };
  return {
    namaBaris: await line(nama), jalanBaris: await line(jalan), nikBaris: await line(nik),
    kelBaris: await line(after(/^\s*Ke.{0,3}D/i)), kecBaris: await line(after(/^\s*Kec/i)),
    kotaBaris: await line(boxes.find((b) => /^\s*(KOTA|KABUPATEN)/i.test(b.text))),
  };
}
