// MTH-03..06: đọc câu trả lời, chấm từng bước, chẩn đoán lỗi và lời giải thích.
import { describe, it, expect } from 'vitest';
import { parseAnswer, checkValue, checkStep1, checkStep2, ERROR_CODES, ERROR_MESSAGES } from '../../lib/game/answer.ts';
import { makeProblem } from '../../lib/game/templates.ts';

describe('đọc câu trả lời', () => {
  it('MTH-03: số nguyên có dấu, khoảng trắng, dấu trừ kiểu Unicode', () => {
    expect(parseAnswer('12')).toEqual({ n: 12, d: 1 });
    expect(parseAnswer(' -7 ')).toEqual({ n: -7, d: 1 });
    expect(parseAnswer('−7')).toEqual({ n: -7, d: 1 });
    expect(parseAnswer('0')).toEqual({ n: 0, d: 1 });
  });

  it('MTH-03: phân số được rút gọn, dấu đặt ở tử', () => {
    expect(parseAnswer('6/8')).toEqual({ n: 3, d: 4 });
    expect(parseAnswer('3/-6')).toEqual({ n: -1, d: 2 });
    expect(parseAnswer('-4/2')).toEqual({ n: -2, d: 1 });
  });

  it('MTH-03: chuỗi không hợp lệ trả null', () => {
    for (const s of ['', '  ', 'abc', '1/0', '--3', '1.5', '3x', '1234567890123', '1/2/3']) expect(parseAnswer(s), s).toBeNull();
  });
});

describe('chấm bài 正負の数', () => {
  it('MTH-05: cộng trừ số âm sai dấu → sign', () => {
    const p = makeProblem('neg.add', { a: -5, b: 3 });
    expect(checkValue(p, '-2')).toEqual({ correct: true, error: null });
    expect(checkValue(p, '2').error).toBe('sign');
    expect(checkValue(p, '-8').error).toBe('sign');
    const q = makeProblem('neg.sub', { a: 4, b: -6 });
    expect(checkValue(q, '10').correct).toBe(true);
    expect(checkValue(q, '-2').error).toBe('sign');
  });

  it('MTH-05: nhân chia sai dấu → sign_rule', () => {
    expect(checkValue(makeProblem('neg.mul', { a: -4, b: -3 }), '-12').error).toBe('sign_rule');
    expect(checkValue(makeProblem('neg.div', { a: 12, b: -3 }), '4').error).toBe('sign_rule');
    expect(checkValue(makeProblem('neg.div', { a: 12, b: -3 }), '-4').correct).toBe(true);
  });

  it('MTH-05: tính từ trái sang phải → order_of_ops', () => {
    const p = makeProblem('neg.order', { a: 2, b: -3, c: 4 }); // 2 + (−3) × 4 = −10
    expect(checkValue(p, '-10').correct).toBe(true);
    expect(checkValue(p, '-4').error).toBe('order_of_ops');
  });

  it('MTH-05: nhầm (−a)² với −a² → pow_sign', () => {
    const paren = makeProblem('neg.pow', { a: 3, paren: 1 }); // (−3)² = 9
    expect(checkValue(paren, '9').correct).toBe(true);
    expect(checkValue(paren, '-9').error).toBe('pow_sign');
    const bare = makeProblem('neg.pow', { a: 3, paren: 0 }); // −3² = −9
    expect(checkValue(bare, '-9').correct).toBe(true);
    expect(checkValue(bare, '9').error).toBe('pow_sign');
  });

  it('MTH-05: sai khác kiểu → other; không đọc được → other', () => {
    const p = makeProblem('neg.mul', { a: -4, b: -3 });
    expect(checkValue(p, '7').error).toBe('other');
    expect(checkValue(p, 'abc')).toEqual({ correct: false, error: 'other' });
  });
});

describe('chấm phương trình từng bước', () => {
  const p = makeProblem('eq.both', { a: 3, b: -5, c: 1, d: 7 }); // 3x − 5 = x + 7 → 2x = 12 → x = 6

  it('MTH-04: bước 1 đúng khi tỉ lệ với dạng chuẩn, hệ số 0 là sai', () => {
    expect(checkStep1(p, '2', '12')).toEqual({ correct: true, error: null });
    expect(checkStep1(p, '-2', '-12').correct).toBe(true);
    expect(checkStep1(p, '4', '24').correct).toBe(true);
    expect(checkStep1(p, '0', '0').correct).toBe(false);
  });

  it('MTH-04: bước 2 chấm riêng', () => {
    expect(checkStep2(p, '6')).toEqual({ correct: true, error: null });
    expect(checkStep2(p, '-6').correct).toBe(false);
  });

  it('MTH-05: quên đổi dấu số hạng tự do → transpose_sign; hạng tử x → transpose_sign_x', () => {
    expect(checkStep1(p, '2', '2').error).toBe('transpose_sign'); // 7 − 5
    expect(checkStep1(p, '4', '12').error).toBe('transpose_sign_x'); // 3x + x
  });

  it('MTH-05: chỉ nhân vào số hạng đầu trong ngoặc → distribute', () => {
    const q = makeProblem('eq.paren', { a: 3, b: 2, c: 21 }); // 3(x + 2) = 21 → 3x = 15
    expect(checkStep1(q, '3', '15').correct).toBe(true);
    expect(checkStep1(q, '3', '19').error).toBe('distribute'); // 3x + 2 = 21
    expect(checkStep2(q, '5').correct).toBe(true);
  });

  it('MTH-05: nhân thay vì chia ở bước cuối → divide_wrong', () => {
    expect(checkStep2(p, '24').error).toBe('divide_wrong');
    const b = makeProblem('eq.basic', { a: 4, b: 3, c: 0, d: -9 }); // 4x + 3 = −9 → 4x = −12 → x = −3
    expect(checkStep1(b, '4', '-12').correct).toBe(true);
    expect(checkStep1(b, '4', '-6').error).toBe('transpose_sign');
    expect(checkStep2(b, '-48').error).toBe('divide_wrong');
  });
});

describe('lời giải thích lỗi', () => {
  it('MTH-06: mỗi mã lỗi có tiếng Anh và thuật ngữ tiếng Nhật', () => {
    expect(ERROR_CODES).toEqual(expect.arrayContaining(['sign', 'sign_rule', 'order_of_ops', 'pow_sign', 'transpose_sign', 'transpose_sign_x', 'distribute', 'divide_wrong', 'other']));
    for (const code of ERROR_CODES) {
      expect(ERROR_MESSAGES[code]?.en, code).toMatch(/\w{3,}/);
      expect(ERROR_MESSAGES[code]?.ja, code).toMatch(/[぀-ヿ一-龯]/);
    }
    expect(ERROR_MESSAGES.transpose_sign.ja).toContain('移項');
  });
});
