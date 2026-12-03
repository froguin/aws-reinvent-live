#!/usr/bin/env node
// 끝난 키노트·온라인 중계 세션의 YouTube 자막으로 한국어 요약을 만들어 src/summaries/<키노트 id 또는 세션 code>.json에 저장한다.
//
//   node scripts/summarize-keynotes.mjs [--id=<키노트 id 또는 세션 code>] [--force] [--skip=<id,id>] [--now=<ISO>]
//
// 1. 대상: 영상(키노트는 src/youtube.json, 세션은 src/session-youtube.json)이 있고, 끝났고(src/live-status.json의
//    endedAt 또는 예정 종료 + 키노트 45분·세션 15분), 아직 요약 파일이 없는 것. 키노트를 먼저, 한 번에 하나만 처리한다.
// 2. YouTube 자막(영어)을 받는다. 자막이 아직 없으면(다시보기 처리 전) 아무것도 하지 않고 끝낸다.
// 3. 키노트 시작 전 프리쇼는 뺀다. 자막에서 "Please welcome"이 처음 나오는 곳을 본편 시작으로 본다. 세션은 처음부터 쓴다.
// 4. Amazon Ergo가 요약(JSON)을 쓰고, Claude Opus가 자막과 대조해 틀린 항목을 찾아 고친다.
//    지적된 항목은 검증자가 준 문장(자막 근거 포함)으로 고치고 다시 검증한다. 최대 세 번 검증하며,
//    지적이 0건이 되거나 세 번째 검증의 지적이 3건 이하이면(그 수정까지 반영) 저장한다. 그보다 많으면
//    저장하지 않고 실패(종료 코드 2)로 끝낸다.
//
// YouTube는 GitHub Actions의 IP를 막으므로 이 스크립트는 운영자 PC에서 돌린다.
// Bedrock 호출은 AWS CLI(aws bedrock-runtime converse)를 쓴다. 모델은 환경 변수로 바꿀 수 있다.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const REGION = process.env.SUMMARY_REGION || "ap-northeast-2";
// 키노트: Amazon Ergo 작성 + Claude Opus 검증. 온라인 중계 세션(YouTube 영상이 있을 때만 요약): 비용을 줄이려고
// 가장 싼 쪽인 Amazon Nova 2 Lite가 쓰고 Amazon Ergo가 검증한다(Opus 검증이 요약 비용의 대부분이었다).
const MODELS = {
  keynote: {
    writer: process.env.SUMMARY_WRITER_MODEL || "global.amazon.ergo-1.0",
    verifier: process.env.SUMMARY_VERIFIER_MODEL || "global.anthropic.claude-opus-5-5",
    writerName: process.env.SUMMARY_WRITER_NAME || "Amazon Ergo 1.0",
    verifierName: process.env.SUMMARY_VERIFIER_NAME || "Claude Opus 5.5",
  },
  session: {
    writer: process.env.SESSION_WRITER_MODEL || "global.amazon.nova-2-lite-v1:0",
    verifier: process.env.SESSION_VERIFIER_MODEL || "global.amazon.ergo-1.0",
    writerName: process.env.SESSION_WRITER_NAME || "Amazon Nova 2 Lite",
    verifierName: process.env.SESSION_VERIFIER_NAME || "Amazon Ergo 1.0",
  },
};
const AWS = process.env.AWS_CLI || "aws";
const KEYNOTE_OVERRUN_MS = 45 * 60 * 1000;

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const OUT_DIR = path("../src/summaries/");
const args = process.argv.slice(2);
const arg = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const force = args.includes("--force");
const now = arg("now") ? Date.parse(arg("now")) : Date.now();

