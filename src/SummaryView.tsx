import React, { useEffect, useState } from "react";
import ContentLayout from "@cloudscape-design/components/content-layout";
import Header from "@cloudscape-design/components/header";
import Container from "@cloudscape-design/components/container";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Button from "@cloudscape-design/components/button";
import Box from "@cloudscape-design/components/box";
import Alert from "@cloudscape-design/components/alert";
import Link from "@cloudscape-design/components/link";
import Spinner from "@cloudscape-design/components/spinner";
import { type KeynoteSummary, loadSummary, youtubeAt, formatOffset, whatsNewUrl } from "./data";

// 요약 화면에 띄울 대상(키노트 또는 온라인 중계 세션). id는 src/summaries/<id>.json의 이름이다.
export interface SummaryTarget {
  id: string;
  title: string;
  description: string;
  portalUrl?: string; // 포털 녹화본 요약일 때 "포털에서 다시 보기" 버튼 주소
}

const generatedFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

// 영상 시각 링크 하나. timing이 "intro-core"면 t = [배경, 핵심] 또는 [핵심](scripts/retime-summary.mjs)이다.
// 배경과 핵심은 대개 20초 안팎 차이라 링크는 배경(그 주제를 꺼내기 시작하는 곳) 하나만 보여준다.
// 배경이 따로 없으면 핵심 시각이고, 그 밖의 요약도 첫 시각이다. 어느 경우든 t[0]이다.
// videoId가 없으면(포털 녹화본 요약) 포털은 시각 지정 링크를 지원하지 않아 시각을 글자로만 보여준다.
// onSeek가 있으면 그냥 클릭은 페이지 안의 플레이어에서 그 시각부터 재생한다. 주소는 YouTube 그대로라
// Cmd/Ctrl·가운데 클릭이나 '새 탭에서 열기'는 YouTube로 열린다(Cloudscape onFollow는 보조키 없는 클릭에만 불린다).
function Times({ videoId, t, onSeek }: { videoId?: string; t: number[]; onSeek?: (sec: number) => void }) {
  if (!t.length) return null;
  const sec = t[0];
  return (
    <span className="summary-times">
      {videoId ? (
        <Link
          href={youtubeAt(videoId, sec)}
          fontSize="body-s"
          ariaLabel={`영상 ${formatOffset(sec)} 지점부터 재생`}
          onFollow={(e) => {
            if (!onSeek) return;
            e.preventDefault();
            onSeek(sec);
          }}
        >
          {/* 누르면 재생된다는 것을 알 수 있게 시각 앞에 재생 표시를 붙인다(알약 모양은 CSS .summary-times a) */}
          <span className="summary-play" aria-hidden="true">▶</span>
          {formatOffset(sec)}
        </Link>
      ) : (
        <span className="summary-time-text">{formatOffset(sec)}</span>
      )}
    </span>
  );
}

