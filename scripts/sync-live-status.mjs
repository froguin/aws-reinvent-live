#!/usr/bin/env node
// 키노트·세션 라이브가 끝나 YouTube 다시보기로 바뀌었는지 확인해 src/live-status.json에 기록한다.
// { "<키노트 id 또는 세션 code>": { "endedAt": "<ISO>" } } 형식이며, 사이트는 이 값이 있으면 그 시각부터 LIVE 표시를 끄고 "종료"로 표시한다.
// (값이 없으면 예정 종료 + 여유 시간까지 "진행 중"으로 본다. src/data.ts의 KEYNOTE_OVERRUN_MS, SESSION_OVERRUN_MS 참고)
// 키노트 종료가 기록되면 scripts/summarize-keynotes.mjs가 그 영상의 자막으로 요약을 만든다.
//
//   node scripts/sync-live-status.mjs [--now=<ISO>]
//
// 영상 ID가 있고, 시작했고, 아직 종료 기록이 없으며, 예정 종료 뒤 3시간이 지나지 않은 키노트·세션만 확인한다.
// 종료 판단: YouTube 영상 정보(liveBroadcastDetails)에 endTimestamp가 생기거나, 라이브 영상이 아닌 다시보기로 바뀐 경우.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const OUT = path("../src/live-status.json");
const youtube = JSON.parse(readFileSync(path("../src/youtube.json"), "utf8"));
const sessionYoutube = JSON.parse(readFileSync(path("../src/session-youtube.json"), "utf8"));
const { sessions } = JSON.parse(readFileSync(path("../src/sessions.json"), "utf8"));
const src = readFileSync(path("../src/data.ts"), "utf8");
const keynotes = [...src.matchAll(/id:\s*"([^"]+-keynote)",[\s\S]*?start:\s*"([^"]+)",\s*end:\s*"([^"]+)"/g)].map((m) => ({
  id: m[1],
  video: youtube[m[1]],
  start: Date.parse(m[2]),
  end: Date.parse(m[3]),
}));
const targets = [
  ...keynotes,
  ...sessions.map((s) => ({ id: s.code, video: sessionYoutube[s.code], start: Date.parse(s.start), end: Date.parse(s.end) })),
];
const nowArg = process.argv.find((a) => a.startsWith("--now="))?.slice(6);
const now = nowArg ? Date.parse(nowArg) : Date.now();
if (Number.isNaN(now)) {
  console.error(`--now 값이 올바른 ISO 형식이 아닙니다: ${nowArg}`);
  process.exit(1);
}

let status = {};
try {
  status = JSON.parse(readFileSync(OUT, "utf8"));
} catch {
  // 처음 실행
}

const due = targets.filter((k) => k.video && !status[k.id]?.endedAt && now >= k.start && now <= k.end + 3 * 3600_000);
if (due.length === 0) {
  console.log("확인할 키노트·세션이 없습니다.");
  process.exit(0);
}

for (const k of due) {
  try {
    const html = await (
      await fetch(`https://www.youtube.com/watch?v=${k.video}&hl=en`, {
        headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US,en;q=0.9" },
      })
    ).text();
    const details = html.match(/"liveBroadcastDetails":(\{[^}]*\})/)?.[1];
    if (!details) {
      console.log(`${k.id}: 라이브 정보 없음, 건너뜀`);
      continue;
    }
    const d = JSON.parse(details);
    if (d.endTimestamp) {
      status[k.id] = { endedAt: new Date(d.endTimestamp).toISOString() };
      console.log(`${k.id}: 종료 ${status[k.id].endedAt}`);
    } else if (d.isLiveNow === false) {
      status[k.id] = { endedAt: new Date(now).toISOString() };
      console.log(`${k.id}: 라이브 아님, 지금 시각으로 종료 기록`);
    } else {
      console.log(`${k.id}: 아직 라이브`);
    }
  } catch (e) {
    console.warn(`${k.id}: 확인 실패 ${e.message}`);
  }
}
writeFileSync(OUT, JSON.stringify(status, null, 2) + "\n");
