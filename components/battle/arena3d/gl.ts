// Bộ vẽ 3D nhỏ bằng WebGL2 cho Brain Battle (specs/battle.md, BTL-21): khối cơ bản, tô phẳng kiểu hoạt hình, viền mực.
// Tự viết để không thêm thư viện (CMP-31). Ma trận 4×4 xếp theo cột như WebGL.
export type V3 = [number, number, number];
export type M4 = number[];

// ---------- ma trận ----------
export const mul = (a: M4, b: M4): M4 => {
  const o = new Array<number>(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
};
export const chain = (...m: M4[]) => m.reduce(mul);
export const move = (x: number, y: number, z: number): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export const size = (x: number, y = x, z = x): M4 => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
export const rotX = (a: number): M4 => [1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1];
export const rotY = (a: number): M4 => [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1];
export const rotZ = (a: number): M4 => [Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const ID = move(0, 0, 0);
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const at = (m: M4, p: V3): V3 => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const turn = (m: M4, n: V3): V3 => norm([m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]]);

export function lookAt(eye: V3, to: V3): M4 {
  const z = norm(sub(eye, to));
  const x = norm(cross([0, 1, 0], z));
  const y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
}
// shift: dời khung hình theo NDC để chân chiến binh rơi đúng chỗ giao diện dành cho họ.
export function lens(fov: number, aspect: number, near: number, far: number, shift: number): M4 {
  const f = 1 / Math.tan(fov / 2);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, -shift, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
}

// ---------- khối ----------
export type Vert = { p: V3; n: V3 };
export type Soup = Vert[]; // ba đỉnh một tam giác

function tri(out: Soup, a: Vert, b: Vert, c: Vert) {
  const g = cross(sub(b.p, a.p), sub(c.p, a.p));
  if (Math.hypot(...g) < 1e-9) return;
  const n: V3 = [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]];
  if (dot(g, n) < 0) out.push(a, c, b);
  else out.push(a, b, c);
}
function grid(f: (u: number, v: number) => Vert, nu: number, nv: number): Soup {
  const out: Soup = [];
  const row = (j: number) => Array.from({ length: nu + 1 }, (_, i) => f((i % nu) / nu, j / nv));
  let low = row(0);
  for (let j = 1; j <= nv; j++) {
    const high = row(j);
    for (let i = 0; i < nu; i++) {
      tri(out, low[i], low[i + 1], high[i + 1]);
      tri(out, low[i], high[i + 1], high[i]);
    }
    low = high;
  }
  return out;
}
const dir = (u: number, v: number, off = 0): V3 => {
  const a = u * Math.PI * 2 + off;
  const b = (v - 0.5) * Math.PI;
  return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)];
};
export const ball = (x: number, y = x, z = x, seg = 18): Soup =>
  grid((u, v) => {
    const d = dir(u, v);
    return { p: [d[0] * x, d[1] * y, d[2] * z], n: norm([d[0] / x, d[1] / y, d[2] / z]) };
  }, seg, Math.max(4, Math.round(seg * 0.6)));
