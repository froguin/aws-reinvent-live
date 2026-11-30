#!/usr/bin/env node
// AWS Events YouTube 채널의 라이브·예정 스트림 목록에서 키노트 영상 ID를 찾아 src/youtube.json에 저장한다.
// 영상이 아직 올라오지 않았으면 해당 키노트는 비워 두고, 사이트는 채널 /live 주소로 대체한다.
//
//   node scripts/sync-youtube.mjs
//
// 제목에 'keynote'와 키노트별 키워드가 모두 있는 영상만 받아들이고, 여러 개면 가장 위(최신) 영상을 쓴다.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../src/youtube.json", import.meta.url));
const CHANNEL = "https://www.youtube.com/@AWSEventsChannel";
// 키노트 id는 src/data.ts의 KEYNOTES와 같다.
const MATCH = {
  "developer-keynote": [/developer/i],
  "ceo-keynote": [/ceo|garman/i],
  "data-ai-keynote": [/data\s*(&|and)\s*ai|swami/i],
  "partner-keynote": [/partner|borno/i],
  "tech-innovations-keynote": [/technology innovations|tech(nical)? innovations|matt wood/i],
};

async function page(path) {
  const res = await fetch(`${CHANNEL}/${path}?hl=en&gl=US`, {
    headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US,en;q=0.9" },
  });
  if (!res.ok) throw new Error(`YouTube ${path} ${res.status}`);
  const html = await res.text();
  const start = html.indexOf("var ytInitialData = ");
  if (start < 0) throw new Error("ytInitialData not found");
  const json = html.slice(start + "var ytInitialData = ".length);
  return JSON.parse(json.slice(0, json.indexOf(";</script>")));
}

function videos(node, out = []) {
  if (Array.isArray(node)) node.forEach((n) => videos(n, out));
  else if (node && typeof node === "object") {
    if (node.lockupViewModel?.contentId) {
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
const found = {};
for (const path of ["streams", "live"]) {
  try {
    for (const v of videos(await page(path))) {
      if (!/keynote/i.test(v.title)) continue;
      for (const [key, res] of Object.entries(MATCH)) {
        if (!found[key] && res.every((re) => re.test(v.title))) found[key] = v.id;
      }
    }
  } catch (e) {
    console.warn(`skip ${path}: ${e.message}`);
  }
}
const next = { ...current, ...found };
writeFileSync(OUT, JSON.stringify(next, null, 2) + "\n");
console.log(Object.keys(found).length ? `found: ${JSON.stringify(found)}` : "no keynote videos on the channel yet");