export default function SummaryView({ target: keynote }: { target: SummaryTarget }) {
  const [summary, setSummary] = useState<KeynoteSummary | null>(null);
  const [error, setError] = useState(false);

  // 페이지 안 플레이어. 처음 시각 링크를 누를 때 나타나고(그 전엔 YouTube를 불러오지 않는다), 화면 위쪽에 붙어 있는다.
  // n은 같은 시각을 다시 눌러도 iframe을 새로 불러오게 하는 값이다.
  const [player, setPlayer] = useState<{ sec: number; n: number } | null>(null);
  const seek = (sec: number) => setPlayer((p) => ({ sec, n: (p?.n ?? 0) + 1 }));

  // 플레이어 크기: "side"는 넓은 화면에서 오른쪽 열, "wide"는 본문 폭 전체로 위쪽에 붙어 본문을 덮는다.
  // 고른 크기는 다음 방문에도 유지한다.
  const [wide, setWide] = useState<boolean>(() => {
    try {
      return localStorage.getItem("summaryPlayerWide") === "1";
    } catch {
      return false;
    }
  });
  const toggleWide = () =>
    setWide((w) => {
      try {
        localStorage.setItem("summaryPlayerWide", w ? "0" : "1");
      } catch {
        /* 저장 못 해도 이번 화면에서는 바뀐다 */
      }
      return !w;
    });

  useEffect(() => {
    window.scrollTo(0, 0);
    setSummary(null);
    setError(false);
    setPlayer(null);
    const pending = loadSummary(keynote.id);
    if (!pending) {
      setError(true);
      return;
    }
    pending.then(setSummary).catch(() => setError(true));
  }, [keynote.id]);

  return (
    <ContentLayout
      disableOverlap
      header={
        <Header
          variant="h1"
          description={keynote.description}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button href="#" iconName="arrow-left">
                일정으로
              </Button>
              {summary?.videoId && (
                // 그냥 누르면 페이지 안 플레이어로 00:00부터 재생한다. Cmd/Ctrl·가운데 클릭은 YouTube 새 탭으로 연다.
                <Button
                  href={youtubeAt(summary.videoId, 0)}
                  target="_blank"
                  iconName="caret-right-filled"
                  onFollow={(e) => {
                    e.preventDefault();
                    seek(0);
                  }}
                >
                  영상 재생
                </Button>
              )}
              {summary && !summary.videoId && keynote.portalUrl && (
                <Button href={keynote.portalUrl} target="_blank" iconName="external" iconAlign="right">
                  포털에서 다시 보기
                </Button>
              )}
            </SpaceBetween>
          }
        >
          {keynote.title} 요약
        </Header>
      }
    >
      {error ? (
        <Alert type="error">요약을 불러오지 못했습니다. 새로고침해 보세요.</Alert>
      ) : !summary ? (
        <Box textAlign="center" padding="xl">
          <Spinner size="large" />
        </Box>
      ) : (
        // 플레이어는 SpaceBetween 밖에 둔다. SpaceBetween은 자식마다 div로 감싸 sticky가 그 div 높이까지만 붙기 때문이다.
        <div className={`summary-body${summary.videoId && player ? ` has-player${wide ? " wide" : ""}` : ""}`}>
          {summary.videoId && player && (
            <div className="summary-player">
              <div className="summary-player-frame">
                <iframe
                  key={player.n}
                  // youtube-nocookie.com은 쓰지 않는다. 일부 영상(Developer·Data & AI 등)이 ump.spsrejectfailure로 재생 시작 전에 멈췄다.
                  // YouTube 기본 컨트롤(전체 화면 버튼 포함)을 쓴다. iv_load_policy=3은 주석을 끈다.
                  src={`https://www.youtube.com/embed/${summary.videoId}?start=${Math.max(0, Math.floor(player.sec))}&autoplay=1&rel=0&iv_load_policy=3&playsinline=1`}
                  title={`${keynote.title} 영상 ${formatOffset(player.sec)}부터`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
              <div className="summary-player-bar">
                <Box variant="small" color="text-body-secondary">
                  {formatOffset(player.sec)}부터 재생 · 시각 링크를 누르면 여기서 바로 옮겨 갑니다
                </Box>
                <SpaceBetween direction="horizontal" size="xs">
                  <span className="summary-player-size">
                    <Button variant="inline-link" iconName={wide ? "shrink" : "expand"} onClick={toggleWide}>
                      {wide ? "옆에 작게" : "위에 크게"}
                    </Button>
                  </span>
                  <Button
                    variant="inline-link"
                    href={youtubeAt(summary.videoId, player.sec)}
                    target="_blank"
                    iconName="external"
                    iconAlign="right"
                  >
                    YouTube에서 보기
                  </Button>
                  <Button variant="inline-icon" iconName="close" ariaLabel="영상 닫기" onClick={() => setPlayer(null)} />
                </SpaceBetween>
              </div>
            </div>
          )}
          <SpaceBetween size="l">
          <Alert type="info">
            {summary.videoId ? "YouTube 자막(영어)" : "Live from re:Invent 포털 녹화본의 영어 자막"}을 바탕으로 {summary.writer}가 작성하고 {summary.verifier}가 자막과 대조해 검증한 AI
            요약입니다{summary.corrections > 0 ? ` (검증에서 ${summary.corrections}건 수정)` : ""}.{" "}
            {summary.videoId ? "자동 자막과 AI의 한계로" : "AI의 한계로"} 이름이나
            세부 내용이 틀릴 수 있으니,{" "}
            {summary.videoId
              ? "중요한 내용은 시각 링크로 영상을 확인하세요."
              : "중요한 내용은 포털 녹화본의 해당 시각에서 확인하세요. YouTube 다시보기가 올라오면 시각을 영상 링크로 바꿉니다."}{" "}
            작성: {generatedFmt.format(new Date(summary.generatedAt))} KST
          </Alert>

          <Container header={<Header variant="h2">개요</Header>}>
            <Box variant="p">{summary.overview}</Box>
          </Container>

          {summary.announcements.length > 0 && (
            <Container header={<Header variant="h2" counter={`(${summary.announcements.length})`}>신규 발표</Header>}>
              <ul className="summary-list">
                {summary.announcements.map((a, i) => (
                  <li key={i}>
                    <strong>{a.name}</strong>: {a.desc} <Times videoId={summary.videoId} t={a.t} onSeek={seek} />
                    {a.wn && /^[0-9a-f]{40}$/.test(a.wn) && (
                      <span className="summary-wn">
                        <Link href={whatsNewUrl(a.wn)} external fontSize="body-s" ariaLabel={`${a.name} What's New 한국어 소식 열기`}>
                          What&apos;s New
                        </Link>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </Container>
          )}

          {summary.sections.map((sec, i) => (
            <Container key={i} header={<Header variant="h2">{`${i + 1}. ${sec.title}`}</Header>}>
              <ul className="summary-list">
                {sec.items.map((it, j) => (
                  <li key={j}>
                    {it.text} <Times videoId={summary.videoId} t={it.t} onSeek={seek} />
                  </li>
                ))}
              </ul>
            </Container>
          ))}
          </SpaceBetween>
        </div>
      )}
    </ContentLayout>
  );
}
