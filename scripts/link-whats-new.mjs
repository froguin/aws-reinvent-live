#!/usr/bin/env node
// 키노트 요약의 "신규 발표" 줄을 whats-new.awskr.net의 같은 소식 카드와 이어, 각 줄 끝에 그 카드의
// 퍼머링크(https://whats-new.awskr.net/#a/<id>)를 붙인다. 결과는 요약 파일의 announcements[].wn(기사 id)에 쓴다.
//
//   node scripts/link-whats-new.mjs [--id=<키노트 id>] [--force]
//
// 1. 후보: whats-new articles.json 중 키노트 시작 96시간 전부터 36시간 뒤 사이에 올라온 소식.
// 2. Claude Opus가 발표마다 같은 출시를 알리는 카드를 고르고(없으면 null), Amazon Ergo가 고른 짝을 하나씩
//    다시 확인한다. 둘 다 맞다고 한 짝만 링크한다. 확실하지 않으면 링크하지 않는다.
// 3. 후보 목록이 지난번과 같으면(whatsNewHash) 다시 묻지 않는다. 소식이 늦게 올라오면 다음 실행에서 이어진다.
//
// 바뀐 요약 파일 경로를 한 줄에 하나씩 출력한다(예약 작업이 apply-sync 워크플로로 넘긴다).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const REGION = process.env.SUMMARY_REGION || "ap-northeast-2";
const PICKER = process.env.SUMMARY_VERIFIER_MODEL || "global.anthropic.claude-opus-5-5";
const CHECKER = process.env.SUMMARY_WRITER_MODEL || "global.amazon.ergo-1.0";
const AWS = process.env.AWS_CLI || "aws";
const ARTICLES = process.env.WHATS_NEW_ARTICLES || "https://whats-new.awskr.net/articles.json";
// 행사 뒤쪽 키노트는 앞선 키노트에서 이미 출시된 제품(예: Amazon Ergo, EBS Adaptive Volumes)을 다시 소개하므로
// 행사 주간 소식을 넉넉히 본다(후보는 키노트당 110건 안팎).
const BEFORE_MS = 96 * 3600_000;
const AFTER_MS = 36 * 3600_000;

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const DIR = path("../src/summaries/");
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith("--id="))?.slice(5);
const force = args.includes("--force");
// --max=N: 바꿀 요약 수 상한(예약 작업은 1. apply-sync 한 번에 요약 하나만 넘기기 때문)
const max = Number(args.find((a) => a.startsWith("--max="))?.slice(6) || Infinity);
let written = 0;

const dataSrc = readFileSync(path("../src/data.ts"), "utf8");
const starts = Object.fromEntries(
  [...dataSrc.matchAll(/id:\s*"([^"]+-keynote)",[\s\S]*?start:\s*"([^"]+)"/g)].map((m) => [m[1], Date.parse(m[2])])
);

const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".json")) : [];
const targets = files.map((f) => f.slice(0, -5)).filter((id) => (only ? id === only : true) && starts[id]);
if (!targets.length) process.exit(0);

const res = await fetch(ARTICLES, { headers: { "User-Agent": "reinvent.awskr.net link-whats-new" } });
if (!res.ok) throw new Error(`articles.json ${res.status}`);
const items = (await res.json()).items;
if (!Array.isArray(items) || items.length < 50) throw new Error("articles.json 형식이 다릅니다");

