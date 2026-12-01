#!/usr/bin/env node
// re:Invent 2026 공식 세션 카탈로그(catalog.awsevents.com)에서 라이브 중계(Simulcast·Mainstage) 세션을 받아
// src/catalog.json으로 저장한다. 카탈로그 페이지가 브라우저에서 쓰는 공개 검색 API를 그대로 호출한다.
//
//   node scripts/sync-catalog.mjs          # src/catalog.json 갱신
//
// 위젯 ID와 API 토큰은 카탈로그 공개 페이지의 HTML에 그대로 들어 있는 브라우저용 공개 값이라 비밀이 아니다.
// 바뀌면 환경 변수 RF_WIDGET_ID, RF_API_TOKEN으로 덮어쓰거나 아래 기본값을 고친다.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const API = "https://catalog.awsevents.com/api/search";
const WIDGET_ID = process.env.RF_WIDGET_ID ?? "5ZObaaeh1TYrOM0R9vAsog0Rf416BSgN";
const API_TOKEN = process.env.RF_API_TOKEN ?? "lT7vhIXFzcEl7hytvV6Le6Ekr0BunchS";
const OUT = fileURLToPath(new URL("../src/catalog.json", import.meta.url));

async function search(term, from) {
  const body = new URLSearchParams({ search: term, type: "session" });
  if (from) body.set("from", String(from));
  const res = await fetch(API, {
    method: "POST",
    headers: {
      rfWidgetId: WIDGET_ID,
      rfApiProfileId: API_TOKEN,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!res.ok) throw new Error(`catalog API ${res.status}`);
  const json = await res.json();
  // 첫 페이지는 sectionList 안에, 이후 페이지는 최상위에 items가 온다.
  return json.sectionList?.[0] ?? json;
}

async function fetchAll(term) {
  const out = [];
  let from = 0;
  for (let n = 0; n < 200; n++) {
    const page = await search(term, from);
    out.push(...(page.items ?? []));
    from += page.items?.length || 50;
    if (!page.items?.length || from >= (page.total ?? Infinity)) break;
  }
  return out;
}

const attr = (item, name) =>
  (item.attributevalues ?? []).filter((a) => a.attribute === name).map((a) => a.value);

function toUtcIso(s) {
  // "2026/12/01 22:30:00" (UTC) -> ISO
  return s ? `${s.replace(/\//g, "-").replace(" ", "T")}Z` : "";
}

// 'Simulcast'는 중계 표시가 붙은 세션, 'Mainstage'는 메인 스테이지 세션이다. 코드 기준으로 합친다.
const byCode = new Map();
for (const term of ["Simulcast", "Mainstage"]) {
  for (const it of await fetchAll(term)) byCode.set(it.code, it);
}
const raw = [...byCode.values()];
const seen = new Set();
const skipped = [];
const sessions = [];
for (const it of raw) {
  const isLive = attr(it, "Session Appendices").includes("Simulcast") || it.type === "Mainstage";
  if (!isLive || it.type === "Keynote") continue;
  const t = it.times?.[0];
  if (!t?.utcStartTime || !t?.utcEndTime) continue;
  const start = toUtcIso(t.utcStartTime);
  const key = `${it.title}|${start}`;
  if (seen.has(key)) {
    // 같은 제목·시작 시각의 중계 반복 코드(-SC2 등)는 하나만 둔다
    skipped.push(it.code);
    continue;
  }
  seen.add(key);
  sessions.push({
    code: it.code,
    title: it.title,
    type: it.type,
    topic: attr(it, "Topic")[0] ?? (it.type === "Mainstage" ? "Mainstage" : "기타"),
    level: (attr(it, "Level")[0] ?? "").replace(/^\d+\s*[–-]\s*/, "").replace(/^No Level$/i, ""),
    start,
    end: toUtcIso(t.utcEndTime),
    speakers: (it.participants ?? [])
      .slice(0, 3)
      .map((p) => [`${p.globalFirstname ?? ""} ${p.lastName ?? ""}`.trim(), p.globalCompany].filter(Boolean).join(", "))
      .filter(Boolean),
    abstract: String(it.abstract ?? "").replace(/\s+/g, " ").trim().slice(0, 280),
  });
}
sessions.sort((a, b) => a.start.localeCompare(b.start) || a.code.localeCompare(b.code));
writeFileSync(OUT, JSON.stringify({ source: "https://catalog.awsevents.com/", count: sessions.length, sessions }, null, 1) + "\n");
console.log(`${sessions.length} sessions -> ${OUT} (같은 제목·시작 중복 ${skipped.length}개 제외: ${skipped.join(", ")})`);
