// OMS Control Tower — rendering, filters and interactions (mock data only).

const state = {
  sources: new Set(SOURCES.map(s => s.id)),
  brands: new Set(BRANDS.map(b => b.id)),
  stores: new Set(BASE.stores.map(s => s.code)),
  storeQuery: '',      // text typed in the Store filter search box
  open: null,          // which dropdown is open: 'source' | 'store' | 'qcSort' | 'o2pSort' | 'profile' | null
  qcSort: 'count',
  o2pSort: 'pct',
  dateFrom: null,      // ISO yyyy-mm-dd; set to last 30 days on load
  dateTo: null,
  dateDraft: null,     // { from, to } while the date dropdown is open
  rmxMode: 'returns',  // delivery type × source matrix: 'returns' | 'rto'
  tick: 0,             // bumps every live refresh
};

const QC_SORTS = [
  { id: 'count', label: 'Rejection count' },
  { id: 'rate', label: 'Rejection rate' },
];

const O2P_SORTS = [
  { id: 'pct', label: 'SLA breach %', key: 'pct' },
  { id: 'count', label: 'SLA breach count', key: 'breached' },
];

// Both store tables follow the top date filter. Store base numbers are per 7 days;
// the prior period is the same length immediately before the selected range.
const periodInfo = () => ({
  mult: rangeDays() / 7,
  label: dateLabel(),
  prior: 'prior period',
  newIn: 'this period',
});

/* ---------------- helpers ---------------- */

const fmt = n => Math.round(n).toLocaleString('en-IN');
const hm = min => { const m = Math.round(min); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
const $ = id => document.getElementById(id);
// Compact duration for ageing: 35m · 6h 20m · 2d 4h
const ageFmt = min => {
  const m = Math.round(min);
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
  return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
};

/* ---------------- date range ---------------- */

const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return isoDay(d); };
const parseDay = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const rangeDays = (from = state.dateFrom, to = state.dateTo) => Math.round((parseDay(to) - parseDay(from)) / 864e5) + 1;
const shortDay = iso => parseDay(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const dateLabel = () => state.dateFrom === state.dateTo ? shortDay(state.dateFrom)
  : `${shortDay(state.dateFrom)} – ${shortDay(state.dateTo)}`;
state.dateFrom = daysAgo(29);
state.dateTo = daysAgo(0);
// Base numbers are calibrated to a 30-day window. Square root keeps short ranges
// from collapsing live numbers (open orders, SLA risk) to near zero.
const dateShare = () => Math.sqrt(rangeDays() / 30);

const DATE_PRESETS = [
  { id: 'today', label: 'Today', from: 0 },
  { id: '7', label: 'Last 7 days', from: 6 },
  { id: '30', label: 'Last 30 days', from: 29 },
  { id: '90', label: 'Last 90 days', from: 89 },
];

// Deterministic pseudo-random numbers so the same filters give the same numbers.
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rand(key) {
  let t = (hash(key) + 0x6D2B79F5) | 0;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
// "No stores ticked" and "all stores ticked" both mean every store, so they share one key.
const storeKey = () => (state.stores.size === 0 || state.stores.size === BASE.stores.length) ? 'all' : [...state.stores].join(',');
const filterKey = () => [...state.sources].join(',') + '|' + [...state.brands].join(',') + '|' + storeKey() + '|' + state.dateFrom + state.dateTo;
// Multiplier around 1 that changes with filters and each live tick.
const jit = (key, amp = 0.04) => 1 + (rand(key + filterKey() + state.tick) - 0.5) * 2 * amp;

const srcShare = () => SOURCES.filter(s => state.sources.has(s.id)).reduce((a, s) => a + s.w, 0);
const brandShare = () => BRANDS.filter(b => state.brands.has(b.id)).reduce((a, b) => a + b.w, 0);
// No store ticked = no store filter (dashboard shows every store).
const storeOn = code => state.stores.size === 0 || state.stores.has(code);
// Share of order volume coming from the selected stores.
const storeShare = () => {
  const all = BASE.stores.reduce((a, s) => a + s.orders, 0);
  return BASE.stores.filter(s => storeOn(s.code)).reduce((a, s) => a + s.orders, 0) / all;
};
const factor = () => srcShare() * brandShare() * storeShare() * dateShare();
const scale = (base, key, amp) => Math.max(0, Math.round(base * factor() * jit(key, amp)));
const selectedSources = () => SOURCES.filter(s => state.sources.has(s.id));

const toneText = { good: 'text-good', warn: 'text-warn', bad: 'text-bad', info: 'text-info', muted: 'text-muted' };

/* ---------------- filters ---------------- */

function renderDropdown(key, label, items, selected) {
  const allOn = selected.size === items.length;
  const summary = allOn ? `All ${label.toLowerCase()}s` : selected.size === 1
    ? items.find(i => selected.has(i.id)).name : `${selected.size} selected`;
  const isOpen = state.open === key;

  const list = items.map(i => `
    <label class="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-cream cursor-pointer text-[12px]">
      <input type="checkbox" class="accent-blue-600" data-dd="${key}" data-id="${i.id}" ${selected.has(i.id) ? 'checked' : ''}>
      ${i.color ? `<span class="w-2 h-2 rounded-full" style="background:${i.color}"></span>` : ''}
      <span>${i.name}</span>
    </label>`).join('');

  return `
    <div class="relative">
      <button class="flex items-center gap-2 border border-line rounded-lg px-3 py-1.5 text-[12px] bg-white hover:bg-cream" data-toggle="${key}">
        <span class="text-muted">${label}:</span><span class="font-medium">${summary}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" class="text-faint"><path d="M2 3.5 5 6.5 8 3.5" stroke="currentColor" fill="none" stroke-width="1.5"/></svg>
      </button>
      ${isOpen ? `
        <div class="fixed inset-0 z-40" data-close></div>
        <div class="absolute ${key === 'brand' ? 'right-0' : 'left-0'} mt-1 w-60 bg-white border border-line rounded-lg shadow-lg z-50 flex flex-col max-h-[50vh]">
          <div class="flex-shrink-0 border-b border-line p-2">
            <label class="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-cream cursor-pointer text-[12px] font-medium">
              <input type="checkbox" class="accent-blue-600" data-dd="${key}" data-all ${allOn ? 'checked' : ''}>
              All ${label.toLowerCase()}s
            </label>
          </div>
          <div class="overflow-y-auto p-2">${list}</div>
        </div>` : ''}
    </div>`;
}

const STORE_ITEMS = BASE.stores.map(s => ({ id: s.code, name: s.code, city: s.city }));

function storeListHtml() {
  const q = state.storeQuery.trim().toLowerCase();
  const matches = STORE_ITEMS.filter(i => !q || i.name.toLowerCase().includes(q) || i.city.toLowerCase().includes(q));
  if (!matches.length) return `<div class="px-2 py-3 text-[12px] text-faint text-center">No FCs match "${state.storeQuery.replace(/[<&"]/g, '')}"</div>`;
  return matches.map(i => `
    <label class="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-cream cursor-pointer text-[12px]">
      <input type="checkbox" class="accent-blue-600" data-dd="store" data-id="${i.id}" ${state.stores.has(i.id) ? 'checked' : ''}>
      <span class="font-medium">${i.name}</span>
      <span class="ml-auto text-[11px] text-faint">${i.city}</span>
    </label>`).join('');
}

function renderStoreFilter() {
  const selected = state.stores;
  const allOn = selected.size === STORE_ITEMS.length;
  const summary = allOn ? 'All stores' : selected.size === 0 ? 'Select stores'
    : selected.size === 1 ? [...selected][0] : `${selected.size} selected`;
  const isOpen = state.open === 'store';
  $('filter-store').innerHTML = `
    <div class="relative">
      <button class="flex items-center gap-2 border border-line rounded-lg px-3 py-1.5 text-[12px] bg-white hover:bg-cream" data-toggle="store">
        <span class="text-muted">Store:</span><span class="font-medium">${summary}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" class="text-faint"><path d="M2 3.5 5 6.5 8 3.5" stroke="currentColor" fill="none" stroke-width="1.5"/></svg>
      </button>
      ${isOpen ? `
        <div class="fixed inset-0 z-40" data-close></div>
        <div class="absolute right-0 mt-1 w-72 max-w-[calc(100vw-32px)] bg-white border border-line rounded-lg shadow-lg z-50 flex flex-col max-h-[50vh]">
          <div class="flex-shrink-0 border-b border-line p-2 space-y-1">
            <div class="relative">
              <svg class="absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
              <input id="store-search" type="text" placeholder="Search FC code or city" value="${state.storeQuery.replace(/"/g, '&quot;')}"
                class="w-full border border-line rounded-md pl-8 pr-2 py-1.5 text-[12px] outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100">
            </div>
            <label class="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-cream cursor-pointer text-[12px] font-medium">
              <input type="checkbox" class="accent-blue-600" data-dd="store" data-all ${allOn ? 'checked' : ''}>
              All stores <span class="ml-auto text-[11px] font-normal text-faint">${selected.size}/${STORE_ITEMS.length}</span>
            </label>
          </div>
          <div id="store-list" class="overflow-y-auto p-2">${storeListHtml()}</div>
        </div>` : ''}
    </div>`;
}

// Search filters only the list, so the input keeps focus while typing.
document.addEventListener('input', e => {
  if (e.target.id !== 'store-search') return;
  state.storeQuery = e.target.value;
  $('store-list').innerHTML = storeListHtml();
});

