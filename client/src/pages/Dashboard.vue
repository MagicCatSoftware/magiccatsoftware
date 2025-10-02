<!-- client/src/pages/Dashboard.vue -->
<script setup>
import { ref, computed, onMounted } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import api from '../api/index.js';
import { useAuth } from '../stores/auth.js';

const router = useRouter();
const auth = useAuth();

const loading = ref(true);
const loadingProjects = ref(false);
const loadingInvoices = ref(false);
const loadingProducts = ref(false);
const error = ref('');

const projects = ref([]);
const invoices = ref([]);
const products = ref([]);

const me = computed(() => auth.me);
const isAdmin = computed(() => !!(auth.me?.siteOwner || (auth.me?.role || '').toLowerCase() === 'admin'));
const firstName = computed(() => (me.value?.name || me.value?.email || 'there').split(' ')[0]);

const projectCounts = computed(() => {
  const c = { draft:0, pending_quote:0, quoted:0, pending_payment:0, active:0, completed:0, canceled:0 };
  for (const p of projects.value) c[p.status] = (c[p.status] || 0) + 1;
  return c;
});

const awaitingPayment = computed(() =>
  projects.value.filter(p => p.status === 'quoted' || p.status === 'pending_payment')
);

const awaitingQuote = computed(() =>
  projects.value.filter(p => p.status === 'pending_quote')
);

const recentProjects = computed(() =>
  [...projects.value].sort((a,b)=> new Date(b.createdAt)-new Date(a.createdAt)).slice(0,5)
);

const invoicesPaidCents = computed(() =>
  invoices.value.reduce((sum, inv) => sum + (inv.amount_paid || 0), 0)
);
const invoiceCurrency = computed(() =>
  (invoices.value[0]?.currency || 'cad').toUpperCase()
);

function fmtMoney(cents, cur = invoiceCurrency.value) {
  if (cents == null) return '—';
  return `${(cents/100).toFixed(2)} ${String(cur || 'CAD').toUpperCase()}`;
}
function fmtDate(d){ try { return new Date(d).toLocaleDateString(); } catch { return '—'; } }

async function openPortal(){
  try {
    const { data } = await api.post('/api/billing/portal');
    if (data?.url) window.location.href = data.url;
    else alert('Could not open customer portal.');
  } catch (e) {
    alert(e?.response?.data?.error || 'Failed to open portal.');
  }
}

async function bootstrap() {
  loading.value = true; error.value = '';
  try {
    if (typeof auth.ensureInit === 'function') await auth.ensureInit();

    // parallel loads
    loadingProjects.value = true;
    const pP = api.get('/api/projects').then(r => projects.value = r.data).finally(()=> loadingProjects.value = false);

    loadingInvoices.value = true;
    const iP = api.get('/api/billing/invoices').then(r => invoices.value = r.data).finally(()=> loadingInvoices.value = false);

    loadingProducts.value = true;
    const prP = api.get('/api/billing/products').then(r => {
      // show top 3 packages
      products.value = (r.data || []).slice(0,3);
    }).finally(()=> loadingProducts.value = false);

    await Promise.all([pP, iP, prP]);
  } catch (e) {
    error.value = e?.response?.data?.error || 'Failed to load dashboard';
  } finally {
    loading.value = false;
  }
}

onMounted(bootstrap);
</script>

