# UNRHYME STAY

서울 4개 가상 지점·150객실의 숙박업 경영 분석과 현장 운영 조회 데모입니다. 실제 고객·예약·매출 자료를 사용하지 않습니다.

- [PRD](docs/PRD.md)
- [구현 계획](docs/IMPLEMENTATION_PLAN.md)
- 참조 UI: https://tsb-dashboard-demo.vercel.app/

## 로컬 실행

Node.js 22 이상에서 실행합니다. 이 작업에서는 Node.js 26.9.0을 사용했습니다.

```sh
npm ci
npm run dev
```

http://127.0.0.1:3000 을 엽니다. Supabase 환경변수가 없으면 개발용 내장 PostgreSQL인 PGlite를 사용합니다. 첫 요청은 3개 시나리오·205,200개 객실박을 생성하므로 약 10~20초가 걸릴 수 있습니다. 데이터는 재생성 가능한 `.tmp/hotel-db/`에 저장됩니다.

로컬 서버 프로세스가 실행 중이면 브라우저를 닫아도 서버 타이머가 매분 정각 슬롯을 확인하고 매시간 스냅샷을 갱신합니다. 서버가 중지되면 타이머도 멈춥니다. 이것은 호스팅된 Supabase Cron의 실행 보장이 아닙니다. 같은 로컬 DB를 사용하는 Next 서버를 여러 개 동시에 실행하지 마세요.

```sh
npm run build
npm start
```

프로덕션 빌드에는 공식 Webpack 옵션을 사용합니다. 이 실행 환경에서 Turbopack CSS 빌드는 내부 포트 권한 오류가 발생해 Webpack으로 검증했습니다. `next dev`는 Turbopack을 사용합니다.

## 화면

| 경로             | 내용                                            |
| ---------------- | ----------------------------------------------- |
| `/overview`      | 경영 KPI·추이·목표·지점 성과·브리프             |
| `/performance`   | 지점·객실 유형 비교·미래 30일 예약 확보         |
| `/operations`    | 오늘 객실 상태판·체크인/체크아웃·조회 전용 상세 |
| `/profitability` | 예약 채널 구성·수수료·공헌이익 구조             |
| `/data-health`   | 생성 이력·품질 점검·데이터 계약·지표 사전       |

기간·지점·시나리오는 URL로 유지됩니다. 표 검색·정렬·상태·채널 필터는 해당 화면의 CSV에도 적용됩니다. 경영 실적은 어제까지의 숙박일 기준이며 오늘 운영과 미래 예약을 합산하지 않습니다. 과거 365일을 넘는 전기 비교는 제공하지 않습니다.

## Supabase 연결과 시간별 Cron

**이번 구현에서는 클라우드 프로젝트를 만들거나 기존 프로젝트를 변경하지 않았습니다.** 아래는 연결이 승인된 합성데이터 전용 프로젝트에서 수행할 절차입니다. 공개 배포·새 프로젝트·유료 플랜은 별도 승인 후 진행합니다.

1. 전용 프로젝트의 SQL Editor에서 `supabase/migrations/20261213104527_hotel_engine.sql`을 실행합니다. 이 파일은 스키마·고정 재고·RLS·읽기 RPC·비공개 생성기를 설치합니다. 기존 동일 이름 테이블이 있는 프로젝트에 실행하지 마세요.
2. `.env.example`을 `.env.local`로 복사하고 프로젝트 URL과 publishable key를 해당 로컬 파일에 입력합니다. 실제 값은 저장소·채팅·로그에 남기지 않습니다. `service_role`이나 secret key는 필요하지 않습니다.
3. SQL Editor에서 `supabase/cron.sql`을 실행합니다. 초기 데이터가 생성되고 `unrhyme-stay-hourly` 작업이 `0 * * * *`로 등록됩니다. 전체 생성은 트랜잭션과 advisory lock으로 보호됩니다.
4. 앱을 재시작하고 데이터 상태 화면에서 **Supabase 연결**과 최근 성공 이력을 확인합니다.
5. 브라우저를 닫고 **서로 다른 두 정각의 실제 실행**을 기다린 후 아래 SQL로 확인합니다. 이 절차는 로컬의 가상 시각 테스트와 별개입니다.

