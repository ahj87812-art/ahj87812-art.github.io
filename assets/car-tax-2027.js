/* 2027 자동차세 연납 계산기 — 계산 코어 + 화면 바인딩 (한국어/영어 공용)
   근거:
   - 지방세법 제127조 제1항: 비영업용 승용자동차 표준세율
       · 1,000cc 이하 80원/cc · 1,000cc 초과 1,600cc 이하 140원/cc · 1,600cc 초과 200원/cc
       · 전기차 등 그 밖의 승용자동차: 1대당 연 100,000원 (제3호)
   - 지방세법 제127조 제1항 제2호: 차령 3년 이상 비영업용 승용자동차 경감
       · 각 기분세액 = A/2 − (A/2 × 5/100)(n − 2), n = 차령(2 ≤ n ≤ 12, 12년 초과는 12년으로 봄)
       · 1~2년차 0%, 3년차 5% … 12년차 이상 최대 50% (전기차는 차령 경감 없음)
   - 지방세법 제151조 제1항 제7호: 지방교육세 = 자동차세액의 30%
   - 지방세법 제128조 제3항 · 같은 법 시행령 제125조 제6항: 연납 공제
       · 연 5% × (납부기한 다음 날부터 12월 31일까지 남은 일수 / 365)
       · 2027년(평년): 1월 334일 → 약 4.58% · 3월 275일 → 약 3.77% · 6월 184일 → 약 2.52% · 9월 92일 → 약 1.26%
   - 2027년 연납 신청·납부 기간: 1월 16일(토)~2월 1일(월, 1/31 일요일이라 연장) · 3월 16~31일 · 6월 16~30일 · 9월 16~30일
   - 연납은 자동이체 적용 불가(전년도 연납자도 직접 납부). 서울 차량 ETAX/STAX, 서울 외 지역 위택스.
   모든 계산은 브라우저 안에서만 이루어집니다. */
