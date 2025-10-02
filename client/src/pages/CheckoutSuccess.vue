<script setup>
import { onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '../api/index.js';

const route = useRoute();
const router = useRouter();

onMounted(async () => {
  const sid = route.query.session_id;
  const projectId = route.query.project;
  if (sid) {
    try {
      await api.get(`/api/billing/sessions/${sid}`);
    } catch (e) {
      // optional: show a toast
      console.warn('Session verify failed', e?.response?.data || e);
    }
  }
  // Optionally take user back to the project
  if (projectId) {
    router.replace({ name: 'project-detail', params: { id: projectId } });
  }
});
</script>

<template>
  <section class="card">
    <h1>Thanks! Payment received.</h1>
    <p>We’re finalizing your project now…</p>
  </section>
</template>