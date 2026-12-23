// Tema terang/gelap. Dimuat di <head> supaya halaman tidak berkedip terang.
// Yang diingat hanya pilihan tema; sebelum dipilih, ikut pengaturan perangkat.
{
  const system = matchMedia('(prefers-color-scheme: dark)');
  let chosen = null;
  try { chosen = localStorage.getItem('tema'); } catch { /* penyimpanan diblokir */ }
  const apply = () => { document.documentElement.dataset.theme = chosen ?? (system.matches ? 'dark' : 'light'); };
  apply();
  system.addEventListener('change', apply);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#theme')) return;
    chosen = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('tema', chosen); } catch { /* berlaku sampai tab ditutup */ }
    apply();
  });
}
