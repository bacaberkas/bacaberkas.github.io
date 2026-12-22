// Data tamu hanya hidup di variabel memori; tidak ada IndexedDB atau server.
// Satu-satunya yang diingat browser: nomor update terakhir yang sudah dibaca.
import * as pdfjs from './vendor/pdf.min.mjs';
import { pageType, ktpScore, buildRecord, findIdPage, warnings, status, reviewGroup } from './parser.js';
import { xlsx } from './xlsx.js';
import { read, nikCrop, addressCrop, rereadLines, useGpu } from './ocr.js';
import { CLIENT_ID, API_KEY } from './config.js';

// Daftar nama wilayah untuk mengoreksi salah baca; tanpa berkas ini program tetap jalan.
const wilayah = fetch('vendor/wilayah.json').then((r) => r.json()).then((j) => j.data).catch(() => null);

pdfjs.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';

const $ = (id) => document.getElementById(id);
const FIELDS = [['nik', 'NIK / No. Paspor / No. SIM'], ['nama', 'Nama'], ['alamat', 'Alamat'], ['idPesan', 'ID Pemesanan']];
let records = [], current = 0, pageNo = 0, zoom = 1, busy = false;

// Hitung mundur sisa waktu. Perkiraan awal per file diperbaiki dengan hasil nyata; angkanya tidak pernah naik.
let timer;
let perFile = useGpu ? 22000 : 120000; // tebakan awal; setelah file pertama mengikuti hasil nyata
const duration = (ms) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s} detik` : `${Math.floor(s / 60)} menit ${s % 60} detik`;
};
function startLoading(total) {
  const state = { file: 0, page: 0, pages: 4 };
  const start = performance.now();
  let end = perFile * total;
  const tick = () => {
    const left = end - (performance.now() - start);
    $('bar').value = (state.file + state.page / state.pages) / total;
    $('eta').textContent = left > 1000 ? `· sisa sekitar ${duration(left)}` : '· sisa beberapa detik';
  };
  const fileDone = () => {
    const elapsed = performance.now() - start;
    perFile = elapsed / state.file;
    end = Math.min(end, elapsed + perFile * (total - state.file));
    tick();
  };
  $('loading').hidden = false;
  tick();
  timer = setInterval(tick, 1000);
  return { state, tick, fileDone };
}
function stopLoading() {
  clearInterval(timer);
  $('loading').hidden = true;
}

// Latar KTP berwarna terang di salah satu kanal; teks hitam gelap di semua kanal.
function dropBackground(g, c) {
  const img = g.getImageData(0, 0, c.width, c.height), p = img.data;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = Math.max(p[i], p[i + 1], p[i + 2]);
  g.putImageData(img, 0, 0);
}

function rotate(source, turn) {
  const c = document.createElement('canvas');
  c.width = source.height; c.height = source.width;
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  g.rotate(turn * Math.PI / 2);
  g.drawImage(source, -source.width / 2, -source.height / 2);
  return c;
}

let stop = false;
async function readPdf(name, bytes, { state, tick }, report) {
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
  const pdf = await task.promise;
  const pages = [];
  state.pages = pdf.numPages;
  for (let n = 1; n <= pdf.numPages; n++) {
    if (stop) { await task.destroy(); throw new Error('dihentikan'); }
    report(`halaman ${n}/${pdf.numPages}`);
    tick();
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 1600 / Math.max(base.width, base.height) });
    let canvas = document.createElement('canvas');
    canvas.width = viewport.width; canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport, intent: 'print' }).promise;
    let { text, boxes } = await read(canvas);
    // Sebagian besar kotak teks berdiri tegak: foto miring, coba putar dua arah.
    if (boxes.filter((b) => b.y2 - b.y > (b.x2 - b.x) * 1.5).length > boxes.length / 2) {
      for (const turn of [1, -1]) {
        const turned = rotate(canvas, turn);
        const next = await read(turned);
        if (ktpScore(next.text) > ktpScore(text)) { canvas = turned; ({ text, boxes } = next); break; }
      }
    }
    const type = pageType(text);
    let extra = {};
    if (type === 'ktp') {
      const alts = [];
      for (const [scale, filter] of [[0.6, 'none'], [1, 'colour'], [1, 'blur(1px)']]) {
        const small = document.createElement('canvas');
        small.width = canvas.width * scale; small.height = canvas.height * scale;
        const g = small.getContext('2d');
        g.filter = filter === 'colour' ? 'none' : filter;
        g.drawImage(canvas, 0, 0, small.width, small.height);
        if (filter === 'colour') dropBackground(g, small);
        alts.push((await read(small)).text);
      }
      extra = { nikFoto: nikCrop(canvas, boxes), alamatFoto: addressCrop(canvas, boxes), alts, ...await rereadLines(canvas, boxes) };
    }
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    pages.push({ type, text, ...extra, url: URL.createObjectURL(blob) });
    state.page = n;
    tick();
  }
  await task.destroy();
  return { ...buildRecord(name, pages, await wilayah), pages };
}

const MAX_FILES = 100; // per sesi, supaya browser tidak berat

// sources: [{name, load: () => Promise<ArrayBuffer>}]
let all = [], first = 1, taken = 0, failed = [];
async function process(sources, from = Math.max(1, Math.floor(+$('from').value) || 1)) {
  if (busy || !sources.length) return;
  const batch = sources.slice(from - 1, from - 1 + MAX_FILES);
  if (!batch.length) { $('error').textContent = `Hanya ada ${sources.length} file, tidak bisa mulai dari file ke-${from}.`; return; }
  busy = true;
  stop = false;
  $('stop').disabled = false;
  records.forEach((r) => r.pages.forEach((p) => URL.revokeObjectURL(p.url)));
  records = []; failed = []; current = 0;
  all = sources; first = from; taken = batch.length;
  view('start');
  $('error').textContent = '';
  $('summary').hidden = true;
  const loading = startLoading(batch.length);
  for (const [i, s] of batch.entries()) {
    Object.assign(loading.state, { file: i, page: 0 });
    if (i) loading.fileDone();
    const report = (t) => { $('step').textContent = `Membaca file ke-${from + i} (${i + 1} dari ${batch.length}), ${t}`; };
    report('mengambil file');
    try {
      records.push(await readPdf(s.name, await s.load(), loading, report));
      if (records.length === 1) show(0);
      else updateHeader();
    } catch (e) {
      if (!stop) { console.error(e); failed.push(s.name); }
    }
    if (stop) { taken = records.length + failed.length; break; }
  }
  busy = false;
  stopLoading();
  updateHeader();
  showSummary();
}

function showSummary() {
  const next = first + taken;
  $('summaryText').textContent = [
    stop && 'Dihentikan.',
    taken ? `File ke-${first} sampai ${next - 1} dari ${all.length}: ${records.length} berhasil dibaca.` : 'Belum ada file yang selesai dibaca.',
    failed.length && `${failed.length} gagal: ${failed.join(', ')}.`,
  ].filter(Boolean).join(' ');
  $('more').hidden = next > all.length;
  $('more').textContent = `Lanjut file ${next}–${Math.min(next + MAX_FILES - 1, all.length)}`;
  $('summary').hidden = false;
}
$('stop').onclick = () => { stop = true; $('stop').disabled = true; $('step').textContent = 'Menghentikan…'; };
$('more').onclick = () => {
  if (records.length && !confirm('Sudah Download Excel? Hasil sesi ini akan dihapus dari layar.')) return;
  process(all, first + taken);
};

function view(name) {
  for (const id of ['start', 'review', 'results']) $(id).hidden = id !== name;
}

function updateHeader() {
  const done = records.filter((r) => r.checked).length;
  $('progress').textContent = `${done}/${records.length} dicek`;
  const r = records[current];
  if (r) {
    $('title').textContent = `${r.bill} ${r.namaTamu} (${current + 1}/${records.length})`;
    $('next').disabled = current >= records.length - 1;
  }
  $('showResults').hidden = !records.length;
}

function showPage(n) {
  const r = records[current];
  pageNo = n; zoom = 1;
  $('page').src = r.pages[n].url;
  $('page').style.width = '100%';
  $('page').style.transform = '';
  delete $('page').dataset.turn;
  [...$('pages').children].forEach((b, i) => b.setAttribute('aria-current', i === n));
}

function showWarnings() {
  $('warnings').replaceChildren(...warnings(records[current]).map((w) => Object.assign(document.createElement('li'), { textContent: w })));
}

function show(i) {
  current = i;
  const r = records[i];
  view('review');
  $('pages').replaceChildren(...r.pages.map((p, n) => {
    const b = document.createElement('button');
    b.textContent = `${n + 1}. ${p.type}`;
    b.onclick = () => showPage(n);
    return b;
  }));
  $('fields').replaceChildren(...FIELDS.map(([key, label]) => {
    const box = document.createElement('div');
    box.className = 'field';
    const l = Object.assign(document.createElement('label'), { textContent: label, htmlFor: key });
    const input = document.createElement(key === 'alamat' ? 'textarea' : 'input');
    if (key === 'alamat') input.rows = 4;
    Object.assign(input, { id: key, value: r[key], autocomplete: 'off', spellcheck: false });
    input.oninput = () => { r[key] = input.value.trim(); r.checked = false; showWarnings(); updateHeader(); };
    const copy = Object.assign(document.createElement('button'), { textContent: 'Copy', onclick: () => navigator.clipboard.writeText(input.value) });
    box.append(l);
    if (key === 'nik' && r.nikFoto) box.append(Object.assign(document.createElement('img'), { src: r.nikFoto, alt: 'Potongan foto NIK', className: 'nik-foto' }));
    if (key === 'alamat' && r.alamatFoto) box.append(Object.assign(document.createElement('img'), { src: r.alamatFoto, alt: 'Potongan foto alamat', className: 'nik-foto' }));
    box.append(input, copy);
    return box;
  }));
  $('prev').disabled = i === 0;
  const idPage = r.pages.indexOf(findIdPage(r.pages));
  showPage(Math.max(0, idPage));
  showWarnings();
  updateHeader();
}

const HEAD = ['No Bill', 'Nama Tamu', 'NIK / No Paspor', 'Nama', 'ID Pemesanan', 'OTA', 'Alamat', 'Status'];
const rows = () => records.map((r) => [r.bill, r.namaTamu, r.nik, r.nama, r.idPesan, r.ota, r.alamat, status(r)]);
const confirmUnchecked = () => records.every((r) => r.checked) || confirm('Masih ada tamu yang belum dicek. Lanjutkan?');

function showResults() {
  view('results');
  $('copied').textContent = '';
  const tr = (cells, tag) => {
    const row = document.createElement('tr');
    row.append(...cells.map((v) => Object.assign(document.createElement(tag), { textContent: v })));
    return row;
  };
  const thead = document.createElement('thead');
  thead.append(tr(HEAD, 'th'));
  const tbody = document.createElement('tbody');
  const only = $('filter').value;
  tbody.append(...rows().flatMap((cells, i) => {
    if (only && reviewGroup(records[i]) !== only) return [];
    const row = tr(cells, 'td');
    row.tabIndex = 0;
    row.onclick = () => show(i);
    row.onkeydown = (e) => { if (e.key === 'Enter') show(i); };
    return [row];
  }));
  $('table').replaceChildren(thead, tbody);
  $('shown').textContent = `${tbody.children.length} dari ${records.length} ditampilkan. Excel dan Copy tetap memuat semua.`;
}

$('showResults').onclick = showResults;
$('filter').onchange = showResults;
$('back').onclick = () => show(current);
$('prev').onclick = () => show(current - 1);
$('next').onclick = () => show(current + 1);
$('check').onclick = () => {
  records[current].checked = true;
  if (current < records.length - 1) show(current + 1);
  else { updateHeader(); showResults(); }
};
const setZoom = (z) => { zoom = Math.min(4, Math.max(0.5, z)); $('page').style.width = `${zoom * 100}%`; };
$('zoomIn').onclick = () => setZoom(zoom + 0.25);
$('zoomOut').onclick = () => setZoom(zoom - 0.25);
$('rotate').onclick = () => {
  const turn = (+($('page').dataset.turn ?? 0) + 90) % 360;
  $('page').dataset.turn = turn;
  $('page').style.transform = `rotate(${turn}deg)`;
};
$('copyAll').onclick = async () => {
  if (!confirmUnchecked()) return;
  // Awalan ' menjaga NIK tetap teks saat di-paste ke Excel/Sheets.
  const clean = (v) => String(v).replace(/[\t\r\n]+/g, ' ').replace(/^(?=[=+\-@])/, "'").replace(/^(?=\d{12,}$)/, "'");
  await navigator.clipboard.writeText([HEAD, ...rows()].map((r) => r.map(clean).join('\t')).join('\n'));
  $('copied').textContent = 'Tersalin.';
};
$('download').onclick = () => {
  if (!confirmUnchecked()) return;
  const url = URL.createObjectURL(xlsx([HEAD, ...rows()]));
  Object.assign(document.createElement('a'), { href: url, download: `data-tamu-${first}-${first + taken - 1}.xlsx` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

$('files').onchange = (e) => process([...e.target.files].sort((a, b) => a.name.localeCompare(b.name)).map((f) => ({ name: f.name, load: () => f.arrayBuffer() })));

// Google Drive, hanya baca. Folder publik cukup API key; folder tertutup pakai token (di memori saja).
let token = '';
async function drive(path) {
  const url = `https://www.googleapis.com/drive/v3/${path}${token ? '' : `&key=${API_KEY}`}`;
  const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: 'no-store' });
  if (!res.ok) throw new Error(`Google Drive menolak (${res.status})`);
  return res;
}

