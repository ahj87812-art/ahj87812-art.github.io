/* 2026년 귀속 연말정산 카드·월세 환급 계산기 — 계산 코어 + 화면 바인딩 (한국어/영어 공용)
   기준: 조세특례제한법 §126의2(신용카드 등 사용금액 소득공제, 2026.9.18 시행),
         §95의2(월세액 세액공제), 국세청 2026.12.16 보도참고자료(2026년 귀속 달라지는 세제 혜택) */
(function (root) {
  'use strict';

  /* ───────────────────────── 계산 코어 ───────────────────────── */
  var LIMITS = {
    baseLow: [3000000, 3500000, 4000000],   // 총급여 7천만 원 이하: 자녀 없음 / 1명 / 2명 이상
    baseHigh: [2500000, 2750000, 3000000],  // 총급여 7천만 원 초과
    extraLow: 3000000,
    extraHigh: 2000000
  };
  var RATES = { credit: 0.15, check: 0.30, culture: 0.30, market: 0.40, transit: 0.40 };
  var GROSS_CAP = 70000000;                  // 문화체육 공제·한도 구분 기준 총급여
  var RENT = { limit: 10000000, grossCap: 80000000, lowCap: 55000000, lowRate: 0.17, highRate: 0.15 };
  var PENSION_RATE = 0.0475;                 // 2026년 근로자 국민연금 요율
  var PENSION_MONTH_CAP = 6370000;           // 2026.7.~2027.6. 기준소득월액 상한
  var LOCAL_TAX_RATE = 0.10;                 // 지방소득세 = 소득세의 10%
  var BRACKETS = [
    { up: 14000000, rate: 0.06, sub: 0 },
    { up: 50000000, rate: 0.15, sub: 1260000 },
    { up: 88000000, rate: 0.24, sub: 5760000 },
    { up: 150000000, rate: 0.35, sub: 15440000 },
    { up: 300000000, rate: 0.38, sub: 19940000 },
    { up: 500000000, rate: 0.40, sub: 25940000 },
    { up: 1000000000, rate: 0.42, sub: 35940000 },
    { up: Infinity, rate: 0.45, sub: 65940000 }
  ];

  function tierOf(children) {
    var c = Math.floor(Number(children) || 0);
    return c >= 2 ? 2 : (c === 1 ? 1 : 0);
  }

  /* 신용카드 등 사용금액 소득공제 (2026년 귀속) */
  function cardDeduction(input) {
    var gross = Math.max(0, Number(input.gross) || 0);
    var children = tierOf(input.children);
    var credit = Math.max(0, Number(input.credit) || 0);
    var check = Math.max(0, Number(input.check) || 0);
    var market = Math.max(0, Number(input.market) || 0);
    var transit = Math.max(0, Number(input.transit) || 0);
    var cultureRaw = Math.max(0, Number(input.culture) || 0);
    var cultureEligible = gross <= GROSS_CAP;
    var culture = cultureEligible ? cultureRaw : 0;

    var minUse = Math.round(gross * 0.25);
    var total = credit + check + culture + market + transit;
    var raw = credit * RATES.credit + check * RATES.check + culture * RATES.culture +
              market * RATES.market + transit * RATES.transit;

    if (gross <= 0) {
      return {
        gross: 0, children: children, cultureEligible: true,
        credit: credit, check: check, market: market, transit: transit, culture: culture,
        minUse: 0, total: total, raw: Math.round(raw), excluded: 0,
        eligible: 0, baseLimit: LIMITS.baseLow[children], extraLimit: LIMITS.extraLow,
        basic: 0, excess: 0, special: 0, extra: 0, deduction: 0,
        thresholdGap: 0, thresholdOver: 0
      };
    }

    /* 최저사용금액(총급여 25%)은 공제율이 낮은 순서(신용카드 → 체크·현금·문화 → 전통시장·대중교통)로 채운 것으로 계산 */
    var excluded = 0;
    var eligible = 0;
    if (total > minUse) {
      if (minUse <= credit) {
        excluded = minUse * RATES.credit;
      } else if (minUse <= credit + check + culture) {
        excluded = credit * RATES.credit + (minUse - credit) * RATES.check;
      } else {
        excluded = credit * RATES.credit + (check + culture) * RATES.check +
                   (minUse - credit - check - culture) * RATES.market;
      }
      eligible = Math.max(0, raw - excluded);
    }

    var low = gross <= GROSS_CAP;
    var baseLimit = (low ? LIMITS.baseLow : LIMITS.baseHigh)[children];
    var extraLimit = low ? LIMITS.extraLow : LIMITS.extraHigh;
    var basic = Math.min(eligible, baseLimit);
    var excess = Math.max(0, eligible - baseLimit);
    var special = market * RATES.market + transit * RATES.transit + culture * RATES.culture;
    var extra = Math.min(excess, special, extraLimit);
    var deduction = Math.round(basic + extra);

    return {
      gross: gross, children: children, cultureEligible: cultureEligible,
      credit: credit, check: check, market: market, transit: transit, culture: culture,
      minUse: minUse, total: total, raw: Math.round(raw), excluded: Math.round(excluded),
      eligible: Math.round(eligible), baseLimit: baseLimit, extraLimit: extraLimit,
      basic: Math.round(basic), excess: Math.round(excess), special: Math.round(special),
      extra: Math.round(extra), deduction: deduction,
      thresholdGap: Math.max(0, minUse - total), thresholdOver: Math.max(0, total - minUse)
    };
  }

  /* 월세액 세액공제 (무주택 세대주, 총급여 8천만 원 이하) */
  function rentCredit(input) {
    var gross = Math.max(0, Number(input.gross) || 0);
    var rent = Math.max(0, Number(input.rent) || 0);
    var spouseRent = input.couple ? Math.max(0, Number(input.spouseRent) || 0) : 0;
    var homeOwner = !!input.homeOwner;
    var eligible = homeOwner && gross > 0 && gross <= RENT.grossCap;
    var combined = rent + spouseRent;
    var base = Math.min(combined, RENT.limit);
    var rate = eligible ? (gross <= RENT.lowCap ? RENT.lowRate : RENT.highRate) : 0;
    var credit = Math.round(base * rate);
    return { eligible: eligible, homeOwner: homeOwner, rate: rate, base: base, combined: combined, credit: credit };
  }

  /* 근로소득공제 (소득세법 §47) */
  function earnedIncomeDeduction(gross) {
    if (gross <= 5000000) return gross * 0.7;
    if (gross <= 15000000) return 3500000 + (gross - 5000000) * 0.4;
    if (gross <= 45000000) return 7500000 + (gross - 15000000) * 0.15;
    if (gross <= 100000000) return 12000000 + (gross - 45000000) * 0.05;
    return 14750000 + (gross - 100000000) * 0.02;
  }

  /* 추정 과세표준: 총급여 − 근로소득공제 − 기본공제(본인+자녀) − 국민연금보험료공제 */
  function taxableIncome(gross, children) {
    gross = Math.max(0, Number(gross) || 0);
    if (gross <= 0) return 0;
    var earned = gross - earnedIncomeDeduction(gross);
    var kids = tierOf(children) === 2 ? 2 : tierOf(children);
    var basic = 1500000 + kids * 1500000;
    var pension = Math.min(gross, PENSION_MONTH_CAP * 12) * PENSION_RATE;
    return Math.max(0, Math.round(earned - basic - pension));
  }

  function incomeTax(taxable) {
    var t = Math.max(0, Number(taxable) || 0);
    for (var i = 0; i < BRACKETS.length; i++) {
      if (t <= BRACKETS[i].up) return Math.max(0, Math.round(t * BRACKETS[i].rate - BRACKETS[i].sub));
    }
    return 0;
  }

  function marginalRate(taxable) {
    var t = Math.max(0, Number(taxable) || 0);
    for (var i = 0; i < BRACKETS.length; i++) {
      if (t <= BRACKETS[i].up) return BRACKETS[i].rate * (1 + LOCAL_TAX_RATE);
    }
    return 0;
  }

  /* 소득공제 1원이 줄여 주는 소득세 + 지방소득세 (산출세액 차이로 계산) */
  function taxOnDeduction(gross, children, deduction) {
    var t = taxableIncome(gross, children);
    var before = incomeTax(t);
    var after = incomeTax(Math.max(0, t - Math.max(0, Number(deduction) || 0)));
    return Math.round((before - after) * (1 + LOCAL_TAX_RATE));
  }

  function calculate(input) {
    var gross = Math.max(0, Number(input.gross) || 0);
    var card = cardDeduction(input);
    var rent = rentCredit(input);
    var taxable = taxableIncome(gross, input.children);
    var cardRefund = taxOnDeduction(gross, input.children, card.deduction);
    return {
      gross: gross, card: card, rent: rent, taxable: taxable,
      marginal: marginalRate(taxable), cardRefund: cardRefund,
      totalRefund: cardRefund + rent.credit
    };
  }

  /* '12/31까지 더 쓸 금액'을 신용카드로 쓸 때 vs 체크카드·현금영수증으로 쓸 때 */
  function compareExtra(input, extra) {
    var x = Math.max(0, Number(extra) || 0);
    var base = calculate(input);
    var creditInput = Object.assign({}, input, { credit: (Number(input.credit) || 0) + x });
    var checkInput = Object.assign({}, input, { check: (Number(input.check) || 0) + x });
    var c = calculate(creditInput);
    var b = calculate(checkInput);
    var winner = 'tie';
    if (c.totalRefund > b.totalRefund) winner = 'credit';
    else if (b.totalRefund > c.totalRefund) winner = 'check';
    return {
      amount: x, base: base, winner: winner,
      credit: {
        card: c.card, deduction: c.card.deduction,
        deltaDeduction: c.card.deduction - base.card.deduction,
        refund: c.totalRefund, deltaRefund: c.totalRefund - base.totalRefund
      },
      check: {
        card: b.card, deduction: b.card.deduction,
        deltaDeduction: b.card.deduction - base.card.deduction,
        refund: b.totalRefund, deltaRefund: b.totalRefund - base.totalRefund
      },
      diff: Math.abs(c.totalRefund - b.totalRefund)
    };
  }

  var API = {
    RATES: RATES, RENT: RENT,
    cardDeduction: cardDeduction, rentCredit: rentCredit,
    taxableIncome: taxableIncome, incomeTax: incomeTax, marginalRate: marginalRate,
    taxOnDeduction: taxOnDeduction, calculate: calculate, compareExtra: compareExtra
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.YE_CALC = API;
  if (typeof document === 'undefined') return;

  /* ───────────────────────── 화면 바인딩 ───────────────────────── */
  var TEXT = {
    ko: {
      won: function (n) { return Math.round(n).toLocaleString('ko-KR') + '원'; },
      rate: function (r) { return (Math.round(r * 1000) / 10).toFixed(1).replace(/\.0$/, '') + '%'; },
      heroSub: function (a, b) { return '카드 소득공제 절감 ' + a + ' + 월세 세액공제 ' + b; },
      childLabel: ['자녀 없음', '자녀 1명', '자녀 2명 이상'],
      cardDedMeta: function (r) { return '한도 적용 후 · 기본 한도 ' + r.baseLimit.toLocaleString('ko-KR') + '원'; },
      cardDedMeta2: function (r) { return ' + 추가 ' + r.extra.toLocaleString('ko-KR') + '원'; },
      cardRefundMeta: function (p) { return '소득공제 × 한계세율 ' + p + ' (지방세 포함)'; },
      rentMetaOk: function (r) { return '월세 ' + Math.round(r.base).toLocaleString('ko-KR') + '원 × ' + (r.rate * 100) + '%'; },
      rentMetaHigh: '총급여 8,000만 원 초과 — 대상 아님',
      rentMetaNo: '무주택 세대주만 해당',
      rentMetaZero: '월세액을 입력하세요',
      taxableMeta: function (p) { return '추정 과세표준 · 한계세율 ' + p + '%'; },
      gap: function (g, t, m) { return '총급여 25% 문턱까지 ' + g + ' 남음 · 사용액 ' + t + ' / 문턱 ' + m; },
      over: function (o, t, m) { return '문턱 초과 ' + o + ' · 사용액 ' + t + ' / 문턱 ' + m; },
      progressPct: function (p) { return Math.round(p) + '%'; },
      zeroHint: '총급여를 입력하면 환급액이 계산됩니다.',
      extraEmpty: '12/31까지 더 쓸 금액을 입력하면 신용카드와 체크카드 중 유리한 쪽을 비교해 드립니다.',
      cmpDelta: function (d) { return (d > 0 ? '+' : '') + d; },
      cmpDed: function (d) { return '추가 소득공제 ' + (d > 0 ? '+' : '') + Math.round(d).toLocaleString('ko-KR') + '원'; },
      cmpWinBadge: '더 유리',
      cmpTieBadge: '동일',
      cmpSummaryCheck: function (diff) { return '체크카드·현금영수증으로 결제할 때 예상 환급이 ' + diff + ' 더 많습니다.'; },
      cmpSummaryCredit: function (diff) { return '신용카드로 결제할 때 예상 환급이 ' + diff + ' 더 많습니다.'; },
      cmpSummaryTie: '어느 쪽으로 결제해도 예상 환급 차이가 없습니다.',
      cmpSummaryGap: function (gap) { return ' 아직 25% 문턱까지 ' + gap + ' 부족해 이 금액만으로는 공제가 늘지 않습니다.'; },
      cmpTotal: function (n) { return '반영 후 예상 환급 ' + n; },
      copyOk: '✓ 결과를 복사했습니다',
      copyFail: '복사가 막혔습니다. 결과를 길게 눌러 복사하세요.',
      copyTitle: '[2026년 귀속 연말정산 환급 계산 결과]',
      labels: {
        gross: '총급여', children: '부양자녀', credit: '신용카드', check: '체크카드·현금영수증',
        market: '전통시장', transit: '대중교통', culture: '도서·공연·영화·체육', rent: '연간 월세',
        couple: '주말부부 배우자 월세 합산', owner: '무주택 세대주', cardDed: '카드 소득공제',
        rentCredit: '월세 세액공제', refund: '예상 환급(세금 절감)', extra: '12/31까지 추가 사용',
        pickCredit: '신용카드로 결제', pickCheck: '체크카드·현금영수증으로 결제',
        noExtra: '추가 사용 없음', source: '계산기'
      }
    },
    en: {
      won: function (n) { return Math.round(n).toLocaleString('en-US') + ' KRW'; },
      rate: function (r) { return (Math.round(r * 1000) / 10).toFixed(1).replace(/\.0$/, '') + '%'; },
      heroSub: function (a, b) { return 'Card deduction tax saved ' + a + ' + monthly rent credit ' + b; },
      childLabel: ['No children', '1 child', '2+ children'],
      cardDedMeta: function (r) { return 'After limits · base limit ' + r.baseLimit.toLocaleString('en-US') + ' KRW'; },
      cardDedMeta2: function (r) { return ' + extra ' + r.extra.toLocaleString('en-US') + ' KRW'; },
      cardRefundMeta: function (p) { return 'Deduction × marginal rate ' + p + ' (incl. local tax)'; },
      rentMetaOk: function (r) { return 'Rent ' + Math.round(r.base).toLocaleString('en-US') + ' KRW × ' + (r.rate * 100) + '%'; },
      rentMetaHigh: 'Gross pay over 80,000,000 KRW — not eligible',
      rentMetaNo: 'Only a household head who owns no home',
      rentMetaZero: 'Enter your annual rent',
      taxableMeta: function (p) { return 'Est. tax base · marginal rate ' + p + '%'; },
      gap: function (g, t, m) { return g + ' more to reach the 25% threshold · used ' + t + ' / threshold ' + m; },
      over: function (o, t, m) { return 'Over threshold by ' + o + ' · used ' + t + ' / threshold ' + m; },
      progressPct: function (p) { return Math.round(p) + '%'; },
      zeroHint: 'Enter your gross salary to see the estimate.',
      extraEmpty: 'Enter an amount you will still spend before Dec 31 to compare credit card vs debit card.',
      cmpDelta: function (d) { return (d > 0 ? '+' : '') + d; },
      cmpDed: function (d) { return 'Extra deduction ' + (d > 0 ? '+' : '') + Math.round(d).toLocaleString('en-US') + ' KRW'; },
      cmpWinBadge: 'Better',
      cmpTieBadge: 'Same',
      cmpSummaryCheck: function (diff) { return 'Paying by debit card or cash receipt gives about ' + diff + ' more in expected refund.'; },
      cmpSummaryCredit: function (diff) { return 'Paying by credit card gives about ' + diff + ' more in expected refund.'; },
      cmpSummaryTie: 'Either payment method gives the same expected refund.',
      cmpSummaryGap: function (gap) { return ' You are still ' + gap + ' short of the 25% threshold, so this amount alone adds no deduction.'; },
      cmpTotal: function (n) { return 'Expected refund after: ' + n; },
      copyOk: '✓ Result copied',
      copyFail: 'Copy was blocked. Press and hold the text to copy.',
      copyTitle: '[2026 Korean Year-End Tax Refund Estimate]',
      labels: {
        gross: 'Gross salary', children: 'Children', credit: 'Credit card', check: 'Debit card / cash receipt',
        market: 'Traditional market', transit: 'Public transit', culture: 'Books / shows / gym', rent: 'Annual rent',
        couple: 'Weekend couple — add spouse rent', owner: 'Home-owning-free household head', cardDed: 'Card income deduction',
        rentCredit: 'Monthly rent tax credit', refund: 'Expected refund (tax saved)', extra: 'Extra spend before Dec 31',
        pickCredit: 'Pay by credit card', pickCheck: 'Pay by debit card / cash receipt',
        noExtra: 'No extra spending', source: 'Calculator'
      }
    }
  };

  function init() {
    var el = function (id) { return document.getElementById(id); };
    var rootEl = el('yt-calc');
    if (!rootEl) return;
    var lang = (document.documentElement.lang || 'ko').slice(0, 2) === 'en' ? 'en' : 'ko';
    var T = TEXT[lang];
    var state = { children: 0 };
    var man = function (n) { return Math.round(n / 10000).toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR'); };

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
    function readInput() {
      return {
        gross: num('gross') * 10000,
        children: state.children,
        credit: num('credit') * 10000,
        check: num('check') * 10000,
        market: num('market') * 10000,
        transit: num('transit') * 10000,
        culture: num('culture') * 10000,
        homeOwner: el('ownerToggle').checked,
        rent: num('rent') * 10000,
        couple: el('coupleToggle').checked,
        spouseRent: num('spouseRent') * 10000
      };
    }

    function render() {
      var inp = readInput();
      var res = calculate(inp);
      var card = res.card;
      var rent = res.rent;
      var hasGross = inp.gross > 0;
      var pct = T.rate(res.marginal);

      /* 히어로 */
      setText('heroRefund', hasGross ? T.won(res.totalRefund) : '—');
      setText('heroSub', hasGross
        ? T.heroSub(T.won(res.cardRefund), T.won(rent.credit))
        : T.zeroHint);
      setText('heroChipCard', T.labels.cardDed + ' ' + T.won(card.deduction));
      setText('heroChipRate', (lang === 'en' ? 'Marginal rate ' : '한계세율 ') + pct);

      /* 통계 카드 */
      setText('statCardDed', T.won(card.deduction));
      setText('statCardDedMeta', T.cardDedMeta(card) + (card.extra > 0 ? T.cardDedMeta2(card) : ''));
      setText('statCardRefund', T.won(res.cardRefund));
      setText('statCardRefundMeta', T.cardRefundMeta(pct));
      setText('statRentCredit', T.won(rent.credit));
      if (!rent.homeOwner) setText('statRentCreditMeta', T.rentMetaNo);
      else if (inp.gross > RENT.grossCap) setText('statRentCreditMeta', T.rentMetaHigh);
      else if (rent.base <= 0) setText('statRentCreditMeta', T.rentMetaZero);
      else setText('statRentCreditMeta', T.rentMetaOk(rent));
      setText('statTaxable', T.won(res.taxable));
      setText('statTaxableMeta', T.taxableMeta(pct.replace('%', '')));

      /* 25% 문턱 진행바 */
      var barPct = card.minUse > 0 ? Math.min(100, (card.total / card.minUse) * 100) : 0;
      var bar = el('thresholdBar');
      if (bar) bar.style.width = barPct.toFixed(1) + '%';
      var barWrap = el('thresholdBarWrap');
      if (barWrap) barWrap.classList.toggle('over', card.thresholdOver > 0);
      setText('thresholdPct', T.progressPct(barPct));
      setText('thresholdText', !hasGross ? T.zeroHint
        : (card.thresholdGap > 0 ? T.gap(T.won(card.thresholdGap), T.won(card.total), T.won(card.minUse))
          : T.over(T.won(card.thresholdOver), T.won(card.total), T.won(card.minUse))));

      /* 내역 표 */
      setText('bdCreditAmt', T.won(card.credit));
      setText('bdCreditDed', T.won(card.credit * RATES.credit));
      setText('bdCheckAmt', T.won(card.check));
      setText('bdCheckDed', T.won(card.check * RATES.check));
      setText('bdMarketAmt', T.won(card.market));
      setText('bdMarketDed', T.won(card.market * RATES.market));
      setText('bdTransitAmt', T.won(card.transit));
      setText('bdTransitDed', T.won(card.transit * RATES.transit));
      setText('bdCultureAmt', T.won(card.cultureEligible ? card.culture : 0));
      setText('bdCultureDed', T.won(card.culture * RATES.culture));
      var cultureRow = el('bdCultureRow');
      if (cultureRow) cultureRow.classList.toggle('zero', !card.cultureEligible || card.culture <= 0);
      var cultureField = el('cultureField');
      if (cultureField) cultureField.classList.toggle('disabled', !card.cultureEligible);
      setText('bdRaw', T.won(card.raw));
      setText('bdExcluded', card.excluded > 0 ? '−' + T.won(card.excluded) : T.won(0));
      setText('bdEligible', T.won(card.eligible));
      setText('bdBaseLabel', (lang === 'en' ? 'Base limit (' : '기본공제 한도 (') + T.childLabel[card.children] + ')');
      setText('bdBaseLimit', T.won(card.baseLimit));
      setText('bdBasic', T.won(card.basic));
      setText('bdExcess', T.won(card.excess));
      setText('bdSpecial', T.won(card.special));
      setText('bdExtra', T.won(card.extra));
      setText('bdExtraLimit', '(' + (lang === 'en' ? 'cap ' : '한도 ') + T.won(card.extraLimit) + ')');
      setText('bdTotal', T.won(card.deduction));

      /* 월세 필드 상태 */
      var rentField = el('rentField');
      if (rentField) rentField.classList.toggle('disabled', !el('ownerToggle').checked);
      var spouseWrap = el('spouseWrap');
      if (spouseWrap) spouseWrap.hidden = !el('coupleToggle').checked;

      /* 비교 */
      var extra = num('extra') * 10000;
      var cmp = compareExtra(inp, extra);
      var cmpCreditCard = el('cmpCreditCard');
      var cmpCheckCard = el('cmpCheckCard');
      if (extra > 0) {
        setText('cmpCreditDelta', (cmp.credit.deltaRefund > 0 ? '+' : '') + T.won(cmp.credit.deltaRefund));
        setText('cmpCreditMeta', T.cmpDed(cmp.credit.deltaDeduction) + ' · ' + T.cmpTotal(T.won(cmp.credit.refund)));
        setText('cmpCheckDelta', (cmp.check.deltaRefund > 0 ? '+' : '') + T.won(cmp.check.deltaRefund));
        setText('cmpCheckMeta', T.cmpDed(cmp.check.deltaDeduction) + ' · ' + T.cmpTotal(T.won(cmp.check.refund)));
        if (cmpCreditCard) {
          cmpCreditCard.classList.toggle('win', cmp.winner === 'credit');
          cmpCreditCard.classList.toggle('tie', cmp.winner === 'tie');
        }
        if (cmpCheckCard) {
          cmpCheckCard.classList.toggle('win', cmp.winner === 'check');
          cmpCheckCard.classList.toggle('tie', cmp.winner === 'tie');
        }
        setText('cmpWinCredit', cmp.winner === 'tie' ? T.cmpTieBadge : T.cmpWinBadge);
        setText('cmpWinCheck', cmp.winner === 'tie' ? T.cmpTieBadge : T.cmpWinBadge);
        var summary;
        if (cmp.winner === 'check') summary = T.cmpSummaryCheck(T.won(cmp.diff));
        else if (cmp.winner === 'credit') summary = T.cmpSummaryCredit(T.won(cmp.diff));
        else summary = T.cmpSummaryTie;
        if (card.thresholdGap > extra) summary += T.cmpSummaryGap(T.won(card.thresholdGap - extra));
        setText('cmpSummary', summary);
      } else {
        setText('cmpCreditDelta', '—');
        setText('cmpCreditMeta', '');
        setText('cmpCheckDelta', '—');
        setText('cmpCheckMeta', '');
        if (cmpCreditCard) { cmpCreditCard.classList.remove('win', 'tie'); }
        if (cmpCheckCard) { cmpCheckCard.classList.remove('win', 'tie'); }
        setText('cmpSummary', T.extraEmpty);
      }

      /* 복사용 데이터 보관 */
      rootEl.__yeLast = { inp: inp, res: res, cmp: cmp, extra: extra };
    }

    function buildCopyText() {
      var last = rootEl.__yeLast;
      if (!last) return '';
      var inp = last.inp, res = last.res, cmp = last.cmp;
      var L = T.labels;
      var lines = [];
      lines.push(T.copyTitle);
      lines.push(L.gross + ': ' + T.won(inp.gross) + ' · ' + L.children + ': ' + T.childLabel[res.card.children]);
      lines.push(L.credit + ' ' + T.won(inp.credit) + ' · ' + L.check + ' ' + T.won(inp.check) +
        ' · ' + L.market + ' ' + T.won(inp.market) + ' · ' + L.transit + ' ' + T.won(inp.transit) +
        ' · ' + L.culture + ' ' + T.won(inp.culture));
      lines.push('→ ' + L.cardDed + ': ' + T.won(res.card.deduction) + ' (' +
        (lang === 'en' ? 'base limit ' : '기본한도 ') + T.won(res.card.baseLimit) + ')');
      lines.push('→ ' + L.rentCredit + ': ' + T.won(res.rent.credit));
      lines.push('→ ' + L.refund + ': ' + T.won(res.totalRefund));
      if (last.extra > 0) {
        var pick = cmp.winner === 'check' ? L.pickCheck : (cmp.winner === 'credit' ? L.pickCredit : (lang === 'en' ? 'Either' : '동일'));
        lines.push(L.extra + ' ' + T.won(last.extra) + ': ' + L.pickCredit + ' ' + (cmp.credit.deltaRefund >= 0 ? '+' : '') + T.won(cmp.credit.deltaRefund) +
          ' / ' + L.pickCheck + ' ' + (cmp.check.deltaRefund >= 0 ? '+' : '') + T.won(cmp.check.deltaRefund) + ' → ' + pick);
      }
      lines.push(L.source + ': ' + (lang === 'en'
        ? 'https://ahj87812-art.github.io/en/yearend-tax.html'
        : 'https://ahj87812-art.github.io/yearend-tax.html'));
      return lines.join('\n');
    }

    function copyResult() {
      var text = buildCopyText();
      var done = function (ok) {
        var msg = el('copyMsg');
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

    /* 이벤트 */
    ['gross', 'credit', 'check', 'market', 'transit', 'culture', 'rent', 'spouseRent', 'extra'].forEach(function (id) {
      var node = el(id);
      if (node) node.addEventListener('input', render);
    });
    ['ownerToggle', 'coupleToggle'].forEach(function (id) {
      var node = el(id);
      if (node) node.addEventListener('change', render);
    });
    if (el('childSeg')) {
      el('childSeg').addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('button[data-child]') : null;
        if (!btn) return;
        state.children = Number(btn.getAttribute('data-child')) || 0;
        var all = el('childSeg').querySelectorAll('button[data-child]');
        for (var i = 0; i < all.length; i++) {
          var active = all[i] === btn;
          all[i].classList.toggle('active', active);
          all[i].setAttribute('aria-pressed', active ? 'true' : 'false');
        }
        render();
      });
    }
    if (el('copyBtn')) el('copyBtn').addEventListener('click', copyResult);

    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
