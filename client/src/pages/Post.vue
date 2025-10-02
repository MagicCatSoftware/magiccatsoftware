<!-- client/src/pages/Post.vue -->
<script setup>
import { ref, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import api from '../api/index.js';

const route = useRoute();
const loading = ref(false);
const error = ref('');
const post = ref(null);

async function load() {
  loading.value = true; error.value = ''; post.value = null;
  try {
    const slug = route.params.slug;
    const { data } = await api.get(`/api/posts/${slug}`);
    post.value = data;
  } catch (e) {
    if (e?.response?.status === 404) {
      error.value = 'Post not found.';
    } else {
      error.value = e?.response?.data?.error || 'Failed to load post';
    }
  } finally {
    loading.value = false;
  }
}

onMounted(load);
watch(() => route.params.slug, load);
</script>

<template>
  <section class="stack">
    <div v-if="loading" class="card"><p class="muted">Loading…</p></div>
    <div v-else-if="error" class="card"><p class="error">{{ error }}</p></div>

    <article v-else-if="post" class="card">
      <h1 class="h1">{{ post.title }}</h1>
      <p class="muted">{{ new Date(post.createdAt).toLocaleDateString() }}</p>
      <div class="content" v-html="post.content"></div>
    </article>

    <div v-else class="card"><p class="muted">No content.</p></div>
  </section>
</template>