// Satu PDF -> satu baris data tamu: render tiap halaman, OCR, lalu uraikan. Semua di memori.
import { pageType, ktpScore, buildRecord, cardBox, findIdPage, toMark, boxWith } from './parser.js';
import { read, nikCrop, rereadLines, rereadSim } from './ocr.js';


// Daftar nama wilayah untuk mengoreksi salah baca; tanpa berkas ini program tetap jalan.
const wilayah = fetch('vendor/wilayah.json').then((r) => r.json()).then((j) => j.data).catch(() => null);

const PAGE_SIZE = 1600; // sisi terpanjang halaman, piksel

function newCanvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  return c;
}

async function render(page) {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: PAGE_SIZE / Math.max(base.width, base.height) });
  const canvas = newCanvas(viewport.width, viewport.height);
  // intent 'print' membuat render tetap jalan saat tab tidak sedang dilihat.
  await page.render({ canvasContext: canvas.getContext('2d'), viewport, intent: 'print' }).promise;
  return canvas;
}

function rotate(source, turn) {
  const c = newCanvas(source.height, source.width);
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  g.rotate(turn * Math.PI / 2);
  g.drawImage(source, -source.width / 2, -source.height / 2);
  return c;
}

// Sebagian besar kotak teks berdiri tegak: foto miring, coba putar dua arah.
async function readUpright(canvas) {
  const found = await read(canvas);
  const tall = found.boxes.filter((b) => b.y2 - b.y > (b.x2 - b.x) * 1.5).length;
  if (tall > found.boxes.length / 2) {
    for (const turn of [1, -1]) {
      const turned = rotate(canvas, turn);
      const next = await read(turned);
      if (ktpScore(next.text) > ktpScore(found.text)) return { canvas: turned, ...next };
    }
  }
  return { canvas, ...found };
}

// Kartu kecil di halaman (bersebelahan dengan struk, dsb.) dibaca ulang dari potongan yang diperbesar.
async function zoomCard(found) {
  const box = cardBox(found.boxes, found.canvas.width);
  if (!box) return found;
  const c = newCanvas(box.w * 2, box.h * 2);
  c.getContext('2d').drawImage(found.canvas, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
  const next = await read(c);
  return ktpScore(next.text) >= ktpScore(found.text) ? { canvas: c, asal: { x: box.x, y: box.y, scale: 2 }, ...next } : found;
}

// Latar KTP berwarna terang di salah satu kanal; teks hitam gelap di semua kanal.
function dropBackground(g, c) {
  const img = g.getImageData(0, 0, c.width, c.height), p = img.data;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = Math.max(p[i], p[i + 1], p[i + 2]);
  g.putImageData(img, 0, 0);
}

// KTP dibaca ulang dengan beberapa olahan gambar, plus potongan foto untuk dicocokkan mata.
async function readKtpExtras(canvas, boxes) {
  const alts = [];
  for (const [scale, filter, colourDrop] of [[0.6, 'none'], [1, 'none', true], [1, 'blur(1px)']]) {
    const c = newCanvas(canvas.width * scale, canvas.height * scale);
    const g = c.getContext('2d');
    g.filter = filter;
    g.drawImage(canvas, 0, 0, c.width, c.height);
    if (colourDrop) dropBackground(g, c);
    alts.push((await read(c)).text);
  }
  return { alts, nikFoto: nikCrop(canvas, boxes), ...await rereadLines(canvas, boxes) };
}

// Letak tiap data di foto: { nik: { page, x, y, w, h }, ... }. Yang tidak pasti letaknya dilewati.
function findMarks(record, pages) {
  const marks = {};
  const add = (key, page, boxes) => {
    const mark = record[key] && page && toMark(boxes, page.width, page.height, page.asal);
    if (mark) marks[key] = { page: pages.indexOf(page), ...mark };
  };
  const kartu = findIdPage(pages);
  for (const key of ['nik', 'nama', 'alamat']) {
    const lain = kartu && key !== 'alamat' && boxWith(kartu.boxes, record[key]);
    add(key, kartu, kartu?.kotak?.[key] ?? (lain ? [lain] : []));
  }
  const voucher = pages.find((p) => p.type === 'voucher' && boxWith(p.boxes, record.idPesan));
  if (voucher) add('idPesan', voucher, [boxWith(voucher.boxes, record.idPesan)]);
  return marks;
}

// onPage(nomor, jumlah) dipanggil sebelum tiap halaman; lempar error di situ untuk berhenti.
export async function readPdf(name, bytes, onPage) {
  const pdfjs = await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
  const pages = [];
  try {
    const pdf = await task.promise;
    for (let n = 1; n <= pdf.numPages; n++) {
      onPage(n, pdf.numPages);
      let found = await readUpright(await render(await pdf.getPage(n)));
      const type = pageType(found.text);
      // Gambar halaman yang disimpan tetap utuh; potongan kartu hanya untuk dibaca.
      const { canvas } = found;
      if (type === 'ktp') found = await zoomCard(found);
      if (type === 'sim') found.text = await rereadSim(canvas, found.boxes, found.text);
      const { text } = found;
      const extra = type === 'ktp' ? await readKtpExtras(found.canvas, found.boxes) : {};
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
      pages.push({ type, text, ...extra, boxes: found.boxes, asal: found.asal, width: canvas.width, height: canvas.height, url: URL.createObjectURL(blob) });
    }
    const record = buildRecord(name, pages, await wilayah);
    return { ...record, marks: findMarks(record, pages), pages };
  } catch (e) {
    release(pages);
    throw e;
  } finally {
    await task.destroy();
  }
}

export const release = (pages) => pages.forEach((p) => URL.revokeObjectURL(p.url));