```sql
select scenario, hour, completed_at, status, records
from public.generation_runs
order by hour desc, scenario
limit 12;

select j.jobname, d.status, d.start_time, d.end_time
from cron.job_run_details d
join cron.job j on j.jobid = d.jobid
where j.jobname = 'unrhyme-stay-hourly'
order by d.start_time desc
limit 4;
```

각 시나리오의 `records=68400`, `status='success'`와 최소 두 정각의 이력을 확인합니다. 함수 내부가 품질 실패를 기록하면 Cron SQL 자체는 성공으로 보일 수 있으므로 **generation_runs도 반드시 확인**합니다. Supabase 프로젝트가 일시 중지되면 Cron도 실행되지 않습니다. 서비스의 가용성과 사용량 제한은 사용 중인 플랜에서 확인해야 합니다.

앱 환경변수:

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
```

Vercel에는 두 값을 환경변수로 등록합니다. `VERCEL` 환경에서 Supabase가 누락되면 로컬 DB로 대체하지 않고 503을 반환합니다. Supabase Cron을 사용하므로 Vercel Cron 설정은 없습니다. 외부 서비스가 없는 로컬 모드를 운영 배포의 자동 갱신으로 보고하지 않습니다.

## 생성기·권한·복구

- PostgreSQL 함수가 생성과 KPI 계산의 단일 원천입니다. 클라이언트는 seed나 매출 계산을 복제하지 않습니다.
- 고정 달력 구간·지점·객실·시나리오·seed로 ID와 날짜를 결정합니다. 기존 예약을 재추첨하지 않습니다.
- 예약 상태와 객실 상태는 저장된 스냅샷 기준 시각에 도달한 이벤트로 계산합니다. 매시간 기준 시각을 트랜잭션으로 반영합니다.
- 한 시간 내 재실행은 무시합니다. 누락 시간은 다음 실행의 기준 시각까지 평가하므로 최종 상태를 따라잡습니다. 누락된 시간마다 허위 성공 이력을 추가하지 않습니다.
- 생성 실패는 내부 변경을 롤백하고 실패 이력을 남깁니다. 마지막 성공 스냅샷은 유지합니다.
- 방문자의 RLS 정책은 SELECT만 허용합니다. 노출된 view는 `security_invoker=true`, 비공개 생성 함수는 visitor 접근을 거부합니다.
- 공개 API는 GET만 제공합니다. 실제 운영 데이터·개인정보·유료 AI 호출은 없습니다.

Cron 중단:

```sql
select cron.alter_job(
  (select jobid from cron.job where jobname='unrhyme-stay-hourly'),
  active := false
);
```

앱 롤백은 직전 Vercel deployment를 복구합니다. 스키마나 원장을 자동 삭제하는 다운 마이그레이션은 제공하지 않습니다. 로컬 데모 초기화가 필요하면 서버를 먼저 종료하고 재생성 가능한 `.tmp/hotel-db/`만 삭제한 다음 재시작합니다.

## 검증

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium --only-shell
npm run test:e2e
```

SQL 통합 테스트는 150객실·객실 유형 배분·시나리오별 완전성·가중 KPI·원장/채널 합계·예약 중복·취소/노쇼/체크아웃일·실패 롤백·시간별 재실행·한국 자정·월말/연말·읽기 전용 권한을 검사합니다. CSV 테스트는 화면과 같은 필터·정렬, 한글·인용부호·줄바꿈·수식 주입 방지를 검사합니다.

Playwright는 1440×1000·768×1024·390×844에서 다섯 화면, 가로 넘침, 필터와 URL 복원, 객실 상세, Escape, 입퇴실 표, 차트 원자료와 CSV 다운로드를 검사합니다. 화면 캡처는 `.tmp/screenshots/`, 실행 보고서는 `playwright-report/`에 저장합니다.

최종 실행 결과와 남은 한계는 [검증 기록](docs/VERIFICATION.md)에 기록합니다.
