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
function Times({ videoId, t }: { videoId?: string; t: number[] }) {
  if (!t.length) return null;
  const sec = t[0];
  return (
    <span className="summary-times">
      {videoId ? (
        <Link href={youtubeAt(videoId, sec)} external fontSize="body-s" ariaLabel={`영상 ${formatOffset(sec)} 지점 열기`}>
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

  useEffect(() => {
    window.scrollTo(0, 0);
    setSummary(null);
    setError(false);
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
                <Button href={youtubeAt(summary.videoId, summary.startSec)} target="_blank" iconName="external" iconAlign="right">
                  YouTube 영상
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
                    <strong>{a.name}</strong>: {a.desc} <Times videoId={summary.videoId} t={a.t} />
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
                    {it.text} <Times videoId={summary.videoId} t={it.t} />
                  </li>
                ))}
              </ul>
            </Container>
          ))}
        </SpaceBetween>
      )}
    </ContentLayout>
  );
}
