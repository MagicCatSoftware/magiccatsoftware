<!-- client/src/pages/AdminBlog.vue -->
<script setup>
import { ref, reactive, onMounted } from 'vue';
import { useRouter, RouterLink } from 'vue-router';
import { useAuth } from '../stores/auth.js';
import api from '../api/index.js';

const auth = useAuth();
const router = useRouter();

const loading = ref(false);
const rows = ref([]);
const filter = reactive({ q: '', status: 'all' }); // status: all | published | draft
const creating = ref(false);

const form = reactive({
  title: '',
  slug: '',
  summary: '',
  content: '',
  tagsText: '',
  published: false,
});

function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}
function onTitleChange() {
  if (!form.slug) form.slug = slugify(form.title);
}
function statusLabel(p) {
  return p.published ? 'Published' : 'Draft';
}
function dateStr(d) { try { return new Date(d).toLocaleDateString(); } catch { return '—'; } }

async function load() {
  loading.value = true;
  try {
    // Guard: admin only
    await auth.ensureInit?.();
    if (auth.me?.role !== 'admin') return router.replace({ name: 'dashboard' });

    const params = {
      q: filter.q || undefined,
      all: 1, // ask server for all (drafts + published)
      status: filter.status !== 'all' ? filter.status : undefined,
      limit: 100,
    };
    const { data } = await api.get('/api/posts', { params });
    // Allow inline editing state
    rows.value = (Array.isArray(data.rows) ? data.rows : Array.isArray(data) ? data : []).map(p => ({
      ...p,
      __edit: false,
      __buf: {
        title: p.title || '',
        slug: p.slug || '',
        summary: p.summary || '',
        content: p.content || '',
        tagsText: Array.isArray(p.tags) ? p.tags.join(', ') : (p.tags || '').toString(),
      },
    }));
  } finally {
    loading.value = false;
  }
}

async function createPost() {
  if (!form.title.trim()) return alert('Please enter a title');
  if (!form.slug.trim()) form.slug = slugify(form.title);
  creating.value = true;
  try {
    const payload = {
      title: form.title.trim(),
      slug: form.slug.trim(),
      summary: form.summary.trim(),
      content: form.content,
      tags: form.tagsText.split(',').map(s => s.trim()).filter(Boolean),
      published: !!form.published,
    };
    const { data } = await api.post('/api/posts', payload);
    // Push new row to top
    rows.value.unshift({
      ...data,
      __edit: false,
      __buf: {
        title: data.title || '',
        slug: data.slug || '',
        summary: data.summary || '',
        content: data.content || '',
        tagsText: Array.isArray(data.tags) ? data.tags.join(', ') : (data.tags || '').toString(),
      },
    });
    // Reset form
    form.title = '';
    form.slug = '';
    form.summary = '';
    form.content = '';
    form.tagsText = '';
    form.published = false;
  } catch (e) {
    alert(e?.response?.data?.error || 'Failed to create post');
  } finally {
    creating.value = false;
  }
}

function startEdit(p) { p.__edit = true; }
function cancelEdit(p) { p.__edit = false; }

async function saveEdit(p) {
  const body = {
    title: p.__buf.title.trim(),
    slug: p.__buf.slug.trim() || slugify(p.__buf.title),
    summary: p.__buf.summary.trim(),
    content: p.__buf.content,
    tags: p.__buf.tagsText.split(',').map(s => s.trim()).filter(Boolean),
  };
  try {
    const { data } = await api.patch(`/api/posts/${p._id}`, body);
    Object.assign(p, data, {
      __edit: false,
      __buf: {
        title: data.title || '',
        slug: data.slug || '',
        summary: data.summary || '',
        content: data.content || '',
        tagsText: Array.isArray(data.tags) ? data.tags.join(', ') : (data.tags || '').toString(),
      },
    });
  } catch (e) {
    alert(e?.response?.data?.error || 'Failed to save post');
  }
}

async function togglePublished(p) {
  try {
    const { data } = await api.patch(`/api/posts/${p._id}`, { published: !p.published });
    Object.assign(p, data, {
      __buf: {
        title: data.title || '',
        slug: data.slug || '',
        summary: data.summary || '',
        content: data.content || '',
        tagsText: Array.isArray(data.tags) ? data.tags.join(', ') : (data.tags || '').toString(),
      },
    });
  } catch (e) {
    alert(e?.response?.data?.error || 'Failed to update publish state');
  }
}

async function removePost(p) {
  if (!confirm(`Delete "${p.title}"? This cannot be undone.`)) return;
  try {
    await api.delete(`/api/posts/${p._id}`);
    rows.value = rows.value.filter(r => r._id !== p._id);
  } catch (e) {
    alert(e?.response?.data?.error || 'Failed to delete post');
  }
}

onMounted(load);
</script>

