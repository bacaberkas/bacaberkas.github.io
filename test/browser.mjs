// Pintasan keyboard di browser sungguhan lewat WebDriver, tanpa paket tambahan. Data fiktif.
// Pakai: node test/browser.mjs chrome|edge|firefox|safari
import { spawn, execFileSync } from 'node:child_process';
import { join } from 'node:path';

const nama = process.argv[2], PORT = 5199, DP = 9515, W = process.platform === 'win32' ? '.exe' : '';
const here = (p) => join(import.meta.dirname, p), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [cmd, args, caps] = {
  chrome: [join(process.env.CHROMEWEBDRIVER ?? '', 'chromedriver' + W), [`--port=${DP}`], { browserName: 'chrome', 'goog:chromeOptions': { args: ['--headless=new'] } }],
  edge: [join(process.env.EDGEWEBDRIVER ?? '', 'msedgedriver' + W), [`--port=${DP}`], { browserName: 'MicrosoftEdge', 'ms:edgeOptions': { args: ['--headless=new'] } }],
  firefox: [join(process.env.GECKOWEBDRIVER ?? '', 'geckodriver' + W), ['--port', `${DP}`], { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'] } }],
  safari: ['safaridriver', ['-p', `${DP}`], { browserName: 'safari' }],
}[nama];

execFileSync(process.execPath, [here('buat-contoh.mjs')]);
const anak = [spawn(process.execPath, [here('../serve.mjs')], { env: { ...process.env, PORT }, stdio: 'ignore' }), spawn(cmd, args, { stdio: 'inherit' })];
let sesi = '', gagal = 0;
async function wd(method, path, body) {
  const r = await fetch(`http://127.0.0.1:${DP}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  const { value } = await r.json();
  if (!r.ok) throw new Error(`${path}: ${value?.error} ${value?.message}`);
  return value;
}
const run = (script) => wd('POST', `${sesi}/execute/sync`, { script: `return (${script})`, args: [] });
async function sampai(apa, cek, ms = 90000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) { const v = await cek().catch(() => false); if (v) return v; }
  throw new Error(`Terlalu lama menunggu: ${apa}`);
}
async function tekan(...keys) {
  const actions = [...keys.map((value) => ({ type: 'keyDown', value })), ...[...keys].reverse().map((value) => ({ type: 'keyUp', value }))];
  await wd('POST', `${sesi}/actions`, { actions: [{ type: 'key', id: 'k', actions }] });
  await sleep(400);
}
const cek = (apa, dapat, harap) => { const ok = JSON.stringify(dapat) === JSON.stringify(harap); if (!ok) gagal++; console.log(`${ok ? 'LOLOS' : 'GAGAL'} ${apa}${ok ? '' : `: dapat ${JSON.stringify(dapat)}, harusnya ${JSON.stringify(harap)}`}`); };
const fokus = () => run("document.activeElement === document.body ? '(hilang)' : document.activeElement.id || document.activeElement.className");
const nomor = () => run("document.getElementById('title').textContent.match(/\\((.*)\\)/)?.[1]");
const tampil = () => run("['review','results'].filter((i) => !document.getElementById(i).hidden).join()");
const ALT = '\uE00A', NAIK = '\uE013', TURUN = '\uE015', TAB = '\uE004', ENTER = '\uE007';

try {
  await sampai('server', () => fetch(`http://127.0.0.1:${PORT}/version.json`).then((r) => r.ok), 15000);
  await sampai('driver', () => wd('GET', '/status').then(() => true), 30000);
  const s = await wd('POST', '/session', { capabilities: { alwaysMatch: caps } });
  sesi = `/session/${s.sessionId}`;
  console.log(`${s.capabilities.browserName} ${s.capabilities.browserVersion} di ${s.capabilities.platformName}`);
  await wd('POST', `${sesi}/url`, { url: `http://localhost:${PORT}/index.html` });
  await sampai('halaman', () => run("document.readyState === 'complete' && !!document.getElementById('files').onchange"), 30000).catch(() => {});
  await run(`(window.galat = [], addEventListener('error', (e) => galat.push(e.message)), addEventListener('unhandledrejection', (e) => galat.push(String(e.reason) + ' ' + e.reason?.stack)),
    ['error', 'warn'].forEach((k) => { const asli = console[k]; console[k] = (...a) => { galat.push(k + ': ' + a.map((x) => x?.stack ? x + ' ' + x.stack : String(x)).join(' ')); asli.apply(console, a); }; }), 1)`);
  await run(`(fetch('/test/contoh.pdf').then((r) => r.arrayBuffer()).then((b) => {
    const d = new DataTransfer(); for (const n of ['1.pdf','2.pdf','3.pdf']) d.items.add(new File([b], n, { type: 'application/pdf' }));
    const f = document.getElementById('files'); f.files = d.files; galat.push('file terpasang: ' + f.files.length + ', onchange: ' + typeof f.onchange); f.dispatchEvent(new Event('change', { bubbles: true })); }), 1)`);
  await sampai('semua PDF terbaca', () => run("!document.getElementById('summary').hidden && document.getElementById('title').textContent.includes('/3')"), 180000);
  cek('fokus setelah membaca', await fokus(), 'title');
  await tekan(ALT, TURUN); cek('Alt+bawah ke tamu 2', await nomor(), '2/3');
  cek('diumumkan', await run("document.getElementById('kabar').textContent.includes('(2/3)')"), true);
  await run("document.getElementById('alamat').focus()");
  const alamat = await run("document.getElementById('alamat').value");
  await tekan(ALT, TURUN); cek('Alt+bawah dari kolom Alamat', [await nomor(), await fokus()], ['3/3', 'alamat']);
  await tekan(ALT, NAIK); cek('Alt+atas kembali', [await nomor(), await fokus()], ['2/3', 'alamat']);
  await tekan(ALT, '2'); cek('Alt+2 ke Hasil', [await tampil(), await fokus()], ['results', 'shown']);
  await tekan(ALT, '1'); cek('Alt+1 ke Cek', await tampil(), 'review');
  cek('fokus setelah Alt+1', await fokus(), 'title');
  cek('isi Alamat tidak berubah', await run("document.getElementById('alamat').value"), alamat);
  await tekan(ALT, '2');
  await tekan(TAB); console.log(`INFO  Tab dari Hasil mendarat di: ${await fokus()}`);
  await run("document.querySelector('.buka').focus()");
  await tekan(ENTER); cek('Enter membuka tamu dari Hasil', [await tampil(), await nomor(), await fokus()], ['review', '1/3', 'title']);
  const tombol = await wd('POST', `${sesi}/elements`, { using: 'css selector', value: '.field button' });
  const label = [];
  for (const b of tombol) label.push(await wd('GET', `${sesi}/element/${Object.values(b)[0]}/computedlabel`));
  cek('nama tombol Copy untuk pembaca layar', label, ['Copy NIK / No. Paspor / No. SIM', 'Copy Nama', 'Copy Alamat', 'Copy ID Pemesanan']);
} catch (e) { gagal++; console.log(`GAGAL ${e.message}`); if (sesi) console.log(await run("JSON.stringify({ galat: window.galat, terlihat: ['start','loading','review','results','summary'].filter((i) => document.getElementById(i)?.checkVisibility()), ringkasan: document.getElementById('summaryText')?.textContent, teks: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 900) })").catch(String)); }
if (sesi) await wd('DELETE', sesi).catch(() => {});
for (const p of anak) p.kill();
console.log(gagal ? `${gagal} gagal` : 'Semua lolos');
process.exit(gagal ? 1 : 0);
