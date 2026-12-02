#!/usr/bin/env node
// 요약 항목의 영상 시각을 지금 영상(summary.videoId)의 자막에 다시 맞춘다. 항목마다 "그 내용을 말하기 시작하는 시각" 하나만 남긴다.
//
//   node scripts/retime-summary.mjs --id=<키노트 id> [--dry-run]
//
// 처음 요약은 라이브 자동 자막으로 시각을 잡았고, 다시보기로 옮길 때는 본편 시작 차이만큼 일괄로 옮겼다.
// 그래서 항목에 따라 몇 초~수십 초 어긋날 수 있다. Amazon Ergo에게 다시보기 자막(시각 포함)과 항목 목록을 주고
// 항목마다 시작 시각을 고르게 한 뒤, 지금 시각에서 4분 넘게 벗어나는 답은 버리고 원래 시각을 둔다.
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

const SYSTEM = `AWS re:Invent 키노트 한국어 요약의 각 항목이 영상 어디에서 나오는지 찾는 편집자입니다.
- 영어 자막 줄 앞의 [시각]은 그 줄이 시작되는 영상 시각입니다.
- 항목마다, 발표자가 그 항목의 내용을 말하기 시작하는 자막 줄의 시각 하나를 고릅니다. 앞선 도입 문장이 아니라 항목의 핵심 내용이 처음 나오는 줄입니다.
- 항목 옆 (지금) 시각은 참고용 추정치이며 틀릴 수 있습니다. 자막 내용으로 판단합니다.
- 자막에서 찾을 수 없으면 null입니다.
- 출력은 JSON 객체 하나뿐입니다. 예: {"S1.1":"05:12","A1":"1:02:40","S2.3":null}`;

const lines = await captions(s.videoId);
const transcript = lines.map((l) => `[${ts(l.sec)}] ${l.text}`).join("\n");
const items = [];
s.sections.forEach((sec, i) => sec.items.forEach((it, j) => items.push({ key: `S${i + 1}.${j + 1}`, text: it.text, t: it.t, ref: it })));
s.announcements.forEach((a, i) => items.push({ key: `A${i + 1}`, text: `${a.name}: ${a.desc}`, t: a.t, ref: a }));
console.error(`${id}: 항목 ${items.length}개, 자막 ${lines.length}줄`);
// 긴 키노트는 추론 토큰이 많아 한 번에 묻으면 출력 한도에 걸린다. 항목을 나눠 같은 자막으로 여러 번 묻는다.
const BATCH = 30;
const answer = {};
for (let i = 0; i < items.length; i += BATCH) {
  const ask = items.slice(i, i + BATCH).map((x) => `${x.key}: ${x.text} (지금 ${x.t.length ? ts(x.t[0]) : "없음"})`).join("\n");
  Object.assign(answer, parseJson(converse(SYSTEM, `[영어 자막]\n${transcript}\n\n[요약 항목]\n${ask}`, 48000)));
}

const moves = [];
let kept = 0, missing = 0;
for (const x of items) {
  const v = parseTs(answer[x.key]);
  const before = x.t[0];
  if (!Number.isFinite(v)) { missing++; if (before != null) x.ref.t = [before]; continue; }
  if (before != null && Math.abs(v - before) > MAX_MOVE) { kept++; x.ref.t = [before]; console.error(`  ${x.key}: ${ts(before)} -> ${ts(v)} 버림(${MAX_MOVE}초 초과)`); continue; }
  moves.push(before == null ? 0 : v - before);
  x.ref.t = [v];
}
moves.sort((a, b) => a - b);
const q = (p) => moves[Math.floor((moves.length - 1) * p)] ?? 0;
console.error(`${id}: 바꿈 ${moves.length}, 원래 시각 유지 ${kept}, 자막에서 못 찾음 ${missing}. 이동 폭 중앙값 ${q(0.5)}초, 10%~90% ${q(0.1)}~${q(0.9)}초, 최대 |${moves.length ? Math.max(...moves.map(Math.abs)) : 0}|초`);
if (!dry) writeFileSync(file, JSON.stringify(s, null, 2) + "\n");