// Hộp bo góc: mặt cầu bán kính r kéo giãn ra tám góc.
export function box(w: number, h: number, d: number, r = 0.03, seg = 8): Soup {
  const out = grid((u, v) => {
    const n = dir(u, v, Math.PI / seg);
    const s = (k: number, half: number) => (n[k] < 0 ? -1 : 1) * Math.max(0, half - r) + n[k] * r;
    return { p: [s(0, w / 2), s(1, h / 2), s(2, d / 2)], n };
  }, seg, 5);
  // Lưới cầu kéo giãn để hở ô giữa mặt trên và mặt dưới.
  const [x, z] = [Math.max(0, w / 2 - r), Math.max(0, d / 2 - r)];
  for (const k of [-1, 1]) out.push(...quad([-x, (k * h) / 2, -z], [x, (k * h) / 2, -z], [x, (k * h) / 2, z], [-x, (k * h) / 2, z], [0, k, 0]));
  return out;
}
// Khối tròn xoay từ biên dạng [bán kính, độ cao], từ dưới lên.
export function lathe(profile: [number, number][], seg = 16, turnBy = 0): Soup {
  const out: Soup = [];
  for (let k = 0; k + 1 < profile.length; k++) {
    const [[r0, y0], [r1, y1]] = [profile[k], profile[k + 1]];
    for (let i = 0; i < seg; i++) {
      const v = (j: number, r: number, y: number): Vert => {
        const a = (j / seg) * Math.PI * 2 + turnBy;
        return { p: [Math.sin(a) * r, y, Math.cos(a) * r], n: norm([Math.sin(a) * (y1 - y0), r0 - r1, Math.cos(a) * (y1 - y0)]) };
      };
      tri(out, v(i, r0, y0), v(i + 1, r0, y0), v(i + 1, r1, y1));
      tri(out, v(i, r0, y0), v(i + 1, r1, y1), v(i, r1, y1));
    }
  }
  return out;
}
export const rod = (r0: number, r1: number, h: number, seg = 10): Soup => lathe([[0, 0], [r0, 0], [r1, h], [0, h]], seg);
// Tấm dày t giữa hai đường biên trong mặt phẳng XY (lưỡi kiếm, vệt chém, mái cong).
export function strip(a: [number, number][], b: [number, number][], t: number): Soup {
  const out: Soup = [];
  const quad = (p: V3, q: V3, r: V3, s: V3, n: V3) => {
    tri(out, { p, n }, { p: q, n }, { p: r, n });
    tri(out, { p, n }, { p: r, n }, { p: s, n });
  };
  const h = t / 2;
  const mid: V3 = [0, 0, 0];
  for (const [x, y] of [...a, ...b]) {
    mid[0] += x / (a.length + b.length);
    mid[1] += y / (a.length + b.length);
  }
  for (let i = 0; i + 1 < a.length; i++) {
    const [p, q, r, s] = [a[i], a[i + 1], b[i + 1], b[i]];
    for (const z of [h, -h]) quad([...p, z], [...q, z], [...r, z], [...s, z], [0, 0, Math.sign(z)]);
    for (const [m, n, o] of [[p, q, s], [s, r, p]]) {
      let e = norm([n[1] - m[1], m[0] - n[0], 0]);
      if (e[0] * (o[0] - m[0]) + e[1] * (o[1] - m[1]) > 0) e = [-e[0], -e[1], 0];
      quad([...m, h], [...n, h], [...n, -h], [...m, -h], e);
    }
  }
  for (const k of [0, a.length - 1]) {
    const e = norm([a[k][0] - mid[0], a[k][1] - mid[1], 0]);
    quad([...a[k], h], [...b[k], h], [...b[k], -h], [...a[k], -h], e);
  }
  return out;
}
// Bốn góc theo vòng, cùng một pháp tuyến.
export function quad(a: V3, b: V3, c: V3, d: V3, n: V3): Soup {
  const out: Soup = [];
  tri(out, { p: a, n }, { p: b, n }, { p: c, n });
  tri(out, { p: a, n }, { p: c, n }, { p: d, n });
  return out;
}
// Hình phẳng nằm trên đất, quạt quanh tâm.
export function patch(points: [number, number][], y: number): Soup {
  const n: V3 = [0, 1, 0];
  const c: V3 = [points.reduce((s, p) => s + p[0], 0) / points.length, y, points.reduce((s, p) => s + p[1], 0) / points.length];
  const out: Soup = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    tri(out, { p: c, n }, { p: [p[0], y, p[1]], n }, { p: [q[0], y, q[1]], n });
  });
  return out;
}
// Mặt cắt phẳng, đỉnh xô lệch: đá, núi.
export function rough(s: Soup, amount: number, seed: number): Soup {
  const bump = (p: V3): V3 => {
    const h = (k: number) => Math.sin(Math.round(p[0] * 97) * 12.9 + Math.round(p[1] * 89) * 78.2 + Math.round(p[2] * 83) * 37.7 + seed * 9.1 + k * 4.7) * amount;
    return [p[0] + h(1), p[1] + h(2), p[2] + h(3)];
  };
  const out: Soup = [];
  for (let i = 0; i < s.length; i += 3) {
    const [a, b, c] = [bump(s[i].p), bump(s[i + 1].p), bump(s[i + 2].p)];
    const n = norm(cross(sub(b, a), sub(c, a)));
    out.push({ p: a, n }, { p: b, n }, { p: c, n });
  }
  return out;
}

const rgb = (hex: string): V3 => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as V3;

// Gộp nhiều khối cùng một khớp thành một lưới, màu nằm ở đỉnh.
export class Geo {
  v: { p: V3; n: V3; c: V3; ink: boolean }[] = [];
  add(s: Soup, color: string, m: M4 = ID, ink = true) {
    const c = rgb(color);
    for (const { p, n } of s) this.v.push({ p: at(m, p), n: turn(m, n), c, ink });
    return this;
  }
  // Ghép một khối nhiều màu đã dựng xong vào đây.
  join(g: Geo, m: M4) {
    for (const v of g.v) this.v.push({ ...v, p: at(m, v.p), n: turn(m, v.n) });
    return this;
  }
  // Đổi màu từng đỉnh theo vị trí (đĩa sáng nhạt dần ra ngoài).
  shade(f: (p: V3) => number) {
    for (const v of this.v) v.c = v.c.map((x) => x * f(v.p)) as V3;
    return this;
  }
  pack(): Float32Array {
    // Viền mực đẩy đỉnh theo pháp tuyến trung bình của mọi mặt chạm đỉnh đó để góc không bị hở.
    const sum = new Map<string, V3>();
    const key = (p: V3) => p.map((x) => Math.round(x * 500)).join();
    for (const { p, n, ink } of this.v) {
      if (!ink) continue;
      const s = sum.get(key(p)) ?? [0, 0, 0];
      sum.set(key(p), [s[0] + n[0], s[1] + n[1], s[2] + n[2]]);
    }
    const f = new Float32Array(this.v.length * 12);
    this.v.forEach(({ p, n, c, ink }, i) => f.set([...p, ...n, ...(ink ? norm(sum.get(key(p)) as V3) : [0, 0, 0]), ...c], i * 12));
    return f;
  }
}

