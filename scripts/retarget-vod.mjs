#!/usr/bin/env node
// 키노트 라이브 영상이 비공개로 바뀌면 같은 키노트의 다시보기(VOD) 영상으로 갈아 끼우고,
// 요약(src/summaries/<id>.json)의 영상 시각을 새 영상 기준으로 옮긴다.
//
//   node scripts/retarget-vod.mjs [--max=1] [--dry-run]
//
// 1. src/youtube.json의 영상을 YouTube에서 확인한다. 재생할 수 있으면 그대로 둔다.
// 2. 재생할 수 없으면(비공개·삭제) Amazon Web Services·AWS Events 채널의 동영상·스트림 목록에서
//    제목이 같은 키노트를 찾아(sync-youtube.mjs와 같은 규칙) 재생 가능하고 라이브가 아닌 영상으로 바꾼다.
// 3. 요약이 옛 영상 기준이면 시각을 옮긴다. 라이브와 다시보기는 앞부분 길이만 다르고 본편은 같다
//    (2026-12-02 Developer·CEO 키노트에서 확인: 신규 발표 위치가 고정 차이 ±30초 안에서 맞음).
//    차이 = 요약의 startSec(라이브에서 첫 "Please welcome") - 다시보기의 첫 "Please welcome".
//    신규 발표 이름을 다시보기 자막에서 찾아 차이가 맞는지 확인하고, 맞지 않으면 요약은 그대로 두고 경고한다.
//
// 바뀐 요약 파일 경로를 한 줄에 하나씩 출력한다(예약 작업이 apply-sync로 영상 ID와 함께 넘긴다).
// --max=N: 한 번에 옮길 요약 수(예약 작업은 1. apply-sync 한 번에 요약 하나만 넘기기 때문).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const YT = path("../src/youtube.json");
const DIR = path("../src/summaries/");
const args = process.argv.slice(2);
const max = Number(args.find((a) => a.startsWith("--max="))?.slice(6) || Infinity);
const dry = args.includes("--dry-run");
const CHANNELS = ["https://www.youtube.com/@amazonwebservices", "https://www.youtube.com/@AWSEventsChannel"];
const MATCH = {
  "developer-keynote": [/\bdeveloper\b/i],
  "ceo-keynote": [/\bceo\b|garman/i],
  "data-ai-keynote": [/data\s*(&|and)\s*ai|swami/i],
  "partner-keynote": [/\bpartner\b|borno/i],
  "tech-innovations-keynote": [/technology innovations|tech(nical)? innovations|matt wood/i],
};
const TOLERANCE = 45; // 초. 자막 줄 단위와 키워드 위치 차이를 감안한 허용 폭
const log = (...a) => console.error(...a);

