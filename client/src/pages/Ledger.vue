<script setup>
import { ref, reactive, onMounted } from 'vue';
import api from '../api/index.js';
import { useRouter } from 'vue-router';
import { useAuth } from '../stores/auth.js';

const auth = useAuth();
const router = useRouter();

const loading = ref(false);
const rows = ref([]);
const total = ref(0);
const page = ref(1);
const limit = ref(50);
const totals = ref({ income_cents: 0, expense_cents: 0, net_cents: 0 });

const filter = reactive({
  type: 'all',   // all | Income | Expense
  q: '',
  user: '',      // optional user id
  from: '',      // YYYY-MM-DD
  to: '',        // YYYY-MM-DD
});

function money(cents, cur = 'CAD') {
  if (cents == null) return '—';
  return `${(cents / 100).toFixed(2)} ${cur.toUpperCase()}`;
}

async function load() {
  loading.value = true;
  try {
    // guard in case someone navigates directly
    await auth.ensureInit?.();
    const isAdmin = !!(auth.me?.siteOwner || (auth.me?.role || '').toLowerCase() === 'admin');
    if (!isAdmin) return router.replace({ name: 'dashboard' });

    const params = {
      type: filter.type !== 'all' ? filter.type : undefined,
      q: filter.q || undefined,
      user: filter.user || undefined,
      from: filter.from || undefined,
      to: filter.to || undefined,
      page: page.value,
      limit: limit.value,
    };
    const { data } = await api.get('/api/ledger', { params });
    rows.value = data.rows || [];
    total.value = data.total || rows.value.length;
    totals.value = data.totals || { income_cents: 0, expense_cents: 0, net_cents: 0 };
  } finally {
    loading.value = false;
  }
}

function nextPage(){ if (page.value * limit.value < total.value) { page.value++; load(); } }
function prevPage(){ if (page.value > 1) { page.value--; load(); } }

onMounted(load);
</script>

<template>
  <section class="stack">
    <div class="row" style="justify-content: space-between; align-items: center;">
      <div>
        <h1 class="h1">Ledger (Admin)</h1>
        <p class="muted">All payment/refund entries recorded from Stripe webhooks.</p>
      </div>
    </div>

    <div class="card toolbar">
      <select v-model="filter.type" class="select">
        <option value="all">All types</option>
        <option value="Income">Income</option>
        <option value="Expense">Expense</option>
      </select>
      <input class="input" v-model.trim="filter.q" placeholder="Search description/project…" @keyup.enter="load" />
      <input class="input" type="date" v-model="filter.from" />
      <input class="input" type="date" v-model="filter.to" />
      <button class="btn" @click="() => { page = 1; load(); }">Apply</button>
    </div>

    <div class="card stats">
      <span>Income: <strong>{{ money(totals.income_cents) }}</strong></span>
      <span>Expense: <strong>{{ money(totals.expense_cents) }}</strong></span>
      <span>Net: <strong>{{ money(totals.net_cents) }}</strong></span>
    </div>

    <div class="card tablewrap" v-if="!loading && rows.length">
      <table class="table">
        <thead>
          <tr>
            <th>Date</th>
            <th>User</th>
            <th>Type</th>
            <th>Description</th>
            <th>Project</th>
            <th class="num">Amount</th>
            <th>Currency</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r._id">
            <td>{{ new Date(r.date || r.createdAt).toLocaleString() }}</td>
            <td>
              <span v-if="r.user?.email">{{ r.user.email }}</span>
              <span v-else>—</span>
            </td>
            <td>{{ r.type }}</td>
            <td>{{ r.description }}</td>
            <td>{{ r.projectName || r.projectId || '—' }}</td>
            <td class="num">{{ money(r.amount, r.currency || 'cad') }}</td>
            <td>{{ (r.currency || 'cad').toUpperCase() }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else-if="loading" class="card"><p class="muted">Loading…</p></div>
    <div v-else class="card"><p class="muted">No entries.</p></div>

    <div class="row pager">
      <div class="muted">Total: {{ total }}</div>
      <div class="row" style="gap:8px;">
        <button class="btn" :disabled="page<=1" @click="prevPage">Prev</button>
        <button class="btn" :disabled="page*limit>=total" @click="nextPage">Next</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.h1 { font-size: 28px; margin: 6px 0 4px; }
.muted { color: #6b7280; }
.stack { display:flex; flex-direction:column; gap:12px; }
.card { background:#fff; border:1px solid #eee; border-radius:12px; padding:14px; }
.toolbar { display:flex; gap:8px; align-items:center; }
.input, .select { border:1px solid #e5e7eb; border-radius:10px; padding:8px 10px; font:inherit; }
.btn { border-radius:10px; padding:8px 12px; border:1px solid #e5e7eb; background:#f9fafb; }
.tablewrap { overflow:auto; }
.table { width:100%; border-collapse: collapse; }
.table th, .table td { padding:8px; border-bottom:1px solid #eee; text-align:left; }
.table .num { text-align:right; }
.stats { display:flex; gap:16px; align-items:center; }
.pager { display:flex; justify-content:space-between; align-items:center; }
</style>