const keynoteYoutube = JSON.parse(readFileSync(path("../src/youtube.json"), "utf8"));
const sessionYoutube = JSON.parse(readFileSync(path("../src/session-youtube.json"), "utf8"));
const liveStatus = JSON.parse(readFileSync(path("../src/live-status.json"), "utf8"));
const dataSrc = readFileSync(path("../src/data.ts"), "utf8");
const keynotes = [
  ...dataSrc.matchAll(/id:\s*"([^"]+-keynote)",\s*title:\s*"([^"]+)",\s*start:\s*"([^"]+)",\s*end:\s*"([^"]+)",[\s\S]*?speakers:\s*\n?\s*"([^"]*)"/g),
].map((m) => ({ id: m[1], kind: "keynote", title: m[2], start: Date.parse(m[3]), end: Date.parse(m[4]), speakers: m[5], video: keynoteYoutube[m[1]] }));
// 온라인 중계 세션: 영상(src/session-youtube.json, scripts/sync-session-youtube.mjs)이 있으면 같은 방식으로 요약한다.
const sessions = JSON.parse(readFileSync(path("../src/sessions.json"), "utf8")).sessions.map((s) => ({
  id: s.code,
  kind: "session",
  title: s.title,
  start: Date.parse(s.start),
  end: Date.parse(s.end),
  speakers: s.speakers.join(", "),
  video: sessionYoutube[s.code],
}));
const SESSION_OVERRUN_MS = 15 * 60 * 1000;
const KIND = { keynote: "키노트", session: "세션" };

// --captions=<파일>: Live from re:Invent 포털 녹화본의 영어 자막 묶음(운영자가 로그인한 브라우저에서 받은 것).
// { sessions: { "<세션 code>": { name, duration, lines: [[초, "문장"], ...] } } } 형식이다. 포털은 로그인이 필요해
// 예약 작업은 쓰지 않고 운영자가 직접 돌린다. 이 자막으로 만든 요약은 source "portal"이며 videoId가 없다.
// 자막 원문은 저장소에 넣지 않는다(요약만 게시).
// 같은 파일의 captions에는 YouTube 자막도 넣을 수 있다: { captions: { "<id>": { videoId, asr, length, lines } } }.
// GitHub Actions에서는 YouTube가 요청을 막아 자막을 못 받으므로, 운영자 PC가 --fetch-only로 받아 넘기고
// Actions(.github/workflows/summarize.yml)가 그 파일로 요약한다. videoId가 지금 영상과 같을 때만 쓴다.
const bundle = arg("captions") ? JSON.parse(readFileSync(arg("captions"), "utf8")) : {};
const portal = bundle.sessions ?? {};
const ytCaptions = bundle.captions ?? {};
for (const s of sessions) if (!s.video && portal[s.id]?.lines?.length) s.portal = portal[s.id];
// --fetch-only=<파일>: 대상 하나의 YouTube 자막만 받아 위 형식으로 저장하고 끝낸다(Bedrock 호출 없음).
const fetchOnly = arg("fetch-only");

const ended = (k) => {
  const endedAt = liveStatus[k.id]?.endedAt;
  return now > (endedAt ? Date.parse(endedAt) : k.end + (k.kind === "keynote" ? KEYNOTE_OVERRUN_MS : SESSION_OVERRUN_MS));
};
const only = arg("id");
const skip = new Set((arg("skip") || "").split(",").filter(Boolean)); // 여러 번 실패한 키노트·세션(예약 작업이 넘긴다)
// 키노트를 먼저 처리한다.
const due = [...keynotes, ...sessions].filter(
  (k) =>
    (k.video || k.portal) &&
    !skip.has(k.id) &&
    (only ? k.id === only : ended(k)) &&
    (force || !existsSync(join(OUT_DIR, `${k.id}.json`)))
);
if (due.length === 0) {
  console.log("요약할 키노트·세션이 없습니다.");
  process.exit(0);
}

// ---------- YouTube 자막 ----------