async function fetchText(url, init) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${url.split("?")[0]} ${res.status}`);
  return res.text();
}
async function player(videoId) {
  const page = await fetchText(`https://www.youtube.com/watch?v=${videoId}&hl=en`, {
    headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US" },
  });
  const key = page.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  if (!key) throw new Error("YouTube API 키를 찾지 못했습니다");
  return JSON.parse(await fetchText(`https://www.youtube.com/youtubei/v1/player?key=${key}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip" },
    body: JSON.stringify({ context: { client: { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 30, hl: "en" } }, videoId }),
  }));
}
const playable = (p) => p.playabilityStatus?.status === "OK";
const decode = (s) => s.replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
  .replace(/\s+/g, " ").trim();
async function captionLines(p) {
  const en = (p.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []).filter((t) => t.languageCode?.startsWith("en"));
  const track = en.find((t) => t.kind !== "asr") ?? en[0];
  if (!track) return [];
  const xml = await fetchText(track.baseUrl);
  return [...xml.matchAll(/<p t="(\d+)"[^>]*>([\s\S]*?)<\/p>/g)]
    .map((m) => ({ sec: Number(m[1]) / 1000, text: decode(m[2]) })).filter((l) => l.text);
}

async function channelVideos() {
  const out = [];
  for (const c of CHANNELS) for (const tab of ["videos", "streams"]) {
    try {
      const html = await fetchText(`${c}/${tab}?hl=en&gl=US`, { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US,en;q=0.9" } });
      const mk = html.match(/(?:var ytInitialData|window\["ytInitialData"\])\s*=\s*/);
      if (!mk) throw new Error("ytInitialData not found");
      const j = html.slice(mk.index + mk[0].length);
      if (j.indexOf(";</script>") < 0) throw new Error("ytInitialData end marker not found");
      const walk = (n) => {
        if (Array.isArray(n)) return n.forEach(walk);
        if (!n || typeof n !== "object") return;
        if (n.lockupViewModel?.contentId) out.push({ id: n.lockupViewModel.contentId, title: n.lockupViewModel.metadata?.lockupMetadataViewModel?.title?.content ?? "" });
        if (n.videoRenderer?.videoId) out.push({ id: n.videoRenderer.videoId, title: (n.videoRenderer.title?.runs ?? []).map((r) => r.text).join("") });
        Object.values(n).forEach(walk);
      };
      walk(JSON.parse(j.slice(0, j.indexOf(";</script>"))));
    } catch (e) { log(`skip ${c}/${tab}: ${e.message}`); }
  }
  return out;
}

// 채널 탭 첫 화면에 없을 때(채널이 하루 수십 개를 올려 밀려남) YouTube 검색으로 찾는다.
// 두 AWS 채널이 올린 영상만 받는다.
const CHANNEL_IDS = new Set(["UCd6MoB9NC6uYN2grvUNT-Zg", "UCdoadna9HFHsxXWhafhNvKw"]);
const SEARCH = {
  "developer-keynote": "Developer Keynote",
  "ceo-keynote": "CEO Keynote",
  "data-ai-keynote": "Data & AI Keynote",
  "partner-keynote": "Partner Keynote",
  "tech-innovations-keynote": "Technology Innovations Keynote",
};
async function searchVideos(key) {
  const q = `"AWS re:Invent 2026" ${SEARCH[key] ?? key}`;
  try {
    const html = await fetchText(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=en&gl=US`, {
      headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US,en;q=0.9" },
    });
    const m = html.match(/(?:var ytInitialData|window\["ytInitialData"\])\s*=\s*/);
    if (!m) throw new Error("ytInitialData not found");
    const j = html.slice(m.index + m[0].length);
    const out = [];
    const walk = (n) => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (!n || typeof n !== "object") return;
      const v = n.videoRenderer;
      if (v?.videoId && CHANNEL_IDS.has(v.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId)) {
        out.push({ id: v.videoId, title: (v.title?.runs ?? []).map((r) => r.text).join("") });
      }
      Object.values(n).forEach(walk);
    };
    walk(JSON.parse(j.slice(0, j.indexOf(";</script>"))));
    return out;
  } catch (e) {
    log(`search ${key}: ${e.message}`);
    return [];
  }
}

// 다시보기 기준 시각 = 라이브 시각 - offset
// 일괄로 옮긴 시각은 항목마다 조금씩 어긋날 수 있어 timing 표시를 지운다. 예약 작업은 timing이 없는 키노트 요약을
// 새 영상 자막으로 다시 맞춘다(Summarize 워크플로 retime, retime-summary.mjs가 timing을 다시 넣는다).
function shift({ timing: _timing, ...summary }, offset, length, videoId, startSec) {
  const move = (t) => t.map((x) => Math.round(x - offset)).filter((x) => x >= 0 && x <= length + 60);
  return {
    ...summary,
    videoId,
    startSec,
    sections: summary.sections.map((s) => ({ ...s, items: s.items.map((it) => ({ ...it, t: move(it.t) })) })),
    announcements: summary.announcements.map((a) => ({ ...a, t: move(a.t) })),
  };
}

const STOP = new Set(["amazon", "aws", "and", "the", "for", "with", "new", "ec2", "of", "on", "now"]);
function verify(summary, offset, lines) {
  const diffs = [];
  for (const a of summary.announcements) {
    const toks = (a.name.match(/[A-Za-z][A-Za-z0-9.-]{2,}/g) || []).filter((w) => !STOP.has(w.toLowerCase()));
    if (!toks.length || !a.t.length) continue;
    const want = a.t[0] - offset;
    const hits = lines.filter((l) => Math.abs(l.sec - want) <= 240 && toks.some((w) => l.text.toLowerCase().includes(w.toLowerCase())));
    if (!hits.length) continue;
    const best = hits.reduce((p, l) => (Math.abs(l.sec - want) < Math.abs(p.sec - want) ? l : p));
    diffs.push(a.t[0] - best.sec - offset);
  }
  diffs.sort((x, y) => x - y);
  const median = diffs.length ? diffs[Math.floor(diffs.length / 2)] : null;
  return { checked: diffs.length, median, ok: diffs.length >= Math.min(2, summary.announcements.length) && median != null && Math.abs(median) <= TOLERANCE };
}

