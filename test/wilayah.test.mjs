import test from 'node:test';
import assert from 'node:assert/strict';
import { fixRegion } from '../wilayah.js';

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
