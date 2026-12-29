#!/usr/bin/env node
// Kiểm trước khi mở PR và trước khi merge (specs/preflight.md, PFL-01..07).
// Chỉ đọc repo và kết quả git; không gọi mạng, không đọc khóa bí mật, không chạy migration.
//
//   npm run preflight                      so với origin/main (cả file chưa commit)
//   npm run preflight -- --base <nhánh>    so với nhánh khác
//   PR_BODY="..." npm run preflight        kiểm thêm mô tả PR (CI làm sẵn trong pr-checklist.yml)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MIG_DIR = 'supabase/migrations/';
const MIG_NAME = /^(\d{4})_[a-z0-9_]+\.sql$/;
const isMigration = (path) => path.startsWith(MIG_DIR) && path.endsWith('.sql');
const base = (path) => path.slice(path.lastIndexOf('/') + 1);
// Dòng đã tick trong mô tả PR: "- [x] ..." hoặc "* [X] ..."
const tickedLines = (body) => (body || '').split('\n').filter((l) => /^\s*[-*]\s*\[[xX]\]/.test(l));

// PFL-01: tên NNNN_ten.sql, không trùng số, liên tục từ 0001.
export function checkMigrationNames(names) {
  const errors = [];
  const nums = [];
  for (const n of names.filter((x) => x.endsWith('.sql'))) {
    const m = n.match(MIG_NAME);
    if (!m) errors.push(`Migration ${n} sai tên: phải là NNNN_ten_chu_thuong.sql`);
    else nums.push(Number(m[1]));
  }
  nums.sort((a, b) => a - b);
  for (let i = 0; i < nums.length; i++) if (nums[i] === nums[i + 1]) errors.push(`Migration trùng số ${String(nums[i]).padStart(4, '0')}`);
  const uniq = [...new Set(nums)];
  for (let want = 1, i = 0; i < uniq.length; want++) {
    if (uniq[i] === want) i++;
    else errors.push(`Migration thiếu ${String(want).padStart(4, '0')} (số phải liên tục)`);
  }
  return errors;
}

// PFL-02: migration đã có ở nhánh gốc là đã chạy trên Supabase: không sửa, xóa hay đổi tên.
export function checkMigrationChanges(changes) {
  const errors = [];
  const newMigrations = [];
  for (const c of changes) {
    const old = c.status === 'R' ? c.oldPath : c.path;
    if (c.status !== 'A' && isMigration(old)) {
      errors.push(`${old}: migration đã chạy trên Supabase không được sửa, xóa hay đổi tên. Thêm file migration mới thay vì sửa file cũ.`);
    }
    if ((c.status === 'A' || c.status === 'R') && isMigration(c.path)) {
      const m = base(c.path).match(MIG_NAME);
      if (m) newMigrations.push(m[1]);
    }
  }
  return { errors, newMigrations: newMigrations.sort() };
}

// PFL-03: mỗi migration mới cần một dòng đã tick "migration NNNN ... Supabase" trong mô tả PR.
export function checkPrBody(body, newMigrations) {
  const lines = tickedLines(body).filter((l) => /migration/i.test(l) && /supabase/i.test(l));
  return newMigrations
    .filter((n) => !lines.some((l) => new RegExp(`\\b${n}\\b`).test(l)))
    .map((n) => `Mô tả PR chưa có dòng đã tick "- [x] Đã chạy migration ${n} trên Supabase". Chạy migration trên Supabase TRƯỚC khi merge (Cloudflare deploy ngay khi merge), rồi tick dòng đó.`);
}

// PFL-04: .env.example và wrangler.jsonc bị test khóa cứng (EXP-42, PLT-02, STA-37).
const FROZEN = {
  '.env.example': 'EXP-42 và STA-37 khóa nội dung .env.example. Biến mới (kể cả cờ bật tắt tạm thời) đặt làm Cloudflare Secret và ghi vào README; muốn đổi thật thì sửa spec trước và hỏi chủ dự án.',
  'wrangler.jsonc': 'PLT-02 giữ vars rỗng và EXP-42 khóa hash của wrangler.jsonc. Biến và khóa đặt ở Cloudflare > Settings > Variables and Secrets (loại Secret); muốn đổi thật thì sửa spec trước và hỏi chủ dự án.',
};
export function checkFrozenConfig(changes, body) {
  const approved = tickedLines(body).filter((l) => /duyệt/i.test(l));
  return changes
    .filter((c) => FROZEN[c.path] || FROZEN[c.oldPath])
    .map((c) => (FROZEN[c.path] ? c.path : c.oldPath))
    .filter((f) => !approved.some((l) => l.includes(f)))
    .map((f) => `${f} bị đổi. ${FROZEN[f]}`);
}