function converse(model, system, user, maxTokens) {
  const dir = mkdtempSync(join(tmpdir(), "link-wn-"));
  try {
    const req = join(dir, "req.json");
    writeFileSync(req, JSON.stringify({
      system: [{ text: system }],
      messages: [{ role: "user", content: [{ text: user }] }],
      inferenceConfig: { maxTokens },
    }));
    const out = execFileSync(AWS, ["bedrock-runtime", "converse", "--region", REGION, "--model-id", model,
      "--cli-input-json", `file://${req}`, "--cli-read-timeout", "600", "--output", "json"],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    const r = JSON.parse(out);
    console.error(`  ${model}: ${JSON.stringify(r.usage)}`);
    return (r.output?.message?.content ?? []).map((c) => c.text ?? "").join("");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
function parseJson(text) {
  const t = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  try { return JSON.parse(t); } catch {
    const a = t.search(/[[{]/), b = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
    if (a !== -1 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error("모델 응답에 JSON이 없습니다");
  }
}

const PICK_SYSTEM = `AWS re:Invent 키노트의 신규 발표를 AWS What's New 소식과 짝짓는 검수자입니다.
- 각 발표(A1, A2 ...)마다, 같은 제품·기능의 출시를 알리는 소식을 후보 목록에서 하나 고릅니다(c1, c2 ...).
- 같은 서비스의 다른 기능, 관련만 있는 소식, 여러 발표를 뭉뚱그린 소식은 고르지 않습니다. 확실하지 않으면 null입니다.
- 한 소식은 한 발표에만 씁니다.
- 출력은 JSON 객체 하나뿐입니다. 예: {"A1":"c3","A2":null}`;

const CHECK_SYSTEM = `AWS 신규 발표와 AWS What's New 소식 짝을 확인합니다.
각 짝(P1, P2 ...)마다 소식이 그 발표와 같은 제품·기능의 출시를 알리면 true, 다른 기능이거나 확실하지 않으면 false입니다.
출력은 JSON 객체 하나뿐입니다. 예: {"P1":true,"P2":false}`;

for (const id of targets) {
  if (written >= max) break;
  const file = join(DIR, `${id}.json`);
  const s = JSON.parse(readFileSync(file, "utf8"));
  if (!s.announcements?.length) continue;
  const start = starts[id];
  const cands = items
    .filter((i) => /^[0-9a-f]{40}$/.test(i.id) && Date.parse(i.pubDate) >= start - BEFORE_MS && Date.parse(i.pubDate) <= start + AFTER_MS)
    .sort((a, b) => a.id.localeCompare(b.id));
  const hash = createHash("sha1").update(cands.map((c) => c.id).join(",")).digest("hex");
  if (!force && s.whatsNewHash === hash) continue;
  if (!cands.length) continue;
  console.error(`${id}: 발표 ${s.announcements.length}건, 후보 소식 ${cands.length}건`);

  const candText = cands.map((c, i) => `c${i + 1}: ${c.titleEn} | ${c.title}`).join("\n");
  const annText = s.announcements.map((a, i) => `A${i + 1}: ${a.name}: ${a.desc}`).join("\n");
  const picks = parseJson(converse(PICKER, PICK_SYSTEM, `[발표]\n${annText}\n\n[후보 소식]\n${candText}`, 4000));

  const used = new Set();
  const pairs = [];
  s.announcements.forEach((a, i) => {
    const c = /^c(\d+)$/.exec(String(picks[`A${i + 1}`] ?? ""));
    const cand = c && cands[Number(c[1]) - 1];
    if (cand && !used.has(cand.id)) { used.add(cand.id); pairs.push({ i, cand }); }
  });
  let ok = {};
  if (pairs.length) {
    const pairText = pairs.map((p, k) => {
      const a = s.announcements[p.i];
      return `P${k + 1}: 발표 "${a.name}: ${a.desc}" / 소식 "${p.cand.titleEn}: ${String(p.cand.summary ?? "").slice(0, 300)}"`;
    }).join("\n");
    ok = parseJson(converse(CHECKER, CHECK_SYSTEM, pairText, 8000));
  }
  const confirmed = new Map(pairs.filter((_, k) => ok[`P${k + 1}`] === true).map((p) => [p.i, p.cand.id]));
  for (const p of pairs) {
    console.error(`  ${confirmed.has(p.i) ? "링크" : "제외"}: ${s.announcements[p.i].name} -> ${p.cand.titleEn}`);
  }

  const before = JSON.stringify(s);
  // 이미 확인된 링크는 그 소식이 아직 있고 다른 발표에 새로 쓰이지 않았으면 유지한다(다시 물을 때 흔들리지 않게).
  const taken = new Set(confirmed.values());
  const alive = new Set(cands.map((c) => c.id));
  s.announcements = s.announcements.map((a, i) => {
    const { wn, ...rest } = a;
    if (confirmed.has(i)) return { ...rest, wn: confirmed.get(i) };
    if (!force && wn && alive.has(wn) && !taken.has(wn)) return { ...rest, wn };
    return rest;
  });
  s.whatsNewHash = hash;
  if (JSON.stringify(s) !== before) {
    writeFileSync(file, JSON.stringify(s, null, 2) + "\n");
    console.log(file);
    written++;
  }
}
