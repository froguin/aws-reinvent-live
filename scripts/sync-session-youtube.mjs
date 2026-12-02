#!/usr/bin/env node
// 온라인 중계 세션(src/sessions.json)의 YouTube 영상(라이브 또는 다시보기)을 AWS 채널에서 찾아 src/session-youtube.json에 저장한다.
// { "<세션 code>": "<YouTube 영상 ID>" } 형식이며, 이미 저장된 ID(직접 넣은 것 포함)는 덮어쓰지 않는다.
//
//   node scripts/sync-session-youtube.mjs [--now=<ISO>] [--search=<한 번에 검색할 세션 수>] [--dry-run]
//
// 1. 채널 목록: Amazon Web Services·AWS Events 채널의 라이브·스트림·동영상 탭을 몇 페이지씩 읽는다.
// 2. 제목 검색: 시작한 세션 중 아직 영상이 없는 세션을 YouTube에서 제목으로 검색한다. AWS Events는 행사 중
//    하루 수백 개씩 올려 채널 목록 앞 페이지만으로는 놓치므로 검색도 쓴다. 요청을 줄이려고 실행마다 몇 개씩 돌아가며 검색한다.
// 영상은 위 두 채널 것만, 제목에 "2026"이 있는 것만 본다. 2025년 영상은 "AWS re:Invent 2025 - <제목> (SNR201)" 형식이었다.
// 앞뒤 표기를 떼고 세션 제목과 같거나, 낱말이 거의 모두(85% 이상, 양쪽 모두) 겹칠 때만 받는다.
// 한 세션에 후보가 둘 이상이거나 한 영상이 두 세션에 맞으면 받지 않는다(오인 방지).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../src/session-youtube.json", import.meta.url));
const SESSIONS = JSON.parse(readFileSync(fileURLToPath(new URL("../src/sessions.json", import.meta.url)), "utf8")).sessions;
const CHANNELS = { "@amazonwebservices": "UCd6MoB9NC6uYN2grvUNT-Zg", "@AWSEventsChannel": "UCdoadna9HFHsxXWhafhNvKw" };
const CHANNEL_IDS = new Set(Object.values(CHANNELS));
const TABS = ["live", "streams", "videos"];
const PAGES = 4; // 첫 화면 + 이어보기 3번
const UA = { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US,en;q=0.9" };
const ID_RE = /^[\w-]{11}$/;
const MIN_OVERLAP = 0.85;
const MIN_LENGTH_SEC = 10 * 60; // 짧은 예고·하이라이트 영상은 뺀다(라이브는 길이가 없어 통과)

const args = process.argv.slice(2);
const arg = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const now = arg("now") ? Date.parse(arg("now")) : Date.now();
const SEARCH_PER_RUN = Number(arg("search") ?? 8);
const dry = args.includes("--dry-run");
// --codes=<파일>: 포털 녹화본 자막 묶음({ sessions: { "<세션 code>": { name: "AWS re:Invent 2026 - SNR321" } } }).
// 녹화본 이름에 든 행사 세션 코드(SNR321 등)로도 YouTube 영상을 찾는다. 파일이 없으면 제목으로만 찾는다.
const catalog = {};
try {
  const bundle = arg("codes") ? JSON.parse(readFileSync(arg("codes"), "utf8")).sessions ?? {} : {};
  for (const [code, v] of Object.entries(bundle)) {
    const m = String(v?.name ?? "").match(/\b([A-Z]{3}\d{3})\b/);
    if (m) catalog[code] = m[1];
  }
} catch (e) {
  console.warn(`--codes 읽기 실패: ${e.message}`);
}

const norm = (s) =>
  s
    .toLowerCase()
    .replace(/[’'"“”]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// "AWS re:Invent 2026 - <제목> (ABC123)", "<제목> | AWS re:Invent 2026" 같은 앞뒤 표기를 뗀다.
const core = (title) =>
  norm(
    title
      .replace(/^\s*AWS\s+re:\s*Invent\s+2026\s*[-–:|]\s*/i, "")
      .replace(/\s*\|.*$/, "")
      .replace(/\s*\([A-Z]{2,5}\d{2,4}[\w-]*\)\s*$/, "")
  );

const lengthSec = (text) => {
  const m = String(text || "").match(/^(?:(\d+):)?(\d+):(\d{2})$/);
  return m ? Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
};

// 세션 제목과 영상 제목이 같은 세션을 가리키는지. 0이면 아님, 1이면 같은 제목, 그 사이는 낱말 겹침 비율(작은 쪽).
function match(sessionTitle, videoTitle) {
  if (!/2026/.test(videoTitle)) return 0;
  const a = norm(sessionTitle);
  const b = core(videoTitle);
  if (a.length < 12 || !b) return 0;
  if (a === b || (b.includes(a) && a.length >= 20)) return 1;
  const ta = new Set(a.split(" "));
  const tb = new Set(b.split(" "));
  const common = [...ta].filter((w) => tb.has(w)).length;
  const r = Math.min(common / ta.size, common / tb.size);
  return r >= MIN_OVERLAP ? r : 0;
}

function collect(node, out, channelId) {
  if (Array.isArray(node)) node.forEach((n) => collect(n, out, channelId));
  else if (node && typeof node === "object") {
    const l = node.lockupViewModel;
    if (l?.contentId && l.contentType === "LOCKUP_CONTENT_TYPE_VIDEO" && channelId) {
      out.set(l.contentId, { title: l.metadata?.lockupMetadataViewModel?.title?.content ?? "", channel: channelId, length: null });
    }
    const v = node.videoRenderer || node.gridVideoRenderer;
    if (v?.videoId) {
      const owner = v.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || channelId;
      const title = (v.title?.runs ?? []).map((r) => r.text).join("") || v.title?.simpleText || "";
      if (owner) out.set(v.videoId, { title, channel: owner, length: lengthSec(v.lengthText?.simpleText) });
    }
    Object.values(node).forEach((n) => collect(n, out, channelId));
  }
}

function continuation(node) {
  let tok;
  (function walk(n) {
    if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === "object") {
      if (n.continuationCommand?.token) tok = n.continuationCommand.token;
      Object.values(n).forEach(walk);
    }
  })(node);
  return tok;
}

async function initialData(url) {
  const html = await (await fetch(url, { headers: UA })).text();
  const m = html.match(/(?:var ytInitialData|window\["ytInitialData"\])\s*=\s*/);
  if (!m) throw new Error(`ytInitialData not found (${html.length} bytes)`);
  const rest = html.slice(m.index + m[0].length);
  const end = rest.indexOf(";</script>");
  if (end < 0) throw new Error("ytInitialData end marker not found");
  return { html, data: JSON.parse(rest.slice(0, end)) };
}

async function tab(handle, name, videos) {
  const { html, data: first } = await initialData(`https://www.youtube.com/${handle}/${name}?hl=en&gl=US`);
  let data = first;
  collect(data, videos, CHANNELS[handle]);
  const key = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  const version = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1];
  let tok = continuation(data);
  for (let i = 1; i < PAGES && tok && key && version; i++) {
    const res = await fetch(`https://www.youtube.com/youtubei/v1/browse?key=${key}`, {
      method: "POST",
      headers: { ...UA, "Content-Type": "application/json" },
      body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: version, hl: "en", gl: "US" } }, continuation: tok }),
    });
    if (!res.ok) break;
    data = await res.json();
    collect(data, videos, CHANNELS[handle]);
    tok = continuation(data);
  }
}

