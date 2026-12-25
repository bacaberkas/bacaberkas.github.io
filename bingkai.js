// Halaman yang ditampilkan di dalam situs lain disembunyikan, supaya kliknya tidak bisa dibajak.
// (GitHub Pages tidak bisa mengirim header frame-ancestors.)
if (self !== top) document.documentElement.style.display = 'none';
