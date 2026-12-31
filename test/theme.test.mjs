import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function load({ saved, lama, dark }) {
  const store = new Map(saved ? [['tampilan', saved]] : []);
  if (lama) store.set('tema', lama);
  const handlers = {};
  const root = { dataset: {} };
  const media = { matches: dark, addEventListener: (_, f) => { handlers.system = f; } };
  runInNewContext(readFileSync(new URL('../theme.js', import.meta.url), 'utf8'), {
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    matchMedia: () => media,
    document: { documentElement: root, addEventListener: (_, f) => { handlers.click = f; } },
  });
  const click = () => handlers.click({ target: { closest: (s) => s === '#theme' } });
  const system = (value) => { media.matches = value; handlers.system(); };
  return { store, root, click, system };
}

test('tema mengikuti perangkat selama belum dipilih, tanpa menyimpan apa pun', () => {
  const t = load({ dark: true });
  assert.equal(t.root.dataset.theme, 'dark');
  t.system(false);
  assert.equal(t.root.dataset.theme, 'light');
  assert.equal(t.store.size, 0);
});

test('tombol berputar terang, gelap, lalu kembali ikut sistem', () => {
  const t = load({ dark: true });
  t.click();
  assert.deepEqual([t.root.dataset.choice, t.root.dataset.theme, t.store.get('tampilan')], ['light', 'light', 'light']);
  t.click();
  t.system(false);
  assert.deepEqual([t.root.dataset.choice, t.root.dataset.theme, t.store.get('tampilan')], ['dark', 'dark', 'dark']);
  t.click();
  assert.deepEqual([t.root.dataset.choice, t.root.dataset.theme, t.store.size], ['system', 'light', 0]);
  t.system(true);
  assert.equal(t.root.dataset.theme, 'dark');
});

test('pilihan lama tetap berlaku, nilai tak dikenal dianggap ikut sistem', () => {
  assert.equal(load({ saved: 'light', dark: true }).root.dataset.theme, 'light');
  assert.equal(load({ saved: 'ngawur', dark: true }).root.dataset.theme, 'dark');
});

test('halaman disembunyikan hanya bila dimuat di dalam situs lain', () => {
  const tampil = (dalamBingkai) => {
    const self = {}, style = {};
    runInNewContext(readFileSync(new URL('../bingkai.js', import.meta.url), 'utf8'), { self, top: dalamBingkai ? {} : self, document: { documentElement: { style } } });
    return style.display;
  };
  assert.equal(tampil(false), undefined);
  assert.equal(tampil(true), 'none');
});

test('pilihan dari versi lama dilupakan: kembali ikut sistem', () => {
  const t = load({ lama: 'light', dark: true });
  assert.deepEqual([t.root.dataset.choice, t.root.dataset.theme, t.store.size], ['system', 'dark', 0]);
});
