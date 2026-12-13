// Ảnh giả dựng bằng tay cho unit test ICO-02..04. Không file ảnh thật trong repo.
import { deflateSync, crc32 } from 'node:zlib';

const u32 = (n) => Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const le32 = (n) => Buffer.from([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
const le16 = (n) => Buffer.from([n & 255, (n >>> 8) & 255]);

function pngChunk(type, data) {
  const t = Buffer.from(type, 'latin1');
  return Buffer.concat([u32(data.length), t, data, u32(crc32(Buffer.concat([t, data])))]);
}

// PNG thật (RGBA, màu trơn). extra: các chunk chèn sau IHDR, ví dụ [['tEXt', Buffer]].
export function makePng({ w = 32, h = 32, extra = [], iend = true } = {}) {
  const ihdr = Buffer.concat([u32(w), u32(h), Buffer.from([8, 6, 0, 0, 0])]);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 4, 0x7f)]);
  const idat = deflateSync(Buffer.concat(Array.from({ length: h }, () => row)));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    ...extra.map(([t, d]) => pngChunk(t, d)),
    pngChunk('IDAT', idat),
    ...(iend ? [pngChunk('IEND', Buffer.alloc(0))] : []),
  ]);
}

export const pngChunkTypes = (png) => {
  const out = [];
  for (let i = 8; i + 8 <= png.length; ) {
    const len = png.readUInt32BE(i);
    out.push(png.subarray(i + 4, i + 8).toString('latin1'));
    i += 12 + len;
  }
  return out;
};

const seg = (marker, data) => Buffer.concat([Buffer.from([0xff, marker]), Buffer.from([(data.length + 2) >> 8, (data.length + 2) & 255]), data]);

// JPEG đúng cấu trúc (đủ để đọc đoạn và kích thước), không cần giải mã được.
export function makeJpeg({ w = 32, h = 32, app = [], eoi = true } = {}) {
  const sof = Buffer.concat([Buffer.from([8]), Buffer.from([h >> 8, h & 255]), Buffer.from([w >> 8, w & 255]), Buffer.from([1, 1, 0x11, 0])]);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    seg(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
    ...app.map(([m, d]) => seg(m, d)),
    seg(0xdb, Buffer.alloc(65, 1)),
    seg(0xc0, sof),
    seg(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
    Buffer.from([0x12, 0x34, 0x56, 0x78]),
    ...(eoi ? [Buffer.from([0xff, 0xd9])] : []),
  ]);
}

export const jpegMarkers = (jpeg) => {
  const out = [];
  for (let i = 2; i + 4 <= jpeg.length; ) {
    const m = jpeg[i + 1];
    out.push(m);
    if (m === 0xda) break;
    i += 2 + jpeg.readUInt16BE(i + 2);
  }
  return out;
};

const riffChunk = (type, data) => Buffer.concat([Buffer.from(type, 'latin1'), le32(data.length), data, data.length % 2 ? Buffer.from([0]) : Buffer.alloc(0)]);

// WebP đúng cấu trúc RIFF. kind: 'lossless' (VP8L) hoặc 'lossy' (VP8 ). extended: thêm VP8X (bắt buộc khi có EXIF/XMP/động).
export function makeWebp({ w = 32, h = 32, kind = 'lossless', extended = false, exif = false, xmp = false, anim = false, noImage = false, badRiff = false } = {}) {
  let image;
  if (kind === 'lossless') {
    const bits = (w - 1) | ((h - 1) << 14);
    image = riffChunk('VP8L', Buffer.from([0x2f, bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >> 24) & 255, 0, 0, 0]));
  } else {
    image = riffChunk('VP8 ', Buffer.concat([Buffer.from([0x10, 0, 0, 0x9d, 0x01, 0x2a]), le16(w), le16(h), Buffer.alloc(6)]));
  }
  const chunks = [];
  if (extended || exif || xmp || anim) {
    const flags = (anim ? 0x02 : 0) | (exif ? 0x08 : 0) | (xmp ? 0x04 : 0);
    const dim = (n) => Buffer.from([(n - 1) & 255, ((n - 1) >> 8) & 255, ((n - 1) >> 16) & 255]);
    chunks.push(riffChunk('VP8X', Buffer.concat([Buffer.from([flags, 0, 0, 0]), dim(w), dim(h)])));
  }
  if (!noImage) chunks.push(image);
  if (exif) chunks.push(riffChunk('EXIF', Buffer.from('Exif\0\0GPS 35.0 139.0', 'latin1')));
  if (xmp) chunks.push(riffChunk('XMP ', Buffer.from('<x:xmpmeta>XMP secret</x:xmpmeta>', 'latin1')));
  const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), ...chunks]);
  return Buffer.concat([Buffer.from('RIFF', 'latin1'), le32(body.length + (badRiff ? 40 : 0)), body]);
}

export const webpChunkTypes = (webp) => {
  const out = [];
  for (let i = 12; i + 8 <= webp.length; ) {
    const len = webp.readUInt32LE(i + 4);
    out.push(webp.subarray(i, i + 4).toString('latin1'));
    i += 8 + len + (len % 2);
  }
  return out;
};

export const has = (buf, text) => Buffer.from(buf).includes(Buffer.from(text, 'latin1'));
