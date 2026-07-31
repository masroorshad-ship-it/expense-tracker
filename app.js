const STORAGE_KEY = 'expenses_v1';

const form = document.getElementById('expenseForm');
const dateInput = document.getElementById('date');
const amountInput = document.getElementById('amount');
const modeInput = document.getElementById('mode');
const purposeInput = document.getElementById('purpose');
const editIdInput = document.getElementById('editId');
const submitBtn = document.getElementById('submitBtn');
const cancelEditBtn = document.getElementById('cancelEditBtn');
const list = document.getElementById('expenseList');
const emptyState = document.getElementById('emptyState');
const totalValue = document.getElementById('totalValue');
const monthFilter = document.getElementById('monthFilter');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const exportJsonBtn = document.getElementById('exportJsonBtn');
const importInput = document.getElementById('importInput');

function loadExpenses() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveExpenses(expenses) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function formatMoney(n) {
  return '₹' + Number(n).toFixed(2);
}

function monthKey(dateStr) {
  return dateStr.slice(0, 7);
}

function monthLabel(key) {
  const [y, m] = key.split('-');
  const d = new Date(Number(y), Number(m) - 1, 1);
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function populateMonthFilter(expenses) {
  const current = monthFilter.value;
  const months = Array.from(new Set(expenses.map(e => monthKey(e.date)))).sort().reverse();
  monthFilter.innerHTML = '<option value="all">All</option>' +
    months.map(m => `<option value="${m}">${monthLabel(m)}</option>`).join('');
  if (months.includes(current)) monthFilter.value = current;
}

function render() {
  const expenses = loadExpenses().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  populateMonthFilter(expenses);
  const filter = monthFilter.value;
  const visible = filter === 'all' ? expenses : expenses.filter(e => monthKey(e.date) === filter);

  list.innerHTML = '';
  emptyState.classList.toggle('hidden', visible.length > 0);

  let total = 0;
  for (const exp of visible) {
    total += Number(exp.amount);
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="exp-main">
        <span class="exp-purpose">${escapeHtml(exp.purpose)}</span>
        <span class="exp-meta">${exp.date} · ${escapeHtml(exp.mode)}</span>
      </div>
      <div class="exp-amount">${formatMoney(exp.amount)}</div>
      <div class="exp-buttons">
        <button type="button" class="edit" data-id="${exp.id}">Edit</button>
        <button type="button" class="del" data-id="${exp.id}">Delete</button>
      </div>
    `;
    list.appendChild(li);
  }
  totalValue.textContent = formatMoney(total);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const expenses = loadExpenses();
  const id = editIdInput.value;

  const data = {
    date: dateInput.value,
    amount: parseFloat(amountInput.value),
    mode: modeInput.value,
    purpose: purposeInput.value.trim(),
  };

  if (id) {
    const idx = expenses.findIndex(x => x.id === id);
    if (idx !== -1) expenses[idx] = { ...expenses[idx], ...data };
  } else {
    expenses.push({ id: uid(), createdAt: Date.now(), ...data });
  }

  saveExpenses(expenses);
  resetForm();
  render();
});

list.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const id = btn.dataset.id;
  const expenses = loadExpenses();
  const exp = expenses.find(x => x.id === id);
  if (!exp) return;

  if (btn.classList.contains('del')) {
    if (confirm(`Delete "${exp.purpose}" (${formatMoney(exp.amount)})?`)) {
      saveExpenses(expenses.filter(x => x.id !== id));
      render();
    }
  } else if (btn.classList.contains('edit')) {
    editIdInput.value = exp.id;
    dateInput.value = exp.date;
    amountInput.value = exp.amount;
    modeInput.value = exp.mode;
    purposeInput.value = exp.purpose;
    submitBtn.textContent = 'Save Changes';
    cancelEditBtn.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
});

cancelEditBtn.addEventListener('click', resetForm);

function resetForm() {
  form.reset();
  editIdInput.value = '';
  submitBtn.textContent = 'Add Expense';
  cancelEditBtn.classList.add('hidden');
  dateInput.value = todayStr();
}

function todayStr() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

monthFilter.addEventListener('change', render);

exportCsvBtn.addEventListener('click', () => {
  const expenses = loadExpenses().sort((a, b) => a.date.localeCompare(b.date));
  const header = ['Date', 'Amount', 'Mode', 'Purpose'];
  const rows = expenses.map(e => [e.date, e.amount, e.mode, e.purpose]);
  const csv = [header, ...rows]
    .map(row => row.map(csvEscape).join(','))
    .join('\r\n');
  downloadFile(csv, 'expenses.csv', 'text/csv');
});

function csvEscape(val) {
  const s = String(val);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

exportJsonBtn.addEventListener('click', () => {
  const expenses = loadExpenses();
  downloadFile(JSON.stringify(expenses, null, 2), 'expenses.json', 'application/json');
});

function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

importInput.addEventListener('change', async () => {
  const file = importInput.files[0];
  if (!file) return;
  const text = await file.text();
  let imported = [];
  try {
    if (file.name.toLowerCase().endsWith('.json')) {
      imported = JSON.parse(text).map(e => ({
        id: e.id || uid(),
        createdAt: e.createdAt || Date.now(),
        date: e.date,
        amount: parseFloat(e.amount),
        mode: e.mode,
        purpose: e.purpose,
      }));
    } else {
      imported = parseCsv(text);
    }
  } catch (err) {
    alert('Could not read that file: ' + err.message);
    importInput.value = '';
    return;
  }

  const existing = loadExpenses();
  saveExpenses(existing.concat(imported));
  render();
  importInput.value = '';
  alert(`Imported ${imported.length} expense(s).`);
});

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length === 0) return [];
  const startIdx = /date/i.test(lines[0]) && /amount/i.test(lines[0]) ? 1 : 0;
  const out = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 4) continue;
    const [date, amount, mode, purpose] = cols;
    out.push({
      id: uid(),
      createdAt: Date.now(),
      date: date.trim(),
      amount: parseFloat(String(amount).replace(/,/g, '')),
      mode: mode.trim(),
      purpose: purpose.trim(),
    });
  }
  return out;
}

function splitCsvLine(line) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') { inQuotes = false; }
      else { cur += ch; }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { result.push(cur); cur = ''; }
      else cur += ch;
    }
  }
  result.push(cur);
  return result;
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

resetForm();
render();
