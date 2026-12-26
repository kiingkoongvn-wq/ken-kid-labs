// MTH-12..18: 文字の式 và 比例と反比例 (giai đoạn 2).
//
// Hợp đồng cho implementer (mở rộng module hiện có, không thêm file mới):
//   lib/game/templates.ts
//     TEMPLATES thêm 'expr.simplify', 'expr.distribute', 'expr.subst', 'prop.direct', 'prop.inverse'.
//     makeProblem / generate:
//       expr.simplify   params { a, b, c, d }   ax + b + cx + d   → kind 'linear', solution { coef: a + c, constant: b + d }
//       expr.distribute params { a, b, c }      a(bx + c)         → kind 'linear', solution { coef: a·b, constant: a·c }
//       expr.subst      params { a, b, n, form } form 1: ax + b, 2: ax² + b, 3: a − bx; x = n → kind 'value', answer
//       prop.direct     params { p, q, r }      y = ax, y = p khi x = q, hỏi y khi x = r → kind 'value', answer (p / q)·r
//       prop.inverse    params { p, q, r }      y = a/x, y = p khi x = q, hỏi y khi x = r → kind 'value', answer p·q / r
//   lib/game/answer.ts
//     checkLinear(problem, coefInput, constInput) => Check   mỗi ô chỉ nhận số nguyên (có − hoặc -), không nhận phân số.
//     linearAnswer(coefInput, constInput) => '<ô 1>x+<ô 2>'   chuỗi ghi vào `answer` (step null).
//     ERROR_CODES thêm 'combine_like', 'subst_sign', 'prop_mixup' (kèm ERROR_MESSAGES).
//   lib/game/plan.ts: LESSON_ORDER đủ 14 mẫu theo MTH-17.
import { describe, it, expect } from 'vitest';
import { TEMPLATES, generate, makeProblem } from '../../lib/game/templates.ts';
import * as answer from '../../lib/game/answer.ts';
import { planSession, LESSON_ORDER } from '../../lib/game/plan.ts';

const { checkValue, ERROR_CODES, ERROR_MESSAGES } = answer;
const NEW = ['expr.simplify', 'expr.distribute', 'expr.subst', 'prop.direct', 'prop.inverse'];
const LINEAR = ['expr.simplify', 'expr.distribute'];
const SEEDS = Array.from({ length: 500 }, (_, i) => i * 7919 + 13);
const LIMIT = { 1: 9, 2: 20, 3: 50 };
const M = '−';
const norm = (s) => s.replace(/\s+/g, '').replace(/[-–]/g, M);
const fmt = (n) => (n < 0 ? `${M}${-n}` : `${n}`);
const lin = (k) => (k === 1 ? 'x' : k === -1 ? `${M}x` : `${fmt(k)}x`);
const linText = (k, c) => (c === 0 ? lin(k) : `${lin(k)}${c < 0 ? M : '+'}${Math.abs(c)}`);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Mẫu mới phải có trong TEMPLATES trước khi sinh đề (thiếu thì báo rõ, không ném lỗi khó hiểu).
const requireNew = () => expect([...TEMPLATES]).toEqual(expect.arrayContaining(NEW));
// Tính lại đáp số từ params, độc lập với code sản phẩm.
function expected(t, p) {
  const { a, b, c, d, n, form, p: P, q, r } = p;
  switch (t) {
    case 'expr.simplify': return { coef: a + c, constant: b + d };
    case 'expr.distribute': return { coef: a * b, constant: a * c };
    case 'expr.subst': return form === 1 ? a * n + b : form === 2 ? a * n * n + b : a - b * n;
    case 'prop.direct': return (P / q) * r;
    case 'prop.inverse': return (P * q) / r;
  }
}

