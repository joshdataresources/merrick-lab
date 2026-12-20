/* Pure: puts files together in one zip file, without making them smaller. Pictures already are. */

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (bytes) => {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** files: { name: bytes }. Returns the bytes of the zip file. */
export function zip(files, when = new Date()) {
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1),
    date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate(),
    out = [],
    list = [];
  let at = 0;
  const put = (to, size, values) => {
    const v = new DataView(new ArrayBuffer(size));
    let i = 0;
    for (const [n, bytes] of values) {
      if (bytes === 4) v.setUint32(i, n, true);
      else v.setUint16(i, n, true);
      i += bytes;
    }
    to.push(new Uint8Array(v.buffer));
  };
  for (const [name, bytes] of Object.entries(files)) {
    const n = new TextEncoder().encode(name),
      same = [[20, 2], [0x800, 2], [0, 2], [time, 2], [date, 2], [crc(bytes), 4], [bytes.length, 4], [bytes.length, 4], [n.length, 2], [0, 2]];
    put(out, 30, [[0x04034b50, 4], ...same]);
    out.push(n, bytes);
    put(list, 46, [[0x02014b50, 4], [20, 2], ...same, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]);
    list.push(n);
    at += 30 + n.length + bytes.length;
  }
  const size = list.reduce((a, b) => a + b.length, 0),
    count = Object.keys(files).length;
  put(list, 22, [[0x06054b50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [size, 4], [at, 4], [0, 2]]);
  const all = new Uint8Array(at + size + 22);
  let i = 0;
  for (const p of [...out, ...list]) {
    all.set(p, i);
    i += p.length;
  }
  return all;
}
