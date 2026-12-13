# UNRHYME STAY 공개 데모 배포

목표는 누구나 로그인 없이 운영 도메인에서 5개 화면과 CSV를 조회할 수 있게 하는 것이다. 공개 대상에는 화면과 API 외에 Supabase의 조회 가능한 합성 원장도 포함된다. 실제 고객·예약·매출 자료는 넣지 않는다.

## 1. 배포 대상 확인

- [공개 데모](https://unrhyme-demo-hotel.vercel.app)의 Vercel 프로젝트는 `unrhyme-demo-hotel`, [Vercel Functions](https://vercel.com/docs/regions) 리전은 `icn1`(서울)이다. 사용자가 지정한 전용 Supabase 프로젝트는 `unrhyme-hotel`, [DB 리전](https://supabase.com/docs/guides/platform/regions)은 `ap-south-1`(뭄바이)이다.
- 새 프로젝트 생성, 비용, 외부 공개는 승인 범위를 확인한다. 영업·홍보용이면 [Vercel Hobby의 개인·비상업적 이용 조건](https://vercel.com/docs/plans/hobby)을 확인하고 사용 목적에 맞는 팀을 선택한다.
- 배포할 소스에 [Vercel 설정](../vercel.json), 두 SQL 마이그레이션, [사전 검사](../scripts/check-deploy.ts)가 포함되어 있어야 한다. Git 연동 시 저장소는 `ckyw/unrhyme-demo-hotel`, 운영 브랜치는 `main`이다. 로컬 변경을 반영하기 전의 원격 커밋을 배포하지 않는다.

## 2. 전용 Supabase 초기화

현재 프로젝트는 SQL Editor에서 초기화했다. CLI 마이그레이션 이력에 자동 등록되지 않으므로 기존 프로젝트에 재적용하지 않는다. 새 합성데이터 전용 프로젝트에서만 Data API와 `public` 스키마 사용 여부를 확인한 뒤 아래 순서로 초기화한다. `private`은 노출하지 않는다.

1. [객실·예약·원장과 조회 함수](../supabase/migrations/20261213104527_hotel_engine.sql)
2. [방문자 권한](../supabase/migrations/20261213124750_demo_read_permissions.sql)
3. [초기 생성 및 매시간 정각 갱신](../supabase/cron.sql)

초기 생성에서 `normal`, `peak`, `ota`가 각각 `success`, 68,400객실박인지 확인한다. [검증 SQL](../supabase/verify_deployment.sql)의 첫 쿼리에서 `anon`과 `authenticated`의 네 검사 값이 모두 참이어야 한다. Supabase Advisors에서 보안·성능 결과도 확인한다.

브라우저를 닫은 뒤 서로 다른 두 정각이 지나고 작업이 끝나면 두 번째 쿼리를 실행한다. 두 행 모두 `successful_scenarios = 3`, `verified = true`여야 한다. [Cron 작업 이력](https://supabase.com/docs/guides/cron)과 실제 생성 이력을 대조한다. 초기 수동 생성은 집계에서 제외한다. 실패 시 해당 시간의 `cron.job_run_details`와 `public.generation_runs`를 함께 확인한다.

## 3. Vercel 설정과 공개

Next.js 프로젝트 루트는 저장소 최상위이고 Node.js는 로컬 검증에 사용한 24.x를 권장한다. [Standard Protection](https://vercel.com/docs/deployment-protection)을 사용해 운영 도메인을 공개하고 Preview는 보호한다. Vercel Cron을 별도로 등록하지 않는다.

현재 두 변수는 Production 환경에만 등록했다. Preview도 빌드한다면 같은 합성데이터 전용 설정이 필요하다. 값은 Vercel의 환경변수 관리 화면에만 입력한다.

| 변수                                   | 값                                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | 전용 프로젝트의 기본 HTTPS 주소                                                     |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | [Publishable key](https://supabase.com/docs/guides/getting-started/api-keys)만 사용 |

`vercel.json`이 `npm ci` 후 `npm run check:deploy && npm run build`를 실행한다. 사전 검사는 세 시나리오의 실제 읽기 RPC, 최신 성공 이력, 90분 이내 스냅샷, 지점·객실·객실박 수와 30일 추이를 확인한다. 실패 시 설정이나 DB를 수정한 후 재빌드한다. 이 검사는 Cron 예약 실행을 증명하지 않는다.

## 4. 운영 도메인 확인과 중단

배포 후 현재 운영 도메인을 검사한다. 도메인이 바뀌면 경로와 끝의 슬래시를 제외한 주소를 사용한다.

```sh
npx playwright install chromium --only-shell
PUBLIC_DEMO_URL=https://unrhyme-demo-hotel.vercel.app npm run test:e2e
```

이 모드는 로컬 서버를 시작하지 않는다. 새 브라우저 세션으로 3개 화면 크기에서 총 18개 검사를 실행한다. 첫 화면 이동, 필터, 150개 객실, CSV, 잘못된 입력과 쓰기 거부, 세 시나리오의 Supabase 응답을 확인한다. 운영 도메인, 배포 커밋, 검사 결과와 실제 정각 두 번의 이력을 검증 기록에 남긴다.

문제가 생기면 직전 정상 배포로 복구한다. 첫 배포라면 프로젝트 접근을 제한하거나 일시 중지한다. 자동 갱신 중단은 [README](../README.md)의 `cron.alter_job`을 사용한다. 앱을 중단해도 DB 조회 권한은 유지되므로 DB 공개도 중단해야 한다면 해당 전용 프로젝트의 Data API를 비활성화한다. 원장은 삭제하지 않는다.
