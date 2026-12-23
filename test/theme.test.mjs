import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function load({ saved, dark }) {
  const store = new Map(saved ? [['tema', saved]] : []);
  const handlers = {};
  const root = { dataset: {} };
  const media = { matches: dark, addEventListener: (_, f) => { handlers.system = f; } };
  runInNewContext(readFileSync(new URL('../theme.js', import.meta.url), 'utf8'), {
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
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

test('tombol mengganti tema dan pilihan mengalahkan perangkat', () => {
  const t = load({ dark: false });
  t.click();
  assert.equal(t.root.dataset.theme, 'dark');
  assert.equal(t.store.get('tema'), 'dark');
  t.system(false);
  assert.equal(t.root.dataset.theme, 'dark');
  assert.equal(load({ saved: 'light', dark: true }).root.dataset.theme, 'light');
});
