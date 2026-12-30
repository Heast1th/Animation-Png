export const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function toBytes(value) {
  return value instanceof Uint8Array ? value : new Uint8Array(value);
}

export function concatBytes(arrays) {
  const chunks = arrays.map(toBytes);
  const result = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of toBytes(bytes)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function makeChunk(type, dataValue) {
  const data = toBytes(dataValue);
  const typeBytes = textEncoder.encode(type);
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(typeBytes, 4);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

export function parsePngChunks(value) {
  const bytes = toBytes(value);
  if (bytes.length < 8 || !PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) {
    throw new Error('El frame no tiene una firma PNG válida.');
  }

  const chunks = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = textDecoder.decode(bytes.subarray(offset + 4, offset + 8));
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const chunkEnd = dataEnd + 4;
    if (chunkEnd > bytes.length) {
      throw new Error(`El chunk ${type} está incompleto.`);
    }
    chunks.push({ type, data: bytes.slice(dataStart, dataEnd) });
    offset = chunkEnd;
    if (type === 'IEND') break;
  }

  return chunks;
}

function sameBytes(left, right) {
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

export function createApng(frameValues, fps) {
  if (!Array.isArray(frameValues) || frameValues.length === 0) {
    throw new Error('Se necesita al menos un frame PNG.');
  }
  if (!Number.isInteger(fps) || fps < 1 || fps > 65535) {
    throw new Error('FPS inválido para APNG.');
  }

  const frames = frameValues.map(parsePngChunks);
  const firstIhdr = frames[0].find((chunk) => chunk.type === 'IHDR');
  if (!firstIhdr || firstIhdr.data.length !== 13) {
    throw new Error('El primer frame no tiene un IHDR válido.');
  }

  for (const frame of frames) {
    const ihdr = frame.find((chunk) => chunk.type === 'IHDR');
    if (!ihdr || !sameBytes(ihdr.data, firstIhdr.data)) {
      throw new Error('Todos los frames deben tener las mismas dimensiones y formato PNG.');
    }
  }

  const ihdrView = new DataView(
    firstIhdr.data.buffer,
    firstIhdr.data.byteOffset,
    firstIhdr.data.byteLength
  );
  const width = ihdrView.getUint32(0);
  const height = ihdrView.getUint32(4);
  const chunks = [PNG_SIGNATURE, makeChunk('IHDR', firstIhdr.data)];

  const actl = new Uint8Array(8);
  const actlView = new DataView(actl.buffer);
  actlView.setUint32(0, frames.length);
  actlView.setUint32(4, 0);
  chunks.push(makeChunk('acTL', actl));

  frames.forEach((frame, index) => {
    const idatParts = frame.filter((chunk) => chunk.type === 'IDAT').map((chunk) => chunk.data);
    if (idatParts.length === 0) {
      throw new Error(`El frame ${index + 1} no contiene datos IDAT.`);
    }
    const idat = concatBytes(idatParts);
    const fctl = new Uint8Array(26);
    const fctlView = new DataView(fctl.buffer);
    fctlView.setUint32(0, index === 0 ? 0 : index * 2 - 1);
    fctlView.setUint32(4, width);
    fctlView.setUint32(8, height);
    fctlView.setUint16(20, 1);
    fctlView.setUint16(22, fps);
    fctlView.setUint8(24, 0);
    fctlView.setUint8(25, 0);
    chunks.push(makeChunk('fcTL', fctl));

    if (index === 0) {
      chunks.push(makeChunk('IDAT', idat));
    } else {
      const fdat = new Uint8Array(4 + idat.length);
      const fdatView = new DataView(fdat.buffer);
      fdatView.setUint32(0, index * 2);
      fdat.set(idat, 4);
      chunks.push(makeChunk('fdAT', fdat));
    }
  });

  chunks.push(makeChunk('IEND', new Uint8Array()));
  return concatBytes(chunks);
}

export function createZip(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('Se necesita al menos un archivo para el ZIP.');
  }

  const localParts = [];
  const centralParts = [];
  let localOffset = 0;

  for (const entry of entries) {
    const name = textEncoder.encode(entry.name);
    const data = toBytes(entry.data);
    const checksum = crc32(data);

    const local = new Uint8Array(30 + name.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0, true);
    localView.setUint16(8, 0, true);
    localView.setUint16(10, 0, true);
    localView.setUint16(12, 0x0021, true);
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, data.length, true);
    localView.setUint32(22, data.length, true);
    localView.setUint16(26, name.length, true);
    localView.setUint16(28, 0, true);
    local.set(name, 30);
    localParts.push(local, data);

    const central = new Uint8Array(46 + name.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, 0, true);
    centralView.setUint16(14, 0x0021, true);
    centralView.setUint32(16, checksum, true);
    centralView.setUint32(20, data.length, true);
    centralView.setUint32(24, data.length, true);
    centralView.setUint16(28, name.length, true);
    centralView.setUint16(30, 0, true);
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, localOffset, true);
    central.set(name, 46);
    centralParts.push(central);

    localOffset += local.length + data.length;
  }

  const centralDirectory = concatBytes(centralParts);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(4, 0, true);
  endView.setUint16(6, 0, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralDirectory.length, true);
  endView.setUint32(16, localOffset, true);
  endView.setUint16(20, 0, true);

  return concatBytes([...localParts, centralDirectory, end]);
}
