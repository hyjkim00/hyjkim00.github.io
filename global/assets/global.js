/* HYJ Studio Global — /global/ shared script
   - Theme toggle (light / dark)
   - Global VAT / GST / Sales Tax calculator
   - Creator & Seller Profit / Fee calculator
   - Free Freelancer Invoice Generator (live preview + print)
   Pure calculation functions are exposed on window.HYJGlobal for testing. */
(function (root) {
  'use strict';

  /* ============================================================
     Shared helpers
     ============================================================ */

  function toNumber(v) {
    if (typeof v === 'number') { return isFinite(v) && v > 0 ? v : 0; }
    if (v === null || v === undefined) { return 0; }
    var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    if (!isFinite(n) || n < 0) { return 0; }
    return n;
  }

  function clampPct(v) {
    var n = toNumber(v);
    if (n > 100) { return 100; }
    return n;
  }

  function roundTo(n, decimals) {
    var f = Math.pow(10, decimals);
    return Math.round((n + Number.EPSILON) * f) / f;
  }

  function decimalsFor(currency) {
    return (currency === 'JPY' || currency === 'KRW') ? 0 : 2;
  }

  var FALLBACK_SYMBOLS = { USD: '$', GBP: '£', EUR: '€', AUD: 'A$', CAD: 'C$', SGD: 'S$', JPY: '¥', KRW: '₩', AED: 'AED ', CHF: 'CHF ', INR: '₹' };

  function money(n, currency) {
    var code = currency || 'USD';
    var d = decimalsFor(code);
    var num = Number(n) || 0;
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency', currency: code,
        minimumFractionDigits: d, maximumFractionDigits: d
      }).format(num);
    } catch (err) {
      var neg = num < 0;
      var fixed = Math.abs(num).toFixed(d);
      var parts = fixed.split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      var sym = FALLBACK_SYMBOLS[code] || (code + ' ');
      return (neg ? '-' : '') + sym + parts.join('.');
    }
  }

  function pctLabel(r) {
    var p = Math.round((Number(r) || 0) * 100) / 100;
    return String(p) + '%';
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ============================================================
     VAT / GST / Sales tax — pure functions
     ============================================================ */

  function addTax(amount, ratePct, decimals) {
    var d = (decimals === 0) ? 0 : 2;
    var net = roundTo(toNumber(amount), d);
    var rate = clampPct(ratePct);
    var tax = roundTo(net * rate / 100, d);
    var gross = roundTo(net + tax, d);
    return { mode: 'add', amount: net, net: net, tax: tax, gross: gross, rate: rate };
  }

  function removeTax(amount, ratePct, decimals) {
    var d = (decimals === 0) ? 0 : 2;
    var gross = roundTo(toNumber(amount), d);
    var rate = clampPct(ratePct);
    var net = roundTo(gross / (1 + rate / 100), d);
    var tax = roundTo(gross - net, d);
    return { mode: 'remove', amount: gross, net: net, tax: tax, gross: gross, rate: rate };
  }

  var VAT_PRESETS = [
    { id: 'custom', name: 'Custom rate (enter below)', rate: null, currency: 'USD' },
    { id: 'uk', name: 'United Kingdom — VAT 20%', rate: 20, currency: 'GBP' },
    { id: 'de', name: 'Germany — VAT 19%', rate: 19, currency: 'EUR' },
    { id: 'fr', name: 'France — VAT 20%', rate: 20, currency: 'EUR' },
    { id: 'es', name: 'Spain — VAT 21%', rate: 21, currency: 'EUR' },
    { id: 'it', name: 'Italy — VAT 22%', rate: 22, currency: 'EUR' },
    { id: 'au', name: 'Australia — GST 10%', rate: 10, currency: 'AUD' },
    { id: 'ca-gst', name: 'Canada — GST 5%', rate: 5, currency: 'CAD' },
    { id: 'ca-hst', name: 'Canada (Ontario) — HST 13%', rate: 13, currency: 'CAD' },
    { id: 'sg', name: 'Singapore — GST 9%', rate: 9, currency: 'SGD' },
    { id: 'jp', name: 'Japan — Consumption Tax 10%', rate: 10, currency: 'JPY' },
    { id: 'kr', name: 'South Korea — VAT 10%', rate: 10, currency: 'KRW' },
    { id: 'ae', name: 'United Arab Emirates — VAT 5%', rate: 5, currency: 'AED' },
    { id: 'ch', name: 'Switzerland — VAT 8.1%', rate: 8.1, currency: 'CHF' },
    { id: 'in', name: 'India — GST 18% (common services rate)', rate: 18, currency: 'INR' },
    { id: 'us', name: 'United States — Custom sales tax (enter your rate)', rate: null, currency: 'USD' }
  ];

  var CURRENCIES = ['USD', 'GBP', 'EUR', 'AUD', 'CAD', 'SGD', 'JPY', 'KRW', 'AED', 'CHF', 'INR'];

  /* ============================================================
     Margin / profit — pure functions
     ============================================================ */

  function effectiveTaxRate(taxPct, taxIncluded) {
    var r = clampPct(taxPct);
    if (!taxIncluded) { return 0; }
    return r / (100 + r); // VAT portion inside a tax-inclusive price
  }

  function calcMargin(input) {
    var i = input || {};
    var price = toNumber(i.price);
    var feePct = clampPct(i.feePct);
    var feeFixed = toNumber(i.feeFixed);
    var taxPct = clampPct(i.taxPct);
    var taxIncluded = i.taxIncluded !== false && i.taxIncluded !== 'false' && i.taxIncluded !== 'no';
    var cost = toNumber(i.cost);

    var fee = price > 0 ? roundTo(price * feePct / 100 + feeFixed, 2) : 0;
    var taxRate = effectiveTaxRate(taxPct, taxIncluded);
    var tax = roundTo(price * taxRate, 2);
    var netRevenue = roundTo(price - fee - tax, 2);
    var profit = roundTo(netRevenue - cost, 2);
    var marginPct = price > 0 ? (profit / price) * 100 : 0;

    var denom = 1 - feePct / 100 - taxRate;
    var breakEven = null;
    if (denom > 0) {
      breakEven = roundTo((feeFixed + cost) / denom, 2);
    }

    return {
      price: price, feePct: feePct, feeFixed: feeFixed, fee: fee,
      taxPct: taxPct, taxIncluded: taxIncluded, taxRate: taxRate, tax: tax,
      cost: cost, netRevenue: netRevenue, profit: profit, marginPct: marginPct,
      breakEven: breakEven, feasible: denom > 0, denom: denom,
      isEmpty: price === 0 && cost === 0
    };
  }

  function recommendPrice(input) {
    var i = input || {};
    var target = toNumber(i.targetNet);
    var feePct = clampPct(i.feePct);
    var feeFixed = toNumber(i.feeFixed);
    var taxPct = clampPct(i.taxPct);
    var taxIncluded = i.taxIncluded !== false && i.taxIncluded !== 'false' && i.taxIncluded !== 'no';
    var cost = toNumber(i.cost);
    var d = (i.decimals === 0) ? 0 : 2;

    var taxRate = effectiveTaxRate(taxPct, taxIncluded);
    var denom = 1 - feePct / 100 - taxRate;
    if (denom <= 0) { return null; }
    var raw = (target + feeFixed + cost) / denom;
    var f = Math.pow(10, d);
    var price = Math.ceil(raw * f - 1e-9) / f;
    return {
      price: price, targetNet: target, feePct: feePct, feeFixed: feeFixed,
      taxRate: taxRate, cost: cost, feasible: true
    };
  }

  var PLATFORM_PRESETS = [
    { id: 'gumroad', name: 'Gumroad — 10% + $0.50 + card processing 2.9% + $0.30', feePct: 12.9, feeFixed: 0.80,
      note: 'Gumroad direct sale (your profile or own link): 10% + $0.50 platform fee plus card processing of 2.9% + $0.30 — a combined 12.9% + $0.80 on a typical US card (Gumroad pricing page and help center, checked December 2026). Discover marketplace sales are a flat 30% including processing.' },
    { id: 'stripe', name: 'Stripe — 2.9% + $0.30', feePct: 2.9, feeFixed: 0.30,
      note: 'Typical US card rate for Stripe. International cards add ~1.5% and currency conversion adds ~1% — raise the fee if needed.' },
    { id: 'paypal', name: 'PayPal — 3.49% + $0.49', feePct: 3.49, feeFixed: 0.49,
      note: 'Typical US commercial rate for PayPal goods & services. Fees vary by country.' },
    { id: 'lemonsqueezy', name: 'Lemon Squeezy — 5% + $0.50', feePct: 5, feeFixed: 0.50,
      note: 'Lemon Squeezy is merchant of record: it handles sales tax/VAT for you, so you can leave tax set-aside at 0% here.' },
    { id: 'payhip', name: 'Payhip — 5% fee', feePct: 5, feeFixed: 0,
      note: 'Payhip Free plan takes 5% per sale. Paid plans lower this — enter your plan rate.' },
    { id: 'etsy', name: 'Etsy — 6.5% + 3% processing + $0.45', feePct: 9.5, feeFixed: 0.45,
      note: 'Combines the 6.5% transaction fee, 3% + $0.25 payment processing and $0.20 listing fee. Offsite ads add 12–15% when they apply.' },
    { id: 'shopify', name: 'Shopify Payments — 2.9% + $0.30', feePct: 2.9, feeFixed: 0.30,
      note: 'Typical US Shopify Payments online card rate on the Basic plan. Use Shopify Payments to avoid the extra third-party gateway fee.' },
    { id: 'kdp', name: 'Amazon KDP (70% royalty → 30% fee)', feePct: 30, feeFixed: 0,
      note: 'Kindle Direct Publishing keeps 30% on ebook sales in the 70% royalty tier. Delivery costs and the 35% tier change the math — edit the rate.' },
    { id: 'custom', name: 'Custom — enter your own fees', feePct: 0, feeFixed: 0,
      note: 'Enter the exact fee percentage and fixed fee from your platform or payment processor.' }
  ];

  /* ============================================================
     Marketplace fees (Etsy / Gumroad / Stripe / PayPal) — pure functions
     ============================================================ */

  var MARKETPLACE_PRESETS = [
    { id: 'etsy', name: 'Etsy — standard (US seller) — 6.5% + $0.20 + 3% + $0.25',
      platformPct: 6.5, listingFee: 0.20, processingPct: 3, processingFixed: 0.25, offsitePct: 0,
      note: 'Etsy US seller: 6.5% transaction fee + $0.20 listing fee + Etsy Payments 3% + $0.25. Processing rates differ by country (for example UK sellers pay 4% + £0.20).' },
    { id: 'etsy-ads15', name: 'Etsy + Offsite Ads (15%) — orders from Etsy offsite ads',
      platformPct: 6.5, listingFee: 0.20, processingPct: 3, processingFixed: 0.25, offsitePct: 15,
      note: 'Offsite Ads: 15% on orders that came from an Etsy offsite ad (shops under $10,000 in the past 365 days). The fee is capped at $100 per order.' },
    { id: 'etsy-ads12', name: 'Etsy + Offsite Ads (12%) — shops with $10,000+ in 365 days',
      platformPct: 6.5, listingFee: 0.20, processingPct: 3, processingFixed: 0.25, offsitePct: 12,
      note: 'Offsite Ads: 12% on orders from an Etsy offsite ad once a shop has made $10,000 or more in any 365-day period. Participation is then required; the fee is capped at $100 per order.' },
    { id: 'gumroad', name: 'Gumroad — 10% + $0.50 + card processing 2.9% + $0.30',
      platformPct: 10, listingFee: 0.50, processingPct: 2.9, processingFixed: 0.30, offsitePct: 0,
      note: 'Gumroad direct sale (profile or own link): 10% + $0.50 platform fee, plus card processing of 2.9% + $0.30 charged on top (Gumroad help center, 2026). Discover marketplace sales are a flat 30% including processing.' },
    { id: 'stripe', name: 'Stripe (direct checkout) — 2.9% + $0.30',
      platformPct: 0, listingFee: 0, processingPct: 2.9, processingFixed: 0.30, offsitePct: 0,
      note: 'Typical US domestic card rate for Stripe. International cards add about 1.5% and currency conversion about 1% — raise the rate if you sell worldwide.' },
    { id: 'paypal', name: 'PayPal (direct checkout) — 3.49% + $0.49',
      platformPct: 0, listingFee: 0, processingPct: 3.49, processingFixed: 0.49, offsitePct: 0,
      note: 'Typical US commercial rate for PayPal goods & services. Fees vary by country and payment method.' },
    { id: 'custom', name: 'Custom — edit the fee fields',
      platformPct: 0, listingFee: 0, processingPct: 0, processingFixed: 0, offsitePct: 0,
      note: 'Enter the fee percentages and fixed fees from your own platform or country rate card.' }
  ];

  var MARKETPLACE_COMPARE_IDS = ['etsy', 'etsy-ads15', 'etsy-ads12', 'gumroad', 'stripe', 'paypal'];

  function marketplacePreset(id) {
    for (var i = 0; i < MARKETPLACE_PRESETS.length; i++) {
      if (MARKETPLACE_PRESETS[i].id === id) { return MARKETPLACE_PRESETS[i]; }
    }
    return null;
  }

  function calcMarketplaceFee(input) {
    var i = input || {};
    var price = toNumber(i.price);
    var cost = toNumber(i.cost);
    var platformPct = clampPct(i.platformPct);
    var processingPct = clampPct(i.processingPct);
    var offsitePct = clampPct(i.offsitePct);
    var listingFee = toNumber(i.listingFee);
    var processingFixed = toNumber(i.processingFixed);

    var platformFee = price > 0 ? roundTo(price * platformPct / 100, 2) : 0;
    var processingFee = price > 0 ? roundTo(price * processingPct / 100 + processingFixed, 2) : 0;
    var listing = price > 0 ? roundTo(listingFee, 2) : 0;
    var offsiteRaw = price > 0 ? price * offsitePct / 100 : 0;
    var offsiteFee = roundTo(Math.min(offsiteRaw, 100), 2); // Etsy caps Offsite Ads at $100 per order
    var fee = roundTo(platformFee + processingFee + listing + offsiteFee, 2);
    var profit = roundTo(price - fee - cost, 2);
    var effectivePct = price > 0 ? fee / price * 100 : 0;
    var marginPct = price > 0 ? profit / price * 100 : 0;

    var fixed = roundTo(listingFee + processingFixed, 2);
    var variablePct = platformPct + processingPct + offsitePct;
    var denom = 1 - variablePct / 100;
    var breakEven = denom > 0 ? roundTo((fixed + cost) / denom, 2) : null;

    return {
      price: price, cost: cost,
      platformPct: platformPct, processingPct: processingPct, offsitePct: offsitePct,
      listingFee: listingFee, processingFixed: processingFixed,
      platformFee: platformFee, processingFee: processingFee, listing: listing, offsiteFee: offsiteFee,
      fee: fee, fixed: fixed, variablePct: variablePct, profit: profit,
      effectivePct: effectivePct, marginPct: marginPct, breakEven: breakEven,
      feasible: denom > 0, offsiteCapped: offsitePct > 0 && offsiteRaw > 100,
      isEmpty: price === 0
    };
  }

  function compareMarketplaces(price, cost) {
    var rows = [];
    for (var i = 0; i < MARKETPLACE_COMPARE_IDS.length; i++) {
      var p = marketplacePreset(MARKETPLACE_COMPARE_IDS[i]);
      if (!p) { continue; }
      var r = calcMarketplaceFee({
        price: price, cost: cost,
        platformPct: p.platformPct, listingFee: p.listingFee,
        processingPct: p.processingPct, processingFixed: p.processingFixed, offsitePct: p.offsitePct
      });
      r.id = p.id;
      r.name = p.name;
      rows.push(r);
    }
    return rows;
  }

  /* ============================================================
     Freelance rate — pure functions
     ============================================================ */

  function calcFreelanceRate(input) {
    var i = input || {};
    var targetNet = toNumber(i.targetNet);
    var taxPct = clampPct(i.taxPct);
    var expenses = toNumber(i.expenses);
    var vacationWeeks = Math.min(52, toNumber(i.vacationWeeks));
    var hoursPerWeek = Math.min(168, toNumber(i.hoursPerWeek));
    var utilizationPct = clampPct(i.utilizationPct);
    var retainerHours = toNumber(i.retainerHours);

    var taxRate = taxPct / 100;
    var feasibleTax = taxRate < 1;
    var revenueNeeded = feasibleTax ? (targetNet + expenses) / (1 - taxRate) : null;
    var taxBuffer = feasibleTax ? revenueNeeded - targetNet - expenses : null;
    var workingWeeks = 52 - vacationWeeks;
    var workingHours = workingWeeks * hoursPerWeek;
    var billableHours = workingHours * utilizationPct / 100;
    var hourly = (feasibleTax && billableHours > 0 && revenueNeeded > 0) ? revenueNeeded / billableHours : null;
    var hoursPerDay = hoursPerWeek / 5;
    var dayRate = hourly !== null ? hourly * hoursPerDay : null;
    var retainer = hourly !== null ? hourly * retainerHours : null;
    var monthlyRevenue = feasibleTax ? revenueNeeded / 12 : null;
    var allHoursRate = (feasibleTax && workingHours > 0 && revenueNeeded > 0) ? revenueNeeded / workingHours : null;

    return {
      targetNet: targetNet, taxPct: taxPct, expenses: expenses, vacationWeeks: vacationWeeks,
      hoursPerWeek: hoursPerWeek, utilizationPct: utilizationPct, retainerHours: retainerHours,
      revenueNeeded: revenueNeeded !== null ? roundTo(revenueNeeded, 2) : null,
      taxBuffer: taxBuffer !== null ? roundTo(taxBuffer, 2) : null,
      workingWeeks: workingWeeks, workingHours: workingHours, billableHours: billableHours,
      hourly: hourly !== null ? roundTo(hourly, 2) : null,
      dayRate: dayRate !== null ? roundTo(dayRate, 2) : null,
      retainer: retainer !== null ? roundTo(retainer, 2) : null,
      monthlyRevenue: monthlyRevenue !== null ? roundTo(monthlyRevenue, 2) : null,
      allHoursRate: allHoursRate !== null ? roundTo(allHoursRate, 2) : null,
      hoursPerDay: hoursPerDay, feasible: feasibleTax && hourly !== null
    };
  }

  /* ============================================================
     SaaS / subscription cost — pure functions
     ============================================================ */

  var SUBSCRIPTION_PRESETS = [
    { id: 'chatgpt', name: 'ChatGPT Plus', cost: 20, cycle: 'monthly' },
    { id: 'notion', name: 'Notion Plus', cost: 10, cycle: 'monthly' },
    { id: 'canva', name: 'Canva Pro', cost: 15, cycle: 'monthly' },
    { id: 'adobe', name: 'Adobe Creative Cloud', cost: 60, cycle: 'monthly' },
    { id: 'slack', name: 'Slack Pro', cost: 8, cycle: 'monthly' },
    { id: 'zoom', name: 'Zoom Pro', cost: 16, cycle: 'monthly' },
    { id: 'google', name: 'Google Workspace', cost: 7, cycle: 'monthly' },
    { id: 'm365', name: 'Microsoft 365', cost: 10, cycle: 'monthly' },
    { id: 'dropbox', name: 'Dropbox Plus', cost: 12, cycle: 'monthly' },
    { id: 'calendly', name: 'Calendly Standard', cost: 10, cycle: 'monthly' },
    { id: 'midjourney', name: 'Midjourney Basic', cost: 10, cycle: 'monthly' },
    { id: 'elevenlabs', name: 'ElevenLabs Starter', cost: 5, cycle: 'monthly' }
  ];

  function subscriptionShareBand(sharePct) {
    if (sharePct === null || sharePct === undefined) { return null; }
    var s = Number(sharePct) || 0;
    if (s < 7) { return 'healthy'; }
    if (s <= 12) { return 'watch'; }
    return 'heavy';
  }

  function calcSubscriptions(input) {
    var i = input || {};
    var items = Array.isArray(i.items) ? i.items : [];
    var revenue = toNumber(i.revenue);
    var growthPct = clampPct(i.growthPct);
    var g = growthPct / 100;

    var lines = [];
    var monthlyTotal = 0;
    var cancelMonthly = 0;
    var cancelCount = 0;
    var activeCount = 0;
    var k;

    for (k = 0; k < items.length; k++) {
      var it = items[k] || {};
      var cost = toNumber(it.cost);
      var cycle = it.cycle === 'yearly' ? 'yearly' : 'monthly';
      var monthly = cycle === 'yearly' ? cost / 12 : cost;
      var cancel = it.cancel === true || it.cancel === 'true' || it.cancel === 'yes';
      var name = String(it.name === undefined || it.name === null ? '' : it.name).trim();
      if (monthly > 0) { activeCount++; }
      lines.push({ name: name, cost: cost, cycle: cycle, monthly: monthly, annual: monthly * 12, cancel: cancel });
      monthlyTotal += monthly;
      if (cancel && monthly > 0) { cancelMonthly += monthly; cancelCount++; }
    }

    monthlyTotal = roundTo(monthlyTotal, 2);
    cancelMonthly = roundTo(cancelMonthly, 2);

    var annualTotal = roundTo(monthlyTotal * 12, 2);
    var fiveYearFlat = roundTo(annualTotal * 5, 2);
    var fiveYear = 0;
    for (k = 0; k < 5; k++) { fiveYear += annualTotal * Math.pow(1 + g, k); }
    fiveYear = roundTo(fiveYear, 2);

    var cancelAnnual = roundTo(cancelMonthly * 12, 2);
    var cancelFiveYearFlat = roundTo(cancelAnnual * 5, 2);
    var cancelFiveYear = 0;
    for (k = 0; k < 5; k++) { cancelFiveYear += cancelAnnual * Math.pow(1 + g, k); }
    cancelFiveYear = roundTo(cancelFiveYear, 2);

    var newMonthly = roundTo(Math.max(0, monthlyTotal - cancelMonthly), 2);
    var newAnnual = roundTo(newMonthly * 12, 2);

    var revenueSharePct = revenue > 0 ? roundTo(monthlyTotal / revenue * 100, 2) : null;
    var newRevenueSharePct = revenue > 0 ? roundTo(newMonthly / revenue * 100, 2) : null;

    var coverageAnnual = roundTo(annualTotal / 0.20, 2);
    var perDay = roundTo(annualTotal / 365, 2);
    var perWorkDay = roundTo(annualTotal / 260, 2);
    var perWeek = roundTo(annualTotal / 52, 2);

    for (k = 0; k < lines.length; k++) {
      lines[k].monthly = roundTo(lines[k].monthly, 2);
      lines[k].annual = roundTo(lines[k].annual, 2);
      lines[k].sharePct = monthlyTotal > 0 ? lines[k].monthly / monthlyTotal * 100 : 0;
    }
    var sorted = lines.slice().sort(function (a, b) {
      if (b.monthly !== a.monthly) { return b.monthly - a.monthly; }
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });

    return {
      count: activeCount,
      monthlyTotal: monthlyTotal, annualTotal: annualTotal,
      fiveYearFlat: fiveYearFlat, fiveYear: fiveYear, growthPct: growthPct,
      growthExtra: roundTo(fiveYear - fiveYearFlat, 2),
      cancelCount: cancelCount, cancelMonthly: cancelMonthly, cancelAnnual: cancelAnnual,
      cancelFiveYearFlat: cancelFiveYearFlat, cancelFiveYear: cancelFiveYear,
      newMonthly: newMonthly, newAnnual: newAnnual,
      newFiveYear: roundTo(Math.max(0, fiveYear - cancelFiveYear), 2),
      revenue: revenue, revenueSharePct: revenueSharePct, newRevenueSharePct: newRevenueSharePct,
      coverageAnnual: coverageAnnual, perDay: perDay, perWorkDay: perWorkDay, perWeek: perWeek,
      lines: lines, sorted: sorted, topSpenders: sorted.slice(0, 3),
      isEmpty: activeCount === 0
    };
  }

  /* ============================================================
     Invoice generator — pure functions
     ============================================================ */

  var INVOICE_CURRENCIES = ['USD', 'EUR', 'GBP', 'AUD', 'CAD', 'JPY', 'KRW'];
  var TAX_LABELS = ['VAT', 'GST', 'Sales tax', 'Tax'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function calcInvoice(input) {
    var i = input || {};
    var currency = INVOICE_CURRENCIES.indexOf(i.currency) >= 0 ? i.currency : 'USD';
    var d = decimalsFor(currency);
    var rate = clampPct(i.taxRate);
    var items = Array.isArray(i.items) ? i.items : [];
    var lines = [];
    var subtotal = 0;
    for (var k = 0; k < items.length; k++) {
      var it = items[k] || {};
      var qty = toNumber(it.qty);
      var price = toNumber(it.rate);
      var amount = roundTo(qty * price, d);
      subtotal = roundTo(subtotal + amount, d);
      lines.push({
        description: it.description === undefined || it.description === null ? '' : String(it.description),
        qty: qty, rate: price, amount: amount
      });
    }
    var tax = roundTo(subtotal * rate / 100, d);
    var total = roundTo(subtotal + tax, d);
    return {
      currency: currency, decimals: d, lines: lines,
      subtotal: subtotal, taxRate: rate, tax: tax, total: total,
      isEmpty: subtotal === 0
    };
  }

  function formatDateDisplay(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) { return ''; }
    var monthIdx = Number(m[2]) - 1;
    if (monthIdx < 0 || monthIdx > 11) { return ''; }
    return MONTHS[monthIdx] + ' ' + Number(m[3]) + ', ' + m[1];
  }

  function formatQty(n) {
    var num = toNumber(n);
    return String(Math.round(num * 1000) / 1000);
  }

  /* ============================================================
     Exported API (pure functions)
     ============================================================ */

  var API = {
    toNumber: toNumber, roundTo: roundTo, money: money, pctLabel: pctLabel,
    addTax: addTax, removeTax: removeTax,
    VAT_PRESETS: VAT_PRESETS, CURRENCIES: CURRENCIES,
    calcMargin: calcMargin, recommendPrice: recommendPrice,
    PLATFORM_PRESETS: PLATFORM_PRESETS,
    calcMarketplaceFee: calcMarketplaceFee, compareMarketplaces: compareMarketplaces,
    MARKETPLACE_PRESETS: MARKETPLACE_PRESETS, marketplacePreset: marketplacePreset,
    calcFreelanceRate: calcFreelanceRate,
    calcSubscriptions: calcSubscriptions, SUBSCRIPTION_PRESETS: SUBSCRIPTION_PRESETS,
    subscriptionShareBand: subscriptionShareBand,
    calcInvoice: calcInvoice, formatDateDisplay: formatDateDisplay, formatQty: formatQty,
    INVOICE_CURRENCIES: INVOICE_CURRENCIES, TAX_LABELS: TAX_LABELS
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = API; }
  if (root) { root.HYJGlobal = API; }

  if (typeof document === 'undefined') { return; }

  /* ============================================================
     Theme toggle (all /global/ pages)
     ============================================================ */

  function initTheme() {
    var btn = document.getElementById('theme-toggle');
    if (!btn) { return; }
    function sync() {
      var mode = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      btn.textContent = mode === 'dark' ? '☀️' : '🌙';
      btn.setAttribute('aria-label', mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      btn.setAttribute('title', mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    }
    btn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('hyjstudio.theme', next); } catch (err) { /* ignore */ }
      sync();
    });
    sync();
  }

  /* ============================================================
     Copy helper
     ============================================================ */

  function copyText(text, btn) {
    function done(ok) {
      if (!btn) { return; }
      var old = btn.getAttribute('data-label') || btn.textContent;
      btn.setAttribute('data-label', old);
      btn.textContent = ok ? 'Copied ✓' : 'Copy failed';
      setTimeout(function () { btn.textContent = old; }, 1600);
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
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

  function $(id) { return document.getElementById(id); }

  function parseAmountInput(el) {
    if (!el) { return 0; }
    var digits = String(el.value || '').replace(/[^0-9.]/g, '');
    var parts = digits.split('.');
    if (parts.length > 2) { digits = parts[0] + '.' + parts.slice(1).join(''); }
    if (el.value !== digits) { el.value = digits; }
    return toNumber(digits);
  }

  /* ============================================================
     VAT calculator UI
     ============================================================ */

  var VAT_STORAGE = 'hyjstudio.global.vatcalc.v1';

  function initVatCalc() {
    var rootEl = $('vat-calc');
    if (!rootEl) { return; }

    var state = { mode: 'add', country: 'uk', rate: 20, currency: 'GBP', amount: '' };

    function setMode(mode) {
      state.mode = mode === 'remove' ? 'remove' : 'add';
      var addBtn = $('vat-mode-add');
      var remBtn = $('vat-mode-remove');
      if (addBtn) { addBtn.setAttribute('aria-selected', state.mode === 'add' ? 'true' : 'false'); }
      if (remBtn) { remBtn.setAttribute('aria-selected', state.mode === 'remove' ? 'true' : 'false'); }
      var lbl = $('vat-amount-label');
      var hint = $('vat-amount-hint');
      if (state.mode === 'add') {
        if (lbl) { lbl.innerHTML = 'Amount <span class="opt">tax-exclusive (net)</span>'; }
        if (hint) { hint.textContent = 'Enter the net price before tax. The calculator adds VAT, GST or sales tax to get the gross total.'; }
      } else {
        if (lbl) { lbl.innerHTML = 'Amount <span class="opt">tax-inclusive (gross)</span>'; }
        if (hint) { hint.textContent = 'Enter the total price the customer pays. The calculator backs out the tax to get the net amount.'; }
      }
      render();
    }

    function render() {
      var currency = state.currency || 'USD';
      var dec = decimalsFor(currency);
      var rate = clampPct(state.rate);
      var amount = toNumber(state.amount);
      var r = state.mode === 'remove'
        ? removeTax(amount, rate, dec)
        : addTax(amount, rate, dec);

      var box = $('vat-result');
      if (!box) { return r; }

      var badge = state.mode === 'add' ? 'Add tax · Net → Gross' : 'Remove tax · Gross → Net';
      var mainLabel = state.mode === 'add' ? 'Gross total (tax included)' : 'Net amount (tax excluded)';
      var mainValue = state.mode === 'add' ? r.gross : r.net;

      var html = '';
      html += '<span class="g-result-badge">' + badge + '</span>';
      html += '<p class="g-result-label">' + mainLabel + '</p>';
      html += '<p class="g-result-amount">' + esc(money(mainValue, currency)) + '</p>';
      html += '<p class="g-result-sub">' +
        (state.mode === 'add'
          ? esc(money(r.net, currency)) + ' + ' + pctLabel(rate) + ' tax = ' + esc(money(r.gross, currency))
          : esc(money(r.gross, currency)) + ' includes ' + pctLabel(rate) + ' tax → ' + esc(money(r.net, currency)) + ' net') +
        '</p>';

      html += '<ul class="g-breakdown">';
      html += rowHtml('Net amount', 'Tax-exclusive (before tax)', r.net, currency, '');
      html += rowHtml('Tax (' + pctLabel(rate) + ')', state.mode === 'add' ? 'Net × ' + pctLabel(rate) : 'Gross × ' + pctLabel(rate) + ' ÷ (1 + ' + pctLabel(rate) + ')', r.tax, currency, 'plus');
      html += rowHtml('Gross amount', 'Tax-inclusive total', r.gross, currency, '');
      html += '<li class="total"><span class="k">' + (state.mode === 'add' ? 'Total to charge (gross)' : 'Net before tax') +
        '</span><span class="v">' + esc(money(mainValue, currency)) + '</span></li>';
      html += '</ul>';

      if (state.mode === 'add') {
        html += '<div class="g-callout"><strong>Formula</strong> — <code>Gross = Net × (1 + ' + pctLabel(rate) + ')</code> = ' +
          esc(money(r.net, currency)) + ' × ' + (1 + rate / 100).toFixed(4).replace(/0+$/, '').replace(/\.$/, '') +
          ' = <strong>' + esc(money(r.gross, currency)) + '</strong></div>';
      } else {
        html += '<div class="g-callout"><strong>Formula</strong> — <code>Net = Gross ÷ (1 + ' + pctLabel(rate) + ')</code> = ' +
          esc(money(r.gross, currency)) + ' ÷ ' + (1 + rate / 100).toFixed(4).replace(/0+$/, '').replace(/\.$/, '') +
          ' = <strong>' + esc(money(r.net, currency)) + '</strong></div>';
      }
      html += '<div class="g-callout">Rounded to the nearest ' + (dec === 0 ? 'whole unit' : 'cent') +
        '. Values are calculated in your browser only and never sent to a server.</div>';

      box.innerHTML = html;
      return r;
    }

    function rowHtml(k, small, value, currency, cls) {
      return '<li><span class="k">' + esc(k) + (small ? '<small>' + esc(small) + '</small>' : '') +
        '</span><span class="v' + (cls ? ' ' + cls : '') + '">' + esc(money(value, currency)) + '</span></li>';
    }

    function save() {
      try {
        state.rate = toNumber($('vat-rate') ? $('vat-rate').value : state.rate);
        state.amount = $('vat-amount') ? $('vat-amount').value : '';
        localStorage.setItem(VAT_STORAGE, JSON.stringify(state));
      } catch (err) { /* ignore */ }
    }

    function syncCurrencyUnit() {
      var unit = $('vat-currency-tag');
      if (unit) { unit.textContent = state.currency; }
    }

    function applyPreset(id) {
      var p = null;
      for (var i = 0; i < VAT_PRESETS.length; i++) { if (VAT_PRESETS[i].id === id) { p = VAT_PRESETS[i]; } }
      if (!p) { return; }
      if (p.rate !== null) {
        state.rate = p.rate;
        if ($('vat-rate')) { $('vat-rate').value = String(p.rate); }
      }
      state.currency = p.currency;
      if ($('vat-currency')) { $('vat-currency').value = p.currency; }
      syncCurrencyUnit();
      var hint = $('vat-rate-hint');
      if (hint) {
        hint.textContent = (p.id === 'us')
          ? 'The US has no national VAT. Enter your combined state, county and city sales tax rate (for example 7.25 for California, 8.875 for New York City).'
          : (p.rate === null ? 'Enter any tax rate as a percentage, for example 15 or 7.5.' : 'Preset applied — you can still edit the rate above.');
      }
      render();
      save();
    }

    // Mode buttons
    var addBtn = $('vat-mode-add');
    var remBtn = $('vat-mode-remove');
    if (addBtn) { addBtn.addEventListener('click', function () { setMode('add'); save(); }); }
    if (remBtn) { remBtn.addEventListener('click', function () { setMode('remove'); save(); }); }

    // Country preset
    var countryEl = $('vat-country');
    if (countryEl) {
      countryEl.addEventListener('change', function () { state.country = countryEl.value; applyPreset(countryEl.value); });
    }

    // Rate
    var rateEl = $('vat-rate');
    if (rateEl) {
      rateEl.addEventListener('input', function () {
        parseAmountInput(rateEl);
        state.rate = clampPct(rateEl.value);
        render(); save();
      });
    }

    // Currency
    var curEl = $('vat-currency');
    if (curEl) {
      curEl.addEventListener('change', function () {
        state.currency = curEl.value;
        syncCurrencyUnit();
        render(); save();
      });
    }

    // Amount
    var amountEl = $('vat-amount');
    if (amountEl) {
      amountEl.addEventListener('input', function () {
        parseAmountInput(amountEl);
        state.amount = amountEl.value;
        render(); save();
      });
    }

    // Buttons
    var exBtn = $('vat-example');
    if (exBtn) {
      exBtn.addEventListener('click', function () {
        if (amountEl) { amountEl.value = '1000'; }
        state.amount = '1000';
        render(); save();
      });
    }
    var copyBtn = $('vat-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var currency = state.currency || 'USD';
        var dec = decimalsFor(currency);
        var rate = clampPct(state.rate);
        var r = state.mode === 'remove' ? removeTax(state.amount, rate, dec) : addTax(state.amount, rate, dec);
        var lines = [
          '[HYJ Studio] Global tax calculation (' + (state.mode === 'add' ? 'Add tax' : 'Remove tax') + ')',
          '- Rate: ' + pctLabel(rate) + ' (' + currency + ')',
          '- Net amount: ' + money(r.net, currency),
          '- Tax: ' + money(r.tax, currency),
          '- Gross amount: ' + money(r.gross, currency),
          'Reference only — verify with official tax guidance.'
        ];
        copyText(lines.join('\n'), copyBtn);
      });
    }
    var resetBtn = $('vat-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state.amount = '';
        if (amountEl) { amountEl.value = ''; }
        state.mode = 'add';
        setMode('add');
        save();
      });
    }

    // Restore state
    try {
      var raw = localStorage.getItem(VAT_STORAGE);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          state.mode = saved.mode === 'remove' ? 'remove' : 'add';
          state.country = saved.country || 'uk';
          state.currency = CURRENCIES.indexOf(saved.currency) >= 0 ? saved.currency : 'GBP';
          state.rate = toNumber(saved.rate);
          state.amount = saved.amount || '';
          if (countryEl && saved.country) { countryEl.value = saved.country; }
          if (curEl) { curEl.value = state.currency; }
          if (rateEl) { rateEl.value = String(state.rate); }
          if (amountEl) { amountEl.value = state.amount; }
        }
      }
    } catch (err) { /* ignore */ }

    syncCurrencyUnit();
    setMode(state.mode);
    save();
  }

  /* ============================================================
     Margin / profit calculator UI
     ============================================================ */

  /* v2: Gumroad preset changed to 12.9% + $0.80 (Dec 2026) — ignore v1 saved state so old 10% values do not linger */
  var MG_STORAGE = 'hyjstudio.global.margin.v2';

  function initMarginCalc() {
    var rootEl = $('margin-calc');
    if (!rootEl) { return; }

    var state = {
      platform: 'gumroad', feePct: 12.9, feeFixed: 0.80,
      currency: 'USD', price: '50', taxPct: 20, taxIncluded: true,
      cost: '0', target: '25', units: '10'
    };

    function readInputs() {
      state.platform = $('mg-platform') ? $('mg-platform').value : state.platform;
      state.feePct = $('mg-fee-pct') ? toNumber($('mg-fee-pct').value) : state.feePct;
      state.feeFixed = $('mg-fee-fixed') ? toNumber($('mg-fee-fixed').value) : state.feeFixed;
      state.currency = $('mg-currency') ? $('mg-currency').value : state.currency;
      state.price = $('mg-price') ? $('mg-price').value : state.price;
      state.taxPct = $('mg-tax-pct') ? toNumber($('mg-tax-pct').value) : state.taxPct;
      state.taxIncluded = $('mg-tax-included') ? !!$('mg-tax-included').checked : state.taxIncluded;
      state.cost = $('mg-cost') ? $('mg-cost').value : state.cost;
      state.target = $('mg-target') ? $('mg-target').value : state.target;
      state.units = $('mg-units') ? $('mg-units').value : state.units;
    }

    function render() {
      readInputs();
      var currency = state.currency || 'USD';
      var currencyTag = $('mg-currency-tag');
      if (currencyTag) { currencyTag.textContent = currency; }
      var dec = decimalsFor(currency);
      var r = calcMargin({
        price: state.price, feePct: state.feePct, feeFixed: state.feeFixed,
        taxPct: state.taxPct, taxIncluded: state.taxIncluded, cost: state.cost
      });
      var rec = recommendPrice({
        targetNet: state.target, feePct: state.feePct, feeFixed: state.feeFixed,
        taxPct: state.taxPct, taxIncluded: state.taxIncluded, cost: state.cost, decimals: dec
      });

      var box = $('mg-result');
      if (!box) { return; }
      var units = toNumber(state.units);

      var isLoss = r.profit < 0;
      var badgeClass = isLoss ? 'g-result-badge is-red' : (r.price > 0 ? 'g-result-badge is-green' : 'g-result-badge');
      var amountClass = isLoss ? 'g-result-amount is-red' : (r.price > 0 ? 'g-result-amount is-green' : 'g-result-amount');

      var html = '';
      html += '<span class="' + badgeClass + '">' + (isLoss ? 'Loss per sale' : 'Net profit per sale') + '</span>';
      html += '<p class="g-result-label">Your take-home profit per sale</p>';
      html += '<p class="' + amountClass + '">' + esc(money(r.profit, currency)) + '</p>';
      html += '<p class="g-result-sub">' +
        (r.price > 0
          ? esc(pctLabel(r.marginPct)) + ' profit margin on a ' + esc(money(r.price, currency)) + ' sale price'
          : 'Enter a sale price to see your profit per sale.') +
        '</p>';

      html += '<ul class="g-breakdown">';
      html += '<li><span class="k">Sale price <small>What the customer pays</small></span><span class="v">' + esc(money(r.price, currency)) + '</span></li>';
      html += '<li><span class="k">Platform &amp; processing fee <small>' + esc(pctLabel(r.feePct)) + ' + ' + esc(money(r.feeFixed, currency)) + ' per sale</small></span><span class="v minus">− ' + esc(money(r.fee, currency)) + '</span></li>';
      html += '<li><span class="k">Tax set-aside <small>' +
        (r.taxIncluded && r.taxPct > 0
          ? esc(pctLabel(r.taxPct)) + ' included in price = ' + esc(pctLabel(r.taxRate * 100)) + ' of the sale price'
          : 'Not included in price — add it on top at checkout') +
        '</small></span><span class="v minus">− ' + esc(money(r.tax, currency)) + '</span></li>';
      html += '<li><span class="k">Product cost <small>Delivery cost, ads, materials per sale</small></span><span class="v minus">− ' + esc(money(r.cost, currency)) + '</span></li>';
      html += '<li class="total"><span class="k">Net profit per sale</span><span class="v">' + esc(money(r.profit, currency)) + '</span></li>';
      html += '</ul>';

      // Recommended price
      html += '<div class="g-callout' + (rec ? ' is-green' : ' is-red') + '">';
      if (rec) {
        html += '<strong>Suggested price for a ' + esc(money(toNumber(state.target), currency)) + ' net profit:</strong> ' +
          esc(money(rec.price, currency)) + ' <span class="g-muted">(target net + fees + costs, divided by what remains after fee ' + esc(pctLabel(r.feePct)) + ' and tax ' + esc(pctLabel(r.taxRate * 100)) + ')</span>';
      } else {
        html += '<strong>No price can reach that target</strong> — fees and tax together take 100% or more of each sale. Lower the fee or tax rate.';
      }
      html += '</div>';

      if (isLoss && r.breakEven !== null) {
        html += '<div class="g-callout is-amber"><strong>You would lose money at this price.</strong> Break-even price is ' +
          esc(money(r.breakEven, currency)) + '. Raise your price or cut fees to start making a profit.</div>';
      }

      if (units > 0) {
        var monthlyRevenue = roundTo(r.price * units, 2);
        var monthlyProfit = roundTo(r.profit * units, 2);
        html += '<div class="g-callout"><strong>At ' + units + ' sales per month:</strong> revenue ' +
          esc(money(monthlyRevenue, currency)) + ' → net profit <strong>' + esc(money(monthlyProfit, currency)) + '</strong> per month.</div>';
      }

      html += '<div class="g-callout">Estimates use the fee and tax rates you entered. Platform fees, tax rules and currency conversion change over time — confirm the current rates in your seller dashboard. Nothing is sent to a server.</div>';

      box.innerHTML = html;
      save();
    }

    function save() {
      try { localStorage.setItem(MG_STORAGE, JSON.stringify(state)); } catch (err) { /* ignore */ }
    }

    function applyPlatform(id) {
      var p = null;
      for (var i = 0; i < PLATFORM_PRESETS.length; i++) { if (PLATFORM_PRESETS[i].id === id) { p = PLATFORM_PRESETS[i]; } }
      if (!p) { return; }
      if ($('mg-fee-pct')) { $('mg-fee-pct').value = String(p.feePct); }
      if ($('mg-fee-fixed')) { $('mg-fee-fixed').value = String(p.feeFixed); }
      var note = $('mg-platform-note');
      if (note) { note.textContent = p.note; }
      render();
    }

    var platformEl = $('mg-platform');
    if (platformEl) {
      platformEl.addEventListener('change', function () { applyPlatform(platformEl.value); });
    }
    var note = $('mg-platform-note');
    if (note) {
      for (var i = 0; i < PLATFORM_PRESETS.length; i++) {
        if (PLATFORM_PRESETS[i].id === state.platform) { note.textContent = PLATFORM_PRESETS[i].note; }
      }
    }

    ['mg-fee-pct', 'mg-fee-fixed', 'mg-price', 'mg-tax-pct', 'mg-cost', 'mg-target', 'mg-units'].forEach(function (id) {
      var el = $(id);
      if (el) {
        el.addEventListener('input', function () {
          if (el.type === 'text' || el.inputMode === 'decimal' || el.inputMode === 'numeric') {
            var v = String(el.value).replace(/[^0-9.]/g, '');
            if (v !== el.value) { el.value = v; }
          }
          render();
        });
      }
    });
    var taxChk = $('mg-tax-included');
    if (taxChk) { taxChk.addEventListener('change', render); }
    var curEl = $('mg-currency');
    if (curEl) { curEl.addEventListener('change', render); }

    var exBtn = $('mg-example');
    if (exBtn) {
      exBtn.addEventListener('click', function () {
        if (platformEl) { platformEl.value = 'gumroad'; }
        if ($('mg-fee-pct')) { $('mg-fee-pct').value = '12.9'; }
        if ($('mg-fee-fixed')) { $('mg-fee-fixed').value = '0.80'; }
        if ($('mg-price')) { $('mg-price').value = '50'; }
        if ($('mg-tax-pct')) { $('mg-tax-pct').value = '20'; }
        if (taxChk) { taxChk.checked = true; }
        if ($('mg-cost')) { $('mg-cost').value = '0'; }
        if ($('mg-target')) { $('mg-target').value = '25'; }
        if ($('mg-units')) { $('mg-units').value = '10'; }
        if (curEl) { curEl.value = 'USD'; }
        applyPlatform('gumroad');
      });
    }

    var copyBtn = $('mg-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        readInputs();
        var currency = state.currency || 'USD';
        var dec = decimalsFor(currency);
        var r = calcMargin({
          price: state.price, feePct: state.feePct, feeFixed: state.feeFixed,
          taxPct: state.taxPct, taxIncluded: state.taxIncluded, cost: state.cost
        });
        var rec = recommendPrice({
          targetNet: state.target, feePct: state.feePct, feeFixed: state.feeFixed,
          taxPct: state.taxPct, taxIncluded: state.taxIncluded, cost: state.cost, decimals: dec
        });
        var lines = [
          '[HYJ Studio] Creator profit calculation',
          '- Sale price: ' + money(r.price, currency),
          '- Platform & processing fee: ' + money(r.fee, currency) + ' (' + pctLabel(r.feePct) + ' + ' + money(r.feeFixed, currency) + ')',
          '- Tax set-aside: ' + money(r.tax, currency) + (r.taxIncluded ? ' (included in price)' : ' (not included)'),
          '- Product cost: ' + money(r.cost, currency),
          '=> Net profit per sale: ' + money(r.profit, currency) + ' (' + pctLabel(r.marginPct) + ' margin)',
          rec ? '=> Suggested price for ' + money(toNumber(state.target), currency) + ' net: ' + money(rec.price, currency) : '=> Target cannot be reached with these rates',
          'Estimates only — confirm current platform fees and tax rules.'
        ];
        copyText(lines.join('\n'), copyBtn);
      });
    }

    var resetBtn = $('mg-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state = {
          platform: 'gumroad', feePct: 12.9, feeFixed: 0.80,
          currency: 'USD', price: '', taxPct: 0, taxIncluded: true,
          cost: '', target: '', units: ''
        };
        if (platformEl) { platformEl.value = 'gumroad'; }
        if ($('mg-fee-pct')) { $('mg-fee-pct').value = '12.9'; }
        if ($('mg-fee-fixed')) { $('mg-fee-fixed').value = '0.80'; }
        if ($('mg-price')) { $('mg-price').value = ''; }
        if ($('mg-tax-pct')) { $('mg-tax-pct').value = '0'; }
        if (taxChk) { taxChk.checked = true; }
        if ($('mg-cost')) { $('mg-cost').value = ''; }
        if ($('mg-target')) { $('mg-target').value = ''; }
        if ($('mg-units')) { $('mg-units').value = ''; }
        if (curEl) { curEl.value = 'USD'; }
        applyPlatform('gumroad');
      });
    }

    // Restore state
    try {
      var raw = localStorage.getItem(MG_STORAGE);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          state = {
            platform: saved.platform || 'gumroad',
            feePct: toNumber(saved.feePct),
            feeFixed: toNumber(saved.feeFixed),
            currency: CURRENCIES.indexOf(saved.currency) >= 0 ? saved.currency : 'USD',
            price: saved.price || '',
            taxPct: toNumber(saved.taxPct),
            taxIncluded: saved.taxIncluded !== false,
            cost: saved.cost || '',
            target: saved.target || '',
            units: saved.units || ''
          };
          if (platformEl) { platformEl.value = state.platform; }
          if ($('mg-fee-pct')) { $('mg-fee-pct').value = String(state.feePct); }
          if ($('mg-fee-fixed')) { $('mg-fee-fixed').value = String(state.feeFixed); }
          if (curEl) { curEl.value = state.currency; }
          if ($('mg-price')) { $('mg-price').value = state.price; }
          if ($('mg-tax-pct')) { $('mg-tax-pct').value = String(state.taxPct); }
          if (taxChk) { taxChk.checked = state.taxIncluded; }
          if ($('mg-cost')) { $('mg-cost').value = state.cost; }
          if ($('mg-target')) { $('mg-target').value = state.target; }
          if ($('mg-units')) { $('mg-units').value = state.units; }
          for (var k = 0; k < PLATFORM_PRESETS.length; k++) {
            if (PLATFORM_PRESETS[k].id === state.platform && note) { note.textContent = PLATFORM_PRESETS[k].note; }
          }
        }
      }
    } catch (err) { /* ignore */ }

    render();
  }

  /* ============================================================
     Invoice generator UI
     ============================================================ */

  var INV_STORAGE = 'hyjstudio.global.invoice.v1';

  function isoDate(d) {
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }

  function escAttr(s) {
    return esc(s === undefined || s === null ? '' : String(s)).replace(/\n/g, ' ');
  }

  function initInvoiceGenerator() {
    var rootEl = $('inv-generator');
    if (!rootEl) { return; }

    var today = new Date();
    var plus14 = new Date(today.getTime() + 14 * 86400000);

    function blankItem() { return { description: '', qty: '1', rate: '' }; }

    function defaultState() {
      return {
        fromName: '', fromEmail: '', fromAddress: '',
        toName: '', toEmail: '', toAddress: '',
        number: '', currency: 'USD',
        issue: isoDate(today), due: isoDate(plus14),
        items: [blankItem()],
        taxLabel: 'VAT', taxRate: '0',
        notes: ''
      };
    }

    function exampleState() {
      return {
        fromName: 'Alex Morgan Studio',
        fromEmail: 'hello@alexmorgan.studio',
        fromAddress: '12 Harbour Lane, Bristol BS1 4AA, United Kingdom',
        toName: 'Northwind Coffee Co.',
        toEmail: 'accounts@northwindcoffee.example',
        toAddress: '48 Market Street, Austin, TX 78701, USA',
        number: 'INV-2026-001',
        currency: 'USD',
        issue: isoDate(today), due: isoDate(plus14),
        items: [
          { description: 'Brand identity design — logo, colour palette and typography', qty: '1', rate: '1200' },
          { description: 'Landing page copywriting', qty: '2', rate: '350' },
          { description: 'Social media template set (10 posts)', qty: '1', rate: '250' }
        ],
        taxLabel: 'Sales tax', taxRate: '8.25',
        notes: 'Payment is due within 14 days of the issue date.\nBank transfer: IBAN GB00 AIXM 0000 0000 0000 00 (reference: invoice number)\nOr pay online with the card link sent with this invoice.'
      };
    }

    var state = defaultState();

    var TEXT_BINDINGS = [
      ['inv-from-name', 'fromName'], ['inv-from-email', 'fromEmail'], ['inv-from-address', 'fromAddress'],
      ['inv-to-name', 'toName'], ['inv-to-email', 'toEmail'], ['inv-to-address', 'toAddress'],
      ['inv-number', 'number'], ['inv-issue', 'issue'], ['inv-due', 'due'],
      ['inv-tax-label', 'taxLabel'], ['inv-tax-rate', 'taxRate'], ['inv-notes', 'notes']
    ];

    function syncFields() {
      for (var i = 0; i < TEXT_BINDINGS.length; i++) {
        var el = $(TEXT_BINDINGS[i][0]);
        if (el) { el.value = state[TEXT_BINDINGS[i][1]] === undefined ? '' : state[TEXT_BINDINGS[i][1]]; }
      }
      var curEl = $('inv-currency');
      if (curEl) { curEl.value = state.currency; }
    }

    function save() {
      try { localStorage.setItem(INV_STORAGE, JSON.stringify(state)); } catch (err) { /* ignore */ }
    }

    function renderRows() {
      var box = $('inv-items');
      if (!box) { return; }
      var html = '';
      html += '<div class="inv-row inv-row-head" aria-hidden="true"><span>Description</span><span>Qty</span><span>Unit price</span><span>Amount</span><span></span></div>';
      for (var k = 0; k < state.items.length; k++) {
        var it = state.items[k];
        var c = calcInvoice({ items: [it], currency: state.currency, taxRate: 0 });
        html += '<div class="inv-row" data-row="' + k + '">' +
          '<input class="inv-desc" type="text" data-field="description" autocomplete="off" aria-label="Line item ' + (k + 1) + ' description" placeholder="Item or service description" value="' + escAttr(it.description) + '">' +
          '<input type="text" inputmode="decimal" data-field="qty" autocomplete="off" aria-label="Line item ' + (k + 1) + ' quantity" placeholder="Qty" value="' + escAttr(it.qty) + '">' +
          '<input type="text" inputmode="decimal" data-field="rate" autocomplete="off" aria-label="Line item ' + (k + 1) + ' unit price" placeholder="Unit price" value="' + escAttr(it.rate) + '">' +
          '<span class="inv-amt" data-amt="' + k + '">' + esc(money(c.lines[0].amount, state.currency)) + '</span>' +
          '<button class="inv-remove" type="button" data-remove="' + k + '" aria-label="Remove line item ' + (k + 1) + '" title="Remove line item">×</button>' +
          '</div>';
      }
      box.innerHTML = html;
    }

    function updateAmount(idx) {
      var box = $('inv-items');
      if (!box || !state.items[idx]) { return; }
      var el = box.querySelector('[data-amt="' + idx + '"]');
      if (!el) { return; }
      var c = calcInvoice({ items: [state.items[idx]], currency: state.currency, taxRate: 0 });
      el.textContent = money(c.lines[0].amount, state.currency);
    }

    function multiline(s) {
      var v = String(s || '').trim();
      if (!v) { return ''; }
      return esc(v).replace(/\n/g, '<br>');
    }

    function partyHtml(name, email, address, placeholder) {
      var out = '';
      var n = String(name || '').trim();
      out += '<div class="inv-party-name' + (n ? '' : ' is-empty') + '">' + (n ? esc(n) : esc(placeholder)) + '</div>';
      if (String(email || '').trim()) { out += '<div class="inv-party-line">' + esc(String(email).trim()) + '</div>'; }
      if (String(address || '').trim()) { out += '<div class="inv-party-line">' + multiline(address) + '</div>'; }
      return out;
    }

    function renderPreview() {
      var paper = $('inv-paper');
      if (!paper) { return; }
      var c = calcInvoice({ items: state.items, taxRate: state.taxRate, currency: state.currency });
      var cur = c.currency;
      var label = TAX_LABELS.indexOf(state.taxLabel) >= 0 ? state.taxLabel : 'Tax';
      var num = String(state.number || '').trim();
      var issueTxt = formatDateDisplay(state.issue);
      var dueTxt = formatDateDisplay(state.due);
      var html = '';

      html += '<div class="inv-top">';
      html += '<div><div class="inv-title">INVOICE</div>';
      html += '<div class="inv-num">' + (num ? '#' + esc(num) : '<span class="is-empty">Invoice number</span>') + '</div></div>';
      html += '<div class="inv-meta">';
      html += '<div><span>Issue date</span><strong>' + (issueTxt ? esc(issueTxt) : '—') + '</strong></div>';
      html += '<div><span>Due date</span><strong>' + (dueTxt ? esc(dueTxt) : '—') + '</strong></div>';
      html += '<div><span>Currency</span><strong>' + esc(cur) + '</strong></div>';
      html += '</div></div>';

      html += '<div class="inv-parties">';
      html += '<div><div class="inv-label">From</div>' + partyHtml(state.fromName, state.fromEmail, state.fromAddress, 'Your business name') + '</div>';
      html += '<div><div class="inv-label">Bill to</div>' + partyHtml(state.toName, state.toEmail, state.toAddress, 'Client name') + '</div>';
      html += '</div>';

      html += '<table class="inv-table"><thead><tr><th scope="col">Description</th><th scope="col" class="num">Qty</th><th scope="col" class="num">Unit price</th><th scope="col" class="num">Amount</th></tr></thead><tbody>';
      for (var k = 0; k < c.lines.length; k++) {
        var ln = c.lines[k];
        var hasDesc = String(ln.description).trim() !== '';
        html += '<tr>' +
          '<td>' + (hasDesc ? multiline(ln.description) : '<span class="is-empty">Item description</span>') + '</td>' +
          '<td class="num">' + esc(formatQty(ln.qty)) + '</td>' +
          '<td class="num">' + esc(money(ln.rate, cur)) + '</td>' +
          '<td class="num">' + esc(money(ln.amount, cur)) + '</td></tr>';
      }
      html += '</tbody></table>';

      html += '<div class="inv-totals">';
      html += '<div class="inv-sum"><span>Subtotal</span><span>' + esc(money(c.subtotal, cur)) + '</span></div>';
      html += '<div class="inv-sum"><span>' + esc(label) + ' (' + esc(pctLabel(c.taxRate)) + ')</span><span>' + esc(money(c.tax, cur)) + '</span></div>';
      html += '<div class="inv-sum inv-grand"><span>Total due</span><span>' + esc(money(c.total, cur)) + '</span></div>';
      html += '</div>';

      var notes = String(state.notes || '').trim();
      if (notes) {
        html += '<div class="inv-notes"><div class="inv-label">Notes &amp; payment instructions</div><div>' + multiline(notes) + '</div></div>';
      }
      html += '<div class="inv-foot">Generated with HYJ Studio Tools — free freelance invoice generator</div>';

      paper.innerHTML = html;
      save();
    }

    function applyState() {
      syncFields();
      renderRows();
      renderPreview();
      save();
    }

    // Top-level text / date / select fields
    for (var b = 0; b < TEXT_BINDINGS.length; b++) {
      (function (id, key) {
        var el = $(id);
        if (!el) { return; }
        var evt = (el.tagName === 'SELECT' || el.type === 'date') ? 'change' : 'input';
        el.addEventListener(evt, function () {
          if (key === 'taxRate') {
            var clean = String(el.value || '').replace(/[^0-9.]/g, '');
            var parts = clean.split('.');
            if (parts.length > 2) { clean = parts[0] + '.' + parts.slice(1).join(''); }
            if (clean !== el.value) { el.value = clean; }
            state.taxRate = clean;
          } else {
            state[key] = el.value;
          }
          renderPreview();
          save();
        });
      })(TEXT_BINDINGS[b][0], TEXT_BINDINGS[b][1]);
    }

    var curEl = $('inv-currency');
    if (curEl) {
      curEl.addEventListener('change', function () {
        state.currency = INVOICE_CURRENCIES.indexOf(curEl.value) >= 0 ? curEl.value : 'USD';
        renderRows();
        renderPreview();
        save();
      });
    }

    // Line item rows (delegated)
    var itemsBox = $('inv-items');
    if (itemsBox) {
      itemsBox.addEventListener('input', function (e) {
        var t = e.target;
        var field = t && t.getAttribute ? t.getAttribute('data-field') : null;
        if (!field) { return; }
        var rowEl = t.closest ? t.closest('[data-row]') : null;
        if (!rowEl) { return; }
        var idx = Number(rowEl.getAttribute('data-row'));
        if (!state.items[idx]) { return; }
        if (field === 'qty' || field === 'rate') {
          var clean = String(t.value || '').replace(/[^0-9.]/g, '');
          var parts = clean.split('.');
          if (parts.length > 2) { clean = parts[0] + '.' + parts.slice(1).join(''); }
          if (clean !== t.value) { t.value = clean; }
        }
        state.items[idx][field] = t.value;
        if (field === 'qty' || field === 'rate') { updateAmount(idx); }
        renderPreview();
        save();
      });

      itemsBox.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-remove]') : null;
        if (!btn) { return; }
        var idx = Number(btn.getAttribute('data-remove'));
        if (state.items.length <= 1) {
          state.items[0] = blankItem();
        } else {
          state.items.splice(idx, 1);
        }
        renderRows();
        renderPreview();
        save();
      });
    }

    var addBtn = $('inv-add-item');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        if (state.items.length >= 60) { return; }
        state.items.push(blankItem());
        renderRows();
        renderPreview();
        save();
        if (itemsBox) {
          var rows = itemsBox.querySelectorAll('[data-row]');
          var last = rows[rows.length - 1];
          var inp = last ? last.querySelector('[data-field="description"]') : null;
          if (inp) { inp.focus(); }
        }
      });
    }

    var printBtn = $('inv-print');
    if (printBtn) {
      printBtn.addEventListener('click', function () {
        renderPreview();
        window.print();
      });
    }

    if (window.addEventListener) {
      window.addEventListener('beforeprint', function () { renderPreview(); });
    }

    var exBtn = $('inv-example');
    if (exBtn) {
      exBtn.addEventListener('click', function () {
        state = exampleState();
        applyState();
      });
    }

    var resetBtn = $('inv-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state = defaultState();
        applyState();
      });
    }

    // Restore saved state
    try {
      var raw = localStorage.getItem(INV_STORAGE);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          var restored = defaultState();
          for (var key in restored) {
            if (!Object.prototype.hasOwnProperty.call(restored, key) || key === 'items') { continue; }
            if (saved[key] !== undefined && saved[key] !== null) { restored[key] = String(saved[key]); }
          }
          if (INVOICE_CURRENCIES.indexOf(restored.currency) < 0) { restored.currency = 'USD'; }
          if (TAX_LABELS.indexOf(restored.taxLabel) < 0) { restored.taxLabel = 'VAT'; }
          if (Array.isArray(saved.items) && saved.items.length) {
            restored.items = [];
            for (var j = 0; j < saved.items.length && j < 60; j++) {
              var si = saved.items[j] || {};
              restored.items.push({
                description: si.description === undefined || si.description === null ? '' : String(si.description),
                qty: si.qty === undefined || si.qty === null ? '' : String(si.qty),
                rate: si.rate === undefined || si.rate === null ? '' : String(si.rate)
              });
            }
          }
          if (!restored.items.length) { restored.items = [blankItem()]; }
          state = restored;
        }
      }
    } catch (err) { /* ignore */ }

    applyState();
  }

  /* ============================================================
     Etsy / marketplace fee calculator UI
     ============================================================ */

  var ET_STORAGE = 'hyjstudio.global.etsyfee.v1';
  var ET_COMPARE_SHORT = {
    etsy: 'Etsy (standard)', 'etsy-ads15': 'Etsy + Offsite Ads 15%', 'etsy-ads12': 'Etsy + Offsite Ads 12%',
    gumroad: 'Gumroad (direct)', stripe: 'Stripe (direct)', paypal: 'PayPal (direct)'
  };

  function fmtPct1(v) {
    return (Math.round((Number(v) || 0) * 10) / 10).toFixed(1) + '%';
  }

  function fmtInt(n) {
    return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US');
  }

  function etFeeText(p, currency) {
    if (!p) { return ''; }
    if (p.id === 'etsy' || p.id === 'etsy-ads15' || p.id === 'etsy-ads12') {
      return '6.5% + 3% + ' + money(0.45, currency) + (p.offsitePct > 0 ? ' + ' + p.offsitePct + '% ads' : '');
    }
    if (p.id === 'gumroad') {
      return '10% + ' + money(0.50, currency) + ' + 2.9% + ' + money(0.30, currency);
    }
    return pctLabel(p.platformPct + p.processingPct) + ' + ' + money(p.listingFee + p.processingFixed, currency);
  }

  function initMarketplaceCalc() {
    var rootEl = $('et-calc');
    if (!rootEl) { return; }

    function defaultState() {
      return {
        preset: 'etsy', currency: 'USD', price: '24', cost: '0',
        platformPct: 6.5, listingFee: 0.20, processingPct: 3, processingFixed: 0.25, offsitePct: 0
      };
    }
    var state = defaultState();

    function readInputs() {
      state.preset = $('et-preset') ? $('et-preset').value : state.preset;
      state.currency = $('et-currency') ? $('et-currency').value : state.currency;
      state.price = $('et-price') ? $('et-price').value : state.price;
      state.cost = $('et-cost') ? $('et-cost').value : state.cost;
      state.platformPct = $('et-platform-pct') ? toNumber($('et-platform-pct').value) : state.platformPct;
      state.listingFee = $('et-listing') ? toNumber($('et-listing').value) : state.listingFee;
      state.processingPct = $('et-proc-pct') ? toNumber($('et-proc-pct').value) : state.processingPct;
      state.processingFixed = $('et-proc-fixed') ? toNumber($('et-proc-fixed').value) : state.processingFixed;
      state.offsitePct = $('et-offsite-pct') ? toNumber($('et-offsite-pct').value) : state.offsitePct;
    }

    function save() {
      try { localStorage.setItem(ET_STORAGE, JSON.stringify(state)); } catch (err) { /* ignore */ }
    }

    function applyPreset(id) {
      var p = marketplacePreset(id);
      if (!p) { return; }
      if ($('et-preset-note')) { $('et-preset-note').textContent = p.note; }
      if (id !== 'custom') {
        if ($('et-platform-pct')) { $('et-platform-pct').value = String(p.platformPct); }
        if ($('et-listing')) { $('et-listing').value = String(p.listingFee); }
        if ($('et-proc-pct')) { $('et-proc-pct').value = String(p.processingPct); }
        if ($('et-proc-fixed')) { $('et-proc-fixed').value = String(p.processingFixed); }
        if ($('et-offsite-pct')) { $('et-offsite-pct').value = String(p.offsitePct); }
      }
      render();
    }

    function renderCompare(r) {
      var body = $('et-compare-body');
      if (!body) { return; }
      var currency = state.currency || 'USD';
      var cap = $('et-compare-caption');
      if (cap) {
        cap.textContent = 'Example only — at a ' + money(r.price, currency) + ' sale price and ' + money(r.cost, currency) + ' product cost · US seller rates, December 2026';
      }
      var rows = compareMarketplaces(state.price, state.cost);
      var out = '';
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var p = marketplacePreset(row.id);
        var cls = row.id === state.preset ? ' class="is-highlight"' : '';
        out += '<tr' + cls + '><td>' + esc(ET_COMPARE_SHORT[row.id] || row.id) + '</td>' +
          '<td>' + esc(etFeeText(p, currency)) + '</td>' +
          '<td class="num">' + esc(money(row.fee, currency)) + '</td>' +
          '<td class="num">' + esc(money(row.profit, currency)) + '</td>' +
          '<td class="num">' + esc(fmtPct1(row.effectivePct)) + '</td>' +
          '<td class="num">' + (row.breakEven !== null ? esc(money(row.breakEven, currency)) : '—') + '</td></tr>';
      }
      body.innerHTML = out;
    }

    function render() {
      readInputs();
      var currency = state.currency || 'USD';
      if ($('et-currency-tag')) { $('et-currency-tag').textContent = currency; }
      var r = calcMarketplaceFee({
        price: state.price, cost: state.cost,
        platformPct: state.platformPct, listingFee: state.listingFee,
        processingPct: state.processingPct, processingFixed: state.processingFixed, offsitePct: state.offsitePct
      });

      var box = $('et-result');
      if (box) {
        var isLoss = r.profit < 0;
        var tone = isLoss ? ' is-red' : (r.price > 0 ? ' is-green' : '');
        var html = '';
        html += '<span class="g-result-badge' + tone + '">' + (isLoss ? 'Loss per sale' : 'Net profit per sale') + '</span>';
        html += '<p class="g-result-label">What you keep per sale</p>';
        html += '<p class="g-result-amount' + tone + '">' + esc(money(r.profit, currency)) + '</p>';
        html += '<p class="g-result-sub">' +
          (r.price > 0
            ? 'Effective fee ' + esc(fmtPct1(r.effectivePct)) + ' of a ' + esc(money(r.price, currency)) + ' sale · margin ' + esc(fmtPct1(r.marginPct))
            : 'Enter a sale price to see your profit per sale.') +
          '</p>';

        html += '<ul class="g-breakdown">';
        html += '<li><span class="k">Sale price <small>What the buyer pays</small></span><span class="v">' + esc(money(r.price, currency)) + '</span></li>';
        html += '<li><span class="k">Platform / transaction fee <small>' + esc(pctLabel(r.platformPct)) + ' of the sale price</small></span><span class="v minus">− ' + esc(money(r.platformFee, currency)) + '</span></li>';
        html += '<li><span class="k">Listing / flat fee <small>' + esc(money(r.listingFee, currency)) + ' per sale</small></span><span class="v minus">− ' + esc(money(r.listing, currency)) + '</span></li>';
        html += '<li><span class="k">Payment processing <small>' + esc(pctLabel(r.processingPct)) + ' + ' + esc(money(r.processingFixed, currency)) + '</small></span><span class="v minus">− ' + esc(money(r.processingFee, currency)) + '</span></li>';
        if (r.offsitePct > 0) {
          html += '<li><span class="k">Offsite Ads <small>' + esc(pctLabel(r.offsitePct)) + ' of the order' + (r.offsiteCapped ? ' — capped at ' + esc(money(100, currency)) : '') + '</small></span><span class="v minus">− ' + esc(money(r.offsiteFee, currency)) + '</span></li>';
        }
        html += '<li><span class="k">Product cost <small>Materials, packaging or delivery per sale</small></span><span class="v minus">− ' + esc(money(r.cost, currency)) + '</span></li>';
        html += '<li><span class="k">Total fees <small>' + esc(fmtPct1(r.effectivePct)) + ' effective fee rate</small></span><span class="v">' + esc(money(r.fee, currency)) + '</span></li>';
        html += '<li class="total"><span class="k">Net profit per sale</span><span class="v">' + esc(money(r.profit, currency)) + '</span></li>';
        html += '</ul>';

        if (r.breakEven !== null) {
          html += '<div class="g-callout"><strong>Break-even price: ' + esc(money(r.breakEven, currency)) + '.</strong> Below this price the fixed fees and product cost swallow the whole sale. Treat it as your floor, then add the profit you want on top.</div>';
        }
        if (isLoss) {
          html += '<div class="g-callout is-amber"><strong>You would lose money at this price.</strong> Raise your price above ' + (r.breakEven !== null ? esc(money(r.breakEven, currency)) : 'break-even') + ' or lower your fees.</div>';
        }
        html += '<div class="g-callout">Estimates use the rates you entered (US seller rates, checked December 2026). Sales tax and VAT collected by Etsy or Gumroad as marketplace facilitator or merchant of record are not seller costs and are not shown. Nothing is sent to a server.</div>';
        box.innerHTML = html;
      }

      renderCompare(r);
      save();
    }

    var presetEl = $('et-preset');
    if (presetEl) {
      presetEl.addEventListener('change', function () {
        state.preset = presetEl.value;
        applyPreset(presetEl.value);
      });
    }

    ['et-price', 'et-cost', 'et-platform-pct', 'et-listing', 'et-proc-pct', 'et-proc-fixed', 'et-offsite-pct'].forEach(function (id) {
      var el = $(id);
      if (el) {
        el.addEventListener('input', function () {
          var v = String(el.value).replace(/[^0-9.]/g, '');
          if (v !== el.value) { el.value = v; }
          render();
        });
      }
    });
    var curEl = $('et-currency');
    if (curEl) { curEl.addEventListener('change', render); }

    var exBtn = $('et-example');
    if (exBtn) {
      exBtn.addEventListener('click', function () {
        if ($('et-currency')) { $('et-currency').value = 'USD'; }
        if ($('et-price')) { $('et-price').value = '24'; }
        if ($('et-cost')) { $('et-cost').value = '0'; }
        if (presetEl) { presetEl.value = 'etsy'; }
        state.preset = 'etsy';
        applyPreset('etsy');
      });
    }
    var adsBtn = $('et-example-ads');
    if (adsBtn) {
      adsBtn.addEventListener('click', function () {
        if ($('et-currency')) { $('et-currency').value = 'USD'; }
        if ($('et-price')) { $('et-price').value = '24'; }
        if ($('et-cost')) { $('et-cost').value = '0'; }
        if (presetEl) { presetEl.value = 'etsy-ads15'; }
        state.preset = 'etsy-ads15';
        applyPreset('etsy-ads15');
      });
    }

    var copyBtn = $('et-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        readInputs();
        var currency = state.currency || 'USD';
        var r = calcMarketplaceFee({
          price: state.price, cost: state.cost,
          platformPct: state.platformPct, listingFee: state.listingFee,
          processingPct: state.processingPct, processingFixed: state.processingFixed, offsitePct: state.offsitePct
        });
        var lines = [
          '[HYJ Studio] Etsy / marketplace fee calculation',
          '- Sale price: ' + money(r.price, currency),
          '- Platform / transaction fee: ' + money(r.platformFee, currency) + ' (' + pctLabel(r.platformPct) + ')',
          '- Listing / flat fee: ' + money(r.listing, currency),
          '- Payment processing: ' + money(r.processingFee, currency) + ' (' + pctLabel(r.processingPct) + ' + ' + money(r.processingFixed, currency) + ')',
          '- Offsite Ads: ' + money(r.offsiteFee, currency) + ' (' + pctLabel(r.offsitePct) + ')',
          '- Product cost: ' + money(r.cost, currency),
          '=> Total fees: ' + money(r.fee, currency) + ' (' + fmtPct1(r.effectivePct) + ' effective rate)',
          '=> Net profit per sale: ' + money(r.profit, currency) + ' (' + fmtPct1(r.marginPct) + ' margin)',
          r.breakEven !== null ? '=> Break-even price: ' + money(r.breakEven, currency) : '=> Break-even: not available with these rates',
          'Estimates only — confirm current fees with your platform.'
        ];
        copyText(lines.join('\n'), copyBtn);
      });
    }

    var resetBtn = $('et-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state = defaultState();
        state.price = '';
        state.cost = '';
        if ($('et-currency')) { $('et-currency').value = 'USD'; }
        if ($('et-price')) { $('et-price').value = ''; }
        if ($('et-cost')) { $('et-cost').value = ''; }
        if (presetEl) { presetEl.value = 'etsy'; }
        applyPreset('etsy');
      });
    }

    // Restore saved state
    try {
      var raw = localStorage.getItem(ET_STORAGE);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          var p0 = marketplacePreset(saved.preset) ? saved.preset : 'etsy';
          state = {
            preset: p0,
            currency: CURRENCIES.indexOf(saved.currency) >= 0 ? saved.currency : 'USD',
            price: saved.price === undefined || saved.price === null ? '' : String(saved.price),
            cost: saved.cost === undefined || saved.cost === null ? '' : String(saved.cost),
            platformPct: toNumber(saved.platformPct), listingFee: toNumber(saved.listingFee),
            processingPct: toNumber(saved.processingPct), processingFixed: toNumber(saved.processingFixed),
            offsitePct: toNumber(saved.offsitePct)
          };
          if (presetEl) { presetEl.value = state.preset; }
          if (curEl) { curEl.value = state.currency; }
          if ($('et-price')) { $('et-price').value = state.price; }
          if ($('et-cost')) { $('et-cost').value = state.cost; }
          if ($('et-platform-pct')) { $('et-platform-pct').value = String(state.platformPct); }
          if ($('et-listing')) { $('et-listing').value = String(state.listingFee); }
          if ($('et-proc-pct')) { $('et-proc-pct').value = String(state.processingPct); }
          if ($('et-proc-fixed')) { $('et-proc-fixed').value = String(state.processingFixed); }
          if ($('et-offsite-pct')) { $('et-offsite-pct').value = String(state.offsitePct); }
        }
      }
    } catch (err) { /* ignore */ }

    var activePreset = marketplacePreset(state.preset) || marketplacePreset('etsy');
    if ($('et-preset-note') && activePreset) { $('et-preset-note').textContent = activePreset.note; }
    render();
  }

  /* ============================================================
     Freelance rate calculator UI
     ============================================================ */

  var FR_STORAGE = 'hyjstudio.global.freelancerate.v1';

  function initFreelanceCalc() {
    var rootEl = $('fr-calc');
    if (!rootEl) { return; }

    function defaultState() {
      return {
        currency: 'USD', target: '60000', tax: '30', expenses: '6000',
        vacation: '4', hours: '40', util: '60', retainerHours: '20'
      };
    }
    var state = defaultState();

    function readInputs() {
      state.currency = $('fr-currency') ? $('fr-currency').value : state.currency;
      state.target = $('fr-target') ? $('fr-target').value : state.target;
      state.tax = $('fr-tax') ? $('fr-tax').value : state.tax;
      state.expenses = $('fr-expenses') ? $('fr-expenses').value : state.expenses;
      state.vacation = $('fr-vacation') ? $('fr-vacation').value : state.vacation;
      state.hours = $('fr-hours') ? $('fr-hours').value : state.hours;
      state.util = $('fr-util') ? $('fr-util').value : state.util;
      state.retainerHours = $('fr-retainer-hours') ? $('fr-retainer-hours').value : state.retainerHours;
    }

    function save() {
      try { localStorage.setItem(FR_STORAGE, JSON.stringify(state)); } catch (err) { /* ignore */ }
    }

    function render() {
      readInputs();
      var currency = state.currency || 'USD';
      if ($('fr-currency-tag')) { $('fr-currency-tag').textContent = currency; }
      var r = calcFreelanceRate({
        targetNet: state.target, taxPct: state.tax, expenses: state.expenses,
        vacationWeeks: state.vacation, hoursPerWeek: state.hours,
        utilizationPct: state.util, retainerHours: state.retainerHours
      });

      var box = $('fr-result');
      if (box) {
        var html = '';
        html += '<span class="g-result-badge' + (r.feasible ? ' is-green' : ' is-red') + '">Minimum hourly rate</span>';
        html += '<p class="g-result-label">Charge at least this per billable hour</p>';
        html += '<p class="g-result-amount' + (r.feasible ? ' is-green' : ' is-red') + '">' + (r.hourly !== null ? esc(money(r.hourly, currency)) : '—') + '</p>';
        html += '<p class="g-result-sub">' + (r.feasible
          ? 'To take home ' + esc(money(r.targetNet, currency)) + ' after a ' + esc(pctLabel(r.taxPct)) + ' tax rate, with ' + esc(money(r.expenses, currency)) + ' of expenses and ' + esc(pctLabel(r.utilizationPct)) + ' billable utilization.'
          : 'A 100% tax rate leaves nothing to invoice. Lower the tax rate to calculate a rate.') + '</p>';

        html += '<ul class="g-breakdown">';
        html += '<li><span class="k">Target annual take-home <small>After income tax and contributions</small></span><span class="v">' + esc(money(r.targetNet, currency)) + '</span></li>';
        html += '<li><span class="k">Business expenses <small>Software, equipment, insurance, fees</small></span><span class="v plus">+ ' + esc(money(r.expenses, currency)) + '</span></li>';
        html += '<li><span class="k">Tax buffer <small>' + esc(pctLabel(r.taxPct)) + ' of revenue invoiced</small></span><span class="v plus">+ ' + esc(r.taxBuffer !== null ? money(r.taxBuffer, currency) : '—') + '</span></li>';
        html += '<li class="total"><span class="k">Annual revenue to invoice</span><span class="v">' + esc(r.revenueNeeded !== null ? money(r.revenueNeeded, currency) : '—') + '</span></li>';
        html += '<li><span class="k">Working weeks <small>52 − ' + esc(fmtInt(r.vacationWeeks)) + ' vacation weeks</small></span><span class="v">' + esc(fmtInt(r.workingWeeks)) + ' wks</span></li>';
        html += '<li><span class="k">Billable hours per year <small>' + esc(fmtInt(r.hoursPerWeek)) + ' h/wk × ' + esc(pctLabel(r.utilizationPct)) + ' utilization</small></span><span class="v">' + esc(fmtInt(r.billableHours)) + ' h</span></li>';
        html += '<li><span class="k">Effective rate on all working hours <small>For comparison only — includes non-billable time</small></span><span class="v">' + (r.allHoursRate !== null ? esc(money(r.allHoursRate, currency)) + '/h' : '—') + '</span></li>';
        html += '</ul>';

        if (r.feasible) {
          html += '<div class="g-stat-row">';
          html += '<div class="g-stat"><span class="label">Day rate</span><span class="value">' + esc(money(r.dayRate, currency)) + '</span><span class="sub">' + esc(fmtInt(r.hoursPerDay)) + ' h billable day</span></div>';
          html += '<div class="g-stat"><span class="label">Monthly retainer</span><span class="value">' + esc(money(r.retainer, currency)) + '</span><span class="sub">' + esc(fmtInt(r.retainerHours)) + ' h / month</span></div>';
          html += '<div class="g-stat"><span class="label">Monthly target</span><span class="value">' + esc(r.monthlyRevenue !== null ? money(r.monthlyRevenue, currency) : '—') + '</span><span class="sub">revenue to invoice</span></div>';
          html += '</div>';
          html += '<div class="g-callout"><strong>This is your floor, not your quote.</strong> Add a 10–20% buffer for scope changes, slow payers and unpaid extras, and round up to a clean number.</div>';
        }
        html += '<div class="g-callout">Revenue needed = (take-home + expenses) ÷ (1 − tax rate). Hourly rate = revenue needed ÷ (working weeks × hours per week × utilization). Nothing is sent to a server.</div>';
        box.innerHTML = html;
      }
      save();
    }

    ['fr-target', 'fr-tax', 'fr-expenses', 'fr-vacation', 'fr-hours', 'fr-util', 'fr-retainer-hours'].forEach(function (id) {
      var el = $(id);
      if (el) {
        el.addEventListener('input', function () {
          var v = String(el.value).replace(/[^0-9.]/g, '');
          if (v !== el.value) { el.value = v; }
          render();
        });
      }
    });
    var curEl = $('fr-currency');
    if (curEl) { curEl.addEventListener('change', render); }

    var exBtn = $('fr-example');
    if (exBtn) {
      exBtn.addEventListener('click', function () {
        state = defaultState();
        if (curEl) { curEl.value = 'USD'; }
        if ($('fr-target')) { $('fr-target').value = '60000'; }
        if ($('fr-tax')) { $('fr-tax').value = '30'; }
        if ($('fr-expenses')) { $('fr-expenses').value = '6000'; }
        if ($('fr-vacation')) { $('fr-vacation').value = '4'; }
        if ($('fr-hours')) { $('fr-hours').value = '40'; }
        if ($('fr-util')) { $('fr-util').value = '60'; }
        if ($('fr-retainer-hours')) { $('fr-retainer-hours').value = '20'; }
        render();
      });
    }

    var copyBtn = $('fr-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        readInputs();
        var currency = state.currency || 'USD';
        var r = calcFreelanceRate({
          targetNet: state.target, taxPct: state.tax, expenses: state.expenses,
          vacationWeeks: state.vacation, hoursPerWeek: state.hours,
          utilizationPct: state.util, retainerHours: state.retainerHours
        });
        var lines = [
          '[HYJ Studio] Freelance rate calculation',
          '- Target annual take-home: ' + money(r.targetNet, currency),
          '- Tax rate: ' + pctLabel(r.taxPct) + ' | Business expenses: ' + money(r.expenses, currency),
          '- Working weeks: ' + fmtInt(r.workingWeeks) + ' | Hours per week: ' + fmtInt(r.hoursPerWeek) + ' | Billable utilization: ' + pctLabel(r.utilizationPct),
          '- Billable hours per year: ' + fmtInt(r.billableHours) + ' h',
          '=> Annual revenue to invoice: ' + (r.revenueNeeded !== null ? money(r.revenueNeeded, currency) : '—'),
          '=> Minimum hourly rate: ' + (r.hourly !== null ? money(r.hourly, currency) + '/h' : '—'),
          '=> Day rate (' + fmtInt(r.hoursPerDay) + ' h): ' + (r.dayRate !== null ? money(r.dayRate, currency) : '—'),
          '=> Monthly retainer (' + fmtInt(r.retainerHours) + ' h): ' + (r.retainer !== null ? money(r.retainer, currency) : '—'),
          'Estimates only — confirm your tax rate with a qualified adviser.'
        ];
        copyText(lines.join('\n'), copyBtn);
      });
    }

    var resetBtn = $('fr-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state = defaultState();
        state.target = '';
        state.expenses = '';
        if (curEl) { curEl.value = 'USD'; }
        if ($('fr-target')) { $('fr-target').value = ''; }
        if ($('fr-tax')) { $('fr-tax').value = '30'; }
        if ($('fr-expenses')) { $('fr-expenses').value = ''; }
        if ($('fr-vacation')) { $('fr-vacation').value = '4'; }
        if ($('fr-hours')) { $('fr-hours').value = '40'; }
        if ($('fr-util')) { $('fr-util').value = '60'; }
        if ($('fr-retainer-hours')) { $('fr-retainer-hours').value = '20'; }
        render();
      });
    }

    // Restore saved state
    try {
      var raw = localStorage.getItem(FR_STORAGE);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          state = {
            currency: CURRENCIES.indexOf(saved.currency) >= 0 ? saved.currency : 'USD',
            target: saved.target === undefined || saved.target === null ? '' : String(saved.target),
            tax: saved.tax === undefined || saved.tax === null ? '30' : String(saved.tax),
            expenses: saved.expenses === undefined || saved.expenses === null ? '' : String(saved.expenses),
            vacation: saved.vacation === undefined || saved.vacation === null ? '4' : String(saved.vacation),
            hours: saved.hours === undefined || saved.hours === null ? '40' : String(saved.hours),
            util: saved.util === undefined || saved.util === null ? '60' : String(saved.util),
            retainerHours: saved.retainerHours === undefined || saved.retainerHours === null ? '20' : String(saved.retainerHours)
          };
          if (curEl) { curEl.value = state.currency; }
          if ($('fr-target')) { $('fr-target').value = state.target; }
          if ($('fr-tax')) { $('fr-tax').value = state.tax; }
          if ($('fr-expenses')) { $('fr-expenses').value = state.expenses; }
          if ($('fr-vacation')) { $('fr-vacation').value = state.vacation; }
          if ($('fr-hours')) { $('fr-hours').value = state.hours; }
          if ($('fr-util')) { $('fr-util').value = state.util; }
          if ($('fr-retainer-hours')) { $('fr-retainer-hours').value = state.retainerHours; }
        }
      }
    } catch (err) { /* ignore */ }

    render();
  }

  /* ============================================================
     SaaS / subscription cost calculator UI
     ============================================================ */

  var SUB_STORAGE = 'hyjstudio.global.subcost.v1';

  function subPreset(id) {
    for (var i = 0; i < SUBSCRIPTION_PRESETS.length; i++) {
      if (SUBSCRIPTION_PRESETS[i].id === id) { return SUBSCRIPTION_PRESETS[i]; }
    }
    return null;
  }

  function initSubscriptionCalc() {
    var rootEl = $('sub-calc');
    if (!rootEl) { return; }

    function exampleItems() {
      return [
        { name: 'ChatGPT Plus', cost: '20', cycle: 'monthly', cancel: false },
        { name: 'Notion Plus', cost: '10', cycle: 'monthly', cancel: false },
        { name: 'Canva Pro', cost: '15', cycle: 'monthly', cancel: false },
        { name: 'Adobe Creative Cloud', cost: '60', cycle: 'monthly', cancel: false },
        { name: 'Slack Pro', cost: '8', cycle: 'monthly', cancel: false },
        { name: 'Zoom Pro', cost: '16', cycle: 'monthly', cancel: false }
      ];
    }

    function defaultState() {
      return { currency: 'USD', revenue: '5000', growth: '5', items: exampleItems() };
    }

    var state = defaultState();
    var itemsBox = $('sub-items');

    function save() {
      try { localStorage.setItem(SUB_STORAGE, JSON.stringify(state)); } catch (err) { /* ignore */ }
    }

    function readTopInputs() {
      state.currency = $('sub-currency') ? $('sub-currency').value : state.currency;
      state.revenue = $('sub-revenue') ? $('sub-revenue').value : state.revenue;
      state.growth = $('sub-growth') ? $('sub-growth').value : state.growth;
    }

    function syncFields() {
      if ($('sub-currency')) { $('sub-currency').value = state.currency; }
      if ($('sub-revenue')) { $('sub-revenue').value = state.revenue; }
      if ($('sub-growth')) { $('sub-growth').value = state.growth; }
    }

    function renderRows() {
      if (!itemsBox) { return; }
      var currency = CURRENCIES.indexOf(state.currency) >= 0 ? state.currency : 'USD';
      var html = '';
      if (!state.items.length) {
        itemsBox.innerHTML = '<p class="sub-empty">No subscriptions yet — tap a preset above or add a custom tool below.</p>';
        return;
      }
      html += '<div class="sub-row sub-row-head" aria-hidden="true"><span>Cut</span><span>Tool or plan</span><span>Price (' + esc(currency) + ')</span><span>Billed</span><span></span></div>';
      for (var k = 0; k < state.items.length; k++) {
        var it = state.items[k];
        var isCancel = !!it.cancel;
        var nm = it.name || ('Subscription ' + (k + 1));
        html += '<div class="sub-row' + (isCancel ? ' is-cancelled' : '') + '" data-row="' + k + '">' +
          '<input class="sub-check" type="checkbox" data-field="cancel" ' + (isCancel ? 'checked ' : '') + 'aria-label="Mark ' + escAttr(nm) + ' to cancel" title="Tick to see the saving if you cancel">' +
          '<input class="sub-name" type="text" data-field="name" autocomplete="off" aria-label="Subscription ' + (k + 1) + ' name" placeholder="Tool name" value="' + escAttr(it.name) + '">' +
          '<input class="sub-cost" type="text" inputmode="decimal" data-field="cost" autocomplete="off" aria-label="Subscription ' + (k + 1) + ' price" placeholder="0" value="' + escAttr(it.cost) + '">' +
          '<select class="sub-cycle" data-field="cycle" aria-label="Subscription ' + (k + 1) + ' billing cycle">' +
            '<option value="monthly"' + (it.cycle !== 'yearly' ? ' selected' : '') + '>Monthly</option>' +
            '<option value="yearly"' + (it.cycle === 'yearly' ? ' selected' : '') + '>Yearly</option>' +
          '</select>' +
          '<button class="sub-remove" type="button" data-remove="' + k + '" aria-label="Remove subscription ' + (k + 1) + '" title="Remove subscription">×</button>' +
          '</div>';
      }
      itemsBox.innerHTML = html;
    }

    function addPreset(p) {
      var existing = -1;
      for (var k = 0; k < state.items.length; k++) {
        if (String(state.items[k].name || '').trim().toLowerCase() === p.name.toLowerCase()) { existing = k; break; }
      }
      if (existing >= 0) {
        var row = itemsBox ? itemsBox.querySelector('[data-row="' + existing + '"]') : null;
        if (row && row.classList) {
          row.classList.add('is-flash');
          setTimeout(function () { row.classList.remove('is-flash'); }, 900);
        }
        return;
      }
      if (state.items.length >= 40) { return; }
      state.items.push({ name: p.name, cost: String(p.cost), cycle: p.cycle, cancel: false });
      renderRows();
      render();
    }

    function render() {
      readTopInputs();
      var currency = CURRENCIES.indexOf(state.currency) >= 0 ? state.currency : 'USD';
      if ($('sub-currency-tag')) { $('sub-currency-tag').textContent = currency; }
      var r = calcSubscriptions({ items: state.items, revenue: state.revenue, growthPct: state.growth });
      if ($('sub-count')) { $('sub-count').textContent = String(r.count); }

      var box = $('sub-result');
      if (box) {
        var band = subscriptionShareBand(r.revenueSharePct);
        var badgeTone = band === 'healthy' ? ' is-green' : (band === 'watch' ? ' is-amber' : (band === 'heavy' ? ' is-red' : ''));
        var html = '';
        html += '<span class="g-result-badge' + badgeTone + '">Monthly subscription cost</span>';
        html += '<p class="g-result-label">Total software cost per month</p>';
        html += '<p class="g-result-amount">' + esc(money(r.monthlyTotal, currency)) + '</p>';
        html += '<p class="g-result-sub">' + (r.isEmpty
          ? 'Add your first subscription to see your monthly, annual and 5-year totals.'
          : esc(money(r.annualTotal, currency)) + ' a year across ' + r.count + ' tool' + (r.count === 1 ? '' : 's') +
            (band !== null ? ' · ' + esc(pctLabel(r.revenueSharePct)) + ' of your ' + esc(money(r.revenue, currency)) + ' monthly revenue' : '')) + '</p>';

        html += '<ul class="g-breakdown">';
        html += '<li><span class="k">Annual total <small>' + esc(money(r.monthlyTotal, currency)) + ' × 12 months</small></span><span class="v">' + esc(money(r.annualTotal, currency)) + '</span></li>';
        html += '<li><span class="k">5-year total at today\'s prices <small>annual cost × 5 years</small></span><span class="v">' + esc(money(r.fiveYearFlat, currency)) + '</span></li>';
        html += '<li><span class="k">5-year total with ' + esc(pctLabel(r.growthPct)) + ' yearly price rises <small>' + (r.growthPct > 0 ? 'compounded · ' + esc(money(r.growthExtra, currency)) + ' more than flat prices' : 'no price growth assumed') + '</small></span><span class="v">' + esc(money(r.fiveYear, currency)) + '</span></li>';
        if (r.revenueSharePct !== null) {
          html += '<li><span class="k">Share of monthly revenue <small>' + esc(pctLabel(r.revenueSharePct)) + ' of ' + esc(money(r.revenue, currency)) + ' a month</small></span><span class="v">' + esc(pctLabel(r.revenueSharePct)) + '</span></li>';
          html += '<li><span class="k">Revenue needed to cover it <small>at a 20% net margin, per year</small></span><span class="v">' + esc(money(r.coverageAnnual, currency)) + '</span></li>';
        }
        html += '<li><span class="k">Cost per working day <small>annual ÷ 260 working days</small></span><span class="v">' + esc(money(r.perWorkDay, currency)) + '</span></li>';
        html += '<li class="total"><span class="k">5-year projected cost</span><span class="v">' + esc(money(r.fiveYear, currency)) + '</span></li>';
        html += '</ul>';

        html += '<div class="g-stat-row">';
        html += '<div class="g-stat"><span class="label">Monthly</span><span class="value">' + esc(money(r.monthlyTotal, currency)) + '</span><span class="sub">' + r.count + ' tool' + (r.count === 1 ? '' : 's') + '</span></div>';
        html += '<div class="g-stat"><span class="label">Annual</span><span class="value">' + esc(money(r.annualTotal, currency)) + '</span><span class="sub">' + esc(money(r.perWeek, currency)) + ' / week</span></div>';
        html += '<div class="g-stat"><span class="label">5-year total</span><span class="value">' + esc(money(r.fiveYear, currency)) + '</span><span class="sub">' + (r.growthPct > 0 ? 'with ' + esc(pctLabel(r.growthPct)) + ' yearly rises' : 'at today\'s prices') + '</span></div>';
        html += '</div>';

        if (band === 'healthy') {
          html += '<div class="g-callout is-green"><strong>' + esc(pctLabel(r.revenueSharePct)) + ' of monthly revenue — healthy.</strong> Most solo businesses spend under 7% of revenue on software. You have room to keep the tools that earn their keep, but check the list for anything you have not opened in 30 days.</div>';
        } else if (band === 'watch') {
          html += '<div class="g-callout is-amber"><strong>' + esc(pctLabel(r.revenueSharePct)) + ' of monthly revenue — worth a review.</strong> Above about 7% is where subscriptions start to crowd out profit. Tick the tools you could live without on the left to see what cancelling gives back.</div>';
        } else if (band === 'heavy') {
          html += '<div class="g-callout is-red"><strong>' + esc(pctLabel(r.revenueSharePct)) + ' of monthly revenue — heavy.</strong> Software is taking a large slice of every sale. Cancel duplicates, downgrade to free tiers and switch to annual billing where you are sure you will stay.</div>';
        }

        if (r.cancelCount > 0) {
          var names = [];
          for (var s = 0; s < r.sorted.length; s++) {
            if (r.sorted[s].cancel && r.sorted[s].monthly > 0) { names.push(r.sorted[s].name || 'Unnamed tool'); }
          }
          html += '<div class="g-callout is-green"><strong>Cancel ' + r.cancelCount + ' tool' + (r.cancelCount === 1 ? '' : 's') + ' → +' + esc(money(r.cancelAnnual, currency)) + ' to profit per year.</strong> ' +
            'Cutting ' + esc(names.join(', ')) + ' saves ' + esc(money(r.cancelMonthly, currency)) + ' a month · ' + esc(money(r.cancelAnnual, currency)) + ' a year · ' + esc(money(r.cancelFiveYear, currency)) + ' over 5 years with price rises. ' +
            'Your bill drops to ' + esc(money(r.newMonthly, currency)) + ' a month' +
            (r.newRevenueSharePct !== null ? ' (' + esc(pctLabel(r.newRevenueSharePct)) + ' of revenue)' : '') +
            '. Subscriptions are a business expense, so the saving flows straight to profit before tax.</div>';
        }

        if (r.count >= 2) {
          var itemsTxt = [];
          for (var t2 = 0; t2 < r.topSpenders.length; t2++) {
            var sp = r.topSpenders[t2];
            itemsTxt.push((sp.name || 'Unnamed') + ' ' + money(sp.monthly, currency) + '/mo (' + pctLabel(Math.round(sp.sharePct * 10) / 10) + ')');
          }
          html += '<div class="g-callout"><strong>Where the money goes:</strong> ' + esc(itemsTxt.join(' · ')) + '.</div>';
        }

        html += '<div class="g-callout">Monthly total = sum of monthly prices + annual prices ÷ 12. 5-year total = annual cost × (1 + (1+g) + (1+g)² + (1+g)³ + (1+g)⁴), where g is the yearly price rise. Everything is calculated in your browser — nothing is sent to a server.</div>';

        box.innerHTML = html;
      }
      save();
    }

    var chips = rootEl.querySelectorAll('[data-preset]');
    for (var c = 0; c < chips.length; c++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var p = subPreset(btn.getAttribute('data-preset'));
          if (p) { addPreset(p); }
        });
      })(chips[c]);
    }

    if (itemsBox) {
      itemsBox.addEventListener('input', function (e) {
        var t = e.target;
        var field = t && t.getAttribute ? t.getAttribute('data-field') : null;
        if (field !== 'name' && field !== 'cost') { return; }
        var rowEl = t.closest ? t.closest('[data-row]') : null;
        if (!rowEl) { return; }
        var idx = Number(rowEl.getAttribute('data-row'));
        if (!state.items[idx]) { return; }
        if (field === 'cost') {
          var clean = String(t.value || '').replace(/[^0-9.]/g, '');
          var parts = clean.split('.');
          if (parts.length > 2) { clean = parts[0] + '.' + parts.slice(1).join(''); }
          if (clean !== t.value) { t.value = clean; }
          state.items[idx].cost = clean;
        } else {
          state.items[idx].name = t.value;
        }
        render();
      });

      itemsBox.addEventListener('change', function (e) {
        var t = e.target;
        var field = t && t.getAttribute ? t.getAttribute('data-field') : null;
        if (field !== 'cancel' && field !== 'cycle') { return; }
        var rowEl = t.closest ? t.closest('[data-row]') : null;
        if (!rowEl) { return; }
        var idx = Number(rowEl.getAttribute('data-row'));
        if (!state.items[idx]) { return; }
        if (field === 'cancel') {
          state.items[idx].cancel = !!t.checked;
          if (rowEl.classList) { rowEl.classList.toggle('is-cancelled', !!t.checked); }
        } else {
          state.items[idx].cycle = t.value === 'yearly' ? 'yearly' : 'monthly';
        }
        render();
      });

      itemsBox.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-remove]') : null;
        if (!btn) { return; }
        var idx = Number(btn.getAttribute('data-remove'));
        if (isNaN(idx) || !state.items[idx]) { return; }
        state.items.splice(idx, 1);
        renderRows();
        render();
      });
    }

    ['sub-revenue', 'sub-growth'].forEach(function (id) {
      var el = $(id);
      if (el) {
        el.addEventListener('input', function () {
          var v = String(el.value).replace(/[^0-9.]/g, '');
          if (v !== el.value) { el.value = v; }
          render();
        });
      }
    });
    var curEl = $('sub-currency');
    if (curEl) {
      curEl.addEventListener('change', function () {
        state.currency = curEl.value;
        renderRows();
        render();
      });
    }

    var addBtn = $('sub-add');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        if (state.items.length >= 40) { return; }
        state.items.push({ name: '', cost: '', cycle: 'monthly', cancel: false });
        renderRows();
        render();
        if (itemsBox) {
          var rows = itemsBox.querySelectorAll('[data-row]');
          var last = rows[rows.length - 1];
          var inp = last ? last.querySelector('[data-field="name"]') : null;
          if (inp) { inp.focus(); }
        }
      });
    }

    var exBtn = $('sub-example');
    if (exBtn) {
      exBtn.addEventListener('click', function () {
        state = defaultState();
        syncFields();
        renderRows();
        render();
      });
    }

    var copyBtn = $('sub-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        readTopInputs();
        var currency = CURRENCIES.indexOf(state.currency) >= 0 ? state.currency : 'USD';
        var r = calcSubscriptions({ items: state.items, revenue: state.revenue, growthPct: state.growth });
        var lines = [
          '[HYJ Studio] SaaS & subscription cost calculation',
          '- Subscriptions: ' + r.count,
          '- Monthly total: ' + money(r.monthlyTotal, currency),
          '- Annual total: ' + money(r.annualTotal, currency),
          '- 5-year total (today\'s prices): ' + money(r.fiveYearFlat, currency),
          '- 5-year total (' + pctLabel(r.growthPct) + ' yearly price rises): ' + money(r.fiveYear, currency),
          r.revenueSharePct !== null ? '- Share of monthly revenue: ' + pctLabel(r.revenueSharePct) + ' of ' + money(r.revenue, currency) : null,
          r.cancelCount > 0 ? '- Cancel ' + r.cancelCount + ' tools: save ' + money(r.cancelMonthly, currency) + '/mo = ' + money(r.cancelAnnual, currency) + '/yr = ' + money(r.cancelFiveYear, currency) + ' over 5 years (new bill ' + money(r.newMonthly, currency) + '/mo)' : null,
          'Estimates only — confirm current prices in each tool\'s billing settings.'
        ].filter(function (x) { return x !== null; });
        copyText(lines.join('\n'), copyBtn);
      });
    }

    var resetBtn = $('sub-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state = { currency: 'USD', revenue: '', growth: '5', items: [] };
        syncFields();
        renderRows();
        render();
      });
    }

    try {
      var raw = localStorage.getItem(SUB_STORAGE);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          var restored = defaultState();
          restored.currency = CURRENCIES.indexOf(saved.currency) >= 0 ? saved.currency : 'USD';
          restored.revenue = saved.revenue === undefined || saved.revenue === null ? '' : String(saved.revenue);
          restored.growth = saved.growth === undefined || saved.growth === null ? '5' : String(saved.growth);
          restored.items = [];
          if (Array.isArray(saved.items)) {
            for (var j = 0; j < saved.items.length && j < 40; j++) {
              var si = saved.items[j] || {};
              restored.items.push({
                name: si.name === undefined || si.name === null ? '' : String(si.name),
                cost: si.cost === undefined || si.cost === null ? '' : String(si.cost),
                cycle: si.cycle === 'yearly' ? 'yearly' : 'monthly',
                cancel: si.cancel === true || si.cancel === 'true'
              });
            }
          }
          state = restored;
        }
      }
    } catch (err) { /* ignore */ }

    syncFields();
    renderRows();
    render();
  }

  function init() {
    initTheme();
    initVatCalc();
    initMarginCalc();
    initMarketplaceCalc();
    initFreelanceCalc();
    initSubscriptionCalc();
    initInvoiceGenerator();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})(typeof globalThis !== 'undefined' ? globalThis : this);