async function search(query, videos) {
  const { data } = await initialData(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en&gl=US`);
  collect(data, videos, null); // 검색 결과는 영상마다 채널 ID가 있다
}

let current = {};
try {
  current = JSON.parse(readFileSync(OUT, "utf8"));
} catch {
  // 처음 실행
}

const videos = new Map();
let failed = 0;
for (const handle of Object.keys(CHANNELS)) {
  for (const name of TABS) {
    try {
      await tab(handle, name, videos);
    } catch (e) {
      failed++;
      console.warn(`skip ${handle}/${name}: ${e.message}`);
    }
  }
}
if (failed === Object.keys(CHANNELS).length * TABS.length) process.exitCode = 1;

// 시작한 세션 중 영상이 없는 세션을 돌아가며 검색한다(5분마다 실행하면 8개씩, 39개는 25분이면 한 바퀴).
const pending = SESSIONS.filter((s) => !current[s.code] && Date.parse(s.start) <= now);
const offset = pending.length ? Math.floor(now / (5 * 60_000)) % pending.length : 0;
const toSearch = [...pending.slice(offset), ...pending.slice(0, offset)].slice(0, SEARCH_PER_RUN);
// 검색을 빠르게 이어 보내면 YouTube가 리디렉션을 반복해 막으므로 간격을 두고, 막히면(fetch 실패) 이번 실행의 검색을 멈춘다.
// 가끔 결과 데이터가 없는 페이지가 오면 한 번 더 시도하고, 그래도 없으면 그 세션만 건너뛴다.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let searched = 0;
for (const s of toSearch) {
  let error;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      // 세션 코드(예: SNR321)를 알면 코드로 찾는다. 2025년 영상 제목이 "... (SNR201)" 형식이었다.
      await search(catalog[s.code] ? `"re:Invent 2026" ${catalog[s.code]}` : `"${s.title}" re:Invent 2026`, videos);
      error = undefined;
      searched++;
      break;
    } catch (e) {
      error = e;
      if (e.message === "fetch failed") break;
      await sleep(5000);
    }
  }
  if (error) {
    console.warn(`search ${s.code}: ${error.message}`);
    if (error.message === "fetch failed") break;
  }
  await sleep(3000);
}

const candidates = new Map(); // 세션 code -> [{ id, score }]
for (const s of SESSIONS) {
  if (current[s.code]) continue;
  for (const [id, v] of videos) {
    if (!ID_RE.test(id) || !CHANNEL_IDS.has(v.channel)) continue;
    if (v.length != null && v.length < MIN_LENGTH_SEC) continue;
    // 제목에 그 세션의 코드가 단어로 들어 있으면(2026 영상만) 같은 제목만큼 확실하다.
    const code = catalog[s.code];
    const byCode = code && /2026/.test(v.title) && new RegExp(`\\b${code}\\b`).test(v.title) ? 1 : 0;
    const score = byCode || match(s.title, v.title);
    if (score) candidates.set(s.code, [...(candidates.get(s.code) ?? []), { id, score, title: v.title }]);
  }
}
const taken = new Set(Object.values(current));
const claims = new Map(); // 영상 ID -> 맞은 세션 수
for (const list of candidates.values()) for (const c of list) claims.set(c.id, (claims.get(c.id) ?? 0) + 1);
const found = {};
for (const [code, list] of candidates) {
  const best = Math.max(...list.map((c) => c.score));
  const top = list.filter((c) => c.score === best);
  if (top.length !== 1 || claims.get(top[0].id) !== 1 || taken.has(top[0].id)) {
    console.warn(`${code}: 후보가 분명하지 않아 건너뜀 ${JSON.stringify(list)}`);
    continue;
  }
  found[code] = top[0].id;
  console.log(`${code}: ${top[0].id} "${top[0].title}" (일치 ${best.toFixed(2)})`);
}
if (!dry) writeFileSync(OUT, JSON.stringify({ ...current, ...found }, null, 2) + "\n");
console.log(
  `${videos.size} videos scanned, ${searched}/${toSearch.length} sessions searched; ${Object.keys(found).length ? `found: ${JSON.stringify(found)}` : "no new session videos"}`
);
