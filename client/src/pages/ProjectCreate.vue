<!-- client/src/pages/ProjectCreate.vue -->
<template>
  <section class="stack">
    <h1 class="h1">Create a Project</h1>

    <form class="card" @submit.prevent="submit">
      <div class="field">
        <label class="label">Project name</label>
        <input v-model="form.name" class="input" placeholder="e.g., Magic Cat website revamp" required />
      </div>

      <div class="field">
        <label class="label">Description / scope</label>
        <textarea v-model="form.description" class="textarea" rows="5" placeholder="Brief scope, goals, deliverables"></textarea>
      </div>

      <div class="field">
        <label class="label">Optional template ID</label>
        <input v-model="form.templateId" class="input" placeholder="If this maps to a Stripe product id" />
      </div>

      <div class="row" style="justify-content: flex-end; gap: 8px;">
        <router-link class="btn" :to="{ name: 'projects' }">Cancel</router-link>
        <button class="btn btn--primary">Create Project</button>
      </div>
    </form>

    <div v-if="createdId" class="card">
      <p>✅ Project created.</p>
      <router-link class="btn btn--primary" :to="{ name: 'project-detail', params: { id: createdId } }">Go to project</router-link>
    </div>
  </section>
</template>

<script setup>
import { reactive, ref } from 'vue';
import api from '../api/index.js';

const form = reactive({ name: '', description: '', templateId: '' });
const createdId = ref('');

async function submit() {
  const { data } = await api.post('/api/projects', form);
  createdId.value = data._id;
}
</script>
