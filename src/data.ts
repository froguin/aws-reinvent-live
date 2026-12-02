import sessionData from "./sessions.json";
import youtubeIds from "./youtube.json";
import directLinks from "./links.json";
import sessionYoutubeIds from "./session-youtube.json";
import liveStatus from "./live-status.json";

export const LIVE_URL = "https://livefromreinvent.virtual.awsevents.com";
// 키노트는 Amazon Web Services 채널에서 중계된다(Developer Keynote 영상으로 확인).
export const YOUTUBE_CHANNEL_URL = "https://www.youtube.com/@amazonwebservices";
// 채널의 /live 주소는 방송 중이면 그 라이브 영상으로 바로 이동한다.
export const YOUTUBE_LIVE_URL = `${YOUTUBE_CHANNEL_URL}/live`;
export const YOUTUBE_STREAMS_URL = `${YOUTUBE_CHANNEL_URL}/streams`;

export type KeynoteState = "live" | "preshow" | "upcoming" | "done";

export interface Keynote {
  id: string;
  title: string;
  start: string;
  end: string;
  kstLabel: string;
  ptLabel: string;
  speakers: string;
  focus: string;
}

export interface Session {
  code: string;
  title: string;
  type: string;
  topic: string;
  level: string;
  start: string;
  end: string;
  speakers: string[];
  abstract: string;
  url: string; // Live from re:Invent 포털의 세션 영상(media) 주소
}

export const KEYNOTES: Keynote[] = [
  {
    id: "developer-keynote",
    title: "Developer Keynote",
    start: "2026-12-01T12:30:00+09:00",
    end: "2026-12-01T13:45:00+09:00",
    kstLabel: "12/01 (화) 12:30 – 13:45 KST",
    ptLabel: "Mon Nov 30, 7:30 PM – 8:45 PM PT",
    speakers: "Marc Brooker, Clare Liguori, Eric Johnson, Neha Rungta 등",
    focus: "개발자 생산성, 자율 에이전트 구축, AI 기반 코드·서버리스·인프라 혁신",
  },
  {
    id: "ceo-keynote",
    title: "CEO Keynote — Matt Garman",
    start: "2026-12-02T01:30:00+09:00",
    end: "2026-12-02T03:45:00+09:00",
    kstLabel: "12/02 (수) 01:30 – 03:45 KST",
    ptLabel: "Tue Dec 1, 8:30 AM – 10:45 AM PT",
    speakers:
      "Matt Garman (AWS CEO), Peter DeSantis, Sam Altman (OpenAI), Tony Xu (DoorDash), Barbara Karuth-Zelle (Allianz)",
    focus: "AWS 핵심 클라우드·에이전틱 AI 전략 로드맵 및 주요 대형 신서비스 발표",
  },
  {
    id: "data-ai-keynote",
    title: "Data & AI Keynote — Dr. Swami Sivasubramanian",
    start: "2026-12-03T01:30:00+09:00",
    end: "2026-12-03T03:00:00+09:00",
    kstLabel: "12/03 (목) 01:30 – 03:00 KST",
    ptLabel: "Wed Dec 2, 8:30 AM – 10:00 AM PT",
    speakers:
      "Dr. Swami Sivasubramanian, Andy Warfield, Hannes Mühleisen, Francessca Vasquez, Delta Air Lines, Cox Automotive",
    focus: "AI 에이전트 프로덕션 운영, 차세대 데이터베이스·분석 및 컨텍스트 아키텍처",
  },
  {
    id: "partner-keynote",
    title: "Partner Keynote — Dr. Ruba Borno",
    start: "2026-12-03T08:00:00+09:00",
    end: "2026-12-03T09:00:00+09:00",
    kstLabel: "12/03 (목) 08:00 – 09:00 KST",
    ptLabel: "Wed Dec 2, 3:00 PM – 4:00 PM PT",
    speakers: "Dr. Ruba Borno, Matt Garman, Matt Yanchyshyn, Presidio, Marriott International",
    focus: "에이전틱 AI 시대의 파트너 에코시스템 성장 및 공동 고객 혁신 사례",
  },
  {
    id: "tech-innovations-keynote",
    title: "Technology Innovations Keynote — Matt Wood",
    start: "2026-12-04T01:30:00+09:00",
    end: "2026-12-04T03:00:00+09:00",
    kstLabel: "12/04 (금) 01:30 – 03:00 KST",
    ptLabel: "Thu Dec 3, 8:30 AM – 10:00 AM PT",
    speakers: "Matt Wood (CATO), Amy Herzog (CISO), Colm MacCárthaigh, Ron Diamant, Oliver Cameron",
    focus: "프론티어 인프라·보안 아키텍처·코어 엔지니어링 딥다이브",
  },
];

