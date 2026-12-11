// Weekly trend line charts (Chart.js). One line per selected source + dashed "All".

const chartRefs = {};

function weekLabels() {
  const labels = [];
  const d = new Date();
  for (let i = 4; i >= 0; i--) {
    const w = new Date(d);
    w.setDate(d.getDate() - i * 7);
    labels.push(w.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
  }
  return labels;
}

// datasets: [{ label, color, data, dashed }]
function renderTrendChart(canvasId, datasets) {
  const cfg = {
    type: 'line',
    data: {
      labels: weekLabels(),
      datasets: datasets.map(ds => ({
        label: ds.label,
        data: ds.data,
        borderColor: ds.color,
        backgroundColor: ds.color,
        borderWidth: 2,
        borderDash: ds.dashed ? [5, 4] : [],
        pointRadius: 3,
        pointHoverRadius: 5,
        pointBorderColor: '#fff',
        pointBorderWidth: 1.5,
        tension: 0.25,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 400 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1f1e1b',
          titleFont: { size: 11, family: 'Inter' },
          bodyFont: { size: 11, family: 'Inter' },
          padding: 8,
          boxWidth: 8, boxHeight: 8, usePointStyle: true,
          itemSort: (a, b) => b.parsed.y - a.parsed.y,
          callbacks: { label: c => ` ${c.dataset.label}: ${c.parsed.y.toFixed(1)}%` },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { color: '#e5e0d4' }, ticks: { color: '#9a968d', font: { size: 10 } } },
        y: {
          beginAtZero: true,
          grid: { color: '#f1eee7' }, border: { display: false },
          ticks: { color: '#9a968d', font: { size: 10 }, callback: v => v + '%', maxTicksLimit: 5 },
        },
      },
    },
  };

  if (chartRefs[canvasId]) {
    const ch = chartRefs[canvasId];
    ch.data = cfg.data;
    ch.update();
  } else {
    chartRefs[canvasId] = new Chart(document.getElementById(canvasId), cfg);
  }
}