describe('mẫu đề giai đoạn 2', () => {
  it('MTH-12: có thêm 5 mẫu đề 文字の式 và 比例と反比例', () => {
    requireNew();
    expect(TEMPLATES.filter((t) => !/^g[1-6]_/.test(t))).toHaveLength(21); // Sửa 12/2026 (LVL-05): không kể dạng tiểu học. // Sửa 12/2026 (SQR-01, CHU-01, MHA-12): 14 mẫu 中1 + 3 mẫu 平方根 + 2 mẫu 中2 + 2 mẫu mùa 2
  });

  it('MTH-12: cùng mẫu, tầng, seed thì cùng đề; seed khác thì thường khác', () => {
    requireNew();
    for (const t of NEW) {
      expect(generate(t, 2, 42)).toEqual(generate(t, 2, 42));
      expect(new Set(SEEDS.slice(0, 30).map((s) => generate(t, 2, s).prompt)).size, t).toBeGreaterThan(5);
    }
  });

  it('MTH-12: 500 seed mỗi mẫu mỗi tầng: đáp số nguyên đúng với params, điều kiện của từng mẫu', () => {
    requireNew();
    for (const t of NEW) {
      for (const tier of [1, 2, 3]) {
        const ns = [];
        for (const s of SEEDS) {
          const pr = generate(t, tier, s);
          const k = `${t} tầng ${tier} seed ${s}`;
          const { a, b, c, d, n, p, q, r } = pr.params;
          expect(pr.template, k).toBe(t);
          if (LINEAR.includes(t)) {
            expect(pr.kind, k).toBe('linear');
            expect(pr.solution, k).toEqual(expected(t, pr.params));
            expect(Number.isInteger(pr.solution.coef) && Number.isInteger(pr.solution.constant), k).toBe(true);
            expect(pr.solution.coef, k).not.toBe(0);
          } else {
            expect(pr.kind, k).toBe('value');
            expect(Number.isInteger(pr.answer), k).toBe(true);
            expect(pr.answer, k).toBe(expected(t, pr.params));
          }
          if (t === 'expr.simplify') {
            expect([a, b, c, d].every((v) => Number.isInteger(v) && v !== 0), k).toBe(true);
            expect(a + c, k).not.toBe(0);
          }
          if (t === 'expr.distribute') {
            expect([0, 1].includes(a), k).toBe(false);
            expect(b !== 0 && c !== 0, k).toBe(true);
          }
          if (t === 'expr.subst') {
            expect(n, k).not.toBe(0);
            ns.push(n);
          }
          if (t.startsWith('prop.')) {
            expect(q !== 0 && r !== 0 && r !== q, k).toBe(true);
            const coef = t === 'prop.direct' ? p / q : p * q;
            expect(Number.isInteger(coef) && coef !== 0, k).toBe(true);
            if (t === 'prop.inverse') expect(coef % r === 0 && coef % q === 0, k).toBe(true);
          }
        }
        if (t === 'expr.subst') {
          expect(ns.some((v) => v < 0), `tầng ${tier} có n âm`).toBe(true);
          expect(ns.some((v) => v > 0), `tầng ${tier} có n dương`).toBe(true);
        }
      }
    }
  });

  it('MTH-12: đề hiển thị không có "+ −", "− −" hay "1x"', () => {
    requireNew();
    const ugly = /\+\s*[−-]|[−-]\s*[−-]|(^|[^0-9])1x/;
    for (const t of NEW) for (const tier of [1, 2, 3]) for (const s of SEEDS) {
      const { prompt } = generate(t, tier, s);
      expect(prompt, `${t} ${tier} ${s}`).not.toMatch(ugly);
    }
    // Đề dựng từ hệ số ±1 và số âm vẫn viết gọn.
    expect(makeProblem('expr.simplify', { a: 1, b: -4, c: -3, d: -2 }).prompt).not.toMatch(ugly);
    expect(makeProblem('expr.distribute', { a: -1, b: 1, c: -5 }).prompt).not.toMatch(ugly);
  });

  it('MTH-13: mọi số trong đề mới không vượt giới hạn tầng 9 / 20 / 50', () => {
    requireNew();
    const keys = { 'expr.simplify': ['a', 'b', 'c', 'd'], 'expr.distribute': ['a', 'b', 'c'], 'expr.subst': ['a', 'b', 'n'], 'prop.direct': ['p', 'q', 'r'], 'prop.inverse': ['p', 'q', 'r'] };
    for (const t of NEW) for (const tier of [1, 2, 3]) {
      const max = Math.max(...SEEDS.map((s) => Math.max(...keys[t].map((k) => Math.abs(generate(t, tier, s).params[k])))));
      expect(max, `${t} tầng ${tier}`).toBeLessThanOrEqual(LIMIT[tier]);
    }
  });

  it('MTH-13: expr.subst tầng 1, 2 là ax + b; tầng 3 là ax² + b (|n| ≤ 12) hoặc a − bx', () => {
    requireNew();
    for (const tier of [1, 2]) for (const s of SEEDS) expect(generate('expr.subst', tier, s).params.form).toBe(1);
    const forms = new Set();
    for (const s of SEEDS) {
      const p = generate('expr.subst', 3, s);
      forms.add(p.params.form);
      expect([2, 3]).toContain(p.params.form);
      if (p.params.form === 2) {
        expect(Math.abs(p.params.n)).toBeLessThanOrEqual(12);
        expect(p.prompt).toContain('²');
      }
    }
    expect([...forms].sort()).toEqual([2, 3]);
  });
});