function renderDateFilter() {
  const isOpen = state.open === 'date';
  const d = state.dateDraft || { from: state.dateFrom, to: state.dateTo };
  const invalid = d.from > d.to;
  const today = daysAgo(0);
  $('filter-date').innerHTML = `
    <div class="relative">
      <button class="flex items-center gap-2 border border-line rounded-lg px-3 py-1.5 text-[12px] bg-white hover:bg-cream" data-toggle="date">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="text-faint"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>
        <span class="text-muted">Date:</span><span class="font-medium">${dateLabel()}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" class="text-faint"><path d="M2 3.5 5 6.5 8 3.5" stroke="currentColor" fill="none" stroke-width="1.5"/></svg>
      </button>
      ${isOpen ? `
        <div class="fixed inset-0 z-40" data-close></div>
        <div class="absolute right-0 mt-1 w-72 max-w-[calc(100vw-32px)] bg-white border border-line rounded-lg shadow-lg z-50 flex flex-col max-h-[50vh]">
          <div class="flex-shrink-0 border-b border-line p-3 space-y-2">
            <div class="grid grid-cols-2 gap-2 text-[11px]">
              <label class="space-y-1"><span class="text-muted">Start date</span>
                <input type="date" id="date-from" value="${d.from}" max="${today}" class="w-full border border-line rounded-md px-2 py-1 text-[12px] outline-none focus:border-blue-300"></label>
              <label class="space-y-1"><span class="text-muted">End date</span>
                <input type="date" id="date-to" value="${d.to}" max="${today}" class="w-full border border-line rounded-md px-2 py-1 text-[12px] outline-none focus:border-blue-300"></label>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] ${invalid ? 'text-bad' : 'text-faint'}">${invalid ? 'Start date is after end date' : `${rangeDays(d.from, d.to)} days`}</span>
              <button class="rounded-md bg-ink text-white text-[11.5px] px-3 py-1 disabled:opacity-40" data-date-apply ${invalid ? 'disabled' : ''}>Apply</button>
            </div>
          </div>
          <div class="overflow-y-auto p-2">
            ${DATE_PRESETS.map(p => {
              const on = state.dateFrom === daysAgo(p.from) && state.dateTo === today;
              return `<button class="w-full text-left px-2 py-1.5 rounded-md text-[12px] hover:bg-cream ${on ? 'font-semibold text-info' : ''}" data-date-preset="${p.from}">${p.label}</button>`;
            }).join('')}
          </div>
        </div>` : ''}
    </div>`;
}

// Typing in the date inputs only updates the draft; Apply commits it.
document.addEventListener('change', e => {
  if (e.target.id !== 'date-from' && e.target.id !== 'date-to') return;
  state.dateDraft = { from: $('date-from').value || state.dateFrom, to: $('date-to').value || state.dateTo };
  renderDateFilter();
});

function renderProfile() {
  const isOpen = state.open === 'profile';
  $('profile').innerHTML = `
    <div class="relative">
      <button class="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 text-info text-xs font-semibold grid place-items-center hover:bg-blue-100" data-toggle="profile" aria-label="Profile menu">${PROFILE.initials}</button>
      ${isOpen ? `
        <div class="fixed inset-0 z-40" data-close></div>
        <div class="absolute right-0 mt-1 w-52 bg-white border border-line rounded-lg shadow-lg z-50 flex flex-col max-h-[50vh]">
          <div class="flex-shrink-0 border-b border-line px-3 py-2.5">
            <div class="text-[10.5px] text-faint">Brand</div>
            <div class="text-[13px] font-semibold">${PROFILE.brand}</div>
          </div>
          <div class="overflow-y-auto p-2">
            <button class="w-full flex items-center gap-2 text-left px-2 py-1.5 rounded-md text-[12px] text-bad hover:bg-red-50" data-logout>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>
              Logout
            </button>
          </div>
        </div>` : ''}
    </div>`;
}

function renderFilters() {
  renderProfile();
  $('filter-source').innerHTML = renderDropdown('source', 'Source', SOURCES, state.sources);
  renderStoreFilter();
  renderDateFilter();

  const chip = (type, item) => `
    <span class="inline-flex items-center gap-1 rounded-full border border-line bg-cream px-2 py-0.5 text-[11px]">
      ${item.color ? `<span class="w-1.5 h-1.5 rounded-full" style="background:${item.color}"></span>` : ''}
      ${item.name}
      <button class="text-faint hover:text-ink" data-chip="${type}" data-id="${item.id}" aria-label="Remove ${item.name}">×</button>
    </span>`;
  const srcChips = selectedSources().map(s => chip('source', s)).join('');
  const storeChips = state.stores.size === STORE_ITEMS.length ? ''
    : STORE_ITEMS.filter(i => state.stores.has(i.id)).map(i => chip('store', i)).join('');
  const filtered = state.sources.size < SOURCES.length || (state.stores.size > 0 && state.stores.size < STORE_ITEMS.length);

  $('filter-chips').innerHTML = srcChips + storeChips +
    (filtered ? `<button class="link ml-1" data-clear>Clear all</button>` : '');
}

function setFor(key) { return { source: state.sources, store: state.stores }[key] || state.brands; }
function itemsFor(key) { return { source: SOURCES, store: STORE_ITEMS }[key] || BRANDS; }

document.addEventListener('click', e => {
  const t = e.target;
  // Wireframe only: no real session to end.
  if (t.closest('[data-logout]')) {
    state.open = null; renderFilters();
    showToast('Logged out (wireframe)');
    return;
  }

  if (t.closest('[data-close]')) { state.open = null; state.dateDraft = null; renderFilters(); renderSortMenus(); return; }

  const preset = t.closest('[data-date-preset]');
  if (preset) {
    state.dateFrom = daysAgo(+preset.dataset.datePreset); state.dateTo = daysAgo(0);
    state.open = null; state.dateDraft = null; update();
    return;
  }
  if (t.closest('[data-date-apply]')) {
    if (state.dateDraft) { state.dateFrom = state.dateDraft.from; state.dateTo = state.dateDraft.to; }
    state.open = null; state.dateDraft = null; update();
    return;
  }

  const rmx = t.closest('[data-rmx-mode]');
  if (rmx) { state.rmxMode = rmx.dataset.rmxMode; renderReturnMatrix(); return; }

  const toggle = t.closest('[data-toggle]');
  if (toggle) {
    const k = toggle.dataset.toggle;
    state.open = state.open === k ? null : k;
    state.dateDraft = null;
    renderFilters(); renderSortMenus();
    if (state.open === 'store') $('store-search').focus();
    return;
  }

  const chip = t.closest('[data-chip]');
  if (chip) {
    const set = setFor(chip.dataset.chip);
    if (chip.dataset.chip === 'store' || set.size > 1) { set.delete(chip.dataset.id); update(); }
    return;
  }

  if (t.closest('[data-clear]')) {
    state.sources = new Set(SOURCES.map(s => s.id));
    state.brands = new Set(BRANDS.map(b => b.id));
    state.stores = new Set(STORE_ITEMS.map(i => i.id));
    update();
    return;
  }

  const sortOpt = t.closest('[data-sort]');
  if (sortOpt) {
    const [key, id] = sortOpt.dataset.sort.split(':');
    state[key] = id; state.open = null;
    renderSortMenus(); key === 'qcSort' ? renderQc() : renderStores();
    return;
  }

});

document.addEventListener('change', e => {
  const t = e.target;
  if (!t.dataset.dd) return;
  const key = t.dataset.dd;
  const set = setFor(key);
  if (t.hasAttribute('data-all')) {
    // "All stores" works both ways: everything ticked → untick all.
    if (key === 'store' && set.size === itemsFor(key).length) set.clear();
    else itemsFor(key).forEach(i => set.add(i.id));
  } else if (t.checked) {
    set.add(t.dataset.id);
  } else if (key === 'store' || set.size > 1) {
    set.delete(t.dataset.id);
  }
  update();
});

/* ---------------- KPIs & banner ---------------- */

function slaBreachSplit() {
  const sp = BASE.slaBreach15Split;
  const other = Object.fromEntries(Object.entries(sp.other).map(([t, n]) => [t, scale(n, 'b15' + t, 0.2)]));
  return { hl: scale(sp.hl.total, 'b15hl', 0.15), other, otherTotal: Object.values(other).reduce((a, n) => a + n, 0) };
}

function avgO2p() {
  const src = selectedSources();
  const w = src.reduce((a, s) => a + s.w, 0);
  return src.reduce((a, s) => a + BASE.bySource[s.id].o2p * s.w, 0) / w;
}

function renderKpis(flash) {
  const k = BASE.kpis;
  const open = scale(k.openOrders, 'open');
  const yesterday = scale(k.openOrdersYesterday, 'openY');
  const openPct = Math.round((open / yesterday - 1) * 100);
  const risk = scale(k.slaRisk, 'risk', 0.08);
  const riskHour = scale(k.slaRiskLastHour, 'riskH', 0.15);
  const avgTime = avgO2p() * 1.16 * jit('avgT', 0.02);
  const shipped = scale(k.shippedToday, 'ship');
  const pending = scale(k.pendingReturns, 'pend');
  const target = BASE.o2pTarget;

  const tiles = [
    { label: 'Open orders', value: fmt(open), insight: `${openPct >= 0 ? '↑' : '↓'} ${Math.abs(openPct)}% vs yesterday`, tone: openPct >= 0 ? 'good' : 'bad' },
    { label: 'SLA breach risk', value: fmt(risk), valueTone: 'bad', insight: `↑ ${fmt(riskHour)} in last hour`, tone: 'bad' },
    { label: 'Avg fulfilment time', value: hm(avgTime), insight: `Target: ${hm(target)}`, tone: avgTime > target ? 'warn' : 'good' },
    { label: 'Shipped today', value: fmt(shipped), valueTone: 'good', insight: `${(shipped / open * 100).toFixed(1)}% of total`, tone: 'good' },
    { label: 'Pending returns', value: fmt(pending), valueTone: 'warn', insight: `Across ${state.sources.size} source${state.sources.size > 1 ? 's' : ''}`, tone: 'muted' },
  ];

  $('kpis').innerHTML = tiles.map(t => `
    <div class="rounded-xl bg-tile border border-line px-4 py-3">
      <div class="text-[11px] text-muted">${t.label}</div>
      <div class="text-[26px] leading-tight font-semibold mt-0.5 rounded ${t.valueTone ? toneText[t.valueTone] : ''} ${flash ? 'flash' : ''}">${t.value}</div>
      <div class="text-[11px] font-medium mt-0.5 ${toneText[t.tone]}">${t.insight}</div>
    </div>`).join('');

  // SLA breach in <15 min: Hyperlocal gets its own box (tighter SLA), other modes share one.
  const split = slaBreachSplit();
  const box = (id, title, sub, n, extra) => `
    <div class="h-full flex flex-col justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-3">
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-start gap-2.5 min-w-0">
          <span class="mt-1 w-2.5 h-2.5 flex-shrink-0 rounded-full bg-bad animate-pulse"></span>
          <div class="min-w-0">
            <div class="text-[13px] font-semibold text-bad">${title}</div>
            <div class="text-[11px] text-red-700/80">${sub}</div>
          </div>
        </div>
        <div class="text-[28px] leading-none font-bold text-bad ${flash ? 'flash' : ''}">${fmt(n)}</div>
      </div>
      <div class="mt-2 flex items-center justify-between gap-2 text-[11px]">
        <span class="text-red-900/70 truncate">${extra}</span>
        <button class="link flex-shrink-0" data-drawer="${id}">View orders →</button>
      </div>
    </div>`;
  $('sla-hl').innerHTML = box('breach15:hl', 'HL · SLA breach in &lt;15 mins',
    'Hyperlocal orders breaching SLA in next 15 min', split.hl,
    `<span class="inline-block rounded border px-1 text-[10px] font-semibold ${TAG_STYLE.HL}">HL</span> ${BASE.slaBreach15Split.hl.sla}`);
  $('sla-other').innerHTML = box('breach15:other', 'Other modes · SLA breach in &lt;15 mins',
    'SDD, NDD, Standard & BOPIS orders', split.otherTotal,
    Object.entries(split.other).map(([t, n]) => `${t} <b class="font-semibold">${fmt(n)}</b>`).join(' · '));

  renderNotCreated('orders', flash);
}

