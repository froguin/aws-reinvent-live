#!/usr/bin/env node
// Readray 컬렉션(공개)에 올라온 키노트 요약(digest)을 찾아 src/summaries.json에 저장한다.
// 컬렉션의 각 세션이 가진 YouTube 영상 ID를 src/youtube.json의 키노트 영상 ID와 맞춰 키노트를 정한다.
//
//   node scripts/sync-summaries.mjs
//
// Readray에는 공개 API 문서가 없다. 공개 컬렉션 페이지가 쓰는 조회 주소(api.readray.ai/backend/collections)를
// 그대로 읽으며, 형식이 바뀌면 이 스크립트가 실패한다(기존 summaries.json은 건드리지 않는다).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const COLLECTION_ID = 177777;
const API = `https://api.readray.ai/backend/collections?collectionId=${COLLECTION_ID}`;
const read = (name) => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/${name}`, import.meta.url)), "utf8"));
const OUT = fileURLToPath(new URL("../src/summaries.json", import.meta.url));

const res = await fetch(API, { headers: { Origin: "https://readray.ai", "User-Agent": "Mozilla/5.0" } });
if (!res.ok) throw new Error(`Readray ${res.status}`);
const data = await res.json();
if (!Array.isArray(data.sessions)) throw new Error("Readray 응답 형식이 달라졌습니다(sessions 없음)");
if (data.collections?.[0]?.collectionData?.shareType !== "public") {
  throw new Error("컬렉션이 공개 상태가 아닙니다");
}

const videoToKeynote = Object.fromEntries(Object.entries(read("youtube.json")).map(([k, v]) => [v, k]));
const current = read("summaries.json");
const found = {};
for (const s of data.sessions) {
  if (s.deletedAt || s.sessionData?.shareType !== "public") continue; // 공개된 digest만
  const videoId = s.resources?.find((r) => r.sourceId)?.sourceId;
  const key = videoToKeynote[videoId];
  if (!key || !Number.isSafeInteger(s.sid)) continue;
  const url = `https://readray.ai/digest/${s.sid}`;
  // 노트까지 가리키는 더 구체적인 주소(/digest/<sid>/<noteId>)를 직접 넣어 둔 경우 덮어쓰지 않는다.
  if (current[key]?.startsWith(`${url}/`) || current[key] === url) continue;
  found[key] = url;
}
const next = { ...current, ...found };
writeFileSync(OUT, JSON.stringify(next, null, 2) + "\n");
console.log(Object.keys(found).length ? `found: ${JSON.stringify(found)}` : "새 요약이 없습니다");
