# AWS re:Invent 2026 — Keynote & Live Schedule (`reinvent.awskr.net`)

AWS re:Invent 2026(Nov 30 – Dec 4, 2026) 5대 공식 키노트와 주요 라이브 브레이크아웃 세션을 **한국 시간(KST) / 현지 시간(PT)** 기준으로 실시간 카운트다운과 함께 보여주는 정적 웹앱입니다.

- **URL**: https://reinvent.awskr.net
- **UI & 폰트**: React 19 + Vite + [AWS Cloudscape Design System](https://cloudscape.design/) (2026 AWS Console "one theme", 라이트/다크 모드) + `Ember Modern Text UI` & `Freesentation`
- **인프라 (CloudFront FREE Flat-Rate Plan)**: [`froguin/aws-whats-new-korean`](https://github.com/froguin/aws-whats-new-korean)의 공유 CloudFormation 템플릿(`infra/site/template.yaml`)으로 관리되는 `awskr-site-reinvent-live` 스택 (`us-east-1`: S3 OAC + CloudFront + WAFv2 WebACL + CloudFront FREE 플랜 + GitHub OIDC 배포 역할)
- **자동 배포**:
  - `src/**`, `index.html`, `package*.json` 변경 후 `main` 푸시 → `.github/workflows/deploy.yml`이 Vite 빌드 후 S3 동기화 및 CloudFront 캐시 무효화
  - `infra/site/params.env` 변경 후 `main` 푸시 → `.github/workflows/infra.yml`이 공유 재사용 워크플로(`deploy-site-infra.yml`)로 CloudFormation 스택 자동 배포

## 데이터 갱신

- 키노트별 라이브/다시보기 포털 주소: `src/links.json`에 `{ "ceo-keynote": { "live": "https://livefromreinvent.virtual.awsevents.com/media/..." } }`로 넣습니다(포털 주소만 허용, 없으면 포털 첫 화면). 포털 첫 화면의 키노트 목록(playlist)에서 각 키노트를 눌러 주소를 확인합니다.
- Readray 요약을 특정 노트로 연결하려면 `src/summaries.json`에 `https://readray.ai/digest/<세션>/<노트>` 주소를 직접 넣습니다. 자동 동기화는 이런 구체적인 주소를 덮어쓰지 않습니다.

- 키노트 요약 링크: Readray 공개 컬렉션의 요약(digest)을 `scripts/sync-summaries.mjs`가 YouTube 영상 ID로 키노트와 맞춰 `src/summaries.json`에 저장합니다(자동, 행사 후 중단). 지난 키노트 카드에는 `.ics` 대신 이 요약 링크가 나오고, 요약이 아직 없으면 컬렉션으로 연결됩니다. 직접 넣을 수도 있습니다(`readray.ai` 주소만 허용). Readray는 공개 API 문서가 없어 컬렉션 페이지가 쓰는 조회 주소를 읽으므로 형식이 바뀌면 동기화가 실패할 수 있습니다.

- 온라인 세션 목록: `src/sessions.json` — Live from re:Invent 포털 [아젠다](https://livefromreinvent.virtual.awsevents.com/agenda)의 세션(키노트 제외)과 각 세션의 포털 영상 주소입니다. 포털은 브라우저에서만 목록을 불러오므로, 아젠다 페이지에서 "View Earlier/Later Sessions"를 끝까지 펼친 뒤 카드 정보를 모아 갱신합니다. 키노트는 `src/data.ts`의 `KEYNOTES`에서 따로 관리합니다.
- 키노트 YouTube 영상: `node scripts/sync-youtube.mjs` — Amazon Web Services·AWS Events 채널의 스트림 목록에서 키노트 영상 ID를 찾아 `src/youtube.json`에 저장합니다. ID가 있으면 해당 영상으로 바로 연결하고, 없으면 방송 중에는 Amazon Web Services 채널 `/live`(현재 라이브로 바로 이동), 그 외에는 채널 스트림 목록으로 연결합니다.
- 자동 실행: YouTube는 GitHub Actions에서 오는 요청을 막으므로 `sync-youtube.mjs --due-only`, `sync-live-status.mjs`(라이브 종료 감지 -> `src/live-status.json`), `sync-session-youtube.mjs`(세션 영상 -> `src/session-youtube.json`)는 운영자 PC의 예약 작업이 5분마다 돌리고, 결과 JSON을 `Apply synced links` 워크플로(`.github/workflows/apply-sync.yml`)에 넘겨 검증·커밋·배포합니다. Readray 요약 동기화는 GitHub Actions(`summaries-sync.yml`)에서 돌아갑니다.