const youtube = JSON.parse(readFileSync(YT, "utf8"));
let videos = null;
let changedYoutube = false;
const changed = [];
for (const [key, id] of Object.entries(youtube)) {
  if (changed.length >= max) break;
  let p;
  try { p = await player(id); } catch (e) { log(`${key}: 확인 실패 ${e.message}`); continue; }
  if (!playable(p)) {
    log(`${key}: ${id} 재생 불가(${p.playabilityStatus?.status}), 다시보기 영상을 찾습니다`);
    videos ??= await channelVideos();
    const fits = (v) => v.id !== id && /keynote/i.test(v.title) && /2026/.test(v.title)
      && /re:?invent/i.test(v.title) && (MATCH[key] || []).every((re) => re.test(v.title));
    let pool = videos.filter(fits);
    if (!pool.length) pool = (await searchVideos(key)).filter(fits);
    const cands = [...new Map(pool.map((v) => [v.id, v])).values()];
    let next = null;
    for (const c of cands) {
      const q = await player(c.id).catch(() => null);
      if (q && playable(q) && !q.videoDetails?.isLive && !q.videoDetails?.isUpcoming) { next = c; break; }
    }
    if (!next) { log(`${key}: 대체할 다시보기 영상이 아직 없습니다`); continue; }
    log(`${key}: ${id} -> ${next.id} (${next.title})`);
    youtube[key] = next.id;
    changedYoutube = true;
    // 뒤에서 실패해도 영상 ID와 요약이 어긋나지 않게 바로 저장한다.
    if (!dry) writeFileSync(YT, JSON.stringify(youtube, null, 2) + "\n");
  }
  const file = join(DIR, `${key}.json`);
  if (!existsSync(file)) continue;
  const summary = JSON.parse(readFileSync(file, "utf8"));
  if (summary.videoId === youtube[key]) continue;
  let q, lines;
  try {
    q = playable(p) && youtube[key] === id ? p : await player(youtube[key]);
    lines = await captionLines(q);
  } catch (e) { log(`${key}: 새 영상 자막을 받지 못했습니다 ${e.message}`); continue; }
  // 본편 시작 후보: 앞 30분 안의 "Please welcome"(두 줄에 나뉜 경우는 "welcome"이 있는 줄 시각).
  // 사회자가 여러 번 부를 수 있어 후보마다 신규 발표 위치로 확인하고 오차가 가장 작은 것을 쓴다.
  const cands = [];
  lines.forEach((l, i) => {
    if (l.sec > 30 * 60) return;
    if (/please\s+welcome/i.test(l.text)) cands.push(l);
    else if (/please\s*$/i.test(l.text) && /^\W*welcome/i.test(lines[i + 1]?.text ?? "")) cands.push(lines[i + 1]);
  });
  const tried = cands.map((w) => ({ w, offset: summary.startSec - w.sec }))
    .map((c) => ({ ...c, v: verify(summary, c.offset, lines) }))
    .filter((c) => c.v.median != null)
    .sort((a, b) => Math.abs(a.v.median) - Math.abs(b.v.median));
  if (!tried.length) { log(`${key}: 새 영상에서 본편 시작("Please welcome")을 찾지 못해 요약 시각을 옮기지 않습니다`); continue; }
  const { w: welcome, offset, v } = tried[0];
  log(`${key}: 시각 차이 ${offset.toFixed(1)}초, 신규 발표 ${v.checked}건 확인, 중앙값 오차 ${v.median}초`);
  if (!v.ok) { log(`${key}: 확인 결과가 맞지 않아 요약 시각을 옮기지 않습니다`); continue; }
  const next = shift(summary, offset, Number(q.videoDetails?.lengthSeconds || 0), youtube[key], Math.floor(welcome.sec));
  if (!dry) writeFileSync(file, JSON.stringify(next, null, 2) + "\n");
  changed.push(file);
  console.log(file);
}
if (changedYoutube && !dry) writeFileSync(YT, JSON.stringify(youtube, null, 2) + "\n");
