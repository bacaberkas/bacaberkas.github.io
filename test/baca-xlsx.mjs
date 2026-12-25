// Pembaca .xlsx kecil untuk tes: lewat daftar isi ZIP, CRC dicek, lalu sel tiap baris.
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';

export function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from('PK\x05\x06'));
  assert.ok(end > 0, 'penutup ZIP ada');
  const files = {};
  let at = buf.readUInt32LE(end + 16);
  for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50);
    const [size, nameLength, local] = [buf.readUInt32LE(at + 20), buf.readUInt16LE(at + 28), buf.readUInt32LE(at + 42)];
    const name = buf.toString('utf8', at + 46, at + 46 + nameLength);
    assert.equal(buf.readUInt32LE(local), 0x04034b50);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const body = buf.subarray(start, start + size);
    assert.equal(crc32(body), buf.readUInt32LE(at + 16), `CRC ${name}`);
    files[name] = body.toString('utf8');
    at += 46 + nameLength;
  }
  return files;
}

const plain = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
export const cells = (buf) => [...unzip(buf)['xl/worksheets/sheet1.xml'].matchAll(/<row>(.*?)<\/row>/gs)]
  .map((row) => [...row[1].matchAll(/<c t="inlineStr"><is><t xml:space="preserve">(.*?)<\/t><\/is><\/c>/gs)].map((c) => plain(c[1])));
