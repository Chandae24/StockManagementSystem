/* Data Model & Storage */
const STORAGE_KEYS = {
  items: 'inv_items_v1',
  sales: 'inv_sales_v1',
  staff: 'inv_staff_v1',
  settings: 'inv_settings_v1'
};

function loadFromStorage(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function saveToStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function generateId() {
  return 'itm_' + Math.random().toString(36).slice(2, 9) + '_' + Date.now().toString(36);
}

/** Item shape
 * { id, name, sku, price, qty, lowThreshold, createdAt, totalSold }
 */

let state = {
  items: loadFromStorage(STORAGE_KEYS.items, []),
  sales: loadFromStorage(STORAGE_KEYS.sales, []),
  staff: loadFromStorage(STORAGE_KEYS.staff, []),
  settings: loadFromStorage(STORAGE_KEYS.settings, { incentivePercent: 2 })
};

function persist() {
  saveToStorage(STORAGE_KEYS.items, state.items);
  saveToStorage(STORAGE_KEYS.sales, state.sales);
  saveToStorage(STORAGE_KEYS.staff, state.staff);
  saveToStorage(STORAGE_KEYS.settings, state.settings);
}

/* Seed demo data if empty */
function seedIfEmpty() {
  if (state.items.length > 0) return;
  const now = Date.now();
  const demo = [
    { name: 'ទឹកដោះគោ 330ml', sku: 'MLK-330', price: 2500, qty: 18, lowThreshold: 5, createdAt: now - 2*86400000 },
    { name: 'កាកាវ 1ប៉ាវ', sku: 'COK-001', price: 1500, qty: 3, lowThreshold: 5, createdAt: now - 10*86400000 },
    { name: 'មីកញ៉ាត', sku: 'NOD-888', price: 1200, qty: 50, lowThreshold: 8, createdAt: now - 1*86400000 },
  ];
  state.items = demo.map(d => ({ id: generateId(), totalSold: 0, ...d }));
  state.sales = [];
  state.staff = [
    { id: 'stf_alice', name: 'Alice' },
    { id: 'stf_bob', name: 'Bob' }
  ];
  state.settings = { incentivePercent: 2.5 };
  persist();
}

/* KPI Helpers */
function getNewItemsCount(days = 7) {
  const cutoff = Date.now() - days*86400000;
  return state.items.filter(i => i.createdAt >= cutoff).length;
}
function getLowStockCount() {
  return state.items.filter(i => i.qty <= i.lowThreshold).length;
}
function getTopSellerLabel(month = new Date().getMonth(), year = new Date().getFullYear()) {
  // Sum sales by item for current month
  const monthlySales = new Map();
  state.sales.forEach(s => {
    const d = new Date(s.date);
    if (d.getMonth() === month && d.getFullYear() === year) {
      monthlySales.set(s.itemId, (monthlySales.get(s.itemId) || 0) + s.qty);
    }
  });
  if (monthlySales.size === 0) return '-';
  let topId = null; let max = -1;
  monthlySales.forEach((qty, id) => { if (qty > max) { max = qty; topId = id; } });
  const item = state.items.find(i => i.id === topId);
  return item ? `${item.name} (${max})` : '-';
}

/* Rendering */
const els = {
  kpiNew: document.getElementById('kpiNewItems'),
  kpiLow: document.getElementById('kpiLowStock'),
  kpiTop: document.getElementById('kpiTopSeller'),
  addItemForm: document.getElementById('addItemForm'),
  restockForm: document.getElementById('restockForm'),
  saleForm: document.getElementById('saleForm'),
  restockItem: document.getElementById('restockItem'),
  saleItem: document.getElementById('saleItem'),
  saleStaff: document.getElementById('saleStaff'),
  restockQty: document.getElementById('restockQty'),
  saleQty: document.getElementById('saleQty'),
  searchBox: document.getElementById('searchBox'),
  filterSelect: document.getElementById('filterSelect'),
  tableBody: document.querySelector('#inventoryTable tbody'),
  tableHead: document.querySelector('#inventoryTable thead'),
  resetBtn: document.getElementById('resetDataBtn'),
  incentivePercent: document.getElementById('incentivePercent'),
  addStaffForm: document.getElementById('addStaffForm'),
  staffName: document.getElementById('staffName'),
  settingsForm: document.getElementById('settingsForm'),
  staffListInfo: document.getElementById('staffListInfo'),
  staffTableBody: document.querySelector('#staffTable tbody'),
  staffReportBody: document.querySelector('#staffReportTable tbody'),
};

let sortState = { key: 'createdAt', dir: 'desc' };

function renderKPIs() {
  els.kpiNew.textContent = getNewItemsCount(7);
  els.kpiLow.textContent = getLowStockCount();
  els.kpiTop.textContent = getTopSellerLabel();
}

function optionsForSelect() {
  const frag = document.createDocumentFragment();
  state.items.forEach(i => {
    const opt = document.createElement('option');
    opt.value = i.id;
    opt.textContent = `${i.name} (ស្ដុក: ${i.qty})`;
    frag.appendChild(opt);
  });
  return frag;
}

function renderSelects() {
  [els.restockItem, els.saleItem].forEach(sel => { sel.innerHTML = ''; sel.appendChild(optionsForSelect()); });
  // staff select for sale
  if (els.saleStaff) {
    els.saleStaff.innerHTML = '';
    const frag = document.createDocumentFragment();
    state.staff.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id; opt.textContent = s.name;
      frag.appendChild(opt);
    });
    els.saleStaff.appendChild(frag);
  }
}

