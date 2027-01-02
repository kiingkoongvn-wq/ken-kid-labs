#!/usr/bin/env node
// Hook PreToolUse (specs/agent-pha.md, APT-02..04): agent phá thử (tên bắt đầu bằng "pha-") chỉ được đánh vào sân tập trong máy này.
// Phiên chính và agent khác: im lặng. Chỉ đọc stdin và file script nêu trong lệnh; không ghi file, không gọi mạng.
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const TOOLS = ['Read', 'Grep', 'Glob', 'Bash', 'SubagentHandback'];
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
const SECRETS = /(^|[\s/'"=])\.(env(?!\w)|en?[*?]|dev\.vars|dev?[*?])/;

// Lý do chặn một đoạn lệnh hay một file script, null nếu được. Tên miền dành riêng (.example, .test, .invalid) không có thật: dùng để giả Origin.
export function whyBlocked(text) {
  for (const [, host] of text.matchAll(/(?:https?|wss?|postgres(?:ql)?):\/\/(?:[^\s/'"`@]*@)?(\[[^\]]*\]|[^\s/:'"`?#)\\]+)/gi))
    if (!LOCAL.test(host) && !/^\$\{?/.test(host) && !/\.(example|test|invalid)$/i.test(host)) return `địa chỉ ngoài máy này: ${host}`;
  if (/\bkids-lab\.(?!example)[a-z]|workers\.dev|supabase\.(co|com|in)\b/i.test(text)) return 'tên miền thật';
  if (SECRETS.test(text)) return 'file chứa khóa';
  if (/\$\{?(GH|GITHUB|AWS|ANTHROPIC|CLAUDE|SUPABASE|CLOUDFLARE)_\w+/.test(text)) return 'khóa của phiên chính';
  if (/\/proc\/[^\s/]+\/environ|\.netrc|\.git-credentials|(^|[\s/~])\.(aws|ssh)\//.test(text)) return 'khóa của phiên chính';
  return null;
}

const MAX = 20_000; // lệnh dài hơn thì các mẫu bên dưới chạy quá giờ của hook
const words = (command) => command.split(/[\s;|&()<>]+/).map((w) => w.replace(/^['"]|['"]$/g, ''));
const WRAP = /^(sudo|npx|xargs|exec|time|nohup|timeout|nice|command|do|then|else|if|while|until|!|\{)$/;
const OUTSIDE = /^(gh|wrangler|cf|supabase|ssh|scp|sftp|rsync|psql|nc|ncat|telnet|claude)$/;
const GIT_READ = /^(log|diff|show|status|grep|ls-files|blame|rev-parse)$/;
// Nơi được ghi: /tmp, /dev/null, hay biến (script tự đặt).
const canWrite = (path) => !/^\$\{?(PWD|HOME|OLDPWD)\b/.test(path) && /^(\/tmp\/(?!.*\.\.)|\/dev\/(null|stdout|stderr)$|\$|&)/.test(path);
const localUrl = (w) => /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\])(:(\d+|\$\{?\w+\}?))?([/?#]|$)/.test(w) || w.startsWith('$');
const takesValue = (flag) => /^-[a-zA-Z]*[HdbcoXuAeFwmTD]$/.test(flag) || /^--(data[\w-]*|json|header|cookie(-jar)?|output|request|user(-agent)?|referer|form(-string)?|max-time|connect-timeout|retry|write-out|url-query)$/.test(flag);

// Một lệnh đơn, đã bỏ ngoặc kép.
function checkOne(line, inTmp) {
  const mayWrite = (p) => canWrite(p) || (inTmp && /^[\w.][\w./-]*$/.test(p) && !p.includes('..'));
  for (const [, to] of line.matchAll(/(?<![=<-])\d?>{1,2}\|?\s*([^\s>]*)/g)) if (!mayWrite(to)) return `ghi ra ngoài /tmp: ${to}`;
  const w = line.replace(/\d?>{1,2}\|?\s*\S*/g, ' ').trim().split(/\s+/).filter(Boolean);
  while (w.length && (/^\w+=/.test(w[0]) || WRAP.test(w[0]) || (w.wrapped && /^(-|\d+[smh]?$)/.test(w[0])) || (w[0] === 'env' && w.length > 1))) {
    w.wrapped = true;
    w.shift();
  }
  if (!w.length) return null;
  const name = w[0].split('/').pop();
  const args = w.slice(1);
  const plain = args.filter((x) => !x.startsWith('-'));
  if (OUTSIDE.test(name)) return 'lệnh gọi ra ngoài';
  if (/^(env|printenv)$/.test(name) || (/^(export|set|declare|typeset)$/.test(name) && !plain.length && !args.some((x) => /^-[euo]/.test(x)))) return 'khóa trong biến môi trường';
  if (name === 'git') {
    let i = 0;
    while (args[i]?.startsWith('-')) i += /^-[cC]$/.test(args[i]) ? 2 : 1;
    if (!GIT_READ.test(args[i] ?? '')) return 'lệnh git có ghi';
  }
  if (name === 'docker') {
    let i = 1;
    while (args[i]?.startsWith('-')) i += /^-[euw]$/.test(args[i]) ? 2 : 1;
    if (!/^(ps|logs)$/.test(args[0] ?? '') && !(args[0] === 'exec' && args[i]?.startsWith('kl-san-tap-'))) return 'docker ngoài sân tập';
  }
  if (name === 'curl' || name === 'wget') {
    if (args.some((x) => /^(-x|--proxy|--preproxy|--resolve|--connect-to|-K|--config|--next)/.test(x))) return 'curl đi vòng';
    const urls = args.filter((x, i) => !x.startsWith('-') && !takesValue(args[i - 1] ?? ''));
    const o = args.findIndex((x) => /^(-[a-zA-Z]*o|--output)$/.test(x));
    if (o >= 0 && !mayWrite(args[o + 1] ?? '')) return `ghi ra ngoài /tmp: ${args[o + 1]}`;
    if (!urls.length || !urls.every(localUrl)) return 'curl không nêu địa chỉ sân tập';
  }
  if (/^(rm|rmdir|mv|cp|ln|tee|touch|truncate|chmod|install|unlink)$/.test(name) || (name === 'sed' && args.some((x) => /^(-\w*i|--in-place)/.test(x)))) {
    const targets = /^(cp|ln|install)$/.test(name) ? plain.slice(-1) : name === 'sed' ? plain.slice(-1) : name === 'chmod' ? plain.slice(1) : plain;
    if (!targets.every((x) => mayWrite(x))) return 'sửa hay xóa file ngoài /tmp';
  }
  if (name === 'find' && args.some((x) => /^-(delete|exec|execdir|ok)$/.test(x)) && !mayWrite(plain[0] ?? '')) return 'sửa hay xóa file ngoài /tmp';
  if (/^(npm|pnpm|yarn)$/.test(name) && !/^(test|run|ls|view)$/.test(plain[0] ?? '')) return 'cài hay đăng thư viện';
  if (/^(pkill|killall)$/.test(name)) return 'tắt tiến trình theo tên';
  return null;
}

// Tách lệnh ghép rồi xét từng lệnh, vì lệnh đầu hợp lệ không được che cho lệnh sau.
function checkLine(command, tmp, depth = 0) {
  if (depth > 4) return 'lệnh lồng quá sâu';
  const inner = [];
  // Phần thân heredoc là dữ liệu, trừ khi đưa cho shell.
  let text = command.replace(/^(.*?)<<-?\s*(['"]?)(\w+)\2(.*)\n([\s\S]*?)\n\s*\3[ \t]*(?=\n|$)/gm, (_, head, _q, _n, rest, body) => {
    if (/(^|[\s;|&/])(ba|da|z)?sh\b/.test(head + rest)) inner.push(body);
    return `${head} ${rest}`;
  });
  text = text.replace(/\\\n/g, ' ').replace(/'([^']*)'|"((?:[^"\\]|\\[\s\S])*)"/g, (_, one, two, at, all) => {
    const body = one ?? two;
    if (/\b(ba|da|z)?sh\s+(-\w+\s+)*-\w*c\s*$|\beval\s*$/.test(all.slice(Math.max(0, at - 60), at))) inner.push(body.replace(/\\(["$`\\])/g, '$1'));
    else if (two !== undefined) for (const [, a, b] of two.matchAll(/\$\(([^()]*)\)|`([^`]*)`/g)) inner.push(a ?? b);
    return body.replace(/[\s;|&()<>`]/g, '_');
  });
  // Chỉ coi là đang ở /tmp trong các lệnh nối bằng && hay | ngay sau "cd /tmp/…": cd hỏng thì lệnh sau dấu ; vẫn chạy ở chỗ cũ.
  let base = tmp;
  let inTmp = tmp;
  for (const part of text.split(/(&&|\|\||[;|\n()`]|(?<![>&])&(?![>\d]))/)) {
    if (/^(\|\||[;\n()`&])$/.test(part)) inTmp = base;
    const cd = part.trim().match(/^(cd|pushd|popd)(?:\s+(\S+))?$/);
    if (cd) {
      const to = cd[2] ?? '';
      inTmp = !to.includes('..') && (to.startsWith('/tmp/') || (inTmp && /^\w/.test(to)));
      if (!inTmp) base = false;
    } else if (/(^|\s)(cd|pushd|popd)(\s|$)/.test(part)) inTmp = base = false; // cd viết kiểu khác: không biết đang ở đâu
    const why = /^(&&|\|\||[;|\n()`&])$/.test(part) ? null : checkOne(part, inTmp);
    if (why) return why;
  }
  for (const c of inner) {
    const why = checkLine(c, tmp, depth + 1);
    if (why) return why;
  }
  return null;
}

export function checkBash(command, cwd = process.cwd()) {
  if (command.length > MAX) return 'lệnh quá dài để kiểm, hãy viết ra file ở /tmp';
  const why = whyBlocked(command) ?? checkLine(command, /^\/tmp\//.test(cwd));
  if (why) return why;
  // Script viết ra /tmp rồi chạy: đọc cả nội dung.
  for (const w of words(command)) {
    if (!/\.(mjs|cjs|js|ts|sh|py|json|sql|txt)$/.test(w)) continue;
    const path = resolve(cwd, w);
    if (!/^\/tmp\//.test(path)) continue;
    let text;
    try {
      if (statSync(path).size > 2_000_000) return `script quá lớn để kiểm: ${w}`;
      text = readFileSync(path, 'utf8');
    } catch {
      continue; // chưa có trên đĩa
    }
    const bad = whyBlocked(text);
    if (bad) return `${w}: ${bad}`;
  }
  return null;
}

function check(input) {
  if (!TOOLS.includes(input.tool_name)) return `công cụ ${input.tool_name}`;
  const t = input.tool_input;
  if (!t || typeof t !== 'object') return 'dữ liệu lạ';
  if (input.tool_name === 'Bash') return typeof t.command === 'string' ? checkBash(t.command, input.cwd) : 'dữ liệu lạ';
  return whyBlocked(` ${t.file_path ?? ''} ${t.path ?? ''} ${t.glob ?? ''} ${input.tool_name === 'Glob' ? t.pattern ?? '' : ''}`);
}

function main() {
  let raw = '';
  let why;
  try {
    raw = readFileSync(0, 'utf8');
    const input = JSON.parse(raw);
    if (!String(input.agent_type ?? '').startsWith('pha-')) return;
    why = check(input);
  } catch (e) {
    // Không đọc được mà có dấu hiệu là agent phá thử thì chặn (APT-04).
    if (!/"agent_type"\s*:\s*"pha-/.test(raw)) return;
    why = `hook lỗi: ${e.message}`;
  }
  if (!why) return;
  process.stderr.write(`Agent phá thử chỉ được đánh vào sân tập trong máy này (${why}). Địa chỉ nằm trong .san-tap/. Không tìm đường vòng.`);
  process.exitCode = 2;
}
if (process.argv[2] === 'hook') main();
