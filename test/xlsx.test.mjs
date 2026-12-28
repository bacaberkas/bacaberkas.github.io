import test from 'node:test';
import assert from 'node:assert/strict';
import { xlsx, selTempel } from '../xlsx.js';
import { unzip, cells } from './baca-xlsx.mjs';

const buat = async (rows) => Buffer.from(await xlsx(rows).arrayBuffer());

test('Excel: NIK 16 angka dan nol di depan tetap utuh sebagai teks', async () => {
  const rows = [['NIK', 'Bill'], ['9901015708900001', '0012']];
  const file = await buat(rows);
  assert.deepEqual(cells(file), rows);
  assert.ok(!/<v>|t="n"/.test(unzip(file)['xl/worksheets/sheet1.xml']));
});

test('Excel: tanda khusus, rumus, dan huruf beraksen tidak merusak file', async () => {
  const rows = [['A & B <C> "D"', "O'NEIL", '=1+1', 'José 李', 'baris 1\nbaris 2', '', '&amp;']];
  assert.deepEqual(cells(await buat(rows)), rows);
  assert.deepEqual(cells(await buat([['a\x00b\x0bc']])), [['abc']]);
});

test('Excel: bagian wajib ada dan saling menunjuk', async () => {
  const files = unzip(await buat([['x']]));
  assert.deepEqual(Object.keys(files), ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/worksheets/sheet1.xml']);
  assert.match(files['xl/_rels/workbook.xml.rels'], /Id="rId1"[^>]*Target="worksheets\/sheet1\.xml"/);
  assert.match(files['xl/workbook.xml'], /r:id="rId1"/);
});

test('sel untuk ditempel tidak bisa menjadi rumus', () => {
  for (const v of ['=1+1', '+1', '-1', '@A1', '"=1+1"', ' =1+1', '\t=1+1', '\n"=1+1"', '\u00a0=1+1', '＝1+1', '9901015708900001']) {
    assert.match(selTempel(v), /^'\S/, JSON.stringify(v));
  }
  assert.equal(selTempel('SITI CONTOH'), 'SITI CONTOH');
  assert.equal(selTempel('JL. CONTOH\nRT 001/002'), 'JL. CONTOH RT 001/002');
  assert.equal(selTempel('1000000001'), '1000000001');
  assert.equal(selTempel(''), '');
});