function formatDate(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString('km-KH');
}

function renderTable() {
  const q = (els.searchBox.value || '').toLowerCase();
  const filter = els.filterSelect.value;
  const sevenDaysAgo = Date.now() - 7*86400000;
  let items = state.items.filter(i => {
    const match = i.name.toLowerCase().includes(q) || (i.sku || '').toLowerCase().includes(q);
    if (!match) return false;
    if (filter === 'low') return i.qty <= i.lowThreshold;
    if (filter === 'new') return i.createdAt >= sevenDaysAgo;
    if (filter === 'zero') return i.qty === 0;
    return true;
  });

  const key = sortState.key;
  const dir = sortState.dir === 'asc' ? 1 : -1;
  items.sort((a, b) => {
    if (key === 'name' || key === 'sku') return a[key].localeCompare(b[key]) * dir;
    return ((a[key] ?? 0) - (b[key] ?? 0)) * dir;
  });

  els.tableBody.innerHTML = items.map(i => {
    const cls = i.qty === 0 ? 'row-zero' : (i.qty <= i.lowThreshold ? 'row-low' : '');
    return `
    <tr class="${cls}">
      <td>${i.name}</td>
      <td>${i.sku || '-'}</td>
      <td>${i.price.toLocaleString('km-KH')}</td>
      <td>${i.qty}</td>
      <td>${i.lowThreshold}</td>
      <td>${formatDate(i.createdAt)}</td>
      <td>${i.totalSold || 0}</td>
      <td>
        <div class="btn-row">
          <button class="btn-sm primary" data-action="edit" data-id="${i.id}">កែប្រែ</button>
          <button class="btn-sm danger" data-action="delete" data-id="${i.id}">លុប</button>
        </div>
      </td>
    </tr>
  `}).join('');

  // attach row actions
  els.tableBody.querySelectorAll('button[data-action]').forEach(btn => {
    btn.addEventListener('click', onRowAction);
  });
}

function onRowAction(e) {
  const action = e.currentTarget.dataset.action;
  const id = e.currentTarget.dataset.id;
  if (action === 'edit') return editItem(id);
  if (action === 'delete') return deleteItem(id);
}