/* ---------------- orders / returns not created ---------------- */

// Same card + drawer serves both forward orders and returns.
const NC_KINDS = {
  orders: {
    data: () => BASE.notCreated, el: 'not-created', title: 'Orders not created',
    cardSub: 'Failed to create in OMS',
    drawerSub: 'Received from sources but failed to create in OMS',
    noun: 'orders', idHead: 'Source order ID',
  },
  returns: {
    data: () => BASE.returnsNotCreated, el: 'returns-not-created', title: 'Returns not created',
    cardSub: 'Return requests that failed to create in OMS',
    drawerSub: 'Return requests received from sources but failed to create in OMS',
    noun: 'returns', idHead: 'Source return ID',
  },
};

function notCreatedData(kind) {
  const reasons = NC_KINDS[kind].data().reasons.map(r => ({ ...r, n: scale(r.count, kind + 'nc' + r.id, 0.1) }));
  const total = reasons.reduce((a, r) => a + r.n, 0);
  return { reasons, total };
}

function renderNotCreated(kind, flash) {
  const cfg = NC_KINDS[kind];
  const { reasons, total } = notCreatedData(kind);
  const top = [...reasons].sort((a, b) => b.n - a.n)[0];
  const lastHour = scale(cfg.data().lastHour, kind + 'ncH', 0.2);
  $(cfg.el).innerHTML = `
    <button class="w-full h-full text-left rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 hover:shadow-sm hover:border-amber-400 transition" data-nc="${kind}">
      <div class="flex items-start gap-3">
        <span class="flex-shrink-0 w-8 h-8 rounded-lg bg-white border border-amber-200 text-warn grid place-items-center">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M9.5 12.5l5 5M14.5 12.5l-5 5"/></svg>
        </span>
        <div class="flex-1 min-w-0">
          <div class="text-[13px] font-semibold text-warn">${cfg.title}</div>
          <div class="text-[11px] text-amber-900/70">${cfg.cardSub} · ${dateLabel()}</div>
        </div>
        <div class="text-right">
          <div class="text-[28px] leading-none font-bold text-warn ${flash ? 'flash' : ''}">${fmt(total)}</div>
          <div class="text-[10.5px] text-amber-900/70 mt-0.5">↑ ${fmt(lastHour)} in last hour</div>
        </div>
      </div>
      <div class="mt-2 flex items-center justify-between gap-2 text-[11px]">
        <span class="truncate text-amber-900/80">Top reason: <b class="font-semibold">${top.label}</b> (${Math.round(top.n / Math.max(total, 1) * 100)}%)</span>
        <span class="link flex-shrink-0">View reasons →</span>
      </div>
    </button>`;
}

const GROUP_STYLE = {
  Catalog: 'bg-violet-50 text-violet-700 border-violet-200',
  Inventory: 'bg-blue-50 text-blue-700 border-blue-200',
  Address: 'bg-amber-50 text-warn border-amber-200',
  Policy: 'bg-rose-50 text-rose-700 border-rose-200',
  System: 'bg-stone-100 text-stone-600 border-stone-200',
};

// IDs look like each source's own format.
function sourceOrderId(srcId, r, isReturn) {
  const d = (k, len) => String(Math.floor(r(k) * 10 ** len)).padStart(len, '0');
  const ids = isReturn ? {
    myntra: `MYNR${d('a', 9)}`,
    amazon: `R403-${d('a', 7)}-${d('b', 7)}`,
    flipkart: `RET${d('a', 9)}${d('b', 4)}`,
    shopify: `#RSH${d('a', 5)}`,
    ajio: `FNR${d('a', 9)}`,
  } : {
    myntra: `MYN${d('a', 10)}`,
    amazon: `403-${d('a', 7)}-${d('b', 7)}`,
    flipkart: `OD${d('a', 9)}${d('b', 6)}`,
    shopify: `#SH${d('a', 5)}`,
    ajio: `FN${d('a', 9)}`,
  };
  return ids[srcId];
}

const ago = m => m < 60 ? `${m}m ago` : `${hm(m)} ago`;

function openNotCreated(kind, filter = 'all', animate = true) {
  const cfg = NC_KINDS[kind];
  const { reasons, total } = notCreatedData(kind);
  const retryable = reasons.filter(r => r.retry).reduce((a, r) => a + r.n, 0);
  const shown = filter === 'all' ? reasons : reasons.filter(r => r.id === filter);
  const shownTotal = shown.reduce((a, r) => a + r.n, 0);
  const maxN = Math.max(...reasons.map(r => r.n), 1);
  const src = selectedSources();
  const brands = BRANDS.filter(b => state.brands.has(b.id));

  // Up to 20 sample rows, split across reasons in proportion to their counts.
  const LIMIT = 20;
  const rows = [];
  shown.forEach(reason => {
    const take = Math.min(reason.n, Math.max(1, Math.round(reason.n / Math.max(shownTotal, 1) * LIMIT)));
    for (let i = 0; i < take; i++) {
      const r = k => rand(kind + 'nc' + reason.id + i + k);
      const s = src[Math.floor(r('s') * src.length)];
      rows.push({ reason, s, brand: brands[Math.floor(r('b') * brands.length)], oid: sourceOrderId(s.id, r, kind === 'returns'), mins: Math.round(r('m') * 1380) + 3 });
    }
  });
  rows.sort((a, b) => b.mins - a.mins);
  const oldest = rows.length ? rows[0].mins : 0;

  const reasonBtn = (id, label, n, extra = '') => `
    <button class="${id === 'all' ? 'sm:col-span-2 ' : ''}w-full text-left rounded-lg border px-3 py-1.5 transition ${filter === id ? 'border-blue-300 bg-blue-50/60' : 'border-line hover:bg-cream'}" data-nc-reason="${id}">
      ${extra || `<div class="flex items-center justify-between text-[12px]"><span class="font-medium">${label}</span><span class="font-semibold">${fmt(n)}</span></div>`}
    </button>`;

  const reasonList = reasons.map(r => reasonBtn(r.id, r.label, r.n, `
      <div class="flex items-center gap-2 text-[12px]">
        <span class="font-medium flex-1 min-w-0 truncate">${r.label}</span>
        <span class="rounded border px-1.5 py-px text-[9.5px] font-semibold ${GROUP_STYLE[r.group]}">${r.group}</span>
        <span class="font-semibold w-8 text-right">${fmt(r.n)}</span>
      </div>
      <div class="bar-track mt-1 !h-1"><div class="bar-fill" style="width:${r.n / maxN * 100}%;background:#d39a3a"></div></div>`)).join('');

  const tableRows = rows.map(x => `
    <tr>
      <td class="font-mono text-[11px] text-info">${x.oid}</td>
      <td><span class="inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full" style="background:${x.s.color}"></span>${x.s.name}</span></td>
      <td class="text-muted">${x.brand.name}</td>
      <td><span class="rounded border px-1.5 py-0.5 text-[10.5px] font-medium ${GROUP_STYLE[x.reason.group]}">${x.reason.label}</span></td>
      <td class="text-muted">${ago(x.mins)}</td>
      <td class="text-right">
        <button class="rounded-md border px-2 py-0.5 text-[11px] font-medium ${x.reason.retry ? 'border-blue-200 text-info hover:bg-blue-50' : 'border-line text-ink hover:bg-cream'}"
          data-nc-act="${x.reason.retry ? 'retry' : 'fix'}" data-oid="${x.oid}" data-label="${x.reason.action}">${x.reason.action}</button>
      </td>
    </tr>`).join('');

  $('drawer-root').innerHTML = `
    <div class="fixed inset-0 z-[60] bg-black/20" data-drawer-close></div>
    <aside class="${animate ? 'drawer-panel ' : ''}fixed right-0 top-0 bottom-0 z-[70] w-full max-w-[760px] bg-white shadow-2xl flex flex-col" data-nc-kind="${kind}">
      <div class="flex-shrink-0 flex items-start justify-between border-b border-line px-5 py-4">
        <div>
          <div class="text-[15px] font-semibold">${cfg.title}</div>
          <div class="text-[11.5px] text-muted mt-0.5">${cfg.drawerSub} · ${dateLabel()}</div>
        </div>
        <button class="text-faint hover:text-ink text-xl leading-none" data-drawer-close aria-label="Close">×</button>
      </div>
      <div class="flex-1 overflow-auto px-5 py-4 space-y-4">
        <div class="grid grid-cols-3 gap-2">
          <div class="rounded-lg bg-tile border border-line px-3 py-2"><div class="text-[11px] text-muted">Not created</div><div class="text-[20px] font-semibold text-warn leading-tight">${fmt(total)}</div></div>
          <div class="rounded-lg bg-tile border border-line px-3 py-2"><div class="text-[11px] text-muted">Can auto-retry</div><div class="text-[20px] font-semibold text-info leading-tight">${fmt(retryable)}</div></div>
          <div class="rounded-lg bg-tile border border-line px-3 py-2"><div class="text-[11px] text-muted">Oldest failure</div><div class="text-[20px] font-semibold leading-tight">${hm(oldest)}</div></div>
        </div>

        <div>
          <div class="section-label mb-2">Reasons — click to filter</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            ${reasonBtn('all', 'All reasons', total)}
            ${reasonList}
          </div>
        </div>

        <div>
          <div class="section-label mb-2">${filter === 'all' ? `Failed ${cfg.noun}` : shown[0].label}</div>
          <div class="overflow-x-auto">
            <table class="tbl whitespace-nowrap">
              <thead><tr><th>${cfg.idHead}</th><th>Source</th><th>Brand</th><th>Reason</th><th>Failed</th><th class="text-right">Action</th></tr></thead>
              <tbody>${tableRows}</tbody>
            </table>
          </div>
          ${shownTotal > rows.length ? `<p class="text-[11px] text-faint mt-2">Showing ${rows.length} of ${fmt(shownTotal)} ${cfg.noun}</p>` : ''}
        </div>
      </div>
      <div class="flex-shrink-0 border-t border-line px-5 py-3 flex flex-wrap gap-2">
        <button class="rounded-lg bg-ink text-white text-[12px] px-3 py-1.5" data-nc-retry-all>Retry all retryable (${fmt(retryable)})</button>
        <button class="rounded-lg border border-line text-[12px] px-3 py-1.5" data-nc-export>Export CSV</button>
        <button class="rounded-lg border border-line text-[12px] px-3 py-1.5 ml-auto" data-drawer-close>Close</button>
      </div>
    </aside>`;
}

