<!-- client/src/pages/ProjectDetail.vue -->
<template>
  <section v-if="loading" class="card"><p class="muted">Loading…</p></section>

  <section v-else-if="error" class="card">
    <h2 class="h2" style="margin:0 0 6px;">{{ error.title }}</h2>
    <p class="muted">{{ error.message }}</p>
    <div class="row" style="justify-content:flex-end; gap:8px; margin-top:8px;">
      <router-link class="btn" :to="{ name:'projects' }">Back to Projects</router-link>
    </div>
  </section>

  <section v-else-if="project && project._id" class="stack">
    <div class="row" style="justify-content: space-between; align-items: center;">
      <div>
        <h1 class="h1">{{ project.name }}</h1>
        <p class="muted">Status: <strong>{{ statusLabel(project.status) }}</strong></p>
      </div>
      <router-link class="btn" :to="{ name:'projects' }">Back to Projects</router-link>
    </div>

    <div class="card">
      <p class="muted">{{ project.description }}</p>
      <div class="meta">
        <span>Created: {{ dateStr(project.createdAt) }}</span>
        <span v-if="project.templateId">• Template: {{ project.templateId }}</span>
      </div>
    </div>

    <div class="card" v-if="project.quote">
      <h3 class="h2" style="margin:0 0 8px;">Quote</h3>
      <p class="muted" style="margin:0 0 6px;">
        Amount:
        <strong>{{ money(project.quote.amount_cents, project.quote.currency) }}</strong>
        <span v-if="!project.quote.priceId"> • (Awaiting Stripe payment link)</span>
      </p>
      <p v-if="project.quote.notes">{{ project.quote.notes }}</p>

      <div class="row" style="justify-content:flex-end; gap:8px;">
        <button
          v-if="project.quote.priceId && canPay(project.status)"
          class="btn btn--primary"
          @click="pay()"
        >
          Pay {{ money(project.quote.amount_cents, project.quote.currency) }}
        </button>
      </div>
    </div>

    <div class="card" v-else>
      <p class="muted">No quote yet. We’ll notify you when an admin adds one.</p>
    </div>
  </section>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '../api/index.js';
import { useAuth } from '../stores/auth.js';

const route = useRoute();
const router = useRouter();
const auth = useAuth();

const loading = ref(true);
const error = ref(null);
const project = ref(null);

async function load() {
  loading.value = true;
  error.value = null;
  project.value = null;

  try {
    // ensure token is set on hard refresh before calling API
    if (typeof auth.ensureInit === 'function') await auth.ensureInit();
    else if (typeof auth.bootstrap === 'function' && !auth.ready) await auth.bootstrap();

    if (!auth.token) {
      // not logged in -> send to login with return path
      return router.replace({ name: 'login', query: { next: route.fullPath } });
    }

    const id = route.params.id;
    const { data } = await api.get(`/api/projects/${id}`);
    project.value = data;
  } catch (e) {
    const status = e?.response?.status || 0;
    if (status === 404) {
      error.value = { title: 'Project not found', message: 'This project does not exist or you do not have access.' };
    } else if (status === 401 || status === 403) {
      error.value = { title: 'Unauthorized', message: 'Please sign in to view this project.' };
    } else {
      error.value = { title: 'Error', message: 'Failed to load project details.' };
    }
  } finally {
    loading.value = false;
  }
}

onMounted(load);
watch(() => route.params.id, load);

function canPay(status) { return status === 'quoted' || status === 'pending_payment'; }
function dateStr(d){ const dt = d ? new Date(d) : new Date(); return dt.toLocaleDateString(); }
function money(cents, cur='usd'){ if(cents == null) return '—'; return `${(cents/100).toFixed(2)} ${String(cur).toUpperCase()}`; }
function statusLabel(s){
  const m = { draft:'Draft', pending_quote:'Awaiting Quote', quoted:'Quoted', pending_payment:'Awaiting Payment', active:'Active', completed:'Completed', canceled:'Canceled' };
  return m[s] || s;
}

async function pay() {
  const p = project.value;
  if (!p?.quote?.priceId) return;
  const { data } = await api.post('/api/billing/create-checkout-session', {
    priceId: p.quote.priceId,
    projectTemplateId: p.templateId || '',
    projectId: p._id,
    successPath: '/checkout/success',
    cancelPath: `/projects/${p._id}`,
  });
  window.location.href = data.url;
}
</script>

<style scoped>
.meta { font-size: 12px; color: var(--muted); display: flex; gap: 8px; }
</style>

