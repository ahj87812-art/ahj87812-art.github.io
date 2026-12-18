/* 2027 실업급여·퇴직금 계산기 — 계산 코어 + 화면 바인딩 (한국어/영어 공용)
   기준:
   - 퇴직금: 근로자퇴직급여 보장법 §8, 근로기준법 시행령 §2 (평균임금 = 최근 3개월 임금총액 ÷ 3개월 총일수,
     상여금·연차수당은 최근 1년분의 3/12 가산, 퇴직금 = 1일 평균임금 × 30일 × 계속근로일수 ÷ 365)
   - 구직급여: 고용보험법 §45·§46·§50 및 별표 1, 고용보험법 시행령 §68
     · 2027년 최저임금 10,700원 (고용노동부 고시 제2026-60호, 2026.8.5)
     · 2027년 하한액(8시간) = 10,700 × 8 × 80% = 68,480원
     · 현행 시행령 상한액 = 113,500 × 60% = 68,100원 (2026.1.1. 이후 이직자)
     · 상한 연동 개정안(2026.9.22 입법예고): 하한의 103% 수준 약 70,534원 (공포 전, 2026.12.18 기준)
   모든 계산은 브라우저 안에서만 이루어집니다. */
(function (root) {
  'use strict';

  /* ───────────────────────── 규칙 상수 ───────────────────────── */
  var MIN_WAGE = { 2026: 10320, 2027: 10700 };
  var CAP = { 2026: 68100, 2027: { current: 68100, reform: 70534 } };
  var DAYS_TABLE = {
    under50: [120, 150, 180, 210, 240],
    over50: [120, 180, 210, 240, 270]
  };
  var BRACKET_LABEL = {
    ko: ['1년 미만', '1년 이상 ~ 3년 미만', '3년 이상 ~ 5년 미만', '5년 이상 ~ 10년 미만', '10년 이상'],
    en: ['Under 1 year', '1 – under 3 years', '3 – under 5 years', '5 – under 10 years', '10 years or more']
  };
  var THREE_MONTH_DAYS = 92; /* 구직급여 기초일액 계산에 쓰는 3개월 환산 일수 (실제 달력 일수 89~92일) */

  /* ───────────────────────── 날짜 도우미 ───────────────────────── */
  function parseYmd(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s).trim());
    if (!m) return null;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var d = new Date(t);
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return t;
  }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }
  function addMonthsClamped(ms, delta) {
    var d = new Date(ms);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + delta;
    y += Math.floor(m / 12);
    m = ((m % 12) + 12) % 12;
    var day = d.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return Date.UTC(y, m, Math.min(day, last));
  }
  function auto3mDays(endMs) {
    if (endMs == null) return THREE_MONTH_DAYS;
    var n = daysBetween(addMonthsClamped(endMs, -3), endMs);
    return n > 0 ? n : THREE_MONTH_DAYS;
  }

  /* ───────────────────────── 계산 코어: 퇴직금 ───────────────────────── */
  function calcSeverance(input) {
    var days = Math.max(0, Math.floor(Number(input.days) || 0));
    var monthly = Math.max(0, Number(input.monthly) || 0);
    var bonus = Math.max(0, Number(input.bonus) || 0);
    var leave = Math.max(0, Number(input.leave) || 0);
    var days3m = Math.round(Number(input.days3m) || 0);
    if (!(days3m > 0)) days3m = THREE_MONTH_DAYS;

    var threeMonthWages = monthly * 3;
    var bonusAdd = bonus * 3 / 12;
    var leaveAdd = leave * 3 / 12;
    var wageTotal = threeMonthWages + bonusAdd + leaveAdd;
    var avgDaily = wageTotal / days3m;
    var thirty = avgDaily * 30;
    var amount = Math.round(thirty * (days / 365));
    var eligible = days >= 365 && monthly > 0;

    return {
      days: days, monthly: monthly, bonus: bonus, leave: leave, days3m: days3m,
      threeMonthWages: threeMonthWages, bonusAdd: bonusAdd, leaveAdd: leaveAdd,
      wageTotal: wageTotal, avgDaily: avgDaily, thirty: thirty, amount: amount,
      eligible: eligible, years: days / 365
    };
  }

  /* ───────────────────────── 계산 코어: 실업급여(구직급여) ───────────────────────── */
  function calcUnemployment(input) {
    var year = Number(input.year) === 2026 ? 2026 : 2027;
    var hours = Math.min(8, Math.max(1, Math.round(Number(input.hours) || 8)));
    var monthly = Math.max(0, Number(input.monthly) || 0);
    var age50 = !!input.age50;
    var bracket = Math.min(4, Math.max(0, Math.floor(Number(input.bracket) || 0)));
    var capMode = (year === 2027 && input.capMode === 'reform') ? 'reform' : 'current';

    var minWage = MIN_WAGE[year];
    var lower = Math.round(minWage * hours * 0.8);
    var upper = year === 2026 ? CAP[2026] : (capMode === 'reform' ? CAP[2027].reform : CAP[2027].current);
    var avgDaily = monthly * 3 / THREE_MONTH_DAYS;
    var sixty = avgDaily * 0.6;
    var capped = Math.min(sixty, upper);
    var daily = Math.max(lower, capped);
    var reversal = lower > upper;

    var applied;
    if (reversal) applied = 'reversal';
    else if (daily <= lower + 0.001) applied = 'lower';
    else if (daily >= upper - 0.001) applied = 'upper';
    else applied = 'sixty';

    var days = DAYS_TABLE[age50 ? 'over50' : 'under50'][bracket];
    var monthly30 = daily * 30;
    var total = daily * days;

    return {
      year: year, hours: hours, monthly: monthly, age50: age50, bracket: bracket, capMode: capMode,
      minWage: minWage, lower: lower, upper: upper, avgDaily: avgDaily, sixty: sixty,
      daily: daily, applied: applied, reversal: reversal,
      days: days, monthly30: monthly30, total: total
    };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      calcSeverance: calcSeverance, calcUnemployment: calcUnemployment,
      auto3mDays: auto3mDays, parseYmd: parseYmd, daysBetween: daysBetween
    };
  }

  /* ───────────────────────── 화면 텍스트 ───────────────────────── */
  var TEXT = {
    ko: {
      won: function (n) { return Math.round(n).toLocaleString('ko-KR') + '원'; },
      num: function (n) { return Math.round(n).toLocaleString('ko-KR'); },
      dec1: function (n) { return (Math.round(n * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); },
      dec2: function (n) { return (Math.round(n * 100) / 100).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); },
      svHeroSub: function (avg, years, days) {
        return '1일 평균임금 ' + this.won(avg) + ' × 30일 × ' + this.dec2(years) + '년(' + this.num(days) + '일)';
      },
      svChipAvg: function (avg) { return '1일 평균임금 ' + this.won(avg); },
      svChipDays: function (days) { return '근속 ' + this.num(days) + '일'; },
      svAvgMeta: function (d3) { return '3개월 임금총액 ÷ ' + d3 + '일'; },
      svWageMeta: function (three, add) { return '월급 ' + this.won(three) + ' + 상여·연차 ' + this.won(add); },
      svDaysMeta: function (years, days) { return this.dec2(years) + '년 · 365일 기준'; },
      svMultiple: function (m) { return this.dec2(m) + '개월'; },
      svMultipleMeta: '세전 월급 대비 (퇴직금 ÷ 월급)',
      svZeroHint: '월급과 근속일수를 입력하면 예상 퇴직금이 계산됩니다.',
      svWarnShort: '계속근로기간이 1년(365일) 미만입니다. 1년 미만이거나 4주 평균 주 15시간 미만으로 일했다면 퇴직금 지급 대상이 아닙니다(근로자퇴직급여 보장법 제4조).',
      svWarnDates: '퇴사일이 입사일보다 빠릅니다. 날짜를 확인하세요.',
      svWarnNoDays: '근속일수를 1일 이상 입력하세요.',
      svHintDates: function (auto) { return '퇴사일 직전 3개월을 자동 계산한 값입니다(기본 ' + auto + '일). 필요하면 직접 고칠 수 있습니다.'; },
      svHintManual: '3개월 임금총액을 나누는 달력 일수입니다. 보통 89~92일(기본 92일)입니다.',
      svBdThreeLabel: '3개월 월급 합계 <span class="label-note">월급 × 3</span>',
      svBdBonusLabel: '상여금 가산 <span class="label-note">최근 1년 × 3/12</span>',
      svBdLeaveLabel: '연차수당 가산 <span class="label-note">최근 1년 × 3/12</span>',
      svBdTotalLabel: '3개월 임금총액',
      svBdAvgLabel: function (d3) { return '1일 평균임금 <span class="label-note">3개월 임금총액 ÷ ' + d3 + '일</span>'; },
      svBd30Label: '30일분 평균임금 <span class="label-note">1일 평균임금 × 30일</span>',
      svBdAmountLabel: function (days) { return '예상 퇴직금(세전) <span class="label-note">× (' + this.num(days) + '일 ÷ 365)</span>'; },
      copyTitleSv: '[2027 퇴직금 계산 결과]',
      copySvDays: '재직일수',
      copySvInput: '퇴직 전 월급(3개월 평균)',
      copySvBonus: '최근 1년 상여금',
      copySvLeave: '최근 1년 연차수당',
      copySvTotal: '3개월 임금총액',
      copySvAvg: '1일 평균임금',
      copySvAmount: '예상 퇴직금(세전)',
      copySource: '계산기',
      copyOk: '✓ 결과를 복사했습니다',
      copyFail: '복사가 막혔습니다. 화면의 결과를 길게 눌러 복사하세요.',
      copyBtnSv: '📋 퇴직금 결과 복사',
      copyBtnUl: '📋 실업급여 결과 복사',
      ulKicker: function (y) { return '예상 실업급여 총 수령액 · ' + y + '년 이직 기준'; },
      ulHeroSub: function (daily, days, m30) {
        return '1일 ' + this.won(daily) + ' × ' + days + '일 · 30일 환산 월 ' + this.won(m30);
      },
      ulChipDays: function (days) { return '소정급여일수 ' + days + '일'; },
      ulType: { lower: '하한액 적용', reversal: '하한액 적용 · 상·하한 역전', upper: '상한액 적용', sixty: '평균임금 60% 적용' },
      ulDailyMeta: function (r) {
        return '하한 ' + this.won(r.lower) + ' · 상한 ' + this.won(r.upper) + (r.year === 2027 && r.capMode === 'current' ? '(현행)' : r.year === 2027 ? '(개정안 가정)' : '(2026년)');
      },
      ulMonthlyMeta: '1일 × 30일 환산 · 실업인정 일수에 따라 달라짐',
      ulDaysMeta: function (r) {
        var age = r.age50 ? '50세 이상·장애인' : '50세 미만';
        return age + ' · ' + BRACKET_LABEL.ko[r.bracket];
      },
      ulSixtyMeta: function (r) { return '1일 평균임금 ' + this.won(r.avgDaily) + ' × 60%'; },
      ulBdMonthlyLabel: '퇴직 전 월급(3개월 평균)',
      ulBdThreeLabel: '3개월 임금 합계 <span class="label-note">월급 × 3</span>',
      ulBdAvgLabel: '1일 평균임금 <span class="label-note">3개월 임금 ÷ 92일</span>',
      ulBdSixtyLabel: '평균임금의 60% <span class="label-note">기초 구직급여일액</span>',
      ulBdLowerLabel: function (r) { return '하한액 <span class="label-note">' + this.num(r.minWage) + '원 × ' + r.hours + '시간 × 80%</span>'; },
      ulBdUpperLabel: function (r) {
        var note = r.year === 2026 ? '2026년 시행령' : (r.capMode === 'reform' ? '개정안 가정 · 확정 아님' : '현행 시행령');
        return '상한액 <span class="label-note">' + note + '</span>';
      },
      ulBdDailyLabel: '적용 1일 구직급여액',
      ulBdMonthly30Label: '예상 월 수령액 <span class="label-note">1일 × 30일 환산</span>',
      ulBdTotalLabel: function (r) { return '예상 총 수령액 <span class="label-note">1일 × ' + r.days + '일(소정급여일수)</span>'; },
      ulZeroHint: '퇴직 전 월급을 입력하면 예상 실업급여가 계산됩니다.',
      ulNotice2027CurrentReversal: '2027년 이직 · <strong>현행 시행령 기준</strong> — 하한액 68,480원(8시간)이 현행 상한액 68,100원보다 380원 높은 <strong>역전 상태</strong>라, 소득과 관계없이 1일 68,480원이 지급됩니다(고용보험법 제46조 제2항). 정부는 상한을 하한의 103%(약 70,534원)로 올리는 시행령 개정안을 2026.9.22 입법예고했으며 2026.12.18 현재 공포 전입니다. 공포되면 위에서 “개정안(약 70,534원)”을 골라 다시 확인하세요.',
      ulNotice2027CurrentPart: function (h, lower) {
        return '2027년 이직 · <strong>현행 시행령 기준</strong> — 1일 소정근로시간 ' + h + '시간 기준 하한액은 ' + this.won(lower) + ', 상한액은 68,100원입니다. 8시간 전일제는 하한 68,480원이 상한 68,100원보다 높은 역전 상태이며, 상한 연동 개정안(약 70,534원)의 공포 여부를 확인하세요.';
      },
      ulNotice2027Reform: '2027년 이직 · <strong>상한 연동 개정안 가정</strong> — 상한액을 하한의 103%인 약 70,534원으로 가정했습니다. 2026.9.22 입법예고된 시행령 개정안(기초일액 상한 = 최저임금 × 8시간 × 1.374, 60% 적용 시 약 70,568원)은 2026.12.18 현재 공포 전이라 <strong>확정 금액이 아닙니다</strong>. 실제 지급액은 고용센터 수급자격 결정으로 확인하세요.',
      ulNotice2026: '2026년 이직 기준 — 최저임금 10,320원, 하한액 66,048원(8시간)·상한액 68,100원입니다. <strong>2026년 12월 31일까지</strong> 퇴사(이직)하면 2026년 금액이, <strong>2027년 1월 1일 이후</strong> 이직하면 2027년 금액(하한 68,480원)이 적용됩니다.',
      copyTitleUl: function (y) { return '[' + y + ' 실업급여(구직급여) 계산 결과]'; },
      copyUlCond: function (r) {
        return '이직 연도 ' + r.year + '년 · ' + (r.age50 ? '50세 이상 또는 장애인' : '50세 미만') + ' · 피보험기간 ' + BRACKET_LABEL.ko[r.bracket] + ' · 1일 소정근로시간 ' + r.hours + '시간';
      },
      copyUlWage: '퇴직 전 월급(3개월 평균)',
      copyUlAvg: '1일 평균임금',
      copyUlSixty: '평균임금의 60%',
      copyUlLower: '하한액',
      copyUlUpper: '상한액',
      copyUlDaily: '적용 1일 구직급여액',
      copyUlMonthly: '예상 월 수령액(30일 환산)',
      copyUlDays: '소정급여일수',
      copyUlTotal: '예상 총 수령액',
      yearSegLabel2027: '2027년 이직', yearSegLabel2026: '2026년 이직'
    },
    en: {
      won: function (n) { return Math.round(n).toLocaleString('en-US') + ' KRW'; },
      num: function (n) { return Math.round(n).toLocaleString('en-US'); },
      dec1: function (n) { return (Math.round(n * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); },
      dec2: function (n) { return (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); },
      svHeroSub: function (avg, years, days) {
        return 'Daily average wage ' + this.won(avg) + ' × 30 days × ' + this.dec2(years) + ' yrs (' + this.num(days) + ' days)';
      },
      svChipAvg: function (avg) { return 'Daily average ' + this.won(avg); },
      svChipDays: function (days) { return this.num(days) + ' days of service'; },
      svAvgMeta: function (d3) { return '3-month wage total ÷ ' + d3 + ' days'; },
      svWageMeta: function (three, add) { return 'Salary ' + this.won(three) + ' + bonus/leave ' + this.won(add); },
      svDaysMeta: function (years, days) { return this.dec2(years) + ' years · 365-day year'; },
      svMultiple: function (m) { return this.dec2(m) + ' months'; },
      svMultipleMeta: 'vs. gross monthly salary (severance ÷ salary)',
      svZeroHint: 'Enter your salary and days of service to estimate severance pay.',
      svWarnShort: 'Less than 1 year (365 days) of continuous service. Severance pay is not owed to employees who worked under 1 year or averaged under 15 hours per week (Act on the Guarantee of Employees’ Retirement Benefits, Art. 4).',
      svWarnDates: 'The leaving date is earlier than the joining date. Please check the dates.',
      svWarnNoDays: 'Enter at least 1 day of service.',
      svHintDates: function (auto) { return 'Auto-filled from the 3 calendar months before your leaving date (default ' + auto + ' days). You can edit it.'; },
      svHintManual: 'Calendar days in the 3-month reference period — usually 89–92 (default 92).',
      svBdThreeLabel: '3 months of salary <span class="label-note">monthly salary × 3</span>',
      svBdBonusLabel: 'Annual bonus added <span class="label-note">last 12 months × 3/12</span>',
      svBdLeaveLabel: 'Unused annual leave pay added <span class="label-note">last 12 months × 3/12</span>',
      svBdTotalLabel: 'Total wages, 3 months',
      svBdAvgLabel: function (d3) { return 'Daily average wage <span class="label-note">3-month total ÷ ' + d3 + ' days</span>'; },
      svBd30Label: '30 days of average wage <span class="label-note">daily average × 30</span>',
      svBdAmountLabel: function (days) { return 'Estimated severance pay (before tax) <span class="label-note">× (' + this.num(days) + ' days ÷ 365)</span>'; },
      copyTitleSv: '[2027 Korea Severance Pay Estimate]',
      copySvDays: 'Days of service',
      copySvInput: 'Average monthly salary (gross)',
      copySvBonus: 'Annual bonus (last 12 months)',
      copySvLeave: 'Unused annual leave pay (last 12 months)',
      copySvTotal: 'Total wages, 3 months',
      copySvAvg: 'Daily average wage',
      copySvAmount: 'Estimated severance pay (before tax)',
      copySource: 'Calculator',
      copyOk: '✓ Result copied',
      copyFail: 'Copy was blocked. Press and hold the text to copy.',
      copyBtnSv: '📋 Copy severance result',
      copyBtnUl: '📋 Copy benefit result',
      ulKicker: function (y) { return 'Estimated total unemployment benefit · ' + y + ' job-leaver rules'; },
      ulHeroSub: function (daily, days, m30) {
        return this.won(daily) + '/day × ' + days + ' days · ' + this.won(m30) + ' per 30 days';
      },
      ulChipDays: function (days) { return days + ' benefit days'; },
      ulType: { lower: 'Lower limit applied', reversal: 'Lower limit · cap below floor', upper: 'Upper limit applied', sixty: '60% of average wage applied' },
      ulDailyMeta: function (r) {
        return 'Floor ' + this.won(r.lower) + ' · Cap ' + this.won(r.upper) + (r.year === 2027 && r.capMode === 'current' ? ' (current)' : r.year === 2027 ? ' (reform est.)' : ' (2026)');
      },
      ulMonthlyMeta: 'Daily amount × 30 days · varies with recognised job-search days',
      ulDaysMeta: function (r) {
        var age = r.age50 ? 'Age 50+ or disability' : 'Under age 50';
        return age + ' · ' + BRACKET_LABEL.en[r.bracket];
      },
      ulSixtyMeta: function (r) { return 'Daily average wage ' + this.won(r.avgDaily) + ' × 60%'; },
      ulBdMonthlyLabel: 'Average monthly salary (gross)',
      ulBdThreeLabel: 'Wages, 3 months <span class="label-note">monthly salary × 3</span>',
      ulBdAvgLabel: 'Daily average wage <span class="label-note">3 months ÷ 92 days</span>',
      ulBdSixtyLabel: '60% of average wage <span class="label-note">base daily benefit</span>',
      ulBdLowerLabel: function (r) { return 'Lower limit <span class="label-note">' + this.num(r.minWage) + ' KRW × ' + r.hours + ' h × 80%</span>'; },
      ulBdUpperLabel: function (r) {
        var note = r.year === 2026 ? '2026 decree' : (r.capMode === 'reform' ? 'reform estimate · not final' : 'current decree');
        return 'Upper limit <span class="label-note">' + note + '</span>';
      },
      ulBdDailyLabel: 'Daily job-search benefit applied',
      ulBdMonthly30Label: 'Estimated monthly benefit <span class="label-note">daily × 30 days</span>',
      ulBdTotalLabel: function (r) { return 'Estimated total benefit <span class="label-note">daily × ' + r.days + ' days</span>'; },
      ulZeroHint: 'Enter your pre-leaving monthly salary to estimate your benefit.',
      ulNotice2027CurrentReversal: '2027 job-leavers · <strong>current decree</strong> — the floor of 68,480 KRW (8 h) is 380 KRW higher than the current cap of 68,100 KRW. Because of this <strong>inversion</strong>, everyone receives 68,480 KRW per day regardless of salary (Employment Insurance Act, Art. 46(2)). The government pre-announced (22 Sep 2026) a decree raising the cap to 103% of the floor (about 70,534 KRW); as of 18 Dec 2026 it has not been promulgated. Once it is, choose “Reform estimate (≈70,534 KRW)” above to recalculate.',
      ulNotice2027CurrentPart: function (h, lower) {
        return '2027 job-leavers · <strong>current decree</strong> — for a ' + h + '-hour contracted day the floor is ' + this.won(lower) + ' and the cap is 68,100 KRW. For a full 8-hour day the floor (68,480 KRW) is above the cap (68,100 KRW); check whether the cap-indexation reform (≈70,534 KRW) has been promulgated.';
      },
      ulNotice2027Reform: '2027 job-leavers · <strong>cap-indexation reform assumed</strong> — the cap is assumed at 103% of the floor, about 70,534 KRW. The pre-announced decree of 22 Sep 2026 (base daily wage cap = minimum wage × 8 h × 1.374, 60% of which is about 70,568 KRW) had not been promulgated as of 18 Dec 2026, so this is <strong>not a final figure</strong>. Confirm with your local employment centre.',
      ulNotice2026: '2026 job-leavers — minimum wage 10,320 KRW, floor 66,048 KRW (8 h), cap 68,100 KRW. Leaving <strong>on or before 31 Dec 2026</strong> uses the 2026 amounts; leaving <strong>on or after 1 Jan 2027</strong> uses the 2027 floor of 68,480 KRW.',
      copyTitleUl: function (y) { return '[' + y + ' Korea Unemployment Benefit Estimate]'; },
      copyUlCond: function (r) {
        return 'Leaving year ' + r.year + ' · ' + (r.age50 ? 'Age 50+ or disability' : 'Under age 50') + ' · Insured period ' + BRACKET_LABEL.en[r.bracket] + ' · Contracted hours/day ' + r.hours + ' h';
      },
      copyUlWage: 'Average monthly salary (gross)',
      copyUlAvg: 'Daily average wage',
      copyUlSixty: '60% of average wage',
      copyUlLower: 'Lower limit',
      copyUlUpper: 'Upper limit',
      copyUlDaily: 'Daily benefit applied',
      copyUlMonthly: 'Estimated monthly benefit (30 days)',
      copyUlDays: 'Benefit days (statutory)',
      copyUlTotal: 'Estimated total benefit',
      yearSegLabel2027: 'Leaving in 2027', yearSegLabel2026: 'Leaving in 2026'
    }
  };

  /* ───────────────────────── 화면 바인딩 ───────────────────────── */
  function init() {
    var el = function (id) { return document.getElementById(id); };
    var rootEl = el('su-calc');
    if (!rootEl) return;
    var lang = (document.documentElement.lang || 'ko').slice(0, 2) === 'en' ? 'en' : 'ko';
    var T = TEXT[lang];

    var svState = { mode: 'dates' };
    var ulState = { year: 2027, age50: false, capMode: 'current' };

    function num(id) {
      var node = el(id);
      if (!node) return 0;
      var n = parseFloat(String(node.value).replace(/,/g, ''));
      return isFinite(n) && n > 0 ? n : 0;
    }
    function setText(id, text) {
      var node = el(id);
      if (node) node.textContent = text;
    }
    function setHTML(id, html) {
      var node = el(id);
      if (node) node.innerHTML = html;
    }
    function toggleSeg(segId, attr, activeBtn) {
      var seg = el(segId);
      if (!seg) return;
      var all = seg.querySelectorAll('button[' + attr + ']');
      for (var i = 0; i < all.length; i++) {
        var active = all[i] === activeBtn;
        all[i].classList.toggle('active', active);
        all[i].setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }
    function segClick(segId, attr, cb) {
      var seg = el(segId);
      if (!seg) return;
      seg.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('button[' + attr + ']') : null;
        if (!btn) return;
        toggleSeg(segId, attr, btn);
        cb(btn.getAttribute(attr));
      });
    }

    /* ── 퇴직금: 날짜 → 근속일수·3개월 일수 동기화 ── */
    function svDateInfo() {
      var s = parseYmd(el('svStart') ? el('svStart').value : '');
      var e = parseYmd(el('svEnd') ? el('svEnd').value : '');
      if (s == null || e == null) return { days: 0, auto3m: THREE_MONTH_DAYS, empty: true, valid: false, reversed: false };
      var d = daysBetween(s, e);
      return { days: Math.max(0, d), auto3m: auto3mDays(e), empty: false, valid: d >= 0, reversed: d < 0 };
    }
    function svSyncFromDates() {
      var info = svDateInfo();
      if (el('svDaysInput') && info.valid) el('svDaysInput').value = info.days;
      if (el('svDays3m') && info.valid) el('svDays3m').value = info.auto3m;
      var hint = el('svDays3mHint');
      if (hint) hint.textContent = T.svHintDates(info.auto3m);
      renderSeverance();
    }

    function readSeverance() {
      var info = svDateInfo();
      var days;
      if (svState.mode === 'dates') days = info.valid ? info.days : 0;
      else days = Math.floor(num('svDaysInput'));
      return {
        days: days,
        monthly: num('svMonthly'),
        bonus: num('svBonus'),
        leave: num('svLeave'),
        days3m: num('svDays3m') || THREE_MONTH_DAYS,
        dateReversed: svState.mode === 'dates' && info.reversed,
        dateEmpty: svState.mode === 'dates' && info.empty
      };
    }

    function renderSeverance() {
      var inp = readSeverance();
      var r = calcSeverance(inp);
      var hasInput = inp.monthly > 0 && !inp.dateEmpty && !inp.dateReversed && (svState.mode === 'days' ? inp.days > 0 : true);

      /* 히어로 */
      setText('svHeroAmount', hasInput ? T.won(r.amount) : '—');
      setText('svHeroSub', hasInput ? T.svHeroSub(r.avgDaily, r.years, r.days) : T.svZeroHint);
      setText('svHeroChip1', T.svChipAvg(r.avgDaily));
      setText('svHeroChip2', T.svChipDays(r.days));

      /* 경고 */
      var warn = el('svWarn');
      if (warn) {
        if (inp.dateReversed) {
          warn.hidden = false;
          warn.innerHTML = '<strong>' + T.svWarnDates + '</strong>';
        } else if (inp.dateEmpty) {
          warn.hidden = true;
          warn.textContent = '';
        } else if (svState.mode === 'days' && inp.days <= 0) {
          warn.hidden = false;
          warn.innerHTML = '<strong>' + T.svWarnNoDays + '</strong>';
        } else if (hasInput && !r.eligible) {
          warn.hidden = false;
          warn.textContent = T.svWarnShort;
        } else {
          warn.hidden = true;
          warn.textContent = '';
        }
      }

      /* 통계 */
      setText('svStatAvg', T.won(r.avgDaily));
      setText('svStatAvgMeta', T.svAvgMeta(r.days3m));
      setText('svStatWage', T.won(r.wageTotal));
      setText('svStatWageMeta', T.svWageMeta(r.threeMonthWages, r.bonusAdd + r.leaveAdd));
      setText('svStatDays', T.num(r.days) + (lang === 'en' ? ' days' : '일'));
      setText('svStatDaysMeta', T.svDaysMeta(r.years, r.days));
      setText('svStatMultiple', inp.monthly > 0 ? T.svMultiple(r.amount / inp.monthly) : '—');
      setText('svStatMultipleMeta', T.svMultipleMeta);

      /* 내역 */
      setText('svBdThree', T.won(r.threeMonthWages));
      setText('svBdBonus', '+ ' + T.won(r.bonusAdd));
      setText('svBdLeave', '+ ' + T.won(r.leaveAdd));
      setText('svBdTotal', T.won(r.wageTotal));
      var avgLabel = el('svBdAvgLabel');
      if (avgLabel) avgLabel.innerHTML = T.svBdAvgLabel(r.days3m);
      setText('svBdAvg', T.won(r.avgDaily));
      setText('svBd30', T.won(r.thirty));
      var amtLabel = el('svBdAmountLabel');
      if (amtLabel) amtLabel.innerHTML = T.svBdAmountLabel(r.days);
      setText('svBdAmount', T.won(r.amount));

      var bonusRow = el('svBdBonusRow');
      if (bonusRow) bonusRow.classList.toggle('zero', r.bonusAdd <= 0);
      var leaveRow = el('svBdLeaveRow');
      if (leaveRow) leaveRow.classList.toggle('zero', r.leaveAdd <= 0);

      rootEl.__svLast = { inp: inp, res: r, hasInput: hasInput };
    }

    /* ── 실업급여 ── */
    function readUnemployment() {
      return {
        year: ulState.year,
        age50: ulState.age50,
        bracket: el('ulInsured') ? Number(el('ulInsured').value) || 0 : 0,
        hours: num('ulHours') || 8,
        monthly: num('ulMonthly'),
        capMode: ulState.capMode
      };
    }

    function renderUnemployment() {
      var inp = readUnemployment();
      var r = calcUnemployment(inp);
      var hasInput = inp.monthly > 0;

      /* 상한 가정 선택 표시 */
      var capWrap = el('ulCapWrap');
      if (capWrap) capWrap.hidden = r.year === 2026;

      /* 히어로 */
      setText('ulHeroKicker', T.ulKicker(r.year));
      setText('ulHeroAmount', hasInput ? T.won(r.total) : '—');
      setText('ulHeroSub', hasInput ? T.ulHeroSub(r.daily, r.days, r.monthly30) : T.ulZeroHint);
      setText('ulHeroChip1', T.ulChipDays(r.days));
      setText('ulHeroChip2', T.ulType[r.applied]);
      var chip2 = el('ulHeroChip2');
      if (chip2) chip2.classList.toggle('warnchip', r.applied === 'reversal' || r.applied === 'upper');

      /* 통계 */
      setText('ulStatDaily', T.won(r.daily));
      setText('ulStatDailyMeta', T.ulDailyMeta(r));
      setText('ulStatMonthly', T.won(r.monthly30));
      setText('ulStatMonthlyMeta', T.ulMonthlyMeta);
      setText('ulStatDays', r.days + (lang === 'en' ? ' days' : '일'));
      setText('ulStatDaysMeta', T.ulDaysMeta(r));
      setText('ulStatSixty', T.won(r.sixty));
      setText('ulStatSixtyMeta', T.ulSixtyMeta(r));

      /* 안내 박스 */
      var notice = el('ulNotice');
      if (notice) {
        if (r.year === 2026) {
          notice.className = 'su-notice';
          notice.innerHTML = T.ulNotice2026;
        } else if (r.capMode === 'reform') {
          notice.className = 'su-notice gold';
          notice.innerHTML = T.ulNotice2027Reform;
        } else if (r.reversal) {
          notice.className = 'su-notice gold';
          notice.innerHTML = T.ulNotice2027CurrentReversal;
        } else {
          notice.className = 'su-notice gold';
          notice.innerHTML = T.ulNotice2027CurrentPart(r.hours, r.lower);
        }
      }

      /* 내역 */
      setText('ulBdMonthly', T.won(r.monthly));
      setText('ulBdThree', T.won(r.monthly * 3));
      setText('ulBdAvg', T.won(r.avgDaily));
      setText('ulBdSixty', T.won(r.sixty));
      var lowerLabel = el('ulBdLowerLabel');
      if (lowerLabel) lowerLabel.innerHTML = T.ulBdLowerLabel(r);
      setText('ulBdLower', T.won(r.lower));
      var upperLabel = el('ulBdUpperLabel');
      if (upperLabel) upperLabel.innerHTML = T.ulBdUpperLabel(r);
      setText('ulBdUpper', T.won(r.upper) + (r.reversal ? ' ⚠' : ''));
      var upperRow = el('ulBdUpperRow');
      if (upperRow) upperRow.classList.toggle('zero', r.reversal);
      setText('ulBdDaily', T.won(r.daily));
      var dailyNote = el('ulBdDailyNote');
      if (dailyNote) dailyNote.textContent = T.ulType[r.applied];
      setText('ulBdMonthly30', T.won(r.monthly30));
      var totalLabel = el('ulBdTotalLabel');
      if (totalLabel) totalLabel.innerHTML = T.ulBdTotalLabel(r);
      setText('ulBdTotal', T.won(r.total));

      /* 소정급여일수 표 강조 */
      var cells = rootEl.querySelectorAll('td[data-age][data-br]');
      for (var i = 0; i < cells.length; i++) {
        var c = cells[i];
        var hit = (c.getAttribute('data-age') === (r.age50 ? 'over' : 'under')) && (Number(c.getAttribute('data-br')) === r.bracket);
        c.classList.toggle('su-hl', hit);
      }
      rootEl.__ulLast = { inp: inp, res: r, hasInput: hasInput };
    }

    /* ── 복사 ── */
    function fallbackCopy(text, done) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        done(!!ok);
      } catch (e) { done(false); }
    }
    function copyText(text, msgId) {
      var done = function (ok) {
        var msg = el(msgId);
        if (msg) {
          msg.textContent = ok ? T.copyOk : T.copyFail;
          msg.classList.toggle('ok', ok);
        }
        if (ok) setTimeout(function () {
          if (msg) { msg.textContent = ''; msg.classList.remove('ok'); }
        }, 2200);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallbackCopy(text, done); });
      } else {
        fallbackCopy(text, done);
      }
    }
    function buildCopySv() {
      var last = rootEl.__svLast;
      if (!last || !last.hasInput) return '';
      var r = last.res, inp = last.inp;
      var lines = [];
      lines.push(T.copyTitleSv);
      lines.push('• ' + T.copySvDays + ': ' + T.num(r.days) + (lang === 'en' ? ' days' : '일') + ' (' + T.dec2(r.years) + (lang === 'en' ? ' yrs' : '년') + ') · 3M ' + r.days3m + (lang === 'en' ? ' days' : '일'));
      lines.push('• ' + T.copySvInput + ': ' + T.won(r.monthly) + ' · ' + T.copySvBonus + ': ' + T.won(inp.bonus) + ' · ' + T.copySvLeave + ': ' + T.won(inp.leave));
      lines.push('• ' + T.copySvTotal + ': ' + T.won(r.wageTotal) + ' → ' + T.copySvAvg + ': ' + T.won(r.avgDaily));
      lines.push('• ' + T.copySvAmount + ': ' + T.won(r.amount));
      lines.push('• ' + T.copySource + ': ' + (lang === 'en'
        ? 'https://ahj87812-art.github.io/en/severance-unemployment.html'
        : 'https://ahj87812-art.github.io/severance-unemployment.html'));
      return lines.join('\n');
    }
    function buildCopyUl() {
      var last = rootEl.__ulLast;
      if (!last || !last.hasInput) return '';
      var r = last.res;
      var lines = [];
      lines.push(T.copyTitleUl(r.year));
      lines.push('• ' + T.copyUlCond(r));
      lines.push('• ' + T.copyUlWage + ': ' + T.won(r.monthly) + ' → ' + T.copyUlAvg + ': ' + T.won(r.avgDaily) + ' × 60% = ' + T.won(r.sixty));
      lines.push('• ' + T.copyUlLower + ' ' + T.won(r.lower) + ' / ' + T.copyUlUpper + ' ' + T.won(r.upper) + ' → ' + T.copyUlDaily + ': ' + T.won(r.daily) + ' (' + T.ulType[r.applied] + ')');
      lines.push('• ' + T.copyUlDays + ': ' + r.days + (lang === 'en' ? ' days' : '일') + ' · ' + T.copyUlMonthly + ': ' + T.won(r.monthly30));
      lines.push('• ' + T.copyUlTotal + ': ' + T.won(r.total));
      lines.push('• ' + T.copySource + ': ' + (lang === 'en'
        ? 'https://ahj87812-art.github.io/en/severance-unemployment.html'
        : 'https://ahj87812-art.github.io/severance-unemployment.html'));
      return lines.join('\n');
    }

    /* ── 이벤트 바인딩: 퇴직금 ── */
    segClick('svModeSeg', 'data-mode', function (mode) {
      if (mode !== 'dates' && mode !== 'days') return;
      var prev = svState.mode;
      svState.mode = mode;
      var dateFields = el('svDateFields');
      var daysWrap = el('svDaysWrap');
      if (dateFields) dateFields.classList.toggle('su-hidden', mode !== 'dates');
      if (daysWrap) daysWrap.classList.toggle('su-hidden', mode !== 'days');
      if (mode === 'days') {
        if (prev === 'dates') {
          var info = svDateInfo();
          if (info.valid && el('svDaysInput')) el('svDaysInput').value = info.days;
        }
        var hint = el('svDays3mHint');
        if (hint) hint.textContent = T.svHintManual;
      } else {
        svSyncFromDates();
        return;
      }
      renderSeverance();
    });
    ['svStart', 'svEnd'].forEach(function (id) {
      var node = el(id);
      if (node) node.addEventListener('change', function () {
        if (svState.mode === 'dates') svSyncFromDates();
      });
    });
    ['svDaysInput', 'svMonthly', 'svBonus', 'svLeave', 'svDays3m'].forEach(function (id) {
      var node = el(id);
      if (node) node.addEventListener('input', renderSeverance);
    });
    if (el('svCopyBtn')) el('svCopyBtn').addEventListener('click', function () { copyText(buildCopySv(), 'svCopyMsg'); });

    /* ── 이벤트 바인딩: 실업급여 ── */
    segClick('ulYearSeg', 'data-year', function (year) {
      ulState.year = Number(year) === 2026 ? 2026 : 2027;
      renderUnemployment();
    });
    segClick('ulAgeSeg', 'data-age', function (age) {
      ulState.age50 = age === 'over';
      renderUnemployment();
    });
    segClick('ulCapSeg', 'data-cap', function (cap) {
      ulState.capMode = cap === 'reform' ? 'reform' : 'current';
      renderUnemployment();
    });
    ['ulInsured', 'ulHours', 'ulMonthly'].forEach(function (id) {
      var node = el(id);
      if (node) {
        node.addEventListener('input', renderUnemployment);
        node.addEventListener('change', renderUnemployment);
      }
    });
    if (el('ulCopyBtn')) el('ulCopyBtn').addEventListener('click', function () { copyText(buildCopyUl(), 'ulCopyMsg'); });

    /* 초기화 */
    if (el('svDays3mHint')) el('svDays3mHint').textContent = T.svHintDates(svDateInfo().auto3m);
    renderSeverance();
    renderUnemployment();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  if (typeof window !== 'undefined') {
    window.SU = {
      calcSeverance: calcSeverance,
      calcUnemployment: calcUnemployment,
      auto3mDays: auto3mDays,
      parseYmd: parseYmd,
      daysBetween: daysBetween,
      rules: { MIN_WAGE: MIN_WAGE, CAP: CAP, DAYS_TABLE: DAYS_TABLE, THREE_MONTH_DAYS: THREE_MONTH_DAYS }
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