describe('khung trả lời linear', () => {
  const p = () => makeProblem('expr.simplify', { a: 3, b: 4, c: -5, d: 2 }); // 3x + 4 − 5x + 2 = −2x + 6

  it('MTH-14: expr.simplify và expr.distribute dùng linear; ba mẫu còn lại dùng ô một số', () => {
    requireNew();
    for (const t of NEW) expect(generate(t, 1, 5).kind, t).toBe(LINEAR.includes(t) ? 'linear' : 'value');
  });

  it('MTH-14: đúng khi cả hai ô bằng đáp số; sai một ô là sai; nhận − và -', () => {
    expect(typeof answer.checkLinear).toBe('function');
    expect(answer.checkLinear(p(), '-2', '6')).toEqual({ correct: true, error: null });
    expect(answer.checkLinear(p(), ' −2 ', '6').correct).toBe(true);
    expect(answer.checkLinear(p(), '-2', '7').correct).toBe(false);
    expect(answer.checkLinear(p(), '2', '6').correct).toBe(false);
    expect(answer.checkLinear(p(), '-2', '').correct).toBe(false);
  });

  it('MTH-14: chỉ nhận số nguyên (không nhận phân số); hằng số 0 phải nhập 0; hệ số ±1 nhập 1 / −1', () => {
    expect(typeof answer.checkLinear).toBe('function');
    expect(answer.checkLinear(p(), '-4/2', '6').correct).toBe(false);
    expect(answer.checkLinear(p(), '-2', '12/2').correct).toBe(false);
    expect(answer.checkLinear(p(), '-2', '<script>').correct).toBe(false);
    const zero = makeProblem('expr.simplify', { a: 2, b: 5, c: 3, d: -5 }); // 5x + 0
    expect(answer.checkLinear(zero, '5', '0').correct).toBe(true);
    expect(answer.checkLinear(zero, '5', '').correct).toBe(false);
    const one = makeProblem('expr.simplify', { a: 3, b: 2, c: -2, d: 5 }); // x + 7
    expect(answer.checkLinear(one, '1', '7').correct).toBe(true);
    const minus = makeProblem('expr.simplify', { a: 2, b: 1, c: -3, d: 4 }); // −x + 5
    expect(answer.checkLinear(minus, '−1', '5').correct).toBe(true);
    expect(answer.checkLinear(minus, '-1', '5').correct).toBe(true);
  });

  it('MTH-14: answer ghi dạng <ô 1>x+<ô 2>', () => {
    expect(typeof answer.linearAnswer).toBe('function');
    expect(answer.linearAnswer('-2', '6')).toBe('-2x+6');
    expect(answer.linearAnswer('5', '0')).toBe('5x+0');
    expect(answer.linearAnswer('123456789012', '-12345678901').length).toBeLessThanOrEqual(40);
  });
});

