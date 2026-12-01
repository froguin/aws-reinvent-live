# AWS re:Invent 2026 — Keynote & Live Schedule (`reinvent.awskr.net`)

AWS re:Invent 2026(Nov 30 – Dec 4, 2026) 5대 공식 키노트와 주요 라이브 브레이크아웃 세션을 **한국 시간(KST) / 현지 시간(PT)** 기준으로 실시간 카운트다운과 함께 보여주는 정적 웹앱입니다.

- **URL**: https://reinvent.awskr.net
- **UI & 폰트**: React 19 + Vite + [AWS Cloudscape Design System](https://cloudscape.design/) (2026 AWS Console "one theme", 라이트/다크 모드) + `Ember Modern Text UI` & `Freesentation`
- **인프라 (CloudFront FREE Flat-Rate Plan)**: [`froguin/aws-whats-new-korean`](https://github.com/froguin/aws-whats-new-korean)의 공유 CloudFormation 템플릿(`infra/site/template.yaml`)으로 관리되는 `awskr-site-reinvent-live` 스택 (`us-east-1`: S3 OAC + CloudFront + WAFv2 WebACL + CloudFront FREE 플랜 + GitHub OIDC 배포 역할)
- **자동 배포**:
  - `src/**`, `index.html`, `package*.json` 변경 후 `main` 푸시 → `.github/workflows/deploy.yml`이 Vite 빌드 후 S3 동기화 및 CloudFront 캐시 무효화
  - `infra/site/params.env` 변경 후 `main` 푸시 → `.github/workflows/infra.yml`이 공유 재사용 워크플로(`deploy-site-infra.yml`)로 CloudFormation 스택 자동 배포

## 데이터 갱신

- 키노트 요약 링크: Readray에서 만든 요약 주소를 `src/summaries.json`에 `{ "ceo-keynote": "https://readray.ai/..." }`처럼 넣으면(readray.ai 주소만 허용) 키노트 카드에 "요약 보기"가 나옵니다(키노트 id는 `src/data.ts`의 `KEYNOTES`). 영상이 확인되면 자동 갱신 워크플로가 이슈로 영상 주소를 알려 줍니다.

- 세션 카탈로그: `node scripts/sync-catalog.mjs` — 공식 카탈로그(catalog.awsevents.com)의 라이브 중계(Simulcast·Mainstage) 세션을 `src/catalog.json`에 저장합니다. 키노트는 `src/data.ts`의 `KEYNOTES`에서 따로 관리합니다.
- 키노트 YouTube 영상: `node scripts/sync-youtube.mjs` — Amazon Web Services·AWS Events 채널의 스트림 목록에서 키노트 영상 ID를 찾아 `src/youtube.json`에 저장합니다. ID가 있으면 해당 영상으로 바로 연결하고, 없으면 방송 중에는 Amazon Web Services 채널 `/live`(현재 라이브로 바로 이동), 그 외에는 채널 스트림 목록으로 연결합니다.
