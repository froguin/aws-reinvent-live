#!/usr/bin/env node
// 요약 파일(src/summaries/<키>.json 형식)을 검사한다. 사이트는 요약을 텍스트로만 그리지만, 워크플로가 받은 값을
// 그대로 커밋하므로 키·영상·필드·길이를 확인한다. apply-sync.yml과 summarize.yml이 함께 쓴다.
//
//   node scripts/validate-summary.mjs --key=<키노트 id 또는 세션 code> --file=<요약 JSON> [--write]
//
// --write를 주면 검사를 통과한 요약을 src/summaries/<키>.json에 쓴다. 실패하면 오류를 내고 종료 코드 1.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const args = process.argv.slice(2);
const arg = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const key = (arg("key") ?? "").trim();
const s = JSON.parse(readFileSync(arg("file"), "utf8"));

const fail = (msg) => {
  throw new Error(msg);
};
// 키노트 id는 src/youtube.json, 온라인 중계 세션 code는 src/session-youtube.json에 영상이 있어야 한다.
// 세션은 포털 녹화본으로 만든 요약(source "portal", videoId 없음)도 받는다.
const isKeynote = /^[a-z0-9-]+-keynote$/.test(key);
const isSession = /^1_[a-z0-9]{8}$/.test(key);
const youtube = JSON.parse(readFileSync(path(isSession ? "../src/session-youtube.json" : "../src/youtube.json"), "utf8"));
const fromPortal = isSession && s.source === "portal" && s.videoId === undefined;
if (!(isKeynote || isSession) || !(youtube[key] || fromPortal)) fail("summary_key가 영상이 있는 키노트·세션이 아님: " + key);
if (isSession && !JSON.parse(readFileSync(path("../src/sessions.json"), "utf8")).sessions.some((x) => x.code === key)) {
  fail("summary_key가 세션 목록에 없음: " + key);
}
const text = (v, max, what) => {
  if (typeof v !== "string" || !v.trim() || v.length > max) fail("summary " + what);
};
const times = (t, what) => {
  if (!Array.isArray(t) || t.length > 3 || t.some((n) => !Number.isInteger(n) || n < 0 || n > 6 * 3600)) fail("summary 시각 " + what);
};
if (!fromPortal && s.videoId !== youtube[key]) fail("summary videoId가 키노트·세션 영상과 다름");
if (s.source !== undefined && !fromPortal) fail("summary source");
if (!Number.isInteger(s.startSec) || s.startSec < 0) fail("summary startSec");
if (Number.isNaN(Date.parse(s.generatedAt))) fail("summary generatedAt");
text(s.writer, 60, "writer");
text(s.verifier, 60, "verifier");
if (!Number.isInteger(s.corrections) || s.corrections < 0) fail("summary corrections");
text(s.overview, 600, "overview");
if (!Array.isArray(s.sections) || s.sections.length < 2 || s.sections.length > 20) fail("summary sections");
for (const sec of s.sections) {
  text(sec.title, 80, "section title");
  if (!Array.isArray(sec.items) || !sec.items.length || sec.items.length > 15) fail("summary items");
  for (const it of sec.items) {
    text(it.text, 700, "item");
    times(it.t, "item");
  }
}
if (!Array.isArray(s.announcements) || s.announcements.length > 40) fail("summary announcements");
for (const a of s.announcements) {
  text(a.name, 120, "announcement name");
  text(a.desc, 400, "announcement");
  times(a.t, "announcement");
  if (a.wn !== undefined && !/^[0-9a-f]{40}$/.test(a.wn)) fail("summary announcement wn");
  if (Object.keys(a).some((x) => !["name", "desc", "t", "wn"].includes(x))) fail("summary announcement에 모르는 필드가 있음");
}
if (s.whatsNewHash !== undefined && !/^[0-9a-f]{40}$/.test(s.whatsNewHash)) fail("summary whatsNewHash");
if (s.timing !== undefined && s.timing !== "intro-core") fail("summary timing");
const allowed = ["videoId", "source", "startSec", "generatedAt", "writer", "verifier", "corrections", "overview", "sections",
  "announcements", "whatsNewHash", "timing"];
if (Object.keys(s).some((x) => !allowed.includes(x))) fail("summary에 모르는 필드가 있음");

if (args.includes("--write")) {
  mkdirSync(path("../src/summaries/"), { recursive: true });
  writeFileSync(path(`../src/summaries/${key}.json`), JSON.stringify(s, null, 2) + "\n");
}
console.log(`${key}: 요약 검사 통과`);