function showToast(msg) {
  const toast = document.createElement('div');
  toast.className = 'fixed bottom-5 left-1/2 -translate-x-1/2 z-[80] rounded-lg bg-ink text-white text-[12px] px-4 py-2 shadow-lg';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2000);
}

document.addEventListener('click', e => {
  const t = e.target;
  const card = t.closest('[data-nc]');
  if (card) { openNotCreated(card.dataset.nc); return; }
  const reason = t.closest('[data-nc-reason]');
  if (reason) { openNotCreated(reason.closest('[data-nc-kind]').dataset.ncKind, reason.dataset.ncReason, false); return; }
  const act = t.closest('[data-nc-act]');
  if (act) {
    // Wireframe only: actions just acknowledge.
    if (act.dataset.ncAct === 'retry') {
      act.textContent = 'Queued'; act.disabled = true; act.classList.add('opacity-60');
      showToast(`Retry queued for ${act.dataset.oid}`);
    } else {
      showToast(`${act.dataset.label}: ${act.dataset.oid} (wireframe)`);
    }
    return;
  }
  if (t.closest('[data-nc-retry-all]')) { showToast(`Retryable ${NC_KINDS[t.closest('[data-nc-kind]').dataset.ncKind].noun} queued (wireframe)`); return; }
  if (t.closest('[data-nc-export]')) { showToast('Export started (wireframe)'); return; }
});

const TAG_STYLE = {
  HL: 'bg-green-50 text-green-700 border-green-200',
  SDD: 'bg-amber-50 text-amber-700 border-amber-200',
  NDD: 'bg-blue-50 text-blue-700 border-blue-200',
  Standard: 'bg-stone-100 text-stone-600 border-stone-200',
  BOPIS: 'bg-violet-50 text-violet-700 border-violet-200',
};

function renderDeliveryTypes() {
  $('delivery-types').innerHTML = BASE.deliveryTypes.map(d => {
    const total = scale(d.total, 'dt' + d.tag);
    return `
      <button class="card text-left px-4 py-3 hover:shadow-sm transition" data-drawer="dt:${d.tag}">
        <span class="inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${TAG_STYLE[d.tag]}">${d.tag}</span>
        <div class="text-[24px] leading-tight font-semibold mt-1.5">${fmt(total)}</div>
        <div class="text-[11px] text-muted">${d.name}</div>
      </button>`;
  }).join('');
}

/* ---------------- pipeline ---------------- */

function pipelineStages() {
  const out = {};
  for (const [id, s] of Object.entries(BASE.pipeline)) {
    const total = scale(s.total, 'p' + id, 0.05);
    const age = (BASE.stageAge[id] || 0) * jit('pa' + id, 0.08); // avg minutes in this status
    if (s.zone === 'cancel') {
      out[id] = { ...s, total, breached: 0, age };
    } else if (s.zone === 'safe') {
      const onTime = Math.round(total * s.onTime / s.total);
      out[id] = { ...s, total, onTime, breached: total - onTime, age };
    } else {
      out[id] = { ...s, total, breached: total, age };
    }
  }
  return out;
}

/* ---------------- SLA / AI / O2P ---------------- */

const slaTone = v => v >= 90 ? 'good' : v >= 75 ? 'warn' : 'bad';
const SLA_FILL = { good: '#4caf5f', warn: '#d39a3a', bad: '#e06a6a' };
const SLA_PILL = { good: 'bg-green-50 text-good', warn: 'bg-amber-50 text-warn', bad: 'bg-red-50 text-bad' };

