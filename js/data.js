// Mock data for the OMS Control Tower wireframe.
// Everything here is fake. Edit names, weights and base numbers freely.

// Sources (sales channels). `w` = share of total order volume.
// Colors are a fixed categorical order validated for colour-blind separation.
const SOURCES = [
  { id: 'myntra',   name: 'Myntra',   short: 'Mn', color: '#2a78d6', w: 0.29 },
  { id: 'amazon',   name: 'Amazon',   short: 'Az', color: '#eb6834', w: 0.23 },
  { id: 'flipkart', name: 'Flipkart', short: 'Fk', color: '#1baf7a', w: 0.19 },
  { id: 'shopify',  name: 'Shopify',  short: 'Sh', color: '#eda100', w: 0.16 },
  { id: 'ajio',     name: 'Ajio',     short: 'Aj', color: '#e87ba4', w: 0.13 },
];

// Brands. `w` = share of total order volume.
const BRANDS = [
  { id: 'uspa',     name: 'U.S. Polo Assn.', w: 0.22 },
  { id: 'arrow',    name: 'Arrow',           w: 0.14 },
  { id: 'fm',       name: 'Flying Machine',  w: 0.13 },
  { id: 'tommy',    name: 'Tommy Hilfiger',  w: 0.12 },
  { id: 'ck',       name: 'Calvin Klein',    w: 0.10 },
  { id: 'gap',      name: 'GAP',             w: 0.08 },
  { id: 'aero',     name: 'Aeropostale',     w: 0.07 },
  { id: 'edhardy',  name: 'Ed Hardy',        w: 0.05 },
  { id: 'nautica',  name: 'Nautica',         w: 0.05 },
  { id: 'sephora',  name: 'Sephora',         w: 0.04 },
];

// Logged-in user shown in the profile menu.
const PROFILE = { initials: 'NR', brand: 'U.S. Polo Assn.' };

