// Data hanya hidup di variabel memori; tidak ada IndexedDB atau server.
// Yang diingat browser hanya pilihan tema (theme.js), bahasa (i18n.js), dan nomor update terakhir yang sudah dibaca.
import { findIdPage, warnings, status, reviewGroup } from './parser.js';
import { readPdf, readJournal, openPage, release } from './reader.js';
import { KOLOM, SENDIRI, peringatanJurnal, daftarPustaka } from './jurnal.js';
import { folderId, listFolder, login, canOpenPublic, canLogin } from './drive.js';
import { xlsx, selTempel } from './xlsx.js';
import { useGpu } from './ocr.js';
import { track } from './stats.js';
import { t, tWarning } from './i18n.js';

const $ = (id) => document.getElementById(id);
const count = () => +document.querySelector('[name=count]:checked').value;
const FIELDS = [['nik', 'NIK / No. Paspor / No. SIM'], ['nama', 'Nama'], ['alamat', 'Alamat'], ['idPesan', 'ID Pemesanan']];
const LONG = { alamat: 3, judulArtikel: 3, penulis: 2, abstrak: 7, metode: 2, temuan: 2, catatan: 2 }; // kolom beberapa baris

// Jenis berkas: apa yang dibaca dan bagaimana ditampilkan. `kind` mengikuti berkas yang sedang ada di layar.
const KINDS = {
  tamu: {
    read: readPdf, fields: FIELDS, own: [], guess: useGpu ? 22000 : 120000,
    name: (r) => `${r.bill} ${r.namaTamu}`,
    title: (r) => `${r.bill} ${r.namaTamu} (${current + 1}/${records.length})`,
    warnings, group: (r) => ({ aman: 'belum' }[reviewGroup(r)] ?? reviewGroup(r)),
    states: { perlu: 'Perlu dicek', tanpa: 'Tanpa identitas', belum: 'Belum dicek', dicek: 'Sudah dicek' },
    head: ['No Bill', 'Nama Tamu', 'NIK / No Paspor', 'Nama', 'ID Pemesanan', 'OTA', 'Alamat', 'Status'],
    row: (r) => [r.bill, r.namaTamu, r.nik, r.nama, r.idPesan, r.ota, r.alamat, status(r, tWarning)],
    open: 1, file: 'data-tamu', sheet: [],
  },
  jurnal: {
    read: readJournal, fields: KOLOM, own: SENDIRI, guess: 3000,
    name: (r) => r.judulArtikel || r.name,
    title: () => t('Jurnal {n} dari {total}', { n: current + 1, total: records.length }),
    warnings: peringatanJurnal, group: (r) => (!r.doi ? 'tanpa' : peringatanJurnal(r).length ? 'perlu' : 'belum'),
    states: { perlu: 'Perlu dicek', tanpa: 'Tanpa DOI', belum: 'Belum dicek', dicek: 'Sudah dicek' },
    head: [...KOLOM, ...SENDIRI].map(([, label]) => label).concat('Status'),
    row: (r) => [...KOLOM, ...SENDIRI].map(([key]) => r[key]).concat([t(r.checked ? 'Sudah dicek' : 'Belum dicek'), ...peringatanJurnal(r).map(tWarning)].join('; ')),
    open: 0, hide: 'Abstrak', file: 'jurnal', sheet: ['Jurnal', [[1, 1, 44], [2, 2, 28], [3, 3, 8], [4, 6, 26], [7, 7, 70], [8, 11, 30]]],
  },
};
let kind = KINDS.tamu;
let records = [], current = 0, pageNo = 0, zoom = 1, active = 'nik', busy = false;

