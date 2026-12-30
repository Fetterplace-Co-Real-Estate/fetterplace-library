/* Fetterplace CMA Engine v1
 * One source of truth for the comparison models. Runs in the CMA Wizard page and in
 * node (the /cma skill runs `node run_engine.js cma.json`). Pure functions, no I/O.
 *
 * Method (see Method tab in the Wizard for sources):
 *  1. Comp selection score: similarity across location, time, size, age, lot, features.
 *  2. Market-derived rates: hedonic regression on the market set when the data supports it,
 *     GLA sensitivity (rate that tightens the adjusted range), else price-scaled fallbacks.
 *  3. Sequential grid adjustments in appraisal order: concessions -> time -> location -> physical.
 *  4. Reconciliation weighted by gross adjustment, recency, distance and status.
 *  5. Confidence score, value range, and a pricing strategy keyed to months of inventory.
 */
(function (root) {
  "use strict";

  const DEFAULT_PARAMS = {
    effectiveDate: null,          // ISO date; defaults to today
    monthlyTrendPct: 0,           // market change per month, e.g. -0.3 = -0.3%/mo
    saleToList: 0.99,             // area sold/list ratio, used to project actives & pendings
    monthsInventory: 3.2,
    medianDom: 20,
    mortgageRate: 6.25,           // for HOA dues -> price equivalence
    rural: false,                 // relaxes distance expectations
    landShare: 0.25,              // share of typical price attributable to site
    contractLagDays: 35,          // contract date assumed this many days before close if unknown
    glaThresholdSf: 50            // no GLA adjustment below this difference
  };

  // Rates are either a $ amount or a % of the comp price (pct: true). `src` explains origin.
  function fallbackRates(m) {
    const P = m.medianPrice || 550000, PSF = m.medianPpsf || 310;
    return {
      gla:        { v: round(PSF * 0.38, 1), unit: "$/sf",    src: "fallback: 38% of area median $/sf (contributory, not average $/sf)" },
      bathFull:   { v: round(P * 0.022, -2), unit: "$",       src: "fallback: 2.2% of median price" },
      bathHalf:   { v: round(P * 0.011, -2), unit: "$",       src: "fallback: half of a full bath" },
      bedroom:    { v: round(P * 0.012, -2), unit: "$",       src: "fallback: only applied below 3 bedrooms (GLA carries the rest)" },
      garage:     { v: round(P * 0.015, -2), unit: "$/space", src: "fallback: 1.5% of median per space, max 3" },
      bsmtFin:    { v: round(PSF * 0.38 * 0.5, 1), unit: "$/sf", src: "fallback: 50% of GLA rate" },
      bsmtUnfin:  { v: round(PSF * 0.38 * 0.2, 1), unit: "$/sf", src: "fallback: 20% of GLA rate" },
      age:        { v: 0.15, unit: "%/yr", pct: true, src: "fallback: 0.15%/yr, capped 7.5% (condition carries most of age)" },
      condition:  { v: 5.0,  unit: "%/step", pct: true, src: "fallback: 5% per UAD C-step" },
      quality:    { v: 7.0,  unit: "%/step", pct: true, src: "fallback: 7% per UAD Q-step" },
      shop:       { v: round(PSF * 0.38 * 0.3, 1), unit: "$/sf", src: "fallback: 30% of GLA rate" },
      pool:       { v: 1.0,  unit: "%", pct: true, src: "fallback: PNW pools add little" },
      septic:     { v: 1.5,  unit: "%", pct: true, src: "fallback: conventional septic vs sewer" },
      septicAlt:  { v: 3.0,  unit: "%", pct: true, src: "fallback: alternative/pressure system w/ annual O&M" },
      wellInd:    { v: 1.0,  unit: "%", pct: true, src: "fallback: individual well vs public water" },
      wellShared: { v: 3.0,  unit: "%", pct: true, src: "fallback: shared well (financing friction)" },
      aduDetached:{ v: 8.0,  unit: "%", pct: true, src: "fallback: permitted DADU; verify with paired sales" },
      aduAttached:{ v: 4.5,  unit: "%", pct: true, src: "fallback: permitted attached ADU" },
      wfPerFt:    { v: round(P * 0.002, -1), unit: "$/front ft", src: "fallback: low confidence; derive from waterfront sales" },
      lotLand:    { v: m.landShare ?? 0.25, unit: "share", src: "site value = share x median x (lot/median lot)^0.35" }
    };
  }

  // View grade 0..4 -> cumulative premium vs no view (Benson et al.: water views ~8% low quality to ~60% best)
  const VIEW_PREMIUM = [0, 0.03, 0.07, 0.14, 0.25];
  const VIEW_LABELS = ["None", "Territorial / limited", "Partial water or mountain", "Good water / Olympics", "Panoramic water"];
  // Bank type relative to no/low bank (bank height trades beach access for view)
  const BANK_ADJ = { "no": 0, "low": 0, "medium": -0.05, "high": -0.12, "bulkhead": -0.02, "": 0 };
  // External / location obsolescence factors (hedonic studies: ~4% suburban to ~9% city for busy streets)
  const ROAD_ADJ = { "quiet": 0, "moderate": -0.02, "busy": -0.05, "arterial": -0.08, "highway": -0.09 };

  function num(x, d = 0) { const n = Number(x); return Number.isFinite(n) ? n : d; }
  function round(x, p = 0) { const f = Math.pow(10, p); return Math.round(x * f) / f; }
  function monthsBetween(a, b) { return (new Date(b) - new Date(a)) / (1000 * 60 * 60 * 24 * 30.4375); }
  function median(a) { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function haversineMi(a, b) {
    if (!a || !b || a.lat == null || b.lat == null) return null;
    const R = 3958.8, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function baths(p) { return num(p.bathsFull) + 0.75 * num(p.baths34) + 0.5 * num(p.bathsHalf); }
  function fullEq(p) { return num(p.bathsFull) + num(p.baths34); }

  /* ---------- 1. comp similarity score (0-100) ---------- */
  function scoreComp(s, c, params) {
    const P = Object.assign({}, DEFAULT_PARAMS, params);
    const eff = P.effectiveDate || new Date().toISOString().slice(0, 10);
    const d = c.distanceMi ?? haversineMi(s.geo, c.geo) ?? 1;
    const dScale = P.rural ? 5 : 1;              // a mile in town ~ five miles rural
    const parts = {
      location: Math.max(0, 1 - d / (2 * dScale)) * 25 + (c.sameNeighborhood ? 5 : 0),
      time: Math.max(0, 1 - Math.abs(monthsBetween(c.closeDate || eff, eff)) / 12) * 15,
      size: Math.max(0, 1 - Math.abs(num(c.gla) - num(s.gla)) / Math.max(1, num(s.gla)) / 0.3) * 20,
      age: Math.max(0, 1 - Math.abs(num(c.yearBuilt) - num(s.yearBuilt)) / 30) * 8,
      lot: Math.max(0, 1 - Math.abs(Math.log((num(c.lotSf) || 1) / (num(s.lotSf) || 1))) / 1.5) * 8,
      rooms: Math.max(0, 1 - (Math.abs(num(c.beds) - num(s.beds)) + Math.abs(baths(c) - baths(s))) / 4) * 6,
      character: (num(c.viewGrade) === num(s.viewGrade) ? 4 : 0) + (!!c.waterfront === !!s.waterfront ? 4 : -10) +
                 ((c.sewer || "sewer") === (s.sewer || "sewer") ? 2 : 0) + ((c.style || "") === (s.style || "") ? 3 : 0)
    };
    const total = Object.values(parts).reduce((a, b) => a + b, 0);
    return { score: Math.max(0, Math.min(100, round(total))), parts };
  }

  /* ---------- 2. market-derived rates ---------- */
  // Small OLS with light ridge; X rows are arrays, intercept added here.
  function ols(X, y, ridge = 1e-6) {
    const n = X.length, k = X[0].length + 1;
    const A = Array.from({ length: k }, () => Array(k).fill(0)), b = Array(k).fill(0);
    for (let i = 0; i < n; i++) {
      const r = [1, ...X[i]];
      for (let p = 0; p < k; p++) { b[p] += r[p] * y[i]; for (let q = 0; q < k; q++) A[p][q] += r[p] * r[q]; }
    }
    for (let p = 1; p < k; p++) A[p][p] += ridge * A[p][p];
    // Gaussian elimination
    for (let c = 0; c < k; c++) {
      let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      [A[c], A[piv]] = [A[piv], A[c]]; [b[c], b[piv]] = [b[piv], b[c]];
      if (Math.abs(A[c][c]) < 1e-12) return null;
      for (let r = 0; r < k; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let q = c; q < k; q++) A[r][q] -= f * A[c][q]; b[r] -= f * b[c]; }
    }
    const beta = b.map((v, i) => v / A[i][i]);
    const yhat = X.map(r => beta[0] + r.reduce((s, v, i) => s + v * beta[i + 1], 0));
    const ym = y.reduce((a, v) => a + v, 0) / n;
    const ssr = y.reduce((s, v, i) => s + (v - yhat[i]) ** 2, 0), sst = y.reduce((s, v) => s + (v - ym) ** 2, 0);
    return { beta, r2: 1 - ssr / sst, n, rmse: Math.sqrt(ssr / Math.max(1, n - k)) };
  }

  function deriveRates(market, subject, params) {
    const P = Object.assign({}, DEFAULT_PARAMS, params);
    const eff = P.effectiveDate || new Date().toISOString().slice(0, 10);
    const sold = (market || []).filter(m => m.status === "sold" && num(m.price) > 0 && num(m.gla) > 0);
    const medianPrice = median(sold.map(m => num(m.price))) || P.medianPrice || 550000;
    const medianPpsf = median(sold.map(m => num(m.price) / num(m.gla))) || 310;
    const medianLot = median(sold.map(m => num(m.lotSf)).filter(v => v > 0)) || 8000;
    const rates = fallbackRates({ medianPrice, medianPpsf, landShare: P.landShare });
    const out = { rates, medianPrice, medianPpsf, medianLot, regression: null, trend: null, notes: [] };

    // Market trend: regress price/sf on months-ago
    if (sold.length >= 12) {
      const t = ols(sold.map(m => [-monthsBetween(m.closeDate, eff)]), sold.map(m => num(m.price) / num(m.gla)));
      if (t) { out.trend = { pctPerMonth: round(100 * t.beta[1] / medianPpsf, 2), r2: round(t.r2, 3), n: t.n }; }
    }
    // Hedonic regression; needs ~8 obs per variable
    const feats = ["gla", "bathEq", "garage", "lnLot", "age", "monthsAgo"];
    if (sold.length >= feats.length * 8) {
      const X = sold.map(m => [num(m.gla), baths(m), Math.min(3, num(m.garage)), Math.log(Math.max(1000, num(m.lotSf) || medianLot)),
        new Date(eff).getFullYear() - num(m.yearBuilt, 1990), monthsBetween(m.closeDate, eff)]);
      const r = ols(X, sold.map(m => num(m.price)), 0.01);
      if (r && r.r2 > 0.4) {
        out.regression = { r2: round(r.r2, 3), n: r.n, rmse: round(r.rmse), coef: Object.fromEntries(feats.map((f, i) => [f, round(r.beta[i + 1], 2)])) };
        const accept = (key, val, lo, hi, label) => {
          if (Number.isFinite(val) && val >= lo && val <= hi) { rates[key].v = round(val, rates[key].unit === "$" ? -2 : 1); rates[key].src = `regression (${label}, n=${r.n}, R² ${round(r.r2, 2)})`; }
          else out.notes.push(`Regression ${key} ${round(val)} outside sane band; kept fallback.`);
        };
        const g = r.beta[1], b = r.beta[2], gar = r.beta[3];
        accept("gla", g, medianPpsf * 0.15, medianPpsf * 0.8, "price ~ GLA, baths, garage, lot, age, time");
        accept("bathFull", b, medianPrice * 0.005, medianPrice * 0.06, "bath equivalents");
        if (Number.isFinite(b)) rates.bathHalf.v = round(rates.bathFull.v / 2, -2);
        accept("garage", gar, medianPrice * 0.003, medianPrice * 0.04, "per space");
      }
    } else out.notes.push(`Market set has ${sold.length} sales; regression needs ${feats.length * 8}+. Using fallback rates where no paired evidence.`);
    return out;
  }

  /* ---------- 3. adjustments ---------- */
  function rateV(rates, k) { return rates[k] ? num(rates[k].v) : 0; }

  function landValue(lotSf, medianPrice, medianLot, share) {
    if (!lotSf) return share * medianPrice;
    return share * medianPrice * Math.pow(Math.max(1, lotSf) / Math.max(1, medianLot), 0.35);
  }

  function hoaEquivalent(monthly, ratePct) {
    const i = ratePct / 100 / 12, n = 360; // dues dollars a buyer trades for mortgage dollars
    return monthly * (1 - Math.pow(1 + i, -n)) / i;
  }

  function adjustComp(s, c, rates, ctx) {
    const P = ctx.params, eff = P.effectiveDate || new Date().toISOString().slice(0, 10);
    const lines = [];
    const add = (key, label, amt, why) => { if (Math.abs(amt) >= 1) lines.push({ key, label, amt: round(amt, -2), why }); };
    // price basis
    let basis = num(c.price), basisNote = "Sold price";
    if (c.status === "active") { basis = num(c.listPrice) * P.saleToList; basisNote = `List x ${P.saleToList} area sale-to-list (projection, ceiling check)`; }
    if (c.status === "pending") { basis = num(c.listPrice) * P.saleToList; basisNote = `List x ${P.saleToList} (pending; price not yet known)`; }
    // 1 concessions (negative only, dollar for dollar unless market shows less)
    if (num(c.concessions) > 0 && c.status === "sold") add("conc", "Seller concessions", -num(c.concessions), "Removed: buyer credit inflates price");
    // 2 time / market conditions from contract date
    const contract = c.contractDate || (c.closeDate ? new Date(new Date(c.closeDate) - P.contractLagDays * 864e5).toISOString().slice(0, 10) : eff);
    const mo = c.status === "sold" ? Math.max(0, monthsBetween(contract, eff)) : 0;
    if (P.monthlyTrendPct && mo > 0.5) add("time", "Market conditions", basis * P.monthlyTrendPct / 100 * mo, `${round(mo, 1)} mo since contract at ${P.monthlyTrendPct}%/mo`);
    // 3 location (external)
    const roadS = ROAD_ADJ[s.road || "quiet"] ?? 0, roadC = ROAD_ADJ[c.road || "quiet"] ?? 0;
    if (roadS !== roadC) add("road", "Traffic / road exposure", basis * (roadS - roadC), `${s.road || "quiet"} vs ${c.road || "quiet"}`);
    if (num(c.locationAdjPct)) add("loc", "Location / neighborhood", basis * num(c.locationAdjPct) / 100, c.locationNote || "Neighborhood desirability");
    // site
    const lvS = landValue(num(s.lotSf), ctx.medianPrice, ctx.medianLot, rateV(rates, "lotLand"));
    const lvC = landValue(num(c.lotSf), ctx.medianPrice, ctx.medianLot, rateV(rates, "lotLand"));
    if (Math.abs(lvS - lvC) > 0.005 * basis) add("lot", "Site size", (lvS - lvC) * (num(s.usablePct, 100) / 100), `${num(s.lotSf).toLocaleString()} vs ${num(c.lotSf).toLocaleString()} sf, diminishing value per sf`);
    const vS = num(s.viewGrade), vC = num(c.viewGrade);
    if (vS !== vC) add("view", "View", basis / (1 + VIEW_PREMIUM[vC]) * (VIEW_PREMIUM[vS] - VIEW_PREMIUM[vC]), `${VIEW_LABELS[vS]} vs ${VIEW_LABELS[vC]}`);
    if (s.waterfront && c.waterfront) {
      const ft = num(s.frontFt) - num(c.frontFt);
      if (Math.abs(ft) >= 5) add("wf", "Waterfront footage", ft * rateV(rates, "wfPerFt"), `${num(s.frontFt)} vs ${num(c.frontFt)} ft`);
      const bk = (BANK_ADJ[s.bank || ""] ?? 0) - (BANK_ADJ[c.bank || ""] ?? 0);
      if (bk) add("bank", "Bank / beach access", basis * bk, `${s.bank || "?"} vs ${c.bank || "?"} bank`);
    }
    // 4 physical
    const qS = num(s.quality, 4), qC = num(c.quality, 4), cS = num(s.condition, 3), cC = num(c.condition, 3);
    if (qS !== qC) add("q", "Quality of construction", basis * rateV(rates, "quality") / 100 * (qC - qS), `Q${qS} vs Q${qC}`);
    if (cS !== cC) add("c", "Condition / updating", basis * rateV(rates, "condition") / 100 * (cC - cS), `C${cS} vs C${cC}`);
    const yr = new Date(eff).getFullYear(), ageD = (yr - num(c.yearBuilt, yr)) - (yr - num(s.yearBuilt, yr));
    if (Math.abs(ageD) >= 5 && s.yearBuilt && c.yearBuilt) add("age", "Age", basis * Math.max(-0.075, Math.min(0.075, rateV(rates, "age") / 100 * ageD)), `Built ${s.yearBuilt} vs ${c.yearBuilt}`);
    const gd = num(s.gla) - num(c.gla);
    if (Math.abs(gd) >= P.glaThresholdSf) add("gla", "Living area (above grade)", gd * rateV(rates, "gla"), `${num(s.gla)} vs ${num(c.gla)} sf at $${rateV(rates, "gla")}/sf`);
    const bf = num(s.bsmtFinSf) - num(c.bsmtFinSf), bu = num(s.bsmtUnfinSf) - num(c.bsmtUnfinSf);
    if (Math.abs(bf) >= 50) add("bsmtF", "Finished basement", bf * rateV(rates, "bsmtFin"), `${num(s.bsmtFinSf)} vs ${num(c.bsmtFinSf)} sf`);
    if (Math.abs(bu) >= 100) add("bsmtU", "Unfinished basement", bu * rateV(rates, "bsmtUnfin"), `${num(s.bsmtUnfinSf)} vs ${num(c.bsmtUnfinSf)} sf`);
    const fb = fullEq(s) - fullEq(c), hb = num(s.bathsHalf) - num(c.bathsHalf);
    if (fb) add("bath", "Full / 3/4 baths", fb * rateV(rates, "bathFull"), `${fullEq(s)} vs ${fullEq(c)}`);
    if (hb) add("half", "Half baths", hb * rateV(rates, "bathHalf"), `${num(s.bathsHalf)} vs ${num(c.bathsHalf)}`);
    const bedS = num(s.beds), bedC = num(c.beds);
    if (bedS !== bedC && Math.min(bedS, bedC) < 3) add("bed", "Bedroom count (below 3)", (Math.min(3, bedS) - Math.min(3, bedC)) * rateV(rates, "bedroom"), "Functional: GLA covers rooms above 3");
    const gS = Math.min(3, num(s.garage)), gC = Math.min(3, num(c.garage));
    if (gS !== gC) add("gar", "Garage", (gS - gC) * rateV(rates, "garage"), `${num(s.garage)} vs ${num(c.garage)} spaces`);
    const shop = num(s.shopSf) - num(c.shopSf);
    if (Math.abs(shop) >= 100) add("shop", "Shop / outbuildings", shop * rateV(rates, "shop"), `${num(s.shopSf)} vs ${num(c.shopSf)} sf`);
    if (!!s.pool !== !!c.pool) add("pool", "Pool", basis * rateV(rates, "pool") / 100 * (s.pool ? 1 : -1), "");
    const septic = x => x === "septic-alt" ? rateV(rates, "septicAlt") : x === "septic" ? rateV(rates, "septic") : 0;
    if ((s.sewer || "sewer") !== (c.sewer || "sewer")) add("sew", "Sewer / septic", basis * (septic(c.sewer) - septic(s.sewer)) / 100, `${s.sewer || "sewer"} vs ${c.sewer || "sewer"}`);
    const well = x => x === "shared" ? rateV(rates, "wellShared") : x === "individual" ? rateV(rates, "wellInd") : 0;
    if ((s.water || "public") !== (c.water || "public")) add("well", "Water source", basis * (well(c.water) - well(s.water)) / 100, `${s.water || "public"} vs ${c.water || "public"}`);
    const adu = x => x === "detached" ? rateV(rates, "aduDetached") : x === "attached" ? rateV(rates, "aduAttached") : 0;
    if ((s.adu || "none") !== (c.adu || "none")) add("adu", "ADU (permitted)", basis * (adu(s.adu) - adu(c.adu)) / 100, `${s.adu || "none"} vs ${c.adu || "none"}`);
    if (num(s.hoaMonthly) !== num(c.hoaMonthly) && (s.hoaMonthly != null && c.hoaMonthly != null))
      add("hoa", "HOA dues", hoaEquivalent(num(c.hoaMonthly) - num(s.hoaMonthly), P.mortgageRate), `$${num(s.hoaMonthly)} vs $${num(c.hoaMonthly)}/mo, payment-equivalent at ${P.mortgageRate}%`);
    (c.otherAdj || []).forEach(o => add("other", o.label, num(o.amt), o.why || "Agent/Claude line item"));

    const net = lines.reduce((a, l) => a + l.amt, 0), gross = lines.reduce((a, l) => a + Math.abs(l.amt), 0);
    const flags = [];
    if (basis && gross / basis > 0.25) flags.push("Gross adjustments over 25%");
    if (basis && Math.abs(net) / basis > 0.15) flags.push("Net adjustment over 15%");
    if (!!s.waterfront !== !!c.waterfront) flags.push("Waterfront mismatch: use only as a bracket");
    if (c.status === "sold" && mo > 12) flags.push("Contract over 12 months old");
    if ((s.propType || "sfr") !== (c.propType || s.propType || "sfr")) flags.push("Different property type");
    return { basis: round(basis, -2), basisNote, lines, net: round(net, -2), gross: round(gross, -2),
      netPct: basis ? round(100 * net / basis, 1) : 0, grossPct: basis ? round(100 * gross / basis, 1) : 0,
      adjusted: round(basis + net, -2), monthsSince: round(mo, 1), flags };
  }

  /* ---------- GLA sensitivity: rate that makes sold comps agree most ---------- */
  function glaSensitivity(s, comps, rates, ctx) {
    const sold = comps.filter(c => c.status === "sold" && c.include !== false);
    if (sold.length < 3) return null;
    let best = null; const base = ctx.medianPpsf;
    const trials = [];
    for (let f = 0.1; f <= 0.85; f += 0.05) {
      const r = JSON.parse(JSON.stringify(rates)); r.gla.v = round(base * f, 1);
      const adj = sold.map(c => adjustComp(s, c, r, ctx).adjusted);
      const m = adj.reduce((a, v) => a + v, 0) / adj.length;
      const cov = Math.sqrt(adj.reduce((a, v) => a + (v - m) ** 2, 0) / adj.length) / m;
      trials.push({ rate: r.gla.v, cov: round(100 * cov, 2) });
      if (!best || cov < best.cov) best = { rate: r.gla.v, cov };
    }
    return { bestRate: best.rate, bestCovPct: round(100 * best.cov, 2), trials };
  }

  /* ---------- 4/5. reconcile, confidence, pricing ---------- */
  function analyze(cma) {
    const s = cma.subject || {}, comps = (cma.comps || []).filter(c => c.include !== false);
    const params = Object.assign({}, DEFAULT_PARAMS, cma.market || {});
    if (!params.effectiveDate) params.effectiveDate = new Date().toISOString().slice(0, 10);
    const der = deriveRates(cma.marketSet || [], s, params);
    const rates = der.rates;
    // agent/Claude overrides win
    Object.entries(cma.rateOverrides || {}).forEach(([k, v]) => { if (rates[k] && v != null && v !== "") { rates[k].v = num(v); rates[k].src = "set by agent/Claude"; } });
    if (der.trend && !cma.market?.monthlyTrendPctLocked && cma.market?.monthlyTrendPct == null) params.monthlyTrendPct = der.trend.pctPerMonth;
    const ctx = { params, medianPrice: der.medianPrice, medianLot: der.medianLot, medianPpsf: der.medianPpsf };

    const rows = comps.map(c => {
      const a = adjustComp(s, c, rates, ctx);
      const d = c.distanceMi ?? haversineMi(s.geo, c.geo) ?? 1;
      const statusF = c.status === "sold" ? 1 : c.status === "pending" ? 0.5 : 0.2;
      const recency = Math.exp(-a.monthsSince / 9);
      const distF = 1 / (1 + d / (params.rural ? 5 : 1));
      const w = statusF * recency * distF / Math.pow(0.03 + a.grossPct / 100, 2) * (a.flags.some(f => /mismatch|type/.test(f)) ? 0.2 : 1);
      return Object.assign({ mls: c.mls, address: c.address, status: c.status, distanceMi: round(d, 2), similarity: scoreComp(s, c, params).score, rawWeight: w }, a);
    });
    const valuers = rows.filter(r => r.status !== "active");
    // Closed sales carry the value; pendings (price unknown) are capped at 25% of total weight.
    const Ws = valuers.filter(r => r.status === "sold").reduce((a, r) => a + r.rawWeight, 0);
    const Wp = valuers.filter(r => r.status === "pending").reduce((a, r) => a + r.rawWeight, 0);
    const pShare = Ws ? Math.min(0.25, Wp / (Ws + Wp)) : 1;
    rows.forEach(r => {
      r.w = r.status === "sold" ? (Ws ? (1 - pShare) * r.rawWeight / Ws : 0) : r.status === "pending" ? (Wp ? pShare * r.rawWeight / Wp : 0) : 0;
      r.weight = round(r.w, 3);
    });
    const value = valuers.reduce((a, r) => a + r.adjusted * r.w, 0);
    const wsd = Math.sqrt(valuers.reduce((a, r) => a + r.w * (r.adjusted - value) ** 2, 0));
    const adjVals = valuers.map(r => r.adjusted);
    const actives = rows.filter(r => r.status === "active");

    // confidence
    const nSold = rows.filter(r => r.status === "sold").length;
    const avgGross = valuers.length ? valuers.reduce((a, r) => a + r.grossPct, 0) / valuers.length : 0;
    const cov = value ? 100 * wsd / value : 0;
    const crit = (cma.openCritical || []).length;
    const pen = [];
    if (nSold < 3) pen.push([15 * (3 - nSold), `${nSold} closed sales (want 3+)`]);
    if (avgGross > 15) pen.push([Math.min(20, avgGross - 15), `Average gross adjustment ${round(avgGross, 1)}%`]);
    if (cov > 3) pen.push([Math.min(20, 3 * (cov - 3)), `Adjusted values spread ${round(cov, 1)}%`]);
    const oldest = Math.max(0, ...valuers.map(r => r.monthsSince));
    if (oldest > 6) pen.push([5, `Oldest closed comp ${round(oldest, 1)} months`]);
    const medD = median(valuers.map(r => r.distanceMi));
    if (medD > (params.rural ? 5 : 1)) pen.push([5, `Median comp distance ${round(medD, 2)} mi`]);
    if (!actives.length) pen.push([3, "No active competition reviewed"]);
    if (crit) pen.push([4 * crit, `${crit} critical intake question(s) unanswered`]);
    if (rows.some(r => r.flags.length)) pen.push([3, "Some comps carry flags"]);
    const conf = Math.max(0, round(100 - pen.reduce((a, p) => a + p[0], 0)));
    const grade = conf >= 85 ? "A" : conf >= 72 ? "B" : conf >= 58 ? "C" : "D";
    const halfWidth = Math.max(wsd, value * (grade === "A" ? 0.02 : grade === "B" ? 0.03 : grade === "C" ? 0.045 : 0.06));
    const low = round(value - halfWidth, -3), high = round(value + halfWidth, -3);

    return {
      engine: "fetterplace-cma-engine v1", effectiveDate: params.effectiveDate,
      market: { monthlyTrendPct: params.monthlyTrendPct, saleToList: params.saleToList, monthsInventory: params.monthsInventory, medianDom: params.medianDom,
        medianPrice: der.medianPrice, medianPpsf: round(der.medianPpsf), trend: der.trend, regression: der.regression, notes: der.notes },
      rates, rows, value: round(value, -3), low, high, weightedSd: round(wsd, -2),
      confidence: { score: conf, grade, penalties: pen.map(p => ({ points: round(p[0], 1), why: p[1] })) },
      adjustedRange: adjVals.length ? [Math.min(...adjVals), Math.max(...adjVals)] : null,
      activeCeiling: actives.length ? { count: actives.length, medianAdjusted: round(median(actives.map(a => a.adjusted)), -3), lowestAdjusted: Math.min(...actives.map(a => a.adjusted)) } : null,
      glaSensitivity: glaSensitivity(s, comps, rates, ctx),
      pricing: pricing(round(value, -3), low, high, params, actives)
    };
  }

  function band(p) { const step = p >= 1e6 ? 50000 : 25000; return { below: Math.floor(p / step) * step, above: Math.ceil(p / step) * step, step }; }

  function pricing(value, low, high, P, actives) {
    const moi = num(P.monthsInventory, 3);
    const regime = moi < 2 ? "strong seller's" : moi < 4 ? "seller's" : moi <= 6 ? "balanced" : "buyer's";
    const opts = [
      { key: "attract", label: "Attract multiple offers", price: value * 0.975, dom: "fastest", why: "Priced just under value to widen the buyer pool; first-week sales typically close near or above list." },
      { key: "market", label: "At market value", price: value, dom: "typical", why: "Matches what adjusted comps support." },
      { key: "stretch", label: "Stretch", price: Math.min(high, value * 1.03), dom: "longer, price cut risk", why: "Upper edge of the range; overpricing tends to lengthen days on market and cost more in the end." }
    ];
    opts.forEach(o => { const b = band(o.price); o.price = round(o.price, -3); o.searchBand = b; o.suggestedList = (o.price - b.below) / o.price < 0.012 ? b.below : round(o.price, -3); });
    const rec = moi < 4 ? "attract" : moi <= 6 ? "market" : "attract";
    const competing = actives.filter(a => a.adjusted <= value * 1.02).length;
    return { regime, monthsInventory: moi, recommended: rec, options: opts, competingActivesAtOrBelow: competing };
  }

  const API = { DEFAULT_PARAMS, VIEW_LABELS, VIEW_PREMIUM, BANK_ADJ, ROAD_ADJ, fallbackRates, scoreComp, deriveRates, adjustComp, glaSensitivity, analyze, ols, haversineMi };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.CMAEngine = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
