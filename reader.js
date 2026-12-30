// Satu PDF -> satu baris data (tamu atau jurnal). Semua di memori.
import { pageType, ktpScore, buildRecord, findIdPage } from './parser.js';
import { cardBox, toMark, boxWith } from './kotak.js';
import { read, newCanvas, toGray, nikCrop, rereadLines, rereadSim } from './ocr.js';
import { loadRegions } from './wilayah.js';
import { gabungBaris, adaAbstrak, uraiJurnal, judulCocok } from './jurnal.js';
import { dataResmi } from './crossref.js';

loadRegions(); // diunduh lebih awal; bila gagal, dicoba lagi di tiap file

const PAGE_SIZE = 1600; // sisi terpanjang halaman, piksel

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

// KTP dibaca ulang dengan beberapa olahan gambar, plus potongan foto untuk dicocokkan mata.
async function readKtpExtras(canvas, boxes) {
  const alts = [];
  for (const [scale, filter, colourDrop] of [[0.6, 'none'], [1, 'none', true], [1, 'blur(1px)']]) {
    const c = newCanvas(canvas.width * scale, canvas.height * scale);
    const g = c.getContext('2d');
    g.filter = filter;
    g.drawImage(canvas, 0, 0, c.width, c.height);
    // Latar KTP berwarna terang di salah satu kanal; teks hitam gelap di semua kanal.
    if (colourDrop) toGray(c, Math.max);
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

async function openPdf(data) {
  const pdfjs = await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
  return pdfjs.getDocument({ data, isEvalSupported: false });
}
const toUrl = async (canvas) => URL.createObjectURL(await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9)));

// onPage(nomor, jumlah) dipanggil sebelum tiap halaman; lempar error di situ untuk berhenti.
export async function readPdf(name, bytes, onPage) {
  const task = await openPdf(bytes);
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
      pages.push({ type, text, ...extra, boxes: found.boxes, asal: found.asal, width: canvas.width, height: canvas.height, url: await toUrl(canvas) });
    }
    const record = buildRecord(name, pages, await loadRegions());
    return { ...record, marks: findMarks(record, pages), pages };
  } catch (e) {
    release(pages);
    throw e;
  } finally {
    await task.destroy();
  }
}

// Teks asli di dalam PDF, dengan letaknya di gambar halaman. Teks miring (cap di pinggir) dilewati.
async function pageText(page, width) {
  const viewport = page.getViewport({ scale: 1 });
  const scale = width / viewport.width;
  const { items } = await page.getTextContent();
  return items.flatMap(({ str, transform: [a, b, c, d, e, f], width: w }) => {
    const h = Math.hypot(c, d) * scale;
    if (!str.trim() || !h || Math.abs(b) > Math.abs(a) * 0.1) return [];
    const [x, y] = viewport.convertToViewportPoint(e, f).map((v) => v * scale);
    return [{ text: str, x, y: y - h * 0.8, x2: x + w * scale, y2: y + h * 0.2 }];
  });
}
// PDF hasil scan tidak punya teks; ada juga yang teksnya rusak (hurufnya bukan huruf).
function textUsable(boxes) {
  const s = boxes.map((b) => b.text).join('').replace(/\s/g, '');
  const letters = s.match(/[a-z]/gi)?.length ?? 0;
  return letters > 200 && letters > s.length * 0.6;
}

// Jurnal: cukup paling banyak tiga halaman depannya. Halaman lain dibuka saat diminta.
export async function readJournal(name, bytes, onPage) {
  const file = new Blob([bytes]);
  const task = await openPdf(bytes);
  const pages = [];
  try {
    const pdf = await task.promise;
    const lines = [], front = Math.min(3, pdf.numPages);
    let asText = true;
    for (let n = 1; n <= front && (asText || !lines.some(adaAbstrak)); n++) {
      onPage(n, front);
      const page = await pdf.getPage(n), { width: w, height: h } = page.getViewport({ scale: 1 });
      const width = w * PAGE_SIZE / Math.max(w, h), height = h * PAGE_SIZE / Math.max(w, h);
      let boxes = await pageText(page, width), canvas;
      asText = textUsable(boxes);
      // Setelah abstraknya ketemu, halaman berikutnya hanya dilihat teksnya: DOI dan nama jurnal sering ada di kepalanya.
      if (!lines.some(adaAbstrak)) {
        canvas = await render(page);
        if (!asText) ({ boxes } = await read(canvas));
      }
      lines.push(gabungBaris(boxes.map((b) => ({ ...b, page: n - 1 }))));
      pages.push({ width, height, url: canvas && await toUrl(canvas) });
    }
    const { data, kotak } = uraiJurnal(lines);
    let resmi = '';
    if (data.doi) {
      const found = await dataResmi(data.doi);
      const cocok = found && judulCocok(found.judulArtikel, lines.flat().map((b) => b.text).join(' '));
      resmi = !found ? 'gagal' : cocok ? 'ya' : 'beda';
      // Abstrak di PDF lebih lengkap; dari Crossref hanya bila di PDF tidak ketemu.
      if (cocok) for (const [k, v] of Object.entries(found)) if (v && !(k === 'abstrak' && data.abstrak)) data[k] = v;
    }
    const marks = {};
    for (const [key, all] of Object.entries(kotak)) {
      const boxes = all.filter(Boolean), page = boxes[0]?.page;
      if (boxes.length) marks[key] = { page, ...toMark(boxes, pages[page].width, pages[page].height) };
    }
    while (pages.length < pdf.numPages) pages.push({});
    return { name, ...data, metode: '', temuan: '', catatan: '', resmi, marks, pages, file };
  } catch (e) {
    release(pages);
    throw e;
  } finally {
    await task.destroy();
  }
}

// Gambar satu halaman jurnal yang belum pernah dibuka.
export async function openPage(file, n) {
  const task = await openPdf(await file.arrayBuffer());
  try {
    return await toUrl(await render(await (await task.promise).getPage(n + 1)));
  } finally {
    await task.destroy();
  }
}

export const release = (pages) => pages.forEach((p) => p.url && URL.revokeObjectURL(p.url));