// Live from re:Invent 포털 아젠다(온라인 중계 세션)에서 모은 목록. 키노트는 KEYNOTES에서 따로 관리한다.
// code는 포털 영상 ID(예: 1_fyd70xur)다. 갱신 방법은 README 참고.
export const SESSIONS: Session[] = (sessionData as { sessions: Session[] }).sessions;

export const TOPICS: string[] = Array.from(new Set(SESSIONS.map((s) => s.topic))).sort((a, b) => {
  const ca = SESSIONS.filter((s) => s.topic === a).length;
  const cb = SESSIONS.filter((s) => s.topic === b).length;
  return cb - ca || a.localeCompare(b);
});

const kstDayFmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });
export const kstDay = (iso: string): string => kstDayFmt.format(new Date(iso));

export const KST_DAYS: { key: string; label: string }[] = Array.from(
  new Set(SESSIONS.map((s) => kstDay(s.start)))
)
  .sort()
  .map((key) => {
    const d = new Date(`${key}T00:00:00+09:00`);
    const wd = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", weekday: "short" }).format(d);
    return { key, label: `${key.slice(5).replace("-", "/")} (${wd})` };
  });

// 키노트 YouTube 주소. scripts/sync-youtube.mjs가 찾은 영상 ID가 있으면 그 영상으로 바로 연결하고,
// 없으면 방송 중일 때는 채널 /live(현재 라이브로 바로 이동), 그 외에는 채널 스트림 목록으로 연결한다.
export function keynoteYoutubeUrl(ev: Keynote, state: KeynoteState): string {
  const id = (youtubeIds as Record<string, string>)[ev.id];
  if (id) return `https://www.youtube.com/watch?v=${id}`;
  return state === "live" || state === "preshow" ? YOUTUBE_LIVE_URL : YOUTUBE_STREAMS_URL;
}

// 키노트 한국어 요약. scripts/summarize-keynotes.mjs가 YouTube 자막으로 만들어 src/summaries/<키노트 id>.json에 저장한다.
// 요약 파일은 따로 나눠 빌드되어(지연 로딩) 요약 화면을 열 때만 내려받는다.
export interface SummaryItem {
  text: string;
  t: number[]; // 근거가 되는 영상 시점(초)
}

export interface KeynoteSummary {
  // YouTube 영상으로 만든 요약은 videoId가 있다. Live from re:Invent 포털 녹화본(로그인 필요)으로 만든 세션 요약은
  // source가 "portal"이고 videoId가 없다. 이때 t는 포털 녹화본 기준 시각이며 링크 없이 글자로만 보여준다.
  videoId?: string;
  source?: "portal";
  startSec: number;
  generatedAt: string;
  writer: string;
  verifier: string;
  corrections: number;
  overview: string;
  sections: { title: string; items: SummaryItem[] }[];
  // wn: 같은 출시를 알리는 whats-new.awskr.net 소식의 id(scripts/link-whats-new.mjs가 채운다)
  announcements: { name: string; desc: string; t: number[]; wn?: string }[];
  whatsNewHash?: string;
  // "intro-core"면 각 t가 [배경 시각, 핵심 시각] 또는 [핵심 시각](scripts/retime-summary.mjs)
  timing?: "intro-core";
}

const summaryFiles = import.meta.glob<KeynoteSummary>("./summaries/*.json", { import: "default" });
const summaryFile = (id: string) => summaryFiles[`./summaries/${id}.json`];

export function hasSummary(id: string): boolean {
  return Boolean(summaryFile(id));
}

export function loadSummary(id: string): Promise<KeynoteSummary> | undefined {
  return summaryFile(id)?.();
}

export const summaryHref = (id: string): string => `#summary/${id}`;

// whats-new.awskr.net 소식 퍼머링크(#a/<id>)
export const whatsNewUrl = (id: string): string => `https://whats-new.awskr.net/#a/${id}`;

