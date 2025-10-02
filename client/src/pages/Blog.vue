<!-- client/src/pages/Blog.vue -->
<script setup>
import { ref, onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import api from '../api/index.js';

const loading = ref(false);
const error = ref('');
const posts = ref([]);

const page = ref(1);
const limit = ref(10);
const total = ref(null); // stays null for public array responses

function fmtDate(d) {
  try { return new Date(d).toLocaleDateString(); } catch { return '—'; }
}
function excerpt(p) {
  if (p.summary) return p.summary;
  const text = String(p.content || '').replace(/<[^>]+>/g, '');
  return text.length > 180 ? text.slice(0, 180) + '…' : text;
}

async function load(initial = false) {
  if (initial) { page.value = 1; posts.value = []; total.value = null; }
  loading.value = true; error.value = '';

  try {
    // Public endpoint returns published posts (array). Admin can request {rows,total} with all=1.
    const { data } = await api.get('/api/posts', {
      params: { page: page.value, limit: limit.value }
    });

    // Accept both shapes
    const list = Array.isArray(data) ? data : (Array.isArray(data?.rows) ? data.rows : []);
    posts.value = page.value === 1 ? list : posts.value.concat(list);
    if (!Array.isArray(data)) total.value = data.total ?? null;
  } catch (e) {
    error.value = e?.response?.data?.error || 'Failed to load posts';
  } finally {
    loading.value = false;
  }
}

function canLoadMore() {
  if (total.value == null) return true; // unknown total: allow load more until server stops sending
  return posts.value.length < total.value;
}
function loadMore() {
  if (loading.value) return;
  page.value += 1;
  load(false);
}

onMounted(() => load(true));
</script>

<template>
  <section class="stack">
    <div>
      <h1 class="h1">Blog</h1>
      <p class="muted">Thoughts on building lovable software.</p>
    </div>

    <div v-if="error" class="card"><p class="error">{{ error }}</p></div>

    <div v-if="loading && !posts.length" class="card">
      <p class="muted">Loading…</p>
    </div>

    <div v-else-if="!posts.length" class="card">
      <p class="muted">No posts yet.</p>
    </div>

    <div v-else class="grid">
      <article v-for="p in posts" :key="p._id || p.slug" class="card post">
        <header class="post__head">
          <h3 class="title">
            <RouterLink :to="{ name:'post', params:{ slug: p.slug } }">
              {{ p.title }}
            </RouterLink>
          </h3>
          <div class="meta">
            <span>{{ fmtDate(p.createdAt) }}</span>
            <span v-if="p.tags?.length">• {{ p.tags.join(', ') }}</span>
          </div>
        </header>
        <p class="excerpt">{{ excerpt(p) }}</p>
        <footer class="post__foot">
          <RouterLink class="btn btn--ghost" :to="{ name:'post', params:{ slug: p.slug } }">
            Read more
          </RouterLink>
        </footer>
      </article>
    </div>

    <div v-if="posts.length" class="row pager">
      <button class="btn" :disabled="loading || !canLoadMore()" @click="loadMore">
        {{ loading ? 'Loading…' : (canLoadMore() ? 'Load more' : 'No more posts') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.h1 { font-size: 28px; margin: 6px 0 4px; }
.muted { color: #6b7280; }
.error { color: #b91c1c; }

.stack { display: flex; flex-direction: column; gap: 12px; }

.grid {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
}

.card { background: #fff; border: 1px solid #eee; border-radius: 12px; padding: 14px; }

.post .title { margin: 0; line-height: 1.25; }
.post .title a { color: inherit; text-decoration: none; }
.post .title a:hover { text-decoration: underline; }

.meta { font-size: 12px; color: #6b7280; display: flex; gap: 8px; margin-top: 4px; }
.excerpt { margin: 8px 0 0; color: #374151; }
.post__foot { margin-top: 10px; display: flex; justify-content: flex-end; }

.btn { border-radius: 10px; padding: 8px 12px; border: 1px solid #e5e7eb; background: #f9fafb; }
.btn--ghost { background: transparent; }

.row.pager { display: flex; justify-content: center; }
</style>
