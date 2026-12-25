import test from 'node:test';
import assert from 'node:assert/strict';
import { fixRegion, loadRegions } from '../wilayah.js';

// Data fiktif.
const data = [['JAWA CONTOH', [['KOTA FIKTIF', [['SUKAMAJU', 'SUKA CONTOH|TANAH MERDEKA'], ['SUKAMUNDUR', 'PERCOBAAN']]]]]];

test('kelurahan dan kecamatan salah baca dikoreksi dan dilengkapi', () => {
  assert.deepEqual(fixRegion({ kel: 'SUKACONTOB', kec: 'SUKAMAIU', kota: '', prov: 'JAWA CONTOH' }, data),
    { kel: 'SUKA CONTOH', kec: 'SUKAMAJU', kota: 'KOTA FIKTIF', prov: 'JAWA CONTOH' });
});

test('yang terlalu beda tidak diubah', () => {
  const asal = { kel: 'ZZZZZZZZ', kec: 'QQQQQQ', kota: '', prov: '' };
  assert.deepEqual(fixRegion(asal, data), asal);
});

test('kecamatan cocok, kelurahan kacau: kelurahan dibiarkan', () => {
  assert.equal(fixRegion({ kel: 'QQQQQQ', kec: 'SUKAMUNDUK', kota: 'KOTAFIKTIF', prov: '' }, data).kel, 'QQQQQQ');
});

test('daftar wilayah yang gagal diunduh dicoba lagi, yang berhasil diingat', async () => {
  let panggilan = 0;
  const asli = globalThis.fetch;
  globalThis.fetch = async () => { if (++panggilan === 1) throw new Error('putus'); return { json: async () => ({ data: ['isi'] }) }; };
  try {
    assert.equal(await loadRegions(), null);
    assert.deepEqual(await loadRegions(), ['isi']);
    assert.deepEqual(await loadRegions(), ['isi']);
    assert.equal(panggilan, 2);
  } finally { globalThis.fetch = asli; }
});
