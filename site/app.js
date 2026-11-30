(function () {
  "use strict";

  const LIVE_URL = "https://livefromreinvent.virtual.awsevents.com";
  const STAR_KEY = "reinvent2026_starred_sessions";

  const KEYNOTES = [
    {
      id: "developer-keynote",
      title: "Developer Keynote",
      start: "2026-12-01T12:30:00+09:00",
      end: "2026-12-01T13:45:00+09:00",
      kstLabel: "12/01 (화) 12:30 – 13:45 KST",
      ptLabel: "Mon Nov 30, 7:30 PM – 8:45 PM PT",
      speakers: "Marc Brooker, Clare Liguori, Eric Johnson, Neha Rungta 등",
      focus: "개발자 생산성, 자율 에이전트 구축, AI 기반 코드·서버리스·인프라 혁신"
    },
    {
      id: "ceo-keynote",
      title: "CEO Keynote — Matt Garman",
      start: "2026-12-02T01:30:00+09:00",
      end: "2026-12-02T03:45:00+09:00",
      kstLabel: "12/02 (수) 01:30 – 03:45 KST",
      ptLabel: "Tue Dec 1, 8:30 AM – 10:45 AM PT",
      speakers: "Matt Garman (AWS CEO), Peter DeSantis, Sam Altman (OpenAI), Tony Xu (DoorDash), Barbara Karuth-Zelle (Allianz)",
      focus: "AWS 핵심 클라우드·에이전틱 AI 전략 로드맵 및 주요 대형 신서비스 발표"
    },
    {
      id: "data-ai-keynote",
      title: "Data & AI Keynote — Dr. Swami Sivasubramanian",
      start: "2026-12-03T01:30:00+09:00",
      end: "2026-12-03T03:00:00+09:00",
      kstLabel: "12/03 (목) 01:30 – 03:00 KST",
      ptLabel: "Wed Dec 2, 8:30 AM – 10:00 AM PT",
      speakers: "Dr. Swami Sivasubramanian, Andy Warfield, Hannes Mühleisen, Francessca Vasquez, Delta Air Lines, Cox Automotive",
      focus: "AI 에이전트 프로덕션 운영, 차세대 데이터베이스·분석 및 컨텍스트 아키텍처"
    },
    {
      id: "partner-keynote",
      title: "Partner Keynote — Dr. Ruba Borno",
      start: "2026-12-03T08:00:00+09:00",
      end: "2026-12-03T09:00:00+09:00",
      kstLabel: "12/03 (목) 08:00 – 09:00 KST",
      ptLabel: "Wed Dec 2, 3:00 PM – 4:00 PM PT",
      speakers: "Dr. Ruba Borno, Matt Garman, Matt Yanchyshyn, Presidio, Marriott International",
      focus: "에이전틱 AI 시대의 파트너 에코시스템 성장 및 공동 고객 혁신 사례"
    },
    {
      id: "tech-innovations-keynote",
      title: "Technology Innovations Keynote — Matt Wood",
      start: "2026-12-04T01:30:00+09:00",
      end: "2026-12-04T03:00:00+09:00",
      kstLabel: "12/04 (금) 01:30 – 03:00 KST",
      ptLabel: "Thu Dec 3, 8:30 AM – 10:00 AM PT",
      speakers: "Matt Wood (CATO), Amy Herzog (CISO), Colm MacCárthaigh, Ron Diamant, Oliver Cameron",
      focus: "프론티어 인프라·보안 아키텍처·코어 엔지니어링 딥다이브"
    }
  ];

  const SESSIONS = [
    {
      code: "AIM204 / AIM364",
      track: "ai",
      trackLabel: "AI · Bedrock · AgentCore",
      title: "Modern AI Stack: Bedrock, SageMaker AI & AgentCore 프로덕션 운영",
      desc: "Amazon Bedrock과 SageMaker AI 선택 기준 및 AgentCore 기반 프로덕션 AI 에이전트 배포 패턴"
    },
    {
      code: "AIM340",
      track: "ai",
      trackLabel: "AI · Bedrock · AgentCore",
      title: "Amazon Bedrock AgentCore 기반 엔터프라이즈 고객 에이전트 구축",
      desc: "PepsiCo 등 실제 엔터프라이즈 환경에서 AgentCore를 적용한 자율 고객 대응 아키텍처"
    },
    {
      code: "DAT416",
      track: "ai",
      trackLabel: "AI · Bedrock · AgentCore",
      title: "Aurora, RDS & Bedrock AgentCore 기반 거버넌스 에이전틱 검색",
      desc: "하이브리드 벡터 검색과 데이터베이스 거버넌스를 결합한 프로덕션 에이전틱 RAG 패턴"
    },
    {
      code: "ARC312-R / COM325",
      track: "ai",
      trackLabel: "AI · Bedrock · AgentCore",
      title: "멀티 에이전트 오케스트레이션 vs 코레오그래피",
      desc: "Step Functions와 EventBridge를 활용한 대규모 AgentCore 멀티 에이전트 워크플로 설계 비교"
    },
    {
      code: "CON201",
      track: "k8s",
      trackLabel: "Kubernetes · EKS",
      title: "The Future of Kubernetes on AWS (Amazon EKS 리더십)",
      desc: "멀티 클러스터 플랫폼 엔지니어링, 엣지 실행, 대규모 Amazon EKS 신기능 및 스케일링 전략"
    },
    {
      code: "SVS207",
      track: "serverless",
      trackLabel: "Serverless · Lambda",
      title: "Lambda 신형 실행 모델로 컴퓨트 스택 현대화",
      desc: "Durable Functions, Lambda Managed Instances, Lambda MicroVMs 등 차세대 실행 패러다임"
    },
    {
      code: "API314-R",
      track: "serverless",
      trackLabel: "Serverless · Lambda",
      title: "AWS Lambda Durable Functions 딥다이브",
      desc: "장기 실행·상태 유지 서버리스 워크플로와 AI 에이전트 연동 패턴 심층 해설"
    },
    {
      code: "ANT314",
      track: "data",
      trackLabel: "S3 · Data",
      title: "Amazon S3 Tables & Apache Iceberg 고성능 분석 아키텍처",
      desc: "S3 Tables 기반 레이크하우스 가속화 및 스토리지 티어 비용 최적화 전략"
    }
  ];

  let showPTFirst = false;
  let activeTrack = "all";

  function loadStarred() {
    try {
      return new Set(JSON.parse(localStorage.getItem(STAR_KEY) || "[]"));
    } catch (_) {
      return new Set();
    }
  }

  function saveStarred(set) {
    try {
      localStorage.setItem(STAR_KEY, JSON.stringify(Array.from(set)));
    } catch (_) {}
  }

  let starred = loadStarred();

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function formatCountdown(ms) {
    if (ms <= 0) return "LIVE NOW";
    const totalSec = Math.floor(ms / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return (days > 0 ? days + "일 " : "") + pad(hrs) + ":" + pad(mins) + ":" + pad(secs);
  }

  function keynoteState(ev, nowMs) {
    const startMs = Date.parse(ev.start);
    const endMs = Date.parse(ev.end);
    const preMs = startMs - 30 * 60 * 1000;
    if (nowMs >= startMs && nowMs <= endMs) return "live";
    if (nowMs >= preMs && nowMs < startMs) return "preshow";
    if (nowMs < preMs) return "upcoming";
    return "done";
  }

  function makeICS(ev) {
    function toIcsUtc(iso) {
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
    }
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//multi-agent-stack//reInvent 2026//KO",
      "BEGIN:VEVENT",
      "UID:" + ev.id + "@reinvent.awskr.net",
      "DTSTART:" + toIcsUtc(ev.start),
      "DTEND:" + toIcsUtc(ev.end),
      "SUMMARY:AWS re:Invent 2026 — " + ev.title,
      "DESCRIPTION:" + ev.focus + " | 연사: " + ev.speakers + " | 시청: " + LIVE_URL,
      "URL:" + LIVE_URL,
      "END:VEVENT",
      "END:VCALENDAR"
    ];
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = ev.id + ".ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function updateClocks(now) {
    const kstFmt = new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
    const ptFmt = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      month: "short",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
    document.getElementById("clock-kst").textContent = kstFmt.format(now);
    document.getElementById("clock-pt").textContent = ptFmt.format(now);
  }

  function renderHeroAndKeynotes(now) {
    const nowMs = now.getTime();
    let featured = KEYNOTES.find(function (ev) {
      const st = keynoteState(ev, nowMs);
      return st === "live" || st === "preshow" || st === "upcoming";
    });
    const heroStatus = document.getElementById("hero-status");
    const heroTitle = document.getElementById("hero-title");
    const heroMeta = document.getElementById("hero-meta");
    const heroSpeakers = document.getElementById("hero-speakers");
    const heroCountdown = document.getElementById("hero-countdown");

    if (featured) {
      const st = keynoteState(featured, nowMs);
      const startMs = Date.parse(featured.start);
      heroStatus.className =
        "pill " + (st === "live" ? "pill-live" : st === "preshow" ? "pill-preshow" : "pill-upcoming");
      heroStatus.textContent =
        st === "live" ? "🔴 LIVE NOW" : st === "preshow" ? "🟡 PRE-SHOW LIVE" : "NEXT KEYNOTE";
      heroTitle.textContent = featured.title;
      heroMeta.textContent = showPTFirst
        ? featured.ptLabel + " (" + featured.kstLabel + ")"
        : featured.kstLabel + " (" + featured.ptLabel + ")";
      heroSpeakers.textContent = "연사: " + featured.speakers + " · " + featured.focus;
      heroCountdown.textContent =
        st === "live" ? "LIVE 진행 중" : formatCountdown(startMs - nowMs);
    } else {
      heroStatus.className = "pill pill-done";
      heroStatus.textContent = "ON-DEMAND";
      heroTitle.textContent = "AWS re:Invent 2026 전체 키노트 종료";
      heroMeta.textContent = "모든 키노트와 50+ 주요 세션을 포털 및 AWS Events YouTube에서 다시 보실 수 있습니다.";
      heroSpeakers.textContent = "";
      heroCountdown.textContent = "ARCHIVE";
    }

    const list = document.getElementById("keynote-list");
    list.textContent = "";
    KEYNOTES.forEach(function (ev) {
      const st = keynoteState(ev, nowMs);
      const isNext = featured && featured.id === ev.id;
      const card = document.createElement("article");
      card.className = "card" + (st === "live" ? " is-live" : isNext ? " is-next" : "");

      const top = document.createElement("div");
      top.className = "card-top";
      const badge = document.createElement("span");
      badge.className =
        "pill " +
        (st === "live"
          ? "pill-live"
          : st === "preshow"
          ? "pill-preshow"
          : st === "upcoming"
          ? "pill-upcoming"
          : "pill-done");
      badge.textContent =
        st === "live"
          ? "🔴 LIVE"
          : st === "preshow"
          ? "🟡 프리쇼 중"
          : st === "upcoming"
          ? "예정"
          : "종료 · 온디맨드";
      top.appendChild(badge);
      card.appendChild(top);

      const h3 = document.createElement("h3");
      h3.className = "card-title";
      h3.textContent = ev.title;
      card.appendChild(h3);

      const timeEl = document.createElement("div");
      timeEl.className = "card-time";
      timeEl.textContent = showPTFirst ? ev.ptLabel : ev.kstLabel;
      card.appendChild(timeEl);

      const subEl = document.createElement("div");
      subEl.className = "card-subtime";
      subEl.textContent = showPTFirst ? ev.kstLabel : ev.ptLabel;
      card.appendChild(subEl);

      const desc = document.createElement("p");
      desc.className = "card-desc";
      desc.textContent = ev.focus;
      card.appendChild(desc);

      const spk = document.createElement("div");
      spk.className = "card-speakers";
      spk.textContent = "연사: " + ev.speakers;
      card.appendChild(spk);

      const actions = document.createElement("div");
      actions.className = "card-actions";
      const watch = document.createElement("a");
      watch.className = "btn btn-sm " + (st === "live" || st === "preshow" ? "btn-primary" : "btn-ghost");
      watch.href = LIVE_URL;
      watch.target = "_blank";
      watch.rel = "noopener noreferrer";
      watch.textContent = st === "done" ? "다시 보기" : "라이브 시청";
      actions.appendChild(watch);

      const icsBtn = document.createElement("button");
      icsBtn.className = "btn btn-sm btn-ghost";
      icsBtn.type = "button";
      icsBtn.textContent = "캘린더(.ics)";
      icsBtn.addEventListener("click", function () {
        makeICS(ev);
      });
      actions.appendChild(icsBtn);
      card.appendChild(actions);

      list.appendChild(card);
    });
  }

  function renderSessions() {
    const container = document.getElementById("session-list");
    container.textContent = "";
    const filtered = SESSIONS.filter(function (s) {
      if (activeTrack === "all") return true;
      if (activeTrack === "starred") return starred.has(s.code);
      return s.track === activeTrack;
    });

    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "card";
      empty.textContent = "선택한 조건의 세션이 없습니다. 관심 세션의 ★ 버튼을 눌러 즐겨찾기에 추가해 보세요.";
      container.appendChild(empty);
      return;
    }

    filtered.forEach(function (s) {
      const card = document.createElement("article");
      card.className = "card";

      const top = document.createElement("div");
      top.className = "card-top";
      const code = document.createElement("span");
      code.className = "session-code";
      code.textContent = s.code;
      top.appendChild(code);

      const star = document.createElement("button");
      const isStar = starred.has(s.code);
      star.className = "star-btn" + (isStar ? " is-starred" : "");
      star.type = "button";
      star.textContent = isStar ? "★ 관심" : "☆ 관심";
      star.addEventListener("click", function () {
        if (starred.has(s.code)) {
          starred.delete(s.code);
        } else {
          starred.add(s.code);
        }
        saveStarred(starred);
        renderSessions();
      });
      top.appendChild(star);
      card.appendChild(top);

      const h3 = document.createElement("h3");
      h3.className = "card-title";
      h3.textContent = s.title;
      card.appendChild(h3);

      const sub = document.createElement("div");
      sub.className = "card-subtime";
      sub.textContent = s.trackLabel;
      card.appendChild(sub);

      const desc = document.createElement("p");
      desc.className = "card-desc";
      desc.textContent = s.desc;
      card.appendChild(desc);

      container.appendChild(card);
    });
  }

  function tick() {
    const now = new Date();
    updateClocks(now);
    renderHeroAndKeynotes(now);
  }

  document.getElementById("tz-toggle").addEventListener("click", function (e) {
    showPTFirst = !showPTFirst;
    e.currentTarget.textContent = showPTFirst ? "표시 기준: PT (현지)" : "표시 기준: KST";
    tick();
  });

  document.getElementById("track-filters").addEventListener("click", function (e) {
    const btn = e.target.closest("button[data-track]");
    if (!btn) return;
    activeTrack = btn.getAttribute("data-track");
    document.querySelectorAll("#track-filters .chip").forEach(function (c) {
      c.classList.toggle("is-active", c === btn);
    });
    renderSessions();
  });

  tick();
  renderSessions();
  setInterval(tick, 1000);
})();