// Hitung mundur sisa waktu. Perkiraan awal per file diperbaiki dengan hasil nyata; angkanya tidak pernah naik.
let timer;
let perFile; // tebakan awal per jenis; setelah file pertama mengikuti hasil nyata
const duration = (ms) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? t('{n} detik', { n: s }) : t('{m} menit {n} detik', { m: Math.floor(s / 60), n: s % 60 });
};
function startLoading(total) {
  const state = { file: 0, page: 0, pages: 4 };
  const start = performance.now();
  let end = perFile * total;
  const tick = () => {
    const left = end - (performance.now() - start);
    $('bar').value = (state.file + state.page / state.pages) / total;
    $('eta').textContent = left > 1000 ? t('· sisa sekitar {waktu}', { waktu: duration(left) }) : t('· sisa beberapa detik');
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
let all = [], first = 1, taken = 0, failed = [], stop = false, refusedByDrive = false;

// Selama membaca, sumber baru tidak bisa dipilih.
function setBusy(value) {
  busy = value;
  $('jenis').disabled = $('files').disabled = $('from').disabled = $('count').disabled = value;
  if (value) $('reset').hidden = true;
  $('open').disabled = value || !canOpenPublic;
  $('drive').disabled = value || !canLogin;
}

async function readBatch(sources, from = Math.max(1, Math.floor(+$('from').value) || 1)) {
  if (busy || !sources.length) return;
  const batch = sources.slice(from - 1, from - 1 + count());
  if (!batch.length) { $('error').textContent = t('Hanya ada {n} file, tidak bisa mulai dari file ke-{dari}.', { n: sources.length, dari: from }); return; }
  setBusy(true);
  stop = false;
  $('stop').disabled = false;
  records.forEach((r) => release(r.pages));
  records = []; failed = []; current = 0;
  const chosen = KINDS[document.querySelector('[name=jenis]:checked').value];
  if (chosen !== kind || !perFile) { kind = chosen; perFile = kind.guess; only = ''; }
  active = kind.fields[0][0];
  all = sources; first = from; taken = batch.length;
  view('start');
  $('error').textContent = '';
  $('summary').hidden = true;
  const loading = startLoading(batch.length);
  keepFocus('stop');
  const started = performance.now();
  let refused = 0, blocked = false; // unduhan Drive yang gagal berturut-turut
  for (const [i, s] of batch.entries()) {
    Object.assign(loading.state, { file: i, page: 0 });
    if (i) loading.fileDone();
    const report = (tahap) => { $('step').textContent = t('Membaca file ke-{file} ({n} dari {total}), {tahap}', { file: from + i, n: i + 1, total: batch.length, tahap }); };
    report(t('mengambil file'));
    try {
      const bytes = await s.load().catch((e) => { if (s.remote) refused++; throw e; });
      refused = 0;
      const record = await kind.read(s.name, bytes, (n, total) => {
        if (stop) throw new Error('dihentikan');
        Object.assign(loading.state, { page: n - 1, pages: total });
        report(t('halaman {n}/{total}', { n, total }));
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
  refusedByDrive = blocked;
  showSummary();
  keepFocus($('review').hidden ? $('results').hidden ? 'judul' : 'shown' : 'title');
  track('selesai_baca', { jurnal: +(kind === KINDS.jurnal), diminta: count(), berhasil: records.length, gagal: failed.length, detik: Math.round((performance.now() - started) / 1000) });
}

function showSummary() {
  const next = first + taken;
  $('summaryText').textContent = [
    stop && t('Dihentikan.'),
    refusedByDrive && t('Dihentikan: Google Drive menolak {n} unduhan berturut-turut, biasanya karena terlalu banyak unduhan dari jaringan ini. Coba lagi beberapa jam lagi, atau unduh folder dari Drive lalu pilih PDF-nya lewat tombol pilih file.', { n: MAX_REFUSED }),
    taken ? t('File ke-{dari} sampai {sampai} dari {total}: {n} berhasil dibaca.', { dari: first, sampai: next - 1, total: all.length, n: records.length }) : t('Belum ada file yang selesai dibaca.'),
    failed.length && t('{n} gagal: {daftar}.', { n: failed.length, daftar: failed.join(', ') }),
  ].filter(Boolean).join(' ');
  $('more').hidden = next > all.length;
  $('more').textContent = t('Lanjut file {dari}–{sampai}', { dari: next, sampai: Math.min(next + count() - 1, all.length) });
  $('summary').hidden = false;
}
$('stop').onclick = () => { stop = true; $('stop').disabled = true; $('step').textContent = t('Menghentikan…'); };
$('more').onclick = () => {
  if (records.length && !confirm(t('Sudah Download Excel? Hasil sesi ini akan dihapus dari layar.'))) return;
  readBatch(all, first + taken);
};

// Fokus keyboard yang hilang (elemennya disembunyikan, dimatikan, atau diganti) dipindah ke tempat yang masuk akal.
function keepFocus(id) {
  const a = document.activeElement;
  if (a && a !== document.body && !a.disabled && a.checkVisibility()) return false;
  $(id).focus();
  return true;
}
// Untuk pembaca layar.
const announce = (text) => { $('kabar').textContent = text; };

function view(name) {
  for (const id of ['start', 'review', 'results']) $(id).hidden = id !== name;
  $('showReview').setAttribute('aria-current', name === 'review');
  $('showResults').setAttribute('aria-current', name === 'results');
}

// Keadaan tiap berkas: label di daftar, filter, dan tabel hasil.
const state = (r) => (r.checked ? 'dicek' : kind.group(r));
const tag = (r, text) => Object.assign(document.createElement('span'), { className: `tag ${state(r)}`, textContent: text });

// Tombol yang sudah ada dipakai lagi supaya fokus keyboard tidak hilang.
function drawList() {
  const list = $('list');
  while (list.children.length > records.length) list.lastChild.remove();
  records.forEach((r, i) => {
    const b = list.children[i] ?? list.appendChild(Object.assign(document.createElement('button'), { onclick: () => { openList(false); show(i); } }));
    b.setAttribute('aria-current', i === current);
    const s = state(r);
    b.replaceChildren(Object.assign(document.createElement('span'), { textContent: kind.name(r) }),
      ...(s === 'belum' ? [] : [tag(r, t(s === 'dicek' ? 'Dicek' : 'Cek'))]));
  });
}
// Di HP daftar tamu dibuka lewat tombol.
function openList(open) {
  $('list').classList.toggle('open', open);
  $('openList').setAttribute('aria-expanded', open);
}
$('openList').onclick = () => openList(!$('list').classList.contains('open'));

function updateHeader() {
  const done = records.filter((r) => r.checked).length;
  $('progress').textContent = records.length ? t('{done}/{total} dicek', { done, total: records.length }) : '';
  const r = records[current];
  if (r) {
    $('title').textContent = `${kind.title(r)}${r.folder ? ` · ${t('folder {nama}', { nama: r.folder })}` : ''}`;
    $('next').disabled = current >= records.length - 1;
  }
  drawList();
  $('tabs').hidden = !records.length;
  $('reset').hidden = busy || !records.length;
}

async function showPage(n) {
  const r = records[current], page = r.pages[n];
  pageNo = n; zoom = 1;
  $('page').src = page.url ?? '';
  $('sheet').style.width = '100%';
  $('sheet').style.transform = '';
  delete $('sheet').dataset.turn;
  showMark();
  [...$('pages').children].forEach((b, i) => b.setAttribute('aria-current', i === n));
  if (page.url) return;
  // Halaman jurnal di belakang baru digambar saat dibuka.
  page.opening ??= openPage(r.file, n).then((url) => { page.url = url; }).catch((e) => { console.error(e); }).finally(() => { page.opening = undefined; });
  await page.opening;
  if (!records.includes(r)) release([page]);
  else if (page.url && records[current] === r && pageNo === n) $('page').src = page.url;
}

// Sorot data yang sedang dicek di foto, hanya bila letaknya diketahui dan halamannya sedang dibuka.
function showMark() {
  const m = records[current]?.marks[active];
  $('mark').hidden = m?.page !== pageNo;
  if ($('mark').hidden) return;
  Object.assign($('mark').style, { left: `${m.x}%`, top: `${m.y}%`, width: `${m.w}%`, height: `${m.h}%` });
  const c = $('sheet').parentElement, top = $('mark').offsetTop;
  if (top < c.scrollTop || top + $('mark').offsetHeight > c.scrollTop + c.clientHeight) c.scrollTop = top - c.clientHeight / 3;
}
$('page').onload = showMark;

// Kolom yang dipilih: potongan fotonya muncul dan halaman asalnya dibuka.
function activate(key) {
  active = key;
  for (const box of $('fields').querySelectorAll('.field')) box.classList.toggle('aktif', box.dataset.key === key);
  const m = records[current].marks[key];
  if (m && m.page !== pageNo) showPage(m.page);
  else showMark();
}

const pageName = (type) => { const s = t(type); return ['ktp', 'sim'].includes(type) ? s.toUpperCase() : s[0].toUpperCase() + s.slice(1); };

function showWarnings() {
  const r = records[current], item = (textContent, className = '') => Object.assign(document.createElement('li'), { textContent, className });
  $('warnings').replaceChildren(...(r.resmi === 'ya' ? [item(t('Diisi dari data resmi DOI'), 'resmi')] : []), ...kind.warnings(r).map((w) => item(tWarning(w))));
}

function show(i) {
  const field = [...kind.fields, ...kind.own].find(([key]) => key === document.activeElement?.id)?.[0];
  const changed = current !== i || $('review').hidden;
  current = i;
  const r = records[i];
  view('review');
  $('pages').replaceChildren(...r.pages.map((p, n) => {
    const b = document.createElement('button');
    b.textContent = p.type ? `${n + 1}. ${pageName(p.type)}` : n + 1;
    if (!p.type) b.setAttribute('aria-label', t('Halaman {n}', { n: n + 1 }));
    b.onclick = () => showPage(n);
    return b;
  }));
  const fieldBox = ([key, label]) => {
    const box = document.createElement('div');
    box.className = 'field';
    box.dataset.key = key;
    const l = Object.assign(document.createElement('label'), { textContent: t(label), htmlFor: key });
    const input = document.createElement(LONG[key] ? 'textarea' : 'input');
    if (LONG[key]) input.rows = LONG[key];
    Object.assign(input, { id: key, value: r[key], autocomplete: 'off', spellcheck: false });
    // Hanya kolom isian, bukan tombol Copy: tata letak yang bergeser saat tombol ditekan membuat kliknya meleset.
    input.onfocus = () => { if (active !== key) activate(key); };
    input.oninput = () => {
      r[key] = input.value.trim(); r.checked = false;
      // NIK yang sudah diketik ulang tidak lagi dianggap meragukan.
      if (key === 'nik') r.nikRagu = false;
      if (key === 'nama') r.namaRagu = false;
      if (key === 'alamat') r.alamatRagu = false;
      showWarnings(); updateHeader();
    };
    const copyText = Object.assign(document.createElement('span'), { textContent: 'Copy' });
    const copy = Object.assign(document.createElement('button'), { onclick: async () => { copyText.textContent = await toClipboard(input.value) ? t('Tersalin') : t('Gagal'); announce(`${copyText.textContent}: ${t(label)}`); } });
    copy.append(copyText, Object.assign(document.createElement('span'), { className: 'sr', textContent: ` ${t(label)}` }));
    box.append(l);
    if (key === 'nama' && r.namaFoto) box.append(Object.assign(document.createElement('img'), { src: r.namaFoto, alt: t('Potongan foto nama'), className: 'nik-foto' }));
    if (key === 'nik' && r.nikFoto) box.append(Object.assign(document.createElement('img'), { src: r.nikFoto, alt: t('Potongan foto NIK'), className: 'nik-foto' }));
    if (key === 'alamat' && r.alamatFoto) box.append(Object.assign(document.createElement('img'), { src: r.alamatFoto, alt: t('Potongan foto alamat'), className: 'nik-foto' }));
    box.append(input, copy);
    return box;
  };
  $('fields').replaceChildren(...kind.fields.map(fieldBox));
  if (kind.own.length) {
    const own = Object.assign(document.createElement('details'), { className: 'sendiri', open: field ? kind.own.some(([key]) => key === field) : kind.own.some(([key]) => r[key]) });
    own.append(Object.assign(document.createElement('summary'), { textContent: t('Isi sendiri (opsional)') }), ...kind.own.map(fieldBox));
    $('fields').append(own);
  }
  $('prev').disabled = i === 0;
  const first = kind.fields[0][0];
  showPage(kind === KINDS.tamu ? Math.max(0, r.pages.indexOf(findIdPage(r.pages))) : r.marks[first]?.page ?? 0);
  activate(first);
  showWarnings();
  updateHeader();
  $('list').children[i].scrollIntoView({ block: 'nearest' });
  if (field) $(field).focus(); // pindah tamu sambil mengisi: tetap di kolom yang sama
  if (!keepFocus('title') && changed) announce([$('title').textContent, ...kind.warnings(r).map(tWarning)].join('. '));
}

// Browser bisa menolak menyalin (mis. tab tidak aktif); laporkan hasilnya.
const toClipboard = (text) => navigator.clipboard.writeText(text).then(() => true, () => false);

const head = () => kind.head.map((s) => t(s));
const rows = () => records.map(kind.row);
const confirmUnchecked = () => records.every((r) => r.checked) || confirm(t('Masih ada yang belum dicek. Lanjutkan?'));

let only = '';
function drawFilter() {
  $('filter').replaceChildren(...['', ...Object.keys(kind.states)].map((key) => {
    const n = key ? records.filter((r) => state(r) === key).length : records.length;
    const b = Object.assign(document.createElement('button'), { textContent: `${t(kind.states[key] ?? 'Semua')} ${n}`, onclick: () => { only = key; showResults(); $('filter').querySelector('[aria-pressed=true]').focus(); } });
    b.setAttribute('aria-pressed', only === key);
    return b;
  }));
}

function showResults() {
  view('results');
  drawFilter();
  $('copied').textContent = '';
  $('pustaka').hidden = kind !== KINDS.jurnal;
  $('table').dataset.jenis = kind === KINDS.jurnal ? 'jurnal' : 'tamu';
  // Abstrak terlalu panjang untuk tabel di layar; di Excel tetap ada.
  const shown = (cells) => cells.filter((_, n) => kind.head[n] !== kind.hide);
  const tr = (cells, tag) => {
    const row = document.createElement('tr');
    row.append(...cells.map((v) => Object.assign(document.createElement(tag), { textContent: v })));
    return row;
  };
  const thead = document.createElement('thead');
  thead.append(tr(shown(head()), 'th'));
  const tbody = document.createElement('tbody');
  tbody.append(...rows().flatMap((cells, i) => {
    if (only && state(records[i]) !== only) return [];
    const row = tr(shown(cells), 'td');
    row.className = state(records[i]);
    // Di HP tabel menjadi kartu; judul kolom diambil dari data-judul.
    [...row.children].forEach((td, n) => { td.dataset.judul = shown(head())[n]; });
    const catatan = kind.warnings(records[i]).map(tWarning).join('; ');
    row.lastChild.replaceChildren(tag(records[i], t(kind.states[state(records[i])])), Object.assign(document.createElement('small'), { textContent: catatan }));
    row.onclick = () => show(i);
    // Tombol sungguhan untuk keyboard dan pembaca layar; kliknya diteruskan ke baris.
    row.children[kind.open].replaceChildren(Object.assign(document.createElement('button'), { className: 'buka', textContent: cells[kind.open] || cells[0] || records[i].name || i + 1 }));
    return [row];
  }));
  $('table').replaceChildren(thead, tbody);
  $('shown').textContent = t('{n} dari {total} ditampilkan. Excel dan Copy tetap memuat semua.', { n: tbody.children.length, total: records.length });
  keepFocus('shown');
}

$('showResults').onclick = showResults;
$('showReview').onclick = () => show(current);
$('prev').onclick = () => show(current - 1);
$('next').onclick = () => show(current + 1);
$('check').onclick = () => {
  records[current].checked = true;
  if (current < records.length - 1) { show(current + 1); $('list').children[current - 1].querySelector('.tag').classList.add('baru'); }
  else { updateHeader(); showResults(); }
};
// Alt+panah kiri/kanan sengaja tidak dipakai: di Windows itu tombol kembali/maju milik browser.
document.addEventListener('keydown', (e) => {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !records.length || $('news').open) return;
  const target = { ArrowUp: $('review').hidden ? '' : 'prev', ArrowDown: $('review').hidden ? '' : 'next', Digit1: 'showReview', Digit2: 'showResults' }[e.code];
  if (!target) return;
  e.preventDefault();
  $(target).click();
});
const setZoom = (z) => { zoom = Math.min(4, Math.max(0.5, z)); $('sheet').style.width = `${zoom * 100}%`; };
$('zoomIn').onclick = () => setZoom(zoom + 0.25);
$('zoomOut').onclick = () => setZoom(zoom - 0.25);
$('rotate').onclick = () => {
  const turn = (+($('sheet').dataset.turn ?? 0) + 90) % 360;
  $('sheet').dataset.turn = turn;
  $('sheet').style.transform = `rotate(${turn}deg)`;
};
$('copyAll').onclick = async () => {
  if (!confirmUnchecked()) return;
  const ok = await toClipboard([head(), ...rows()].map((r) => r.map(selTempel).join('\t')).join('\n'));
  $('copied').textContent = ok ? t('Tersalin.') : t('Gagal menyalin. Coba lagi.');
};
$('pustaka').onclick = async () => {
  if (!confirmUnchecked()) return;
  $('copied').textContent = await toClipboard(daftarPustaka(records)) ? t('Tersalin.') : t('Gagal menyalin. Coba lagi.');
};
$('download').onclick = () => {
  if (!confirmUnchecked()) return;
  const url = URL.createObjectURL(xlsx([head(), ...rows()], ...kind.sheet));
  Object.assign(document.createElement('a'), { href: url, download: `${kind.file}-${first}-${first + taken - 1}.xlsx` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Buang hasil sesi ini dari memori dan kembali ke halaman awal.
$('reset').onclick = () => {
  if (!confirm(t('Sudah Download Excel? Hasil sesi ini akan dihapus.'))) return;
  records.forEach((r) => release(r.pages));
  records = []; all = []; failed = []; current = 0; only = '';
  $('from').value = 1;
  $('folder').value = $('title').textContent = $('error').textContent = '';
  $('fields').replaceChildren();
  $('pages').replaceChildren();
  $('table').replaceChildren();
  $('page').removeAttribute('src');
  $('summary').hidden = true;
  announce('');
  view('start');
  updateHeader();
  keepFocus('judul');
};

function readFiles(files) {
  const picked = files.sort((a, b) => a.name.localeCompare(b.name));
  track('pilih_file');
  readBatch(picked.map((f) => ({ name: f.name, load: () => f.arrayBuffer() })));
}
$('files').onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = ''; // supaya file yang sama bisa dipilih lagi
  readFiles(files);
};
$('drop').ondragover = (e) => { e.preventDefault(); $('drop').classList.add('siap'); };
$('drop').ondragleave = () => $('drop').classList.remove('siap');
$('drop').ondrop = (e) => {
  e.preventDefault(); // tanpa ini browser membuka PDF-nya
  $('drop').classList.remove('siap');
  if (busy) return;
  const files = [...e.dataTransfer.files].filter((f) => /\.pdf$/i.test(f.name));
  $('error').textContent = files.length ? '' : t('Hanya file PDF yang bisa dibaca.');
  if (files.length) readFiles(files);
};

async function openFolder(getToken) {
  const id = folderId($('folder').value);
  $('error').textContent = id ? '' : t('Link folder tidak dikenali.');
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
if (!canLogin) $('error').textContent = t('Login Google belum diatur (lihat README). Sementara pakai pilihan file.');

// Ganti bahasa: gambar ulang bagian yang isinya dibuat di sini. Halaman dokumen yang dibuka tidak berubah.
document.addEventListener('bahasa', () => {
  $('error').textContent = '';
  if (!$('summary').hidden) showSummary();
  if (!$('results').hidden) showResults();
  else if (!$('review').hidden) { const n = pageNo; show(current); showPage(n); }
  updateHeader();
  loadNews();
});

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
        list.append(...n[key].map((isi) => Object.assign(document.createElement('li'), { textContent: isi })));
        box.append(Object.assign(document.createElement('h3'), { textContent: t(label) }), list);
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
