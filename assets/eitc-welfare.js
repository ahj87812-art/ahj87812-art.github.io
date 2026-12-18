/* 2027 근로장려금·기준 중위소득 판독기 — 계산 코어 + 화면 바인딩 (한국어/영어 공용)
   근거:
   - 근로장려금(2027년 소득분 개정): 조세특례제한법 §100의3·§100의5 (2026.12.2 국회 본회의 통과,
     2027.1.1 이후 개시 과세기간분부터 적용 · 국세청 안내 '2027년 9월 신청분부터')
     · 단독 2,600만 원 미만 / 최대 180만 원 (평탄 400~900만)
     · 홑벌이 3,700만 원 미만 / 최대 310만 원 (평탄 700~1,400만)
     · 맞벌이 5,200만 원 미만 / 최대 360만 원 (평탄 800~1,800만)
   - 근로장려금(2026년 소득분 현행): 단독 2,200만/165만, 홑벌이 3,200만/285만, 맞벌이 4,400만/330만
   - 재산 요건: 6월 1일 기준 가구원 재산 합계 2억 4,000만 원 미만(부채 미차감),
     1억 7,000만 원 이상 ~ 2억 4,000만 원 미만은 산정액의 50% 지급 (2026년 개정에서 변동 없음)
   - 2027년 기준 중위소득: 보건복지부 고시 제2026-157호 (2027.1.1 시행, 6.70% 인상)
     · 급여별 선정기준: 생계 32% · 의료 40% · 주거 48% · 교육 50%
   모든 계산은 브라우저 안에서만 이루어집니다. */
