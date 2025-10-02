<template>
  <div class="app-shell">
    <UserBar />
    <NavBar />

    <!-- Centered + padded RouterView area -->
    <main class="app-main">
      <RouterView />
    </main>

    <AppFooter />
  </div>
</template>

<script setup>
import { RouterView } from 'vue-router';
import UserBar from './components/UserBar.vue';
import NavBar from './components/NavBar.vue';
import AppFooter from './components/SiteFooter.vue';
</script>