async function fetchText(url, init) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${url.split("?")[0]} ${res.status}`);
  return res.text();
}

const decode = (s) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

// 웹 페이지의 자막 주소는 서명이 필요해, 공개 페이지의 API 키로 Android 클라이언트 player 응답을 받아 쓴다.
async function fetchCaptions(videoId) {
  const page = await fetchText(`https://www.youtube.com/watch?v=${videoId}&hl=en`, {
    headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US" },
  });
  const key = page.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  if (!key) throw new Error("YouTube API 키를 찾지 못했습니다");
  const player = JSON.parse(
    await fetchText(`https://www.youtube.com/youtubei/v1/player?key=${key}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip",
      },
      body: JSON.stringify({
        context: { client: { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 30, hl: "en" } },
        videoId,
      }),
    })
  );
  if (player.videoDetails?.isLive) return { live: true };
  const tracks = player.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  const en = tracks.filter((t) => t.languageCode?.startsWith("en"));
  const track = en.find((t) => t.kind !== "asr") ?? en[0];
  if (!track) return { live: false, lines: [] };
  const xml = await fetchText(track.baseUrl);
  const lines = [...xml.matchAll(/<p t="(\d+)"[^>]*>([\s\S]*?)<\/p>/g)]
    .map((m) => ({ sec: Math.floor(Number(m[1]) / 1000), text: decode(m[2]) }))
    .filter((l) => l.text);
  return { live: false, lines, asr: track.kind === "asr", length: Number(player.videoDetails?.lengthSeconds || 0) };
}

const ts = (sec) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const p = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
};
// 모델은 "mm:ss"/"h:mm:ss" 문자열로 주고, 한 번 정리한 요약은 초(숫자)로 갖고 있다. 둘 다 받는다.
const parseTs = (v) => {
  if (typeof v === "number") return Number.isInteger(v) ? v : NaN;
  const m = String(v).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN;
};

// 프리쇼(진행자 대화, 예고)를 빼고 본편만 쓴다. 본편은 사회자가 첫 연사를 부르는 "Please welcome"에서 시작한다.
// 앞쪽 90분 안에 없으면 처음부터 쓴다.
function keynoteStart(lines) {
  const hit = lines.find((l, i) => l.sec <= 90 * 60 && /please welcome/i.test(`${l.text} ${lines[i + 1]?.text ?? ""}`));
  return hit ? hit.sec : 0;
}

// ---------- Bedrock ----------

function converse(model, system, user, maxTokens) {
  const dir = mkdtempSync(join(tmpdir(), "summarize-"));
  try {
    const req = join(dir, "req.json");
    writeFileSync(
      req,
      JSON.stringify({
        system: [{ text: system }],
        messages: [{ role: "user", content: [{ text: user }] }],
        inferenceConfig: { maxTokens },
      })
    );
    const out = execFileSync(
      AWS,
      ["bedrock-runtime", "converse", "--region", REGION, "--model-id", model, "--cli-input-json", `file://${req}`,
        "--cli-read-timeout", "900", "--output", "json"],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
    );
    const res = JSON.parse(out);
    const text = (res.output?.message?.content ?? []).map((c) => c.text ?? "").join("");
    console.log(`  ${model}: ${JSON.stringify(res.usage)} stop=${res.stopReason}`);
    return text;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function parseJson(text) {
  const t = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  try {
    return JSON.parse(t);
  } catch {
    const open = t.search(/[[{]/);
    const close = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
    if (open !== -1 && close > open) return JSON.parse(t.slice(open, close + 1));
    throw new Error("모델 응답에 JSON이 없습니다");
  }
}

// ---------- 프롬프트 ----------

// 한국어 문체 지침은 aws-whats-new-korean의 번역기(functions/translator/handler.js, KOREAN_STYLE)를 따른다.
const KOREAN_STYLE = `<korean-style>
1. 조사와 어미를 생략하지 않고 완결된 문장(~합니다)으로 씁니다. 명사로만 끝내지 않습니다.
2. 읽는 사람이 맥락 없이도 이해할 수 있게 주어와 목적어를 생략하지 않습니다.
3. 비유적 어휘 대신 일반적이고 직관적인 어휘를 씁니다.
4. '~의'를 남용하지 않고, 구체적인 조사와 어미로 관계를 표현합니다.
5. 엠대시(—)를 쓰지 않고 접속사나 콜론으로 대체합니다.
6. 번역투를 피합니다: "~에 대한", "~를 통해", "~를 위한"을 줄입니다.
7. "해당", "다양한", "보다 나은" 같은 의미 없는 수식어를 넣지 않습니다.
</korean-style>`;

const TERMS = `<terms>
- 제품명, 서비스명, 회사명, 사람 이름, 명령어, 코드, 버전은 영어 원문 표기를 유지합니다.
- Quick 제품의 이름은 "AWS Quick"입니다(이전 이름 Amazon Quick). 자막에 "Amazon Quick"이나 "Quick"으로 나와도 "AWS Quick"으로 씁니다.
- 한국 개발자가 보통 음차하거나 영어 그대로 쓰는 기술 용어는 그 표기를 씁니다. 억지로 순우리말로 옮기지 않습니다.
  예: branch→브랜치, pull request→PR, commit→커밋, repository→저장소, feedback loop→피드백 루프, harness→하네스,
  software factory→소프트웨어 팩토리, agent→에이전트, prompt→프롬프트, canary→카나리, rollback→롤백, preview→미리보기,
  inference→추론, token→토큰, open weights→오픈 웨이트, GA→정식 출시.
- 발표자가 쓴 개념어나 일반 명사구는 제품명이 아니므로 한국어로 음차하거나 옮깁니다.
  예: frontier engineering→프런티어 엔지니어링, neurosymbolic→뉴로심볼릭, bug finding→버그 탐지, persistent workspace→지속형 작업 공간,
  forward deployed engineer→현장 배치 엔지니어, pentesting→침투 테스트, "new AWS Amplify"→"새 AWS Amplify".
- 그 밖의 일반 영어 단어는 한국어로 씁니다. 한국어 문장 중간에 영어 단어를 섞지 않습니다(예: "evidence" 대신 "근거").
- 한자, 중국어, 일본어 문자는 절대 쓰지 않습니다.
</terms>`;

function glossary(k) {
  const base = [
    "AWS", "Amazon Bedrock", "Amazon Bedrock AgentCore", "Amazon Ergo", "Amazon Nova", "AWS Quick", "Amazon S3",
    "Amazon Aurora", "Amazon DynamoDB", "Amazon CloudWatch", "Amazon EC2", "AWS Lambda", "AWS Amplify", "AWS Trainium",
    "AWS Graviton", "AWS Greenlight", "Kiro", "Kiro Crew", "Strands Agents", "Claude", "Claude Code", "OpenAI",
    "Anthropic", "Werner Vogels", "Matt Garman", "Swami Sivasubramanian", "Peter DeSantis",
  ];
  const speakers = k.speakers.split(/,|등/).map((s) => s.replace(/\(.*?\)/g, "").trim()).filter(Boolean);
  return [...new Set([...base, ...speakers])].join(", ");
}

const SCHEMA = `{
  "overview": "영상 전체를 2~3문장으로 요약",
  "sections": [
    { "title": "주제 제목(한 줄)", "items": [ { "text": "완결된 문장 1~3개", "t": ["mm:ss" 또는 "h:mm:ss", ...] } ] }
  ],
  "announcements": [ { "name": "서비스·기능 이름", "desc": "한 문장", "t": ["..."] } ]
}`;

function writerSystem(k) {
  const sessionRules =
    k.kind === "session"
      ? `
- 이 영상은 키노트가 아닌 세션(발표, 대담, 인터뷰)입니다. 대담이면 누가 한 말인지 자막으로 알 수 있을 때만 이름을 씁니다.
- 세션은 보통 30~60분이므로 섹션은 3~8개로 나눕니다.
- 세션은 발표자가 만든 영어 개념어가 많습니다. 제품명·회사명·사람 이름이 아닌 영어 표현은 한국어로 옮기고,
  원문이 꼭 필요하면 한국어 뒤 괄호에 한 번만 씁니다. 예: "trading floor식 운영"→"트레이딩 플로어 방식 운영",
  "continuously learning하는 문화"→"계속 배우는 문화", "builder에서 orchestrator로"→"직접 만드는 사람에서 조율하는 사람으로",
  "near real-time"→"거의 실시간", "routine 분석"→"일상 분석".
- announcements는 세션에서 처음 발표된 서비스·기능이 있을 때만 넣고, 없으면 빈 배열 []입니다.`
      : "";
  return `AWS re:Invent 2026 ${KIND[k.kind]} 자막을 한국어로 요약하는 편집자입니다.

<rules>
- 자막에 있는 내용만 씁니다. 자막에 없는 사실, 수치, 평가, 배경 설명은 쓰지 않습니다.
- 발표 순서대로 주제별 섹션을 나눕니다. 섹션은 4~12개, 섹션마다 항목 2~6개입니다.${sessionRules}
- 항목마다 근거가 되는 자막 타임스탬프를 t에 1~3개 넣습니다. 자막 줄 앞의 [시각]을 그대로 씁니다.
- 수치(가격, 비율, 성능, 날짜)는 자막 그대로 옮깁니다.
- 자동 자막은 고유명사를 자주 잘못 받아 적습니다. 아래 용어집과 발음이 비슷하고 문맥이 맞으면 용어집 표기로 바로잡습니다.
  확신이 없으면 자막 표기를 그대로 두고 "(자막 표기 확인 필요)"를 붙입니다.
- 용어집: ${glossary(k)}
- announcements에는 이 ${KIND[k.kind]}에서 새로 발표되거나 출시된 서비스·기능만 넣습니다. 이미 있던 서비스 소개, 방법론, 고객 사례는 넣지 않습니다.
- 출력은 아래 형식의 JSON 객체 하나뿐입니다. 마크다운, 코드펜스, 설명 문장을 붙이지 않습니다. 텍스트 안에 마크다운 기호(**, #, \`)를 쓰지 않습니다.
</rules>
${TERMS}
${KOREAN_STYLE}
<format>
${SCHEMA}
</format>`;
}

const VERIFIER_SYSTEM = `AWS re:Invent 키노트·세션 한국어 요약을 영어 자막과 대조해 검증하는 검수자입니다.

<rules>
- 요약의 각 항목(id)을 자막과 대조해, 자막과 다르거나 자막에 근거가 없는 항목만 찾습니다.
  예: 수치·이름·순서가 다름, 자막에 없는 내용을 덧붙임, 발표 내용을 과장함, 신규 발표가 아닌 것을 신규 발표 목록에 넣음.
- 고유명사를 용어집 표기로 바로잡은 것은 문맥이 맞으면 오류가 아닙니다.
- 문체나 표현 취향은 지적하지 않습니다. 사실 오류만 지적합니다.
- 고친 문장(fix)은 같은 한국어 문체(~합니다)로, 자막 근거만으로 씁니다. 항목을 빼야 하면 fix를 ""로 둡니다.
- 출력은 JSON 배열 하나뿐입니다. 문제가 없으면 []만 출력합니다.
  각 원소: {"id": "항목 id", "problem": "무엇이 틀렸는지", "evidence": "자막 원문 인용 [시각]", "fix": "고친 문장"}
</rules>
${TERMS}`;

// ---------- 검증 ----------

const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;
const MD = /\*\*|`|^#{1,6}\s/m;

function normalize(raw, durationSec) {
  const tsList = (v) =>
    (Array.isArray(v) ? v : [v])
      .map(parseTs)
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= durationSec + 60)
      .slice(0, 3);
  const str = (v, max) => {
    // Quick은 AWS Quick으로 이름이 바뀌었다. 모델이 옛 이름을 쓰면 바로잡는다(QuickSight 같은 다른 이름은 그대로).
    const s = String(v ?? "").replace(/\s+/g, " ").trim().replace(/Amazon Quick(?![A-Za-z])/g, "AWS Quick");
    if (!s) throw new Error("빈 문자열");
    if (s.length > max) throw new Error(`너무 긴 문자열(${s.length}자): ${s.slice(0, 40)}`);
    if (CJK.test(s)) throw new Error(`한자·일본어 혼입: ${s.match(CJK)[0]} in ${s.slice(0, 40)}`);
    if (MD.test(s)) throw new Error(`마크다운 기호: ${s.slice(0, 40)}`);
    return s;
  };
  const sections = (raw.sections ?? []).map((sec) => ({
    title: str(sec.title, 80),
    items: (sec.items ?? []).map((it) => ({ text: str(it.text, 700), t: tsList(it.t) })),
  }));
  if (sections.length < 2 || sections.length > 20) throw new Error(`섹션 수 이상: ${sections.length}`);
  for (const s of sections) if (s.items.length < 1 || s.items.length > 15) throw new Error(`항목 수 이상: ${s.title}`);
  const announcements = (raw.announcements ?? []).map((a) => ({ name: str(a.name, 120), desc: str(a.desc, 400), t: tsList(a.t) }));
  if (announcements.length > 40) throw new Error("신규 발표가 너무 많습니다");
  return { overview: str(raw.overview, 600), sections, announcements };
}

function claims(s) {
  const out = [`O: ${s.overview}`];
  s.sections.forEach((sec, i) => {
    out.push(`[섹션 ${i + 1}] ${sec.title}`);
    sec.items.forEach((it, j) => out.push(`S${i + 1}.${j + 1}: ${it.text} ${it.t.map((x) => `[${ts(x)}]`).join("")}`));
  });
  s.announcements.forEach((a, i) => out.push(`A${i + 1}: ${a.name}: ${a.desc} ${a.t.map((x) => `[${ts(x)}]`).join("")}`));
  return out.join("\n");
}

function applyFixes(s, issues) {
  for (const is of issues) {
    const id = String(is.id ?? "").trim();
    const fix = String(is.fix ?? "").trim();
    let m;
    if (id === "O" && fix) s.overview = fix;
    else if ((m = id.match(/^S(\d+)\.(\d+)$/))) {
      const sec = s.sections[Number(m[1]) - 1];
      const idx = Number(m[2]) - 1;
      if (sec?.items[idx]) {
        if (fix) sec.items[idx].text = fix;
        else sec.items[idx] = null;
      }
    } else if ((m = id.match(/^A(\d+)$/))) {
      const idx = Number(m[1]) - 1;
      if (s.announcements[idx]) {
        if (fix) {
          // "이름: 설명" 형식으로 고쳐 왔으면 나눠 넣는다.
          const cut = fix.indexOf(": ");
          if (cut > 0 && cut < 120) s.announcements[idx] = { ...s.announcements[idx], name: fix.slice(0, cut), desc: fix.slice(cut + 2) };
          else s.announcements[idx].desc = fix;
        } else s.announcements[idx] = null;
      }
    }
  }
  s.sections = s.sections.map((sec) => ({ ...sec, items: sec.items.filter(Boolean) })).filter((sec) => sec.items.length);
  s.announcements = s.announcements.filter(Boolean);
  return s;
}

// ---------- 실행 ----------

const k = due[0];
const { writer: WRITER, verifier: VERIFIER, writerName: WRITER_NAME, verifierName: VERIFIER_NAME } = MODELS[k.kind];
// Ergo는 답 앞에 추론 토큰을 많이 쓰므로 Ergo가 검증할 때는 출력 한도를 넉넉히 둔다.
const VERIFY_MAX_TOKENS = VERIFIER.includes("ergo") ? 32000 : 16000;
const WRITE_MAX_TOKENS = WRITER.includes("nova") ? 16000 : 48000;
const videoId = k.video;
console.log(`${k.id}: 영상 ${videoId ?? `포털 녹화본 ${k.portal.name}`}`);
// 포털 녹화본 자막은 사람이 다듬은 자막이다(자동 자막 아님).
const given = videoId && ytCaptions[k.id]?.videoId === videoId ? ytCaptions[k.id] : null;
const cap = given
  ? { live: false, asr: Boolean(given.asr), length: given.length || 0, lines: given.lines.map(([sec, text]) => ({ sec, text })) }
  : videoId
    ? await fetchCaptions(videoId)
    : { live: false, asr: false, length: Math.round(k.portal.duration || 0), lines: k.portal.lines.map(([sec, text]) => ({ sec, text })) };
if (cap.live) {
  console.log(`${k.id}: 아직 라이브 중입니다. 다시보기가 되면 요약합니다.`);
  process.exit(0);
}
if (!cap.lines.length) {
  console.log(`${k.id}: 영어 자막이 아직 없습니다. 다시보기 처리가 끝나면 요약합니다.`);
  process.exit(0);
}
if (fetchOnly) {
  if (!videoId) {
    console.log(`${k.id}: YouTube 영상이 없어 받을 자막이 없습니다.`);
    process.exit(0);
  }
  const out = { captions: { [k.id]: { videoId, asr: Boolean(cap.asr), length: cap.length || 0, lines: cap.lines.map((l) => [l.sec, l.text]) } } };
  writeFileSync(fetchOnly, JSON.stringify(out));
  console.log(`${k.id}: 자막 저장 ${fetchOnly} (${cap.lines.length}줄)`);
  process.exit(0);
}
// 세션 다시보기는 프리쇼 없이 바로 시작하므로 처음부터 쓴다.
const startSec = k.kind === "keynote" ? keynoteStart(cap.lines) : 0;
const body = cap.lines.filter((l) => l.sec >= startSec);
const duration = cap.length || cap.lines.at(-1).sec;
const transcript = body.map((l) => `[${ts(l.sec)}] ${l.text}`).join("\n");
console.log(`${k.id}: 자막 ${body.length}줄, 본편 시작 ${ts(startSec)}, ${transcript.split(/\s+/).length}단어`);

const what = k.kind === "keynote" ? `${k.title} 본편` : `세션 "${k.title}"(연사: ${k.speakers || "자막 참고"})`;
const where = videoId ? "YouTube " : "Live from re:Invent 포털 녹화본의 ";
const userMsg = `다음은 AWS re:Invent 2026 ${what}의 ${where}${cap.asr ? "자동 " : ""}자막(영어)입니다. 요약 JSON을 출력하세요.\n\n${transcript}`;

let summary;
for (let attempt = 1; attempt <= 2 && !summary; attempt++) {
  console.log(`작성(${attempt}) ${WRITER}`);
  try {
    summary = normalize(parseJson(converse(WRITER, writerSystem(k), userMsg, WRITE_MAX_TOKENS)), duration);
  } catch (e) {
    console.warn(`  작성 결과 거부: ${e.message}`);
  }
}
if (!summary) {
  console.error(`${k.id}: 요약을 만들지 못했습니다.`);
  process.exit(2);
}

const MAX_ROUNDS = 3;
const LAST_ROUND_MAX_ISSUES = 3;
let clean = false;
const log = [];
for (let round = 1; round <= MAX_ROUNDS; round++) {
  console.log(`검증(${round}) ${VERIFIER}`);
  const issues = parseJson(
    converse(VERIFIER, VERIFIER_SYSTEM, `[자막]\n${transcript}\n\n[요약]\n${claims(summary)}`, VERIFY_MAX_TOKENS)
  );
  if (!Array.isArray(issues)) throw new Error("검증 결과가 배열이 아닙니다");
  console.log(`  지적 ${issues.length}건`);
  for (const is of issues) console.log(`  - ${is.id}: ${is.problem}`);
  if (issues.length === 0) {
    clean = true;
    break;
  }
  log.push(...issues.map((is) => ({ round, id: is.id, problem: is.problem })));
  try {
    summary = normalize(applyFixes(summary, issues), duration);
  } catch (e) {
    console.warn(`  수정 결과 거부: ${e.message}`);
    break;
  }
  // 검증자는 라운드마다 다른 항목을 새로 짚어 0건으로 수렴하지 않는다. 지적마다 자막 근거와 고친 문장이 있으므로,
  // 마지막 검증의 지적이 몇 건 이하이면 그 수정까지 반영해 게시한다.
  if (round === MAX_ROUNDS && issues.length <= LAST_ROUND_MAX_ISSUES) clean = true;
}
if (!clean) {
  console.error(`${k.id}: 검증을 통과하지 못해 저장하지 않습니다.`);
  process.exit(2);
}

const items = summary.sections.flatMap((s) => s.items);
const timed = items.filter((it) => it.t.length).length;
if (timed < items.length * 0.8) {
  console.error(`${k.id}: 영상 시각이 있는 항목이 ${timed}/${items.length}개뿐이라 저장하지 않습니다.`);
  process.exit(2);
}

mkdirSync(OUT_DIR, { recursive: true });
const out = {
  ...(videoId ? { videoId } : { source: "portal" }),
  startSec,
  generatedAt: new Date().toISOString(),
  writer: WRITER_NAME,
  verifier: VERIFIER_NAME,
  corrections: log.length,
  ...summary,
};
writeFileSync(join(OUT_DIR, `${k.id}.json`), JSON.stringify(out, null, 2) + "\n");
console.log(`${k.id}: 저장 src/summaries/${k.id}.json (검증 수정 ${log.length}건)`);
