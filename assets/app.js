/* HYJ Studio Tools — 부가세 예상세액 계산기
   기준일: 2026-12-18 (부가가치세법·시행령 현행)
   핵심 계산 함수는 순수 함수로 분리해 두었습니다. 브라우저에서는 UI와 연결되고,
   테스트에서는 window.HYJCalc 로 그대로 호출할 수 있습니다. */
(function (root) {
  'use strict';

  var VAT_RATE = 0.1;
  var CARD_RATE = 0.013;             // 2027-12-31까지 연장(2026-12-02 본회의 통과)
  var CARD_ANNUAL_LIMIT = 10000000;   // 연 1,000만 원
  var SIMPLE_PURCHASE_RATE = 0.005;   // 간이과세자 매입공제 0.5%
  var SIMPLE_THRESHOLD = 104000000;   // 1억 400만 원 미만
  var SIMPLE_SPECIAL_THRESHOLD = 48000000; // 부동산임대업·과세유흥장소
  var SIMPLE_EXEMPT = 48000000;       // 납부의무 면제 4,800만 원 미만

  var DEADLINES = [
    { date: '2027-01-25', label: '2026년 2기 확정신고 · 간이과세자 연간 신고' },
    { date: '2027-04-26', label: '2027년 1기 예정고지 납부' },
    { date: '2027-07-26', label: '2027년 1기 확정신고 · 간이과세자 예정부과' },
    { date: '2027-10-25', label: '2027년 2기 예정고지 납부' },
    { date: '2028-01-25', label: '2027년 2기 확정신고 · 간이과세자 연간 신고' }
  ];

  /* ---------- 유틸 ---------- */

  function fmt(n) {
    var num = Math.round(Number(n) || 0);
    var neg = num < 0;
    var s = String(Math.abs(num)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }

  function won(n) { return fmt(n) + '원'; }

  function pct(r) {
    var p = Math.round((Number(r) || 0) * 1000) / 10;
    return String(p).replace(/\.0$/, '') + '%';
  }

  function toNumber(v) {
    if (typeof v === 'number') { return isFinite(v) && v > 0 ? v : 0; }
    if (v === null || v === undefined) { return 0; }
    var n = Number(String(v).replace(/[^0-9.]/g, ''));
    return isFinite(n) && n > 0 ? n : 0;
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---------- 순수 계산 함수 ---------- */

  function calcGeneral(input) {
    var i = input || {};
    var sales = toNumber(i.sales);
    var purchase = toNumber(i.purchase);
    var card = toNumber(i.card);
    var cardUsed = toNumber(i.cardUsed);
    var prepaid = toNumber(i.prepaid);

    var outputTax = Math.round(sales * VAT_RATE);
    var inputTax = Math.round(purchase * VAT_RATE);
    var baseTax = outputTax - inputTax;

    var remainingLimit = Math.max(0, CARD_ANNUAL_LIMIT - cardUsed);
    var rawCardCredit = Math.round(card * CARD_RATE);

    var cardCredit = 0;
    var creditNote = 'none';
    if (baseTax > 0 && rawCardCredit > 0) {
      cardCredit = Math.min(rawCardCredit, remainingLimit, baseTax);
      if (cardCredit < rawCardCredit) {
        creditNote = (remainingLimit <= baseTax) ? 'limit' : 'cap';
      }
    }

    var afterCredit = baseTax - cardCredit;
    var finalAmount = afterCredit - prepaid;

    return {
      sales: sales, purchase: purchase, card: card, cardUsed: cardUsed, prepaid: prepaid,
      outputTax: outputTax, inputTax: inputTax, baseTax: baseTax,
      remainingLimit: remainingLimit, rawCardCredit: rawCardCredit,
      cardCredit: cardCredit, creditNote: creditNote,
      afterCredit: afterCredit, final: finalAmount,
      isRefund: finalAmount < 0,
      isEmpty: sales === 0 && purchase === 0 && card === 0 && prepaid === 0
    };
  }

  function calcSimplified(input) {
    var i = input || {};
    var revenue = toNumber(i.revenue);
    var rate = toNumber(i.rate);
    var purchase = toNumber(i.purchase);
    var card = toNumber(i.card);
    var prepaid = toNumber(i.prepaid);

    var taxBeforeCredit = Math.round(revenue * rate * VAT_RATE);
    var purchaseCreditRaw = Math.round(purchase * SIMPLE_PURCHASE_RATE);
    var cardCreditRaw = Math.round(card * CARD_RATE);
    var cardCreditCapped = Math.min(cardCreditRaw, CARD_ANNUAL_LIMIT);
    var totalCreditRaw = purchaseCreditRaw + cardCreditCapped;
    var totalCredit = Math.min(totalCreditRaw, taxBeforeCredit);
    var creditLimited = totalCredit < totalCreditRaw;
    var taxAfterCredit = taxBeforeCredit - totalCredit;
    var exempt = revenue > 0 && revenue < SIMPLE_EXEMPT;
    var payableBeforePrepaid = exempt ? 0 : taxAfterCredit;
    var finalAmount = exempt ? 0 : Math.max(0, payableBeforePrepaid - prepaid);

    return {
      revenue: revenue, rate: rate, effectiveRate: rate * VAT_RATE,
      purchase: purchase, card: card, prepaid: prepaid,
      taxBeforeCredit: taxBeforeCredit,
      purchaseCreditRaw: purchaseCreditRaw,
      cardCreditRaw: cardCreditRaw, cardCreditCapped: cardCreditCapped,
      totalCreditRaw: totalCreditRaw, totalCredit: totalCredit, creditLimited: creditLimited,
      taxAfterCredit: taxAfterCredit, exempt: exempt,
      payableBeforePrepaid: payableBeforePrepaid, final: finalAmount,
      isEmpty: revenue === 0 && purchase === 0 && card === 0
    };
  }

  function diagnose(input) {
    var i = input || {};
    var supply = toNumber(i.supply);
    var kind = i.kind === 'special' ? 'special' : 'general';
    var excluded = (i.excluded === true || i.excluded === 'yes');
    var threshold = kind === 'special' ? SIMPLE_SPECIAL_THRESHOLD : SIMPLE_THRESHOLD;
    var empty = supply === 0;

    var status;
    if (excluded) { status = 'general'; }
    else if (supply < threshold) { status = 'simple'; }
    else { status = 'general'; }

    var exempt = (status === 'simple') && (supply < SIMPLE_EXEMPT);

    return {
      empty: empty, supply: supply, kind: kind, excluded: excluded, threshold: threshold,
      status: status, exempt: exempt,
      diff: Math.abs(threshold - supply)
    };
  }

  /* ---------- 날짜 ---------- */

  function dateToUTC(dateStr) {
    var p = String(dateStr).split('-').map(Number);
    return Date.UTC(p[0], p[1] - 1, p[2]);
  }

  function daysBetween(fromStr, toStr) {
    return Math.round((dateToUTC(toStr) - dateToUTC(fromStr)) / 86400000);
  }

  function kstTodayString(now) {
    var d = now instanceof Date ? now : new Date();
    var t = new Date(d.getTime() + 9 * 3600 * 1000);
    var y = t.getUTCFullYear();
    var m = String(t.getUTCMonth() + 1).padStart(2, '0');
    var day = String(t.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function getNextDeadline(todayStr) {
    for (var k = 0; k < DEADLINES.length; k++) {
      var d = DEADLINES[k];
      var diff = daysBetween(todayStr, d.date);
      if (diff >= 0) { return { date: d.date, label: d.label, days: diff }; }
    }
    return null;
  }

  var API = {
    VAT_RATE: VAT_RATE,
    CARD_RATE: CARD_RATE,
    CARD_ANNUAL_LIMIT: CARD_ANNUAL_LIMIT,
    SIMPLE_PURCHASE_RATE: SIMPLE_PURCHASE_RATE,
    SIMPLE_THRESHOLD: SIMPLE_THRESHOLD,
    SIMPLE_SPECIAL_THRESHOLD: SIMPLE_SPECIAL_THRESHOLD,
    SIMPLE_EXEMPT: SIMPLE_EXEMPT,
    DEADLINES: DEADLINES,
    fmt: fmt, won: won, pct: pct, toNumber: toNumber,
    calcGeneral: calcGeneral, calcSimplified: calcSimplified, diagnose: diagnose,
    daysBetween: daysBetween, kstTodayString: kstTodayString, getNextDeadline: getNextDeadline
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = API; }
  if (root) { root.HYJCalc = API; }

  /* ============================================================
     브라우저 UI (document 가 없는 테스트 환경에서는 건너뜀)
     ============================================================ */
  if (typeof document === 'undefined') { return; }

  var STORAGE_KEY = 'hyjstudio.vatcalc.v1';

  function $(id) { return document.getElementById(id); }

  function readMoney(id) {
    var el = $(id);
    return el ? toNumber(el.value) : 0;
  }

  function setMoney(id, n) {
    var el = $(id);
    if (el) { el.value = n ? fmt(n) : ''; }
  }

  function cleanDigits(el) {
    var digits = String(el.value || '').replace(/\D/g, '').slice(0, 12);
    var formatted = digits ? fmt(Number(digits)) : '';
    if (el.value !== formatted) { el.value = formatted; }
    return digits;
  }

  /* ---------- 결과 렌더링: 일반과세자 ---------- */

  function renderGeneral() {
    var r = calcGeneral({
      sales: readMoney('g-sales'),
      purchase: readMoney('g-purchase'),
      card: readMoney('g-card'),
      cardUsed: readMoney('g-card-used'),
      prepaid: readMoney('g-prepaid')
    });
    var box = $('g-result');
    if (!box) { return r; }

    var label = r.isRefund ? '예상 환급세액' : '예상 납부 부가세';
    var badgeClass = r.isRefund ? 'result-badge is-green' : 'result-badge';
    var amountClass = r.isRefund ? 'result-amount is-refund' : 'result-amount';
    var sub;
    if (r.isEmpty) { sub = '매출 공급가액을 입력하면 예상 납부세액이 계산됩니다.'; }
    else if (r.isRefund) { sub = '매입세액이 매출세액보다 크거나, 예정고지 납부액이 예상세액을 넘는 경우입니다.'; }
    else { sub = '참고용 간이 계산값 · 실제 신고세액은 증빙과 가산세 등에 따라 달라집니다.'; }

    var html = '';
    html += '<span class="' + badgeClass + '">일반과세자</span>';
    html += '<p class="result-label">' + label + '</p>';
    html += '<p class="' + amountClass + '">' + won(Math.abs(r.final)) + '</p>';
    html += '<p class="result-sub">' + sub + '</p>';

    html += '<ul class="breakdown">';
    html += row('매출세액', '과세 매출 공급가액 × 10%', r.outputTax, 'plus');
    html += row('매입세액', '매입 공급가액 × 10%', -r.inputTax, 'minus');
    html += row('차감 전 납부세액', '매출세액 − 매입세액', r.baseTax, r.baseTax < 0 ? 'minus' : '');
    html += row('신용카드 등 발행세액공제',
      '계산액 ' + won(r.rawCardCredit) + ' · 잔여 연 한도 ' + won(r.remainingLimit),
      -r.cardCredit, 'minus');
    if (r.prepaid > 0) { html += row('예정고지 기납부세액', '10월 예정고지 납부액', -r.prepaid, 'minus'); }
    html += '<li class="total"><span class="k">' + (r.isRefund ? '최종 예상 환급세액' : '최종 예상 납부세액') + '</span><span class="v">' + won(Math.abs(r.final)) + '</span></li>';
    html += '</ul>';

    if (r.creditNote === 'limit') {
      html += '<div class="callout is-amber"><strong>카드 세액공제 연간 한도 적용</strong> — 계산액 ' + won(r.rawCardCredit) + ' 중 잔여 한도 ' + won(r.remainingLimit) + '까지만 반영했습니다. 남은 공제 못 한 금액은 이월되지 않습니다.</div>';
    } else if (r.creditNote === 'cap') {
      html += '<div class="callout is-amber"><strong>납부세액 한도 적용</strong> — 카드 세액공제는 차감 전 납부세액을 한도로 적용되어 ' + won(r.cardCredit) + '만 반영했습니다. 초과분은 환급되지 않습니다.</div>';
    }
    if (r.isRefund) {
      html += '<div class="callout is-green"><strong>환급 예상</strong> — 환급세액은 신고 후 정산됩니다. 매입세금계산서·신용카드 매입전표 등 증빙을 확인하세요.</div>';
    }
    html += '<div class="callout">입력값은 이 브라우저에만 저장되며 서버로 전송되지 않습니다. 접대비·비영업용 승용차 등 불공제 매입은 빼고 입력하세요.</div>';

    box.innerHTML = html;
    return r;
  }

  function row(k, small, value, cls) {
    var sign = '';
    var val = value;
    if (cls === 'minus') {
      sign = value < 0 ? '− ' : '';
      val = Math.abs(value);
    } else if (cls === 'plus') {
      val = Math.abs(value);
    }
    var vClass = 'v' + (cls ? ' ' + cls : '');
    return '<li><span class="k">' + esc(k) + (small ? '<small>' + esc(small) + '</small>' : '') +
      '</span><span class="' + vClass + '">' + sign + won(val) + '</span></li>';
  }

  /* ---------- 결과 렌더링: 간이과세자 ---------- */

  function renderSimple() {
    var ind = $('s-industry');
    var rate = ind ? Number(ind.value) : 0.15;
    var r = calcSimplified({
      revenue: readMoney('s-revenue'),
      rate: rate,
      purchase: readMoney('s-purchase'),
      card: readMoney('s-card'),
      prepaid: readMoney('s-prepaid')
    });
    var box = $('s-result');
    if (!box) { return r; }

    var badgeClass = 'result-badge';
    var badgeText = '간이과세자';
    if (r.exempt) { badgeClass = 'result-badge is-green'; badgeText = '간이과세자 · 납부의무 면제'; }
    var sub;
    if (r.isEmpty) { sub = '연 공급대가(부가세 포함)를 입력하면 예상 납부세액이 계산됩니다.'; }
    else if (r.exempt) { sub = '연 공급대가 4,800만 원 미만으로 납부의무가 면제됩니다.'; }
    else { sub = '참고용 간이 계산값 · 실제 신고세액은 증빙과 가산세 등에 따라 달라집니다.'; }

    var html = '';
    html += '<span class="' + badgeClass + '">' + badgeText + '</span>';
    html += '<p class="result-label">예상 납부 부가세</p>';
    html += '<p class="result-amount">' + won(r.final) + '</p>';
    html += '<p class="result-sub">' + sub + '</p>';

    html += '<ul class="breakdown">';
    html += row('과세표준 (연 공급대가)', '부가세 포함 매출', r.revenue, '');
    html += row('매출세액',
      '공급대가 × 부가가치율 ' + pct(r.rate) + ' × 10% · 실효세율 ' + pct(r.effectiveRate),
      r.taxBeforeCredit, 'plus');
    html += row('매입 공제 (0.5%)', '매입 공급대가 ' + won(r.purchase) + ' × 0.5%', -r.purchaseCreditRaw, 'minus');
    html += row('카드 등 발행세액공제', '결제금액 × 1.3% · 계산액 ' + won(r.cardCreditRaw) + ' (연 1,000만 원 한도)',
      -r.cardCreditCapped, 'minus');
    html += row('공제 합계 (납부세액 한도)', r.creditLimited ? '공제 초과분은 환급되지 않습니다' : '납부세액 내 공제', -r.totalCredit, 'minus');
    if (r.prepaid > 0 && !r.exempt) { html += row('7월 예정부과 기납부세액', '', -r.prepaid, 'minus'); }
    html += '<li class="total"><span class="k">' + (r.exempt ? '최종 납부세액 (면제)' : '최종 예상 납부세액') +
      '</span><span class="v">' + won(r.final) + '</span></li>';
    html += '</ul>';

    if (r.exempt) {
      html += '<div class="callout is-green"><strong>납부의무 면제</strong> — 해당 연도 공급대가가 4,800만 원 미만이면 간이과세자의 납부의무가 면제됩니다(부가가치세법 제69조). 일반과세자에서 간이과세자로 전환될 때의 재고납부세액 등은 별도입니다.</div>';
    } else if (r.revenue >= SIMPLE_EXEMPT && r.taxAfterCredit === 0 && r.taxBeforeCredit > 0) {
      html += '<div class="callout is-amber"><strong>공제로 납부세액 0원</strong> — 공제액이 매출세액을 넘어도 초과분은 환급되지 않습니다(법 제63조 제6항).</div>';
    }
    if (r.creditLimited && r.taxBeforeCredit > 0 && !r.exempt) {
      html += '<div class="callout is-amber"><strong>공제 한도 적용</strong> — 공제 가능액 ' + won(r.totalCreditRaw) + ' 중 매출세액 한도 ' + won(r.totalCredit) + '만 반영했습니다.</div>';
    }
    html += '<div class="callout">간이과세자는 사업과 무관한 지출·기업업무추진비·비영업용 승용차 등 불공제 매입이 공제되지 않습니다. 매입처별 세금계산서합계표 등 제출 요건도 확인하세요.</div>';

    box.innerHTML = html;
    return r;
  }

  /* ---------- 결과 렌더링: 과세유형 진단 ---------- */

  function renderDiagnose() {
    var kindEl = $('d-kind');
    var exclEl = $('d-excluded');
    var r = diagnose({
      supply: readMoney('d-supply'),
      kind: kindEl ? kindEl.value : 'general',
      excluded: exclEl ? exclEl.value : 'no'
    });
    var box = $('d-result');
    if (!box) { return r; }

    var html = '';
    if (r.empty) {
      html += '<span class="result-badge">과세유형 자가진단</span>';
      html += '<p class="result-label">진단 결과</p>';
      html += '<p class="result-amount" style="font-size:1.7rem;">금액을 입력하세요</p>';
      html += '<p class="result-sub">직전 연도 공급대가를 입력하면 간이과세·일반과세 해당 여부를 바로 알려 드립니다.</p>';
      html += '<div class="callout">여기서는 매출 규모 기준만 확인합니다. 배제 업종·지역, 복식부기 의무 등 국세청 기준은 관할 세무서나 홈택스에서 최종 확인하세요.</div>';
      box.innerHTML = html;
      return r;
    }

    if (r.status === 'simple') {
      html += '<span class="result-badge is-green">간이과세 대상 (예상)</span>';
      html += '<p class="result-label">진단 결과</p>';
      html += '<p class="result-amount" style="font-size:1.7rem;">간이과세자 해당</p>';
      html += '<p class="result-sub">직전 연도 공급대가가 기준 ' + won(r.threshold) + ' 미만입니다.</p>';
      html += '<ul class="breakdown">';
      html += row('적용 기준', r.kind === 'special' ? '부동산임대업 · 과세유흥장소' : '일반 업종', r.threshold, '');
      html += row('입력한 직전 연도 공급대가', '', r.supply, '');
      html += row('기준까지 여유', '', r.threshold - r.supply, '');
      html += '</ul>';
      if (r.exempt) {
        html += '<div class="callout is-green"><strong>납부의무 면제 가능</strong> — 공급대가가 4,800만 원 미만이면 해당 연도의 납부의무도 면제됩니다. 이 면제는 그해 매출을 기준으로 판단합니다.</div>';
      }
      html += '<div class="callout">간이과세 여부는 한 해(1~12월) 공급대가로 판단해 다음 해 7월 1일부터 그다음 해 6월 30일까지 적용됩니다(부가가치세법 제62조).</div>';
    } else {
      html += '<span class="result-badge">일반과세자</span>';
      html += '<p class="result-label">진단 결과</p>';
      html += '<p class="result-amount" style="font-size:1.7rem;">일반과세자 해당</p>';
      if (r.excluded) {
        html += '<p class="result-sub">매출 규모와 관계없이 간이과세 배제 사유에 해당합니다.</p>';
      } else {
        html += '<p class="result-sub">직전 연도 공급대가가 기준 ' + won(r.threshold) + ' 이상입니다.</p>';
      }
      html += '<ul class="breakdown">';
      html += row('적용 기준', r.kind === 'special' ? '부동산임대업 · 과세유흥장소' : '일반 업종', r.threshold, '');
      html += row('입력한 직전 연도 공급대가', '', r.supply, '');
      if (!r.excluded) { html += row('기준 초과', '', r.supply - r.threshold, 'plus'); }
      html += '</ul>';
      if (!r.excluded) {
        html += '<div class="callout">기준을 넘은 해의 다음 해 7월 1일부터 일반과세자로 전환됩니다. 매출이 줄어 기준 아래가 되면 그다음 해 7월 1일에 간이과세자로 자동 전환될 수 있습니다.</div>';
      }
    }

    if (r.kind === 'general') {
      html += '<div class="callout is-amber"><strong>참고</strong> — 부동산임대업·과세유흥장소는 간이과세 기준이 4,800만 원 미만으로 다릅니다. 위에서 업종 구분을 바꿔 다시 확인해 보세요.</div>';
    }
    html += '<div class="callout is-amber"><strong>심사 중인 개정안</strong> — 간이과세 기준을 2억 원으로 올리는 부가가치세법 개정안이 2026년 10월 21일 발의되어 국회 심사 중입니다. 아직 확정되지 않았으니 현행 기준(1억 400만 원)으로 판단하세요.</div>';
    html += '<div class="callout">신규 사업자는 개업일부터 연말까지의 공급대가를 12개월로 환산해 1억 400만 원 미만으로 예상되면 간이과세를 선택할 수 있습니다. 최종 판단은 관할 세무서·홈택스에서 확인하세요.</div>';

    box.innerHTML = html;
    return r;
  }

  /* ---------- 복사용 텍스트 ---------- */

  function generalCopyText(r) {
    var lines = [];
    lines.push('[HYJ Studio] 일반과세자 부가세 계산 결과 (참고용)');
    lines.push('- 과세 매출 공급가액: ' + won(r.sales) + ' → 매출세액 ' + won(r.outputTax));
    lines.push('- 매입 공급가액: ' + won(r.purchase) + ' → 매입세액 ' + won(r.inputTax));
    lines.push('- 차감 전 납부세액: ' + won(r.baseTax));
    lines.push('- 신용카드 등 발행세액공제: −' + won(r.cardCredit) + ' (계산액 ' + won(r.rawCardCredit) + ', 잔여 한도 ' + won(r.remainingLimit) + ')');
    if (r.prepaid > 0) { lines.push('- 예정고지 기납부세액: −' + won(r.prepaid)); }
    lines.push('=> ' + (r.isRefund ? '예상 환급세액: ' : '예상 납부세액: ') + won(Math.abs(r.final)));
    lines.push('※ 기준일 2026-12-18 · 실제 신고세액은 홈택스·세무대리인 확인 필요');
    return lines.join('\n');
  }

  function simpleCopyText(r) {
    var lines = [];
    lines.push('[HYJ Studio] 간이과세자 부가세 계산 결과 (참고용)');
    lines.push('- 연 공급대가: ' + won(r.revenue) + ' (업종 부가가치율 ' + pct(r.rate) + ', 실효세율 ' + pct(r.effectiveRate) + ')');
    lines.push('- 매출세액: ' + won(r.taxBeforeCredit));
    lines.push('- 매입 공제(0.5%): −' + won(r.purchaseCreditRaw));
    lines.push('- 카드 등 발행세액공제: −' + won(r.cardCreditCapped) + ' (계산액 ' + won(r.cardCreditRaw) + ', 연 1,000만 원 한도)');
    lines.push('- 공제 합계(한도 적용): −' + won(r.totalCredit));
    if (r.prepaid > 0 && !r.exempt) { lines.push('- 7월 예정부과 기납부세액: −' + won(r.prepaid)); }
    if (r.exempt) { lines.push('=> 납부의무 면제 (공급대가 4,800만 원 미만): 0원'); }
    else { lines.push('=> 예상 납부세액: ' + won(r.final)); }
    lines.push('※ 기준일 2026-12-18 · 실제 신고세액은 홈택스·세무대리인 확인 필요');
    return lines.join('\n');
  }

  /* ---------- 상태 저장 ---------- */

  function saveState(activeTab) {
    try {
      var state = {
        tab: activeTab,
        g: {
          sales: $('g-sales') ? $('g-sales').value : '',
          purchase: $('g-purchase') ? $('g-purchase').value : '',
          card: $('g-card') ? $('g-card').value : '',
          cardUsed: $('g-card-used') ? $('g-card-used').value : '',
          prepaid: $('g-prepaid') ? $('g-prepaid').value : ''
        },
        s: {
          revenue: $('s-revenue') ? $('s-revenue').value : '',
          industry: $('s-industry') ? $('s-industry').value : '0.15',
          purchase: $('s-purchase') ? $('s-purchase').value : '',
          card: $('s-card') ? $('s-card').value : '',
          prepaid: $('s-prepaid') ? $('s-prepaid').value : ''
        },
        d: {
          supply: $('d-supply') ? $('d-supply').value : '',
          kind: $('d-kind') ? $('d-kind').value : 'general',
          excluded: $('d-excluded') ? $('d-excluded').value : 'no'
        }
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) { /* 저장 불가 환경은 무시 */ }
  }

  function restoreState() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) { return null; }
      return JSON.parse(raw);
    } catch (err) { return null; }
  }

  /* ---------- 탭 · 이벤트 ---------- */

  var currentTab = 'general';

  function activateTab(name, focus) {
    var tabs = document.querySelectorAll('.tab-btn');
    var panels = document.querySelectorAll('.calc-panel');
    var found = false;
    for (var i = 0; i < tabs.length; i++) {
      var isOn = tabs[i].getAttribute('data-tab') === name;
      tabs[i].setAttribute('aria-selected', isOn ? 'true' : 'false');
      if (isOn) { found = true; if (focus) { tabs[i].focus(); } }
    }
    if (!found) { name = 'general'; }
    for (var j = 0; j < panels.length; j++) {
      var on = panels[j].id === ('panel-' + name);
      if (on) { panels[j].classList.add('is-active'); panels[j].removeAttribute('hidden'); }
      else { panels[j].classList.remove('is-active'); panels[j].setAttribute('hidden', ''); }
    }
    currentTab = name;
  }

  function updateAll() {
    renderGeneral();
    renderSimple();
    renderDiagnose();
    saveState(currentTab);
  }

  function setStamp(id) {
    var el = $(id);
    if (!el) { return; }
    try {
      var now = new Date();
      var s = now.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
      el.textContent = s;
    } catch (err) {
      el.textContent = kstTodayString();
    }
    if (!el.textContent) { el.textContent = kstTodayString(); }
  }

  function copyText(text, btn) {
    function done(ok) {
      if (!btn) { return; }
      var old = btn.getAttribute('data-label') || btn.textContent;
      btn.setAttribute('data-label', old);
      btn.textContent = ok ? '복사됨 ✓' : '복사 실패';
      setTimeout(function () { btn.textContent = old; }, 1600);
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(); });
      } else { fallback(); }
    } catch (err) { fallback(); }

    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        done(ok);
      } catch (err2) { done(false); }
    }
  }

  function clearPanel(ids) {
    for (var i = 0; i < ids.length; i++) { var el = $(ids[i]); if (el) { el.value = ''; } }
  }

  function initDeadlines() {
    var today = kstTodayString();
    var next = getNextDeadline(today);
    var badge = $('dday-badge');
    if (badge) {
      if (next) {
        badge.textContent = next.days === 0 ? 'D-DAY' : 'D-' + next.days;
        badge.setAttribute('aria-label', next.label + '까지 ' + next.days + '일 남음');
      } else {
        badge.textContent = '일정 확인';
      }
    }
    var rows = document.querySelectorAll('#deadline-table tr[data-deadline]');
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.remove('is-next');
      if (next && rows[i].getAttribute('data-deadline') === next.date) { rows[i].classList.add('is-next'); }
    }
  }

  function init() {
    // 탭
    var tabs = document.querySelectorAll('.tab-btn');
    for (var i = 0; i < tabs.length; i++) {
      (function (btn, idx) {
        btn.addEventListener('click', function () {
          activateTab(btn.getAttribute('data-tab'), false);
          saveState(currentTab);
        });
        btn.addEventListener('keydown', function (ev) {
          if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') { return; }
          ev.preventDefault();
          var dir = ev.key === 'ArrowRight' ? 1 : -1;
          var nextBtn = tabs[(idx + dir + tabs.length) % tabs.length];
          activateTab(nextBtn.getAttribute('data-tab'), true);
          saveState(currentTab);
        });
      })(tabs[i], i);
    }

    // 금액 입력: 숫자만, 콤마 표시
    var moneyInputs = document.querySelectorAll('input.money');
    for (var m = 0; m < moneyInputs.length; m++) {
      moneyInputs[m].addEventListener('input', function (ev) {
        cleanDigits(ev.target);
        updateAll();
      });
    }
    var otherInputs = ['s-industry', 'd-kind', 'd-excluded'];
    for (var o = 0; o < otherInputs.length; o++) {
      var el = $(otherInputs[o]);
      if (el) { el.addEventListener('change', updateAll); }
    }

    // 예시값
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.getAttribute) { return; }
      var preset = t.getAttribute('data-preset');
      if (preset === 'general-example') {
        setMoney('g-sales', 50000000);
        setMoney('g-purchase', 30000000);
        setMoney('g-card', 20000000);
        setMoney('g-card-used', 0);
        setMoney('g-prepaid', 0);
        updateAll();
      } else if (preset === 'simple-example') {
        setMoney('s-revenue', 60000000);
        setMoney('s-purchase', 22000000);
        setMoney('s-card', 30000000);
        setMoney('s-prepaid', 0);
        var ind = $('s-industry');
        if (ind) { ind.value = '0.15'; }
        updateAll();
      }
    });

    // 인쇄 · PDF
    var gp = $('g-print');
    if (gp) { gp.addEventListener('click', function () { setStamp('g-stamp'); window.print(); }); }
    var sp = $('s-print');
    if (sp) { sp.addEventListener('click', function () { setStamp('s-stamp'); window.print(); }); }

    // 복사
    var gc = $('g-copy');
    if (gc) { gc.addEventListener('click', function () { copyText(generalCopyText(renderGeneral()), gc); }); }
    var sc = $('s-copy');
    if (sc) { sc.addEventListener('click', function () { copyText(simpleCopyText(renderSimple()), sc); }); }

    // 초기화
    var gr = $('g-reset');
    if (gr) { gr.addEventListener('click', function () {
      clearPanel(['g-sales', 'g-purchase', 'g-card', 'g-card-used', 'g-prepaid']); updateAll();
    }); }
    var sr = $('s-reset');
    if (sr) { sr.addEventListener('click', function () {
      clearPanel(['s-revenue', 's-purchase', 's-card', 's-prepaid']);
      var ind = $('s-industry'); if (ind) { ind.value = '0.15'; }
      updateAll();
    }); }
    var dr = $('d-reset');
    if (dr) { dr.addEventListener('click', function () {
      clearPanel(['d-supply']);
      var ke = $('d-kind'); if (ke) { ke.value = 'general'; }
      var ee = $('d-excluded'); if (ee) { ee.value = 'no'; }
      updateAll();
    }); }

    // 저장값 복원
    var saved = restoreState();
    if (saved) {
      if (saved.g) {
        setMoneyFromString('g-sales', saved.g.sales);
        setMoneyFromString('g-purchase', saved.g.purchase);
        setMoneyFromString('g-card', saved.g.card);
        setMoneyFromString('g-card-used', saved.g.cardUsed);
        setMoneyFromString('g-prepaid', saved.g.prepaid);
      }
      if (saved.s) {
        setMoneyFromString('s-revenue', saved.s.revenue);
        setMoneyFromString('s-purchase', saved.s.purchase);
        setMoneyFromString('s-card', saved.s.card);
        setMoneyFromString('s-prepaid', saved.s.prepaid);
        var ind2 = $('s-industry');
        if (ind2 && saved.s.industry) { ind2.value = saved.s.industry; }
      }
      if (saved.d) {
        setMoneyFromString('d-supply', saved.d.supply);
        var ke2 = $('d-kind'); if (ke2 && saved.d.kind) { ke2.value = saved.d.kind; }
        var ee2 = $('d-excluded'); if (ee2 && saved.d.excluded) { ee2.value = saved.d.excluded; }
      }
      activateTab(saved.tab || 'general', false);
    }

    initDeadlines();
    renderGeneral();
    renderSimple();
    renderDiagnose();
  }

  function setMoneyFromString(id, val) {
    var el = $(id);
    if (!el) { return; }
    var digits = String(val || '').replace(/\D/g, '').slice(0, 12);
    el.value = digits ? fmt(Number(digits)) : '';
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})(typeof globalThis !== 'undefined' ? globalThis : this);
