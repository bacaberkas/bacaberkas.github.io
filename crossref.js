// Data resmi terbitan dari Crossref. Yang dikirim hanya nomor DOI, tidak pernah isi atau nama file.
const bersih = (s = '') => String(s).replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// null = tidak terdaftar atau gagal diambil.
export async function dataResmi(doi) {
  try {
    const r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const m = (await r.json()).message;
    const terbit = m.volume ? m.volume + (m.issue ? `(${m.issue})` : '') : '';
    return {
      judulArtikel: bersih(m.title?.[0]),
      penulis: (m.author ?? []).map((a) => bersih(a.name ?? [a.given, a.family].filter(Boolean).join(' '))).filter(Boolean).join('; '),
      tahun: String(m.issued?.['date-parts']?.[0]?.[0] ?? ''),
      jurnal: bersih(m['container-title']?.[0]),
      volume: [terbit, m.page?.replace('-', '–')].filter(Boolean).join(', '),
      abstrak: bersih(m.abstract).replace(/^(abstract|abstrak)\s+/i, ''),
    };
  } catch { return null; }
}