// ---------- WebGL ----------
const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aO; layout(location=3) in vec3 aC;
uniform mat4 uVP, uM; uniform float uInk;
out vec3 vN, vC; out float vD;
void main() {
  vec4 w = uM * vec4(aP, 1.0);
  if (uInk > 0.0) {
    if (dot(aO, aO) < 0.1) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    w.xyz += normalize(mat3(uM) * aO) * uInk;
  }
  vN = mat3(uM) * aN; vC = aC;
  gl_Position = uVP * w; vD = gl_Position.w;
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vN, vC; in float vD;
uniform vec3 uTint, uFog; uniform float uInk, uFlash, uAlpha, uFlat, uDim; uniform vec2 uFogAt;
out vec4 o;
void main() {
  vec3 c = vC * uTint;
  if (uInk > 0.0) c = vec3(0.10, 0.07, 0.14);
  else if (uFlat < 0.5) {
    vec3 n = normalize(vN);
    float d = dot(n, normalize(vec3(-0.45, 0.8, 0.62)));
    float lit = smoothstep(0.02, 0.06, d);
    c *= mix(vec3(0.62, 0.60, 0.78), vec3(1.0), lit);
    c += 0.07 * smoothstep(0.86, 0.88, d);
  }
  c = mix(c, uFog, smoothstep(uFogAt.x, uFogAt.y, vD) * (1.0 - uFlat) * 0.75);
  c = mix(c, c * vec3(0.42, 0.55, 0.58), uDim);
  o = vec4(mix(c, vec3(1.0), uFlash), uAlpha);
}`;

export type Mesh = { vao: WebGLVertexArrayObject; count: number };
export type Look = { tint?: V3; ink?: number; flash?: number; alpha?: number; flat?: boolean; dim?: number; mirror?: boolean; bothSides?: boolean; add?: boolean };

export class Painter {
  gl: WebGL2RenderingContext;
  private u: Record<string, WebGLUniformLocation | null> = {};
  constructor(canvas: HTMLCanvasElement, alpha = false) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha, stencil: true, premultipliedAlpha: false });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
      const s = gl.createShader(type) as WebGLShader;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('shader');
    gl.useProgram(prog);
    for (const n of ['uVP', 'uM', 'uInk', 'uTint', 'uFog', 'uFogAt', 'uFlash', 'uAlpha', 'uFlat', 'uDim']) this.u[n] = gl.getUniformLocation(prog, n);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  mesh(g: Geo | Float32Array): Mesh {
    const { gl } = this;
    const data = g instanceof Geo ? g.pack() : g;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 48, i * 12);
    }
    return { vao, count: data.length / 12 };
  }
  begin(vp: M4, sky: V3, fogAt: [number, number], clearAlpha = 1) {
    const { gl, u } = this;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(...sky, clearAlpha);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uFog, sky);
    gl.uniform2fv(u.uFogAt, fogAt);
  }
  draw(m: Mesh, at4: M4, k: Look = {}) {
    const { gl, u } = this;
    gl.bindVertexArray(m.vao);
    gl.uniformMatrix4fv(u.uM, false, at4);
    gl.uniform3fv(u.uTint, k.tint ?? [1, 1, 1]);
    gl.uniform1f(u.uFlash, k.flash ?? 0);
    gl.uniform1f(u.uAlpha, k.alpha ?? 1);
    gl.uniform1f(u.uFlat, k.flat ? 1 : 0);
    gl.uniform1f(u.uDim, k.dim ?? 0);
    gl.uniform1f(u.uInk, 0);
    gl.frontFace(k.mirror ? gl.CW : gl.CCW);
    const soft = (k.alpha ?? 1) < 1 || !!k.add;
    if (soft) gl.enable(gl.BLEND);
    if (k.add) {
      // Ánh sáng: cộng vào nền, không che vật đứng sau nó.
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
    }
    if (k.bothSides) gl.disable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLES, 0, m.count);
    if (k.bothSides) gl.enable(gl.CULL_FACE);
    if (k.add) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(true);
    }
    if (soft) gl.disable(gl.BLEND);
    if (k.ink && !soft) {
      gl.uniform1f(u.uInk, k.ink);
      gl.cullFace(gl.FRONT);
      gl.drawArrays(gl.TRIANGLES, 0, m.count);
      gl.cullFace(gl.BACK);
    }
  }
  // Bóng đổ: ép lưới xuống mặt đất theo hướng nắng; stencil để các phần chồng nhau không đậm gấp đôi.
  shadow(parts: [Mesh, M4][]) {
    const { gl } = this;
    const y = 0.035;
    const flat: M4 = [1, 0, 0, 0, 0.5, 0, -0.42, 0, 0, 0, 1, 0, 0, y, 0, 1];
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.EQUAL, 0, 255);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    for (const [m, at4] of parts) this.draw(m, mul(flat, at4), { tint: [0.02, 0.06, 0.08], alpha: 0.38, flat: true, bothSides: true });
    gl.disable(gl.STENCIL_TEST);
  }
  free() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