<template>
  <section class="stack">
    <div class="row" style="justify-content: space-between; align-items: center;">
      <div>
        <h1 class="h1">Admin · Blog</h1>
        <p class="muted">Create, edit, and publish posts. Published posts appear on <RouterLink class="link" :to="{ name: 'blog' }">Blog</RouterLink>.</p>
      </div>
    </div>

    <!-- Create new post -->
    <div class="card">
      <h3 class="h2" style="margin:0 0 8px;">New Post</h3>
      <div class="grid grid-2">
        <div class="field">
          <label class="label">Title</label>
          <input class="input" v-model="form.title" @input="onTitleChange" placeholder="Post title" />
        </div>
        <div class="field">
          <label class="label">Slug</label>
          <input class="input" v-model="form.slug" placeholder="auto-generated-from-title" />
        </div>
      </div>
      <div class="field">
        <label class="label">Summary</label>
        <input class="input" v-model="form.summary" placeholder="One-liner or excerpt…" />
      </div>
      <div class="field">
        <label class="label">Content (Markdown or HTML)</label>
        <textarea class="textarea" rows="8" v-model="form.content" placeholder="Write your post…"></textarea>
      </div>
      <div class="grid grid-2">
        <div class="field">
          <label class="label">Tags (comma-separated)</label>
          <input class="input" v-model="form.tagsText" placeholder="vue, stripe, devlog" />
        </div>
        <div class="field" style="align-self:center;">
          <label class="checkbox">
            <input type="checkbox" v-model="form.published" />
            <span>Publish immediately</span>
          </label>
        </div>
      </div>
      <div class="row" style="justify-content:flex-end; gap:8px;">
        <button class="btn" :disabled="creating" @click="createPost">Save Post</button>
      </div>
    </div>

    <!-- Filters -->
    <div class="toolbar">
      <select class="select" v-model="filter.status" @change="load">
        <option value="all">All</option>
        <option value="published">Published</option>
        <option value="draft">Draft</option>
      </select>
      <input class="input" v-model.trim="filter.q" placeholder="Search title/summary…" @keyup.enter="load" />
      <button class="btn" @click="load">Apply</button>
    </div>

    <!-- List -->
    <div v-if="loading" class="card"><p class="muted">Loading…</p></div>
    <div v-else-if="!rows.length" class="card"><p class="muted">No posts yet.</p></div>

    <div v-else class="list stack">
      <article v-for="p in rows" :key="p._id" class="item card">
        <div class="row" style="justify-content: space-between; align-items:center;">
          <div>
            <h3 class="title">{{ p.title }}</h3>
            <div class="meta">
              <span>{{ statusLabel(p) }}</span>
              <span>• {{ dateStr(p.createdAt) }}</span>
              <span v-if="p.slug">• <RouterLink class="link" :to="{ name:'post', params:{ slug: p.slug } }">View</RouterLink></span>
            </div>
          </div>
          <div class="row" style="gap:8px;">
            <button class="btn" @click="togglePublished(p)">{{ p.published ? 'Unpublish' : 'Publish' }}</button>
            <button v-if="!p.__edit" class="btn" @click="startEdit(p)">Edit</button>
            <button v-else class="btn" @click="cancelEdit(p)">Cancel</button>
            <button class="btn btn--ghost" @click="removePost(p)">Delete</button>
          </div>
        </div>

        <div v-if="p.__edit" class="stack" style="margin-top:8px;">
          <div class="grid grid-2">
            <div class="field">
              <label class="label">Title</label>
              <input class="input" v-model="p.__buf.title" />
            </div>
            <div class="field">
              <label class="label">Slug</label>
              <input class="input" v-model="p.__buf.slug" />
            </div>
          </div>
          <div class="field">
            <label class="label">Summary</label>
            <input class="input" v-model="p.__buf.summary" />
          </div>
          <div class="field">
            <label class="label">Content</label>
            <textarea class="textarea" rows="6" v-model="p.__buf.content"></textarea>
          </div>
          <div class="field">
            <label class="label">Tags (comma-separated)</label>
            <input class="input" v-model="p.__buf.tagsText" />
          </div>
          <div class="row" style="justify-content:flex-end; gap:8px;">
            <button class="btn btn--primary" @click="saveEdit(p)">Save Changes</button>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.h1 { font-size: 28px; margin: 6px 0 4px; }
.h2 { font-size: 18px; }
.muted { color: #6b7280; }
.link { color: #2563eb; text-decoration: underline; }
.card { background:#fff; border:1px solid #eee; border-radius:12px; padding:14px; }
.stack { display:flex; flex-direction:column; gap:12px; }
.row { display:flex; gap:8px; }
.toolbar { display:flex; gap:8px; align-items:center; }
.grid { display:grid; gap:12px; }
.grid-2 { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.field { display:flex; flex-direction:column; gap:6px; }
.label { font-size:12px; color:#6b7280; }
.input, .select, .textarea {
  border:1px solid #e5e7eb; border-radius:10px; padding:8px 10px; font:inherit; width:100%;
}
.textarea { resize:vertical; }
.btn { border-radius:10px; padding:8px 12px; border:1px solid #e5e7eb; background:#f9fafb; }
.btn--primary { background:#111827; color:#fff; border-color:#111827; }
.btn--ghost { background:transparent; }
.title { margin:0; }
.meta { font-size:12px; color:#6b7280; display:flex; gap:8px; }
</style>