<template>
  <section class="dash">
    <!-- Hero -->
    <header class="hero">
      <div class="hero__bg" />
      <div class="hero__inner container">
        <div class="hero__text">
          <h1 class="hero__title">Welcome back, {{ firstName }} 👋</h1>
          <p class="hero__subtitle">
            Manage projects, payments, and profile — all in one place.
          </p>
          <div class="hero__actions">
            <RouterLink class="btn btn--primary" :to="{ name:'project-create' }">Start a new project</RouterLink>
            <button class="btn" @click="openPortal">Open billing portal</button>
          </div>
        </div>

        <div class="hero__stats">
          <div class="stat">
            <div class="stat__label">Active</div>
            <div class="stat__value">{{ projectCounts.active }}</div>
          </div>
          <div class="stat">
            <div class="stat__label">Awaiting Quote</div>
            <div class="stat__value">{{ projectCounts.pending_quote }}</div>
          </div>
          <div class="stat">
            <div class="stat__label">Needs Payment</div>
            <div class="stat__value">{{ awaitingPayment.length }}</div>
          </div>
          <div class="stat">
            <div class="stat__label">Paid to date</div>
            <div class="stat__value">{{ fmtMoney(invoicesPaidCents) }}</div>
          </div>
        </div>
      </div>
    </header>

    <div class="container stack">
      <div v-if="error" class="card"><p class="error">{{ error }}</p></div>

      <!-- Quick actions / Next steps -->
      <div class="grid grid--2">
        <div class="card">
          <div class="card__head">
            <h2 class="h2">Next steps</h2>
          </div>
          <div v-if="loadingProjects" class="muted">Loading projects…</div>
          <template v-else>
            <div v-if="awaitingPayment.length">
              <p class="muted">These are ready to pay:</p>
              <ul class="list">
                <li v-for="p in awaitingPayment" :key="p._id" class="list__item">
                  <span class="badge badge--warn">Pay</span>
                  <RouterLink :to="{ name:'project-detail', params:{ id: p._id } }">
                    {{ p.name }}
                  </RouterLink>
                </li>
              </ul>
            </div>
            <div v-else-if="awaitingQuote.length">
              <p class="muted">We’re preparing a quote for:</p>
              <ul class="list">
                <li v-for="p in awaitingQuote" :key="p._id" class="list__item">
                  <span class="badge">Quote</span>
                  <RouterLink :to="{ name:'project-detail', params:{ id: p._id } }">
                    {{ p.name }}
                  </RouterLink>
                </li>
              </ul>
            </div>
            <div v-else>
              <p class="muted">No pending items. Want to kick off something new?</p>
              <RouterLink class="btn btn--primary" :to="{ name:'project-create' }">Create a project</RouterLink>
            </div>
          </template>
        </div>

        <!-- Suggested packages -->
        <div class="card">
          <div class="card__head">
            <h2 class="h2">Packages</h2>
          </div>
          <div v-if="loadingProducts" class="muted">Loading…</div>
          <div v-else-if="!products.length" class="muted">No packaged projects — you can still start a custom project.</div>
          <div class="pkg" v-else>
            <article v-for="p in products" :key="p.id" class="pkg__item">
              <div class="pkg__main">
                <h3 class="pkg__title">{{ p.name }}</h3>
                <p class="pkg__sub">{{ p.subtitle }}</p>
              </div>
              <div class="pkg__right">
                <div class="pkg__price">{{ p.price_display }}</div>
                <RouterLink class="btn btn--ghost" :to="{ name:'project-create', query: { templateId: p.id, name: p.name } }">Choose</RouterLink>
              </div>
            </article>
          </div>
        </div>
      </div>

      <!-- Recent Projects -->
      <div class="card">
        <div class="card__head">
          <h2 class="h2">Recent projects</h2>
          <RouterLink class="link" :to="{ name:'projects' }">View all</RouterLink>
        </div>
        <div v-if="loadingProjects" class="muted">Loading…</div>
        <div v-else-if="!projects.length" class="muted">No projects yet.</div>
        <div class="tablewrap" v-else>
          <table class="table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Status</th>
                <th>Created</th>
                <th class="num">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in recentProjects" :key="p._id">
                <td>
                  <RouterLink :to="{ name:'project-detail', params:{ id: p._id } }">
                    {{ p.name }}
                  </RouterLink>
                </td>
                <td><span class="pill" :class="'pill--'+p.status">{{ p.status.replace('_',' ') }}</span></td>
                <td>{{ fmtDate(p.createdAt) }}</td>
                <td class="num">
                  <RouterLink class="btn btn--ghost" :to="{ name:'project-detail', params:{ id: p._id } }">Open</RouterLink>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Recent invoices -->
      <div class="card">
        <div class="card__head">
          <h2 class="h2">Recent invoices</h2>
          <button class="link" @click="openPortal">Open billing portal</button>
        </div>
        <div v-if="loadingInvoices" class="muted">Loading…</div>
        <div v-else-if="!invoices.length" class="muted">No invoices yet.</div>
        <ul class="list" v-else>
          <li v-for="inv in invoices.slice(0,6)" :key="inv.id" class="list__item inv">
            <span class="pill" :class="{'pill--ok': inv.status==='paid', 'pill--warn': inv.status!=='paid'}">{{ inv.status }}</span>
            <span class="mono">{{ inv.number || inv.id }}</span>
            <span class="muted">•</span>
            <span>{{ fmtDate(inv.created*1000) }}</span>
            <span class="muted">•</span>
            <strong>{{ inv.price_display }}</strong>
            <a v-if="inv.hosted_invoice_url" :href="inv.hosted_invoice_url" target="_blank" rel="noopener" class="btn btn--ghost">View</a>
          </li>
        </ul>
      </div>

      <!-- Admin quick links -->
      <div v-if="isAdmin" class="grid grid--3">
        <RouterLink class="card quick" :to="{ name:'admin-projects' }">
          <div class="quick__icon">🛠️</div>
          <div class="quick__text">
            <h3>Admin • Projects</h3>
            <p>Quote and manage all client projects.</p>
          </div>
        </RouterLink>
        <RouterLink class="card quick" :to="{ name:'admin-blog' }">
          <div class="quick__icon">✍️</div>
          <div class="quick__text">
            <h3>Admin • Blog</h3>
            <p>Publish posts to the site.</p>
          </div>
        </RouterLink>
        <RouterLink class="card quick" :to="{ name:'admin-users' }">
          <div class="quick__icon">👥</div>
          <div class="quick__text">
            <h3>Admin • Users</h3>
            <p>View and manage user accounts.</p>
          </div>
        </RouterLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* --- Layout shells --- */