describe('chẩn đoán lỗi mẫu mới', () => {
  it('MTH-15: expr.simplify gộp hằng số với hạng tử chứa x → combine_like; sai dấu → other', () => {
    expect(typeof answer.checkLinear).toBe('function');
    const p = makeProblem('expr.simplify', { a: 3, b: 4, c: -5, d: 2 }); // đúng (−2, 6)
    for (const [k, c] of [[2, 2], [0, 4], [4, 0], [3, 1], [-5, 9]]) {
      expect(answer.checkLinear(p, String(k), String(c)), `${k}, ${c}`).toEqual({ correct: false, error: 'combine_like' });
    }
    expect(answer.checkLinear(p, '-2', '2').error).toBe('other'); // sai dấu khi trừ
    expect(answer.checkLinear(p, '7', '7').error).toBe('other');
  });

  it('MTH-15: expr.distribute chỉ nhân hạng tử đầu → distribute', () => {
    expect(typeof answer.checkLinear).toBe('function');
    const p = makeProblem('expr.distribute', { a: 3, b: 2, c: -4 }); // 6x − 12
    expect(answer.checkLinear(p, '6', '-12').correct).toBe(true);
    expect(answer.checkLinear(p, '6', '-4').error).toBe('distribute');
    expect(answer.checkLinear(p, '5', '-12').error).toBe('other');
  });

  it('MTH-15: expr.subst với n âm quên dấu → subst_sign; n dương thì không', () => {
    requireNew();
    const f1 = makeProblem('expr.subst', { a: 3, b: 2, n: -4, form: 1 }); // −10
    expect(checkValue(f1, '-10').correct).toBe(true);
    expect(checkValue(f1, '14').error).toBe('subst_sign');
    const f2 = makeProblem('expr.subst', { a: 2, b: 1, n: -3, form: 2 }); // 19
    expect(checkValue(f2, '19').correct).toBe(true);
    expect(checkValue(f2, '-17').error).toBe('subst_sign'); // −a·n² + b
    const f3 = makeProblem('expr.subst', { a: 5, b: 2, n: -3, form: 3 }); // 11
    expect(checkValue(f3, '11').correct).toBe(true);
    expect(checkValue(f3, '-1').error).toBe('subst_sign');
    const pos = makeProblem('expr.subst', { a: 3, b: 2, n: 4, form: 1 }); // 14
    expect(checkValue(pos, '-10').error).toBe('other');
  });

  it('MTH-15: dùng nhầm quan hệ 比例 / 反比例 → prop_mixup', () => {
    requireNew();
    const d = makeProblem('prop.direct', { p: 6, q: 2, r: 3 }); // a = 3, y = 9
    expect(checkValue(d, '9').correct).toBe(true);
    expect(checkValue(d, '4').error).toBe('prop_mixup');
    const inv = makeProblem('prop.inverse', { p: 6, q: 2, r: 3 }); // a = 12, y = 4
    expect(checkValue(inv, '4').correct).toBe(true);
    expect(checkValue(inv, '9').error).toBe('prop_mixup');
    expect(checkValue(inv, '5').error).toBe('other');
  });

  it('MTH-15: đáp án đúng không bao giờ bị gán mã lỗi (500 seed mỗi mẫu mỗi tầng)', () => {
    requireNew();
    expect(typeof answer.checkLinear).toBe('function');
    for (const t of NEW) for (const tier of [1, 2, 3]) for (const s of SEEDS) {
      const pr = generate(t, tier, s);
      const res = LINEAR.includes(t) ? answer.checkLinear(pr, String(pr.solution.coef), String(pr.solution.constant)) : checkValue(pr, String(pr.answer));
      expect(res, `${t} ${tier} ${s}`).toEqual({ correct: true, error: null });
    }
  });

  it('MTH-16: mã lỗi mới có tiếng Anh và đúng thuật ngữ Nhật; distribute giữ lời cũ', () => {
    expect(ERROR_CODES).toEqual(expect.arrayContaining(['combine_like', 'subst_sign', 'prop_mixup', 'distribute']));
    for (const code of ['combine_like', 'subst_sign', 'prop_mixup']) expect(ERROR_MESSAGES[code]?.en, code).toMatch(/\w{3,}/);
    expect(ERROR_MESSAGES.combine_like.ja).toContain('同類項をまとめる');
    expect(ERROR_MESSAGES.subst_sign.ja).toContain('負の数を代入するときはかっこをつける');
    expect(ERROR_MESSAGES.prop_mixup.ja).toContain('比例と反比例を区別する');
    expect(ERROR_MESSAGES.distribute).toEqual({ en: 'Multiply every term inside the brackets.', ja: '分配法則：かっこの中のすべての項にかける' });
  });
});

