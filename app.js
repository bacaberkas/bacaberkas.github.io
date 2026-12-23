// Data tamu hanya hidup di variabel memori; tidak ada IndexedDB atau server.
// Yang diingat browser hanya pilihan tema (theme.js) dan nomor update terakhir yang sudah dibaca.
import { findIdPage, warnings, status, reviewGroup } from './parser.js';
import { readPdf, release } from './reader.js';
import { folderId, listFolder, login, canOpenPublic, canLogin } from './drive.js';
import { xlsx } from './xlsx.js';
import { useGpu } from './ocr.js';
import { track } from './stats.js';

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

const MAX_REFUSED = 3;

// sources: [{name, load: () => Promise<ArrayBuffer>}]
let all = [], first = 1, taken = 0, failed = [], stop = false;

// Selama membaca, sumber baru tidak bisa dipilih.
function setBusy(value) {
  busy = value;
  $('files').disabled = $('from').disabled = $('count').disabled = value;
  if (value) $('reset').hidden = true;
  $('open').disabled = value || !canOpenPublic;
  $('drive').disabled = value || !canLogin;
}

async function readBatch(sources, from = Math.max(1, Math.floor(+$('from').value) || 1)) {
  if (busy || !sources.length) return;
  const batch = sources.slice(from - 1, from - 1 + +$('count').value);
  if (!batch.length) { $('error').textContent = `Hanya ada ${sources.length} file, tidak bisa mulai dari file ke-${from}.`; return; }
  setBusy(true);
  stop = false;
  $('stop').disabled = false;
  records.forEach((r) => release(r.pages));
  records = []; failed = []; current = 0;
  all = sources; first = from; taken = batch.length;
  view('start');
  $('error').textContent = '';
  $('summary').hidden = true;
  const loading = startLoading(batch.length);
  const started = performance.now();
  let refused = 0, blocked = false; // unduhan Drive yang gagal berturut-turut
  for (const [i, s] of batch.entries()) {
    Object.assign(loading.state, { file: i, page: 0 });
    if (i) loading.fileDone();
    const report = (t) => { $('step').textContent = `Membaca file ke-${from + i} (${i + 1} dari ${batch.length}), ${t}`; };
    report('mengambil file');
    try {
      const bytes = await s.load().catch((e) => { if (s.remote) refused++; throw e; });
      refused = 0;
      const record = await readPdf(s.name, bytes, (n, total) => {
        if (stop) throw new Error('dihentikan');
        Object.assign(loading.state, { page: n - 1, pages: total });
        report(`halaman ${n}/${total}`);
        loading.tick();
      });
      records.push({ ...record, folder: s.folder });
      if (records.length === 1) show(0);
      else updateHeader();
    } catch (e) {
      if (!stop) { console.error(e); failed.push(s.folder ? `${s.folder}/${s.name}` : s.name); }
    }
    if (refused === MAX_REFUSED) {
      // Yang baru ditolak tidak dihitung, supaya tombol Lanjut mengulanginya.
      failed.splice(-refused);
      taken = records.length + failed.length;
      blocked = true;
      break;
    }
    if (stop) { taken = records.length + failed.length; break; }
  }
  setBusy(false);
  stopLoading();
  updateHeader();
  showSummary(blocked);
  track('selesai_baca', { diminta: +$('count').value, berhasil: records.length, gagal: failed.length, detik: Math.round((performance.now() - started) / 1000) });
}

function showSummary(blocked) {
  const next = first + taken;
  $('summaryText').textContent = [
    stop && 'Dihentikan.',
    blocked && `Dihentikan: Google Drive menolak ${MAX_REFUSED} unduhan berturut-turut, biasanya karena terlalu banyak unduhan dari jaringan ini. Coba lagi beberapa jam lagi, atau unduh folder dari Drive lalu pilih PDF-nya lewat tombol pilih file.`,
    taken ? `File ke-${first} sampai ${next - 1} dari ${all.length}: ${records.length} berhasil dibaca.` : 'Belum ada file yang selesai dibaca.',
    failed.length && `${failed.length} gagal: ${failed.join(', ')}.`,
  ].filter(Boolean).join(' ');
  $('more').hidden = next > all.length;
  $('more').textContent = `Lanjut file ${next}–${Math.min(next + +$('count').value - 1, all.length)}`;
  $('summary').hidden = false;
}
$('stop').onclick = () => { stop = true; $('stop').disabled = true; $('step').textContent = 'Menghentikan…'; };
$('more').onclick = () => {
  if (records.length && !confirm('Sudah Download Excel? Hasil sesi ini akan dihapus dari layar.')) return;
  readBatch(all, first + taken);
};

