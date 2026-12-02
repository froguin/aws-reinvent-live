#!/usr/bin/env node
// 요약 항목의 영상 시각을 지금 영상(summary.videoId)의 자막에 다시 맞춘다.
// 항목마다 t = [배경 시각, 핵심 시각]을 남긴다(summary.timing = "intro-core").
//   - 배경: 그 주제를 꺼내며 배경·문제·도입을 말하기 시작하는 줄
//   - 핵심: 항목의 핵심 내용을 처음 말하는 줄
//   별도 도입이 없거나 배경이 핵심과 거의 같으면 t = [핵심] 하나만 둔다.
//
//   node scripts/retime-summary.mjs --id=<키노트 id> [--dry-run]
//
// 처음 요약은 라이브 자동 자막으로 시각을 잡았고, 다시보기로 옮길 때는 본편 시작 차이만큼 일괄로 옮겼다.
// 그래서 항목에 따라 몇 초~수십 초 어긋날 수 있다. Amazon Ergo에게 다시보기 자막(시각 포함)과 항목 목록을 주고
// 항목마다 두 시각을 고르게 한 뒤, 핵심이 지금 시각에서 4분 넘게 벗어나거나 배경이 핵심보다 3분 넘게 앞서면 버린다.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const REGION = process.env.SUMMARY_REGION || "ap-northeast-2";
const MODEL = process.env.SUMMARY_WRITER_MODEL || "global.amazon.ergo-1.0";
const AWS = process.env.AWS_CLI || "aws";
const MAX_MOVE = 240;
const args = process.argv.slice(2);
const id = args.find((a) => a.startsWith("--id="))?.slice(5);
const dry = args.includes("--dry-run");
if (!id) { console.error("--id=<키노트 id>가 필요합니다"); process.exit(1); }
const file = fileURLToPath(new URL(`../src/summaries/${id}.json`, import.meta.url));
const s = JSON.parse(readFileSync(file, "utf8"));

