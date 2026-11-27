/* Campaign Name Builder — app logic (plain JS, no framework). Demo data only. */
(function () {
  'use strict';

  const DEFAULTS = window.CNB_DEFAULTS;
  const AS_OF = '2026-10-31';
  const LS = { history: 'cnb.history.v1', madeBy: 'cnb.madeBy', settings: 'cnb.settings.v1' };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  // Saved settings replace the defaults when they match the current settings version.
  let CFG = (() => {
    try { const s = JSON.parse(localStorage.getItem(LS.settings) || 'null'); if (s && s.version === DEFAULTS.version) return s; } catch (e) { /* ignore */ }
    return clone(DEFAULTS);
  })();

  // ---------- small helpers ----------
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const clean = (s) => String(s == null ? "" : s).trim().replace(/\s+/g, " ");
  const store = {
    get(k, fallback) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: demo still works for this visit */ } }
  };
  const ICON = {
    copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
    table: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/></svg>',
    save: '<svg viewBox="0 0 24 24"><path d="M5 12l4 4 10-10"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 11v5M9.5 13.5h5"/></svg>',
    layers: '<svg viewBox="0 0 24 24"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>'
  };

  // ---------- CSV ----------
  function parseCSV(text) {
    const rows = []; let row = []; let cell = ''; let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') q = false;
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const head = rows.shift() || [];
    return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
  }

  // ---------- library (existing names from the data file + saved history) ----------
  const lib = { campaigns: [], adsets: [], ads: [], names: new Set(), codes: new Set(), labelCount: 0 };
  const typeOf = (subChannel, platform) => subChannel.replace(platform, '').trim();
  const numOf = (name, re) => { const m = name.match(re); return m ? parseInt(m[1], 10) : 0; };

  function buildLibrary(campRows, codeRows) {
    const levelByCamp = {};
    codeRows.forEach((r) => { levelByCamp[r.campaign_id] = r.level; });
    lib.campaigns = campRows.map((r) => ({
      id: r.campaign_id, name: r.campaign_name, platform: r.platform, type: typeOf(r.sub_channel, r.platform),
      product: r.product, num: numOf(r.campaign_id, /C(\d+)/), status: r.status_on_2026_10_31 === 'Active' ? 'live' : 'paused', source: 'data',
      level: levelByCamp[r.campaign_id] || 'ad_group'
    }));
    const byCamp = Object.fromEntries(lib.campaigns.map((c) => [c.id, c]));
    const adsetMap = new Map();
    codeRows.forEach((r) => {
      lib.codes.add(r.tracking_code);
      lib.labelCount++;
      const live = r.last_spend_date === AS_OF;
      if (!adsetMap.has(r.adset_name)) {
        adsetMap.set(r.adset_name, {
          name: r.adset_name, campaignId: r.campaign_id, product: r.product,
          num: numOf(r.adset_name, /_AS(\d+)_/), status: 'paused', source: 'data'
        });
      }
      const as = adsetMap.get(r.adset_name);
      if (live && byCamp[r.campaign_id] && byCamp[r.campaign_id].status === 'live') as.status = 'live';
      if (r.level === 'ad') {
        lib.ads.push({ name: r.ad_name, adsetName: r.adset_name, creator: r.creator, num: numOf(r.ad_name, /_Ad(\d+)$/), code: r.tracking_code, label: r.lead_system_label, status: live ? 'live' : 'paused', source: 'data' });
      } else {
        as.code = r.tracking_code; as.label = r.lead_system_label;
      }
    });
    lib.adsets = [...adsetMap.values()];
    [...lib.campaigns, ...lib.adsets, ...lib.ads].forEach((x) => lib.names.add(x.name));
  }

  function mergeHistory(entries) {
    entries.forEach((e) => e.rows.forEach(addSavedRow));
  }
  function addSavedRow(r) {
    if (r.code) { lib.codes.add(r.code); lib.labelCount++; }
    if (!r.isNew || lib.names.has(r.name)) return;
    lib.names.add(r.name);
    if (r.level === 'campaign') lib.campaigns.push({ id: 'C' + pad(r.cNum), name: r.name, platform: r.platform, type: r.type, product: r.product, num: r.cNum, status: 'saved', source: 'history', level: r.trackLevel || (typeCfg(r.platform, r.type) || {}).level || 'ad' });
    if (r.level === 'adset') lib.adsets.push({ name: r.name, campaignId: 'C' + pad(r.cNum), product: r.product, num: r.asNum, status: 'saved', source: 'history', code: r.code, label: r.label });
    if (r.level === 'ad') lib.ads.push({ name: r.name, adsetName: r.adsetName, creator: r.creator, num: r.adNum, code: r.code, label: r.label, status: 'saved', source: 'history' });
  }

  const campaignById = (id) => lib.campaigns.find((c) => c.id === id);
  const adsetByName = (n) => lib.adsets.find((a) => a.name === n);
  const nextCampaignNum = () => Math.max(0, ...lib.campaigns.map((c) => c.num)) + 1;
  const nextAdsetNum = (campId) => Math.max(0, ...lib.adsets.filter((a) => a.campaignId === campId).map((a) => a.num)) + 1;
  const nextAdNum = (adsetName) => Math.max(0, ...lib.ads.filter((a) => a.adsetName === adsetName).map((a) => a.num)) + 1;
  const typeCfg = (platform, type) => CFG.types.find((t) => t.platform === platform && t.label === type);
  const platformCfg = (p) => CFG.platforms.find((x) => x.label === p);
  const productLabel = (code) => (CFG.products.find((p) => p.code === code) || { label: code }).label;
  const allCreators = () => [...CFG.creatorSets.creator, ...CFG.creatorSets.video];

  // ---------- state ----------
  const blank = () => ({
    step: 1, mode: null, parentCampaign: null, parentAdset: null, query: '',
    platform: null, type: null, product: null, asProduct: null, audience: null, location: null,
    creators: [], perCreator: 1, madeBy: store.get(LS.madeBy, null), saved: null
  });
  let S = blank();
  let codeCache = {};

  // ---------- naming ----------
  function newCode() {
    let c;
    do { c = 'CM' + pad(Math.floor(Math.random() * 100000), 5); }
    while (lib.codes.has(c) || Object.values(codeCache).includes(c));
    return c;
  }
  const codeFor = (slot) => (codeCache[slot] = codeCache[slot] || newCode());

  // Resolve the full context for the current choices (null if not enough chosen yet).
  function context() {
    let platform, type, product, cNum, asNum, campaignName, adsetName, campaignNew = true, adsetNew = true, campId;
    if (S.mode === 'campaign') {
      ({ platform, type, product } = S);
      cNum = nextCampaignNum(); asNum = 1; campId = 'C' + pad(cNum);
    } else if (S.mode === 'adset' && S.parentCampaign) {
      const c = campaignById(S.parentCampaign);
      ({ platform, type, product } = c); cNum = c.num; campId = c.id; campaignName = c.name; campaignNew = false;
      asNum = nextAdsetNum(c.id);
    } else if (S.mode === 'ads' && S.parentAdset) {
      const a = adsetByName(S.parentAdset); const c = campaignById(a.campaignId);
      ({ platform, type, product } = c); cNum = c.num; campId = c.id; campaignName = c.name; campaignNew = false;
      asNum = a.num; adsetName = a.name; adsetNew = false;
      return finish({ platform, type, product, asProduct: a.product, cNum, asNum, campId, campaignName, adsetName, campaignNew, adsetNew });
    } else return null;
    if (!platform || !type || !product) return null;
    const asProduct = product === 'All' ? S.asProduct : product;
    return finish({ platform, type, product, asProduct, cNum, asNum, campId, campaignName, adsetName, campaignNew, adsetNew });
  }

  function finish(x) {
    // Fallback keeps older campaigns usable if their type was renamed in Settings.
    const camp = campaignById(x.campId);
    const t = typeCfg(x.platform, x.type) || {
      platform: x.platform, label: x.type, code: String(x.type).toUpperCase(), objective: '—',
      level: camp ? camp.level : 'ad', products: ['P1', 'P2'], utmSource: x.platform + '_Ads', utmMedium: 'paid',
      creatorSet: x.platform === 'Google' ? 'video' : 'creator'
    };
    if (t.level === 'ad' && !t.creatorSet) t.creatorSet = 'creator';
    x.cfg = t;
    x.social = t.level === 'ad';
    if (!x.campaignName) x.campaignName = [x.platform, x.type, x.product !== 'All' ? x.product : null, 'C' + pad(x.cNum)].filter(Boolean).join('_');
    if (!x.adsetName && x.asProduct) x.adsetName = `C${pad(x.cNum)}_AS${pad(x.asNum)}_${x.asProduct}`;
    return x;
  }

  function labelFor(x, tail, serial) {
    return [(platformCfg(x.platform) || { code: x.platform }).code, x.cfg.code, x.asProduct, tail, pad(serial % 100)].join('_').toUpperCase();
  }
  function linkFor(x, code) {
    const q = new URLSearchParams({ utm_source: x.cfg.utmSource, utm_medium: x.cfg.utmMedium, utm_campaign: x.campaignName, utm_content: code });
    return CFG.landingBase + String(x.asProduct || 'home').toLowerCase() + '?' + q.toString();
  }

  // Build every row for the review tree.
  function buildRows() {
    const x = context();
    if (!x || !x.adsetName) return null;
    let serial = lib.labelCount;
    const rows = [];
    rows.push({ level: 'campaign', name: x.campaignName, isNew: x.campaignNew, platform: x.platform, type: x.type, product: x.product, cNum: x.cNum, trackLevel: x.cfg.level });
    const adsetRow = { level: 'adset', name: x.adsetName, isNew: x.adsetNew, platform: x.platform, type: x.type, product: x.asProduct, cNum: x.cNum, asNum: x.asNum };
    if (!x.social && x.adsetNew) {
      adsetRow.code = codeFor('adset|' + x.adsetName);
      adsetRow.label = labelFor(x, 'AG' + pad(x.asNum), ++serial);
      adsetRow.link = linkFor(x, adsetRow.code);
    }
    rows.push(adsetRow);
    if (x.social) {
      let n = x.adsetNew ? 1 : nextAdNum(x.adsetName);
      S.creators.forEach((cc) => {
        for (let k = 0; k < S.perCreator; k++) {
          const name = `C${pad(x.cNum)}_AS${pad(x.asNum)}_${cc}_Ad${pad(n)}`;
          const code = codeFor('ad|' + name);
          rows.push({ level: 'ad', name, isNew: true, creator: cc, adNum: n, adsetName: x.adsetName, cNum: x.cNum, asNum: x.asNum, platform: x.platform, type: x.type, product: x.asProduct, code, label: labelFor(x, cc, ++serial), link: linkFor(x, code) });
          n++;
        }
      });
    }
    return { x, rows };
  }

  // Split any name into colour-coded tokens.
  function tokenize(name) {
    const platforms = CFG.platforms.map((p) => p.label);
    const creators = Object.fromEntries(allCreators().map((c) => [c.code, c.label]));
    return name.split('_').map((t) => {
      if (platforms.includes(t)) return { t, k: 'platform', tip: 'Platform: ' + t };
      if (/^C\d+$/.test(t)) return { t, k: 'cnum', tip: 'Campaign number ' + parseInt(t.slice(1), 10) };
      if (/^AS\d+$/.test(t)) return { t, k: 'asnum', tip: 'Ad set number ' + parseInt(t.slice(2), 10) };
      if (/^Ad\d+$/.test(t)) return { t, k: 'adnum', tip: 'Ad number ' + parseInt(t.slice(2), 10) };
      if (/^P\d+$/.test(t)) return { t, k: 'product', tip: 'Product: ' + productLabel(t) };
      if (creators[t]) return { t, k: 'creator', tip: 'Creative: ' + creators[t] };
      if (CFG.types.some((x) => x.label === t)) return { t, k: 'type', tip: 'Campaign type: ' + t };
      return { t, k: 'plain', tip: '' };
    });
  }
  const nameHTML = (name) => '<span class="name">' + tokenize(name).map((p, i) =>
    (i ? '<span class="sep">_</span>' : '') + `<span class="tok ${p.k}"${p.tip ? ` title="${esc(p.tip)}"` : ''}>${esc(p.t)}</span>`).join('') + '</span>';

  // A duplicate can be reused: an existing campaign becomes the parent of a new ad set, an existing social ad set the parent of new ads.
  function dupIssue(r) {
    const base = { k: "bad", m: `${r.name} already exists.` };
    if (r.level === "campaign") { const c = lib.campaigns.find((x) => x.name === r.name); if (c) return Object.assign(base, { m: base.m + " Reuse it and add a new ad set inside?", reuse: { mode: "adset", key: c.id } }); }
    if (r.level === "adset") { const a = adsetByName(r.name); const c = a && campaignById(a.campaignId); if (c && c.level === "ad") return Object.assign(base, { m: base.m + " Reuse it and add new ads inside?", reuse: { mode: "ads", key: a.name } }); }
    base.m += " Change a choice so the new name is different.";
    return base;
  }

  // Checks on the names about to be created.
  function checks(rows) {
    const out = [];
    const fresh = rows.filter((r) => r.isNew);
    fresh.forEach((r) => {
      if (lib.names.has(r.name)) out.push(dupIssue(r));
      if (/[\s,\/\\]/.test(r.name) || /[^\x20-\x7E]/.test(r.name)) out.push({ k: 'bad', m: `${r.name} has a blocked character (space, comma, slash or emoji).` });
      if (r.name.length > CFG.maxLength) out.push({ k: 'warn', m: `${r.name} is ${r.name.length} characters, above the ${CFG.maxLength}-character limit.` });
    });
    const codes = fresh.filter((r) => r.code).map((r) => r.code);
    if (new Set(codes).size !== codes.length || codes.some((c) => lib.codes.has(c))) out.push({ k: 'bad', m: 'A tracking code clashes with an existing one. Go back a step and return to refresh it.' });
    if (!out.length) {
      out.push({ k: 'ok', m: `${fresh.length} new name${fresh.length === 1 ? '' : 's'}: none already exist, no blocked characters, all within ${CFG.maxLength} characters.` });
      if (codes.length) out.push({ k: 'ok', m: `${codes.length} tracking code${codes.length === 1 ? '' : 's'} generated, each unique across the library and your history.` });
    }
    return out;
  }

  // ---------- step validity ----------
  function stepOK(n) {
    if (n === 1) return S.mode === 'campaign' || (S.mode === 'adset' && !!S.parentCampaign) || (S.mode === 'ads' && !!S.parentAdset);
    if (n === 2) { const x = context(); return !!(x && x.asProduct); }
    if (n === 3) { const x = context(); return !!(x && S.madeBy && (!x.social || S.creators.length)); }
    return true;
  }
  const canReach = (n) => { for (let i = 1; i < n; i++) if (!stepOK(i)) return false; return true; };

  // ---------- rendering ----------
  const STEPS = [
    { n: 1, t: 'Where', d: 'New or inside existing' },
    { n: 2, t: 'What', d: 'Platform, type, product' },
    { n: 3, t: 'Who', d: 'Creatives and maker' },
    { n: 4, t: 'Review', d: 'Check and copy' }
  ];

  function renderPath() {
    $('#path').innerHTML = STEPS.map((s) => {
      const cls = s.n === S.step ? 'on' : (s.n < S.step && stepOK(s.n) ? 'done' : '');
      const dis = S.saved || !canReach(s.n) ? 'disabled' : '';
      return `<li class="${cls}"><button type="button" data-goto="${s.n}" ${dis} ${s.n === S.step ? 'aria-current="step"' : ''}>
        <span class="num">${cls === 'done' ? '✓' : s.n}</span><span class="lbl"><b>${s.t}</b><span>${s.d}</span></span></button></li>`;
    }).join('');
  }

  const chip = (group, value, label, on, extra = '') =>
    `<button type="button" class="chip" data-group="${group}" data-value="${esc(value)}" aria-pressed="${on}">${esc(label)}${extra}</button>`;
  const lockedChip = (text) => `<span class="locked">${ICON.lock}${esc(text)}</span>`;
  const statusPill = (s) => s === 'live' ? '<span class="pill live">Live</span>' : s === 'paused' ? '<span class="pill paused">Paused</span>' : '<span class="pill new">Saved here</span>';

  function renderStep1() {
    const intents = [
      { v: 'campaign', i: ICON.plus, t: 'A new campaign', d: 'Start fresh: campaign, its first ad set and (for Meta and YouTube) its ads.' },
      { v: 'adset', i: ICON.folder, t: 'A new ad set', d: 'Add an ad set inside a campaign that already exists.' },
      { v: 'ads', i: ICON.layers, t: 'New ads', d: 'Add ads to an existing Meta or YouTube ad set.' }
    ];
    let html = `<div class="card"><h2>What are you creating?</h2><p class="lead">Pick one. Anything you build inside an existing campaign takes its platform, type and numbers automatically.</p>
      <div class="intents">${intents.map((o) => `<button type="button" class="intent" data-mode="${o.v}" aria-pressed="${S.mode === o.v}">
        <span class="ico">${o.i}</span><b>${o.t}</b><span>${o.d}</span></button>`).join('')}</div>`;
    if (S.mode === 'adset' || S.mode === 'ads') {
      const isAds = S.mode === 'ads';
      html += `<div class="finder"><label class="sr-only" for="q">Search</label>
        <input class="search" id="q" type="search" autocomplete="off" placeholder="${isAds ? 'Search ad sets, e.g. C16 or CreatorA' : 'Search campaigns, e.g. Meta or C05'}" value="${esc(S.query)}">
        <ul class="results" id="results"></ul>
        <p class="note">${isAds ? 'Only Meta and YouTube ad sets are listed: Google Search and Bing track at ad-group level, so their ads need no names.' : 'Live and paused campaigns are both listed, plus any you saved here.'}</p></div>`;
    }
    html += '</div>';
    $('#stage').innerHTML = html;
    if (S.mode === 'adset' || S.mode === 'ads') renderResults();
  }

  function renderResults() {
    const q = S.query.toLowerCase();
    let items;
    if (S.mode === 'adset') {
      items = lib.campaigns.filter((c) => !q || (c.name + ' ' + c.type).toLowerCase().includes(q))
        .sort((a, b) => a.num - b.num)
        .map((c) => ({ key: c.id, name: c.name, on: S.parentCampaign === c.id, status: c.status, meta: `${lib.adsets.filter((a) => a.campaignId === c.id).length} ad sets` }));
    } else {
      items = lib.adsets.filter((a) => { const c = campaignById(a.campaignId); return c && c.level === 'ad'; })
        .filter((a) => { const ads = lib.ads.filter((d) => d.adsetName === a.name); return !q || (a.name + ' ' + campaignById(a.campaignId).name + ' ' + ads.map((d) => d.creator).join(' ')).toLowerCase().includes(q); })
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((a) => ({ key: a.name, name: a.name, on: S.parentAdset === a.name, status: a.status, meta: `${campaignById(a.campaignId).name} · ${lib.ads.filter((d) => d.adsetName === a.name).length} ads` }));
    }
    $('#results').innerHTML = items.length ? items.map((it) => `<li><button type="button" class="result" data-parent="${esc(it.key)}" aria-pressed="${it.on}">
        <span class="nm">${esc(it.name)}</span><span class="meta">${esc(it.meta)}</span>${statusPill(it.status)}</button></li>`).join('')
      : '<li class="note">Nothing matches. Try a campaign number like C07.</li>';
  }

  function renderStep2() {
    const x = context();
    const inherited = S.mode !== 'campaign';
    let html = '<div class="card"><h2>What is it for?</h2>';
    if (inherited) {
      const c = S.mode === 'adset' ? campaignById(S.parentCampaign) : campaignById(adsetByName(S.parentAdset).campaignId);
      html += `<p class="lead">These come from <b>${esc(S.mode === 'adset' ? c.name : S.parentAdset)}</b>, so they are locked.</p>`;
    } else html += '<p class="lead">Tap one choice per row. Only the campaign types that exist on the chosen platform appear.</p>';

    // platform
    html += '<div class="field"><div class="field-head"><b>Platform</b></div><div class="chips">';
    html += inherited ? lockedChip(x.platform) : CFG.platforms.map((p) => chip('platform', p.label, p.label, S.platform === p.label)).join('');
    html += '</div></div>';
    // type
    const platform = inherited ? x.platform : S.platform;
    if (platform) {
      html += '<div class="field"><div class="field-head"><b>Campaign type</b><small>sets the objective and where tracking codes sit</small></div><div class="chips">';
      html += inherited ? lockedChip(x.type) : CFG.types.filter((t) => t.platform === platform).map((t) => chip('type', t.label, t.label, S.type === t.label)).join('');
      html += '</div></div>';
    }
    const type = inherited ? x.type : S.type;
    if (platform && type) {
      const t = inherited ? x.cfg : typeCfg(platform, type);
      html += `<div class="field"><div class="field-head"><b>Objective</b><small>follows the type</small></div><div class="chips">${lockedChip(t.objective)}</div></div>`;
      // product
      const campProduct = inherited ? x.product : S.product;
      html += '<div class="field"><div class="field-head"><b>Product</b>' + (campProduct === 'All' ? '<small>this campaign covers both, so pick the ad set\'s product</small>' : '') + '</div><div class="chips">';
      if (S.mode === 'ads') html += lockedChip(productLabel(x.asProduct));
      else if (inherited && x.product !== 'All') html += lockedChip(productLabel(x.product));
      else if (!inherited && t.products.length > 1) html += t.products.map((p) => chip('product', p, productLabel(p), S.product === p, ` <span class="cd">${p}</span>`)).join('');
      if (campProduct === 'All' && S.mode !== 'ads') {
        if (!inherited) html += lockedChip('Campaign: both products');
        html += ['P1', 'P2'].map((p) => chip('asProduct', p, 'Ad set: ' + productLabel(p), S.asProduct === p, ` <span class="cd">${p}</span>`)).join('');
      }
      html += '</div></div>';
    }
    html += '</div>';

    // targeting notes
    html += `<div class="card"><h3>Targeting notes <span class="muted" style="font-weight:400">(optional, saved with the names in History, not printed in them)</span></h3><div class="two">
      <div class="field"><div class="field-head"><b>Audience</b></div><div class="chips">${CFG.audiences.map((a) => chip('audience', a, a, S.audience === a)).join('')}</div></div>
      <div class="field"><div class="field-head"><b>Location</b></div><div class="chips">${CFG.locations.map((a) => chip('location', a, a, S.location === a)).join('')}</div></div>
    </div></div>`;
    $('#stage').innerHTML = html;
  }

  function renderStep3() {
    const x = context();
    let html = '';
    if (x.social) {
      const set = CFG.creatorSets[x.cfg.creatorSet];
      const total = S.creators.length * S.perCreator;
      html += `<div class="card"><h2>Which creatives?</h2><p class="lead">Pick one or more. Each pick becomes its own ad with its own tracking code${x.cfg.creatorSet === 'video' ? ' (in-house YouTube videos)' : ''}.</p>
        <div class="field"><div class="field-head"><b>${x.cfg.creatorSet === 'video' ? 'Videos' : 'Creators'}</b><small>tap to add or remove</small></div>
        <div class="chips">${set.map((c) => chip('creator', c.code, c.label, S.creators.includes(c.code), ` <span class="cd">${c.code}</span>`)).join('')}</div></div>
        <div class="field"><div class="field-head"><b>Ads per creative</b><small>for testing several cuts of the same creative</small></div>
        <span class="stepper"><button type="button" data-step="-1" aria-label="Fewer" ${S.perCreator <= 1 ? 'disabled' : ''}>−</button><output>${S.perCreator}</output><button type="button" data-step="1" aria-label="More" ${S.perCreator >= CFG.maxAdsPerCreator ? 'disabled' : ''}>+</button></span>
        <span class="muted" style="margin-left:10px">${total ? `${total} ad${total === 1 ? '' : 's'} will be built` : 'No creatives picked yet'}</span></div></div>`;
    } else {
      html += `<div class="card"><h2>No ad names needed</h2><p class="lead">${esc(x.platform)} ${esc(x.type)} tracks leads at ad-group level, so the new ad set gets the tracking code and the ads inside it keep the platform's own names.</p></div>`;
    }
    html += `<div class="card"><h3>Made by</h3><div class="chips">${CFG.people.map((p) => chip('madeBy', p, p, S.madeBy === p)).join('')}</div>
      <p class="note">Remembered on this device. Kept in History only, never in a name.</p></div>`;
    $('#stage').innerHTML = html;
  }

  let lastBuild = null;
  function renderStep4() {
    const b = buildRows(); lastBuild = b;
    const { x, rows } = b;
    const camp = rows[0]; const adset = rows[1]; const ads = rows.slice(2);
    const node = (r, lvl) => `<div class="node ${r.isNew ? 'is-new' : ''}"><div class="node-head"><span class="lvl">${lvl}</span>${r.isNew ? '<span class="pill new">New</span>' : '<span class="pill reuse">Existing · reused</span>'}</div>
      <div class="node-row">${nameHTML(r.name)}${copyBtn(r.name, 'Copy')}</div>${r.code ? extras(r) : ''}</div>`;
    const tree = `<ul class="tree"><li>${node(camp, 'Campaign')}<ul><li>${node(adset, x.social ? 'Ad set' : 'Ad group')}${ads.length ? `<ul>${ads.map((a) => `<li>${node(a, 'Ad')}</li>`).join('')}</ul>` : ''}</li></ul></li></ul>`;
    const issues = checks(rows);
    const blocked = issues.some((i) => i.k === 'bad');
    const legend = [['platform', 'Platform'], ['type', 'Type'], ['product', 'Product'], ['cnum', 'Campaign no.'], ['asnum', 'Ad set no.'], ['creator', 'Creative'], ['adnum', 'Ad no.']]
      .map(([k, l]) => `<span><i style="background:var(--t-${k})"></i>${l}</span>`).join('');

    $('#stage').innerHTML = `
      <div class="card"><div class="actions" style="margin-bottom:14px"><div><h2>Your names</h2><p class="lead" style="margin:0">Hover any coloured part to see which choice made it.</p></div></div>
        <div class="legend" style="margin-bottom:12px">${legend}</div>${tree}</div>
      <div class="card"><h3>Checks</h3><ul class="issues">${issues.map((i) => `<li class="issue ${i.k}"><span>${esc(i.m)}</span>${i.reuse ? `<button type="button" class="btn sm" data-reuse-mode="${i.reuse.mode}" data-reuse-key="${esc(i.reuse.key)}">Yes, reuse it</button>` : ""}</li>`).join("")}</ul></div>
      <div class="card"><div class="actions">
        <button type="button" class="btn" id="copy-table">${ICON.table}Copy all as table</button>
        <span class="spacer"></span>
        <button type="button" class="btn primary" id="save" ${blocked ? 'disabled' : ''}>${ICON.save}Save to history</button>
      </div><p class="note">The table pastes straight into a sheet: level, name, tracking code, lead-system label and link. Saving records who made what and reserves these numbers and codes.</p></div>`;
  }
  const copyBtn = (text, label) => `<button type="button" class="btn sm" data-copy="${esc(text)}">${ICON.copy}${label}</button>`;
  const extras = (r) => `<div class="extras">
      <div class="extra"><span>Tracking code</span><code class="cm">${esc(r.code)}</code>${copyBtn(r.code, 'Copy')}</div>
      <div class="extra"><span>Lead-system label</span><code>${esc(r.label)}</code>${copyBtn(r.label, 'Copy')}</div>
      <div class="extra"><span>Tracking link</span><code class="url" title="${esc(r.link)}">${esc(r.link)}</code>${copyBtn(r.link, 'Copy')}</div></div>`;

  function renderSaved() {
    const n = S.saved.rows.filter((r) => r.isNew).length;
    $('#stage').innerHTML = `<div class="card done-card"><div class="tick">${ICON.save}</div><h2>Saved ${n} new name${n === 1 ? '' : 's'}</h2>
      <p class="lead">Recorded under ${esc(S.saved.madeBy)}. The numbers and codes are now reserved, so the next build moves on to the next free ones.</p>
      <div class="actions" style="justify-content:center"><button type="button" class="btn primary" id="again">Build something else</button>
      ${S.saved.lastAdset ? `<button type="button" class="btn" id="more-ads">Add more ads to ${esc(S.saved.lastAdset)}</button>` : ''}</div></div>`;
  }

  function renderDock() {
    const back = $('#btn-back'); const next = $('#btn-next'); const pv = $('#dock-preview');
    $('#dock').hidden = view !== 'build' || !!S.saved;
    back.disabled = S.step === 1;
    next.hidden = S.step === 4;
    next.disabled = !stepOK(S.step);
    const x = context();
    if (S.step === 4) { pv.innerHTML = '<em>Check the names, then copy or save</em>'; back.style.marginRight = 'auto'; return; }
    back.style.marginRight = '';
    if (!S.mode) pv.innerHTML = '<em>Start by choosing what you are creating</em>';
    else if (!x) pv.innerHTML = S.step === 1 ? '<em>Pick the parent from the list</em>' : '<em>Choose platform, type and product</em>';
    else pv.textContent = x.adsetName ? `${x.campaignName}  ›  ${x.adsetName}` : x.campaignName;
  }

  function render() {
    if (view !== 'build') { renderDock(); return; }
    renderPath();
    if (S.saved) renderSaved();
    else ({ 1: renderStep1, 2: renderStep2, 3: renderStep3, 4: renderStep4 })[S.step]();
    renderDock();
  }

  // ---------- actions ----------
  function go(n) { if (n >= 1 && n <= 4 && canReach(n)) { S.step = n; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }

  function pick(group, value) {
    if (group === 'platform') { if (S.platform !== value) { S.platform = value; S.type = null; S.product = null; S.asProduct = null; S.creators = []; } }
    else if (group === 'type') {
      if (S.type !== value) {
        S.type = value; S.creators = [];
        const t = typeCfg(S.platform, value);
        S.product = t.products.length === 1 ? t.products[0] : null; S.asProduct = null;
      }
    }
    else if (group === 'product') { S.product = value; S.asProduct = null; }
    else if (group === 'asProduct') S.asProduct = value;
    else if (group === 'audience' || group === 'location') S[group] = S[group] === value ? null : value;
    else if (group === 'creator') S.creators = S.creators.includes(value) ? S.creators.filter((c) => c !== value) : [...S.creators, value];
    else if (group === 'madeBy') { S.madeBy = value; store.set(LS.madeBy, value); }
    codeCache = {};
    render();
  }

  function setMode(m) {
    if (S.mode === m) return;
    const keep = { madeBy: S.madeBy };
    S = Object.assign(blank(), keep, { mode: m });
    codeCache = {};
    render();
    const q = $('#q'); if (q) q.focus();
  }

  function setParent(key) {
    const sameMode = S.mode;
    const keep = { madeBy: S.madeBy, query: S.query, audience: S.audience, location: S.location };
    S = Object.assign(blank(), keep, { mode: sameMode });
    if (sameMode === 'adset') {
      S.parentCampaign = key;
    } else {
      S.parentAdset = key;
    }
    codeCache = {};
    renderResults(); renderPath(); renderDock();
  }

  function rowsAsTable(rows) {
    const head = ['Level', 'Name', 'New or existing', 'Tracking code', 'Lead-system label', 'Tracking link'];
    const lvl = { campaign: 'Campaign', adset: 'Ad set', ad: 'Ad' };
    return [head, ...rows.map((r) => [lvl[r.level], r.name, r.isNew ? 'New' : 'Existing', r.code || '', r.label || '', r.link || ''])].map((r) => r.join('\t')).join('\n');
  }

  function save() {
    const b = buildRows();
    if (checks(b.rows).some((i) => i.k === 'bad')) return;
    const entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      savedAt: new Date().toISOString(), madeBy: S.madeBy, mode: S.mode,
      notes: { objective: b.x.cfg.objective, audience: S.audience, location: S.location },
      rows: b.rows
    };
    const hist = store.get(LS.history, []);
    hist.push(entry); store.set(LS.history, hist);
    entry.rows.forEach(addSavedRow);
    codeCache = {};
    S.saved = { rows: entry.rows, madeBy: entry.madeBy, lastAdset: b.x.social ? b.x.adsetName : null };
    render();
    toast('Saved to history');
  }

  async function copy(text, btn) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
    }
    if (ok && btn) { btn.classList.add('copied'); setTimeout(() => btn.classList.remove('copied'), 1200); }
    toast(ok ? 'Copied' : 'Copy blocked: select the text and press Ctrl or Cmd + C');
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
  }


  // ---------- files ----------
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function pickFile(onText) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => { const f = inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => onText(String(r.result)); r.readAsText(f); };
    inp.click();
  }
  const csvCell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const stamp = () => new Date().toISOString().slice(0, 10);

  // ================= LIBRARY =================
  const L = { q: '', platform: 'All', status: 'All', product: 'All' };
  const fchip = (attr, key, value, label, on) => `<button type="button" class="chip sm" ${attr}="${key}" data-value="${esc(value)}" aria-pressed="${on}">${esc(label)}</button>`;

  function renderLibrary() {
    const root = $('#view-library');
    if (!root.dataset.ready) {
      root.innerHTML = `<div class="card">
        <div class="view-head"><div><h2>Library</h2><p class="lead" id="lib-sum"></p></div></div>
        <input class="search" id="lq" type="search" autocomplete="off" placeholder="Search names, codes, labels or creators, e.g. CM65172 or CreatorB">
        <div class="filters" id="lib-filters"></div></div>
        <div class="card"><div id="lib-tree"></div></div>`;
      root.dataset.ready = '1';
    }
    const plats = ['All', ...new Set(lib.campaigns.map((c) => c.platform))];
    $('#lib-filters').innerHTML = `
      <div class="frow"><span>Platform</span>${plats.map((p) => fchip('data-lf', 'platform', p, p === 'All' ? 'All' : p, L.platform === p)).join('')}</div>
      <div class="frow"><span>Status</span>${[['All', 'All'], ['live', 'Live'], ['paused', 'Paused'], ['saved', 'Saved here']].map(([v, l]) => fchip('data-lf', 'status', v, l, L.status === v)).join('')}</div>
      <div class="frow"><span>Product</span>${[['All', 'All'], ['P1', 'P1'], ['P2', 'P2']].map(([v, l]) => fchip('data-lf', 'product', v, l, L.product === v)).join('')}</div>`;
    $('#lib-sum').textContent = `${lib.campaigns.length} campaigns, ${lib.adsets.length} ad sets, ${lib.ads.length} ads and ${lib.codes.size} tracking codes. Status as of 31 Oct 2026, plus anything saved here.`;
    renderLibTree();
  }

  function renderLibTree() {
    const q = L.q.trim().toLowerCase();
    const hit = (s) => !q || s.toLowerCase().includes(q);
    const st = (x) => L.status === 'All' || x.status === L.status;
    let nC = 0, nA = 0, nD = 0;
    const html = lib.campaigns.slice().sort((a, b) => a.num - b.num).map((c) => {
      if (L.platform !== 'All' && c.platform !== L.platform) return '';
      const cHit = hit(`${c.name} ${c.type}`);
      const kids = lib.adsets.filter((a) => a.campaignId === c.id && (L.product === 'All' || a.product === L.product))
        .sort((a, b) => a.num - b.num).map((a) => {
          const aHit = cHit || hit(`${a.name} ${a.code || ''} ${a.label || ''}`);
          const ads = lib.ads.filter((d) => d.adsetName === a.name && st(d) && (aHit || hit(`${d.name} ${d.code} ${d.label || ''} ${d.creator}`)))
            .sort((x, y) => x.num - y.num);
          if (!((st(a) && aHit) || ads.length)) return '';
          nA++; nD += ads.length;
          const asCode = a.code ? `<div class="lt-codes"><code class="cm">${esc(a.code)}</code><code>${esc(a.label || '')}</code></div>` : '';
          const actions = `${copyBtn(a.name, 'Copy')}${c.level === 'ad' ? `<button type="button" class="btn sm" data-use-adset="${esc(a.name)}">Add ads</button>` : ''}`;
          if (c.level !== 'ad') return `<div class="lt-row lt-as"><div class="lt-main">${nameHTML(a.name)}${statusPill(a.status)}</div>${asCode}<div class="lt-act">${actions}</div></div>`;
          const open = q && !aHit && ads.length ? 'open' : '';
          return `<details class="lt lt-as" ${open}><summary><span class="caret" aria-hidden="true"></span><div class="lt-main">${nameHTML(a.name)}<span class="muted sm">${lib.ads.filter((d) => d.adsetName === a.name).length} ads</span>${statusPill(a.status)}</div><div class="lt-act">${actions}</div></summary>
            <div class="lt-kids">${ads.map((d) => `<div class="lt-row lt-ad"><div class="lt-main">${nameHTML(d.name)}${statusPill(d.status)}</div><div class="lt-codes"><code class="cm">${esc(d.code)}</code><code>${esc(d.label || '')}</code></div><div class="lt-act">${copyBtn(d.name, 'Copy')}</div></div>`).join('') || '<p class="note">No ads match the filters.</p>'}</div></details>`;
        }).join('');
      if (!kids && !(st(c) && cHit && L.product === 'All')) return '';
      nC++;
      const open = q && kids ? 'open' : '';
      return `<details class="lt lt-c" ${open}><summary><span class="caret" aria-hidden="true"></span><div class="lt-main">${nameHTML(c.name)}<span class="muted sm">${esc(c.platform)} ${esc(c.type)} · ${lib.adsets.filter((a) => a.campaignId === c.id).length} ad sets</span>${statusPill(c.status)}</div>
        <div class="lt-act">${copyBtn(c.name, 'Copy')}<button type="button" class="btn sm" data-use-campaign="${esc(c.id)}">Add ad set</button></div></summary>
        <div class="lt-kids">${kids || '<p class="note">No ad sets match the filters.</p>'}</div></details>`;
    }).join('');
    $('#lib-tree').innerHTML = `<p class="note" style="margin:0 0 10px">Showing ${plural(nC, "campaign")}, ${plural(nA, "ad set")}, ${plural(nD, "ad")}.${q ? ' Matches are opened for you.' : ' Open a campaign to see its ad sets.'}</p>` +
      (html || '<p class="lead">Nothing matches. Clear the search or a filter.</p>');
  }

  function useAsParent(mode, key) {
    S = Object.assign(blank(), { madeBy: S.madeBy, mode, query: mode === 'ads' ? key : '' });
    if (mode === 'adset') S.parentCampaign = key; else S.parentAdset = key;
    S.step = 2; codeCache = {};
    if (location.hash !== '#build') location.hash = '#build'; else render();
    window.scrollTo({ top: 0 });
  }

  // ================= HISTORY =================
  const H = { q: '', person: 'All', range: 'all', from: '', to: '' };
  const dayKey = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const MODE_TEXT = { campaign: 'New campaign', adset: 'New ad set', ads: 'New ads' };

  function inRange(e) {
    if (H.range === 'all') return true;
    const k = dayKey(e.savedAt); const today = dayKey(new Date().toISOString());
    const daysAgo = (n) => dayKey(new Date(Date.now() - n * 864e5).toISOString());
    if (H.range === 'today') return k === today;
    if (H.range === '7') return k >= daysAgo(6);
    if (H.range === '30') return k >= daysAgo(29);
    if (H.range === 'month') return k.slice(0, 7) === today.slice(0, 7);
    if (H.range === 'custom') return (!H.from || k >= H.from) && (!H.to || k <= H.to);
    return true;
  }
  function historyFiltered() {
    const q = H.q.trim().toLowerCase();
    return store.get(LS.history, []).filter((e) => inRange(e) && (H.person === 'All' || e.madeBy === H.person) &&
      (!q || (e.madeBy + ' ' + e.rows.map((r) => `${r.name} ${r.code || ''} ${r.label || ''}`).join(' ')).toLowerCase().includes(q)));
  }

  function renderHistory() {
    const root = $('#view-history');
    if (!root.dataset.ready) {
      root.innerHTML = `<div class="card">
        <div class="view-head"><div><h2>History</h2><p class="lead">Every saved build, newest first. Kept in this browser for the demo; export to share or back up.</p></div>
          <div class="actions"><button type="button" class="btn sm" id="h-csv">Export CSV</button><button type="button" class="btn sm" id="h-json">Export JSON</button>
          <button type="button" class="btn sm" id="h-import">Import JSON</button><button type="button" class="btn sm danger" id="h-clear">Clear</button></div></div>
        <div class="filters"><div class="frow" id="h-people"></div>
          <div class="frow"><span>When</span><select id="h-range" class="select">
            <option value="all">All time</option><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="month">This month</option><option value="custom">Pick dates</option></select>
            <span id="h-custom" hidden><input type="date" id="h-from" class="select"> to <input type="date" id="h-to" class="select"></span></div></div>
        <input class="search" id="hq" type="search" autocomplete="off" placeholder="Search names, codes or labels"></div>
        <div id="h-list"></div>`;
      root.dataset.ready = '1';
    }
    renderHistoryBody();
  }

  function renderHistoryBody() {
    const all = store.get(LS.history, []);
    const inR = all.filter(inRange);
    const count = (list) => list.reduce((s, e) => s + e.rows.filter((r) => r.isNew).length, 0);
    const people = ['All', ...new Set([...CFG.people, ...all.map((e) => e.madeBy)])];
    $('#h-people').innerHTML = '<span>Made by</span>' + people.map((p) => {
      const n = count(p === 'All' ? inR : inR.filter((e) => e.madeBy === p));
      return `<button type="button" class="chip sm" data-hp="${esc(p)}" aria-pressed="${H.person === p}">${esc(p === 'All' ? 'Everyone' : p)} <span class="cnt">${n}</span></button>`;
    }).join('');
    $('#h-range').value = H.range; $('#h-custom').hidden = H.range !== 'custom';
    const list = historyFiltered().sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    if (!all.length) { $('#h-list').innerHTML = '<div class="card placeholder"><h2>Nothing saved yet</h2><p>Build some names and press "Save to history". They will appear here, grouped by day.</p><p><a href="#build">Go to Build</a></p></div>'; return; }
    const groups = {};
    list.forEach((e) => { (groups[dayKey(e.savedAt)] = groups[dayKey(e.savedAt)] || []).push(e); });
    const today = dayKey(new Date().toISOString()); const yest = dayKey(new Date(Date.now() - 864e5).toISOString());
    const dayLabel = (k) => k === today ? 'Today' : k === yest ? 'Yesterday' : new Date(k + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    $('#h-list').innerHTML = `<p class="note" style="margin:0 0 8px">${list.length} of ${plural(all.length, "save")} · ${plural(count(list), "new name")}</p>` + (Object.keys(groups).map((k) => `
      <section class="day"><h3 class="day-h">${dayLabel(k)}<span>${plural(count(groups[k]), "name")}</span></h3>
      ${groups[k].map((e) => `<article class="card entry"><header><b>${MODE_TEXT[e.mode] || 'Build'}</b><span class="muted">${new Date(e.savedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · ${esc(e.madeBy)}</span>
        ${[e.notes && e.notes.objective, e.notes && e.notes.audience, e.notes && e.notes.location].filter(Boolean).map((n) => `<span class="tag">${esc(n)}</span>`).join('')}</header>
        <ul class="entry-rows">${e.rows.map((r) => `<li class="${r.isNew ? '' : 'old'}">${nameHTML(r.name)}${r.isNew ? '' : '<span class="muted sm">existing</span>'}${r.code ? `<code class="cm">${esc(r.code)}</code>` : ''}</li>`).join('')}</ul></article>`).join('')}</section>`).join('') ||
      '<div class="card"><p class="lead" style="margin:0">No saves match these filters.</p></div>');
  }

  function exportHistory(kind) {
    const list = historyFiltered();
    if (!list.length) return toast('Nothing to export with these filters');
    if (kind === 'json') return download(`name-builder-history-${stamp()}.json`, JSON.stringify({ kind: 'cnb-history', version: 1, entries: list }, null, 2), 'application/json');
    const head = ['saved_at', 'made_by', 'build', 'level', 'name', 'new_or_existing', 'tracking_code', 'lead_system_label', 'tracking_link', 'objective', 'audience', 'location'];
    const lines = [head.join(',')];
    list.forEach((e) => e.rows.forEach((r) => lines.push([e.savedAt, e.madeBy, MODE_TEXT[e.mode], r.level, r.name, r.isNew ? 'new' : 'existing', r.code, r.label, r.link,
      e.notes && e.notes.objective, e.notes && e.notes.audience, e.notes && e.notes.location].map(csvCell).join(','))));
    download(`name-builder-history-${stamp()}.csv`, lines.join('\n'), 'text/csv');
  }

  function importHistory(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { return toast('That file is not JSON'); }
    const entries = data && data.kind === 'cnb-history' && Array.isArray(data.entries) ? data.entries : null;
    const valid = entries && entries.every((e) => e && e.id && e.savedAt && e.madeBy && Array.isArray(e.rows) && e.rows.every((r) => r && r.name && r.level));
    if (!valid) return toast('Not a history export from this tool');
    const hist = store.get(LS.history, []); const have = new Set(hist.map((e) => e.id));
    const fresh = entries.filter((e) => !have.has(e.id));
    fresh.forEach((e) => { hist.push(e); e.rows.forEach(addSavedRow); });
    store.set(LS.history, hist);
    codeCache = {};
    renderHistoryBody();
    toast(fresh.length ? `Added ${fresh.length} save${fresh.length === 1 ? '' : 's'}; ${entries.length - fresh.length} already here` : 'Everything in that file is already here');
  }

  // ================= SETTINGS =================
  let D = null; let sErrors = [];
  const TOKEN = /^[A-Za-z0-9]+$/;
  const UTM = /^[A-Za-z0-9_.-]+$/;

  function validateCfg(c) {
    const err = []; const add = (path, msg) => err.push({ path, msg });
    const uniq = (arr, path, what) => { const seen = {}; arr.forEach((v, i) => { const k = String(v).toLowerCase(); if (seen[k]) add(`${path}.${i}`, `${what} "${v}" is listed twice.`); seen[k] = 1; }); };
    if (!c || !Array.isArray(c.platforms) || !Array.isArray(c.types) || !Array.isArray(c.products) || !c.creatorSets) return [{ path: '', msg: 'Settings are missing a required list.' }];
    c.platforms.forEach((p, i) => {
      if (!TOKEN.test(p.label || '')) add(`platforms.${i}.label`, `Platform name "${p.label || ''}" must be letters and numbers only (it goes into names).`);
      if (!TOKEN.test(p.code || '')) add(`platforms.${i}.code`, `Platform short code for "${p.label}" must be letters and numbers only.`);
    });
    uniq(c.platforms.map((p) => p.label), 'platforms', 'Platform');
    const prodCodes = c.products.map((p) => p.code);
    c.products.forEach((p, i) => {
      if (!TOKEN.test(p.code || '')) add(`products.${i}.code`, `Product code "${p.code || ''}" must be letters and numbers only.`);
      if (!clean(p.label)) add(`products.${i}.label`, 'Every product needs a display name.');
    });
    uniq(prodCodes, 'products', 'Product code');
    if (!prodCodes.includes('All')) add('products', 'Keep the "All" product (used for campaigns that cover both).');
    const pl = c.platforms.map((p) => p.label);
    c.types.forEach((t, i) => {
      const at = `types.${i}`;
      if (!pl.includes(t.platform)) add(`${at}.platform`, `Type "${t.label}" points to a platform that no longer exists.`);
      if (!TOKEN.test(t.label || '')) add(`${at}.label`, `Type name "${t.label || ''}" must be letters and numbers only.`);
      if (!TOKEN.test(t.code || '')) add(`${at}.code`, `Short code for type "${t.label}" must be letters and numbers only.`);
      if (!Array.isArray(t.products) || !t.products.length || t.products.some((p) => !prodCodes.includes(p))) add(`${at}.products`, `Products for "${t.platform} ${t.label}" must be codes from the product list, e.g. P1, P2 or All.`);
      if (!UTM.test(t.utmSource || '')) add(`${at}.utmSource`, `utm_source for "${t.platform} ${t.label}" can use letters, numbers, _ . - only.`);
      if (!UTM.test(t.utmMedium || '')) add(`${at}.utmMedium`, `utm_medium for "${t.platform} ${t.label}" can use letters, numbers, _ . - only.`);
    });
    uniq(c.types.map((t) => t.platform + ' ' + t.label), 'types', 'Type');
    ['creator', 'video'].forEach((set) => (c.creatorSets[set] || []).forEach((x, i) => {
      if (!TOKEN.test(x.code || '')) add(`creatorSets.${set}.${i}.code`, `Code "${x.code || ''}" must be letters and numbers only (it goes into ad names).`);
      if (!clean(x.label)) add(`creatorSets.${set}.${i}.label`, 'Every creative needs a display name.');
    }));
    uniq([...(c.creatorSets.creator || []), ...(c.creatorSets.video || [])].map((x) => x.code), 'creatorSets', 'Creative code');
    ['audiences', 'locations', 'people'].forEach((k) => {
      (c[k] || []).forEach((v, i) => { if (!clean(v)) add(`${k}.${i}`, 'Empty entries are not allowed.'); else if (clean(v).length > 30) add(`${k}.${i}`, `"${v}" is longer than 30 characters.`); });
      uniq((c[k] || []).map(clean), k, 'Entry');
    });
    if (!(c.people || []).length) add('people', 'Add at least one person.');
    if (!(Number.isInteger(c.maxLength) && c.maxLength >= 10 && c.maxLength <= 120)) add('maxLength', 'Length limit must be a whole number from 10 to 120.');
    if (!(Number.isInteger(c.maxAdsPerCreator) && c.maxAdsPerCreator >= 1 && c.maxAdsPerCreator <= 20)) add('maxAdsPerCreator', 'Ads per creative must be from 1 to 20.');
    if (!/^https:\/\/[^\s?#]+\/$/.test(c.landingBase || '')) add('landingBase', 'Landing page base must start with https:// and end with /.');
    return err;
  }

  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  function setPath(o, p, v) { const ks = p.split('.'); const last = ks.pop(); const parent = ks.reduce((a, k) => a[k], o); parent[last] = v; }
  const errAt = (p) => sErrors.some((e) => e.path === p) ? ' bad' : '';
  const inp = (path, cls = '', ph = '') => `<input class="tin${cls ? ' ' + cls : ''}${errAt(path)}" data-path="${path}" value="${esc(getPath(D, path) ?? '')}" placeholder="${esc(ph)}" aria-label="${esc(ph || path)}">`;
  const del = (path, label) => `<button type="button" class="icon-btn" data-del="${path}" aria-label="Remove ${esc(label)}" title="Remove">×</button>`;
  const sel = (path, opts) => `<select class="tin${errAt(path)}" data-path="${path}" aria-label="${path}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(getPath(D, path)) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;

  function pairList(path, title, hint, labelPh, codePh, addLabel, locked = () => false) {
    const arr = getPath(D, path) || [];
    return `<div class="elist"><div class="field-head"><b>${title}</b><small>${hint}</small></div>
      <div class="ehead"><span>${labelPh}</span><span>${codePh}</span><span></span></div>
      ${arr.map((x, i) => `<div class="erow">${inp(`${path}.${i}.label`, '', labelPh)}${locked(x) ? `<span class="tin ro mono">${esc(x.code)}</span>` : inp(`${path}.${i}.code`, 'mono', codePh)}${locked(x) ? '<span></span>' : del(`${path}.${i}`, x.label)}</div>`).join('')}
      <button type="button" class="btn sm ghost" data-add="${path}">+ ${addLabel}</button></div>`;
  }
  function textList(path, title, hint, addLabel) {
    const arr = getPath(D, path) || [];
    return `<div class="elist"><div class="field-head"><b>${title}</b><small>${hint}</small></div>
      ${arr.map((v, i) => `<div class="erow one">${inp(`${path}.${i}`, '', title)}${del(`${path}.${i}`, v)}</div>`).join('')}
      <button type="button" class="btn sm ghost" data-add="${path}">+ ${addLabel}</button></div>`;
  }

  function renderSettings() {
    if (!D) D = clone(CFG);
    const dirty = JSON.stringify(D) !== JSON.stringify(CFG);
    const plats = D.platforms.map((p) => [p.label, p.label]);
    $('#view-settings').innerHTML = `
      <div class="card settings-bar"><div class="view-head"><div><h2>Settings</h2><p class="lead">Change the choices people tap in Build. Open to everyone in this demo; a team version would sit behind a sign-in.</p></div>
        <div class="actions"><button type="button" class="btn sm" id="s-export">Export</button><button type="button" class="btn sm" id="s-import">Import</button><button type="button" class="btn sm danger" id="s-reset">Reset to defaults</button></div></div>
        ${sErrors.length ? `<ul class="issues" style="margin-top:12px">${sErrors.map((e) => `<li class="issue bad">${esc(e.msg)}</li>`).join('')}</ul>` : ''}
        <div class="actions save-row"><span class="muted" id="s-dirty">${dirty ? 'You have unsaved changes.' : 'All changes saved.'}</span><span class="spacer"></span>
          <button type="button" class="btn" id="s-discard" ${dirty ? '' : 'disabled'}>Discard</button><button type="button" class="btn primary" id="s-save" ${dirty ? '' : 'disabled'}>Save changes</button></div></div>

      <div class="card"><h3>Name parts</h3><p class="note" style="margin:-4px 0 14px">Names in the first column appear in campaign and ad names; short codes go into the lead-system label. Letters and numbers only.</p>
        <div class="egrid">
          ${pairList('platforms', 'Platforms', 'name in campaign · code in label', 'Name', 'Code', 'Add platform')}
          ${pairList('products', 'Products', 'display name · code in names', 'Display name', 'Code', 'Add product', (x) => x.code === 'All')}
          ${pairList('creatorSets.creator', 'Creators', 'Meta ads', 'Display name', 'Code in ad name', 'Add creator')}
          ${pairList('creatorSets.video', 'Videos', 'YouTube ads', 'Display name', 'Code in ad name', 'Add video')}
        </div></div>

      <div class="card"><h3>Campaign types</h3><p class="note" style="margin:-4px 0 14px">Each platform shows only its own types in Build. "Code sits on" decides whether one tracking code goes on each ad group (search) or on each ad (social and video).<span class="phone-only"> Swipe the table sideways to see every column.</span></p>
        <div class="types">
          <div class="trow thead"><span>Platform</span><span>Type</span><span>Label code</span><span>Objective</span><span>Code sits on</span><span>Products</span><span>utm_source</span><span>utm_medium</span><span></span></div>
          ${D.types.map((t, i) => `<div class="trow">
            ${sel(`types.${i}.platform`, plats)}${inp(`types.${i}.label`, '', 'Type')}${inp(`types.${i}.code`, 'mono', 'Code')}
            ${sel(`types.${i}.objective`, [['Lead', 'Lead'], ['Sales', 'Sales'], ['Awareness', 'Awareness']])}
            ${sel(`types.${i}.level`, [['ad_group', 'Ad group'], ['ad', 'Ad']])}
            <input class="tin mono${errAt(`types.${i}.products`)}" data-path="types.${i}.products" data-kind="list" value="${esc((t.products || []).join(', '))}" aria-label="Products" placeholder="P1, P2">
            ${inp(`types.${i}.utmSource`, 'mono', 'utm_source')}${inp(`types.${i}.utmMedium`, 'mono', 'utm_medium')}${del(`types.${i}`, t.platform + ' ' + t.label)}</div>`).join('')}
          <button type="button" class="btn sm ghost" data-add="types">+ Add type</button></div></div>

      <div class="card"><h3>Notes and people</h3><div class="egrid three">
        ${textList('audiences', 'Audiences', 'saved with history', 'Add audience')}
        ${textList('locations', 'Locations', 'saved with history', 'Add location')}
        ${textList('people', 'People', 'the "Made by" list', 'Add person')}</div></div>

      <div class="card"><h3>Limits and link</h3><div class="egrid three">
        <label class="lf"><b>Name length limit</b><small>warn above this many characters</small><input class="tin${errAt('maxLength')}" type="number" min="10" max="120" data-path="maxLength" data-kind="num" value="${esc(D.maxLength)}"></label>
        <label class="lf"><b>Max ads per creative</b><small>for bulk mode</small><input class="tin${errAt('maxAdsPerCreator')}" type="number" min="1" max="20" data-path="maxAdsPerCreator" data-kind="num" value="${esc(D.maxAdsPerCreator)}"></label>
        <label class="lf"><b>Landing page base</b><small>the product code is added after it</small><input class="tin mono${errAt('landingBase')}" data-path="landingBase" value="${esc(D.landingBase)}"></label></div></div>`;
  }

  function settingsInput(el) {
    const p = el.dataset.path; let v = el.value;
    if (el.dataset.kind === 'num') v = v === '' ? '' : Number(v);
    else if (el.dataset.kind === 'list') v = v.split(',').map((s) => s.trim()).filter(Boolean);
    else if (el.tagName !== 'SELECT') v = p.startsWith('landingBase') ? v.trim() : v;
    setPath(D, p, v);
    if (p.endsWith('.platform') && p.startsWith('types')) { /* nothing else depends on it */ }
    const dirty = JSON.stringify(D) !== JSON.stringify(CFG);
    $('#s-dirty').textContent = dirty ? 'You have unsaved changes.' : 'All changes saved.';
    $('#s-save').disabled = !dirty; $('#s-discard').disabled = !dirty;
  }

  function normaliseDraft(c) {
    const n = clone(c);
    n.platforms.forEach((p) => { p.label = clean(p.label); p.code = clean(p.code).toUpperCase(); });
    n.products.forEach((p) => { p.label = clean(p.label); p.code = clean(p.code); });
    n.types.forEach((t) => { ['label', 'code', 'utmSource', 'utmMedium'].forEach((k) => { t[k] = clean(t[k]); }); t.code = t.code.toUpperCase(); t.creatorSet = t.level === 'ad' ? (t.platform === 'Google' ? 'video' : 'creator') : undefined; if (!t.creatorSet) delete t.creatorSet; });
    ['creator', 'video'].forEach((s) => (n.creatorSets[s] || []).forEach((x) => { x.label = clean(x.label); x.code = clean(x.code); }));
    ['audiences', 'locations', 'people'].forEach((k) => { n[k] = (n[k] || []).map(clean); });
    n.landingBase = clean(n.landingBase);
    return n;
  }

  function saveSettings() {
    const n = normaliseDraft(D);
    sErrors = validateCfg(n);
    if (sErrors.length) { renderSettings(); toast('Fix the highlighted fields first'); return; }
    CFG = n; D = clone(n); store.set(LS.settings, CFG);
    if (!CFG.people.includes(S.madeBy)) { S.madeBy = null; store.set(LS.madeBy, null); }
    S = Object.assign(blank(), { madeBy: S.madeBy }); codeCache = {};
    renderSettings(); toast('Settings saved');
  }

  function settingsAdd(path) {
    const arr = getPath(D, path);
    if (path === 'types') arr.push({ platform: D.platforms[0] ? D.platforms[0].label : '', label: '', code: '', objective: 'Lead', level: 'ad_group', products: ['P1', 'P2'], utmSource: '', utmMedium: 'cpc' });
    else if (['audiences', 'locations', 'people'].includes(path)) arr.push('');
    else arr.push({ label: '', code: '' });
    sErrors = []; renderSettings();
    const ins = document.querySelectorAll(`[data-path^="${path}.${arr.length - 1}"]`); if (ins[0]) ins[0].focus();
  }
  function settingsDel(path) {
    const ks = path.split('.'); const i = +ks.pop(); getPath(D, ks.join('.')).splice(i, 1);
    sErrors = []; renderSettings();
  }

  function importSettings(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { return toast('That file is not JSON'); }
    const c = data && data.kind === 'cnb-settings' ? data.config : null;
    if (!c) return toast('Not a settings export from this tool');
    c.version = DEFAULTS.version;
    const errs = validateCfg(normaliseDraft(c));
    if (errs.length) { sErrors = errs; D = c; renderSettings(); return toast('Imported with problems: fix them, then save'); }
    D = c; sErrors = []; renderSettings(); toast('Imported. Check it, then press Save changes');
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, a[data-view]');
    if (!t) return;
    if (t.tagName === 'BUTTON' && t.closest('summary')) e.preventDefault();
    if (t.dataset.goto) return go(+t.dataset.goto);
    if (t.dataset.mode) return setMode(t.dataset.mode);
    if (t.dataset.parent) return setParent(t.dataset.parent);
    if (t.dataset.group) return pick(t.dataset.group, t.dataset.value);
    if (t.dataset.step) { S.perCreator = Math.min(CFG.maxAdsPerCreator, Math.max(1, S.perCreator + +t.dataset.step)); codeCache = {}; return render(); }
    if (t.dataset.copy !== undefined) return copy(t.dataset.copy, t);
    if (t.dataset.reuseMode) return useAsParent(t.dataset.reuseMode, t.dataset.reuseKey);
    if (t.dataset.useCampaign) return useAsParent('adset', t.dataset.useCampaign);
    if (t.dataset.useAdset) return useAsParent('ads', t.dataset.useAdset);
    if (t.dataset.lf) { L[t.dataset.lf] = t.dataset.value; return renderLibrary(); }
    if (t.dataset.hp) { H.person = t.dataset.hp; return renderHistoryBody(); }
    if (t.dataset.add) return settingsAdd(t.dataset.add);
    if (t.dataset.del) return settingsDel(t.dataset.del);
    switch (t.id) {
      case 'btn-next': return go(S.step + 1);
      case 'btn-back': return go(S.step - 1);
      case 'copy-table': return lastBuild && copy(rowsAsTable(lastBuild.rows), t);
      case 'save': return save();
      case 'again': S = Object.assign(blank(), { madeBy: S.madeBy }); return render();
      case 'more-ads': { const a = S.saved.lastAdset; S = Object.assign(blank(), { madeBy: S.madeBy, mode: 'ads', parentAdset: a, query: a }); return render(); }
      case 'h-csv': return exportHistory('csv');
      case 'h-json': return exportHistory('json');
      case 'h-import': return pickFile(importHistory);
      case 'h-clear':
        if (!store.get(LS.history, []).length) return toast('History is already empty');
        if (confirm('Delete all saved history in this browser? Export it first if you need it. This cannot be undone.')) { store.set(LS.history, []); location.reload(); }
        return;
      case 's-save': return saveSettings();
      case 's-discard': D = clone(CFG); sErrors = []; return renderSettings();
      case 's-export': return download(`name-builder-settings-${stamp()}.json`, JSON.stringify({ kind: 'cnb-settings', config: CFG }, null, 2), 'application/json');
      case 's-import': return pickFile(importSettings);
      case 's-reset':
        if (confirm('Reset every list and limit to the built-in defaults? Your history is kept.')) {
          try { localStorage.removeItem(LS.settings); } catch (err) { /* ignore */ }
          CFG = clone(DEFAULTS); D = clone(CFG); sErrors = []; S = Object.assign(blank(), { madeBy: CFG.people.includes(S.madeBy) ? S.madeBy : null }); codeCache = {};
          renderSettings(); toast('Back to defaults');
        }
        return;
    }
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'q') { S.query = t.value; renderResults(); }
    else if (t.id === 'lq') { L.q = t.value; renderLibTree(); }
    else if (t.id === 'hq') { H.q = t.value; renderHistoryBody(); }
    else if (t.id === 'h-from' || t.id === 'h-to') { H[t.id === 'h-from' ? 'from' : 'to'] = t.value; renderHistoryBody(); }
    else if (t.dataset.path && t.closest('#view-settings')) settingsInput(t);
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'h-range') { H.range = t.value; renderHistoryBody(); }
    else if (t.tagName === 'SELECT' && t.dataset.path && t.closest('#view-settings')) settingsInput(t);
  });

  // ---------- views (hash routing) ----------
  let view = 'build';
  function route() {
    view = (location.hash || '#build').slice(1);
    if (!['build', 'library', 'history', 'settings'].includes(view)) view = 'build';
    document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== 'view-' + view; });
    document.querySelectorAll('.mainnav a').forEach((a) => { a.classList.toggle('on', a.dataset.view === view); if (a.dataset.view === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (view === 'library') renderLibrary();
    if (view === 'history') renderHistory();
    if (view === 'settings') { if (!D || JSON.stringify(D) === JSON.stringify(CFG)) D = clone(CFG); renderSettings(); }
    render();
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', (e) => { if (D && JSON.stringify(D) !== JSON.stringify(CFG)) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- start ----------
  async function start() {
    try {
      const [c, t] = await Promise.all(['data/dim_campaigns.csv', 'data/dim_tracking_codes.csv'].map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.text(); })));
      buildLibrary(parseCSV(c), parseCSV(t));
      mergeHistory(store.get(LS.history, []));
    } catch (err) {
      $('#stage').innerHTML = '<div class="card"><h2>Could not load the demo data</h2><p class="lead">Open this page through a web server (for example the live link) rather than as a local file.</p></div>';
      return;
    }
    route();
  }
  // Exposed for automated checks only.
  window.CNB = { lib, tokenize, parseCSV, get state() { return S; }, get config() { return CFG; }, buildRows, checks, context, validateCfg, normaliseDraft };
  start();
})();
