<template>
<section class="stack">
<h1>Billing</h1>
<div class="card">
<header class="subhead">Payment Methods</header>
<p class="muted">Manage your cards via Stripe's customer portal.</p>
<button class="btn btn--primary" @click="openPortal">Open customer portal</button>
</div>


<div class="card">
<header class="subhead">Invoices</header>
<table class="table">
<thead>
<tr><th>Date</th><th>Description</th><th>Amount</th><th>Status</th><th></th></tr>
</thead>
<tbody>
<tr v-for="inv in invoices" :key="inv.id">
<td>{{ new Date(inv.created * 1000).toLocaleDateString() }}</td>
<td>{{ inv.description || inv.number }}</td>
<td>{{ (inv.amount_due/100).toFixed(2) }} {{ inv.currency.toUpperCase() }}</td>
<td>{{ inv.status }}</td>
<td><a :href="inv.hosted_invoice_url" target="_blank">View</a></td>
</tr>
</tbody>
</table>
</div>
</section>
</template>
<script setup>
import { ref, onMounted } from 'vue';
import api from '../api/index.js';


const invoices = ref([]);


onMounted(async () => {
const { data } = await api.get('/api/billing/invoices');
invoices.value = data;
});


async function openPortal() {
const { data } = await api.post('/api/billing/portal');
window.location.href = data.url;
}
</script>


<style scoped>
.stack { display: grid; gap: 14px; }
.card { background: #fff; border: 1px solid #eee; border-radius: 12px; padding: 16px; }
.subhead { font-weight: 600; margin-bottom: 8px; }
.muted { color: #6b7280; }
.table { width: 100%; border-collapse: collapse; }
.table th, .table td { border-bottom: 1px solid #eee; padding: 8px 6px; text-align: left; }
.btn--primary { background: #111827; color: #fff; border-radius: 10px; padding: 8px 12px; }
</style>