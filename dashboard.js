/* ============ CONFIG ============
   /api/dashboard must return JSON in this shape:
   {
     daily:      [{date: <ms timestamp>, value: <total>}],         // last 30 days, one row per day
     rates:      [{date: <ms timestamp>, rate: <22K per gram>}],   // gold_rates table, last 30 days
     categories: [{name: 'Chains', value: <total>}],
     types: {
       regular:  {count: <n>, value: <total>},
       exchange: {count: <n>, value: <total>},
       oldGoldGrams: [{month: 'Nov', g: <grams>}]                 // last 3 months, the last item is the current month
     },
     topModels:  [{name: 'Model name', category: 'Chains', count: <n>}]
   }
============================================ */
const API_URL = '/api/dashboard';      // Node/Express endpoint, returns your MySQL data as JSON

const MAROON = 0x651b35, GOLD = 0xd9a441, GOLD_SOFT = 0xf0dcae, INK = 0x2a1520, MUTED = 0x7d6a70;
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');


async function loadData(){
  const res = await fetch(API_URL);
  if(!res.ok) throw new Error('Could not load dashboard data (' + res.status + ')');
  return res.json();
}

// Live rate comes from the existing /gold-rate route in server.js.
// If it fails, the dashboard falls back to the last saved rate.
async function loadLiveRate(){
  try{
    const res = await fetch('/gold-rate');
    if(!res.ok) return null;
    const d = await res.json();
    return d && d.goldRate ? d : null;
  }catch(e){ return null; }
}