function renderSla() {
  const rows = selectedSources().map(s => {
    const d = BASE.bySource[s.id];
    const sla = Math.min(100, Math.round(d.sla * jit('sla' + s.id, 0.015)));
    const orders = Math.round(d.orders * brandShare() * jit('slo' + s.id));
    const trend = [...d.trend.slice(0, 3), sla].map((v, i) => `
      <span class="w-3 rounded-sm" style="height:${Math.max(4, (v - 50) / 50 * 18)}px;background:${SLA_FILL[slaTone(v)]}"
        data-tip="Week ${i + 1}: ${v}%"></span>`).join('');
    return `
      <tr>
        <td><span class="inline-flex items-center gap-2 font-medium"><span class="w-2 h-2 rounded-full" style="background:${s.color}"></span>${s.name}</span></td>
        <td><span class="px-1.5 py-0.5 rounded font-semibold ${SLA_PILL[slaTone(sla)]}">${sla}%</span></td>
        <td><div class="flex items-end gap-1 h-[20px]">${trend}</div></td>
        <td class="text-right text-muted">${fmt(orders)}</td>
      </tr>`;
  }).join('');
  $('sla-compliance').innerHTML = `
    <table class="tbl">
      <thead><tr><th>Source</th><th>SLA%</th><th>4-week trend</th><th class="text-right">Orders</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function renderO2p() {
  const target = BASE.o2pTarget;
  const max = 300;
  $('o2p-target').textContent = `Target: ${hm(target)}`;
  $('o2p').innerHTML = selectedSources().map(s => {
    const v = BASE.bySource[s.id].o2p * jit('o2p' + s.id, 0.03);
    const over = v > target;
    return `
      <div class="grid grid-cols-[64px_1fr_52px_68px] items-center gap-2 text-[11.5px]"
        data-tip="<b>${s.name}</b><br>Avg O2P ${hm(v)} · target ${hm(target)}<br>${over ? hm(v - target) + ' over target' : hm(target - v) + ' under target'}">
        <span class="font-medium">${s.name}</span>
        <div class="bar-track">
          <div class="bar-fill" style="width:${v / max * 100}%;background:${over ? '#e06a6a' : '#4caf5f'}"></div>
          <div class="absolute -top-1 -bottom-1 w-px bg-ink/50" style="left:${target / max * 100}%"></div>
        </div>
        <span class="font-semibold text-right ${over ? 'text-bad' : 'text-good'}">${hm(v)}</span>
        <span class="text-faint text-[10.5px]">tgt ${hm(target)}</span>
      </div>`;
  }).join('');
}

/* ---------------- stores ---------------- */

function storeData() {
  // Per-store numbers depend on source/brand only; the store filter decides which rows show.
  const f = srcShare() * brandShare();
  const mult = periodInfo().mult;
  return BASE.stores.filter(s => storeOn(s.code)).map(s => {
    const orders = Math.max(1, Math.round(s.orders * f * jit('so' + s.code, 0.06)));
    const pct = Math.max(1, Math.round(s.defaultPct * jit('sp' + s.code, 0.08)));
    const rej = Math.round(s.rej * f * mult * jit('sr' + s.code, 0.06));
    const prior = Math.round(s.prior * f * mult * jit('sq' + s.code, 0.04));
    const rate = Math.round(s.rate * jit('sx' + s.code, 0.05));
    return { ...s, orders, pct, breached: Math.round(orders * pct / 100), rej, prior, rate };
  });
}

const rankDot = (i, tone) => `<span class="inline-grid place-items-center w-5 h-5 rounded-full text-[10px] font-semibold ${i < 3 ? tone : 'bg-stone-100 text-muted'}">${i + 1}</span>`;
// Shared column widths for both store ranking tables.
const STORE_COLS = `<colgroup><col style="width:40px"><col style="width:22%"><col><col style="width:16%"><col style="width:16%"><col style="width:16%"></colgroup>`;

const pctPill = v => {
  const c = v >= 25 ? 'bg-red-50 text-bad' : v >= 18 ? 'bg-amber-50 text-warn' : 'bg-green-50 text-good';
  return `<span class="px-1.5 py-0.5 rounded font-semibold ${c}">${v}%</span>`;
};

function renderStores() {
  // Range scales order volume; breach % shifts slightly per period.
  const mult = periodInfo().mult;
  const data = storeData().map(s => {
    const orders = Math.round(s.orders * mult * jit('o2r' + s.code, 0.04));
    const pct = Math.max(1, Math.round(s.pct * jit('o2q' + s.code, 0.06)));
    return { ...s, orders, pct, breached: Math.round(orders * pct / 100) };
  });
  const key = O2P_SORTS.find(s => s.id === state.o2pSort).key;
  const top = [...data].sort((a, b) => b[key] - a[key] || b.breached - a.breached).slice(0, 10);
  const range = periodInfo();
  $('o2p-sub').textContent = `Worst performers from pool of 100+ stores · sorted by ${O2P_SORTS.find(s => s.id === state.o2pSort).label} · ${range.label}`;

  // Summary tiles, same pattern as QC rejections.
  const totalBreached = data.reduce((a, s) => a + s.breached, 0);
  const priorBreached = Math.round(totalBreached * jit('o2prior', 0.08) * 0.95);
  const change = Math.round((totalBreached / priorBreached - 1) * 100);
  const worst = [...data].sort((a, b) => b.pct - a.pct)[0];
  const fresh = top.filter(s => s.isNew);
  $('o2p-summary').innerHTML = data.length ? `
    <div class="rounded-lg bg-tile border border-line px-3 py-2">
      <div class="text-[11px] text-muted">Total SLA breaches</div>
      <div class="text-[22px] font-semibold leading-tight">${fmt(totalBreached)}</div>
      ${range.prior
        ? `<div class="text-[11px] font-medium ${change > 0 ? 'text-bad' : 'text-good'}">${change > 0 ? '↑' : '↓'} ${Math.abs(change)}% vs ${range.prior}</div>`
        : '<div class="text-[11px] text-muted">Since go-live</div>'}
    </div>
    <div class="rounded-lg bg-tile border border-line px-3 py-2">
      <div class="text-[11px] text-muted">Worst store breach %</div>
      <div class="text-[22px] font-semibold leading-tight text-bad">${worst.pct}%</div>
      <div class="text-[11px] text-muted">${worst.code} · ${worst.city}</div>
    </div>
    <div class="rounded-lg bg-tile border border-line px-3 py-2">
      <div class="text-[11px] text-muted">New to top 10 ${range.newIn}</div>
      <div class="text-[22px] font-semibold leading-tight">${fresh.length}</div>
      <div class="text-[11px] text-info">${fresh.map(s => s.code).join(' · ') || '—'}</div>
    </div>` : '';

  $('o2p-stores').innerHTML = `
    <table class="tbl store-tbl">${STORE_COLS}
      <thead><tr><th class="w-8">#</th><th>Store Code</th><th>City</th><th class="text-right">SLA Breach %</th><th class="text-right">SLA breach count</th><th class="text-right">Total Orders</th></tr></thead>
      <tbody>${top.map((s, i) => `
        <tr>
          <td>${rankDot(i, 'bg-red-50 text-bad')}</td>
          <td><a href="#" class="font-semibold text-info">${s.code}</a></td>
          <td class="text-muted">${s.city}</td>
          <td class="text-right">${pctPill(s.pct)}</td>
          <td class="text-right font-semibold">${fmt(s.breached)}</td>
          <td class="text-right text-muted">${fmt(s.orders)}</td>
        </tr>`).join('')}</tbody>
    </table>`;
}

/* ---------------- QC rejections ---------------- */

// Sort dropdown shared by the O2P and QC store tables. key = state field, e.g. 'qcSort'.
function sortMenu(elId, key, sorts) {
  const isOpen = state.open === key;
  const current = sorts.find(s => s.id === state[key]);
  $(elId).innerHTML = `
    <div class="relative">
      <button class="flex items-center gap-1.5 border border-line rounded-lg px-2.5 py-1 bg-white hover:bg-cream" data-toggle="${key}">
        ${current.label}
        <svg width="10" height="10" viewBox="0 0 10 10" class="text-faint"><path d="M2 3.5 5 6.5 8 3.5" stroke="currentColor" fill="none" stroke-width="1.5"/></svg>
      </button>
      ${isOpen ? `
        <div class="fixed inset-0 z-40" data-close></div>
        <div class="absolute right-0 mt-1 w-44 bg-white border border-line rounded-lg shadow-lg z-50 flex flex-col max-h-[50vh]">
          <div class="overflow-y-auto p-2">
            ${sorts.map(s => `
              <button class="w-full text-left px-2 py-1.5 rounded-md hover:bg-cream ${s.id === state[key] ? 'font-semibold text-info' : ''}" data-sort="${key}:${s.id}">${s.label}</button>`).join('')}
          </div>
        </div>` : ''}
    </div>`;
}

function renderSortMenus() {
  sortMenu('qc-sort', 'qcSort', QC_SORTS);
  sortMenu('o2p-sort', 'o2pSort', O2P_SORTS);
}

function renderQc() {

  const data = storeData();
  const sortKey = state.qcSort === 'count' ? 'rej' : 'rate';
  const top = [...data].sort((a, b) => b[sortKey] - a[sortKey]).slice(0, 10);
  const total = data.reduce((a, s) => a + s.rej, 0);
  const priorTotal = data.reduce((a, s) => a + s.prior, 0);
  const change = Math.round((total / priorTotal - 1) * 100);
  const worst = [...data].sort((a, b) => b.rate - a.rate)[0];
  const fresh = top.filter(s => s.isNew);
  const range = periodInfo();
  const periodLabel = range.label;
  const priorLabel = range.prior;
  const sortLabel = state.qcSort === 'count' ? 'total rejections' : 'rejection rate';

  $('qc-sub').textContent = `Worst performers from pool of 100+ stores · sorted by ${sortLabel} · ${periodLabel}`;
  $('qc-foot').textContent = `Pool: 100+ stores · showing worst 10 by ${state.qcSort === 'count' ? 'count' : 'rate'} · updated every 15 min`;

  $('qc-summary').innerHTML = `
    <div class="rounded-lg bg-tile border border-line px-3 py-2">
      <div class="text-[11px] text-muted">Total QC rejections</div>
      <div class="text-[22px] font-semibold leading-tight">${fmt(total)}</div>
      ${priorLabel
        ? `<div class="text-[11px] font-medium ${change > 0 ? 'text-bad' : 'text-good'}">${change > 0 ? '↑' : '↓'} ${Math.abs(change)}% vs ${priorLabel}</div>`
        : '<div class="text-[11px] text-muted">Since go-live</div>'}
    </div>
    <div class="rounded-lg bg-tile border border-line px-3 py-2">
      <div class="text-[11px] text-muted">Worst store rate</div>
      <div class="text-[22px] font-semibold leading-tight text-bad">${worst.rate}%</div>
      <div class="text-[11px] text-muted">${worst.code} · ${worst.city}</div>
    </div>
    <div class="rounded-lg bg-tile border border-line px-3 py-2">
      <div class="text-[11px] text-muted">New to top 10 ${range.newIn}</div>
      <div class="text-[22px] font-semibold leading-tight">${fresh.length}</div>
      <div class="text-[11px] text-info">${fresh.map(s => s.code).join(' · ') || '—'}</div>
    </div>`;

  // Same column structure as the O2P SLA breach table. Total = units QC-checked.
  $('qc-bars').innerHTML = `
    <table class="tbl store-tbl">${STORE_COLS}
      <thead><tr><th class="w-8">#</th><th>Store Code</th><th>City</th><th class="text-right">Rejection %</th><th class="text-right">Rejection count</th><th class="text-right">Total QC checked</th></tr></thead>
      <tbody>${top.map((s, i) => `
        <tr data-tip="<b>${s.code}</b> · ${s.city}<br>${fmt(s.rej)} rejected (${periodLabel})${priorLabel ? `<br>${priorLabel}: ${fmt(s.prior)}` : ''}">
          <td>${rankDot(i, 'bg-red-50 text-bad')}</td>
          <td><a href="#" class="font-semibold text-info">${s.code}</a>${s.isNew ? '<span class="ml-1 text-[9px] font-bold text-info bg-blue-50 rounded px-1">new</span>' : ''}</td>
          <td class="text-muted">${s.city}</td>
          <td class="text-right">${pctPill(s.rate)}</td>
          <td class="text-right font-semibold">${fmt(s.rej)}</td>
          <td class="text-right text-muted">${fmt(Math.round(s.rej * 100 / s.rate))}</td>
        </tr>`).join('')}</tbody>
    </table>`;
  $('qc-bars').className = 'overflow-x-auto';
}

/* ---------------- returns ---------------- */

// Returns / RTO volumes follow brand, store and date filters; sources are split out explicitly.
const retFactor = () => brandShare() * storeShare() * dateShare();

function returnTileParts(r) {
  const f = retFactor();
  const parts = selectedSources()
    .map(s => ({ s, v: Math.round((r.by[s.id] || 0) * f * jit('r' + r.key + s.id, 0.05)) }))
    .filter(p => p.v > 0)
    .sort((a, b) => b.v - a.v);
  return { parts, total: parts.reduce((a, p) => a + p.v, 0) };
}

function renderReturns() {
  renderNotCreated('returns');
  const n = state.sources.size;
  $('returns-label').textContent = n === SOURCES.length
    ? 'Return status health — all sources' : `Return status health — ${n} source${n > 1 ? 's' : ''}`;

  $('returns').innerHTML = BASE.returns.map(r => {
    const { parts, total } = returnTileParts(r);
    const breakdown = parts.map(p => `${p.s.short}: ${fmt(p.v)}`);
    const lines = [breakdown.slice(0, 2).join(' · '), breakdown.slice(2, 5).join(' · ')].filter(Boolean);
    const age = BASE.returnAge[r.key] * jit('ra' + r.key, 0.08);
    return `
      <button class="text-left rounded-xl border px-4 py-3 hover:shadow-sm transition ${r.alert ? 'bg-red-50 border-red-300' : 'bg-white border-line'}" data-drawer="ret:${r.key}">
        <div class="text-[11px] ${r.alert ? 'text-bad font-medium' : 'text-muted'}">${r.label}</div>
        <div class="text-[24px] leading-tight font-semibold mt-0.5 ${r.alert ? 'text-bad' : ''}">${fmt(total)}</div>
        <div class="text-[10.5px] text-faint leading-snug">${lines.join('<br>') || '—'}</div>
        <div class="text-[10.5px] font-medium mt-1 ${age > 2880 ? 'text-bad' : 'text-muted'}">⏱ avg ${ageFmt(age)} in status</div>
      </button>`;
  }).join('');

  renderReturnMatrix();
}

// Delivery type × source matrix for returns or RTO.
function returnMatrix(mode) {
  const tiles = BASE.returns.filter(r => r.flow === mode);
  const share = BASE.returnDtShare[mode];
  const srcTotals = {};
  tiles.forEach(t => returnTileParts(t).parts.forEach(p => { srcTotals[p.s.id] = (srcTotals[p.s.id] || 0) + p.v; }));
  const sources = selectedSources();
  const cell = {}, rowTotal = {}, colTotal = {};
  let grand = 0;
  for (const dt of Object.keys(share)) {
    cell[dt] = {}; rowTotal[dt] = 0;
    for (const s of sources) {
      const v = Math.round((srcTotals[s.id] || 0) * share[dt] * jit('mx' + mode + dt + s.id, 0.25));
      cell[dt][s.id] = v; rowTotal[dt] += v; colTotal[s.id] = (colTotal[s.id] || 0) + v; grand += v;
    }
  }
  return { sources, cell, rowTotal, colTotal, grand, dts: Object.keys(share) };
}

function renderReturnMatrix() {
  const mode = state.rmxMode;
  document.querySelectorAll('#rmx-mode button').forEach(b => b.classList.toggle('active', b.dataset.rmxMode === mode));
  const m = returnMatrix(mode);
  const max = Math.max(1, ...m.dts.flatMap(dt => m.sources.map(s => m.cell[dt][s.id])));
  $('rmx-title').textContent = `${RET_FLOW_LABEL[mode]} by delivery type × source`;
  $('rmx-sub').textContent = `${fmt(m.grand)} ${mode === 'rto' ? 'RTO orders' : 'returns'} · ${dateLabel()} · click a cell to drill down`;
  const name = Object.fromEntries(BASE.deliveryTypes.map(d => [d.tag, d.name]));
  $('rmx').innerHTML = `
    <table class="tbl" style="min-width:${220 + m.sources.length * 96}px">
      <thead><tr><th>Delivery type</th>${m.sources.map(s => `
        <th class="text-right"><span class="inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full" style="background:${s.color}"></span>${s.name}</span></th>`).join('')}
        <th class="text-right">Total</th><th class="text-right">Share</th></tr></thead>
      <tbody>${m.dts.map(dt => `
        <tr>
          <td><span class="inline-block rounded border px-1 text-[10px] font-semibold ${TAG_STYLE[dt]}">${dt}</span> <span class="text-muted">${name[dt]}</span></td>
          ${m.sources.map(s => {
            const v = m.cell[dt][s.id];
            return v ? `<td class="text-right p-0"><button class="w-full text-right px-1.5 py-1.5 hover:underline" style="background:rgba(210,63,63,${(v / max * 0.28).toFixed(3)})"
                data-drawer="rmx:${mode}:${dt}:${s.id}" data-tip="${s.name} · ${dt}<br><b>${fmt(v)}</b> ${mode === 'rto' ? 'RTO' : 'returns'}">${fmt(v)}</button></td>`
              : '<td class="text-right text-faint">—</td>';
          }).join('')}
          <td class="text-right font-semibold"><button class="hover:underline" data-drawer="rmx:${mode}:${dt}:all">${fmt(m.rowTotal[dt])}</button></td>
          <td class="text-right text-muted">${(m.rowTotal[dt] / Math.max(1, m.grand) * 100).toFixed(1)}%</td>
        </tr>`).join('')}
        <tr class="font-semibold"><td>Total</td>${m.sources.map(s => `<td class="text-right">${fmt(m.colTotal[s.id] || 0)}</td>`).join('')}
          <td class="text-right">${fmt(m.grand)}</td><td class="text-right text-muted">100%</td></tr>
      </tbody>
    </table>`;
}

// Return QC failures per source.
function returnQcRows() {
  const d = BASE.returnQcFail;
  const f = retFactor();
  return selectedSources().map(s => {
    const b = d.by[s.id];
    const received = Math.max(1, Math.round(b.received * f * jit('qr' + s.id, 0.05)));
    const failed = Math.round(b.failed * f * jit('qf' + s.id, 0.08));
    const prior = Math.round(b.prior * f * jit('qp' + s.id, 0.05));
    return { s, received, failed, prior, pct: failed / received * 100, mix: b.mix };
  }).sort((a, b) => b.failed - a.failed);
}

const REASON_COLORS = ['#d9574b', '#e8935a', '#e9c46a', '#8ab4d8', '#b9b5ad'];

function renderReturnQc() {
  const rows = returnQcRows();
  const reasons = BASE.returnQcFail.reasons;
  const failed = rows.reduce((a, r) => a + r.failed, 0);
  const received = rows.reduce((a, r) => a + r.received, 0);
  const prior = rows.reduce((a, r) => a + r.prior, 0);
  const change = Math.round((failed / Math.max(1, prior) - 1) * 100);
  const worst = [...rows].sort((a, b) => b.pct - a.pct)[0];
  const mixTotal = reasons.map((_, i) => rows.reduce((a, r) => a + r.failed * r.mix[i], 0));
  const topReason = mixTotal.indexOf(Math.max(...mixTotal));

  $('rqc-sub').textContent = `QC failures on returns received at stores · ${dateLabel()} · click a source to drill down`;
  $('rqc-legend').innerHTML = reasons.map((r, i) => `<span class="flex items-center gap-1"><span class="w-2 h-2 rounded-sm" style="background:${REASON_COLORS[i]}"></span>${r}</span>`).join('');
  $('rqc-summary').innerHTML = `
    <div class="rounded-lg bg-tile border border-line px-3 py-2">
      <div class="text-[11px] text-muted">Total return QC failed</div>
      <div class="text-[22px] font-semibold leading-tight">${fmt(failed)}</div>
      <div class="text-[11px] font-medium ${change > 0 ? 'text-bad' : 'text-good'}">${change > 0 ? '↑' : '↓'} ${Math.abs(change)}% vs prior period · ${(failed / Math.max(1, received) * 100).toFixed(1)}% fail rate</div>
    </div>
    <div class="rounded-lg bg-tile border border-line px-3 py-2">
      <div class="text-[11px] text-muted">Worst source fail %</div>
      <div class="text-[22px] font-semibold leading-tight text-bad">${worst ? worst.pct.toFixed(1) : 0}%</div>
      <div class="text-[11px] text-muted">${worst ? `${worst.s.name} · ${fmt(worst.failed)} of ${fmt(worst.received)}` : '—'}</div>
    </div>
    <div class="rounded-lg bg-tile border border-line px-3 py-2">
      <div class="text-[11px] text-muted">Top fail reason</div>
      <div class="text-[22px] font-semibold leading-tight">${reasons[topReason]}</div>
      <div class="text-[11px] text-muted">${Math.round(mixTotal[topReason] / Math.max(1, mixTotal.reduce((a, v) => a + v, 0)) * 100)}% of QC failures</div>
    </div>`;

  $('rqc').innerHTML = `
    <table class="tbl" style="min-width:680px">
      <thead><tr><th>Source</th><th class="text-right">Returns QC'd</th><th class="text-right">QC failed</th><th class="text-right">Fail %</th><th class="text-right">vs prior</th><th class="w-[34%]">Fail reason mix</th></tr></thead>
      <tbody>${rows.map(r => {
        const d = Math.round((r.failed / Math.max(1, r.prior) - 1) * 100);
        const mixSum = r.mix.reduce((a, v) => a + v, 0);
        return `
        <tr class="cursor-pointer" data-drawer="rqc:${r.s.id}">
          <td><span class="inline-flex items-center gap-2 font-medium"><span class="w-2 h-2 rounded-full" style="background:${r.s.color}"></span>${r.s.name}</span></td>
          <td class="text-right text-muted">${fmt(r.received)}</td>
          <td class="text-right font-semibold">${fmt(r.failed)}</td>
          <td class="text-right"><span class="px-1.5 py-0.5 rounded font-semibold ${r.pct >= 11 ? 'bg-red-50 text-bad' : r.pct >= 8 ? 'bg-amber-50 text-warn' : 'bg-green-50 text-good'}">${r.pct.toFixed(1)}%</span></td>
          <td class="text-right text-[11px] font-medium ${d > 0 ? 'text-bad' : 'text-good'}">${d > 0 ? '↑' : '↓'} ${Math.abs(d)}%</td>
          <td><div class="flex h-2.5 rounded-full overflow-hidden bg-cream">${r.mix.map((v, i) => `
            <div style="width:${v / mixSum * 100}%;background:${REASON_COLORS[i]}" data-tip="${reasons[i]}: <b>${fmt(r.failed * v / mixSum)}</b>"></div>`).join('')}</div></td>
        </tr>`;
      }).join('')}</tbody>
    </table>`;
}

function trendSeries(cfg, id) {
  const { last, delta } = cfg[id];
  const start = last - delta;
  return [0, 1, 2, 3, 4].map(i => {
    if (i === 4) return +(last * jit('tl' + id, 0.01)).toFixed(2);
    const wiggle = (rand('tw' + id + i) - 0.5) * 0.4;
    return +(start + (delta * i) / 4 + wiggle).toFixed(2);
  });
}

function renderTrend(cfg, tilesId, canvasId) {
  const src = selectedSources();
  const series = src.map(s => ({ s, data: trendSeries(cfg, s.id) }));
  const wSum = src.reduce((a, s) => a + s.w, 0);
  const all = [0, 1, 2, 3, 4].map(i => +(series.reduce((a, x) => a + x.data[i] * x.s.w, 0) / wSum).toFixed(2));

  const tile = (name, color, data, dashed) => {
    const d = +(data[4] - data[0]).toFixed(1);
    const delta = Math.abs(d) < 0.05
      ? '<span class="text-muted">– flat</span>'
      : d > 0 ? `<span class="text-bad">↑ ${d.toFixed(1)}%</span>` : `<span class="text-good">↓ ${Math.abs(d).toFixed(1)}%</span>`;
    return `
      <div class="rounded-lg bg-tile border border-line px-2.5 py-1.5 min-w-[74px]">
        <div class="flex items-center gap-1.5 text-[10.5px] text-muted">
          <span class="w-2.5 ${dashed ? 'border-t-2 border-dashed' : 'h-0.5'}" style="${dashed ? `border-color:${color}` : `background:${color}`}"></span>${name}
        </div>
        <div class="text-[16px] font-semibold leading-tight">${data[4].toFixed(1)}%</div>
        <div class="text-[10px] font-medium">${delta}</div>
      </div>`;
  };

  $(tilesId).innerHTML = tile('All', '#3d3b37', all, true) + series.map(x => tile(x.s.name, x.s.color, x.data)).join('');

  renderTrendChart(canvasId, [
    { label: 'All', color: '#3d3b37', data: all, dashed: true },
    ...series.map(x => ({ label: x.s.name, color: x.s.color, data: x.data })),
  ]);
}

/* ---------------- ageing ---------------- */

function renderAgeing() {
  $('ageing').innerHTML = Object.entries(BASE.ageing).map(([key, a]) => {
    const total = scale(a.total, 'ag' + key, 0.06);
    const rows = a.rows.map(r => {
      const orders = Math.max(1, scale(r.orders, 'ar' + r.code, 0.1));
      const pill = r.age >= 36 ? 'bg-red-50 text-bad border-red-200' : 'bg-amber-50 text-warn border-amber-200';
      return `
        <div class="grid grid-cols-[1fr_1.4fr_auto] items-center gap-3 py-2 border-b border-cream last:border-0 text-[11.5px]">
          <a href="#" class="font-semibold text-info">${r.code}</a>
          <span class="text-muted">${r.place} · ${fmt(orders)} orders</span>
          <span class="rounded border px-1.5 py-0.5 text-[10px] font-semibold ${pill}">${r.age}h+</span>
        </div>`;
    }).join('');
    return `
      <div class="card border-red-200 p-4">
        <div class="flex items-start justify-between mb-2">
          <div>
            <h2 class="card-title text-bad">${a.title}</h2>
            <p class="text-[11px] text-muted">${a.sub}</p>
          </div>
          <div class="text-[28px] leading-none font-bold text-bad">${fmt(total)}</div>
        </div>
        ${rows}
        <div class="flex gap-3 mt-2"><a href="#" class="link">View all stores</a><a href="#" class="link">Export list</a></div>
      </div>`;
  }).join('');
}

/* ---------------- drill-down drawer ---------------- */

// Ageing buckets: forward statuses age in hours, returns/RTO in days.
const AGE_BUCKETS = {
  fwd: { edges: [60, 240, 720, 1440], labels: ['<1h', '1–4h', '4–12h', '12–24h', '>24h'] },
  ret: { edges: [1440, 2880, 5760], labels: ['<1d', '1–2d', '2–4d', '>4d'] },
};
const BUCKET_COLORS = ['#bfe5c6', '#e9d9a8', '#f0c08a', '#ec9a8a', '#d9574b'];
const RET_FLOW_LABEL = { returns: 'Returns', rto: 'RTO' };

// Works out what a drawer shows. Every drill-down (forward, returns, RTO, QC fail)
// goes through here so they all get the same status ageing + status-to-status ageing.
function drawerConfig(kind) {
  const stages = pipelineStages();
  const fwdTags = BASE.deliveryTypes.map(d => d.tag);
  const base = { family: 'fwd', flow: 'forward', step: null, dtPool: fwdTags, srcPool: selectedSources(), avgAge: 90 };

  if (kind.startsWith('breach15:')) {
    const split = slaBreachSplit();
    const hl = kind === 'breach15:hl';
    return { ...base, title: hl ? 'HL · SLA breach in <15 mins' : 'Other modes · SLA breach in <15 mins',
      sub: hl ? 'Hyperlocal orders breaching SLA within the next 15 minutes' : 'SDD, NDD, Standard & BOPIS orders breaching SLA within the next 15 minutes',
      count: hl ? split.hl : split.otherTotal, dtPool: hl ? ['HL'] : Object.keys(split.other), due: 'b15', avgAge: hl ? 55 : 140 };
  }
  if (kind.startsWith('dt:')) {
    const d = BASE.deliveryTypes.find(x => x.tag === kind.slice(3));
    return { ...base, title: `${d.tag} — ${d.name}`, sub: 'Open orders for this delivery type',
      count: scale(d.total, 'dt' + d.tag), dtPool: [d.tag], avgAge: d.tag === 'HL' ? 45 : 150 };
  }
  if (kind.startsWith('ret:')) {
    const r = BASE.returns.find(x => x.key === kind.slice(4));
    const { parts, total } = returnTileParts(r);
    return { ...base, family: 'ret', flow: r.flow, step: r.step, title: r.label,
      sub: `${fmt(total)} ${RET_FLOW_LABEL[r.flow].toLowerCase()} in this status`,
      count: total, srcPool: parts.map(p => p.s), dtPool: fwdTags, statuses: [r],
      avgAge: BASE.returnAge[r.key] * jit('ra' + r.key, 0.08) };
  }
  if (kind.startsWith('rmx:')) {
    const [, mode, dt, src] = kind.split(':');
    const m = returnMatrix(mode);
    const s = SOURCES.find(x => x.id === src);
    const tiles = BASE.returns.filter(x => x.flow === mode);
    return { ...base, family: 'ret', flow: mode, title: `${RET_FLOW_LABEL[mode]} · ${dt} · ${s ? s.name : 'All sources'}`,
      sub: `${RET_FLOW_LABEL[mode]} for ${dt} orders${s ? ` from ${s.name}` : ''}`,
      count: s ? m.cell[dt][src] : m.rowTotal[dt], srcPool: s ? [s] : m.sources, dtPool: [dt], statuses: tiles,
      avgAge: tiles.reduce((a, t) => a + BASE.returnAge[t.key], 0) / tiles.length };
  }
  if (kind.startsWith('rqc:')) {
    const src = kind.slice(4);
    const row = returnQcRows().find(x => x.s.id === src);
    return { ...base, family: 'ret', flow: 'returns', step: 'retQc', title: `Return QC failed — ${row.s.name}`,
      sub: `${fmt(row.failed)} of ${fmt(row.received)} returns failed QC (${row.pct.toFixed(1)}%)`,
      count: row.failed, srcPool: [row.s], dtPool: fwdTags, reasons: row.mix, avgAge: 1500 };
  }
  // Pipeline stage
  const s = stages[kind];
  if (kind === 'cancelled') {
    return { ...base, family: 'cancel', title: s.label, sub: `${fmt(s.total)} orders cancelled · any stage till Packed`, count: s.total };
  }
  return { ...base, title: s.label, sub: `${fmt(s.total)} orders in status · ${fmt(s.breached)} SLA breached`,
    count: s.total, step: kind, due: s.zone === 'danger' ? 'breached' : 'mixed', avgAge: s.age || 60 };
}

// Status ageing: distribution of how long orders have been in their current status.
function ageingBar(cfg, ageOf) {
  const b = AGE_BUCKETS[cfg.family === 'ret' ? 'ret' : 'fwd'];
  const counts = b.labels.map(() => 0);
  const n = 200;
  for (let i = 0; i < n; i++) {
    const a = ageOf(i);
    const k = b.edges.findIndex(e => a < e);
    counts[k === -1 ? b.labels.length - 1 : k]++;
  }
  const vals = counts.map(c => Math.round(c / n * cfg.count));
  const segs = vals.map((v, i) => v ? `<div style="width:${counts[i] / n * 100}%;background:${BUCKET_COLORS[i + (5 - b.labels.length)]}"
      data-tip="${b.labels[i]} in status: <b>${fmt(v)}</b>"></div>` : '').join('');
  const legend = vals.map((v, i) => `
    <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-sm" style="background:${BUCKET_COLORS[i + (5 - b.labels.length)]}"></span>${b.labels[i]} <b class="text-ink font-semibold">${fmt(v)}</b></span>`).join('');
  return `
    <div class="rounded-lg border border-line p-3">
      <div class="flex items-center justify-between mb-2">
        <div class="text-[12px] font-semibold">Status ageing</div>
        <div class="text-[11px] text-muted">Avg time in status: <b class="text-ink">${ageFmt(cfg.avgAge)}</b></div>
      </div>
      <div class="flex h-2.5 rounded-full overflow-hidden bg-cream">${segs}</div>
      <div class="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[10.5px] text-muted">${legend}</div>
    </div>`;
}

