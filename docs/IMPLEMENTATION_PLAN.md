# UNRHYME STAY 구현 계획 v1

## 구성

Next.js App Router·TypeScript·Tailwind CSS·Recharts, Supabase PostgreSQL·Cron, Vercel 배포 대상. Vitest·Playwright·ESLint로 검증한다. 서버 데이터 어댑터가 동일 SQL을 Supabase RPC 또는 개발용 내장 PostgreSQL(PGlite)에서 실행한다. PGlite는 로컬 실행·SQL 검증용이며 Vercel에서는 Supabase 미설정 시 오류를 반환한다.

## 데이터와 인터페이스

- 지점·객실 마스터, 시나리오별 예약, 객실박 원장, 시간별 실행 이력·현재 스냅샷 메타데이터.
- 금액·부대매출·비용·목표는 객실박에 저장한다. 업무 규칙·집계는 SQL에만 둔다.
- 비공개 `private` 스키마의 생성 함수는 owner만 실행. 공개 테이블은 RLS SELECT 전용. publishable key는 읽기만 가능하고 생성 함수 접근은 거부한다.
- `/overview`, `/performance`, `/operations`, `/profitability`, `/data-health`.
- `GET /api/dashboard`: screen/from/to/branches/scenario. 단일 DB 조회의 일관된 데이터·생성버전·기준시각 반환. 잘못된 입력 400, 연결 장애 503.
- `GET /api/export`: 동일 쿼리에 search/sort/desc/channel/status를 적용해 현재 화면 표와 일치하는 CSV. BOM·한글 헤더·CSV 이스케이프와 수식 주입 방지.

## 생성 절차

seed·버전·객실·고정 달력 구간으로 예약을 결정하여 실행 시점이 달라도 같은 예약 ID·숙박일·가격을 유지한다. 고정 구간마다 2~4박 예약을 배치하여 연박과 빈 날을 만들고 예약 생성·취소·노쇼·입실·퇴실 시각은 결정적으로 산출한다. 정비 구간에는 예약을 만들지 않는다. 생성된 이벤트 중 기준시각까지 도달한 것만 노출한다.

매시간 함수는 advisory lock을 획득하고 시간·시나리오·버전 키로 재실행을 방지한다. 단일 트랜잭션 내부에서 롤링 기간을 확장하고 검증 후 스냅샷 기준시각을 공개한다. 내부 실패 시 변경을 롤백하고 바깥 블록에 실패 이력을 남긴다. 재시도는 마지막 성공 이후 이벤트를 기준시각까지 평가하므로 누락된 시간도 따라잡는다. 시간별 스냅샷 이력만 보관하며 매번 전체 원장을 복제하지 않는다.

호스팅에서는 Supabase pg_cron이 `0 * * * *`로 실행한다. 로컬에서는 Next Node 프로세스의 타이머가 DB를 갱신하며 브라우저와 독립이다. 로컬 프로세스를 종료하면 타이머도 종료되므로 호스팅 Cron과 구별해 표시한다. 프런트엔드는 60초마다 조회하고 마지막 성공 90분 이후 지연 경고를 표시한다.

## 구현 순서

1. PRD·계획문서 저장 (R1~R8).
2. SQL 스키마·생성기·집계·권한·품질 검사, 로컬 어댑터 (R8).
3. 레이아웃·필터·개요·지점·수익성 (R1/R2/R4/R6).
4. 객실 상태판·입퇴실·객실 상세 (R3).
5. 데이터 상태·브리프·원자료·CSV·가이드·반응형 (R5/R7).
6. lint·타입·통합 테스트·빌드·E2E·실제 화면 확인. 결과와 미검증 영역은 README에 기록.

## 배포·운영

이번 작업은 로컬 구현까지이며 클라우드 생성/공개 배포/유료 결제를 하지 않는다. README에 Supabase migration·환경변수 이름·초기 생성·Cron 활성화 절차를 제공한다. 비밀값은 `.env.local`/플랫폼 secret store에만 저장하며 예제에는 이름만 둔다. 최초 연결 후 RLS와 RPC read-only 권한, 두 번의 실제 정각 실행을 확인한다.

중단: `cron.alter_job`의 active=false 또는 `cron.unschedule`로 해당 job만 중단. 앱은 직전 Vercel deployment로 복귀. SQL은 snapshot version·원장을 유지하고 파괴적 다운 마이그레이션은 자동 실행하지 않는다. 로컬 데이터는 `.tmp`의 재생성 가능한 합성 DB이며 삭제 전 서버를 종료한다.