.dash { display:flex; flex-direction:column; gap:16px; }
.stack { display:flex; flex-direction:column; gap:16px; }

/* --- Hero --- */
.hero { position:relative; overflow:hidden; border-radius:18px; margin:-8px 0 8px; }
.hero__bg {
  position:absolute; inset:0;
  background: radial-gradient(1200px 400px at -10% -50%, #a78bfa33 30%, transparent 60%),
              radial-gradient(900px 500px at 120% -20%, #60a5fa33 20%, transparent 60%),
              linear-gradient(135deg, #0f172a, #111827 60%);
}
.hero__inner { position:relative; display:grid; gap:16px; grid-template-columns: 1.4fr 1fr; padding:28px 20px; color:#e5e7eb; }
.hero__title{ margin:0 0 6px; font-size:28px; color:#fff; }
.hero__subtitle{ margin:0 0 12px; color:#cbd5e1; }
.hero__actions{ display:flex; gap:8px; flex-wrap:wrap; }

.hero__stats { display:grid; gap:10px; grid-template-columns: repeat(4, minmax(120px,1fr)); align-self:center; }
.stat{ background:#ffffff10; backdrop-filter: blur(4px); border:1px solid #ffffff22; border-radius:12px; padding:12px; }
.stat__label{ font-size:12px; color:#cbd5e1; }
.stat__value{ font-size:18px; font-weight:700; color:#fff; }

/* --- Cards, grid, table --- */
.card{ background:#fff; border:1px solid #e5e7eb; border-radius:14px; padding:14px; }
.card__head{ display:flex; align-items:center; justify-content:space-between; margin-bottom:8px; }
.h2{ font-size:18px; margin:0; }

.grid{ display:grid; gap:16px; }
.grid--2{ grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
.grid--3{ grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }

.tablewrap{ overflow:auto; }
.table{ width:100%; border-collapse: collapse; }
.table th, .table td { padding:10px 8px; border-bottom:1px solid #f1f5f9; text-align:left; }
.table .num{ text-align:right; }

/* --- Lists / pills / badges --- */
.list{ list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:8px; }
.list__item{ display:flex; align-items:center; gap:8px; }

.pill{ display:inline-block; font-size:12px; padding:4px 8px; border-radius:999px; background:#e5e7eb; color:#111827; text-transform:capitalize; }
.pill--ok{ background:#dcfce7; color:#166534; }
.pill--warn{ background:#fef3c7; color:#92400e; }

.badge{ font-size:11px; padding:3px 8px; border-radius:999px; background:#e5e7eb; color:#111827; }
.badge--warn{ background:#fee2e2; color:#991b1b; }

.muted{ color:#6b7280; }
.error{ color:#b91c1c; }
.link{ color:#2563eb; text-decoration:none; }
.link:hover{ text-decoration:underline; }

.btn{ border-radius:10px; padding:8px 12px; border:1px solid #e5e7eb; background:#f9fafb; color:#111827; cursor:pointer; }
.btn:hover{ background:#f3f4f6; }
.btn--primary{ background:#111827; color:#fff; border-color:#111827; }
.btn--primary:hover{ filter:brightness(1.05); }

/* --- Packages --- */
.pkg{ display:flex; flex-direction:column; gap:10px; }
.pkg__item{ display:flex; align-items:flex-start; justify-content:space-between; gap:10px; padding:8px; border:1px solid #f1f5f9; border-radius:10px; }
.pkg__title{ margin:0 0 4px; font-weight:600; }
.pkg__sub{ margin:0; color:#6b7280; }
.pkg__price{ font-weight:700; text-align:right; }

/* --- Quick admin links --- */
.quick{ display:flex; align-items:center; gap:12px; text-decoration:none; color:inherit; }
.quick:hover{ background:#fafafa; }
.quick__icon{ font-size:22px; width:40px; height:40px; display:grid; place-items:center; background:#f3f4f6; border-radius:10px; }
.quick__text h3{ margin:0 0 4px; font-size:16px; }
.quick__text p{ margin:0; color:#6b7280; }

/* --- Responsive tweaks --- */
@media (max-width: 920px){
  .hero__inner{ grid-template-columns: 1fr; }
  .hero__stats{ grid-template-columns: repeat(2, minmax(120px,1fr)); }
}
</style>
