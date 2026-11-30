# AWS re:Invent 2026 — Keynote & Live Schedule (`reinvent.awskr.net`)

AWS re:Invent 2026(Nov 30 – Dec 4, 2026) 5대 공식 키노트와 주요 라이브 브레이크아웃 세션을 **한국 시간(KST) / 현지 시간(PT)** 기준으로 실시간 카운트다운과 함께 보여주는 정적 웹페이지입니다.

- **URL**: https://reinvent.awskr.net
- **인프라**: Amazon S3 (`awskr-reinvent-live`, `ap-northeast-2`) + Amazon CloudFront (`E2GAGIO1DZPSRW`, OAC) + Amazon Route 53 (`awskr.net`)
- **자동 배포**: `main` 브랜치 푸시 시 GitHub Actions OIDC(`gh-reinvent-live-deploy`)로 S3 동기화 및 CloudFront 캐시 무효화