describe('thứ tự bài học và 例題', () => {
  const ORDER = ['neg.add', 'neg.sub', 'neg.mul', 'neg.div', 'neg.order', 'neg.pow', 'expr.simplify', 'expr.distribute', 'expr.subst', 'eq.basic', 'eq.both', 'eq.paren', 'prop.direct', 'prop.inverse'];

  it('MTH-17: thứ tự bài học theo sách giáo khoa 中1', () => {
    // Sửa 12/2026 (SQR-05, CHU-05): 14 dạng 中1 giữ nguyên thứ tự, 3 dạng 平方根 và 2 dạng 中2 nối thêm ở cuối.
    expect(LESSON_ORDER.slice(0, 14)).toEqual(ORDER);
    expect(LESSON_ORDER).toHaveLength(21); // Sửa 12/2026 (MHA-12)
  });

  it('MTH-17: dạng mới chỉ đưa vào sau khi các dạng đứng trước đã học', () => {
    for (let k = 0; k < ORDER.length; k++) {
      // Sửa 12/2026 (MDO-03, CHU-05): các dạng ưu tiên (平方根, 中2) lên trước, nên coi như đã học để kiểm thứ tự 中1.
      const items = planSession({ due: [], learned: ['sqrt.basic', 'sqrt.calc', 'sqrt.mix', 'expr.xy', 'func.linear', 'neg.mix', 'sqrt.simplify', ...ORDER.slice(0, k)], tiers: {}, seed: 3 });
      expect(items[0], `đã học ${k} dạng`).toMatchObject({ type: 'example', template: ORDER[k] });
    }
  });

  it('MTH-18: 例題 của mẫu mới có ít nhất 2 bước, dòng cuối là đáp số đúng', () => {
    requireNew();
    for (const t of NEW) for (const tier of [1, 2, 3]) for (const s of SEEDS.slice(0, 100)) {
      const pr = generate(t, tier, s);
      const k = `${t} ${tier} ${s}: ${pr.steps.join(' | ')}`;
      expect(pr.steps.length, k).toBeGreaterThanOrEqual(2);
      const last = norm(pr.steps.at(-1));
      const end = LINEAR.includes(t) ? linText(pr.solution.coef, pr.solution.constant) : fmt(pr.answer);
      expect(last, k).toMatch(new RegExp(`(^|=)${esc(end)}$`));
    }
  });

  it('MTH-18: cách trình bày từng mẫu: nhân từng hạng tử, thay (n) có ngoặc, tìm a rồi tính y', () => {
    requireNew();
    const dist = makeProblem('expr.distribute', { a: 3, b: 2, c: -4 });
    expect(dist.steps.join('\n')).toContain('×');
    const subst = makeProblem('expr.subst', { a: 3, b: 2, n: -4, form: 1 });
    expect(norm(subst.steps.join('\n'))).toContain(`(${M}4)`);
    const direct = makeProblem('prop.direct', { p: 6, q: 2, r: 3 });
    const ds = direct.steps.map(norm);
    const i1 = ds.findIndex((s) => s.includes('÷') && s.includes('3'));
    expect(i1, 'a = p ÷ q').toBeGreaterThanOrEqual(0);
    expect(ds.slice(i1 + 1).some((s) => s.includes('×')), 'y = a × r').toBe(true);
    const inverse = makeProblem('prop.inverse', { p: 6, q: 2, r: 3 });
    const is = inverse.steps.map(norm);
    const j1 = is.findIndex((s) => s.includes('×') && s.includes('12'));
    expect(j1, 'a = p × q').toBeGreaterThanOrEqual(0);
    expect(is.slice(j1 + 1).some((s) => s.includes('÷')), 'y = a ÷ r').toBe(true);
  });
});
