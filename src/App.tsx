import React, { memo, useEffect, useMemo, useState } from "react";
import { applyMode, Mode } from "@cloudscape-design/global-styles";
import ContentLayout from "@cloudscape-design/components/content-layout";
import Header from "@cloudscape-design/components/header";
import Container from "@cloudscape-design/components/container";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Cards from "@cloudscape-design/components/cards";
import Button from "@cloudscape-design/components/button";
import NavigableGroup from "@cloudscape-design/components/navigable-group";
import Box from "@cloudscape-design/components/box";
import Badge from "@cloudscape-design/components/badge";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Link from "@cloudscape-design/components/link";
import Input from "@cloudscape-design/components/input";
import Select from "@cloudscape-design/components/select";
import Pagination from "@cloudscape-design/components/pagination";
import {
  KEYNOTES,
  KEYNOTE_OVERRUN_MS,
  SESSIONS,
  TOPICS,
  KST_DAYS,
  LIVE_URL,
  YOUTUBE_STREAMS_URL,
  kstDay,
  keynoteYoutubeUrl,
  hasYoutubeVideo,
  hasSummary,
  loadSummary,
  summaryHref,
  keynoteLiveUrl,
  keynoteState,
  sessionIsLive,
  sessionIsDone,
  sessionYoutubeUrl,
  formatCountdown,
  downloadICS,
  type Keynote,
  type KeynoteState,
} from "./data";
import SummaryView, { type SummaryTarget } from "./SummaryView";

const STAR_KEY = "reinvent2026_starred_sessions";
const PAGE_SIZE = 12;

function useTheme(): ["light" | "dark", () => void] {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    applyMode(theme === "dark" ? Mode.Dark : Mode.Light);
  }, [theme]);

  const toggle = () =>
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      localStorage.setItem("theme", next);
      return next;
    });

  return [theme, toggle];
}

function loadStarred(): Set<string> {
  try {
    // 예전 수동 목록의 세션 코드는 카탈로그에 없으므로 현재 카탈로그에 있는 코드만 남긴다.
    const known = new Set(SESSIONS.map((s) => s.code));
    return new Set((JSON.parse(localStorage.getItem(STAR_KEY) || "[]") as string[]).filter((c) => known.has(c)));
  } catch {
    return new Set();
  }
}

function StateIndicator({ state }: { state: KeynoteState }) {
  if (state === "live") {
    return (
      <span className="live-badge" role="status">
        <span className="live-dot" aria-hidden="true" />
        LIVE NOW
      </span>
    );
  }
  if (state === "preshow") {
    return <StatusIndicator type="pending">프리쇼 진행 중 (30분 전)</StatusIndicator>;
  }
  if (state === "upcoming") {
    return <StatusIndicator type="info">예정</StatusIndicator>;
  }
  return <StatusIndicator type="stopped">종료 · 온디맨드</StatusIndicator>;
}

const kstFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const ptFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  month: "short",
  day: "2-digit",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function sessionTime(s: { start: string; end: string }, zone: "kst" | "pt"): string {
  const tz = zone === "kst" ? "Asia/Seoul" : "America/Los_Angeles";
  const day = new Intl.DateTimeFormat(zone === "kst" ? "ko-KR" : "en-US", {
    timeZone: tz,
    month: zone === "kst" ? "2-digit" : "short",
    day: "2-digit",
    weekday: "short",
  }).format(new Date(s.start));
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day} ${hm.format(new Date(s.start))} – ${hm.format(new Date(s.end))} ${zone === "kst" ? "KST" : "PT"}`;
}

// 주소의 #summary/<키노트 id 또는 세션 code>로 요약 화면을 연다(공유 가능한 주소).
function useSummaryRoute(): SummaryTarget | undefined {
  const read = (): SummaryTarget | undefined => {
    const id = window.location.hash.match(/^#summary\/([\w-]+)$/)?.[1];
    if (!id || !hasSummary(id)) return undefined;
    const k = KEYNOTES.find((x) => x.id === id);
    if (k) return { id, title: k.title, description: `${k.kstLabel} · ${k.speakers}` };
    const s = SESSIONS.find((x) => x.code === id);
    if (s) return { id, title: s.title, description: [`${s.type} · ${sessionTime(s, "kst")}`, ...s.speakers].join(" · "), portalUrl: s.url };
    return undefined;
  };
  const [keynote, setKeynote] = useState(read);
  useEffect(() => {
    const onHash = () => setKeynote(read());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return keynote;
}

function Footer() {
  return (
    <footer className="page-foot">
      <div className="foot-row">
        <Box variant="small" color="text-body-secondary">
          AWS re:Invent 2026 키노트 요약 &amp; 다시보기 · 비공식 프로젝트이며 AWS와 무관합니다.
        </Box>
        <SpaceBetween direction="horizontal" size="m">
          <Link href="https://reinvent.awsevents.com/" external variant="secondary" fontSize="body-s">
            공식 사이트
          </Link>
          <Link href={LIVE_URL} external variant="secondary" fontSize="body-s">
            가상 라이브 포털
          </Link>
          <Link href="https://whats-new.awskr.net/" external variant="secondary" fontSize="body-s">
            AWS What&apos;s New KR
          </Link>
          <Link href="https://bedrock-compare.awskr.net/" external variant="secondary" fontSize="body-s">
            Bedrock 비용 비교
          </Link>
          <Link href="https://github.com/froguin/aws-reinvent-live" external variant="secondary" fontSize="body-s">
            GitHub
          </Link>
        </SpaceBetween>
      </div>
    </footer>
  );
}

// 행사가 끝나 키노트가 모두 종료된 뒤 첫 화면에 보여주는 요약 모음.
// 요약 본문은 원래 요약 화면을 열 때만 내려받으므로, 여기서도 카드에 필요한 overview만 지연 로딩한다.
const ArchiveHighlights = memo(function ArchiveHighlights() {
  const [overviews, setOverviews] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const items = useMemo(() => KEYNOTES.filter((ev) => hasSummary(ev.id)), []);

  useEffect(() => {
    let cancelled = false;
    for (const ev of items) {
      const pending = loadSummary(ev.id);
      if (!pending) continue;
      pending
        .then((summary) => {
          if (!cancelled) setOverviews((prev) => ({ ...prev, [ev.id]: summary.overview }));
        })
        .catch(() => {
          // 요약을 불러오지 못해도 카드의 요약 보기 링크는 그대로 쓸 수 있다.
          if (!cancelled) setFailed((prev) => ({ ...prev, [ev.id]: true }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [items]);

  if (items.length === 0) return null;

  const excerpt = (id: string) => {
    const text = overviews[id];
    if (text) return text.length > 180 ? `${text.slice(0, 180).trimEnd()}…` : text;
    return failed[id]
      ? "요약 미리보기를 불러오지 못했습니다. 요약 보기에서 전체 내용을 확인하세요."
      : "요약을 불러오는 중…";
  };

  return (
    <Container
      header={
        <Header
          variant="h2"
          counter={`(${items.length})`}
          description="행사 기간 발표된 5대 공식 키노트를 한국어 요약으로 빠르게 훑어보세요. 각 카드에서 요약을 열거나 전체 영상을 다시 볼 수 있습니다."
        >
          키노트 요약으로 다시보기
        </Header>
      }
    >
      <Cards
        cardsPerRow={[
          { cards: 1 },
          { minWidth: 560, cards: 2 },
          { minWidth: 1100, cards: 3 },
        ]}
        items={items}
        trackBy="id"
        cardDefinition={{
          header: (ev) => (
            <SpaceBetween size="xxs">
              <Badge color="green">한국어 요약</Badge>
              <Box variant="h3" fontWeight="bold">
                {ev.title}
              </Box>
              <Box variant="small" color="text-body-secondary">
                {ev.kstLabel} · {ev.speakers}
              </Box>
            </SpaceBetween>
          ),
          sections: [
            {
              id: "overview",
              header: "한눈에 보기",
              content: (ev) => (
                <Box variant="p">
                  <span aria-live="polite">{excerpt(ev.id)}</span>
                </Box>
              ),
            },
            {
              id: "actions",
              content: (ev) => (
                <div className="keynote-actions">
                  <Button variant="primary" href={summaryHref(ev.id)} ariaLabel={`${ev.title} 요약 보기`}>
                    요약 보기
                  </Button>
                  <Button
                    href={keynoteYoutubeUrl(ev, "done")}
                    target="_blank"
                    iconName="external"
                    iconAlign="right"
                    ariaLabel={`${ev.title} ${hasYoutubeVideo(ev) ? "YouTube 다시보기" : "YouTube 채널"}`}
                  >
                    {hasYoutubeVideo(ev) ? "YouTube 다시보기" : "YouTube 채널"}
                  </Button>
                </div>
              ),
            },
          ],
        }}
      />
    </Container>
  );
});

export default function App() {
  const [theme, toggleTheme] = useTheme();
  const summaryKeynote = useSummaryRoute();
  const [now, setNow] = useState(() => new Date());
  const [tzMode, setTzMode] = useState<"kst" | "pt">("kst");
  const [activeDay, setActiveDay] = useState<string>("all");
  const [activeTopic, setActiveTopic] = useState<string>("all");
  const [starredOnly, setStarredOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [starred, setStarred] = useState<Set<string>>(loadStarred);

  // 마지막 키노트의 예정 종료(+여유 시간)가 지나면 아카이브 상태가 확정되므로 1초 타이머를 멈춘다.
  const archiveAfterMs = useMemo(() => Math.max(...KEYNOTES.map((ev) => Date.parse(ev.end))) + KEYNOTE_OVERRUN_MS, []);
  useEffect(() => {
    if (Date.now() > archiveAfterMs) return;
    const id = window.setInterval(() => {
      const next = new Date();
      setNow(next);
      if (next.getTime() > archiveAfterMs) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [archiveAfterMs]);

  const toggleStar = (code: string) => {
    setStarred((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      try {
        localStorage.setItem(STAR_KEY, JSON.stringify(Array.from(next)));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const nowMs = now.getTime();
  const featured = useMemo(
    () =>
      KEYNOTES.find((ev) => {
        const st = keynoteState(ev, nowMs);
        return st === "live" || st === "preshow" || st === "upcoming";
      }),
    [nowMs]
  );

  const featuredState = featured ? keynoteState(featured, nowMs) : "done";
  // 모든 키노트가 끝나면 라이브 일정 대신 아카이브(요약·다시보기) 화면으로 보여준다.
  const isArchive = !featured;

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SESSIONS.filter((s) => {
      if (starredOnly && !starred.has(s.code)) return false;
      if (activeDay !== "all" && kstDay(s.start) !== activeDay) return false;
      if (activeTopic !== "all" && s.topic !== activeTopic) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.abstract.toLowerCase().includes(q) ||
        s.topic.toLowerCase().includes(q) ||
        s.speakers.some((sp) => sp.toLowerCase().includes(q))
      );
    });
  }, [activeDay, activeTopic, starredOnly, query, starred]);

  const pageCount = Math.max(1, Math.ceil(filteredSessions.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pagedSessions = filteredSessions.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const showPTFirst = tzMode === "pt";

  return (
    <>
      <header id="top-nav">
        <a className="top-nav-brand" href="/" aria-label={isArchive ? "AWS re:Invent 2026 아카이브 홈" : "AWS re:Invent 2026 라이브 홈"}>
          <img src="/favicon.svg" alt="" aria-hidden="true" className="top-nav-logo" />
          <span className="top-nav-product">{isArchive ? "AWS re:Invent 2026 아카이브" : "AWS re:Invent 2026 라이브"}</span>
        </a>
        <div className="top-nav-aside">
          {isArchive ? (
            <span className="top-nav-archive-note">행사 종료 · 다시보기</span>
          ) : (
          <div className="top-nav-clocks" aria-label="현재 시각">
            <span className="top-nav-clock-item">
              <span className="top-nav-clock-label">KST</span>
              <span className="top-nav-clock-val">{kstFmt.format(now)}</span>
            </span>
            <span className="top-nav-clock-item top-nav-clock-pt">
              <span className="top-nav-clock-label">PT</span>
              <span className="top-nav-clock-val">{ptFmt.format(now)}</span>
            </span>
          </div>
          )}
          <Button
            variant="icon"
            iconSvg={
              theme === "dark" ? (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="20" height="20" aria-hidden="true">
                  <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="20" height="20" aria-hidden="true">
                  <circle cx="10" cy="10" r="4" />
                  <path d="M10 1v2m0 14v2m-7-9H1m18 0h-2m-1.3-5.3l-1.4 1.4M5.7 14.3l-1.4 1.4m0-11.4l1.4 1.4m8.6 8.6l1.4 1.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              )
            }
            ariaLabel={theme === "dark" ? "밝은 테마로 전환" : "어두운 테마로 전환"}
            onClick={toggleTheme}
          />
        </div>
      </header>

      <main className="page-main">
        {summaryKeynote ? (
          <SpaceBetween size="l">
            <SummaryView target={summaryKeynote} />
            <Footer />
          </SpaceBetween>
        ) : (
        <ContentLayout
          disableOverlap
          header={
            <Header
              variant="h1"
              description={
                isArchive
                  ? "Nov 30 – Dec 4, 2026 · 행사 종료 · 5대 공식 키노트 한국어 요약과 온디맨드 다시보기"
                  : "Nov 30 – Dec 4, 2026 · Las Vegas & Live from re:Invent (무료 스트리밍 · 8개 언어 자막 지원)"
              }
              actions={
                <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                  <NavigableGroup
                    navigationDirection="horizontal"
                    getItemKey={(el) => el.dataset.key || el.textContent || ""}
                  >
                    <div className="toggle-row toggle-row-segmented" role="group" aria-label="시간대 표시 기준">
                      <Button
                        data-key="kst"
                        data-selected={tzMode === "kst" ? "true" : undefined}
                        ariaLabel={tzMode === "kst" ? "KST 기준, 선택됨" : "KST 기준"}
                        onClick={() => setTzMode("kst")}
                      >
                        KST 기준
                      </Button>
                      <Button
                        data-key="pt"
                        data-selected={tzMode === "pt" ? "true" : undefined}
                        ariaLabel={tzMode === "pt" ? "PT 기준, 선택됨" : "PT 기준"}
                        onClick={() => setTzMode("pt")}
                      >
                        PT 기준
                      </Button>
                    </div>
                  </NavigableGroup>
                  {/* 키노트가 모두 끝나면 다시보기용 이름으로 바꾼다(링크는 같음) */}
                  <Button variant="primary" href={LIVE_URL} target="_blank" iconName="external" iconAlign="right">
                    {featured ? "라이브 포털" : "온디맨드 포털"}
                  </Button>
                  <Button href={YOUTUBE_STREAMS_URL} target="_blank" iconName="external" iconAlign="right">
                    {featured ? "YouTube 라이브" : "YouTube 다시보기"}
                  </Button>
                </SpaceBetween>
              }
            >
              {/* 좁은 화면에서는 제목 뒷부분이 통째로 다음 줄로 내려가게 한 덩어리로 묶는다 */}
              <span className="title-grad">AWS re:Invent 2026</span>{" "}
              <span className="title-rest">
                {isArchive ? "키노트 요약 & 다시보기" : "키노트 & 주요 라이브 일정"}
              </span>
            </Header>
          }
        >
          <SpaceBetween size="l">
            {/* 아카이브 첫 화면: 5개 키노트 요약을 앞에 배치한다. */}
            {isArchive && <ArchiveHighlights />}

            {/* Hero: Next / Live Keynote. 키노트가 모두 끝나면 보여주지 않는다(각 카드가 종료·온디맨드 상태를 보여준다). */}
            {featured && (
            <Container
              header={
                <Header
                  variant="h2"
                  info={
                    featured ? (
                      featuredState === "live" ? (
                        <StateIndicator state="live" />
                      ) : (
                        <Badge color={featuredState === "preshow" ? "severity-medium" : "blue"}>
                          {featuredState === "preshow" ? "PRE-SHOW" : "NEXT KEYNOTE"}
                        </Badge>
                      )
                    ) : (
                      <Badge color="grey">ON-DEMAND</Badge>
                    )
                  }
                  description={
                    featured
                      ? showPTFirst
                        ? `${featured.ptLabel} (${featured.kstLabel})`
                        : `${featured.kstLabel} (${featured.ptLabel})`
                      : "모든 키노트와 라이브 중계 세션을 포털 및 AWS Events YouTube에서 다시 보실 수 있습니다."
                  }
                >
                  {featured ? featured.title : "AWS re:Invent 2026 전체 키노트 종료"}
                </Header>
              }
            >
              <ColumnLayout columns={2} variant="text-grid">
                <SpaceBetween size="xs">
                  {/* LIVE는 제목 옆 배지로 이미 표시하므로 여기서는 다른 상태만 보여준다 */}
                  {featuredState !== "live" && <StateIndicator state={featuredState} />}
                  {featured && (
                    <>
                      <Box variant="p">{featured.focus}</Box>
                      <Box variant="small" color="text-body-secondary">
                        <strong>연사:</strong> {featured.speakers}
                      </Box>
                    </>
                  )}
                </SpaceBetween>

                <div className="countdown-box">
                  <Box variant="awsui-key-label">
                    {featured
                      ? featuredState === "live"
                        ? "진행 시간"
                        : "시작까지 남은 시간"
                      : "다시 보기"}
                  </Box>
                  <div className={`countdown-val${featuredState === "live" ? " is-live" : ""}`}>
                    {featured
                      ? featuredState === "live"
                        ? formatCountdown(nowMs - Date.parse(featured.start))
                        : formatCountdown(Date.parse(featured.start) - nowMs)
                      : "ARCHIVE"}
                  </div>
                  <SpaceBetween direction="horizontal" size="xs">
                    <Button
                      variant="primary"
                      href={featured ? keynoteLiveUrl(featured) : LIVE_URL}
                      target="_blank"
                      iconName="external"
                      iconAlign="right"
                    >
                      {featured ? "라이브 시청 열기" : "온디맨드 포털"}
                    </Button>
                    {/* 예정인 키노트는 YouTube 주소가 확정되지 않았으므로 버튼을 두지 않는다 */}
                    {(!featured || featuredState !== "upcoming") && (
                      <Button
                        href={featured ? keynoteYoutubeUrl(featured, featuredState) : YOUTUBE_STREAMS_URL}
                        target="_blank"
                        iconName="external"
                        iconAlign="right"
                      >
                        {/* 키노트가 모두 끝나면 채널의 지난 라이브(다시보기) 목록으로 연결한다 */}
                        {!featured ? "YouTube 다시보기" : hasYoutubeVideo(featured) ? "YouTube 영상" : "YouTube 라이브"}
                      </Button>
                    )}
                    {featured && featuredState === "upcoming" && (
                      <Button iconName="calendar" onClick={() => downloadICS(featured)}>
                        캘린더 (.ics)
                      </Button>
                    )}
                  </SpaceBetween>
                </div>
              </ColumnLayout>
            </Container>
            )}

            {/* 5 Official Keynotes. 아카이브에서는 위 요약 카드와 겹치므로 타임라인을 접는다. */}
            {!isArchive && (
            <Cards
              header={
                <Header
                  variant="h2"
                  counter={`(${KEYNOTES.length})`}
                  description="Commentator Desk 프리쇼는 각 키노트 시작 30분 전 오픈 · 개별 캘린더(.ics) 저장 지원"
                >
                  5대 공식 키노트 타임라인
                </Header>
              }
              cardsPerRow={[
                { cards: 1 },
                { minWidth: 560, cards: 2 },
                { minWidth: 920, cards: 3 },
              ]}
              items={KEYNOTES}
              trackBy="id"
              cardDefinition={{
                header: (ev) => {
                  const st = keynoteState(ev, nowMs);
                  const isNext = featured?.id === ev.id;
                  return (
                    <SpaceBetween size="xxs">
                      <div className="keynote-card-header">
                        <StateIndicator state={st} />
                        {isNext && st !== "live" && <Badge color="blue">다음 키노트</Badge>}
                      </div>
                      <Box fontSize="heading-m" fontWeight="bold">
                        {ev.title}
                      </Box>
                    </SpaceBetween>
                  );
                },
                sections: [
                  {
                    id: "time",
                    header: "일정",
                    content: (ev) => (
                      <SpaceBetween size="xxxs">
                        <Box fontWeight="bold" color="text-status-info">
                          {showPTFirst ? ev.ptLabel : ev.kstLabel}
                        </Box>
                        <Box variant="small" color="text-body-secondary">
                          {showPTFirst ? ev.kstLabel : ev.ptLabel}
                        </Box>
                      </SpaceBetween>
                    ),
                  },
                  {
                    id: "focus",
                    header: "주요 주제",
                    content: (ev) => <Box variant="p">{ev.focus}</Box>,
                  },
                  {
                    id: "speakers",
                    header: "연사",
                    content: (ev) => (
                      <Box variant="small" color="text-body-secondary">
                        {ev.speakers}
                      </Box>
                    ),
                  },
                  {
                    id: "actions",
                    content: (ev) => {
                      const st = keynoteState(ev, nowMs);
                      return (
                        <div className="keynote-actions">
                          {/* 세 버튼이 한 줄에 들어가도록 .keynote-actions에서 버튼 좌우 여백을 줄인다. */}
                          <Button
                            variant={st === "live" || st === "preshow" ? "primary" : "normal"}
                            href={keynoteLiveUrl(ev)}
                            target="_blank"
                            iconName="external"
                            iconAlign="right"
                          >
                            {st === "done" ? "다시 보기" : "라이브 시청"}
                          </Button>
                          {/* 예정인 키노트는 YouTube 주소가 확정되지 않았으므로 버튼을 두지 않는다 */}
                          {st !== "upcoming" && (
                            <Button href={keynoteYoutubeUrl(ev, st)} target="_blank" iconName="external" iconAlign="right">
                              YouTube
                            </Button>
                          )}
                          {/* 요약 버튼은 이 키노트의 요약(src/summaries/<id>.json)이 만들어진 뒤에만 보여준다 */}
                          {hasSummary(ev.id) && <Button href={summaryHref(ev.id)}>요약</Button>}
                          {/* 캘린더 저장은 시작 전(프리쇼 이전)까지만 의미가 있다 */}
                          {st === "upcoming" && (
                            <Button iconName="calendar" onClick={() => downloadICS(ev)}>
                              .ics
                            </Button>
                          )}
                        </div>
                      );
                    },
                  },
                ],
              }}
            />
            )}

            {/* Online sessions from the Live from re:Invent agenda */}
            <Cards
              header={
                <SpaceBetween size="s">
                  <Header
                    variant="h2"
                    counter={`(${filteredSessions.length}/${SESSIONS.length})`}
                    description={
                      isArchive
                        ? "행사 기간 Live from re:Invent 포털로 중계된 온라인 세션입니다. 각 카드에서 포털 영상으로 바로 이동합니다. 시간은 위 표시 기준(KST/PT)을 따릅니다."
                        : "Live from re:Invent 포털 아젠다의 온라인 중계 세션입니다. 각 카드에서 포털 영상으로 바로 이동합니다. 시간은 위 표시 기준(KST/PT)을 따릅니다."
                    }
                  >
                    {isArchive ? "온라인 세션" : "온라인 중계 세션"}
                  </Header>
                  <div className="filter-toolbar">
                    <NavigableGroup
                      navigationDirection="horizontal"
                      getItemKey={(el) => el.dataset.key || el.textContent || ""}
                    >
                      <div className="toggle-row" role="group" aria-label="날짜 필터 (KST)">
                        {[{ key: "all", label: "전체 날짜" }, ...KST_DAYS].map((d) => {
                          const selected = activeDay === d.key;
                          return (
                            <Button
                              key={d.key}
                              data-key={d.key}
                              data-selected={selected ? "true" : undefined}
                              ariaLabel={selected ? `${d.label}, 선택됨` : d.label}
                              onClick={() => {
                                setActiveDay(d.key);
                                setPage(1);
                              }}
                            >
                              {d.label}
                            </Button>
                          );
                        })}
                        <Button
                          data-key="starred"
                          data-selected={starredOnly ? "true" : undefined}
                          ariaLabel={starredOnly ? "관심 세션만 보기, 선택됨" : "관심 세션만 보기"}
                          onClick={() => {
                            setStarredOnly((v) => !v);
                            setPage(1);
                          }}
                        >
                          {starred.size > 0 ? `★ 관심 세션 (${starred.size})` : "★ 관심 세션"}
                        </Button>
                      </div>
                    </NavigableGroup>
                    <div className="filter-search">
                      <SpaceBetween direction="horizontal" size="xs">
                        <Select
                          selectedOption={
                            activeTopic === "all"
                              ? { value: "all", label: "전체 주제" }
                              : { value: activeTopic, label: activeTopic }
                          }
                          onChange={({ detail }) => {
                            setActiveTopic(detail.selectedOption.value ?? "all");
                            setPage(1);
                          }}
                          options={[
                            { value: "all", label: "전체 주제" },
                            ...TOPICS.map((tp) => ({
                              value: tp,
                              label: tp,
                              description: `${SESSIONS.filter((s) => s.topic === tp).length}개`,
                            })),
                          ]}
                          ariaLabel="주제 필터"
                        />
                        <Input
                          type="search"
                          value={query}
                          onChange={({ detail }) => {
                            setQuery(detail.value);
                            setPage(1);
                          }}
                          placeholder="제목·연사·주제 검색 (예: AgentCore, Security)"
                          ariaLabel="세션 검색"
                        />
                      </SpaceBetween>
                    </div>
                  </div>
                </SpaceBetween>
              }
              pagination={
                <Pagination
                  currentPageIndex={currentPage}
                  pagesCount={pageCount}
                  onChange={({ detail }) => setPage(detail.currentPageIndex)}
                  ariaLabels={{
                    nextPageLabel: "다음 페이지",
                    previousPageLabel: "이전 페이지",
                    pageLabel: (n) => `${n} 페이지`,
                  }}
                />
              }
              cardsPerRow={[
                { cards: 1 },
                { minWidth: 560, cards: 2 },
                { minWidth: 920, cards: 3 },
              ]}
              items={pagedSessions}
              trackBy="code"
              empty={
                <Box textAlign="center" color="inherit" padding="l">
                  <SpaceBetween size="xs">
                    <Box variant="strong">표시할 세션이 없습니다</Box>
                    <Box variant="p" color="text-body-secondary">
                      {starredOnly
                        ? "관심 세션 카드의 ☆ 관심 버튼을 눌러 즐겨찾기에 추가해 보세요."
                        : "검색어 또는 필터를 초기화해 보세요."}
                    </Box>
                    <Button
                      onClick={() => {
                        setActiveDay("all");
                        setActiveTopic("all");
                        setStarredOnly(false);
                        setQuery("");
                        setPage(1);
                      }}
                    >
                      필터 초기화
                    </Button>
                  </SpaceBetween>
                </Box>
              }
              cardDefinition={{
                header: (s) => {
                  const isStar = starred.has(s.code);
                  return (
                    <SpaceBetween size="xxs">
                      <div className="session-card-top">
                        <span className="session-chip-row">
                          <span className="session-code-chip">{s.type}</span>
                          {sessionIsLive(s, nowMs) && (
                            <span className="live-badge" role="status">
                              <span className="live-dot" aria-hidden="true" />
                              LIVE NOW
                            </span>
                          )}
                        </span>
                        <Button
                          variant={isStar ? "primary" : "normal"}
                          onClick={() => toggleStar(s.code)}
                          ariaLabel={isStar ? `${s.title} 관심 해제` : `${s.title} 관심 등록`}
                        >
                          {isStar ? "★ 관심" : "☆ 관심"}
                        </Button>
                      </div>
                      <Box fontSize="heading-s" fontWeight="bold">
                        {s.title}
                      </Box>
                    </SpaceBetween>
                  );
                },
                sections: [
                  {
                    id: "time",
                    content: (s) => (
                      <SpaceBetween size="xxxs">
                        <Box fontWeight="bold" color="text-status-info">
                          {sessionTime(s, showPTFirst ? "pt" : "kst")}
                        </Box>
                        <Box variant="small" color="text-body-secondary">
                          {sessionTime(s, showPTFirst ? "kst" : "pt")}
                        </Box>
                      </SpaceBetween>
                    ),
                  },
                  {
                    id: "track",
                    content: (s) => (
                      <SpaceBetween direction="horizontal" size="xs">
                        <Badge color="blue">{s.topic}</Badge>
                        {s.level && <Badge color="grey">{s.level}</Badge>}
                      </SpaceBetween>
                    ),
                  },
                  {
                    id: "speakers",
                    content: (s) =>
                      s.speakers.length > 0 ? (
                        <Box variant="small" color="text-body-secondary">
                          <strong>연사:</strong> {s.speakers.join(" · ")}
                        </Box>
                      ) : null,
                  },
                  {
                    id: "desc",
                    content: (s) => <Box variant="p">{s.abstract}</Box>,
                  },
                  {
                    id: "link",
                    content: (s) => (
                      <div className="keynote-actions">
                      <Button
                        variant={sessionIsLive(s, nowMs) ? "primary" : "normal"}
                        href={s.url}
                        target="_blank"
                        iconName="external"
                        iconAlign="right"
                      >
                        {sessionIsDone(s, nowMs)
                          ? "포털에서 다시 보기"
                          : Date.parse(s.start) <= nowMs
                            ? "포털에서 라이브 시청"
                            : "포털에서 보기"}
                      </Button>
                      {sessionYoutubeUrl(s.code) && (
                        <Button href={sessionYoutubeUrl(s.code)} target="_blank" iconName="external" iconAlign="right">
                          YouTube
                        </Button>
                      )}
                      {/* 요약 버튼은 이 세션의 요약(src/summaries/<세션 code>.json)이 만들어진 뒤에만 보여준다 */}
                      {hasSummary(s.code) && <Button href={summaryHref(s.code)}>요약</Button>}
                      </div>
                    ),
                  },
                ],
              }}
            />

            <Footer />
          </SpaceBetween>
        </ContentLayout>
        )}
      </main>
    </>
  );
}