/* ============ helpers ============ */
function ordinal(n){ return n + (['th','st','nd','rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : (n % 10 < 4 ? n % 10 : 0)]); }
function groupSales(daily, range){
  if(range === 'day') return daily.map(d => ({label: new Date(d.date).toLocaleDateString('en-IN',{day:'numeric',month:'short'}), value: d.value}));
  const map = new Map();
  daily.forEach(d => {
    const dt = new Date(d.date);
    let key;
    if(range === 'week'){
      const w = Math.ceil(dt.getDate() / 7);                  // 1-7 = 1st week, 8-14 = 2nd ...
      key = new Date(dt.getFullYear(), dt.getMonth(), (w - 1) * 7 + 1).getTime();
    }else{
      key = new Date(dt.getFullYear(), dt.getMonth(), 1).getTime();
    }
    map.set(key, (map.get(key) || 0) + d.value);
  });
  return [...map.entries()].sort((a,b) => a[0]-b[0]).map(([k,v]) => {
    const dt = new Date(k);
    return {
      label: range === 'week'
        ? ordinal(Math.ceil(dt.getDate() / 7)) + ' week of ' + dt.toLocaleDateString('en-IN',{month:'short'})
        : dt.toLocaleDateString('en-IN',{month:'long'}),
      value: v
    };
  });
}
function styleAxis(axis){ axis.get('renderer').labels.template.setAll({fill: am5.color(MUTED), fontSize: 12}); axis.get('renderer').grid.template.setAll({stroke: am5.color(0xeadfcb), strokeOpacity: 1}); }

/* ============ build ============ */
let roots = [];
function newRoot(id){ const r = am5.Root.new(id); r.setThemes([am5themes_Animated.new(r)]); r.interfaceColors.set('text', am5.color(INK));
  const ft = am5.Theme.new(r); ft.rule('Label').setAll({fontFamily:"'Segoe UI', sans-serif"}); r.setThemes([am5themes_Animated.new(r), ft]);
  r.container.set('paddingBottom', 26);   // keeps the amCharts logo clear of the axis labels
  roots.push(r); return r; }

function buildSales(data){
  const root = newRoot('salesChart');
  const chart = root.container.children.push(am5xy.XYChart.new(root, {panX:false, panY:false, paddingLeft:0}));
  const x = chart.xAxes.push(am5xy.CategoryAxis.new(root, {categoryField:'label', renderer: am5xy.AxisRendererX.new(root, {minGridDistance: 28})}));
  const y = chart.yAxes.push(am5xy.ValueAxis.new(root, {renderer: am5xy.AxisRendererY.new(root, {}), numberFormat: "#,###"}));
  styleAxis(x); styleAxis(y);
  const s = chart.series.push(am5xy.ColumnSeries.new(root, {xAxis:x, yAxis:y, valueYField:'value', categoryXField:'label',
    tooltip: am5.Tooltip.new(root, {labelText:'{categoryX}: ₹{valueY.formatNumber("#,###")}'})}));
  s.columns.template.setAll({fill: am5.color(MAROON), stroke: am5.color(MAROON), cornerRadiusTL:5, cornerRadiusTR:5, width: am5.percent(70)});
  s.columns.template.states.create('hover', {fill: am5.color(GOLD)});
  const update = range => {
    const rows = groupSales(data.daily, range);
    x.data.setAll(rows); s.data.setAll(rows);
    const total = rows.reduce((a,r) => a + r.value, 0);
    document.getElementById('salesTotal').textContent = inr(total);
    document.getElementById('salesNote').textContent = 'Total value per ' + range + ' (last 30 days)';
  };
  update('day');
  document.getElementById('salesTabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if(!b) return;
    document.querySelectorAll('#salesTabs button').forEach(x => x.classList.toggle('on', x === b));
    update(b.dataset.r);
  });
}

function buildCategory(){
  const root = newRoot('catChart');
  const chart = root.container.children.push(am5xy.XYChart.new(root, {panX:false, panY:false, paddingLeft:0}));
  const y = chart.yAxes.push(am5xy.CategoryAxis.new(root, {categoryField:'name', renderer: am5xy.AxisRendererY.new(root, {inversed:true, minGridDistance:20})}));
  const x = chart.xAxes.push(am5xy.ValueAxis.new(root, {min:0, renderer: am5xy.AxisRendererX.new(root, {}), numberFormat:"#,###"}));
  styleAxis(x); styleAxis(y);
  const s = chart.series.push(am5xy.ColumnSeries.new(root, {xAxis:x, yAxis:y, valueXField:'value', categoryYField:'name',
    tooltip: am5.Tooltip.new(root, {labelText:'{categoryY}: ₹{valueX.formatNumber("#,###")}'})}));
  s.columns.template.setAll({fill: am5.color(GOLD), stroke: am5.color(GOLD), cornerRadiusTR:5, cornerRadiusBR:5, height: am5.percent(60)});

  const empty = root.container.children.push(am5.Label.new(root, {text:'No bills in this month', fill: am5.color(MUTED), fontSize:14,
    x: am5.percent(50), y: am5.percent(50), centerX: am5.percent(50), centerY: am5.percent(50), visible:false}));
  const select = document.getElementById('catMonth');
  const monthLabel = ym => { const p = ym.split('-'); return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('en-IN', {month:'long', year:'numeric'}); };

  function draw(rows){
    y.data.setAll(rows); s.data.setAll(rows);
    empty.set('visible', rows.length === 0);
  }
  async function fetchMonth(ym){
    const res = await fetch('/api/category-sales' + (ym ? '?month=' + ym : ''));
    if(!res.ok) throw new Error('Could not load category sales (' + res.status + ')');
    return res.json();
  }

  fetchMonth().then(out => {
    select.innerHTML = out.months.includes(out.month) ? '' : '<option value="' + out.month + '">' + monthLabel(out.month) + '</option>';
    select.innerHTML += out.months.map(m => '<option value="' + m + '">' + monthLabel(m) + '</option>').join('');
    select.value = out.month;
    draw(out.categories);
    select.addEventListener('change', () => fetchMonth(select.value).then(o => draw(o.categories)));
  }).catch(err => { document.getElementById('state').textContent = err.message; });
}

function buildCustomers(){
  const root = newRoot('custChart');
  const chart = root.container.children.push(am5xy.XYChart.new(root, {panX:false, panY:false, paddingLeft:0}));
  const y = chart.yAxes.push(am5xy.CategoryAxis.new(root, {categoryField:'label', renderer: am5xy.AxisRendererY.new(root, {inversed:true, minGridDistance:20})}));
  const x = chart.xAxes.push(am5xy.ValueAxis.new(root, {min:0, renderer: am5xy.AxisRendererX.new(root, {}), numberFormat:"#,###"}));
  styleAxis(x); styleAxis(y);
  const s = chart.series.push(am5xy.ColumnSeries.new(root, {xAxis:x, yAxis:y, valueXField:'spent', categoryYField:'label',
    tooltip: am5.Tooltip.new(root, {labelText:'{categoryY}: ₹{valueX.formatNumber("#,###")} · {bills} bills'})}));
  s.columns.template.setAll({fill: am5.color(MAROON), stroke: am5.color(MAROON), cornerRadiusTR:5, cornerRadiusBR:5, height: am5.percent(60)});

  const empty = root.container.children.push(am5.Label.new(root, {text:'No bills in this period', fill: am5.color(MUTED), fontSize:14,
    x: am5.percent(50), y: am5.percent(50), centerX: am5.percent(50), centerY: am5.percent(50), visible:false}));
  const select = document.getElementById('custMonth');
  const monthLabel = ym => { const p = ym.split('-'); return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('en-IN', {month:'long', year:'numeric'}); };

  function draw(rows){
    // same name twice would merge into one bar, so add the last 4 digits of the phone when a name repeats
    const count = {};
    rows.forEach(r => count[r.name] = (count[r.name] || 0) + 1);
    rows.forEach(r => r.label = count[r.name] > 1 ? r.name + ' (…' + r.tail + ')' : r.name);
    y.data.setAll(rows); s.data.setAll(rows);
    empty.set('visible', rows.length === 0);
  }
  async function fetchPeriod(v){
    const res = await fetch('/api/top-customers?month=' + v);
    if(!res.ok) throw new Error('Could not load top customers (' + res.status + ')');
    return res.json();
  }

  fetchPeriod('all').then(out => {
    select.innerHTML = '<option value="all">All time</option>' + out.months.map(m => '<option value="' + m + '">' + monthLabel(m) + '</option>').join('');
    select.value = 'all';
    draw(out.customers);
    select.addEventListener('change', () => fetchPeriod(select.value).then(o => draw(o.customers)));
  }).catch(err => { document.getElementById('state').textContent = err.message; });
}

function buildRate(data){
  const root = newRoot('rateChart');
  const chart = root.container.children.push(am5xy.XYChart.new(root, {panX:false, panY:false, paddingLeft:0}));
  const x = chart.xAxes.push(am5xy.DateAxis.new(root, {baseInterval:{timeUnit:'day', count:1}, renderer: am5xy.AxisRendererX.new(root, {minGridDistance: 60})}));
  const y = chart.yAxes.push(am5xy.ValueAxis.new(root, {renderer: am5xy.AxisRendererY.new(root, {}), strictMinMax:false, numberFormat:"#,###"}));
  styleAxis(x); styleAxis(y);
  const s = chart.series.push(am5xy.LineSeries.new(root, {xAxis:x, yAxis:y, valueYField:'rate', valueXField:'date',
    stroke: am5.color(MAROON), tooltip: am5.Tooltip.new(root, {labelText:'₹{valueY.formatNumber("#,###")}'})}));
  s.strokes.template.setAll({strokeWidth: 3});
  s.fills.template.setAll({visible:true, fillOpacity:.12, fill: am5.color(GOLD)});
  s.bullets.push(() => am5.Bullet.new(root, {sprite: am5.Circle.new(root, {radius:3.5, fill: am5.color(GOLD), stroke: am5.color(MAROON), strokeWidth:1.5})}));
  s.data.setAll(data.rates);
}

function buildModels(){
  const list = document.getElementById('models');
  const select = document.getElementById('modelMonth');
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const monthLabel = ym => { const p = ym.split('-'); return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('en-IN', {month:'long', year:'numeric'}); };

  function draw(rows){
    if(!rows.length){ list.innerHTML = '<li style="grid-template-columns:1fr;color:var(--muted)">No bills in this month</li>'; return; }
    const max = Math.max(...rows.map(m => m.count));
    list.innerHTML = rows.map((m,i) => `
      <li>
        <span class="rank">${i+1}</span>
        <div><div class="name">${esc(m.name)}</div><div class="meta">${esc(m.category)}</div>
          <div class="bar"><i style="width:${(m.count/max*100).toFixed(0)}%"></i></div></div>
        <span class="cnt">${m.count} ${m.count === 1 ? 'estimate' : 'estimates'}</span>
      </li>`).join('');
  }
  async function fetchMonth(ym){
    const res = await fetch('/api/top-models' + (ym ? '?month=' + ym : ''));
    if(!res.ok) throw new Error('Could not load top models (' + res.status + ')');
    return res.json();
  }

  fetchMonth().then(out => {
    select.innerHTML = (out.months.includes(out.month) ? '' : '<option value="' + out.month + '">' + monthLabel(out.month) + '</option>')
      + out.months.map(m => '<option value="' + m + '">' + monthLabel(m) + '</option>').join('');
    select.value = out.month;
    draw(out.models);
    select.addEventListener('change', () => fetchMonth(select.value).then(o => draw(o.models)));
  }).catch(err => { document.getElementById('state').textContent = err.message; });
}

function buildSummary(data, live){
  const r = data.rates, t = data.types;
  const grams = t.oldGoldGrams.length ? t.oldGoldGrams[t.oldGoldGrams.length-1].g : 0;
  const rateEl = document.getElementById('rateToday'), chg = document.getElementById('rateChange'), info = document.getElementById('rateInfo');

  if(live){
    rateEl.textContent = inr(live.goldRate);
    const liveMs = new Date(live.date + 'T00:00:00').getTime();
    const earlier = r.filter(x => x.date < liveMs);
    const prev = earlier.length ? earlier[earlier.length-1].rate : null;
    if(prev !== null){
      const diff = live.goldRate - prev;
      chg.textContent = diff === 0 ? 'No change since last saved day' : (diff > 0 ? '▲ ' : '▼ ') + inr(Math.abs(diff)) + ' since last saved day';
    }else{
      chg.textContent = live.status || 'Live rate';
    }
    const dateText = live.date ? new Date(live.date + 'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}) : '';
    info.textContent = (live.source || 'IBJA') + (dateText ? ' · ' + dateText : '') + (live.isToday === false ? ' · latest available' : '');
  }else if(r.length){
    const last = r[r.length-1];
    rateEl.textContent = inr(last.rate);
    chg.textContent = 'Live rate unavailable, showing last saved rate';
    info.textContent = 'Saved on ' + new Date(last.date).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
  }else{
    rateEl.textContent = '–';
    chg.textContent = 'Live rate unavailable';
    info.textContent = '';
  }

  document.getElementById('kBills').textContent = t.regular.count + t.exchange.count;
  document.getElementById('kSales').textContent = inr(t.regular.value + t.exchange.value);
  document.getElementById('kOld').textContent = grams + ' g';
}

(async function init(){
  try{
    const [data, live] = await Promise.all([loadData(), loadLiveRate()]);
    buildSummary(data, live); buildSales(data); buildCustomers(); buildRate(data); buildCategory(); buildModels();
  }catch(err){
    document.getElementById('state').textContent = 'Dashboard failed to load: ' + err.message;
  }
})();