export function youtubeAt(videoId: string, sec: number): string {
  return `https://www.youtube.com/watch?v=${videoId}&t=${Math.max(0, Math.floor(sec))}s`;
}

export function formatOffset(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

// 키노트별 Live from re:Invent 포털의 영상(media) 주소. src/links.json에 { "ceo-keynote": { "live": "https://livefromreinvent.virtual.awsevents.com/media/..." } }로 넣는다.
// 값이 없으면 포털 첫 화면으로 연결한다. 포털 주소만 허용한다.
export function keynoteLiveUrl(ev: Keynote): string {
  const url = (directLinks as Record<string, { live?: string }>)[ev.id]?.live;
  return url && /^https:\/\/livefromreinvent\.virtual\.awsevents\.com\//.test(url) ? url : LIVE_URL;
}

// 온라인 중계 세션의 YouTube 영상 주소. scripts/sync-session-youtube.mjs가 채우며, 없으면 undefined.
export function sessionYoutubeUrl(code: string): string | undefined {
  const id = (sessionYoutubeIds as Record<string, string>)[code];
  return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : undefined;
}

export function hasYoutubeVideo(ev: Keynote): boolean {
  return Boolean((youtubeIds as Record<string, string>)[ev.id]);
}

export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

// 키노트·세션은 예정 종료 시각을 넘겨 계속 중계되는 일이 잦다(CEO Keynote는 예정 03:45 KST를 넘겨 진행).
// 예정 종료 뒤에도 이 시간만큼은 "진행 중"으로 본다.
export const KEYNOTE_OVERRUN_MS = 45 * 60 * 1000;
export const SESSION_OVERRUN_MS = 15 * 60 * 1000;

// YouTube 다시보기가 확인된 시각(scripts/sync-live-status.mjs가 src/live-status.json에 기록). 키노트는 id, 세션은 code가 키다.
function endedAt(key: string): number | undefined {
  const v = (liveStatus as Record<string, { endedAt?: string }>)[key]?.endedAt;
  return v ? Date.parse(v) : undefined;
}

function sessionEndMs(s: { code: string; end: string }): number {
  return endedAt(s.code) ?? Date.parse(s.end) + SESSION_OVERRUN_MS;
}

export function sessionIsLive(s: { code: string; start: string; end: string }, nowMs: number): boolean {
  return Date.parse(s.start) <= nowMs && nowMs <= sessionEndMs(s);
}

export function sessionIsDone(s: { code: string; end: string }, nowMs: number): boolean {
  return nowMs > sessionEndMs(s);
}

export function keynoteState(ev: Keynote, nowMs: number): KeynoteState {
  const startMs = Date.parse(ev.start);
  // scripts/sync-live-status.mjs가 YouTube에서 실제 종료(다시보기 전환)를 확인했으면 그 시각을, 아니면 예정 종료 + 여유 시간을 쓴다.
  const endMs = endedAt(ev.id) ?? Date.parse(ev.end) + KEYNOTE_OVERRUN_MS;
  const preMs = startMs - 30 * 60 * 1000;
  if (nowMs >= startMs && nowMs <= endMs) return "live";
  if (nowMs >= preMs && nowMs < startMs) return "preshow";
  if (nowMs < preMs) return "upcoming";
  return "done";
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return "LIVE NOW";
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return (days > 0 ? `${days}일 ` : "") + `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function downloadICS(ev: Keynote): void {
  const toIcsUtc = (iso: string) => {
    const d = new Date(iso);
    return (
      d.getUTCFullYear() +
      pad(d.getUTCMonth() + 1) +
      pad(d.getUTCDate()) +
      "T" +
      pad(d.getUTCHours()) +
      pad(d.getUTCMinutes()) +
      "00Z"
    );
  };
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//awskr-net//reInvent 2026//KO",
    "BEGIN:VEVENT",
    `UID:${ev.id}@reinvent.awskr.net`,
    `DTSTART:${toIcsUtc(ev.start)}`,
    `DTEND:${toIcsUtc(ev.end)}`,
    `SUMMARY:AWS re:Invent 2026 — ${ev.title}`,
    `DESCRIPTION:${ev.focus} | 연사: ${ev.speakers} | 시청: ${LIVE_URL}`,
    `URL:${LIVE_URL}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${ev.id}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