function editItem(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  const name = prompt('ឈ្មោះអីវ៉ាន់', item.name);
  if (name === null) return; // cancelled
  const sku = prompt('កូដ/Barcode', item.sku || '');
  if (sku === null) return;
  const priceStr = prompt('តម្លៃលក់ (៛)', String(item.price));
  if (priceStr === null) return;
  const qtyStr = prompt('ចំនួនក្នុងស្ដុក', String(item.qty));
  if (qtyStr === null) return;
  const lowStr = prompt('កម្រិតទាប', String(item.lowThreshold));
  if (lowStr === null) return;
  const price = Number(priceStr); const qty = Number(qtyStr); const low = Number(lowStr);
  if ([price, qty, low].some(n => Number.isNaN(n) || n < 0)) { alert('ទិន្នន័យមិនត្រឹមត្រូវ'); return; }
  item.name = name.trim();
  item.sku = sku.trim();
  item.price = price;
  item.qty = qty;
  item.lowThreshold = low;
  persist();
  renderAll();
}

function deleteItem(id) {
  const hasSales = state.sales.some(s => s.itemId === id);
  if (hasSales) { alert('មិនអាចលុបបាន៖ មានប្រវត្តិលក់រួចហើយ'); return; }
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  const ok = confirm(`លុប "${item.name}" មែនទេ?`);
  if (!ok) return;
  state.items = state.items.filter(i => i.id !== id);
  persist();
  renderAll();
}

function renderAll() {
  renderKPIs();
  renderSelects();
  renderTable();
  renderStaffInfo();
  renderStaffReport();
}

/* Handlers */
function setupSorting() {
  els.tableHead.addEventListener('click', (e) => {
    const th = e.target.closest('th');
    if (!th) return;
    const key = th.dataset.sort;
    if (!key) return;
    if (sortState.key === key) {
      sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc';
    } else {
      sortState.key = key; sortState.dir = 'asc';
    }
    renderTable();
  });
}

function setupForms() {
  els.addItemForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('itemName').value.trim();
    const sku = document.getElementById('itemSku').value.trim();
    const price = Number(document.getElementById('itemPrice').value);
    const qty = Number(document.getElementById('itemQty').value);
    const lowThreshold = Number(document.getElementById('itemLowThreshold').value || 0);
    if (!name || price < 0 || qty < 0) return;
    const newItem = { id: generateId(), name, sku, price, qty, lowThreshold, createdAt: Date.now(), totalSold: 0 };
    state.items.push(newItem);
    persist();
    e.target.reset();
    renderAll();
  });

  els.restockForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = els.restockItem.value; const qty = Number(els.restockQty.value);
    const item = state.items.find(i => i.id === id);
    if (!item || qty <= 0) return;
    item.qty += qty;
    persist();
    els.restockQty.value = '';
    renderAll();
  });

  els.saleForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = els.saleItem.value; const qty = Number(els.saleQty.value);
    const staffId = els.saleStaff.value;
    const item = state.items.find(i => i.id === id);
    if (!item || qty <= 0) return;
    if (item.qty < qty) { alert('ស្ដុកមិនគ្រប់!'); return; }
    item.qty -= qty;
    item.totalSold = (item.totalSold || 0) + qty;
    state.sales.push({ id: 's_' + Date.now(), itemId: id, qty, unitPrice: item.price, staffId, date: Date.now() });
    persist();
    els.saleQty.value = '';
    renderAll();
  });

  els.searchBox.addEventListener('input', renderTable);
  els.filterSelect.addEventListener('change', renderTable);

  els.resetBtn.addEventListener('click', () => {
    if (!confirm('លុបទិន្នន័យទាំងអស់ហើយបញ្ចូលគំរូវិញឬ?')) return;
    localStorage.removeItem(STORAGE_KEYS.items);
    localStorage.removeItem(STORAGE_KEYS.sales);
    localStorage.removeItem(STORAGE_KEYS.staff);
    localStorage.removeItem(STORAGE_KEYS.settings);
    state.items = []; state.sales = [];
    seedIfEmpty();
    renderAll();
  });

  // Staff add
  if (els.addStaffForm) {
    els.addStaffForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = els.staffName.value.trim();
      if (!name) return;
      const id = 'stf_' + Math.random().toString(36).slice(2, 8);
      state.staff.push({ id, name });
      persist();
      els.staffName.value = '';
      renderAll();
    });
  }

  // Settings
  if (els.settingsForm) {
    els.settingsForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const p = Number(els.incentivePercent.value);
      if (isNaN(p) || p < 0 || p > 100) return;
      state.settings.incentivePercent = p;
      persist();
      renderAll();
    });
  }
}

