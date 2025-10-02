<template>
<section>
<h1 class="h1">Projects</h1>
<p class="muted">Kick off a scoped project and pay securely via Stripe.</p>


<div class="grid">
<article v-for="p in products" :key="p.id" class="card">
<header class="card__head">
<h3>{{ p.name }}</h3>
<small class="muted">{{ p.subtitle }}</small>
</header>
<div class="card__body">
<ul class="features">
<li v-for="f in p.features" :key="f">{{ f }}</li>
</ul>
</div>
<footer class="card__foot">
<div class="price">{{ p.price_display }}</div>
<button class="btn btn--primary" @click="checkout(p)">Start</button>
<router-link class="btn btn--ghost" :to="{ name: 'project-detail', params: { id: p.id } }">Details</router-link>
</footer>
</article>
</div>
</section>
</template>


<script setup>
import api from '../api/index.js';
import { ref, onMounted } from 'vue';


const products = ref([]);


onMounted(async () => {
const { data } = await api.get('/api/billing/products');
products.value = data;
});


async function checkout(p) {
const { data } = await api.post('/api/billing/create-checkout-session', {
priceId: p.default_price_id,
projectTemplateId: p.id
});
// redirect to Stripe Checkout URL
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