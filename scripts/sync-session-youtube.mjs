#!/usr/bin/env node
// 온라인 중계 세션(src/sessions.json)의 YouTube 영상을 AWS 채널 목록에서 제목으로 찾아 src/session-youtube.json에 저장한다.
// { "<세션 code>": "<YouTube 영상 ID>" } 형식이며, 이미 저장된 ID(직접 넣은 것 포함)는 덮어쓰지 않는다.
//
//   node scripts/sync-session-youtube.mjs
//
// 채널 목록의 라이브·스트림·동영상 탭을 몇 페이지씩 읽는다. 세션 제목(정규화)이 영상 제목에 그대로 들어 있을 때만 받아들인다.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../src/session-youtube.json", import.meta.url));
const SESSIONS = JSON.parse(readFileSync(fileURLToPath(new URL("../src/sessions.json", import.meta.url)), "utf8")).sessions;
const CHANNELS = ["@amazonwebservices", "@AWSEventsChannel"];
const TABS = ["live", "streams", "videos"];
const PAGES = 4; // 첫 화면 + 이어보기 3번
const UA = { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US,en;q=0.9" };
const ID_RE = /^[\w-]{11}$/;

const norm = (s) =>
  s
    .toLowerCase()
    .replace(/[’'"“”]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function collect(node, out) {
  if (Array.isArray(node)) node.forEach((n) => collect(n, out));
  else if (node && typeof node === "object") {
    const l = node.lockupViewModel;
    if (l?.contentId && l.contentType === "LOCKUP_CONTENT_TYPE_VIDEO") {
      out.set(l.contentId, l.metadata?.lockupMetadataViewModel?.title?.content ?? "");
    }
    const v = node.videoRenderer || node.gridVideoRenderer;
    if (v?.videoId) out.set(v.videoId, (v.title?.runs ?? []).map((r) => r.text).join("") || v.title?.simpleText || "");
    Object.values(node).forEach((n) => collect(n, out));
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

async function tab(channel, name, videos) {
  const html = await (await fetch(`https://www.youtube.com/${channel}/${name}?hl=en&gl=US`, { headers: UA })).text();
  const start = html.indexOf("var ytInitialData = ");
  if (start < 0) throw new Error("ytInitialData not found");
  const rest = html.slice(start + "var ytInitialData = ".length);
  const end = rest.indexOf(";</script>");
  if (end < 0) throw new Error("ytInitialData end marker not found");
  let data = JSON.parse(rest.slice(0, end));
  collect(data, videos);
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
    collect(data, videos);
    tok = continuation(data);
  }
}

let current = {};
try {
  current = JSON.parse(readFileSync(OUT, "utf8"));
} catch {
  // 처음 실행
}

const videos = new Map();
let failed = 0;
for (const channel of CHANNELS) {
  for (const name of TABS) {
    try {
      await tab(channel, name, videos);
    } catch (e) {
      failed++;
      console.warn(`skip ${channel}/${name}: ${e.message}`);
    }
  }
}
if (failed === CHANNELS.length * TABS.length) process.exitCode = 1;

const found = {};
for (const s of SESSIONS) {
  if (current[s.code]) continue;
  const title = norm(s.title);
  if (title.length < 12) continue; // 너무 짧은 제목은 오인 위험
  for (const [id, t] of videos) {
    if (ID_RE.test(id) && norm(t).includes(title)) {
      found[s.code] = id;
      break;
    }
  }
}
writeFileSync(OUT, JSON.stringify({ ...current, ...found }, null, 2) + "\n");
console.log(`${videos.size} videos scanned; ${Object.keys(found).length ? `found: ${JSON.stringify(found)}` : "no new session videos"}`);