// KHD-01..03: việc lớn phải có kế hoạch chủ dự án đã duyệt. Chỉ kiểm được là có ghi, không biết chắc đã duyệt thật.
export const needsPlan = (path) => /^((app|lib|components|worker|scripts|supabase|content|\.github|\.claude)\/|\.mcp\.json$|CLAUDE\.md$)/.test(path);
// Link tới trang trên claude.ai, hoặc một file có thật trong specs/ (không tính README và file mẫu).
export function planLink(text) {
  const t = String(text ?? '');
  if (/[\r\n]/.test(t)) return false;
  if (/(^|[^\w.-])claude\.ai\/[\w/-]{8,}/.test(t)) return true;
  const spec = t.match(/(?:^|[^\w-])(specs\/(?!README|_)[\w-]+\.md)/)?.[1];
  return Boolean(spec) && existsSync(fileURLToPath(new URL(`../${spec}`, import.meta.url)));
}
export const smallReason = (text) => !/[\r\n]/.test(String(text ?? '')) && String(text ?? '').replace(/[\s….*]+/g, ' ').trim().length >= 10;
export const planLine = (plan) => (plan?.duyet ? `Kế hoạch đã duyệt: ${plan.duyet}` : plan?.viecNho ? `Việc nhỏ: ${plan.viecNho}` : 'Kế hoạch đã duyệt: … (link), hoặc "Việc nhỏ: … (lý do)"');

