// Alur utama di Chrome sungguhan, dikendalikan lewat DevTools tanpa paket tambahan. Data fiktif.
// Letak Chrome bisa diganti dengan variabel CHROME.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cells } from './baca-xlsx.mjs';

const PORT = 5199;
const CHROME = process.env.CHROME ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const here = (p) => join(import.meta.dirname, p);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, check, ms = 60000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await check();
    if (v) return v;
    await sleep(150);
  }
  throw new Error(`Terlalu lama menunggu: ${what}`);
}

test('pilih file, baca, cek, hasil, Excel; daftar wilayah gagal lalu pulih', { timeout: 420000 }, async (t) => {
  execFileSync(process.execPath, [here('buat-contoh.mjs')]);
  const dir = mkdtempSync(join(tmpdir(), 'baca-berkas-'));
  const server = spawn(process.execPath, [here('../serve.mjs')], { env: { ...process.env, PORT }, stdio: 'ignore' });
  // Tanpa WebGPU supaya hasilnya sama di semua komputer.
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--disable-features=WebGPU', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${dir}`,
    ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });
  let chromeError;
  chrome.on('error', (e) => { chromeError = e; });
  let ws;
  t.after(async () => {
    ws?.close();
    server.kill();
    if (chrome.exitCode === null && !chromeError) { chrome.kill(); await new Promise((r) => chrome.once('exit', r)); }
    // Proses anak Chrome bisa masih menulis sebentar; folder sementara yang tersisa bukan kegagalan aplikasi.
    for (let i = 0; i < 10; i++) {
      try { rmSync(dir, { recursive: true, force: true }); break; } catch { await sleep(300); }
    }
  });

  await until('server', () => fetch(`http://127.0.0.1:${PORT}/version.json`).then((r) => r.ok, () => false), 10000);
  const portFile = join(dir, 'DevToolsActivePort');
  await until('Chrome', () => { if (chromeError) throw chromeError; return existsSync(portFile) && readFileSync(portFile, 'utf8').includes('\n'); }, 20000);
  const debug = readFileSync(portFile, 'utf8').split('\n')[0];
  const page = await until('tab', async () => (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find((p) => p.type === 'page'), 10000);
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });

  let id = 0;
  const waiting = new Map(), errors = [];
  // Perintah yang tidak dijawab harus menggagalkan tes, bukan menggantung.
  const send = (method, params = {}) => new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error(`Chrome tidak menjawab: ${method} ${params.expression ?? ''}`)), 30000);
    const done = (f) => (v) => { clearTimeout(timer); f(v); };
    waiting.set(++id, { ok: done(ok), no: done(no) });
    ws.send(JSON.stringify({ id, method, params }));
  });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
    else if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description);
  };
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const click = (sel) => run(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const text = (sel) => run(`document.querySelector(${JSON.stringify(sel)}).textContent`);
  const visible = (sel) => run(`document.querySelector(${JSON.stringify(sel)}).checkVisibility()`);
  const choose = async (names = ['contoh.pdf']) => {
    const { root } = await send('DOM.getDocument');
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#files' });
    await send('DOM.setFileInputFiles', { nodeId, files: names.map(here) });
    await until('selesai membaca', () => visible('#summary'), 180000);
    assert.match(await text('#summaryText'), new RegExp(`${names.length} berhasil dibaca`));
  };

  await Promise.all(['Page', 'Runtime', 'DOM'].map((d) => send(`${d}.enable`)));
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  // Unduhan daftar wilayah dibuat gagal dari halaman; pemblokiran lewat domain Network membuat Chrome macet.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.putus = true; const asli = fetch;
    window.crossref = [];
    window.fetch = (url, ...rest) => String(url).includes('crossref.org') ? (window.crossref.push(String(url)), Promise.resolve(Response.json({ message: { title: ['Pengaruh Kualitas Layanan terhadap Loyalitas Tamu Hotel'],
      author: [{ given: 'Rahma', family: 'Contoh' }, { given: 'Bagas', family: 'Fiktif' }], issued: { 'date-parts': [[2023]] }, 'container-title': ['Jurnal Contoh Pariwisata Resmi'], volume: '8', issue: '2', page: '101-115' } }))) : (window.putus && String(url).includes('wilayah.json') ? Promise.reject(new TypeError('putus')) : asli(url, ...rest));` });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
  await until('halaman awal', () => run("document.readyState === 'complete' && Boolean(document.querySelector('#files')?.onchange)"));

  // Keamanan: tidak ada skrip dari luar sebelum login.
  assert.deepEqual(await run('[...document.scripts].map((s) => s.src).filter((s) => s && !s.startsWith(location.origin))'), []);

  await click('[name=jenis][value=tamu]');

  // 1. Daftar wilayah gagal: tetap terbaca, dengan peringatan.
  await choose();
  assert.match(await text('#warnings'), /daftar wilayah gagal dimuat/);
  await click('#reset');
  assert.ok(await visible('#start'));
  assert.ok(!await visible('#tabs'));

  // 2. Jaringan pulih: file berikutnya mengunduh lagi tanpa memuat ulang halaman.
  await run('window.putus = false');
  await choose();
  assert.doesNotMatch(await text('#warnings'), /daftar wilayah/);

  // 3. Halaman cek: isi kolom dan sorotan.
  const fields = await run("Object.fromEntries(['nik', 'nama', 'alamat', 'idPesan'].map((k) => [k, document.getElementById(k).value]))");
  assert.deepEqual(fields, { nik: '9901015708900001', nama: 'SITI CONTOH LESTARI', alamat: 'JL. MAWAR NO 1, RT.001, RW.002, SUKACONTOH, PERCOBAAN, FIKTIF', idPesan: '1000000001' });
  assert.ok(await visible('#mark'));
  await run("document.getElementById('idPesan').onfocus()");
  assert.match(await text('#pages [aria-current=true]'), /Voucher/);

  // 4. Koreksi manual, tandai dicek, lalu halaman hasil.
  await run("{ const n = document.getElementById('nama'); n.value = 'SITI & CONTOH'; n.oninput(); }");
  await click('#check');
  assert.ok(await visible('#results'));
  assert.match(await text('#progress'), /1\/1/);
  assert.equal(await run("document.querySelectorAll('#table tbody tr').length"), 1);

  // 5. Excel memuat hasil koreksi.
  await click('#download');
  const excel = async (awal) => cells(readFileSync(join(dir, await until('unduhan Excel', () => readdirSync(dir).find((f) => f.startsWith(awal) && f.endsWith('.xlsx')), 10000))));
  const [head, row] = await excel('data-tamu');
  assert.deepEqual(head, ['No Bill', 'Nama Tamu', 'NIK / No Paspor', 'Nama', 'ID Pemesanan', 'OTA', 'Alamat', 'Status']);
  assert.deepEqual([row[2], row[3], row[4], row[6]], ['9901015708900001', 'SITI & CONTOH', '1000000001', fields.alamat]);
  assert.match(row[7], /^Sudah dicek/);

  // Keyboard: posisi fokus tidak hilang, pintasan jalan, dan tamu diumumkan ke pembaca layar.
  const fokus = () => run('document.activeElement.id || document.activeElement.className');
  const alt = (key, code, windowsVirtualKeyCode) => send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, modifiers: 1 });
  await alt('1', 'Digit1', 49);
  assert.ok(await visible('#review'));
  await run("document.getElementById('check').focus()");
  await alt('2', 'Digit2', 50);
  assert.ok(await visible('#results'));
  assert.equal(await fokus(), 'shown');
  await run("document.querySelector('.buka').focus()");
  await click('.buka');
  assert.equal(await fokus(), 'title');
  assert.equal(await run("new Set([...document.querySelectorAll('.field button')].map((b) => b.textContent)).size"), 4);

  // 6. Copy semua: rumus di balik tanda kutip dijaga, NIK tetap teks.
  await run(`{ navigator.clipboard.writeText = async (v) => { window.disalin = v; }; const n = document.getElementById('nama'); n.value = '"=1+1"'; n.oninput(); }`);
  await click('#copyAll');
  await until('Copy semua', () => run('Boolean(window.disalin)'), 10000);
  const disalin = (await run('window.disalin')).split('\n')[1].split('\t');
  assert.deepEqual([disalin[2], disalin[3]], ["'9901015708900001", `'"=1+1"`]);
  assert.deepEqual(await run('window.crossref'), []);

  // 7. Jurnal: data resmi DOI, jurnal tanpa DOI, halaman belakang, dan Excel.
  await click('#reset');
  await click('[name=jenis][value=jurnal]');
  await choose(['contoh-jurnal-1.pdf', 'contoh-jurnal-2.pdf']);
  assert.deepEqual(await run('window.crossref'), ['https://api.crossref.org/works/10.5555%2Fcontoh.2023.0801']);
  const isian = () => run("Object.fromEntries([...document.querySelectorAll('.field')].map((f) => [f.dataset.key, f.querySelector('input, textarea').value]))");
  const kosong = { metode: '', temuan: '', catatan: '' };
  assert.deepEqual(await isian(), { judulArtikel: 'Pengaruh Kualitas Layanan terhadap Loyalitas Tamu Hotel', penulis: 'Rahma Contoh; Bagas Fiktif', tahun: '2023', jurnal: 'Jurnal Contoh Pariwisata Resmi', volume: '8(2), 101–115',
    doi: '10.5555/contoh.2023.0801', abstrak: 'Penelitian ini menguji pengaruh kualitas layanan terhadap loyalitas tamu hotel dengan 120 responden.', ...kosong });
  assert.ok(await visible('#mark'));
  assert.match(await text('#warnings'), /data resmi DOI/);
  await click('#pages button:nth-child(2)');
  await until('halaman 2', () => run("document.getElementById('page').src.startsWith('blob:') && document.getElementById('page').naturalWidth > 0"), 15000);
  assert.ok(!await visible('#mark'));
  await run("{ const n = document.getElementById('metode'); n.value = 'Kuesioner'; n.oninput(); }");
  await click('#check');
  assert.deepEqual(await isian(), { judulArtikel: 'Persepsi Mahasiswa terhadap Pembelajaran Daring', penulis: 'Sinta Umpama; Lia Misal', tahun: '2021', jurnal: 'Jurnal Contoh Pendidikan', volume: '3(4)', doi: '',
    abstrak: 'Studi ini menggambarkan persepsi mahasiswa terhadap pembelajaran daring.', ...kosong });
  assert.match(await text('#warnings'), /Tanpa DOI/);
  await click('#check');
  await run('window.disalin = null');
  await click('#pustaka');
  await until('daftar pustaka', () => run('Boolean(window.disalin)'), 10000);
  assert.match(await run('window.disalin'), /^Contoh, R\., & Fiktif, B\. \(2023\)\..+\nUmpama, S\., & Misal, L\. \(2021\)\./);
  await click('#download');
  const tabel = await excel('jurnal');
  assert.deepEqual([tabel.length, tabel[0].length, tabel[1][7]], [3, 11, 'Kuesioner']);
  assert.deepEqual(errors, []);
});