(function (root) {
  'use strict';

  var lang = (document.documentElement.lang || 'ko').slice(0, 2) === 'en' ? 'en' : 'ko';
  var isEn = lang === 'en';

  /* ───────────────────────── 규칙 상수 ───────────────────────── */
  var EITC = {
    2027: {
      single: { limit: 26000000, max: 1800000, flatMin: 4000000, flatMax: 9000000 },
      one:    { limit: 37000000, max: 3100000, flatMin: 7000000, flatMax: 14000000 },
      dual:   { limit: 52000000, max: 3600000, flatMin: 8000000, flatMax: 18000000 }
    },
    2026: {
      single: { limit: 22000000, max: 1650000, flatMin: 4000000, flatMax: 9000000 },
      one:    { limit: 32000000, max: 2850000, flatMin: 7000000, flatMax: 14000000 },
      dual:   { limit: 44000000, max: 3300000, flatMin: 8000000, flatMax: 17000000 }
    }
  };
  var PROP = { fullUnder: 170000000, limit: 240000000 };

  var MEDIAN = {
    2027: [0, 2736042, 4480645, 5718091, 6929885, 8063019, 9129201],
    2026: [0, 2564238, 4199292, 5359036, 6494738, 7556719, 8555952]
  };
  var MEDIAN_2027 = MEDIAN[2027];
  var BENEFITS = [
    { key: 'liv', rate: 0.32 },
    { key: 'med', rate: 0.40 },
    { key: 'hou', rate: 0.48 },
    { key: 'edu', rate: 0.50 }
  ];

  /* ───────────────────────── 숫자 도우미 ───────────────────────── */
  function fmt(n) {
    var x = Math.round(Number(n) || 0);
    var neg = x < 0;
    var s = String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  function won(n) { return fmt(n) + (isEn ? ' KRW' : '원'); }
  function man(n) {
    /* 1,800,000 -> '180만' / '₩1.8M' style short label */
    if (isEn) {
      var mm = n / 1000000;
      return '₩' + (mm >= 100 ? fmt(Math.round(mm)) : String(Math.round(mm * 10) / 10)) + 'M';
    }
    var m = n / 10000;
    var eok = Math.floor(m / 10000);
    var rest = Math.round(m % 10000);
    if (eok > 0) return eok + '억' + (rest > 0 ? ' ' + fmt(rest) + '만' : '');
    return fmt(rest) + '만';
  }
  function $(id) { return document.getElementById(id); }
  function setText(id, txt) { var el = $(id); if (el) el.textContent = txt; }

  /* ───────────────────────── 계산 코어: 근로장려금 ───────────────────────── */
  function rawEitc(gross, r) {
    var g = Math.max(0, Number(gross) || 0);
    if (g <= 0) return 0;
    if (g >= r.limit) return 0;
    if (g < r.flatMin) return Math.floor(g * r.max / r.flatMin);
    if (g <= r.flatMax) return r.max;
    return Math.floor(r.max - (g - r.flatMax) * r.max / (r.limit - r.flatMax));
  }
  function assetFactor(prop) {
    var p = Math.max(0, Number(prop) || 0);
    if (p >= PROP.limit) return { factor: 0, status: 'over' };
    if (p >= PROP.fullUnder) return { factor: 0.5, status: 'half' };
    return { factor: 1, status: 'full' };
  }
  function calcEitc(input) {
    var year = input.year === 2026 ? 2026 : 2027;
    var type = EITC[year][input.type] ? input.type : 'one';
    var r = EITC[year][type];
    var gross = Math.max(0, Number(input.gross) || 0);
    var other = Math.max(0, Number(input.other) || 0);
    var prop = Math.max(0, Number(input.prop) || 0);
    var total = gross + other;
    var raw = rawEitc(gross, r);
    var af = assetFactor(prop);
    var finalAmt = Math.floor(raw * af.factor);
    var overIncome = total >= r.limit;
    var overProp = af.status === 'over';
    var eligible = !overIncome && !overProp;

    var range = 'over';
    if (gross > 0 && gross < r.limit) {
      if (gross < r.flatMin) range = 'inc';
      else if (gross <= r.flatMax) range = 'flat';
      else range = 'dec';
    }
    var formula = '';
    if (range === 'inc') {
      formula = fmt(r.max) + ' × ' + fmt(gross) + ' ÷ ' + fmt(r.flatMin);
    } else if (range === 'flat') {
      formula = isEn ? 'Flat maximum band: ' + fmt(r.max) + ' KRW'
                     : '평탄구간: 최대 ' + fmt(r.max) + '원 그대로';
    } else if (range === 'dec') {
      formula = fmt(r.max) + ' − (' + fmt(gross) + ' − ' + fmt(r.flatMax) + ') × ' + fmt(r.max) + ' ÷ ' + fmt(r.limit - r.flatMax);
    }
    return {
      year: year, type: type, rule: r, gross: gross, other: other, prop: prop,
      total: total, raw: raw, factor: af.factor, assetStatus: af.status,
      finalAmt: finalAmt, eligible: eligible, overIncome: overIncome, overProp: overProp,
      range: range, formula: formula
    };
  }

  /* ───────────────────────── 계산 코어: 기준 중위소득 ───────────────────────── */
  function benefitThreshold(size, rate) {
    return Math.round(MEDIAN_2027[size] * rate);
  }
  function calcMedian(size, income) {
    var s = Math.min(6, Math.max(1, Math.round(Number(size) || 1)));
    var inc = Math.max(0, Number(income) || 0);
    var median = MEDIAN_2027[s];
    var prev = MEDIAN[2026][s];
    var rows = BENEFITS.map(function (b) {
      var th = benefitThreshold(s, b.rate);
      return {
        key: b.key, rate: b.rate, threshold: th,
        pass: inc <= th, gap: th - inc
      };
    });
    var liv = rows[0];
    return {
      size: s, income: inc, median: median, prev: prev, diff: median - prev,
      rows: rows, livValue: Math.max(0, liv.threshold - inc), livPass: liv.pass
    };
  }

  /* ───────────────────────── 문구 ───────────────────────── */
  var TYPE_NAME = isEn
    ? { single: 'Single household', one: 'Single-earner household', dual: 'Dual-earner household' }
    : { single: '단독가구', one: '홑벌이가구', dual: '맞벌이가구' };
  var TYPE_NOTE = isEn
    ? {
        single: '<strong>Single household</strong> — no spouse, no dependent child under 18 and no parent (direct ascendant) aged 70 or older.',
        one: '<strong>Single-earner household</strong> — a spouse whose gross wage income is under ₩3.0M, or (if no spouse) a child under 18 or a parent aged 70+ living with you with income of ₩1.0M or less.',
        dual: '<strong>Dual-earner household</strong> — both you and your spouse each earn ₩3.0M or more in gross wage income.'
      }
    : {
        single: '<strong>단독가구</strong> — 배우자, 18세 미만 부양자녀, 70세 이상 직계존속이 모두 없는 가구',
        one: '<strong>홑벌이가구</strong> — 배우자의 총급여액 등이 300만 원 미만이거나, 배우자가 없어도 18세 미만 자녀·70세 이상 부모(소득금액 100만 원 이하, 함께 거주)가 있는 가구',
        dual: '<strong>맞벌이가구</strong> — 신청인과 배우자 각각의 총급여액 등이 300만 원 이상인 가구'
      };
  var BENEFIT_NAME = isEn
    ? { liv: 'Livelihood benefit', med: 'Medical benefit', hou: 'Housing benefit', edu: 'Education benefit' }
    : { liv: '생계급여', med: '의료급여', hou: '주거급여', edu: '교육급여' };

  var RANGE_TXT = isEn
    ? { inc: 'Phase-in band (proportional up to maximum)', flat: 'Maximum (flat) band', dec: 'Phase-out band (proportional down to 0)', over: 'Over the income limit' }
    : { inc: '증가구간 (최대지급액까지 비례 증가)', flat: '최대지급 구간 (평탄구간)', dec: '감액구간 (0을 향해 비례 감소)', over: '소득기준 초과' };

  /* ───────────────────────── 근로장려금 UI ───────────────────────── */
  var state = { year: 2027, type: 'one' };

  function renderEitc() {
    var gross = Number(($('ewGross') || {}).value) || 0;
    var other = Number(($('ewOther') || {}).value) || 0;
    var prop = Number(($('ewProp') || {}).value) || 0;
    var r = calcEitc({ year: state.year, type: state.type, gross: gross, other: other, prop: prop });

    var pct = r.factor === 1 ? 100 : (r.factor === 0.5 ? 50 : 0);
    var typeName = TYPE_NAME[r.type];

    /* 가구 유형 버튼의 소득기준·최대지급액을 선택 연도에 맞춰 갱신 */
    var tbtns = document.querySelectorAll('#ewTypeSeg button');
    for (var ti = 0; ti < tbtns.length; ti++) {
      var tk = tbtns[ti].getAttribute('data-type');
      var tr = EITC[r.year][tk];
      if (!tr) continue;
      var limEl = tbtns[ti].querySelector('.t-lim');
      var mxEl = tbtns[ti].querySelector('.t-max');
      if (limEl) limEl.textContent = isEn ? 'Income under ' + man(tr.limit) : '소득 ' + man(tr.limit) + ' 원 미만';
      if (mxEl) mxEl.textContent = isEn ? 'Max ' + man(tr.max) : '최대 ' + man(tr.max) + ' 원';
    }
    setText('ewTypeYearUnit', isEn ? r.year + ' income-year figures' : r.year + '년 소득분 기준');

    /* hero */
    var kicker = isEn
      ? (r.year + ' income year · estimated EITC')
      : (r.year + '년 소득분 · 예상 근로장려금');
    setText('ewHeroKicker', kicker);
    var hero = $('ewHero');
    if (hero) {
      hero.classList.toggle('off', !r.eligible);
      hero.classList.toggle('gold', r.eligible && r.year === 2027);
    }
    var amtEl = $('ewHeroAmount');
    if (amtEl) {
      if (r.eligible) {
        amtEl.innerHTML = fmt(r.finalAmt) + '<small>' + (isEn ? ' KRW' : '원') + '</small>';
      } else {
        amtEl.textContent = isEn ? 'Not eligible' : '대상 아님';
      }
    }
    if (r.eligible) {
      setText('ewHeroSub',
        typeName + ' · ' + (isEn ? 'gross income ' : '총급여액 ') + won(r.gross) +
        ' · ' + (isEn ? pct + '% of the calculated amount' : '산정액의 ' + pct + '% 지급'));
    } else if (r.overIncome && r.overProp) {
      setText('ewHeroSub', isEn
        ? 'Total income and household assets are both above the limits.'
        : '총소득과 가구원 재산이 모두 기준을 넘었습니다.');
    } else if (r.overIncome) {
      setText('ewHeroSub', isEn
        ? 'Total income ' + won(r.total) + ' is at or above the limit of ' + won(r.rule.limit) + '.'
        : '총소득 ' + won(r.total) + '이 소득기준 ' + won(r.rule.limit) + ' 이상입니다.');
    } else {
      setText('ewHeroSub', isEn
        ? 'Household assets ' + won(r.prop) + ' are at or above the ₩240M limit.'
        : '가구원 재산 ' + won(r.prop) + '이 재산 기준 2억 4,000만 원 이상입니다.');
    }

    var chip1 = $('ewHeroChip1'), chip2 = $('ewHeroChip2'), chip3 = $('ewHeroChip3');
    if (chip1) {
      chip1.textContent = r.eligible
        ? (isEn ? 'Eligible' : '자격 충족')
        : (r.overIncome ? (isEn ? 'Over income limit' : '소득기준 초과') : (isEn ? 'Over asset limit' : '재산기준 초과'));
      chip1.className = 'chip' + (r.eligible ? '' : ' warnchip');
    }
    if (chip2) {
      chip2.textContent = r.assetStatus === 'full'
        ? (isEn ? 'Assets < ₩170M · 100%' : '재산 1.7억 미만 · 100% 지급')
        : (r.assetStatus === 'half'
          ? (isEn ? 'Assets ₩170M–₩240M · 50% cut' : '재산 1.7억~2.4억 · 50% 감액')
          : (isEn ? 'Assets ≥ ₩240M' : '재산 2.4억 이상'));
      chip2.className = 'chip' + (r.assetStatus === 'full' ? '' : ' warnchip');
    }
    if (chip3) {
      var ratio = r.eligible ? Math.round(r.finalAmt / r.rule.max * 100) : 0;
      chip3.textContent = isEn
        ? ratio + '% of the ' + won(r.rule.max) + ' max'
        : '최대 ' + won(r.rule.max) + '의 ' + ratio + '%';
    }

    /* 경고 · 안내 */
    var warn = $('ewWarn');
    if (warn) {
      var msgs = [];
      if (r.overIncome) msgs.push(isEn
        ? '<strong>Income over the limit:</strong> total income (' + won(r.total) + ') must be under ' + won(r.rule.limit) + ' for a ' + typeName.toLowerCase() + '.'
        : '<strong>소득기준 초과:</strong> ' + typeName + '의 소득기준은 총소득 ' + won(r.rule.limit) + ' 미만입니다. 입력한 총소득은 ' + won(r.total) + '입니다.');
      if (r.overProp) msgs.push(isEn
        ? '<strong>Asset limit exceeded:</strong> household assets of ' + won(r.prop) + ' are ₩240M or more (debts are not deducted).'
        : '<strong>재산기준 초과:</strong> 가구원 재산 합계 ' + won(r.prop) + '이 2억 4,000만 원 이상입니다(가장 낮은 날이 아니라 6월 1일 기준, 부채는 차감하지 않습니다).');
      warn.innerHTML = msgs.join('<br>');
      warn.hidden = msgs.length === 0;
    }
    var notice = $('ewNotice');
    if (notice) {
      if (r.assetStatus === 'half' && r.eligible) {
        notice.innerHTML = isEn
          ? '<strong>50% asset reduction:</strong> household assets of ' + won(r.prop) + ' fall between ₩170M and ₩240M, so ' + won(r.raw) + ' is paid at 50% → ' + won(r.finalAmt) + '.'
          : '<strong>재산 50% 감액:</strong> 가구원 재산 ' + won(r.prop) + '이 1억 7,000만 원 이상 2억 4,000만 원 미만이라 산정액 ' + won(r.raw) + '의 50%인 ' + won(r.finalAmt) + '을 받습니다.';
      } else if (r.other > 0) {
        notice.innerHTML = isEn
          ? 'Eligibility was checked against total income including other income (' + won(r.total) + '). The credit itself is calculated only on gross wage/business/religious income (' + won(r.gross) + ').'
          : '이자·배당·연금 등 그 밖의 소득을 더한 <strong>총소득 ' + won(r.total) + '</strong>으로 자격을 확인했습니다. 지급액은 근로·사업·종교인 소득 <strong>' + won(r.gross) + '</strong>으로만 계산합니다.';
      } else {
        notice.innerHTML = isEn
          ? 'The credit is calculated on gross wage, business and religious income. If you also receive interest, dividends, a pension or other income, add it up: <strong>total income</strong> must stay under ' + won(r.rule.limit) + '.'
          : '지급액은 총급여액 등(근로·사업·종교인 소득)으로 계산했습니다. 이자·배당·연금·기타소득이 있다면 합산한 <strong>총소득</strong>이 ' + won(r.rule.limit) + ' 미만이어야 합니다.';
      }
    }

    /* 통계 카드 */
    setText('ewStatIncomeValue', isEn ? 'under ' + won(r.rule.limit) : won(r.rule.limit) + ' 미만');
    setText('ewStatIncomeMeta', r.overIncome
      ? (isEn ? 'Total ' + won(r.total) + ' · over by ' + won(r.total - r.rule.limit)
              : '총소득 ' + won(r.total) + ' · 초과 ' + won(r.total - r.rule.limit))
      : (isEn ? 'Total ' + won(r.total) + ' · ' + won(r.rule.limit - r.total) + ' to spare'
              : '총소득 ' + won(r.total) + ' · 여유 ' + won(r.rule.limit - r.total)));

    setText('ewStatMaxValue', won(r.rule.max));
    setText('ewStatMaxMeta', isEn
      ? 'Flat band ' + won(r.rule.flatMin) + ' – ' + won(r.rule.flatMax)
      : '평탄구간 ' + won(r.rule.flatMin) + ' ~ ' + won(r.rule.flatMax));

    var propVal, propMeta;
    if (r.assetStatus === 'full') {
      propVal = isEn ? 'Full amount' : '전액 지급';
      propMeta = isEn ? 'Assets ' + won(r.prop) + ' · under ₩170M' : '재산 ' + won(r.prop) + ' · 1.7억 미만';
    } else if (r.assetStatus === 'half') {
      propVal = isEn ? '50% paid' : '50% 지급';
      propMeta = isEn ? 'Assets ' + won(r.prop) + ' · ₩170M–₩240M' : '재산 ' + won(r.prop) + ' · 1.7억~2.4억 미만';
    } else {
      propVal = isEn ? 'Not eligible' : '대상 아님';
      propMeta = isEn ? 'Assets ' + won(r.prop) + ' · ₩240M or more' : '재산 ' + won(r.prop) + ' · 2.4억 이상';
    }
    setText('ewStatPropValue', propVal);
    setText('ewStatPropMeta', propMeta);
    var propStat = $('ewStatProp');
    if (propStat) {
      propStat.classList.toggle('pass', r.assetStatus === 'full');
      propStat.classList.toggle('fail', r.assetStatus === 'over');
    }

    if (r.year === 2027) {
      setText('ewStatWhenValue', isEn ? 'Sep 2027 half-year claim' : '2027년 9월 반기신청');
      setText('ewStatWhenMeta', isEn ? 'Regular claim May 2028 · new rules' : '정기신청 2028년 5월 · 개정 기준');
    } else {
      setText('ewStatWhenValue', isEn ? 'May 2027 regular claim' : '2027년 5월 정기신청');
      setText('ewStatWhenMeta', isEn ? '2026 income · current rules' : '2026년 소득분 · 현행 기준');
    }

    /* 영수증 */
    setText('ewBdGross', won(r.gross));
    var otherRow = $('ewBdOtherRow');
    if (otherRow) otherRow.hidden = r.other <= 0;
    setText('ewBdOther', won(r.other));
    var totalRow = $('ewBdTotalRow');
    if (totalRow) totalRow.hidden = r.other <= 0;
    setText('ewBdTotal', won(r.total));
    setText('ewBdRange', RANGE_TXT[r.range]);
    var fEl = $('ewBdFormula');
    if (fEl) fEl.textContent = r.formula || '—';
    setText('ewBdRaw', won(r.raw));
    var cutRow = $('ewBdCutRow');
    if (cutRow) cutRow.hidden = r.assetStatus !== 'half';
    setText('ewBdCut', '−' + won(r.raw - r.finalAmt));
    setText('ewBdFinalLabel', isEn
      ? 'Estimated credit (' + r.year + ' income)'
      : '예상 지급액 (' + r.year + '년 소득분)');
    setText('ewBdFinal', won(r.eligible ? r.finalAmt : 0));

    /* 상태 보관 (복사용) */
    state.last = r;
  }

  function copyEitc() {
    var r = state.last;
    if (!r) return;
    var L = [];
    L.push(isEn ? '[2027 Korea EITC check]' : '[2027 근로장려금 판독 결과]');
    L.push((isEn ? 'Income year: ' : '소득연도: ') + (isEn ? r.year + ' income' : r.year + '년 소득분'));
    L.push((isEn ? 'Household: ' : '가구 유형: ') + TYPE_NAME[r.type]);
    L.push((isEn ? 'Gross income: ' : '총급여액 등: ') + won(r.gross));
    if (r.other > 0) L.push((isEn ? 'Total income: ' : '총소득(기타 포함): ') + won(r.total));
    L.push((isEn ? 'Income limit: ' : '소득기준: ') + won(r.rule.limit) + (isEn ? '' : ' 미만'));
    L.push((isEn ? 'Calculated amount: ' : '산정액: ') + won(r.raw) + (r.assetStatus === 'half' ? (isEn ? ' (50% asset cut applied)' : ' (재산 50% 감액)') : ''));
    L.push((isEn ? 'Estimated credit: ' : '예상 지급액: ') + (r.eligible ? won(r.finalAmt) : (isEn ? 'not eligible' : '대상 아님')));
    L.push((isEn ? 'When to claim: ' : '신청 시기: ') + (r.year === 2027
      ? (isEn ? 'Sep 2027 half-year claim (regular May 2028)' : '2027년 9월 반기신청 (정기 2028년 5월)')
      : (isEn ? 'May 2027 regular claim' : '2027년 5월 정기신청')));
    L.push(isEn
      ? 'Source: 2027 rules (조세특례제한법 §100의3·§100의5) · reference only, confirm with NTS (126) or Hometax.'
      : '근거: 조세특례제한법 §100의3·§100의5 (2027년 소득분 개정) · 참고용 추정치, 최종 확인은 국세청(126)·홈택스.');
    doCopy(L.join('\n'), 'ewCopyMsg');
  }

  /* ───────────────────────── 기준 중위소득 UI ───────────────────────── */
  var mState = { size: 1 };

  function renderMedian() {
    var inc = Number(($('ewmIncome') || {}).value) || 0;
    var r = calcMedian(mState.size, inc);
    setText('ewMHeroKicker', isEn
      ? 'Monthly median income · ' + r.size + '-person household'
      : r.size + '인 가구 기준 중위소득 (월)');
    var amt = $('ewMHeroAmount');
    if (amt) amt.innerHTML = fmt(r.median) + '<small>' + (isEn ? ' KRW' : '원') + '</small>';
    setText('ewMHeroSub', isEn
      ? '2026: ' + won(r.prev) + ' → +' + won(r.diff) + ' (+6.70%) · MOHW Notice 2026-157, effective 1 Jan 2027'
      : '2026년 ' + won(r.prev) + ' → +' + won(r.diff) + ' (+6.70%) · 보건복지부 고시 제2026-157호 (2027.1.1 시행)');

    r.rows.forEach(function (row, i) {
      var idx = i + 1;
      setText('ewMHeroChip' + idx, BENEFIT_NAME[row.key] + ' ' + fmt(row.threshold) + (isEn ? ' KRW' : '원'));
      var card = $('ewB-' + row.key);
      if (card) {
        card.classList.toggle('pass', row.pass);
        card.classList.toggle('fail', !row.pass);
      }
      setText('ewB-' + row.key + '-val', won(row.threshold));
      setText('ewB-' + row.key + '-meta', row.pass
        ? (isEn ? 'Qualifies · ' + won(row.gap) + ' to spare' : '선정 · 여유 ' + won(row.gap))
        : (isEn ? 'Over by ' + won(-row.gap) : '초과 ' + won(-row.gap)));
    });

    setText('ewMBdIncome', won(r.income));
    setText('ewMBdMedian', won(r.median));
    r.rows.forEach(function (row) {
      setText('ewMBd_' + row.key, won(row.threshold));
    });
    setText('ewMBdGrant', won(r.livPass ? Math.max(0, r.rows[0].threshold - r.income) : 0));
    setText('ewMBdGrantMeta', isEn
      ? 'Livelihood threshold ' + won(r.rows[0].threshold) + ' − income ' + won(r.income)
      : '생계기준 ' + won(r.rows[0].threshold) + ' − 소득인정액 ' + won(r.income));

    /* 표 행 강조 */
    var rows = document.querySelectorAll('#ewmTable tbody tr');
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('ew-row-hl', Number(rows[i].getAttribute('data-size')) === r.size);
    }

    mState.last = r;
  }

  function copyMedian() {
    var r = mState.last;
    if (!r) return;
    var L = [];
    L.push(isEn ? '[2027 Korea median income check]' : '[2027 기준 중위소득 판독 결과]');
    L.push(isEn ? 'Household: ' + r.size + ' people' : '가구원 수: ' + r.size + '인');
    L.push(isEn ? 'Median income (100%, monthly): ' + won(r.median) : '기준 중위소득 (100%, 월): ' + won(r.median));
    L.push(isEn ? 'Income assessment amount: ' : '소득인정액: ' + won(r.income));
    r.rows.forEach(function (row) {
      var pct = Math.round(row.rate * 100);
      L.push(BENEFIT_NAME[row.key] + ' (' + pct + '%): ' + won(row.threshold) +
        (row.pass ? (isEn ? ' → qualifies (' + won(row.gap) + ' to spare)' : ' → 선정 (여유 ' + won(row.gap) + ')')
                  : (isEn ? ' → over by ' + won(-row.gap) : ' → 초과 ' + won(-row.gap))));
    });
    L.push(isEn ? 'Estimated livelihood grant: ' + won(r.rows[0].pass ? Math.max(0, r.rows[0].threshold - r.income) : 0) : '예상 생계급여: ' + won(r.rows[0].pass ? Math.max(0, r.rows[0].threshold - r.income) : 0));
    L.push(isEn
      ? 'Source: MOHW Notice 2026-157 (2027 median income, +6.70%) · reference only.'
      : '근거: 보건복지부 고시 제2026-157호 (2027년 기준 중위소득, 6.70% 인상) · 참고용.');
    doCopy(L.join('\n'), 'ewmCopyMsg');
  }

  /* ───────────────────────── 복사 도우미 ───────────────────────── */
  function doCopy(text, msgId) {
    var done = function () {
      var el = $(msgId);
      if (el) { el.textContent = isEn ? 'Copied to clipboard.' : '결과가 복사되었습니다.'; el.classList.add('ok'); }
      setTimeout(function () { var e2 = $(msgId); if (e2) { e2.textContent = ''; e2.classList.remove('ok'); } }, 2200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, cb) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      cb();
    } catch (e) { /* ignore */ }
  }

  /* ───────────────────────── 이벤트 연결 ───────────────────────── */
  function bindSeg(containerId, attr, onPick) {
    var box = $(containerId);
    if (!box) return;
    var btns = box.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          for (var j = 0; j < btns.length; j++) {
            btns[j].classList.remove('active');
            btns[j].setAttribute('aria-pressed', 'false');
          }
          btn.classList.add('active');
          btn.setAttribute('aria-pressed', 'true');
          onPick(btn.getAttribute(attr));
        });
      })(btns[i]);
    }
  }

  function init() {
    /* 근로장려금 */
    var grossEl = $('ewGross');
    if (grossEl) {
      grossEl.addEventListener('input', renderEitc);
      var otherEl = $('ewOther');
      if (otherEl) otherEl.addEventListener('input', renderEitc);
      var propEl = $('ewProp');
      if (propEl) propEl.addEventListener('input', renderEitc);

      bindSeg('ewYearSeg', 'data-year', function (v) {
        state.year = v === '2026' ? 2026 : 2027;
        renderEitc();
      });
      bindSeg('ewTypeSeg', 'data-type', function (v) {
        state.type = EITC[2027][v] ? v : 'one';
        var note = $('ewTypeNote');
        if (note) note.innerHTML = TYPE_NOTE[state.type];
        renderEitc();
      });
      var copyBtn = $('ewCopyBtn');
      if (copyBtn) copyBtn.addEventListener('click', copyEitc);
      var note = $('ewTypeNote');
      if (note) note.innerHTML = TYPE_NOTE[state.type];
      renderEitc();
    }

    /* 기준 중위소득 */
    var incEl = $('ewmIncome');
    if (incEl) {
      incEl.addEventListener('input', renderMedian);
      bindSeg('ewmSizeSeg', 'data-size', function (v) {
        mState.size = Math.min(6, Math.max(1, Number(v) || 1));
        renderMedian();
      });
      var mCopy = $('ewmCopyBtn');
      if (mCopy) mCopy.addEventListener('click', copyMedian);
      renderMedian();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  /* 테스트용 공개 */
  root.EitcWelfare = {
    EITC: EITC, PROP: PROP, MEDIAN: MEDIAN,
    rawEitc: rawEitc, calcEitc: calcEitc, calcMedian: calcMedian, benefitThreshold: benefitThreshold,
    fmt: fmt
  };
})(typeof window !== 'undefined' ? window : this);