// Base numbers below are for "All sources + All brands".
const BASE = {
  kpis: {
    openOrders: 3847, openOrdersYesterday: 3435,
    slaRisk: 142, slaRiskLastHour: 34,
    shippedToday: 2104,
    pendingReturns: 218,
  },
  slaBreach15: 23,
  // SLA breach in <15 min, split: Hyperlocal has its own (much tighter) SLA clock.
  slaBreach15Split: {
    hl: { total: 9, sla: '2h promise' },
    other: { SDD: 6, NDD: 4, Standard: 3, BOPIS: 1 },
  },

  // Orders received from a source that failed to get created in OMS (last 24h).
  // group drives the pill colour; action is what the ops user does next.
  notCreated: {
    lastHour: 9,
    reasons: [
      { id: 'sku',      label: 'SKU not mapped in OMS',             group: 'Catalog',   count: 31, action: 'Map SKU' },
      { id: 'inv',      label: 'Inventory not available at any FC', group: 'Inventory', count: 18, action: 'Retry', retry: true },
      { id: 'pincode',  label: 'Pincode not serviceable',           group: 'Address',   count: 12, action: 'Fix' },
      { id: 'address',  label: 'Incomplete / invalid address',      group: 'Address',   count: 9,  action: 'Fix' },
      { id: 'price',    label: 'Price mismatch with catalog',       group: 'Catalog',   count: 7,  action: 'Review' },
      { id: 'dup',      label: 'Duplicate order ID',                group: 'System',    count: 5,  action: 'Review' },
      { id: 'api',      label: 'Source API timeout',                group: 'System',    count: 4,  action: 'Retry', retry: true },
    ],
  },

  deliveryTypes: [
    { tag: 'HL',       name: 'Hyperlocal',        total: 184,  note: { n: 38, text: 'breaching SLA', tone: 'bad' } },
    { tag: 'SDD',      name: 'Same day delivery', total: 421,  note: { n: 61, text: 'at risk', tone: 'warn' } },
    { tag: 'NDD',      name: 'Next day delivery', total: 1203, note: { text: 'On track', tone: 'good' } },
    { tag: 'Standard', name: 'Standard orders',   total: 1814, note: { text: 'On track', tone: 'good' } },
    { tag: 'BOPIS',    name: 'Pick-up orders',    total: 225,  note: { n: 14, text: 'awaiting pickup', tone: 'warn' } },
  ],

  // Avg minutes an order has been sitting in each pipeline status (status ageing).
  stageAge: {
    unassigned: 38, assigned: 72, qc: 46, readyInv: 41, packed: 96, shipped: 0,
    nsts: 410, directNsts: 445, indirectNsts: 320,
    waitingPo: 930, waitingB2b: 660, waitingInv: 540, cancelled: 0,
  },

  // Pipeline stages. zone: 'safe' | 'danger'.
  pipeline: {
    unassigned: { label: 'Unassigned',  total: 500, onTime: 450, breached: 50,  zone: 'safe' },
    assigned:   { label: 'Assigned',    total: 300, onTime: 260, breached: 40,  zone: 'safe' },
    qc:         { label: 'QC passed',   total: 150, onTime: 100, breached: 50,  zone: 'safe' },
    packed:     { label: 'Packed',      total: 300, onTime: 150, breached: 150, zone: 'safe' },
    shipped:    { label: 'Shipped',     total: 200, onTime: 170, breached: 30,  zone: 'safe' },
    nsts:       { label: 'NSTS',        total: 200, breached: 200, zone: 'danger' },
    directNsts: { label: 'Direct NSTS', total: 150, breached: 150, zone: 'danger' },
    indirectNsts:{ label: 'Indirect NSTS', total: 50, breached: 50, zone: 'danger' },
    waitingPo:  { label: 'Waiting for PO', total: 50, breached: 50, zone: 'danger' },
    waitingB2b: { label: 'Waiting for B2B invoice', total: 38, breached: 38, zone: 'danger' },
    waitingInv: { label: 'Waiting for invoice', total: 224, breached: 224, zone: 'danger' },
    readyInv:   { label: 'Ready to invoice', total: 180, onTime: 140, breached: 40, zone: 'safe' },
    // Cancelled today, from any stage up to Packed. byStage = % share per stage.
    cancelled:  { label: 'Cancelled', total: 96, zone: 'cancel',
      byStage: { unassigned: 30, assigned: 22, qc: 10, nsts: 14, waitingInv: 8, readyInv: 6, packed: 10 },
      reasons: ['Customer request', 'Out of stock', 'Address not serviceable', 'Payment failed', 'Fraud check'] },
  },

  // Per source: SLA %, 4-week SLA trend, orders, avg O2P minutes.
  bySource: {
    myntra:   { sla: 94, trend: [88, 90, 92, 94], orders: 1124, o2p: 198 },
    amazon:   { sla: 81, trend: [84, 83, 80, 81], orders: 896,  o2p: 228 },
    flipkart: { sla: 67, trend: [74, 71, 69, 67], orders: 743,  o2p: 274 },
    shopify:  { sla: 97, trend: [95, 96, 96, 97], orders: 612,  o2p: 186 },
    ajio:     { sla: 78, trend: [80, 79, 77, 78], orders: 472,  o2p: 242 },
  },
  o2pTarget: 210, // 3h 30m

  // Store pool. orders/defaultPct = O2P default; rej/prior = QC rejections (7 days).
  stores: [
    { code: 'STR-BLR-042', city: 'Bengaluru',  orders: 180, defaultPct: 38, rej: 142, prior: 120, rate: 37 },
    { code: 'STR-MUM-011', city: 'Mumbai',     orders: 210, defaultPct: 34, rej: 118, prior: 104, rate: 28 },
    { code: 'STR-DEL-007', city: 'Delhi',      orders: 195, defaultPct: 31, rej: 97,  prior: 110, rate: 31 },
    { code: 'STR-CHN-009', city: 'Chennai',    orders: 165, defaultPct: 28, rej: 84,  prior: 58,  rate: 30, isNew: true },
    { code: 'STR-HYD-003', city: 'Hyderabad',  orders: 145, defaultPct: 26, rej: 71,  prior: 66,  rate: 30 },
    { code: 'STR-PUN-002', city: 'Pune',       orders: 130, defaultPct: 24, rej: 63,  prior: 72,  rate: 29 },
    { code: 'STR-KOL-008', city: 'Kolkata',    orders: 120, defaultPct: 22, rej: 52,  prior: 49,  rate: 27 },
    { code: 'STR-SUR-014', city: 'Surat',      orders: 70,  defaultPct: 12, rej: 41,  prior: 24,  rate: 25, isNew: true },
    { code: 'STR-AHM-004', city: 'Ahmedabad',  orders: 110, defaultPct: 19, rej: 38,  prior: 44,  rate: 21 },
    { code: 'STR-JAI-006', city: 'Jaipur',     orders: 95,  defaultPct: 17, rej: 31,  prior: 30,  rate: 21 },
    { code: 'STR-BLR-088', city: 'Bengaluru',  orders: 88,  defaultPct: 15, rej: 27,  prior: 29,  rate: 18 },
    { code: 'STR-LKO-005', city: 'Lucknow',    orders: 76,  defaultPct: 14, rej: 24,  prior: 33,  rate: 16 },
    { code: 'STR-CHD-012', city: 'Chandigarh', orders: 64,  defaultPct: 13, rej: 22,  prior: 26,  rate: 17 },
    { code: 'STR-KOC-010', city: 'Kochi',      orders: 58,  defaultPct: 11, rej: 19,  prior: 21,  rate: 15 },
    { code: 'STR-IND-015', city: 'Indore',     orders: 52,  defaultPct: 10, rej: 17,  prior: 18,  rate: 14 },
    { code: 'STR-NAG-017', city: 'Nagpur',     orders: 47,  defaultPct: 9,  rej: 14,  prior: 15,  rate: 12 },
  ],

  // Return requests received from a source that failed to get created in OMS (last 24h).
  returnsNotCreated: {
    lastHour: 4,
    reasons: [
      { id: 'noorder',  label: 'Original order not found in OMS',   group: 'System',  count: 17, action: 'Review' },
      { id: 'sku',      label: 'SKU mismatch with original order',  group: 'Catalog', count: 11, action: 'Fix' },
      { id: 'window',   label: 'Return window expired',             group: 'Policy',  count: 9,  action: 'Review' },
      { id: 'notdel',   label: 'Order not yet delivered',           group: 'Policy',  count: 7,  action: 'Retry', retry: true },
      { id: 'pickup',   label: 'Reverse pickup not serviceable',    group: 'Address', count: 6,  action: 'Fix' },
      { id: 'dup',      label: 'Duplicate return request',          group: 'System',  count: 4,  action: 'Review' },
      { id: 'api',      label: 'Source API timeout',                group: 'System',  count: 3,  action: 'Retry', retry: true },
    ],
  },

  // Return status tiles: count per source.
  returns: [
    { key: 'rtoConfirmed', flow: 'rto', step: 'rtoConfirmed',   label: 'RTO confirmed',        by: { flipkart: 140, amazon: 96,  myntra: 64, ajio: 34, shopify: 8 } },
    { key: 'rtoDelivered', flow: 'rto', step: 'rtoDelivered',   label: 'RTO delivered',        by: { flipkart: 82,  amazon: 63,  myntra: 38, ajio: 22, shopify: 13 } },
    { key: 'retInitiated', flow: 'returns', step: 'retInitiated',   label: 'Return initiated',     by: { amazon: 210,   flipkart: 160, myntra: 98, ajio: 59, shopify: 0 } },
    { key: 'retTransit', flow: 'returns', step: 'retTransit',     label: 'Return in-transit',    by: { amazon: 112,   flipkart: 98,  myntra: 54, ajio: 20, shopify: 0 } },
    { key: 'pickupFailed', flow: 'returns', step: 'pickedUp',   label: 'Return pickup failed', by: { amazon: 38,    flipkart: 30,  myntra: 16, ajio: 9,  shopify: 0 }, alert: true },
    { key: 'retDelivered', flow: 'returns', step: 'retDelivered',   label: 'Return delivered',     by: { amazon: 76,    flipkart: 58,  myntra: 36, ajio: 19, shopify: 0 } },
  ],

  // Status flows. avg = minutes taken to move from the previous status into this one.
  // Used for "status-to-status ageing" in every drill-down.
  flows: {
    forward: [
      { id: 'unassigned', label: 'Unassigned', avg: 0 },
      { id: 'assigned',   label: 'Assigned',   avg: 38 },
      { id: 'qc',         label: 'QC passed',  avg: 72 },
      { id: 'readyInv',   label: 'Ready to invoice', avg: 46 },
      { id: 'packed',     label: 'Packed',     avg: 41 },
      { id: 'shipped',    label: 'Shipped',    avg: 96 },
    ],
    returns: [
      { id: 'retInitiated', label: 'Return initiated', avg: 0 },
      { id: 'pickedUp',     label: 'Picked up',        avg: 1560 },
      { id: 'retTransit',   label: 'In-transit',       avg: 240 },
      { id: 'retDelivered', label: 'Delivered to store', avg: 3120 },
      { id: 'retQc',        label: 'Return QC done',   avg: 1200 },
      { id: 'refund',       label: 'Refund processed', avg: 480 },
    ],
    rto: [
      { id: 'rtoInitiated', label: 'RTO initiated', avg: 0 },
      { id: 'rtoConfirmed', label: 'RTO confirmed', avg: 360 },
      { id: 'rtoTransit',   label: 'RTO in-transit', avg: 600 },
      { id: 'rtoDelivered', label: 'RTO delivered', avg: 4200 },
      { id: 'rtoReconciled', label: 'Reconciled',   avg: 1800 },
    ],
  },
  // Target minutes per transition; slower than target shows red.
  flowTarget: { forward: 60, returns: 1440, rto: 2880 },

  // Avg minutes in current status for each return tile (status ageing).
  returnAge: { rtoConfirmed: 540, rtoDelivered: 1980, retInitiated: 1320, retTransit: 2880, pickupFailed: 1680, retDelivered: 1500 },

  // Share of returns / RTO volume by delivery type (per source, before jitter).
  returnDtShare: {
    returns: { HL: 0.05, SDD: 0.11, NDD: 0.31, Standard: 0.48, BOPIS: 0.05 },
    rto:     { HL: 0.02, SDD: 0.08, NDD: 0.27, Standard: 0.61, BOPIS: 0.02 },
  },

  // Return QC failures per source (selected period). received = returns QC'd.
  returnQcFail: {
    reasons: ['Used / worn', 'Tag missing', 'Wrong item returned', 'Damaged', 'Missing accessories'],
    by: {
      amazon:   { received: 980, failed: 118, prior: 104, mix: [34, 22, 18, 16, 10] },
      flipkart: { received: 760, failed: 101, prior: 88,  mix: [28, 25, 21, 15, 11] },
      myntra:   { received: 540, failed: 47,  prior: 52,  mix: [38, 30, 12, 12, 8] },
      ajio:     { received: 310, failed: 33,  prior: 29,  mix: [30, 26, 20, 14, 10] },
      shopify:  { received: 90,  failed: 6,   prior: 7,   mix: [40, 20, 20, 10, 10] },
    },
  },

  // Weekly trend: latest value (%) and change over the 5-week window (pts).
  customerReturnRate: {
    amazon:   { last: 11.2, delta: 1.1 },
    flipkart: { last: 9.8,  delta: 0.8 },
    myntra:   { last: 6.2,  delta: -0.3 },
    shopify:  { last: 3.1,  delta: -0.1 },
    ajio:     { last: 7.4,  delta: 0 },
  },
  rtoRate: {
    amazon:   { last: 6.8, delta: 0.9 },
    flipkart: { last: 7.2, delta: 1.2 },
    myntra:   { last: 3.4, delta: -0.2 },
    shopify:  { last: 1.9, delta: 0.1 },
    ajio:     { last: 4.6, delta: 0 },
  },

  ageing: {
    returnDelivered: {
      title: 'Return delivered — ageing >24h', sub: 'Not yet processed at store level', total: 74,
      rows: [
        { code: 'STR-BLR-042', place: 'Bengaluru', orders: 18, age: 48 },
        { code: 'STR-MUM-011', place: 'Mumbai',    orders: 14, age: 36 },
        { code: 'STR-DEL-007', place: 'Delhi',     orders: 11, age: 28 },
        { code: 'STR-HYD-003', place: 'Hyderabad', orders: 9,  age: 25 },
      ],
    },
    rtoDelivered: {
      title: 'RTO delivered — ageing >24h', sub: 'Returned to origin, not yet reconciled', total: 38,
      rows: [
        { code: 'WH-BLR-01',   place: 'Bengaluru WH', orders: 12, age: 52 },
        { code: 'WH-MUM-02',   place: 'Mumbai WH',    orders: 9,  age: 38 },
        { code: 'STR-CHN-005', place: 'Chennai',      orders: 8,  age: 30 },
        { code: 'STR-PUN-002', place: 'Pune',         orders: 6,  age: 26 },
      ],
    },
  },
};