(function (root) {
  'use strict';

  var lang = (document.documentElement.lang || 'ko').slice(0, 2) === 'en' ? 'en' : 'ko';
  var isEn = lang === 'en';

  /* ───────────────────────── 규칙 상수 ───────────────────────── */
  var TAX_YEAR = 2027;
  var YEAR_DAYS = 365;              /* 2027년은 평년 */
  var DEDUCT_RATE = 0.05;            /* 시행령 §125⑥ 연 5% */
  var EDU_RATE = 0.30;               /* 지방교육세 30% */
  var EV_BASE = 100000;              /* 전기차(승용) 정액 본세 */
  var MAX_AGE = 12;                  /* 차령 12년 초과는 12년으로 봄 */

  var MONTHS = [
    { month: 1, labelKo: '1월 연납', labelEn: 'January', from: [2027, 1, 16], to: [2027, 2, 1], start: [2027, 2, 1], noteKo: '1/31 일요일 → 2/1(월) 연장', noteEn: 'Jan 31 is a Sunday → extended to Mon Feb 1' },
    { month: 3, labelKo: '3월 연납', labelEn: 'March', from: [2027, 3, 16], to: [2027, 3, 31], start: [2027, 4, 1] },
    { month: 6, labelKo: '6월 연납', labelEn: 'June', from: [2027, 6, 16], to: [2027, 6, 30], start: [2027, 7, 1] },
    { month: 9, labelKo: '9월 연납', labelEn: 'September', from: [2027, 9, 16], to: [2027, 9, 30], start: [2027, 10, 1] }
  ];

  /* ───────────────────────── 숫자 도우미 ───────────────────────── */
  function fmt(n) {
    var x = Math.round(Number(n) || 0);
    var neg = x < 0;
    var s = String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  function won(n) { return fmt(n) + (isEn ? ' KRW' : '원'); }
  function f10(x) { return Math.floor(x / 10 + 1e-9) * 10; }   /* 10원 미만 절사 */
  function r10(x) { return Math.round(x / 10) * 10; }          /* 10원 단위 반올림 */
  function $(id) { return document.getElementById(id); }
  function setText(id, txt) { var el = $(id); if (el) el.textContent = txt; }

  function remainingDays(m) {
    var end = Date.UTC(TAX_YEAR, 11, 31);
    var start = Date.UTC(m.start[0], m.start[1] - 1, m.start[2]);
    return Math.round((end - start) / 86400000) + 1;
  }
  var MONTH_INFO = MONTHS.map(function (m) {
    var days = remainingDays(m);
    return {
      month: m.month, labelKo: m.labelKo, labelEn: m.labelEn, noteKo: m.noteKo || '', noteEn: m.noteEn || '',
      from: m.from, to: m.to, days: days, rate: DEDUCT_RATE * days / YEAR_DAYS
    };
  });
  function monthInfo(month) {
    for (var i = 0; i < MONTH_INFO.length; i++) if (MONTH_INFO[i].month === month) return MONTH_INFO[i];
    return MONTH_INFO[0];
  }

  /* ───────────────────────── 세율·차령 ───────────────────────── */
  function rateTier(cc) {            /* 비영업용 승용차 cc당 세액 */
    if (cc <= 1000) return 80;
    if (cc <= 1600) return 140;
    return 200;
  }
  function ageYears(regYear) {       /* 2027년 기준 차령 (1년차~12년차) */
    var y = Math.round(Number(regYear) || TAX_YEAR);
    var n = TAX_YEAR - y + 1;
    if (n < 1) n = 1;
    if (n > MAX_AGE) n = MAX_AGE;
    return n;
  }
  function ageDiscount(n) {          /* 차령 경감률 (%) */
    if (n <= 2) return 0;
    return Math.min(50, (n - 2) * 5);
  }

  /* ───────────────────────── 계산 코어 ───────────────────────── */
  function calcCarTax(input) {
    var isEv = input.type === 'ev';
    var cc = Math.max(0, Math.round(Number(input.cc) || 0));
    var regYear = Math.round(Number(input.regYear) || TAX_YEAR);
    var mi = monthInfo(Number(input.month) || 1);

    var n = 0, discPct = 0, tier = 0, preTax = 0, baseExact = 0;
    if (isEv) {
      preTax = EV_BASE;
      baseExact = EV_BASE;
    } else {
      tier = rateTier(cc);
      preTax = cc * tier;
      n = ageYears(regYear);
      discPct = ageDiscount(n);
      baseExact = preTax * (1 - discPct / 100);
    }

    var totalExact = baseExact * (1 + EDU_RATE);
    var total = f10(totalExact);              /* 연세액 (지방교육세 포함) */
    var base = f10(baseExact);                /* 경감 후 본세 */
    var edu = total - base;                   /* 지방교육세 (30%) */
    var ageCut = preTax - base;               /* 차령 경감액 */
    var discount = r10(totalExact * mi.rate); /* 연납 공제액 */
    var finalAmt = total - discount;          /* 최종 납부 예상액 */

    return {
      isEv: isEv, cc: cc, regYear: regYear, tier: tier, age: n, discPct: discPct,
      preTax: preTax, ageCut: ageCut, base: base, edu: edu, total: total,
      month: mi.month, days: mi.days, effRate: mi.rate, discount: discount, finalAmt: finalAmt,
      monthly: MONTH_INFO.map(function (m2) {
        var d2 = r10(totalExact * m2.rate);
        return { month: m2.month, days: m2.days, rate: m2.rate, discount: d2, finalAmt: total - d2 };
      })
    };
  }

  /* ───────────────────────── 날짜 표기 ───────────────────────── */
  var WEEK_KO = ['일', '월', '화', '수', '목', '금', '토'];
  var WEEK_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function dateParts(a) { var d = new Date(Date.UTC(a[0], a[1] - 1, a[2])); return { m: a[1], d: a[2], wd: d.getUTCDay() }; }
  function dateRangeText(m) {
    var f = dateParts(m.from), t = dateParts(m.to);
    if (isEn) {
      var mn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return mn[f.m - 1] + ' ' + f.d + ' (' + WEEK_EN[f.wd] + ') – ' + mn[t.m - 1] + ' ' + t.d + ' (' + WEEK_EN[t.wd] + ')';
    }
    return f.m + '.' + f.d + '(' + WEEK_KO[f.wd] + ') ~ ' + t.m + '.' + t.d + '(' + WEEK_KO[t.wd] + ')';
  }
  function pctText(r) { return (Math.round(r * 10000) / 100).toFixed(2); }

  /* ───────────────────────── UI ───────────────────────── */
  var state = { type: 'ice', cc: 1598, regYear: 2027, month: 1 };

  var PRESETS = [
    { key: 'light', type: 'ice', cc: 998 },
    { key: 'compact', type: 'ice', cc: 1598 },
    { key: 'mid', type: 'ice', cc: 1999 },
    { key: 'large', type: 'ice', cc: 2497 },
    { key: 'ev', type: 'ev', cc: 0 }
  ];

  function syncPreset() {
    var box = $('ctPreset');
    if (!box) return;
    var btns = box.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      var pt = b.getAttribute('data-type');
      var pc = Number(b.getAttribute('data-cc')) || 0;
      var on = state.type === 'ev'
        ? pt === 'ev'
        : (pt === 'ice' && pc === state.cc);
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function syncType() {
    var box = $('ctTypeSeg');
    if (box) {
      var btns = box.querySelectorAll('button');
      for (var i = 0; i < btns.length; i++) {
        var on = btns[i].getAttribute('data-type') === state.type;
        btns[i].classList.toggle('active', on);
        btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    var ccField = $('ctCcField');
    if (ccField) ccField.hidden = state.type === 'ev';
    var evNote = $('ctEvNote');
    if (evNote) evNote.hidden = state.type !== 'ev';
    var yearField = $('ctYearField');
    if (yearField) {
      yearField.classList.toggle('ct-dim', state.type === 'ev');
      var sel = $('ctYear');
      if (sel) sel.disabled = state.type === 'ev';
    }
  }

  function syncMonth() {
    var box = $('ctMonthSeg');
    if (!box) return;
    var btns = box.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var on = Number(btns[i].getAttribute('data-month')) === state.month;
      btns[i].classList.toggle('active', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function render() {
    var ccEl = $('ctCc');
    if (ccEl) ccEl.disabled = state.type === 'ev';

    var r = calcCarTax(state);
    var mi = monthInfo(r.month);

    /* 히어로 */
    setText('ctHeroKicker', isEn
      ? '2027 ' + mi.labelEn + ' prepayment · estimated final payment'
      : '2027년 ' + mi.labelKo + ' · 최종 납부 예상액');

    var amtEl = $('ctHeroAmount');
    if (amtEl) {
      if (r.isEv || r.cc > 0) {
        amtEl.innerHTML = fmt(r.finalAmt) + '<small>' + (isEn ? ' KRW' : '원') + '</small>';
      } else {
        amtEl.innerHTML = '—';
      }
    }
    setText('ctHeroSub', isEn
      ? 'Annual tax ' + won(r.total) + ' − prepayment deduction ' + won(r.discount) + ' (' + pctText(r.effRate) + '%)'
      : '연세액 ' + won(r.total) + ' − 연납 공제 ' + won(r.discount) + ' (' + pctText(r.effRate) + '%)');

    var c1 = $('ctHeroChip1'), c2 = $('ctHeroChip2'), c3 = $('ctHeroChip3'), c4 = $('ctHeroChip4');
    if (c1) c1.textContent = r.isEv
      ? (isEn ? 'EV · flat tax' : '전기차 · 정액 과세')
      : (isEn ? r.cc + ' cc · ' + r.tier + ' KRW/cc' : r.cc.toLocaleString() + 'cc · cc당 ' + r.tier + '원');
    if (c2) c2.textContent = r.isEv
      ? (isEn ? 'EV · no age reduction' : '전기차 · 차령 경감 없음')
      : (isEn
          ? 'Age year ' + r.age + ' · ' + (r.discPct > 0 ? r.discPct + '% reduced' : 'no reduction')
          : '차령 ' + r.age + '년차 · ' + (r.discPct > 0 ? r.discPct + '% 경감' : '경감 없음'));
    if (c3) c3.textContent = isEn ? 'Incl. 30% local education tax' : '지방교육세 30% 포함';
    if (c4) c4.textContent = isEn
      ? mi.labelEn + ' · ' + mi.days + '/365 days · ' + pctText(mi.rate) + '% off'
      : mi.labelKo + ' · ' + mi.days + '/365일 · ' + pctText(mi.rate) + '% 할인';

    /* 차령 안내 */
    var ageNote = $('ctAgeNote');
    if (ageNote) {
      if (r.isEv) {
        ageNote.innerHTML = isEn
          ? '<strong>Electric cars (passenger)</strong> pay a flat annual tax of ₩100,000 + ₩30,000 local education tax = <strong>₩130,000</strong>. No age reduction applies.'
          : '<strong>전기차(승용)</strong>는 배기량과 관계없이 본세 100,000원 + 지방교육세 30,000원 = <strong>연세액 130,000원</strong> 정액입니다. 차령 경감은 적용되지 않습니다.';
      } else {
        ageNote.innerHTML = isEn
          ? 'First registered <strong>' + r.regYear + '</strong> → age in 2027: <strong>year ' + r.age + '</strong> → age reduction <strong>' + r.discPct + '%</strong> (5% a year from year 3, max 50% from year 12).'
          : '<strong>' + r.regYear + '년</strong> 최초 등록 → 2027년 기준 <strong>차령 ' + r.age + '년차</strong> → 차령 경감 <strong>' + r.discPct + '%</strong> (3년차부터 매년 5%p, 12년차 이상 최대 50%).';
      }
    }

    /* 내역 표 */
    setText('ctBdVehicle', r.isEv
      ? (isEn ? 'Electric passenger car (flat)' : '전기차(승용) · 정액 과세')
      : (isEn ? 'Combustion ' + r.cc.toLocaleString() + ' cc' : '내연기관 ' + r.cc.toLocaleString() + 'cc'));
    setText('ctBdRate', r.isEv
      ? (isEn ? 'Flat ₩100,000 per year' : '1대당 연 100,000원')
      : (isEn ? r.cc.toLocaleString() + ' cc × ' + r.tier + ' KRW/cc' : r.cc.toLocaleString() + 'cc × cc당 ' + r.tier + '원'));
    setText('ctBdBase', won(r.preTax));

    var ageRow = $('ctBdAgeRow'), ageLbl = $('ctBdAgeLabel'), ageVal = $('ctBdAge');
    if (ageRow) ageRow.hidden = r.isEv;
    if (ageLbl) ageLbl.textContent = isEn
      ? 'Age reduction (year ' + r.age + ' · ' + r.discPct + '%)'
      : '차령 경감 (' + r.age + '년차 · ' + r.discPct + '%)';
    if (ageVal) ageVal.textContent = r.ageCut > 0 ? '−' + won(r.ageCut) : won(0);

    setText('ctBdTax', won(r.base));
    setText('ctBdEdu', won(r.edu));
    setText('ctBdEduLabel', isEn ? 'Local education tax (30% of car tax)' : '지방교육세 (본세의 30%)');
    setText('ctBdTotal', won(r.total));
    setText('ctBdDiscLabel', isEn
      ? 'Prepayment deduction (' + mi.labelEn + ' · ' + mi.days + '/365 days · 5%/yr)'
      : '연납 공제 (' + mi.labelKo + ' · ' + mi.days + '/365일 · 연 5%)');
    setText('ctBdDisc', '−' + won(r.discount));
    setText('ctBdFinalLabel', isEn ? 'Estimated payment (' + mi.labelEn + ' prepayment)' : '최종 납부 예상액 (' + mi.labelKo + ')');
    setText('ctBdFinal', won(r.finalAmt));

    /* 비교 표 */
    var body = $('ctCmpBody');
    if (body) {
      var html = '';
      for (var i = 0; i < MONTH_INFO.length; i++) {
        var m2 = MONTH_INFO[i];
        var row = r.monthly[i];
        var hl = m2.month === r.month;
        html += '<tr class="' + (hl ? 'ct-row-hl' : '') + '" data-month="' + m2.month + '" aria-selected="' + (hl ? 'true' : 'false') + '">' +
          '<td><strong>' + (isEn ? m2.labelEn : m2.labelKo) + '</strong>' +
          (m2.noteKo ? '<span class="ct-sub">' + (isEn ? m2.noteEn : m2.noteKo) + '</span>' : '') + '</td>' +
          '<td class="ct-nowrap">' + dateRangeText(m2) + '</td>' +
          '<td class="num">' + m2.days + '</td>' +
          '<td class="num"><strong>' + pctText(m2.rate) + '%</strong></td>' +
          '<td class="num">−' + fmt(row.discount) + '</td>' +
          '<td class="num"><strong>' + fmt(row.finalAmt) + '</strong></td></tr>';
      }
      body.innerHTML = html;
      var trs = body.querySelectorAll('tr');
      for (var t = 0; t < trs.length; t++) {
        (function (tr) {
          tr.addEventListener('click', function () {
            state.month = Number(tr.getAttribute('data-month')) || 1;
            syncMonth();
            render();
          });
        })(trs[t]);
      }
    }
    setText('ctCmpCaption', isEn
      ? 'Same annual tax of ' + won(r.total) + ' in every row — only the deduction rate changes with the month.'
      : '어느 달에 내든 연세액 ' + won(r.total) + '은 같고, 연납 공제율만 달라집니다.');

    state.last = r;
  }

  function copyResult() {
    var r = state.last;
    if (!r) return;
    var mi = monthInfo(r.month);
    var L = [];
    L.push(isEn ? '[2027 Korea car tax prepayment estimate]' : '[2027 자동차세 연납 계산 결과]');
    L.push(isEn ? 'Vehicle: ' + (r.isEv ? 'Electric passenger car' : 'Combustion ' + r.cc + ' cc')
                : '차량: ' + (r.isEv ? '전기차(승용)' : '내연기관 ' + fmt(r.cc) + 'cc'));
    if (!r.isEv) L.push(isEn ? 'First registration: ' + r.regYear + ' (age year ' + r.age + ')' : '최초 등록: ' + r.regYear + '년 (차령 ' + r.age + '년차)');
    L.push(isEn ? 'Car tax before age reduction: ' + won(r.preTax) : '경감 전 본세: ' + won(r.preTax));
    if (!r.isEv) L.push(isEn ? 'Age reduction: −' + won(r.ageCut) + ' (' + r.discPct + '%)' : '차령 경감: −' + won(r.ageCut) + ' (' + r.discPct + '%)');
    L.push((isEn ? 'Local education tax: ' : '지방교육세: ') + won(r.edu));
    L.push((isEn ? 'Annual tax: ' : '연세액: ') + won(r.total));
    L.push((isEn ? mi.labelEn + ' prepayment deduction: −' : mi.labelKo + ' 공제: −') + won(r.discount) + ' (' + pctText(r.effRate) + '%)');
    L.push((isEn ? 'Estimated payment: ' : '최종 납부 예상액: ') + won(r.finalAmt));
    L.push(isEn
      ? 'Note: reference only, standard non-business passenger rates. Your bill may differ by local ordinance/rounding. Confirm on Wetax (Seoul: ETAX/STAX).'
      : '참고용 추정치(비영업용 승용차 표준세율 기준). 지자체 조례·끝수 처리로 실제 고지서와 다를 수 있으니 위택스(서울: ETAX/STAX)에서 확인하세요.');
    doCopy(L.join('\n'), 'ctCopyMsg');
  }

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

  function bindButtons(containerId, attr, onPick) {
    var box = $(containerId);
    if (!box) return;
    var btns = box.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { onPick(btn); });
      })(btns[i]);
    }
  }

  function init() {
    var calcRoot = $('ct-calc');
    if (!calcRoot) return;

    bindButtons('ctTypeSeg', 'data-type', function (btn) {
      state.type = btn.getAttribute('data-type') === 'ev' ? 'ev' : 'ice';
      if (state.type === 'ice' && !(state.cc > 0)) {
        state.cc = 1598;
        var cci = $('ctCc');
        if (cci) cci.value = state.cc;
      }
      syncType(); syncPreset(); render();
    });

    bindButtons('ctPreset', 'data-cc', function (btn) {
      var pt = btn.getAttribute('data-type');
      if (pt === 'ev') {
        state.type = 'ev';
      } else {
        state.type = 'ice';
        state.cc = Math.max(0, Number(btn.getAttribute('data-cc')) || 0);
        var ccEl = $('ctCc');
        if (ccEl) ccEl.value = state.cc;
      }
      syncType(); syncPreset(); render();
    });

    bindButtons('ctMonthSeg', 'data-month', function (btn) {
      state.month = Number(btn.getAttribute('data-month')) || 1;
      syncMonth(); render();
    });

    var ccEl = $('ctCc');
    if (ccEl) {
      ccEl.addEventListener('input', function () {
        state.type = 'ice';
        state.cc = Math.max(0, Math.round(Number(ccEl.value) || 0));
        syncType(); syncPreset(); render();
      });
    }

    var yearEl = $('ctYear');
    if (yearEl) {
      yearEl.addEventListener('change', function () {
        state.regYear = Math.round(Number(yearEl.value) || TAX_YEAR);
        render();
      });
    }

    var copyBtn = $('ctCopyBtn');
    if (copyBtn) copyBtn.addEventListener('click', copyResult);

    /* 선택 월이 바뀌면 탭의 비교 표 값도 함께 갱신 */
    syncType(); syncPreset(); syncMonth(); render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  /* 테스트용 공개 */
  root.CarTax2027 = {
    TAX_YEAR: TAX_YEAR, YEAR_DAYS: YEAR_DAYS, DEDUCT_RATE: DEDUCT_RATE, EDU_RATE: EDU_RATE, EV_BASE: EV_BASE,
    MONTH_INFO: MONTH_INFO, rateTier: rateTier, ageYears: ageYears, ageDiscount: ageDiscount,
    calcCarTax: calcCarTax, remainingDays: remainingDays, fmt: fmt, f10: f10, r10: r10
  };
})(typeof window !== 'undefined' ? window : this);
