<!-- client/src/pages/AdminProjects.vue -->
<template>
  <section class="stack">
    <div class="row" style="justify-content: space-between; align-items: center;">
      <div>
        <h1 class="h1">Admin · Projects</h1>
        <p class="muted">Review all projects. Quote them, attach Stripe prices, and move them forward.</p>
      </div>
    </div>

    <div class="toolbar">
      <select v-model="filter.status" class="select" @change="resetAndLoad">
        <option value="pending_quote">Awaiting Quote</option>
        <option value="quoted">Quoted</option>
        <option value="active">Active</option>
        <option value="completed">Completed</option>
        <option value="all">All</option>
      </select>
      <input class="input" v-model.trim="filter.q" placeholder="Search…" @keyup.enter="resetAndLoad" />
      <button class="btn" @click="resetAndLoad">Apply</button>
    </div>

    <div v-if="loading" class="card">
      <p class="muted">Loading projects…</p>
    </div>

    <div v-else-if="error" class="card">
      <h3 class="h2" style="margin:0 0 6px;">{{ error.title }}</h3>
      <p class="muted">{{ error.message }}</p>
    </div>

    <div v-else-if="!rows.length" class="card">
      <p class="muted">No projects match that filter.</p>
    </div>

    <div v-else class="list">
      <article v-for="p in rows" :key="p._id" class="item">
        <div class="item__main">
          <div class="row" style="justify-content: space-between; align-items: start;">
            <div>
              <h3 class="title">{{ p.name }}</h3>
              <div class="meta">
                <span>{{ statusLabel(p.status) }}</span>
                <span>• {{ dateStr(p.createdAt) }}</span>
                <span v-if="p.user">• User: {{ userLabel(p.user) }}</span>
              </div>
            </div>
            <router-link class="btn" :to="{ name:'project-detail', params:{ id:p._id } }">Open</router-link>
          </div>

          <p class="muted">{{ p.description }}</p>

          <div class="grid grid-quote">
            <div class="field">
              <label class="label">Amount (cents)</label>
              <input class="input" type="number" min="0" step="1" v-model.number="p.__q.amount_cents" />
            </div>
            <div class="field">
              <label class="label">Currency</label>
              <input class="input" v-model="p.__q.currency" placeholder="cad" />
            </div>
            <div class="field">
              <label class="label">Stripe Price ID (optional)</label>
              <input class="input" v-model="p.__q.priceId" placeholder="price_..." />
            </div>
            <div class="field">
              <label class="label">Notes</label>
              <input class="input" v-model="p.__q.notes" placeholder="Internal notes…" />
            </div>
          </div>

          <div class="row" style="justify-content: flex-end; gap: 8px;">
            <button class="btn" @click="saveQuote(p)">Save Quote</button>
            <button class="btn btn--primary" @click="createStripePrice(p)">Create Stripe Price + Attach</button>
            <button v-if="p.quote" class="btn btn--ghost" @click="unquote(p)">Remove Quote</button>
          </div>

          <div v-if="p.quote" class="pillbar" style="margin-top:8px;">
            <span class="pill">Quoted: {{ money(p.quote.amount_cents, p.quote.currency) }}</span>
            <span class="pill" v-if="p.quote.priceId">Price: {{ p.quote.priceId }}</span>
          </div>
        </div>
      </article>
    </div>

    <div class="row" style="justify-content: space-between; margin-top: 8px;">
      <div class="muted">Total: {{ total }}</div>
      <div class="row" style="gap:8px;">
        <button class="btn" :disabled="page<=1" @click="prev">Prev</button>
        <button class="btn" :disabled="page*limit>=total" @click="next">Next</button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import api from '../api/index.js';
import { useAuth } from '../stores/auth.js';
import { useRouter } from 'vue-router';

const auth = useAuth();
const router = useRouter();

const filter = ref({ status: 'pending_quote', q: '' });
const rows   = ref([]);
const total  = ref(0);
const page   = ref(1);
const limit  = ref(20);
const loading = ref(false);
const error   = ref(null);

function dateStr(d){ const dt = d? new Date(d) : new Date(); return dt.toLocaleDateString(); }
function money(cents, cur='cad'){ if(cents==null) return '—'; return `${(cents/100).toFixed(2)} ${String(cur).toUpperCase()}`; }
function statusLabel(s){ const m={draft:'Draft',pending_quote:'Awaiting Quote',quoted:'Quoted',pending_payment:'Awaiting Payment',active:'Active',completed:'Completed',canceled:'Canceled'}; return m[s]||s; }
function userLabel(u){ return typeof u === 'object' ? (u.email || u._id || 'user') : u; }