/* Staff UI */
function renderStaffInfo() {
  if (!els.staffListInfo) return;
  els.incentivePercent.value = state.settings.incentivePercent;
  const names = state.staff.map(s => s.name).join(', ') || '-';
  els.staffListInfo.textContent = `បុគ្គលិក: ${names}`;
  if (els.staffTableBody) {
    els.staffTableBody.innerHTML = state.staff.map(s => `
      <tr>
        <td>${s.name}</td>
        <td>
          <div class="btn-row">
            <button class="btn-sm primary" data-staff-action="edit" data-id="${s.id}">កែប្រែ</button>
            <button class="btn-sm danger" data-staff-action="delete" data-id="${s.id}">លុប</button>
          </div>
        </td>
      </tr>
    `).join('');
    els.staffTableBody.querySelectorAll('button[data-staff-action]').forEach(b => b.addEventListener('click', onStaffRowAction));
  }
}

/* Report */
function renderStaffReport() {
  if (!els.staffReportBody) return;
  const month = new Date().getMonth();
  const year = new Date().getFullYear();
  const totalsByStaff = new Map();
  state.sales.forEach(s => {
    const d = new Date(s.date);
    if (d.getMonth() === month && d.getFullYear() === year) {
      const qty = s.qty;
      const revenue = (s.unitPrice || 0) * qty;
      const prev = totalsByStaff.get(s.staffId) || { qty: 0, revenue: 0 };
      prev.qty += qty; prev.revenue += revenue;
      totalsByStaff.set(s.staffId, prev);
    }
  });
  const percent = state.settings.incentivePercent || 0;
  const rows = state.staff.map(st => {
    const t = totalsByStaff.get(st.id) || { qty: 0, revenue: 0 };
    const incentive = Math.round(t.revenue * percent / 100);
    return `
      <tr>
        <td>${st.name}</td>
        <td>${t.qty}</td>
        <td>${t.revenue.toLocaleString('km-KH')}</td>
        <td>${incentive.toLocaleString('km-KH')}</td>
      </tr>`;
  }).join('');
  els.staffReportBody.innerHTML = rows;
}

function onStaffRowAction(e) {
  const action = e.currentTarget.dataset.staffAction;
  const id = e.currentTarget.dataset.id;
  if (action === 'edit') return editStaff(id);
  if (action === 'delete') return deleteStaff(id);
}

function editStaff(id) {
  const s = state.staff.find(x => x.id === id);
  if (!s) return;
  const name = prompt('ឈ្មោះបុគ្គលិក', s.name);
  if (name === null) return;
  s.name = name.trim();
  persist();
  renderAll();
}

function deleteStaff(id) {
  const hasSales = state.sales.some(s => s.staffId === id);
  if (hasSales) { alert('មិនអាចលុបបាន៖ បុគ្គលិកមានប្រវត្តិលក់'); return; }
  const s = state.staff.find(x => x.id === id);
  if (!s) return;
  const ok = confirm(`លុប "${s.name}" មែនទេ?`);
  if (!ok) return;
  state.staff = state.staff.filter(x => x.id !== id);
  persist();
  renderAll();
}

/* Init */
seedIfEmpty();
setupSorting();
setupForms();
renderAll();


