// Tema: ikut sistem (awal), terang, atau gelap. Dimuat di <head> supaya halaman tidak berkedip terang.
// Yang diingat hanya pilihan terang atau gelap; ikut sistem berarti tidak ada yang disimpan.
{
  const NEXT = { system: 'light', light: 'dark', dark: 'system' };
  const system = matchMedia('(prefers-color-scheme: dark)');
  let choice = 'system';
  // 'tema' adalah kunci lama: pilihan sebelum v57 dilupakan sekali supaya semua kembali ikut sistem.
  try { localStorage.removeItem('tema'); choice = localStorage.getItem('tampilan') ?? 'system'; } catch { /* penyimpanan diblokir */ }
  if (!Object.hasOwn(NEXT, choice)) choice = 'system';
  const apply = () => {
    const root = document.documentElement;
    root.dataset.choice = choice;
    root.dataset.theme = choice === 'system' ? (system.matches ? 'dark' : 'light') : choice;
  };
  apply();
  system.addEventListener('change', apply);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#theme')) return;
    choice = NEXT[choice];
    try {
      if (choice === 'system') localStorage.removeItem('tampilan');
      else localStorage.setItem('tampilan', choice);
    } catch { /* berlaku sampai tab ditutup */ }
    apply();
  });
}
