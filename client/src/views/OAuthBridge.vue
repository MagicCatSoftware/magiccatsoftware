<!-- client/src/views/OAuthBridge.vue -->
<template>
  <div class="container"><p>Signing you in…</p></div>
</template>

<script setup>
import { onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useAuth } from '../stores/auth.js';

const router = useRouter();
const route = useRoute();
const auth = useAuth();

onMounted(async () => {
  const token = route.query.token;
  if (token) {
    auth.setToken(String(token));
    await auth.bootstrap(); // hydrate me
    const next = route.query.next || '/dashboard';
    router.replace(String(next));
  } else {
    router.replace({ name: 'login' });
  }
});
</script>