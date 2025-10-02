<template>
<section class="stack">
<h1>Profile</h1>
<form class="card form" @submit.prevent="save">
<div class="row">
<label>Full name</label>
<input v-model="model.name" class="input" placeholder="Your name" />
</div>
<div class="row">
<label>Company</label>
<input v-model="model.company" class="input" placeholder="Company" />
</div>
<div class="row">
<label>Phone</label>
<input v-model="model.phone" class="input" placeholder="+1" />
</div>
<div class="row">
<label>Timezone</label>
<input v-model="model.timezone" class="input" placeholder="America/Halifax" />
</div>
<div class="row">
<label>Bio</label>
<textarea v-model="model.bio" class="textarea" rows="4" />
</div>
<div class="actions">
<button class="btn btn--primary">Save changes</button>
</div>
</form>
</section>
</template>
<script setup>
import { reactive, onMounted } from 'vue';
import api from '../api/index.js';


const model = reactive({ name: '', company: '', phone: '', timezone: '', bio: '' });


onMounted(async () => {
const { data } = await api.get('/api/me');
Object.assign(model, data?.profile || {});
});


async function save() {
await api.patch('/api/profile', model);
alert('Saved');
}
</script>


<style scoped>
.stack { display: grid; gap: 14px; }
.form { padding: 16px; border: 1px solid #eee; border-radius: 12px; background: #fff; max-width: 640px; }
.row { display: grid; gap: 6px; margin-bottom: 10px; }
.input, .textarea { border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px; }
.btn--primary { background: #111827; color: #fff; border: 1px solid #111827; border-radius: 10px; padding: 8px 12px; }
</style>