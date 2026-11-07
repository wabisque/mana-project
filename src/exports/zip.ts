/*
 * A zip file, written by Ledger (P8): each file stored as it is (no
 * compression), with its CRC-32, in a local header, then the central
 * directory and its end record — what an .xlsx is made of. Names are UTF-8
 * (flag 11), and every file is dated 1 January 1980, zip's first day, so the
 * same files make the same bytes.
 */

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

// CRC-32 (IEEE 802.3, reflected, polynomial 0xEDB88320), a byte at a time from a table.
const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;

  for(let bit = 0; bit < 8; bit++)
    value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1;

  return value >>> 0;
});

export function crc32(data: Uint8Array) {
  let crc = 0xFFFFFFFF;

  for(const byte of data)
    crc = (CRC_TABLE[(crc ^ byte) & 0xFF] ?? 0) ^ (crc >>> 8);

  return (crc ^ 0xFFFFFFFF) >>> 0;
}

export function zip(entries: readonly ZipEntry[]) {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for(const entry of entries) {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const local = header(30 + name.length, view => {
      view.setUint32(0, 0x04034B50, true);
      view.setUint16(4, 20, true);
      view.setUint16(6, 0x0800, true);
      view.setUint16(8, 0, true);
      view.setUint16(10, 0, true);
      view.setUint16(12, 0x0021, true);
      view.setUint32(14, crc, true);
      view.setUint32(18, entry.data.length, true);
      view.setUint32(22, entry.data.length, true);
      view.setUint16(26, name.length, true);
      view.setUint16(28, 0, true);
    }, name, 30);
    const record = header(46 + name.length, view => {
      view.setUint32(0, 0x02014B50, true);
      view.setUint16(4, 20, true);
      view.setUint16(6, 20, true);
      view.setUint16(8, 0x0800, true);
      view.setUint16(10, 0, true);
      view.setUint16(12, 0, true);
      view.setUint16(14, 0x0021, true);
      view.setUint32(16, crc, true);
      view.setUint32(20, entry.data.length, true);
      view.setUint32(24, entry.data.length, true);
      view.setUint16(28, name.length, true);
      view.setUint32(42, offset, true);
    }, name, 46);

    parts.push(local, entry.data);
    central.push(record);
    offset += local.length + entry.data.length;
  }

  const size = central.reduce((sum, record) => sum + record.length, 0);
  const end = header(22, view => {
    view.setUint32(0, 0x06054B50, true);
    view.setUint16(8, entries.length, true);
    view.setUint16(10, entries.length, true);
    view.setUint32(12, size, true);
    view.setUint32(16, offset, true);
  });

  return concat([...parts, ...central, end]);
}

// A header of `length` bytes, its fields written by `fill`, and a name after the fixed part.
function header(length: number, fill: (view: DataView) => void, name?: Uint8Array, at = 0) {
  const bytes = new Uint8Array(length);

  fill(new DataView(bytes.buffer));

  if(name)
    bytes.set(name, at);

  return bytes;
}

export function concat(parts: readonly Uint8Array[]) {
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;

  for(const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }

  return bytes;
}
