// ICO-02..04: kiểm tra và làm sạch ảnh icon nhân vật do bố mẹ tải lên.
// Loại ảnh nhận biết bằng byte đầu (không tin tên file hay Content-Type), chỉ PNG, JPEG, WebP tĩnh.
// Metadata (Exif, GPS, XMP, ghi chú) bị xóa. Không dùng thư viện ngoài, không giải mã điểm ảnh.
import 'server-only';

export const MAX_ICON_BYTES = 204800;
export const MIN_ICON_DIM = 16;
export const MAX_ICON_DIM = 2048;
export const ICON_MIMES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type IconMime = (typeof ICON_MIMES)[number];

export type IconResult = { ok: true; mime: IconMime; bytes: Uint8Array } | { ok: false; error: string };

const BROKEN = 'Ảnh bị hỏng hoặc chưa đủ dữ liệu. Chọn ảnh khác nhé.';
const fail = (error: string): IconResult => ({ ok: false, error });
const dimOk = (w: number, h: number) => w >= MIN_ICON_DIM && h >= MIN_ICON_DIM && w <= MAX_ICON_DIM && h <= MAX_ICON_DIM;
const BAD_DIM = `Ảnh phải rộng và cao từ ${MIN_ICON_DIM} đến ${MAX_ICON_DIM} điểm ảnh.`;

const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u32le = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const tag = (b: Uint8Array, i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

// ---------- PNG ----------
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND']);

function cleanPng(b: Uint8Array): IconResult {
  const kept: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  let first = true;
  let idat = false;
  let end = false;
  while (i + 12 <= b.length && !end) {
    const len = u32be(b, i);
    const type = tag(b, i + 4);
    const next = i + 12 + len;
    if (len > b.length || next > b.length) return fail(BROKEN);
    if (first) {
      if (type !== 'IHDR' || len !== 13) return fail(BROKEN);
      const w = u32be(b, i + 8);
      const h = u32be(b, i + 12);
      if (!dimOk(w, h)) return fail(BAD_DIM);
      first = false;
    }
    if (type === 'IDAT') idat = true;
    if (PNG_KEEP.has(type)) kept.push(b.subarray(i, next));
    if (type === 'IEND') end = true;
    i = next;
  }
  if (first || !idat || !end) return fail(BROKEN);
  return { ok: true, mime: 'image/png', bytes: concat(kept) };
}

// ---------- JPEG ----------
const isSof = (m: number) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
// Bỏ APP1–APP13, APP15 và COM (Exif, XMP, GPS, IPTC, ghi chú); giữ APP0, APP14 và các đoạn cần để giải mã.
const dropJpeg = (m: number) => (m >= 0xe1 && m <= 0xed) || m === 0xef || m === 0xfe;

function cleanJpeg(b: Uint8Array): IconResult {
  if (b.length < 4 || b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9) return fail(BROKEN);
  const kept: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  let sof = false;
  for (;;) {
    if (i + 4 > b.length || b[i] !== 0xff) return fail(BROKEN);
    const m = b[i + 1];
    if (m === 0xff || m === 0x00 || m === 0x01 || (m >= 0xd0 && m <= 0xd9)) return fail(BROKEN);
    const len = (b[i + 2] << 8) | b[i + 3];
    const next = i + 2 + len;
    if (len < 2 || next > b.length) return fail(BROKEN);
    if (isSof(m)) {
      if (len < 8) return fail(BROKEN);
      const h = (b[i + 5] << 8) | b[i + 6];
      const w = (b[i + 7] << 8) | b[i + 8];
      if (!dimOk(w, h)) return fail(BAD_DIM);
      sof = true;
    }
    if (m === 0xda) {
      if (!sof) return fail(BROKEN);
      kept.push(b.subarray(i)); // đoạn quét và dữ liệu ảnh giữ nguyên đến hết EOI
      return { ok: true, mime: 'image/jpeg', bytes: concat(kept) };
    }
    if (!dropJpeg(m)) kept.push(b.subarray(i, next));
    i = next;
  }
}

// ---------- WebP ----------
function cleanWebp(b: Uint8Array): IconResult {
  if (b.length < 20 || u32le(b, 4) !== b.length - 8) return fail(BROKEN);
  const kept: Uint8Array[] = [];
  let i = 12;
  let image = false;
  let canvas: [number, number] | null = null;
  let bitstream: [number, number] | null = null;
  while (i < b.length) {
    if (i + 8 > b.length) return fail(BROKEN);
    const type = tag(b, i);
    const len = u32le(b, i + 4);
    const next = i + 8 + len + (len % 2);
    if (len > b.length || next > b.length) return fail(BROKEN);
    const d = i + 8;
    let chunk = b.subarray(i, next);
    if (type === 'ANIM' || type === 'ANMF') return fail('Ảnh WebP động chưa dùng được. Chọn ảnh tĩnh nhé.');
    if (type === 'VP8X') {
      if (len < 10 || kept.length) return fail(BROKEN);
      if (b[d] & 0x02) return fail('Ảnh WebP động chưa dùng được. Chọn ảnh tĩnh nhé.');
      canvas = [(b[d + 4] | (b[d + 5] << 8) | (b[d + 6] << 16)) + 1, (b[d + 7] | (b[d + 8] << 8) | (b[d + 9] << 16)) + 1];
      chunk = chunk.slice();
      chunk[8] &= ~0x0c; // tắt cờ EXIF (0x08) và XMP (0x04)
    } else if (type === 'VP8 ') {
      if (len < 10 || b[d + 3] !== 0x9d || b[d + 4] !== 0x01 || b[d + 5] !== 0x2a) return fail(BROKEN);
      bitstream = [(b[d + 6] | (b[d + 7] << 8)) & 0x3fff, (b[d + 8] | (b[d + 9] << 8)) & 0x3fff];
      image = true;
    } else if (type === 'VP8L') {
      if (len < 5 || b[d] !== 0x2f) return fail(BROKEN);
      const bits = u32le(b, d + 1);
      bitstream = [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
      image = true;
    }
    if (type === 'EXIF' || type === 'XMP ') {
      i = next;
      continue;
    }
    kept.push(chunk);
    i = next;
  }
  if (!image) return fail('Ảnh WebP này không có dữ liệu ảnh. Chọn ảnh khác nhé.');
  const [w, h] = canvas ?? bitstream!;
  if (!dimOk(w, h)) return fail(BAD_DIM);
  const body = concat(kept);
  const out = new Uint8Array(12 + body.length);
  out.set(b.subarray(0, 12));
  out.set(body, 12);
  const size = out.length - 8;
  out[4] = size & 255;
  out[5] = (size >>> 8) & 255;
  out[6] = (size >>> 16) & 255;
  out[7] = (size >>> 24) & 255;
  return { ok: true, mime: 'image/webp', bytes: out };
}

// Kiểm tra và làm sạch. Thành công thì trả loại ảnh do máy chủ xác định và byte đã bỏ metadata.
export function sanitizeIcon(input: Uint8Array): IconResult {
  if (input.length > MAX_ICON_BYTES) return fail('Ảnh quá lớn, tối đa 200 KB. Chọn ảnh nhỏ hơn nhé.');
  const b = input;
  const TYPES = 'Chỉ nhận ảnh PNG, JPEG hoặc WebP.';
  if (b.length >= 8 && PNG_SIG.every((v, k) => b[k] === v)) return cleanPng(b);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return cleanJpeg(b);
  if (b.length >= 12 && tag(b, 0) === 'RIFF' && tag(b, 8) === 'WEBP') return cleanWebp(b);
  return fail(TYPES);
}
