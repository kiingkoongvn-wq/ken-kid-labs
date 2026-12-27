// Web Audio giả cho test âm thanh (specs/am-thanh.md). Hàm phải tự đủ: e2e gửi nguyên hàm này vào trang.
export function fakeAudio({ state = 'running' } = {}) {
  const log = { made: 0, voices: [], starts: [], gains: [], unlock: () => {} };
  const param = (onSet) => ({ value: 1, setValueAtTime(v) { onSet?.(v); }, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = (extra = {}) => ({ connect: (to) => to, disconnect() {}, start: (at) => log.starts.push(at), stop() {}, ...extra });
  class Ctx {
    constructor() {
      log.made += 1;
      this.state = state;
      this.sampleRate = 8000;
      this.destination = node();
      this.now = 0;
    }
    // Mỗi lần đọc trôi 1 giây, để hai tiếng cùng tên liền nhau không bị coi là trùng.
    get currentTime() { return (this.now += 1); }
    resume() { return new Promise((ok) => { log.unlock = () => { this.state = 'running'; ok(); }; }); }
    createOscillator() { return node({ type: 'sine', frequency: param((v) => log.voices.push(v)) }); }
    createBiquadFilter() { return node({ type: 'lowpass', Q: param(), frequency: param((v) => log.voices.push(v)) }); }
    createBufferSource() { return node({ buffer: null, loop: false }); }
    createBuffer(_, n) { return { getChannelData: () => new Float32Array(n) }; }
    createDynamicsCompressor() { return node({ threshold: param(), ratio: param() }); }
    createGain() { const g = node({ gain: param() }); log.gains.push(g); return g; }
  }
  return { Ctx, log };
}
