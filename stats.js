// Statistik pemakaian ke Umami, dikirim sendiri tanpa memuat skrip pihak ketiga (skrip luar bisa membaca data tamu di layar).
// Yang terkirim hanya nama tombol dari daftar di bawah dan angka. Tidak pernah nama file, isian, atau isi dokumen.
const ENDPOINT = 'https://gateway.umami.is/api/send';
const WEBSITE = 'b1f47031-a896-4048-bb8c-b85f4dea3a19';

const BUTTONS = {
  open: 'baca_folder', drive: 'login_google', showResults: 'lihat_hasil', reset: 'mulai_baru', stop: 'stop', more: 'lanjut_file',
  check: 'sudah_dicek', copyAll: 'copy_semua', pustaka: 'salin_pustaka', download: 'download_excel', theme: 'ganti_tema', lang: 'ganti_bahasa', newsButton: 'riwayat_update',
};
const FIELDS = ['nik', 'nama', 'alamat', 'idPesan', 'judulArtikel', 'penulis', 'tahun', 'jurnal', 'volume', 'doi', 'abstrak', 'metode', 'temuan', 'catatan'];

export function buttonName(target) {
  const b = target.closest('button');
  if (!b) return null;
  if (Object.hasOwn(BUTTONS, b.id)) return BUTTONS[b.id];
  const field = b.closest('.field')?.querySelector('label').htmlFor;
  return FIELDS.includes(field) ? `copy_${field}` : null;
}

// Tanpa name: dihitung sebagai kunjungan halaman.
export function track(name, data = {}) {
  if (globalThis.location?.hostname !== 'bacaberkas.github.io') return;
  const numbers = Object.fromEntries(Object.entries(data).filter(([, v]) => Number.isFinite(v)));
  const payload = { website: WEBSITE, hostname: location.hostname, url: '/', title: 'Baca Berkas', screen: `${screen.width}x${screen.height}`, language: globalThis.navigator?.language, name, data: numbers };
  // Gagal kirim (offline, pemblokir iklan) diabaikan; aplikasi tetap jalan.
  fetch(ENDPOINT, { method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'event', payload }) })?.catch(() => {});
}

if (globalThis.document) {
  track();
  document.addEventListener('click', (e) => { const name = buttonName(e.target); if (name) track(name); }, true);
  // Kejadian saat halaman ditinggalkan membuat Umami bisa menghitung lama kunjungan.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') track('tinggalkan_halaman'); });
}
