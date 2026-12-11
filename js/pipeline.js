// Fulfilment pipeline: fixed 1040x390 canvas. Boxes are absolutely positioned,
// connectors are drawn in an SVG layer behind them.

const STAGE_POS = {
  unassigned:   { x: 20,  y: 170 },
  assigned:     { x: 170, y: 170 },
  qc:           { x: 320, y: 170 },
  nsts:         { x: 250, y: 14 },
  directNsts:   { x: 520, y: 14 },
  indirectNsts: { x: 520, y: 96 },
  waitingPo:    { x: 200, y: 300 },
  waitingB2b:   { x: 345, y: 300 },
  waitingInv:   { x: 490, y: 300 },
  readyInv:     { x: 635, y: 300 },
  packed:       { x: 760, y: 170 },
  shipped:      { x: 905, y: 170 },
  cancelled:    { x: 905, y: 44 },
};

const GREEN = '#bfe5c6';
const PINK = '#f6c3c3';
const GREY = '#b9b5ad';

// [path d, color]
const CONNECTORS = [
  ['M140 208 H170', GREEN],
  ['M290 208 H320', GREEN],
  ['M440 208 H760', GREEN],
  ['M880 208 H905', GREEN],
  ['M150 208 C150 120, 200 52, 250 52', PINK],
  ['M370 52 H520', PINK],
  ['M370 62 C450 62, 450 134, 520 134', PINK],
  ['M380 246 C380 280, 260 270, 260 300', PINK],
  ['M320 338 H345', PINK],
  ['M465 338 H490', PINK],
  ['M610 338 H635', GREEN],
  ['M755 338 C800 338, 820 320, 820 246', GREEN],
];

// Dashed "exit" rail: every main-row stage up to Packed can drop into Cancelled.
const CANCEL_RAIL = 'M80 170 V156 M230 170 V156 M380 170 V156 M820 170 V156 M80 156 H965 V120';

function renderPipeline(stages, onClick) {
  const el = document.getElementById('pipeline');
  const paths = CONNECTORS.map(([d, c]) =>
    `<path d="${d}" fill="none" stroke="${c}" stroke-width="14" stroke-linecap="round" />`).join('');

  const boxes = Object.entries(STAGE_POS).map(([id, pos]) => {
    const s = stages[id];
    const meta = s.zone === 'cancel'
      ? `<span class="text-muted">Till Packed · today</span>`
      : s.zone === 'safe'
      ? `<span class="text-good font-medium">● ${fmt(s.onTime)}</span><span class="text-bad font-medium">💣 ${fmt(s.breached)}</span>`
      : `<span class="text-bad font-medium">💣 ${fmt(s.breached)}</span>`;
    // Status ageing badge: avg time orders have sat in this status.
    const ageTone = s.age > 240 ? 'bad' : s.age > 60 ? 'warn' : 'good';
    const age = s.age ? `<span class="age ${ageTone}">⏱ ${ageFmt(s.age)}</span>` : '';
    const ageTip = s.age ? `<br>Avg time in status: <b>${ageFmt(s.age)}</b>` : '';
    return `<button class="stage ${s.zone}" style="left:${pos.x}px;top:${pos.y}px" data-stage="${id}"
        data-tip="${s.zone === 'cancel' ? cancelTip(s, stages) : `<b>${s.label}</b><br>${fmt(s.total)} orders${s.onTime != null ? ` · ${fmt(s.onTime)} on time` : ''} · ${fmt(s.breached)} breached${ageTip}`}<br><span style='opacity:.7'>Click to drill down</span>">
        ${age}
        <div class="lbl">${s.label}</div>
        <div class="num">${fmt(s.total)}</div>
        <div class="meta">${meta}</div>
      </button>`;
  }).join('');

  const rail = `<path d="${CANCEL_RAIL}" fill="none" stroke="${GREY}" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round" />`;
  el.innerHTML = `<svg viewBox="0 0 1040 390" width="1040" height="390" aria-hidden="true">${paths}${rail}</svg>${boxes}`;
  el.querySelectorAll('[data-stage]').forEach(b =>
    b.addEventListener('click', () => onClick(b.dataset.stage)));
}

// Tooltip: where cancellations happened, by stage.
function cancelTip(s, stages) {
  const lines = Object.entries(s.byStage)
    .map(([id, pct]) => `${stages[id].label}: ${fmt(Math.round(s.total * pct / 100))}`).join('<br>');
  return `<b>Cancelled</b> · ${fmt(s.total)} today<br><span style='opacity:.7'>Any stage till Packed</span><br>${lines}`;
}