// Status-to-status ageing: avg time taken to move between consecutive statuses.
function flowStrip(cfg) {
  const steps = BASE.flows[cfg.flow];
  const target = BASE.flowTarget[cfg.flow];
  const items = steps.map((st, i) => {
    const on = st.id === cfg.step;
    const chip = `<span class="rounded-md border px-2 py-1 text-[11px] whitespace-nowrap ${on ? 'bg-ink text-white border-ink font-semibold' : 'bg-white border-line text-muted'}">${st.label}</span>`;
    if (i === 0) return chip;
    const t = st.avg * jit('fl' + cfg.flow + st.id, 0.1);
    const slow = t > target;
    return `
      <span class="flex flex-col items-center px-1" data-tip="${steps[i - 1].label} → ${st.label}<br>Avg <b>${ageFmt(t)}</b> · target ${ageFmt(target)}">
        <span class="text-[10px] font-semibold ${slow ? 'text-bad' : 'text-good'}">${ageFmt(t)}</span>
        <span class="text-faint leading-none">→</span>
      </span>${chip}`;
  }).join('');
  const offFlow = cfg.step && !steps.some(s => s.id === cfg.step);
  return `
    <div class="rounded-lg border border-line p-3">
      <div class="flex items-center justify-between mb-2">
        <div class="text-[12px] font-semibold">Status-to-status ageing</div>
        <div class="text-[10.5px] text-muted"><span class="text-good font-semibold">green</span> within ${ageFmt(target)} · <span class="text-bad font-semibold">red</span> slower</div>
      </div>
      <div class="flex flex-wrap items-end gap-y-2">${items}</div>
      ${offFlow ? '<p class="text-[10.5px] text-faint mt-2">This status is an exception path outside the main flow.</p>' : ''}
    </div>`;
}

