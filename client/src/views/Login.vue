<template>
  <div class="container">
    <h1>Login</h1>
    <a :href="api('/api/auth/google')" class="btn">Continue with Google</a>
    <a :href="api('/api/auth/facebook')" class="btn">Continue with Facebook</a>
  </div>
</template>

<script setup>
const BASE = (import.meta.env.VITE_API_URL ?? '').trim(); // '' allowed

function api(path) {
  const base = BASE.replace(/\/+$/,'');       // strip trailing slashes
  const p = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${p}` : p;            // same-origin when base == ''
}
</script>
