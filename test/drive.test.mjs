// Nama folder dan file di sini fiktif; fetch ditiru, tidak ada jaringan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { listFolder, login } from '../drive.js';

const F = 'application/vnd.google-apps.folder';
const tree = {
  akar: [{ id: 'f1', name: '1 luar.pdf' }, { id: 'B', name: 'B', mimeType: F }, { id: 'A', name: 'A', mimeType: F }],
  A: [{ id: 'f2', name: '2 dalam.pdf' }, { id: 'C', name: 'C', mimeType: F }],
  B: [{ id: 'f3', name: '3 lain.pdf' }],
  C: [{ id: 'f4', name: '4 dalam sekali.pdf' }],
  kosong: [{ id: 'K', name: 'K', mimeType: F }],
  K: [],
};
globalThis.fetch = async (url) => {
  const id = new URL(url).searchParams.get('q').split("'")[1];
  return { ok: true, json: async () => ({ files: tree[id] }) };
};

test('Drive: PDF di subfolder ikut terbaca, disertai asal foldernya', async () => {
  const files = await listFolder('akar', 'token');
  assert.deepEqual(files.map((f) => [f.name, f.folder]), [['1 luar.pdf', ''], ['2 dalam.pdf', 'A'], ['4 dalam sekali.pdf', 'A/C'], ['3 lain.pdf', 'B']]);
});

test('Drive: folder tanpa PDF di tingkat mana pun ditolak', async () => {
  await assert.rejects(listFolder('kosong', 'token'), /Tidak ada PDF/);
});

test('Drive: skrip Google dimuat hanya saat login, dan bisa dicoba lagi bila gagal', async () => {
  const scripts = [];
  globalThis.document = { createElement: () => ({ remove() {} }), head: { append: (s) => scripts.push(s) } };
  globalThis.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => o.callback({ access_token: 'token-fiktif' }) }) } } };
  try {
    assert.equal(scripts.length, 0);
    const gagal = login();
    scripts[0].onerror();
    await assert.rejects(gagal, /belum termuat/);
    const berhasil = login();
    assert.equal(scripts[1].src, 'https://accounts.google.com/gsi/client');
    scripts[1].onload();
    assert.equal(await berhasil, 'token-fiktif');
    assert.equal(await login(), 'token-fiktif');
    assert.equal(scripts.length, 2);
  } finally { delete globalThis.document; delete globalThis.google; }
});
