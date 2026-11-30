import React, { useEffect, useMemo, useState } from "react";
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
import {
  KEYNOTES,
  SESSIONS,
  TRACK_OPTIONS,
  LIVE_URL,
  YOUTUBE_URL,
  keynoteState,
  formatCountdown,
  downloadICS,
  type KeynoteState,
} from "./data";

const STAR_KEY = "reinvent2026_starred_sessions";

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
    return new Set(JSON.parse(localStorage.getItem(STAR_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function StateIndicator({ state }: { state: KeynoteState }) {
  if (state === "live") {
    return <StatusIndicator type="in-progress">LIVE 진행 중</StatusIndicator>;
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

export default function App() {
  const [theme, toggleTheme] = useTheme();
  const [now, setNow] = useState(() => new Date());
  const [tzMode, setTzMode] = useState<"kst" | "pt">("kst");
  const [activeTrack, setActiveTrack] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [starred, setStarred] = useState<Set<string>>(loadStarred);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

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

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SESSIONS.filter((s) => {
      if (activeTrack === "starred" && !starred.has(s.code)) return false;
      if (activeTrack !== "all" && activeTrack !== "starred" && s.track !== activeTrack) {
        return false;
      }
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.desc.toLowerCase().includes(q) ||
        s.trackLabel.toLowerCase().includes(q)
      );
    });
  }, [activeTrack, query, starred]);

  const showPTFirst = tzMode === "pt";

  return (
    <>
      <header id="top-nav">
        <a className="top-nav-brand" href="/" aria-label="AWS re:Invent 2026 라이브 홈">
          <img src="/favicon.svg" alt="AWS re:Invent 2026" className="top-nav-logo" />
          <span className="top-nav-product">AWS re:Invent 2026 라이브</span>
        </a>
        <div className="top-nav-aside">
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
        <ContentLayout
          disableOverlap
          header={
            <Header
              variant="h1"
              description="Nov 30 – Dec 4, 2026 · Las Vegas & Live from re:Invent (무료 스트리밍 · 8개 언어 자막 지원)"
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
                  <Button variant="primary" href={LIVE_URL} target="_blank" iconName="external" iconAlign="right">
                    라이브 포털
                  </Button>
                  <Button href={YOUTUBE_URL} target="_blank" iconName="external" iconAlign="right">
                    YouTube
                  </Button>
                </SpaceBetween>
              }
            >
              <span className="title-grad">AWS re:Invent 2026</span> 키노트 &amp; 주요 라이브 일정
            </Header>
          }
        >
          <SpaceBetween size="l">
            {/* Hero: Next / Live Keynote */}
            <Container
              header={
                <Header
                  variant="h2"
                  info={
                    featured ? (
                      <Badge color={featuredState === "live" ? "red" : featuredState === "preshow" ? "severity-medium" : "blue"}>
                        {featuredState === "live"
                          ? "LIVE NOW"
                          : featuredState === "preshow"
                          ? "PRE-SHOW"
                          : "NEXT KEYNOTE"}
                      </Badge>
                    ) : (
                      <Badge color="grey">ON-DEMAND</Badge>
                    )
                  }
                  description={
                    featured
                      ? showPTFirst
                        ? `${featured.ptLabel} (${featured.kstLabel})`
                        : `${featured.kstLabel} (${featured.ptLabel})`
                      : "모든 키노트와 50+ 주요 세션을 포털 및 AWS Events YouTube에서 다시 보실 수 있습니다."
                  }
                >
                  {featured ? featured.title : "AWS re:Invent 2026 전체 키노트 종료"}
                </Header>
              }
            >
              <ColumnLayout columns={2} variant="text-grid">
                <SpaceBetween size="xs">
                  <StateIndicator state={featuredState} />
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
                        ? "현재 생방송 진행 중"
                        : "시작까지 남은 시간"
                      : "다시 보기"}
                  </Box>
                  <div className={`countdown-val${featuredState === "live" ? " is-live" : ""}`}>
                    {featured
                      ? featuredState === "live"
                        ? "LIVE NOW"
                        : formatCountdown(Date.parse(featured.start) - nowMs)
                      : "ARCHIVE"}
                  </div>
                  <SpaceBetween direction="horizontal" size="xs">
                    <Button variant="primary" href={LIVE_URL} target="_blank" iconName="external" iconAlign="right">
                      {featured ? "라이브 시청 열기" : "온디맨드 포털"}
                    </Button>
                    {featured && (
                      <Button iconName="calendar" onClick={() => downloadICS(featured)}>
                        캘린더 (.ics)
                      </Button>
                    )}
                  </SpaceBetween>
                </div>
              </ColumnLayout>
            </Container>

            {/* 5 Official Keynotes */}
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
                        <SpaceBetween direction="horizontal" size="xs">
                          <Button
                            variant={st === "live" || st === "preshow" ? "primary" : "normal"}
                            href={LIVE_URL}
                            target="_blank"
                            iconName="external"
                            iconAlign="right"
                          >
                            {st === "done" ? "다시 보기" : "라이브 시청"}
                          </Button>
                          <Button iconName="calendar" onClick={() => downloadICS(ev)}>
                            .ics
                          </Button>
                        </SpaceBetween>
                      );
                    },
                  },
                ],
              }}
            />

            {/* Recommended Breakout Sessions */}
            <Cards
              header={
                <SpaceBetween size="s">
                  <Header
                    variant="h2"
                    counter={`(${filteredSessions.length}/${SESSIONS.length})`}
                    description="Live from re:Invent 브레이크아웃 & 핸즈온 랩 — 매일 01:00 KST (08:00 AM PT)부터 50+ 세션 무료 실시간 스트리밍"
                  >
                    주요 라이브 추천 세션 &amp; 트랙
                  </Header>
                  <div className="filter-toolbar">
                    <NavigableGroup
                      navigationDirection="horizontal"
                      getItemKey={(el) => el.dataset.key || el.textContent || ""}
                    >
                      <div className="toggle-row" role="group" aria-label="트랙 필터">
                        {TRACK_OPTIONS.map((opt) => {
                          const selected = activeTrack === opt.key;
                          const label =
                            opt.key === "starred" && starred.size > 0
                              ? `${opt.label} (${starred.size})`
                              : opt.label;
                          return (
                            <Button
                              key={opt.key}
                              data-key={opt.key}
                              data-selected={selected ? "true" : undefined}
                              ariaLabel={selected ? `${label}, 선택됨` : label}
                              onClick={() => setActiveTrack(opt.key)}
                            >
                              {label}
                            </Button>
                          );
                        })}
                      </div>
                    </NavigableGroup>
                    <div className="filter-search">
                      <Input
                        type="search"
                        value={query}
                        onChange={({ detail }) => setQuery(detail.value)}
                        placeholder="세션 코드·키워드 검색 (예: AgentCore, EKS)"
                        ariaLabel="세션 검색"
                      />
                    </div>
                  </div>
                </SpaceBetween>
              }
              cardsPerRow={[
                { cards: 1 },
                { minWidth: 560, cards: 2 },
                { minWidth: 920, cards: 3 },
              ]}
              items={filteredSessions}
              trackBy="code"
              empty={
                <Box textAlign="center" color="inherit" padding="l">
                  <SpaceBetween size="xs">
                    <Box variant="strong">표시할 세션이 없습니다</Box>
                    <Box variant="p" color="text-body-secondary">
                      {activeTrack === "starred"
                        ? "관심 세션 카드의 ☆ 관심 버튼을 눌러 즐겨찾기에 추가해 보세요."
                        : "검색어 또는 트랙 필터를 초기화해 보세요."}
                    </Box>
                    <Button
                      onClick={() => {
                        setActiveTrack("all");
                        setQuery("");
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
                        <span className="session-code-chip">{s.code}</span>
                        <Button
                          variant={isStar ? "primary" : "normal"}
                          onClick={() => toggleStar(s.code)}
                          ariaLabel={isStar ? `${s.code} 관심 해제` : `${s.code} 관심 등록`}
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
                    id: "track",
                    content: (s) => <Badge color="grey">{s.trackLabel}</Badge>,
                  },
                  {
                    id: "desc",
                    content: (s) => <Box variant="p">{s.desc}</Box>,
                  },
                ],
              }}
            />

            {/* Footer */}
            <footer className="page-foot">
              <div className="foot-row">
                <Box variant="small" color="text-body-secondary">
                  AWS re:Invent 2026 라이브 일정표 · CloudFront FREE Flat-Rate Plan · Amazon Ember Modern &amp; Freesentation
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
          </SpaceBetween>
        </ContentLayout>
      </main>
    </>
  );
}
