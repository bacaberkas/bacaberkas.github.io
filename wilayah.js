// Koreksi nama wilayah hasil OCR memakai daftar resmi.
// data: [[provinsi, [[kota, [[kecamatan, "desa|desa"]]]]]]
const squash = (s = '') => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

// Jarak ubah antar kata (huruf ganti/hilang/tambah).
export const distance = (a, b) => {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
};
// 0 = sama persis, 1 = beda total.
const off = (read, name) => {
  const [a, b] = [squash(read), squash(name)];
  return Math.abs(a.length - b.length) > 4 ? 1 : distance(a, b) / Math.max(a.length, b.length, 1);
};
// Kandidat terbaik, hanya bila tidak seri.
const only = (list) => {
  list.sort((a, b) => a.score - b.score);
  return list[0] && list[0].score < (list[1]?.score ?? Infinity) ? list[0] : null;
};

export function fixRegion(region, data) {
  const { kel, kec, kota } = region;
  if (!data || (!kel && !kec)) return region;
  const provs = data.filter(([p]) => squash(p) === squash(region.prov));
  let cities = (provs.length ? provs : data).flatMap(([prov, list]) => list.map(([name, kecs]) => ({ prov, kota: name, kecs })));
  const sameCity = kota ? cities.filter((c) => off(kota, c.kota) <= 0.25) : [];
  if (sameCity.length) cities = sameCity;
  const scoped = provs.length > 0 || sameCity.length > 0;

  const near = [];
  for (const c of cities) {
    for (const [name, desa] of c.kecs) {
      const score = kec ? off(kec, name) : 0;
      if (score <= 0.4) near.push({ prov: c.prov, kota: c.kota, kec: name, desa, score });
    }
  }
  const pairs = [];
  if (kel) {
    for (const n of near) {
      for (const d of n.desa.split('|')) {
        const dd = off(kel, d);
        // Tanpa kecamatan atau tanpa kota/provinsi, syaratnya lebih ketat.
        if (dd <= (kec ? 0.4 : 0) && n.score + dd <= (scoped ? 0.55 : 0.3)) pairs.push({ ...n, kel: d, score: n.score + dd });
      }
    }
  }
  const hit = only(pairs) ?? (kec && scoped ? only(near.filter((n) => n.score <= 0.25)) : null);
  return hit ? { kel: hit.kel ?? kel, kec: hit.kec, kota: hit.kota, prov: hit.prov } : region;
}

// Diunduh sekali lalu diingat. Gagal: null (program tetap jalan tanpa koreksi) dan panggilan berikutnya mencoba lagi.
let regions;
export function loadRegions() {
  regions ??= fetch('vendor/wilayah.json').then((r) => r.json()).then((j) => j.data).catch(() => { regions = undefined; return null; });
  return regions;
}