function openDrawer(kind) {
  const cfg = drawerConfig(kind);
  const stages = pipelineStages();
  const ageOf = i => cfg.avgAge * (0.25 + rand(kind + i + 'age') * 1.5);
  const pool = BASE.stores.filter(x => storeOn(x.code));
  const brands = BRANDS.filter(b => state.brands.has(b.id));
  const rowsN = Math.min(cfg.count, 14);
  const srcCell = s => `<span class="inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full" style="background:${s.color}"></span>${s.name}</span>`;
  const dtCell = t => `<span class="inline-block rounded border px-1 text-[10px] font-semibold ${TAG_STYLE[t]}">${t}</span>`;

  let head;
  if (cfg.family === 'cancel') head = '<th>Order ID</th><th>Source</th><th>Store</th><th>Cancelled at</th><th class="text-right">Reason</th>';
  else if (cfg.family === 'ret') head = `<th>${cfg.flow === 'rto' ? 'RTO ID' : 'Return ID'}</th><th>Source</th><th>Type</th><th>Store</th><th>${cfg.reasons ? 'Fail reason' : 'Status'}</th><th class="text-right">In status</th><th class="text-right">Last step took</th>`;
  else head = '<th>Order ID</th><th>Source</th><th>Type</th><th>Brand</th><th>Store</th><th class="text-right">In status</th><th class="text-right">SLA due</th>';

  const rows = Array.from({ length: rowsN }, (_, i) => {
    const r = k => rand(kind + i + k);
    const s = cfg.srcPool[Math.floor(r('s') * cfg.srcPool.length)];
    const store = pool[Math.floor(r('st') * pool.length)];
    const dt = cfg.dtPool[Math.floor(r('dt') * cfg.dtPool.length)];
    const age = ageOf(i);
    const id = String(Math.floor(r('id') * 1e9)).padStart(9, '0');

    if (cfg.family === 'cancel') {
      const c = stages.cancelled;
      let roll = r('cs') * 100, at = 'packed';
      for (const [sid, pct] of Object.entries(c.byStage)) { if ((roll -= pct) < 0) { at = sid; break; } }
      return `<tr><td class="font-mono text-[11px] text-info">OD${id}</td><td>${srcCell(s)}</td><td class="text-muted">${store.code}</td>
        <td><span class="px-1.5 py-0.5 rounded bg-stone-100 text-[11px]">${stages[at].label}</span></td>
        <td class="text-right text-muted">${c.reasons[Math.floor(r('rs') * c.reasons.length)]}</td></tr>`;
    }

    if (cfg.family === 'ret') {
      // Which status this row is in, and how long the step into it took.
      const tile = cfg.statuses ? cfg.statuses[Math.floor(r('tile') * cfg.statuses.length)] : null;
      const stepId = tile ? tile.step : cfg.step;
      const steps = BASE.flows[cfg.flow];
      const k = Math.max(1, steps.findIndex(x => x.id === stepId));
      const took = steps[k].avg * (0.5 + r('took') * 1.1);
      const slow = took > BASE.flowTarget[cfg.flow];
      const statusCell = cfg.reasons
        ? BASE.returnQcFail.reasons[pickWeighted(cfg.reasons, r('rsn'))]
        : tile.label;
      return `<tr><td class="font-mono text-[11px] text-info">${cfg.flow === 'rto' ? 'RTO' : 'RT'}${id}</td><td>${srcCell(s)}</td><td>${dtCell(dt)}</td>
        <td class="text-muted">${store.code}</td><td class="text-muted">${statusCell}</td>
        <td class="text-right font-medium ${age > 2880 ? 'text-bad' : ''}">${ageFmt(age)}</td>
        <td class="text-right ${slow ? 'text-bad font-medium' : 'text-muted'}">${ageFmt(took)}</td></tr>`;
    }

    const mins = cfg.due === 'b15' ? Math.round(r('m') * 14) + 1
      : cfg.due === 'breached' ? -Math.round(r('m') * 240) - 5
      : Math.round(r('m') * 180) - 60;
    const due = mins < 0 ? `<span class="text-bad font-medium">Breached ${-mins}m ago</span>`
      : mins < 15 ? `<span class="text-bad font-medium">in ${mins}m</span>` : `<span class="text-muted">in ${hm(mins)}</span>`;
    const b = brands[Math.floor(r('b') * brands.length)];
    return `<tr><td class="font-mono text-[11px] text-info">OD${id}</td><td>${srcCell(s)}</td><td>${dtCell(dt)}</td>
      <td class="text-muted">${b.name}</td><td class="text-muted">${store.code}</td>
      <td class="text-right font-medium ${age > 240 ? 'text-bad' : ''}">${ageFmt(age)}</td><td class="text-right">${due}</td></tr>`;
  }).join('');

  const insights = cfg.family === 'cancel' ? '' : `
    <div class="grid grid-cols-1 gap-3 mb-3">${ageingBar(cfg, ageOf)}${flowStrip(cfg)}</div>`;

  $('drawer-root').innerHTML = `
    <div class="fixed inset-0 z-[60] bg-black/20" data-drawer-close></div>
    <aside class="drawer-panel fixed right-0 top-0 bottom-0 z-[70] w-full max-w-[720px] bg-white shadow-2xl flex flex-col">
      <div class="flex-shrink-0 flex items-start justify-between border-b border-line px-5 py-4">
        <div>
          <div class="text-[15px] font-semibold">${cfg.title.replace('<', '&lt;')}</div>
          <div class="text-[11.5px] text-muted mt-0.5">${cfg.sub} · ${dateLabel()}</div>
        </div>
        <button class="text-faint hover:text-ink text-xl leading-none" data-drawer-close aria-label="Close">×</button>
      </div>
      <div class="flex-1 overflow-auto px-5 py-3">
        ${insights}
        <table class="tbl whitespace-nowrap">
          <thead><tr>${head}</tr></thead>
          <tbody>${rows || '<tr><td colspan="7" class="text-center text-faint py-6">No orders</td></tr>'}</tbody>
        </table>
        ${cfg.count > rowsN ? `<p class="text-[11px] text-faint mt-3">Showing ${rowsN} of ${fmt(cfg.count)}</p>` : ''}
      </div>
      <div class="flex-shrink-0 border-t border-line px-5 py-3 flex gap-2">
        <button class="rounded-lg bg-ink text-white text-[12px] px-3 py-1.5">Export CSV</button>
        <button class="rounded-lg border border-line text-[12px] px-3 py-1.5" data-drawer-close>Close</button>
      </div>
    </aside>`;
}

