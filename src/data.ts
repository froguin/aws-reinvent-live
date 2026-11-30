export const LIVE_URL = "https://livefromreinvent.virtual.awsevents.com";
export const YOUTUBE_URL = "https://www.youtube.com/@AWSEventsChannel";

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
  track: "ai" | "k8s" | "serverless" | "data";
  trackLabel: string;
  title: string;
  desc: string;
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

export const SESSIONS: Session[] = [
  {
    code: "AIM204 / AIM364",
    track: "ai",
    trackLabel: "AI · Bedrock · AgentCore",
    title: "Modern AI Stack: Bedrock, SageMaker AI & AgentCore 프로덕션 운영",
    desc: "Amazon Bedrock과 SageMaker AI 선택 기준 및 AgentCore 기반 프로덕션 AI 에이전트 배포 패턴",
  },
  {
    code: "AIM340",
    track: "ai",
    trackLabel: "AI · Bedrock · AgentCore",
    title: "Amazon Bedrock AgentCore 기반 엔터프라이즈 고객 에이전트 구축",
    desc: "PepsiCo 등 실제 엔터프라이즈 환경에서 AgentCore를 적용한 자율 고객 대응 아키텍처",
  },
  {
    code: "DAT416",
    track: "ai",
    trackLabel: "AI · Bedrock · AgentCore",
    title: "Aurora, RDS & Bedrock AgentCore 기반 거버넌스 에이전틱 검색",
    desc: "하이브리드 벡터 검색과 데이터베이스 거버넌스를 결합한 프로덕션 에이전틱 RAG 패턴",
  },
  {
    code: "ARC312-R / COM325",
    track: "ai",
    trackLabel: "AI · Bedrock · AgentCore",
    title: "멀티 에이전트 오케스트레이션 vs 코레오그래피",
    desc: "Step Functions와 EventBridge를 활용한 대규모 AgentCore 멀티 에이전트 워크플로 설계 비교",
  },
  {
    code: "CON201",
    track: "k8s",
    trackLabel: "Kubernetes · EKS",
    title: "The Future of Kubernetes on AWS (Amazon EKS 리더십)",
    desc: "멀티 클러스터 플랫폼 엔지니어링, 엣지 실행, 대규모 Amazon EKS 신기능 및 스케일링 전략",
  },
  {
    code: "SVS207",
    track: "serverless",
    trackLabel: "Serverless · Lambda",
    title: "Lambda 신형 실행 모델로 컴퓨트 스택 현대화",
    desc: "Durable Functions, Lambda Managed Instances, Lambda MicroVMs 등 차세대 실행 패러다임",
  },
  {
    code: "API314-R",
    track: "serverless",
    trackLabel: "Serverless · Lambda",
    title: "AWS Lambda Durable Functions 딥다이브",
    desc: "장기 실행·상태 유지 서버리스 워크플로와 AI 에이전트 연동 패턴 심층 해설",
  },
  {
    code: "ANT314",
    track: "data",
    trackLabel: "S3 · Data",
    title: "Amazon S3 Tables & Apache Iceberg 고성능 분석 아키텍처",
    desc: "S3 Tables 기반 레이크하우스 가속화 및 스토리지 티어 비용 최적화 전략",
  },
];

export const TRACK_OPTIONS = [
  { key: "all", label: "전체" },
  { key: "ai", label: "AI · Bedrock · AgentCore" },
  { key: "k8s", label: "Kubernetes · EKS" },
  { key: "serverless", label: "Serverless · Lambda" },
  { key: "data", label: "S3 · Data" },
  { key: "starred", label: "★ 관심 세션" },
] as const;

export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function keynoteState(ev: Keynote, nowMs: number): KeynoteState {
  const startMs = Date.parse(ev.start);
  const endMs = Date.parse(ev.end);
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
