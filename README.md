# AWS re:Invent 2026 — Keynote & Live Schedule (`reinvent.awskr.net`)

AWS re:Invent 2026(Nov 30 – Dec 4, 2026) 5대 공식 키노트와 주요 라이브 브레이크아웃 세션을 **한국 시간(KST) / 현지 시간(PT)** 기준으로 실시간 카운트다운과 함께 보여주는 정적 웹앱입니다.

- **URL**: https://reinvent.awskr.net
- **UI & 폰트**: React 19 + Vite + [AWS Cloudscape Design System](https://cloudscape.design/) (2026 AWS Console "one theme", 라이트/다크 모드) + `Ember Modern Text UI` & `Freesentation`
- **인프라 (CloudFront FREE Flat-Rate Plan)**: [`froguin/aws-whats-new-korean`](https://github.com/froguin/aws-whats-new-korean)의 공유 CloudFormation 템플릿(`infra/site/template.yaml`)으로 관리되는 `awskr-site-reinvent-live` 스택 (`us-east-1`: S3 OAC + CloudFront + WAFv2 WebACL + CloudFront FREE 플랜 + GitHub OIDC 배포 역할)
- **자동 배포**:
  - `src/**`, `index.html`, `package*.json` 변경 후 `main` 푸시 → `.github/workflows/deploy.yml`이 Vite 빌드 후 S3 동기화 및 CloudFront 캐시 무효화
  - `infra/site/params.env` 변경 후 `main` 푸시 → `.github/workflows/infra.yml`이 공유 재사용 워크플로(`deploy-site-infra.yml`)로 CloudFormation 스택 자동 배포