// Dấu hiệu việc lớn đọc được từ diff. Sửa agent, skill có sẵn thì không tính: mỗi bài học đều có thể thêm một luật ở đó.
export function bigReasons(changes) {
  const dir = (p) => p.slice(0, p.lastIndexOf('/') + 1);
  // Chuyển file sang thư mục khác cũng là thêm trang hay phần chơi mới.
  const added = (re) => changes.some((c) => re.test(c.path) && (c.status === 'A' || (c.status === 'R' && dir(c.oldPath) !== dir(c.path))));
  const removed = (re) => changes.some((c) => (c.status === 'D' && re.test(c.path)) || (c.status === 'R' && re.test(c.oldPath)));
  const out = [];
  if (touches(changes, /^supabase\//)) out.push('đổi database');
  if (touches(changes, /^\.github\//)) out.push('đổi CI');
  if (touches(changes, /^(\.claude\/(hooks\/|settings\.json$)|\.mcp\.json$)/) || added(/^\.claude\//) || removed(/^\.claude\//)) out.push('đổi harness');
  if (added(/^app\//)) out.push('thêm trang hoặc API');
  if (added(/^(lib\/game|content)\//)) out.push('thêm phần chơi');
  return out;
}

export function checkPlan(changes, body, author) {
  if (author === 'dependabot[bot]') return [];
  if (!changes.some((c) => needsPlan(c.path) || (c.oldPath && needsPlan(c.oldPath)))) return [];
  const lines = tickedLines(String(body ?? '').normalize('NFC').replace(/<!--[\s\S]*?(-->|$)/g, ''));
  const after = (re) => lines.map((l) => l.match(re)?.[1].trim()).filter(Boolean);
  if (after(/kế hoạch đã duyệt[*\s]*:(.*)/i).some(planLink)) return [];
  const big = bigReasons(changes);
  if (!after(/việc nhỏ[*\s]*:(.*)/i).some(smallReason))
    return ['Mô tả PR thiếu dòng đã tick "- [x] Kế hoạch đã duyệt: <link>" (link trên claude.ai hoặc specs/….md có thật), hoặc "- [x] Việc nhỏ: <lý do>" khi chỉ sửa chữ, CSS hay lỗi đã rõ kết quả đúng (specs/ke-hoach.md).'];
  return big.length ? [`PR ghi là việc nhỏ nhưng ${big.join(', ')}: cần dòng đã tick "- [x] Kế hoạch đã duyệt: <link>".`] : [];
}

// PFL-18: kết quả của từng agent bắt buộc nằm trong mô tả PR, dạng "`tên-agent`: ĐẠT".
// Dòng nào bắt đầu bằng tên agent (sau gạch đầu dòng, số thứ tự hay ô tick) và có dấu hai chấm là một kết quả; mọi kết quả phải ĐẠT.
// Chữ ĐẠT đứng một mình hoặc kèm ghi chú trong ngoặc. GitHub trên web lưu xuống dòng kiểu \r\n.
export function checkReviews(body, required, changes = []) {
  const lines = String(body ?? '').normalize('NFC').replace(/<!--[\s\S]*?(-->|$)/g, '').replaceAll('**', '').split(/\r?\n/);
  const passed = (agent, said) =>
    /^(✅\s*)?ĐẠT[.\s]*(\([^()]*\)[.\s]*)?$/iu.test(said) ||
    (agent === 'security-reviewer' && !touches(changes, KID_DATA) && !touches(changes, /^(scripts\/|lib\/security-headers\.ts$)/) && smallReason(said.match(/^không cần\s*:(.*)/iu)?.[1]));
  return required.flatMap((agent) => {
    const said = lines.map((l) => l.match(new RegExp(`^\\s*(?:(?:[-*+]|\\d+[.)])\\s+)?(?:\\[[ xX]\\]\\s*)?\`?${agent}\`?(?![\\w-])([^:]*:.*)$`, 'u'))?.[1]).filter((x) => x !== undefined);
    if (said.length && said.every((x) => /^\s*(\((?![^)]*(chưa|không))[^()]*\))?\s*:/iu.test(x) && passed(agent, x.slice(x.indexOf(':') + 1).trim()))) return [];
    return [`Mô tả PR thiếu kết quả của \`${agent}\`: chạy agent rồi ghi "- \`${agent}\`: ĐẠT", ghi chú thì để trong ngoặc. CHƯA ĐẠT thì sửa và cho soát lại.`];
  });
}

const touches = (changes, re) => changes.some((c) => re.test(c.path) || (c.oldPath && re.test(c.oldPath)));
// Dữ liệu của trẻ: nơi lưu, nơi nhận (route, IP ở worker) và nơi gửi.
const KID_DATA = /^(supabase\/|lib\/server\/|worker\/|app\/(api|admin|bo-me)\/|components\/(api|saveSync)\.ts$)/;
const CODE = /^(app|lib|components|worker|scripts)\//;

// APT-06: agent phá thử nên chạy (skill pha-thu). Chỉ nhắc: agent này đánh vào sân tập, tốn thời gian, không phải review bắt buộc.
export function attackHints(changes) {
  const list = [];
  if (touches(changes, /^(supabase\/|worker\/|app\/(api|admin|bo-me)\/|lib\/server\/)/)) list.push('pha-bao-mat');
  if (changes.some((c) => c.status === 'A' && /^app\/(?!api|admin|bo-me).*page\.tsx$/.test(c.path))) list.push('pha-tro-choi');
  if (touches(changes, /^(supabase\/|lib\/server\/(progress|save|stickers|spelling)\.ts$|components\/(api|saveSync)\.ts$)/)) list.push('pha-du-lieu');
  return list;
}

// PFL-05: các bẫy đã gặp, chỉ cảnh báo.
export function collectWarnings(changes) {
  const w = [];
  if (changes.some((c) => c.status === 'A' && isMigration(c.path))) {
    w.push('Thêm migration: STA-37 (tests/it/progress-stats.test.js) giữ danh sách migration cố định và EXP-42 kiểm hash cấu hình. Sửa spec (ghi "Sửa 12/2026, xem ...") rồi mới sửa test.');
  }
  if (touches(changes, /^specs\//) && !touches(changes, /^tests\//)) w.push('Đổi specs/ mà không đổi tests/: mỗi tiêu chí mới cần test mang mã của nó (spec-coverage).');
  if (touches(changes, /^(app|lib|components|worker)\//) && !touches(changes, /^specs\//)) w.push('Đổi code mà không đổi specs/: quy trình là spec → test đỏ → code (chỉ bỏ qua khi sửa chữ/CSS).');
  return w;
}

// PFL-06: agent review bắt buộc theo bảng trong CLAUDE.md.
export function requiredReviews(changes) {
  const set = new Set();
  const paths = changes.flatMap((c) => [c.path, c.oldPath].filter(Boolean));
  for (const p of paths) {
    if (CODE.test(p)) set.add('security-reviewer');
    if (/^(supabase\/|\.github\/|\.claude\/|wrangler\.jsonc$|\.env\.example$|[\w.-]+\.config\.\w+$|tsconfig\.json$|scripts\/preflight\.mjs$|\.mcp\.json$|\.gitleaks\.toml$|\.gitignore$|\.npmrc$|CLAUDE\.md$|docs\/checklist-bao-mat\.md$)/.test(p)) set.add('secrets-and-config-auditor');
    if (/^package(-lock)?\.json$/.test(p)) set.add('dependency-auditor');
    if (KID_DATA.test(p)) set.add('security-reviewer').add('secrets-and-config-auditor');
  }
  // File mới ở gốc repo (cấu hình mới)
  if (changes.some((c) => c.status === 'A' && !c.path.includes('/') && !/^package(-lock)?\.json$/.test(c.path) && !/\.md$/.test(c.path))) set.add('secrets-and-config-auditor');
  return ['security-reviewer', 'secrets-and-config-auditor', 'dependency-auditor'].filter((a) => set.has(a));
}

// PFL-15: agent soát nội dung và giao diện (không phải review bảo mật).
export function contentReviews(changes) {
  const out = [];
  if (touches(changes, /^(content|lib\/game)\//)) out.push('content-checker');
  if (touches(changes, /^(components|app\/(?!api\/))/)) out.push('ui-reviewer');
  return out;
}

// PFL-15: đổi hành vi hay nội dung thì `reviewer` đối chiếu spec, test, code trước.
const behaviourReview = (changes) => (touches(changes, /^(app|lib|components|worker|scripts|supabase|content)\//) ? ['reviewer'] : []);

export function parseNameStatus(text) {
  return text
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [st, a, b] = line.split('\t');
      const status = st[0];
      if (status === 'R') return { status: 'R', oldPath: a, path: b };
      // Bản sao (copy): file cũ vẫn còn nguyên, chỉ tính là file mới.
      if (status === 'C') return { status: 'A', path: b };
      return { status, path: a };
    });
}

export function preflight({ migrationFiles, changes, prBody, prAuthor }) {
  const mig = checkMigrationChanges(changes);
  const errors = [...checkMigrationNames(migrationFiles), ...mig.errors, ...checkFrozenConfig(changes, prBody)];
  const warnings = collectWarnings(changes);
  if (mig.newMigrations.length) {
    warnings.unshift(`Migration mới ${mig.newMigrations.join(', ')}: phải chạy trên Supabase TRƯỚC khi merge, vì Cloudflare deploy ngay khi merge. Chỉ chạy khi chủ dự án đồng ý.`);
    if (prBody !== undefined) errors.push(...checkPrBody(prBody, mig.newMigrations));
  }
  const attack = attackHints(changes);
  if (attack.length) warnings.push(`Nên cho phá thử trên sân tập trước khi merge (skill pha-thu): ${attack.join(', ')}.`);
  const reviews = [...behaviourReview(changes), ...requiredReviews(changes), ...contentReviews(changes)];
  if (prBody !== undefined) errors.push(...checkPlan(changes, prBody, prAuthor));
  // Dependabot tự viết mô tả PR của nó; kết quả agent ghi ở bình luận.
  if (prBody !== undefined && prAuthor !== 'dependabot[bot]') errors.push(...checkReviews(prBody, reviews, changes));
  return { errors, warnings, reviews, newMigrations: mig.newMigrations };
}

// ---------- dòng lệnh ----------
// quotePath=false: tên file có dấu không bị bọc ngoặc kép làm trượt các mẫu ở trên.
const git = (args) => execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

export function changedFiles(baseRef) {
  // Chỉ dùng cho test: danh sách thay đổi giả, không gọi git.
  // Trên CI luôn đọc git thật, không nhận danh sách giả.
  if (process.env.PREFLIGHT_FAKE_CHANGES && process.env.CI !== 'true') return JSON.parse(process.env.PREFLIGHT_FAKE_CHANGES);
  const mergeBase = git(['merge-base', baseRef, 'HEAD']).trim();
  // So cây làm việc (cả file chưa commit) với điểm tách nhánh.
  const changes = parseNameStatus(git(['diff', '--name-status', '-M', mergeBase]));
  for (const f of git(['ls-files', '--others', '--exclude-standard']).split('\n').filter(Boolean)) changes.push({ status: 'A', path: f });
  return changes;
}

function main(argv) {
  const i = argv.indexOf('--base');
  const baseRef = i >= 0 ? argv[i + 1] : 'origin/main';
  const changes = changedFiles(baseRef);
  const migrationFiles = existsSync(MIG_DIR) ? readdirSync(MIG_DIR) : [];
  const j = argv.indexOf('--pr-body-file');
  const prBody = j >= 0 ? readFileSync(argv[j + 1], 'utf8') : process.env.PR_BODY;
  const r = preflight({ migrationFiles, changes, prBody, prAuthor: process.env.PR_AUTHOR });

  console.log(`Preflight so với ${baseRef}: ${changes.length} file đổi.`);
  console.log(`Agent review bắt buộc: ${r.reviews.length ? r.reviews.join(', ') : 'không (chỉ chữ/tài liệu; CI bảo mật vẫn phải xanh)'}`);
  for (const w of r.warnings) console.log(`Cảnh báo: ${w}`);
  for (const e of r.errors) console.error(`Lỗi: ${e}`);
  if (r.errors.length) {
    console.error(`Preflight CHƯA ĐẠT: ${r.errors.length} lỗi.`);
    return 1;
  }
  console.log('Preflight ĐẠT.');
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2));