// Pick an index from a list of weights using a 0–1 roll.
function pickWeighted(weights, roll) {
  const sum = weights.reduce((a, w) => a + w, 0);
  let x = roll * sum;
  for (let i = 0; i < weights.length; i++) { if ((x -= weights[i]) < 0) return i; }
  return weights.length - 1;
}

const closeDrawer = () => { $('drawer-root').innerHTML = ''; };

document.addEventListener('click', e => {
  const d = e.target.closest('[data-drawer]');
  if (d) { openDrawer(d.dataset.drawer); return; }
  if (e.target.closest('[data-drawer-close]')) closeDrawer();
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  closeDrawer();
  if (state.open) { state.open = null; renderFilters(); renderSortMenus(); }
});

/* ---------------- tooltip ---------------- */

const tip = $('tip');
document.addEventListener('mousemove', e => {
  const el = e.target.closest && e.target.closest('[data-tip]');
  if (!el) { tip.classList.add('hidden'); return; }
  tip.innerHTML = el.dataset.tip;
  tip.classList.remove('hidden');
  const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
  const y = Math.min(e.clientY + 14, window.innerHeight - tip.offsetHeight - 8);
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
});

/* ---------------- render loop ---------------- */

function renderAll(flash = false) {
  renderKpis(flash);
  renderDeliveryTypes();
  renderPipeline(pipelineStages(), openDrawer);
  renderSla();
  renderO2p();
  renderStores();
  renderSortMenus();
  renderQc();
  renderReturns();
  renderTrend(BASE.customerReturnRate, 'crr-tiles', 'crr-chart');
  renderTrend(BASE.rtoRate, 'rto-tiles', 'rto-chart');
  renderAgeing();
  renderReturnQc();
}

function update() {
  renderFilters();
  renderAll();
}

/* ---------------- sidebar views ---------------- */

function showView() {
  const view = location.hash === '#inventory' ? 'inventory' : 'oms';
  $('view-oms').classList.toggle('hidden', view !== 'oms');
  $('view-inventory').classList.toggle('hidden', view !== 'inventory');
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === view));
}
window.addEventListener('hashchange', showView);
showView();

// Collapse / expand sidebar. Always starts minimized; opens only on click.
function setSidebar(collapsed) {
  $('sidebar').classList.toggle('collapsed', collapsed);
  $('sidebar-toggle').setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
  // Icon-only mode: show the name on hover.
  document.querySelectorAll('#sidebar [data-label]').forEach(a => {
    if (collapsed) a.dataset.tip = a.dataset.label; else delete a.dataset.tip;
  });
}
$('sidebar-toggle').addEventListener('click', () => setSidebar(!$('sidebar').classList.contains('collapsed')));
setSidebar(true);

renderFilters();
renderAll();

// Live refresh: nudge numbers every 15 seconds.
setInterval(() => { state.tick++; renderAll(true); }, 15000);
