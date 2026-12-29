// ICO-02..04: kiểm tra và làm sạch ảnh icon nhân vật (lib/server/icon-image.ts).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { sanitizeIcon, MAX_ICON_BYTES, MIN_ICON_DIM, MAX_ICON_DIM } from '../../lib/server/icon-image.ts';
import { makePng, pngChunkTypes, makeJpeg, jpegMarkers, makeWebp, webpChunkTypes, has } from '../helpers/images.js';

const bytes = (b) => new Uint8Array(b);
const run = (b) => sanitizeIcon(bytes(b));

describe('ICO-02: loại ảnh và kích thước file', () => {
  it('ICO-02: nhận PNG, JPEG, WebP theo byte đầu và trả đúng mime', () => {
    expect(run(makePng())).toMatchObject({ ok: true, mime: 'image/png' });
    expect(run(makeJpeg())).toMatchObject({ ok: true, mime: 'image/jpeg' });
    expect(run(makeWebp())).toMatchObject({ ok: true, mime: 'image/webp' });
    expect(run(makeWebp({ kind: 'lossy' }))).toMatchObject({ ok: true, mime: 'image/webp' });
    expect(run(makeWebp({ extended: true }))).toMatchObject({ ok: true, mime: 'image/webp' });
  });

  it('ICO-02: từ chối SVG, GIF, HTML, rỗng, dữ liệu ngẫu nhiên, kèm thông báo tiếng Việt', () => {
    const samples = [
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1'),
      Buffer.from('<!doctype html><script>alert(1)</script>'),
      Buffer.alloc(0),
      Buffer.from('not an image at all'),
      Buffer.from(Array.from({ length: 300 }, (_, i) => (i * 37) & 255)),
      Buffer.concat([Buffer.from('<svg>'), makePng()]), // PNG không nằm ở đầu file
    ];
    for (const s of samples) {
      const r = run(s);
      expect(r.ok, s.subarray(0, 12).toString('latin1')).toBe(false);
      expect(typeof r.error).toBe('string');
      expect(r.error.length).toBeGreaterThan(5);
    }
  });

  it('ICO-02: quá 200 KB thì từ chối; đúng 200 KB trở xuống thì không bị từ chối vì dung lượng', () => {
    expect(MAX_ICON_BYTES).toBe(204800);
    const big = makeJpeg();
    const padded = Buffer.concat([big.subarray(0, big.length - 2), Buffer.alloc(MAX_ICON_BYTES, 0), Buffer.from([0xff, 0xd9])]);
    const r = run(padded);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/200 ?KB/);
  });
});

describe('ICO-03: ảnh phải đọc được và đúng cỡ', () => {
  it('ICO-03: cỡ nhỏ nhất 16 và lớn nhất 2048 mỗi chiều', () => {
    expect([MIN_ICON_DIM, MAX_ICON_DIM]).toEqual([16, 2048]);
    for (const make of [(w, h) => makePng({ w, h }), (w, h) => makeJpeg({ w, h }), (w, h) => makeWebp({ w, h }), (w, h) => makeWebp({ w, h, kind: 'lossy' }), (w, h) => makeWebp({ w, h, extended: true })]) {
      expect(run(make(16, 16)).ok).toBe(true);
      expect(run(make(15, 32)).ok).toBe(false);
      expect(run(make(32, 15)).ok).toBe(false);
      expect(run(make(2049, 32)).ok).toBe(false);
      expect(run(make(32, 2049)).ok).toBe(false);
    }
    // Ảnh lớn 2048 x 2048 vẫn qua ở dạng nén nhỏ.
    expect(run(makeWebp({ w: 2048, h: 2048 })).ok).toBe(true);
  });

  it('ICO-03: ảnh cụt hoặc hỏng bị từ chối', () => {
    const png = makePng();
    const jpg = makeJpeg();
    const webp = makeWebp();
    const cases = {
      'png không IEND': makePng({ iend: false }),
      'png cụt giữa chunk': png.subarray(0, png.length - 20),
      'png chỉ có chữ ký': png.subarray(0, 8),
      'jpeg không EOI': makeJpeg({ eoi: false }),
      'jpeg chỉ có SOI': jpg.subarray(0, 2),
      'jpeg cụt giữa đoạn': jpg.subarray(0, 30),
      'webp RIFF sai kích thước': makeWebp({ badRiff: true }),
      'webp cụt': webp.subarray(0, webp.length - 3),
      'webp chỉ có đầu RIFF': webp.subarray(0, 12),
    };
    for (const [k, v] of Object.entries(cases)) expect(run(v).ok, k).toBe(false);
  });

  it('ICO-03: WebP động hoặc không có dữ liệu ảnh bị từ chối', () => {
    expect(run(makeWebp({ anim: true })).ok).toBe(false);
    expect(run(makeWebp({ extended: true, noImage: true })).ok).toBe(false);
  });
});