function view(name) {
  for (const id of ['start', 'review', 'results']) $(id).hidden = id !== name;
}

function updateHeader() {
  const done = records.filter((r) => r.checked).length;
  $('progress').textContent = records.length ? `${done}/${records.length} dicek` : '';
  const r = records[current];
  if (r) {
    $('title').textContent = `${r.bill} ${r.namaTamu} (${current + 1}/${records.length})${r.folder ? ` · folder ${r.folder}` : ''}`;
    $('next').disabled = current >= records.length - 1;
  }
  $('showResults').hidden = !records.length;
  $('reset').hidden = busy || !records.length;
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
    input.oninput = () => {
      r[key] = input.value.trim(); r.checked = false;
      // NIK yang sudah diketik ulang tidak lagi dianggap meragukan.
      if (key === 'nik') r.nikRagu = false;
      if (key === 'nama') r.namaRagu = false;
      showWarnings(); updateHeader();
    };
    const copy = Object.assign(document.createElement('button'), { textContent: 'Copy', onclick: async () => { copy.textContent = await toClipboard(input.value) ? 'Tersalin' : 'Gagal'; } });
    box.append(l);
    if (key === 'nama' && r.namaFoto) box.append(Object.assign(document.createElement('img'), { src: r.namaFoto, alt: 'Potongan foto nama', className: 'nik-foto' }));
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

// Browser bisa menolak menyalin (mis. tab tidak aktif); laporkan hasilnya.
const toClipboard = (text) => navigator.clipboard.writeText(text).then(() => true, () => false);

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
    row.className = reviewGroup(records[i]);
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
  const ok = await toClipboard([HEAD, ...rows()].map((r) => r.map(clean).join('\t')).join('\n'));
  $('copied').textContent = ok ? 'Tersalin.' : 'Gagal menyalin. Coba lagi.';
};
$('download').onclick = () => {
  if (!confirmUnchecked()) return;
  const url = URL.createObjectURL(xlsx([HEAD, ...rows()]));
  Object.assign(document.createElement('a'), { href: url, download: `data-tamu-${first}-${first + taken - 1}.xlsx` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Buang hasil sesi ini dari memori dan kembali ke halaman awal.
$('reset').onclick = () => {
  if (!confirm('Sudah Download Excel? Hasil sesi ini akan dihapus.')) return;
  records.forEach((r) => release(r.pages));
  records = []; all = []; failed = []; current = 0;
  $('from').value = 1;
  $('folder').value = $('title').textContent = $('error').textContent = '';
  $('fields').replaceChildren();
  $('pages').replaceChildren();
  $('table').replaceChildren();
  $('page').removeAttribute('src');
  $('summary').hidden = true;
  view('start');
  updateHeader();
};

$('files').onchange = (e) => {
  const picked = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name));
  e.target.value = ''; // supaya file yang sama bisa dipilih lagi
  track('pilih_file');
  readBatch(picked.map((f) => ({ name: f.name, load: () => f.arrayBuffer() })));
};

async function openFolder(getToken) {
  const id = folderId($('folder').value);
  $('error').textContent = id ? '' : 'Link folder tidak dikenali.';
  if (!id) return;
  try {
    await readBatch(await listFolder(id, await getToken()));
  } catch (e) {
    $('error').textContent = e.message;
  }
}
$('open').onclick = async () => {
  $('open').disabled = true; // cegah klik ganda saat daftar file diambil
  await openFolder(() => '');
  $('open').disabled = false;
};
$('drive').onclick = () => openFolder(login);
setBusy(false);
if (!canLogin) $('error').textContent = 'Login Google belum diatur (lihat README). Sementara pakai pilihan file.';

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
