# AWS re:Invent 2026 — 키노트 요약 & 다시보기 (`reinvent.awskr.net`)

AWS re:Invent 2026(Nov 30 – Dec 4, 2026) 5대 공식 키노트와 주요 온라인 세션을 보여주는 정적 웹앱입니다. 행사가 진행 중일 때는 **한국 시간(KST) / 현지 시간(PT)** 기준 카운트다운과 라이브 링크를, 모든 키노트가 끝난 뒤에는 첫 화면을 **키노트 요약 & 다시보기** 모드로 자동 전환합니다. 이때 상단 시계와 라이브 키노트 타임라인을 숨기고, 한국어 요약 카드 5개(제목·연사·요약 발췌·요약 보기·YouTube 다시보기)와 온라인 세션 목록만 보여줍니다. 페이지 제목과 메타 설명도 아카이브 기준으로 바뀝니다.

- **URL**: https://reinvent.awskr.net
- **UI & 폰트**: React 19 + Vite + [AWS Cloudscape Design System](https://cloudscape.design/) (2026 AWS Console "one theme", 라이트/다크 모드) + `Ember Modern Text UI` & `Freesentation`
- **인프라 (CloudFront FREE Flat-Rate Plan)**: [`froguin/aws-whats-new-korean`](https://github.com/froguin/aws-whats-new-korean)의 공유 CloudFormation 템플릿(`infra/site/template.yaml`)으로 관리되는 `awskr-site-reinvent-live` 스택 (`us-east-1`: S3 OAC + CloudFront + WAFv2 WebACL + CloudFront FREE 플랜 + GitHub OIDC 배포 역할)
- **자동 배포**:
  - `src/**`, `index.html`, `package*.json` 변경 후 `main` 푸시 → `.github/workflows/deploy.yml`이 Vite 빌드 후 S3 동기화 및 CloudFront 캐시 무효화
  - `infra/site/params.env` 변경 후 `main` 푸시 → `.github/workflows/infra.yml`이 공유 재사용 워크플로(`deploy-site-infra.yml`)로 CloudFormation 스택 자동 배포

## 데이터 갱신

- 키노트별 라이브/다시보기 포털 주소: `src/links.json`에 `{ "ceo-keynote": { "live": "https://livefromreinvent.virtual.awsevents.com/media/..." } }`로 넣습니다(포털 주소만 허용, 없으면 포털 첫 화면). 포털 첫 화면의 키노트 목록(playlist)에서 각 키노트를 눌러 주소를 확인합니다.
- 키노트 요약: `node scripts/summarize-keynotes.mjs` — 라이브가 끝나 YouTube 다시보기 자막(영어)이 생긴 키노트를 Amazon Bedrock으로 요약해 `src/summaries/<키노트 id>.json`에 저장합니다. 프리쇼는 빼고 본편("Please welcome"부터)만 씁니다. Amazon Ergo(`global.amazon.ergo-1.0`)가 작성하고 Claude Opus 5.5(`global.anthropic.claude-opus-5-5`)가 자막과 대조해 틀린 항목을 고치며, 최대 세 번 검증해 지적이 0건이 되거나 세 번째 지적이 3건 이하일 때만 저장합니다. 한자·일본어 혼입, 마크다운 기호, 길이 이상은 저장 전에 거릅니다. 한국어 문체 지침은 [`aws-whats-new-korean`](https://github.com/froguin/aws-whats-new-korean) 번역기의 지침을 따릅니다. 카드의 "요약" 버튼은 요약 파일이 있을 때만 나오고 `#summary/<키노트 id>` 화면을 엽니다(각 항목의 시각을 누르면 영상 그 지점으로 이동). 모델과 리전은 `SUMMARY_WRITER_MODEL`, `SUMMARY_VERIFIER_MODEL`, `SUMMARY_REGION` 환경 변수로 바꿀 수 있습니다. 다시 만들려면 `--id=<키노트 id> --force`를 붙입니다.

- 온라인 세션 목록: `src/sessions.json` — Live from re:Invent 포털 [아젠다](https://livefromreinvent.virtual.awsevents.com/agenda)의 세션(키노트 제외)과 각 세션의 포털 영상 주소입니다. 포털은 브라우저에서만 목록을 불러오므로, 아젠다 페이지에서 "View Earlier/Later Sessions"를 끝까지 펼친 뒤 카드 정보를 모아 갱신합니다. 키노트는 `src/data.ts`의 `KEYNOTES`에서 따로 관리합니다.
- 키노트 YouTube 영상: `node scripts/sync-youtube.mjs` — Amazon Web Services·AWS Events 채널의 스트림 목록에서 키노트 영상 ID를 찾아 `src/youtube.json`에 저장합니다. ID가 있으면 해당 영상으로 바로 연결하고, 없으면 방송 중에는 Amazon Web Services 채널 `/live`(현재 라이브로 바로 이동), 그 외에는 채널 스트림 목록으로 연결합니다.
- 자동 실행: YouTube는 GitHub Actions에서 오는 요청을 막으므로 `sync-youtube.mjs --due-only`, `sync-live-status.mjs`(키노트·세션의 라이브 종료와 다시보기 전환 감지 -> `src/live-status.json`, 사이트는 이때부터 LIVE 표시를 끕니다), `sync-session-youtube.mjs`(세션 영상 -> `src/session-youtube.json`), `summarize-keynotes.mjs`(종료가 확인된 키노트 요약), `retarget-vod.mjs`(라이브 영상이 비공개로 바뀌면 다시보기 영상으로 바꾸고 요약 시각을 본편 시작 기준으로 옮김), `link-whats-new.mjs`(신규 발표와 whats-new 소식 연결)는 운영자 PC의 예약 작업이 5분마다 돌립니다. 결과는 `Apply synced links` 워크플로(`.github/workflows/apply-sync.yml`)에 넘겨 검증·커밋·배포합니다(요약은 `summary_key`, `summary` 입력). 요약에는 운영자 PC의 AWS 자격 증명(Bedrock 호출 권한)이 필요합니다.
