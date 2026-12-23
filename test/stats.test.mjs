import test from 'node:test';
import assert from 'node:assert/strict';
import { buttonName, track } from '../stats.js';

// Elemen tiruan: cukup closest() dan id yang dipakai stats.js.
const button = (id, field) => {
  const el = { id, closest: (s) => (s === 'button' ? el : s === '.field' && field ? { querySelector: () => ({ htmlFor: field }) } : null) };
  return el;
};

test('hanya nama tombol yang terdaftar yang dicatat', () => {
  assert.equal(buttonName(button('download')), 'download_excel');
  assert.equal(buttonName(button('', 'nik')), 'copy_nik');
  assert.equal(buttonName(button('', 'Budi 3201010101900001')), null);
  assert.equal(buttonName(button('lain')), null);
  assert.equal(buttonName({ closest: () => null }), null);
});

test('hanya situs asli yang mengirim, dan hanya angka yang ikut', () => {
  const sent = [];
  globalThis.fetch = async (url, options) => { sent.push([url, JSON.parse(options.body)]); };
  globalThis.screen = { width: 390, height: 844 };
  globalThis.location = { hostname: 'localhost' };
  track('download_excel');
  assert.equal(sent.length, 0);

  globalThis.location = { hostname: 'bacaberkas.github.io' };
  track('selesai_baca', { berhasil: 10, file: 'KTP Budi.pdf' });
  const [url, body] = sent[0];
  assert.equal(url, 'https://gateway.umami.is/api/send');
  assert.equal(body.payload.name, 'selesai_baca');
  assert.deepEqual(body.payload.data, { berhasil: 10 });
  assert.equal(body.payload.url, '/');
});