async function readFolder(id) {
  const files = [];
  let pageToken = '';
  do {
    const q = new URLSearchParams({ q: `'${id}' in parents and mimeType='application/pdf' and trashed=false`, fields: 'nextPageToken,files(id,name)', orderBy: 'name', pageSize: '200', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', pageToken });
    const json = await (await drive(`files?${q}`)).json();
    files.push(...json.files);
    pageToken = json.nextPageToken ?? '';
  } while (pageToken);
  if (!files.length) throw new Error(token ? 'Tidak ada PDF di folder itu.' : 'Tidak ada PDF, atau folder tidak publik. Coba login Google.');
  await process(files.map((f) => ({ name: f.name, load: async () => (await drive(`files/${f.id}?alt=media&supportsAllDrives=true`)).arrayBuffer() })));
}

$('drive').disabled = !CLIENT_ID;
if (!CLIENT_ID) $('error').textContent = 'Login Google belum diatur (lihat README). Sementara pakai pilihan file.';
const folderId = () => {
  const id = $('folder').value.match(/folders\/([\w-]+)/)?.[1];
  $('error').textContent = id ? '' : 'Link folder tidak dikenali.';
  return id;
};
$('open').disabled = !API_KEY;
$('open').onclick = async () => {
  const id = folderId();
  if (!id) return;
  token = '';
  $('open').disabled = true;
  try { await readFolder(id); } catch (e) { $('error').textContent = e.message; }
  $('open').disabled = false;
};
$('drive').onclick = () => {
  const id = folderId();
  if (!id) return;
  if (!window.google) { $('error').textContent = 'Login Google belum termuat. Cek internet lalu coba lagi.'; return; }
  google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: 'https://www.googleapis.com/auth/drive.readonly',
    callback: async (r) => {
      if (!r.access_token) { $('error').textContent = 'Login dibatalkan.'; return; }
      token = r.access_token;
      try { await readFolder(id); } catch (e) { $('error').textContent = e.message; }
    },
    error_callback: (e) => { $('error').textContent = `Login Google gagal (${e.type}). Coba klik lagi.`; },
  }).requestAccessToken();
};

