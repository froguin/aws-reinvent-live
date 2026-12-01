#!/usr/bin/env node
// AWS YouTube 채널(Amazon Web Services, AWS Events)의 라이브·예정 스트림 목록에서 키노트 영상 ID를 찾아 src/youtube.json에 저장한다.
// 영상이 아직 올라오지 않았으면 해당 키노트는 비워 두고, 사이트는 채널 /live 주소로 대체한다.
//
//   node scripts/sync-youtube.mjs [--due-only] [--now=<ISO>]
//
// 제목에 'keynote', '2026', 키노트별 키워드가 모두 있는 영상만 받아들인다(지난해 영상 오인 방지).
// 한 영상은 하나의 키노트에만 배정하고, 같은 키노트에 여러 영상이 맞으면 목록에서 가장 위 영상을 쓴다.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../src/youtube.json", import.meta.url));
// 키노트는 'Amazon Web Services' 채널에서 중계된다(Developer Keynote 확인). AWS Events 채널도 함께 본다.
const CHANNELS = ["https://www.youtube.com/@amazonwebservices", "https://www.youtube.com/@AWSEventsChannel"];
// 키노트 id는 src/data.ts의 KEYNOTES와 같다.
const ID_RE = /^[\w-]{11}$/;
const MATCH = {
  "developer-keynote": [/\bdeveloper\b/i],
  "ceo-keynote": [/\bceo\b|garman/i],
  "data-ai-keynote": [/data\s*(&|and)\s*ai|swami/i],
  "partner-keynote": [/\bpartner\b|borno/i],
  "tech-innovations-keynote": [/technology innovations|tech(nical)? innovations|matt wood/i],
};

async function page(channel, path) {
  const res = await fetch(`${channel}/${path}?hl=en&gl=US`, {
    headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US,en;q=0.9" },
  });
  if (!res.ok) throw new Error(`YouTube ${path} ${res.status}`);
  const html = await res.text();
  const start = html.indexOf("var ytInitialData = ");
  if (start < 0) throw new Error("ytInitialData not found");
  const json = html.slice(start + "var ytInitialData = ".length);
  const end = json.indexOf(";</script>");
  if (end < 0) throw new Error("ytInitialData end marker not found");
  return JSON.parse(json.slice(0, end));
}

function videos(node, out = []) {
  if (Array.isArray(node)) node.forEach((n) => videos(n, out));
  else if (node && typeof node === "object") {
    if (node.lockupViewModel?.contentId && node.lockupViewModel.contentType === "LOCKUP_CONTENT_TYPE_VIDEO") {
      out.push({
        id: node.lockupViewModel.contentId,
        title: node.lockupViewModel.metadata?.lockupMetadataViewModel?.title?.content ?? "",
      });
    }
    if (node.videoRenderer?.videoId) {
      out.push({
        id: node.videoRenderer.videoId,
        title: (node.videoRenderer.title?.runs ?? []).map((r) => r.text).join(""),
      });
    }
    // 같은 영상이 여러 위치에 나와도 한 번만 담는다
    Object.values(node).forEach((n) => videos(n, out));
  }
  return out;
}

let current = {};
try {
  current = JSON.parse(readFileSync(OUT, "utf8"));
} catch {
  // 처음 실행
}

// --due-only: 영상 ID가 아직 없는 키노트 중 '시작 45분 전 ~ 종료' 구간에 든 것이 있을 때만 채널을 확인한다.
// 영상을 찾은 키노트는 youtube.json에 들어가므로 이후에는 확인하지 않는다(자동 중단).
// 시험용으로 --now=<ISO 시각>을 줄 수 있다.
let allowed = null; // --due-only에서는 확인 대상 키노트의 영상만 받아들인다(이미 있는 ID를 덮어쓰지 않음)
if (process.argv.includes("--due-only")) {
  const nowArg = process.argv.find((a) => a.startsWith("--now="))?.slice(6);
  const now = nowArg ? Date.parse(nowArg) : Date.now();
  if (Number.isNaN(now)) {
    console.error(`--now 값이 올바른 ISO 형식이 아닙니다: ${nowArg}`);
    process.exit(1);
  }
  const src = readFileSync(fileURLToPath(new URL("../src/data.ts", import.meta.url)), "utf8");
  const keynotes = [...src.matchAll(/id:\s*"([^"]+-keynote)",[\s\S]*?start:\s*"([^"]+)",\s*end:\s*"([^"]+)"/g)].map(
    (m) => ({ id: m[1], start: Date.parse(m[2]), end: Date.parse(m[3]) })
  );
  if (keynotes.length === 0) {
    console.warn("data.ts에서 키노트 일정을 읽지 못해 전체를 확인합니다.");
  } else {
    const due = keynotes.filter((k) => !current[k.id] && now >= k.start - 45 * 60_000 && now <= k.end);
    if (due.length === 0) {
      console.log("확인할 키노트가 없습니다(시작 45분 전 전이거나 종료 후이거나 영상이 이미 있음).");
      process.exit(0);
    }
    allowed = new Set(due.map((k) => k.id));
    console.log(`확인 대상: ${due.map((k) => k.id).join(", ")}`);
  }
}
const found = {};
let failed = 0;
for (const [channel, path] of CHANNELS.flatMap((c) => ["streams", "live"].map((p) => [c, p]))) {
  try {
    const seen = new Set();
    for (const v of videos(await page(channel, path))) {
      if (seen.has(v.id)) continue;
      seen.add(v.id);
      if (!ID_RE.test(v.id) || !/keynote/i.test(v.title) || !/2026/.test(v.title)) continue;
      const key = Object.keys(MATCH).find((k) => MATCH[k].every((re) => re.test(v.title)));
      // 이미 저장된 ID(직접 넣은 것 포함)는 덮어쓰지 않는다.
      if (key && !found[key] && !current[key] && (!allowed || allowed.has(key))) found[key] = v.id;
    }
  } catch (e) {
    failed++;
    console.warn(`skip ${channel}/${path}: ${e.message}`);
  }
}
if (failed === CHANNELS.length * 2) process.exitCode = 1; // 모든 페이지를 읽지 못함
// 잘못 저장된 ID는 src/youtube.json에서 직접 지운다.
const next = { ...current, ...found };
writeFileSync(OUT, JSON.stringify(next, null, 2) + "\n");
console.log(Object.keys(found).length ? `found: ${JSON.stringify(found)}` : "no keynote videos on the channel yet");