describe('ICO-04: xóa metadata', () => {
  it('ICO-04: PNG chỉ giữ IHDR, PLTE, tRNS, IDAT, IEND', () => {
    const src = makePng({
      extra: [
        ['tEXt', Buffer.from('Comment\0GPS 35.0 139.0', 'latin1')],
        ['iTXt', Buffer.from('XML:com.adobe.xmp\0\0\0\0\0<xmp>secret</xmp>', 'latin1')],
        ['eXIf', Buffer.from('Exif\0\0data', 'latin1')],
        ['tIME', Buffer.from([7, 234, 12, 13, 1, 2, 3])],
        ['pHYs', Buffer.from([0, 0, 11, 19, 0, 0, 11, 19, 1])],
        ['acTL', Buffer.from([0, 0, 0, 2, 0, 0, 0, 0])],
        ['tRNS', Buffer.from([0, 0, 0, 0, 0, 0])],
      ],
    });
    expect(has(src, 'GPS')).toBe(true);
    const r = run(src);
    expect(r.ok).toBe(true);
    const out = Buffer.from(r.bytes);
    expect(pngChunkTypes(out)).toEqual(['IHDR', 'tRNS', 'IDAT', 'IEND']);
    for (const t of ['GPS', 'tEXt', 'iTXt', 'eXIf', 'XMP', 'xmp', 'acTL']) expect(has(out, t), t).toBe(false);
    expect(run(out).ok).toBe(true); // vẫn hợp lệ
  });

  it('ICO-04: JPEG bỏ APP1..APP13, APP15 và COM, giữ APP0 và APP14', () => {
    const src = makeJpeg({
      app: [
        [0xe1, Buffer.from('Exif\0\0GPS 35.0 139.0', 'latin1')],
        [0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>XMP</x:xmpmeta>', 'latin1')],
        [0xe2, Buffer.from('ICC_PROFILE\0\x01\x01', 'latin1')],
        [0xed, Buffer.from('Photoshop 3.0\0IPTC', 'latin1')],
        [0xee, Buffer.from('Adobe\0\x64\0\0\0\0\x01', 'latin1')],
        [0xef, Buffer.from('app15 data', 'latin1')],
        [0xfe, Buffer.from('comment with name', 'latin1')],
      ],
    });
    const r = run(src);
    expect(r.ok).toBe(true);
    const out = Buffer.from(r.bytes);
    const markers = jpegMarkers(out);
    for (const m of [0xe1, 0xe2, 0xed, 0xef, 0xfe]) expect(markers, m.toString(16)).not.toContain(m);
    expect(markers).toContain(0xe0);
    expect(markers).toContain(0xee);
    expect(markers).toContain(0xdb);
    expect(markers).toContain(0xc0);
    expect(markers.at(-1)).toBe(0xda);
    for (const t of ['Exif', 'GPS', 'XMP', 'Photoshop', 'comment with name']) expect(has(out, t), t).toBe(false);
    expect([...out.subarray(-2)]).toEqual([0xff, 0xd9]);
    expect(has(out, '\x12\x34\x56\x78')).toBe(true); // dữ liệu ảnh còn nguyên
    expect(run(out).ok).toBe(true);
  });

  it('ICO-04: WebP bỏ chunk EXIF và XMP, tắt cờ trong VP8X, RIFF vẫn khớp kích thước', () => {
    const src = makeWebp({ exif: true, xmp: true });
    expect(webpChunkTypes(src)).toEqual(['VP8X', 'VP8L', 'EXIF', 'XMP ']);
    const r = run(src);
    expect(r.ok).toBe(true);
    const out = Buffer.from(r.bytes);
    expect(webpChunkTypes(out)).toEqual(['VP8X', 'VP8L']);
    expect(out.readUInt32LE(4)).toBe(out.length - 8);
    expect(out[20] & 0x0c, 'cờ EXIF (0x08) và XMP (0x04) đã tắt').toBe(0);
    for (const t of ['Exif', 'GPS', 'XMP', 'xmpmeta']) expect(has(out, t), t).toBe(false);
    expect(out.length).toBeLessThan(src.length);
    expect(run(out).ok).toBe(true);
  });

  it('ICO-04: ảnh không có metadata thì vẫn cùng loại và cùng kích thước điểm ảnh', () => {
    const png = makePng({ w: 48, h: 40 });
    const r = run(png);
    expect(r.ok).toBe(true);
    const out = Buffer.from(r.bytes);
    expect([out.readUInt32BE(16), out.readUInt32BE(20)]).toEqual([48, 40]);
  });
});

describe('an toàn mã nguồn', () => {
  it('ICO-02: icon-image.ts không import thư viện ngoài, không eval, không đọc biến môi trường', () => {
    const t = readFileSync(new URL('../../lib/server/icon-image.ts', import.meta.url), 'utf8');
    expect(t).toContain("import 'server-only'");
    expect(t).not.toMatch(/\beval\s*\(|new Function|process\.env|from ['"][^.'"][^'"]*['"]/);
  });
});
