<template>
  <section>
    <div class="row" style="justify-content: space-between; align-items: center; margin-bottom: 8px;">
      <div>
        <h1 class="h1">Projects</h1>
        <p class="muted">Your projects — drafts, in progress, and completed.</p>
      </div>
      <router-link class="btn btn--primary" :to="{ name: 'project-create' }">New Project</router-link>
    </div>

    <div v-if="!loading && !projects.length" class="card">
      <p class="muted">No projects yet. Start one to get a quote.</p>
      <router-link class="btn" :to="{ name: 'project-create' }">Create project</router-link>
    </div>

    <div class="list" v-else>
      <article v-for="p in projects" :key="p._id" class="item">
        <div class="item__main">
          <div class="row" style="justify-content: space-between;">
            <h3 class="title">
              <router-link :to="{ name:'project-detail', params:{ id:p._id } }">{{ p.name }}</router-link>
            </h3>
            <span class="status pill">{{ statusLabel(p.status) }}</span>
          </div>
          <p class="muted">{{ p.description }}</p>
          <div class="meta">
            <span>Created {{ dateStr(p.createdAt) }}</span>
            <span v-if="p.quote">• Quoted {{ money(p.quote.amount_cents, p.quote.currency) }}</span>
          </div>
        </div>
        <div class="actions">
          <router-link class="btn" :to="{ name:'project-detail', params:{ id:p._id } }">View</router-link>
          <button v-if="p.quote?.priceId && canPay(p.status)" class="btn btn--primary" @click="pay(p)">
            Pay {{ money(p.quote.amount_cents, p.quote.currency) }}
          </button>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import api from '../api/index.js';

const loading = ref(false);
const projects = ref([]);

onMounted(load);

async function load(){
  loading.value = true;
  try {
    const { data } = await api.get('/api/projects'); // list MY projects
    projects.value = Array.isArray(data) ? data : [];
  } finally {
    loading.value = false;
  }
}

function canPay(status){ return status==='quoted' || status==='pending_payment'; }
function dateStr(d){ const dt = d? new Date(d) : new Date(); return dt.toLocaleDateString(); }
function money(cents,cur='usd'){ if(cents==null) return '—'; return `${(cents/100).toFixed(2)} ${String(cur).toUpperCase()}`; }
function statusLabel(s){ const m={draft:'Draft',pending_quote:'Awaiting Quote',quoted:'Quoted',pending_payment:'Awaiting Payment',active:'Active',completed:'Completed',canceled:'Canceled'}; return m[s]||s; }

async function pay(p){
  const { data } = await api.post('/api/billing/create-checkout-session', {
    priceId: p.quote.priceId,
    projectTemplateId: p.templateId || '',
    projectId: p._id,
    successPath: '/checkout/success',
    cancelPath: '/projects',
  });
  window.location.href = data.url;
}
</script>


<style scoped>
.h1 { font-size: 28px; margin: 6px 0 4px; }
.muted { color: #6b7280; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
.card { background: #fff; border: 1px solid #eee; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.card__head h3 { margin: 0; }
.features { margin: 0; padding-left: 18px; }
.card__foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.price { font-weight: 600; }
.btn { border-radius: 10px; padding: 8px 12px; border: 1px solid #e5e7eb; }
.btn--primary { background: #111827; color: #fff; }
.btn--ghost { background: transparent; }
</style>