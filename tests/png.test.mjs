import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PNG_SIGNATURE,
  concatBytes,
  createApng,
  createZip,
  crc32,
  makeChunk,
  parsePngChunks
} from '../src/png.js';

function makeIhdr(width, height) {
  const data = new Uint8Array(13);
  const view = new DataView(data.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  data[8] = 8;
  data[9] = 6;
  return data;
}

function fakePng(width, height, value) {
  return concatBytes([
    PNG_SIGNATURE,
    makeChunk('IHDR', makeIhdr(width, height)),
    makeChunk('IDAT', new Uint8Array([value, value + 1])),
    makeChunk('IEND', new Uint8Array())
  ]);
}

test('crc32 cumple el vector de prueba estándar', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('parsePngChunks lee los chunks de un PNG', () => {
  const chunks = parsePngChunks(fakePng(10, 20, 7));
  assert.deepEqual(chunks.map((chunk) => chunk.type), ['IHDR', 'IDAT', 'IEND']);
});

test('createApng genera acTL, fcTL, IDAT y fdAT con secuencia correcta', () => {
  const apng = createApng([fakePng(10, 20, 7), fakePng(10, 20, 9)], 30);
  const chunks = parsePngChunks(apng);
  assert.deepEqual(chunks.map((chunk) => chunk.type), [
    'IHDR', 'acTL', 'fcTL', 'IDAT', 'fcTL', 'fdAT', 'IEND'
  ]);

  const actl = chunks.find((chunk) => chunk.type === 'acTL');
  const actlView = new DataView(actl.data.buffer);
  assert.equal(actlView.getUint32(0), 2);
  assert.equal(actlView.getUint32(4), 0);

  const fctls = chunks.filter((chunk) => chunk.type === 'fcTL');
  const firstView = new DataView(fctls[0].data.buffer);
  const secondView = new DataView(fctls[1].data.buffer);
  assert.equal(firstView.getUint32(0), 0);
  assert.equal(secondView.getUint32(0), 1);
  assert.equal(firstView.getUint32(4), 10);
  assert.equal(firstView.getUint32(8), 20);
  assert.equal(firstView.getUint16(22), 30);

  const fdat = chunks.find((chunk) => chunk.type === 'fdAT');
  const fdatView = new DataView(fdat.data.buffer);
  assert.equal(fdatView.getUint32(0), 2);
});

test('createApng rechaza frames con dimensiones distintas', () => {
  assert.throws(
    () => createApng([fakePng(10, 20, 7), fakePng(11, 20, 9)], 30),
    /mismas dimensiones/
  );
});

test('createZip genera headers locales y directorio central', () => {
  const zip = createZip([{ name: 'frame-001.png', data: new Uint8Array([1, 2, 3]) }]);
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  assert.equal(view.getUint32(0, true), 0x04034b50);

  const endOffset = zip.length - 22;
  assert.equal(view.getUint32(endOffset, true), 0x06054b50);
  assert.equal(view.getUint16(endOffset + 8, true), 1);
  assert.equal(view.getUint32(endOffset + 16, true), 30 + 'frame-001.png'.length + 3);
});