async function fetchText(url, init) {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${url.split("?")[0]} ${r.status}`);
  return r.text();
}
const decode = (x) => x.replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
  .replace(/\s+/g, " ").trim();
async function captions(videoId) {
  const page = await fetchText(`https://www.youtube.com/watch?v=${videoId}&hl=en`, { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US" } });
  const key = page.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  if (!key) throw new Error("YouTube API 키를 찾지 못했습니다");
  const p = JSON.parse(await fetchText(`https://www.youtube.com/youtubei/v1/player?key=${key}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip" },
    body: JSON.stringify({ context: { client: { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 30, hl: "en" } }, videoId }),
  }));
  const en = (p.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []).filter((t) => t.languageCode?.startsWith("en"));
  const track = en.find((t) => t.kind !== "asr") ?? en[0];
  if (!track) throw new Error("영어 자막이 없습니다");
  const xml = await fetchText(track.baseUrl);
  return [...xml.matchAll(/<p t="(\d+)"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => ({ sec: Math.floor(Number(m[1]) / 1000), text: decode(m[2]) })).filter((l) => l.text);
}
const ts = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60, p = (n) => String(n).padStart(2, "0"); return h ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`; };
const parseTs = (v) => { const m = String(v).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/); return m ? Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN; };

function converse(system, user, maxTokens) {
  const dir = mkdtempSync(join(tmpdir(), "retime-"));
  try {
    const req = join(dir, "req.json");
    writeFileSync(req, JSON.stringify({ system: [{ text: system }], messages: [{ role: "user", content: [{ text: user }] }], inferenceConfig: { maxTokens } }));
    const r = JSON.parse(execFileSync(AWS, ["bedrock-runtime", "converse", "--region", REGION, "--model-id", MODEL,
      "--cli-input-json", `file://${req}`, "--cli-read-timeout", "900", "--output", "json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
    console.error(`  ${MODEL}: ${JSON.stringify(r.usage)}`);
    return (r.output?.message?.content ?? []).map((c) => c.text ?? "").join("");
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
function parseJson(text) {
  const t = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  try { return JSON.parse(t); } catch {
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a !== -1 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error("모델 응답에 JSON이 없습니다");
  }
}

const SYSTEM = `AWS re:Invent 키노트·세션 한국어 요약의 각 항목이 영상 어디에서 나오는지 찾는 편집자입니다.
- 영어 자막 줄 앞의 [시각]은 그 줄이 시작되는 영상 시각입니다.
- 항목마다 자막 줄 시각 두 개를 고릅니다.
  - core: 항목의 핵심 내용(발표, 수치, 결론)이 처음 나오는 줄
  - intro: 발표자가 그 주제를 꺼내며 배경·문제·도입을 말하기 시작하는 줄. core보다 앞이거나 같습니다.
    바로 앞 항목의 내용을 말하는 줄은 넣지 않습니다. 따로 도입이 없으면 core와 같은 시각입니다.
- 항목 옆 (지금) 시각은 참고용 추정치이며 틀릴 수 있습니다. 자막 내용으로 판단합니다.
- 자막에서 찾을 수 없으면 null입니다.
- 출력은 JSON 객체 하나뿐입니다. 예: {"S1.1":{"intro":"04:40","core":"05:12"},"A1":{"intro":"1:02:40","core":"1:02:40"},"S2.3":null}`;
const MAX_INTRO = 180; // 배경이 핵심보다 이만큼 넘게 앞서면 앞 항목까지 끌어온 것으로 보고 버린다
const SAME = 3; // 배경과 핵심이 이 초 안이면 같은 시각으로 본다

// --captions=<자막 묶음>(summarize-keynotes.mjs 참고): { sessions: 포털 녹화본 자막, captions: YouTube 자막 }.
//  - YouTube 자막(captions[id], videoId가 같을 때)이 있으면 YouTube에서 받지 않고 그것을 쓴다(GitHub Actions용).
//  - 포털 녹화본 요약(source "portal")은 포털 자막(sessions[id])으로 맞춘다(포털 녹화본 기준 시각 유지).
//    단 src/session-youtube.json에 그 세션 영상이 생겼으면 YouTube 영상으로 옮긴다. 두 자막에서 같은 5단어 묶음이
//    나오는 시각 차이(중앙값)로 시작 차이를 구해 일괄로 옮긴 뒤, 아래 일반 절차로 항목마다 YouTube 자막에 다시 맞춘다.
//    차이가 들쭉날쭉하면 옮기지 않는다(종료 코드 2).
const capFile = args.find((a) => a.startsWith("--captions="))?.slice(11);
const bundle = capFile ? JSON.parse(readFileSync(capFile, "utf8")) : {};
const ytLines = async (videoId) => {
  const g = bundle.captions?.[id];
  return g?.videoId === videoId ? g.lines.map(([sec, text]) => ({ sec, text })) : captions(videoId);
};
let lines;
const portalCap = bundle.sessions?.[id];
const sessionVideo = s.source === "portal"
  ? JSON.parse(readFileSync(fileURLToPath(new URL("../src/session-youtube.json", import.meta.url)), "utf8"))[id]
  : undefined;
if (s.source === "portal" && !portalCap?.lines?.length) {
  console.error(`${id}: 포털 녹화본 요약은 --captions에 이 세션의 포털 자막이 필요합니다`);
  process.exit(1);
} else if (s.source === "portal" && !sessionVideo) {
  lines = portalCap.lines.map(([sec, text]) => ({ sec, text }));
} else if (s.source === "portal") {
  const yt = sessionVideo;
  const p = portalCap;
  lines = await ytLines(yt);
  const offset = startOffset(p.lines.map(([sec, text]) => ({ sec, text })), lines);
  if (offset == null) { console.error(`${id}: 포털 녹화본과 YouTube 영상의 시작 차이를 구하지 못했습니다`); process.exit(2); }
  const move = (t) => t.map((x) => Math.max(0, x + offset));
  for (const sec of s.sections) for (const it of sec.items) it.t = move(it.t);
  for (const a of s.announcements) a.t = move(a.t);
  s.videoId = yt;
  delete s.source;
  console.error(`${id}: 포털 녹화본 -> YouTube ${yt}, 시작 차이 ${offset}초`);
} else lines = await ytLines(s.videoId);

// 두 자막에서 같은 5단어 묶음이 나오는 시각 차이의 중앙값. 일치가 적거나 차이가 들쭉날쭉하면 null.
function startOffset(a, b) {
  const words = (ls) => ls.flatMap((l) => l.text.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean).map((w) => [w, l.sec]));
  const wa = words(a), wb = words(b);
  const key = (w, i) => w.slice(i, i + 5).map((x) => x[0]).join(" ");
  const seen = new Map(); // 한 번만 나오는 묶음만 쓴다
  for (let i = 0; i + 5 <= wb.length; i++) { const k = key(wb, i); seen.set(k, seen.has(k) ? null : wb[i][1]); }
  const diffs = [];
  const dupA = new Map();
  for (let i = 0; i + 5 <= wa.length; i++) { const k = key(wa, i); dupA.set(k, (dupA.get(k) ?? 0) + 1); }
  for (let i = 0; i + 5 <= wa.length; i += 5) {
    const k = key(wa, i);
    const t = seen.get(k);
    if (t != null && dupA.get(k) === 1) diffs.push(t - wa[i][1]);
  }
  if (diffs.length < 20) return null;
  diffs.sort((x, y) => x - y);
  const q = (p) => diffs[Math.floor((diffs.length - 1) * p)];
  return q(0.75) - q(0.25) <= 20 ? q(0.5) : null;
}
const transcript = lines.map((l) => `[${ts(l.sec)}] ${l.text}`).join("\n");
const items = [];
// 이미 [배경, 핵심]으로 맞춘 요약이면 마지막 값이 핵심 시각이다.
const coreOf = (t) => (s.timing === "intro-core" ? t.at(-1) : t[0]);
s.sections.forEach((sec, i) => {
  const row = sec.items.map((it, j) => ({ key: `S${i + 1}.${j + 1}`, text: it.text, before: coreOf(it.t), ref: it }));
  row.forEach((x, j) => { x.prev = row[j - 1]; x.next = row[j + 1]; });
  items.push(...row);
});
s.announcements.forEach((a, i) => items.push({ key: `A${i + 1}`, text: `${a.name}: ${a.desc}`, before: coreOf(a.t), ref: a }));
console.error(`${id}: 항목 ${items.length}개, 자막 ${lines.length}줄`);
// 긴 키노트는 추론 토큰이 많아 한 번에 묻으면 출력 한도에 걸린다. 항목을 나눠 같은 자막으로 여러 번 묻는다.
const BATCH = 30;
const answer = {};
for (let i = 0; i < items.length; i += BATCH) {
  const ask = items.slice(i, i + BATCH).map((x) => `${x.key}: ${x.text} (지금 ${x.before != null ? ts(x.before) : "없음"})`).join("\n");
  Object.assign(answer, parseJson(converse(SYSTEM, `[영어 자막]\n${transcript}\n\n[요약 항목]\n${ask}`, 48000)));
}

for (const x of items) { const a = answer[x.key]; x.core = parseTs(a?.core ?? a); }
const moves = [], leads = [];
let kept = 0, missing = 0, single = 0;
for (const x of items) {
  const a = answer[x.key];
  const core = parseTs(a?.core ?? a);
  let intro = parseTs(a?.intro);
  const before = x.before;
  if (!Number.isFinite(core)) { missing++; if (before != null) x.ref.t = [before]; continue; }
  // 크게 옮기는 답은 같은 섹션 앞뒤 항목의 핵심 시각 사이에 들어갈 때만 받는다(발표 순서와 맞으므로).
  // 앞뒤 항목은 이번에 받은 새 핵심 시각을 쓰고, 없으면 지금 시각을 쓴다.
  const near = (y) => (y ? (Number.isFinite(y.core) && Math.abs(y.core - y.before) <= MAX_MOVE ? y.core : y.before) : null);
  const lo = near(x.prev), hi = near(x.next);
  const fitsOrder = lo != null && hi != null && lo <= core && core <= hi;
  if (before != null && Math.abs(core - before) > MAX_MOVE && !fitsOrder) { kept++; x.ref.t = [before]; console.error(`  ${x.key}: ${ts(before)} -> ${ts(core)} 버림(${MAX_MOVE}초 초과)`); continue; }
  if (before != null && Math.abs(core - before) > MAX_MOVE) console.error(`  ${x.key}: ${ts(before)} -> ${ts(core)} 앞뒤 항목 순서와 맞아 받음`);
  moves.push(before == null ? 0 : core - before);
  if (!Number.isFinite(intro) || intro > core || core - intro > MAX_INTRO || core - intro <= SAME) intro = null;
  if (intro == null) { single++; x.ref.t = [core]; continue; }
  leads.push(core - intro);
  x.ref.t = [intro, core];
}
s.timing = "intro-core";
const stat = (arr) => { const v = [...arr].sort((a, b) => a - b); const q = (p) => v[Math.floor((v.length - 1) * p)] ?? 0; return `중앙값 ${q(0.5)}초, 10%~90% ${q(0.1)}~${q(0.9)}초`; };
console.error(`${id}: 핵심 시각 ${moves.length}개(이동 ${stat(moves)}), 원래 시각 유지 ${kept}, 못 찾음 ${missing}`);
console.error(`${id}: 배경 시각 ${leads.length}개(핵심보다 ${stat(leads)} 앞), 배경 없이 핵심만 ${single}개`);
if (!dry) writeFileSync(file, JSON.stringify(s, null, 2) + "\n");
