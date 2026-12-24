import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EN, t, tWarning, setLang } from '../i18n.js';

const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const slots = (s) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();

test('semua teks t(...) di kode punya terjemahan Inggris', () => {
  const keys = ['app.js', 'drive.js'].flatMap((f) => [...file(f).matchAll(/\bt\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]));
  assert.ok(keys.length > 25);
  assert.deepEqual(keys.filter((k) => !EN[k]), []);
});

test('semua peringatan parser punya terjemahan Inggris', () => {
  const src = file('parser.js');
  const keys = [...src.matchAll(/(?:push\(|return \[|warn: \[)(['`])([A-Z].*?)\1/g)].map((m) => m[2].replace(/\$\{.*?\}/, '{kutipan}'));
  assert.ok(keys.length >= 14);
  assert.deepEqual(keys.filter((k) => !EN[k]), []);
});

test('semua teks tetap di index.html punya terjemahan Inggris', () => {
  const same = ['Baca Berkas', 'Stop', 'Download Excel', 'Data', 'ID', 'EN', '/', '−', '+', '10', '20', '50', '100', 'Ganti bahasa / Change language'];
  const body = file('index.html').split('<body>')[1].replace(/<script[\s\S]*?<\/script>/g, '');
  const texts = [...body.replace(/<[^>]+>/g, '\n').split('\n'), ...[...body.matchAll(/(?:aria-label|alt)="([^"]+)"/g)].map((m) => m[1])];
  assert.deepEqual(texts.map((s) => s.trim()).filter((s) => s && !same.includes(s) && !EN[s]), []);
});

test('isian {..} sama di kedua bahasa', () => {
  for (const [id, en] of Object.entries(EN)) assert.deepEqual(slots(en), slots(id), id);
});

test('ganti bahasa; nama tamu di peringatan tidak diterjemahkan', () => {
  assert.equal(t('{n} detik', { n: 5 }), '5 detik');
  setLang('en');
  assert.equal(t('{n} detik', { n: 5 }), '5 sec');
  assert.equal(tWarning('Nama di dokumen beda dengan tamu "Nama {n}"'), 'Name on the document differs from guest "Nama {n}"');
  assert.equal(t('teks lain'), 'teks lain');
  setLang('id');
});