window.addEventListener('beforeunload', (e) => { if (records.length) e.preventDefault(); });

// Riwayat update. Titik merah muncul bila ada nomor yang belum pernah dibuka.
let latest = 0;
async function loadNews() {
  try {
    const news = await (await fetch('changelog.json', { cache: 'no-store' })).json();
    latest = news[0].versi;
    $('newsList').replaceChildren(...news.map((n, i) => {
      const box = document.createElement('details');
      box.open = i === 0;
      box.append(Object.assign(document.createElement('summary'), { textContent: `Update ${n.versi} · ${n.tanggal} · ${n.judul}` }));
      for (const [key, label] of [['berhasil', 'Berhasil'], ['belum', 'Belum berhasil / perlu dicek']]) {
        if (!n[key]?.length) continue;
        const list = document.createElement('ul');
        list.className = key;
        list.append(...n[key].map((t) => Object.assign(document.createElement('li'), { textContent: t })));
        box.append(Object.assign(document.createElement('h3'), { textContent: label }), list);
      }
      return box;
    }));
    $('newsDot').hidden = latest <= +(localStorage.getItem('updateDibaca') ?? 0);
  } catch { /* offline: abaikan */ }
}
$('newsButton').onclick = () => {
  $('news').showModal();
  localStorage.setItem('updateDibaca', latest);
  $('newsDot').hidden = true;
};
loadNews();

let version;
async function checkVersion() {
  try {
    const v = (await (await fetch('version.json', { cache: 'no-store' })).json()).version;
    if (version && v !== version) { $('update').hidden = false; loadNews(); }
    version ??= v;
  } catch { /* offline: abaikan */ }
}
checkVersion();
setInterval(checkVersion, 5 * 60 * 1000);
