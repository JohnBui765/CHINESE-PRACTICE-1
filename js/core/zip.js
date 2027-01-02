// Reads a .zip file (a picture pack) with no library. A zip ends with a "central directory": one
// record per file with its name, size, how it is packed and where its data starts. Files are
// either stored as they are (method 0, what Picture for Learning writes) or packed with deflate
// (method 8, what a computer's "Compress" makes); deflate is undone by the browser's own
// DecompressionStream (Safari 16.4+, Chrome, Edge, Node 18+). No other method is read.

const EOCD = 0x06054b50; // end of central directory
const CENTRAL = 0x02014b50; // a central directory record
const LOCAL = 0x04034b50; // a file's local header

export const MAX_FILES = 2000;
export const MAX_SIZE = 60 * 1024 * 1024; // all the files together, unpacked

export class ZipError extends Error {}

const decoder = new TextDecoder('utf-8');

// Finds the last "end of central directory" record (it sits in the last 64 KB + 22 bytes).
function findEnd(view) {
  const last = view.byteLength - 22;
  const first = Math.max(0, last - 0xffff);
  for (let i = last; i >= first; i--) {
    if (view.getUint32(i, true) === EOCD) return i;
  }
  return -1;
}

// -> [{ name, method, size, compressedSize, offset }] in the zip's own order. Folders and files
// whose names climb out of the zip (../) or start with / are left out.
export function listZip(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 22) throw new ZipError('This file is not a zip.');
  const end = findEnd(view);
  if (end < 0) throw new ZipError('This file is not a zip.');
  const count = view.getUint16(end + 10, true);
  const dirOffset = view.getUint32(end + 16, true);
  if (count === 0xffff || dirOffset === 0xffffffff) throw new ZipError('This zip is too large to read here (zip64).');
  if (count > MAX_FILES) throw new ZipError(`This zip has ${count} files; a picture pack has far fewer.`);
  const files = [];
  let p = dirOffset;
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > bytes.byteLength || view.getUint32(p, true) !== CENTRAL) throw new ZipError('This zip is damaged.');
    const method = view.getUint16(p + 10, true);
    const compressedSize = view.getUint32(p + 20, true);
    const size = view.getUint32(p + 24, true);
    const nameLength = view.getUint16(p + 28, true);
    const extraLength = view.getUint16(p + 30, true);
    const commentLength = view.getUint16(p + 32, true);
    const offset = view.getUint32(p + 42, true);
    const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLength)).replace(/\\/g, '/');
    p += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith('/')) continue;
    if (name.startsWith('/') || name.split('/').includes('..')) continue;
    total += size;
    if (total > MAX_SIZE) throw new ZipError('This zip is too large for a picture pack.');
    files.push({ name, method, size, compressedSize, offset });
  }
  return files;
}

// The bytes of one file of the zip (a Uint8Array).
export async function readZipFile(buffer, file) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const p = file.offset;
  if (p + 30 > bytes.byteLength || view.getUint32(p, true) !== LOCAL) throw new ZipError(`${file.name} is damaged in this zip.`);
  const start = p + 30 + view.getUint16(p + 26, true) + view.getUint16(p + 28, true);
  const data = bytes.subarray(start, start + file.compressedSize);
  if (data.byteLength !== file.compressedSize) throw new ZipError(`${file.name} is cut short in this zip.`);
  if (file.method === 0) return data.slice();
  if (file.method !== 8) throw new ZipError(`${file.name} is packed in a way this app cannot read.`);
  if (typeof DecompressionStream !== 'function') throw new ZipError('This browser cannot unpack a compressed zip. Update it, or use the pack as Picture for Learning made it.');
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const out = new Uint8Array(await new Response(stream).arrayBuffer());
  if (out.byteLength !== file.size) throw new ZipError(`${file.name} did not unpack to its size.`);
  return out;
}