function normalizeCents(v){
  const n = Math.round(Number(v ?? 0));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

async function load() {
  loading.value = true;
  error.value = null;

  try {
    // Ensure auth is hydrated; guard admin or siteOwner
    if (typeof auth.ensureInit === 'function') await auth.ensureInit();
    const isAdmin = !!(auth.me?.siteOwner || (auth.me?.role || '').toString().toLowerCase() === 'admin');
    if (!isAdmin) return router.replace({ name: 'dashboard' });

    const { data } = await api.get('/api/projects/admin', {
      params: {
        status: filter.value.status,
        q: filter.value.q,
        page: page.value,
        limit: limit.value,
      }
    });

    rows.value = (data.rows || []).map(p => ({
      ...p,
      __q: {
        amount_cents: normalizeCents(p.quote?.amount_cents ?? 0),
        currency: (p.quote?.currency || 'cad').toLowerCase(),
        priceId: p.quote?.priceId || '',
        notes: p.quote?.notes || '',
      }
    }));
    total.value = data.total || 0;
  } catch (e) {
    const st = e?.response?.status;
    if (st === 401) error.value = { title:'Unauthorized', message:'Please sign in.' };
    else if (st === 403) error.value = { title:'Forbidden', message:'Admin access required.' };
    else error.value = { title:'Error', message:'Failed to load projects.' };
  } finally {
    loading.value = false;
  }
}
function resetAndLoad(){ page.value = 1; load(); }
function next(){ if (page.value * limit.value < total.value) { page.value++; load(); } }
function prev(){ page.value = Math.max(1, page.value - 1); load(); }

async function saveQuote(p) {
  const body = {
    amount_cents: normalizeCents(p.__q.amount_cents),
    currency: (p.__q.currency || 'cad').toLowerCase(),
    priceId: (p.__q.priceId || '').trim(),
    notes: (p.__q.notes || '').trim(),
  };
  if (body.amount_cents < 0) return alert('Enter a valid amount in cents');

  const { data } = await api.patch(`/api/projects/${p._id}/quote`, body);
  Object.assign(p, data, { __q: {
    amount_cents: normalizeCents(data.quote?.amount_cents ?? 0),
    currency: (data.quote?.currency || 'cad').toLowerCase(),
    priceId: data.quote?.priceId || '',
    notes: data.quote?.notes || '',
  }});
}

async function createStripePrice(p) {
  const cents = normalizeCents(p.__q.amount_cents);
  if (cents <= 0) return alert('Enter a positive amount (in cents)');

  const body = {
    amount_cents: cents,
    currency: (p.__q.currency || 'cad').toLowerCase(),
    // If you don't set STRIPE_CUSTOM_PROJECT_PRODUCT_ID on the server, pass productId here:
    // productId: import.meta.env.VITE_STRIPE_CUSTOM_PROJECT_PRODUCT_ID || undefined,
    nickname: `${p.name} • ${new Date().toISOString().slice(0,10)}`
  };
  const { data } = await api.post(`/api/projects/${p._id}/quote/stripe-price`, body);
  Object.assign(p, data, { __q: {
    amount_cents: normalizeCents(data.quote?.amount_cents ?? 0),
    currency: (data.quote?.currency || 'cad').toLowerCase(),
    priceId: data.quote?.priceId || '',
    notes: data.quote?.notes || '',
  }});
}

async function unquote(p) {
  if (!confirm('Remove quote?')) return;
  const { data } = await api.delete(`/api/projects/${p._id}/quote`);
  Object.assign(p, data, { __q: {
    amount_cents: normalizeCents(data.quote?.amount_cents ?? 0),
    currency: (data.quote?.currency || 'cad').toLowerCase(),
    priceId: data.quote?.priceId || '',
    notes: data.quote?.notes || '',
  }});
}

onMounted(load);
</script>

<style scoped>
.toolbar { display:flex; gap:8px; align-items:center; margin-bottom:12px; }
.list { display:grid; gap:12px; }
.item { border:1px solid var(--border); border-radius:12px; padding:14px; background:#fff; }
.title { margin:0; }
.meta { font-size:12px; color:var(--muted); display:flex; gap:8px; }
.grid-quote { display:grid; grid-template-columns: repeat(4, minmax(140px, 1fr)); gap:12px; margin-top:8px; }
@media (max-width: 960px) { .grid-quote { grid-template-columns: 1fr 1fr; } }
</style>
