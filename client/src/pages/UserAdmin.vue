<script setup>
import { ref, reactive, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useAuth } from '../stores/auth.js';
import api from '../api/index.js';

const auth = useAuth();
const router = useRouter();

const loading = ref(false);
const rows = ref([]);
const total = ref(0);
const page = ref(1);
const limit = ref(20);

const filter = reactive({
  q: '',
  role: 'all',      // all | user | admin
  banned: 'all',    // all | yes | no
});

const ROLE_OPTIONS = ['user', 'admin'];

function dateStr(d) { try { return new Date(d).toLocaleString(); } catch { return '—'; } }
function yesNo(v){ return v ? 'Yes' : 'No'; }

function shapeRow(u) {
  return {
    ...u,
    __edit: false,
    __buf: {
      name: u.name || '',
      email: u.email || '',
      role: (u.role || 'user'),
      banned: !!u.banned,
      note: u.note || '',
    }
  };
}

async function load() {
  loading.value = true;
  try {
    await auth.ensureInit?.();
    const isAdmin = !!(auth.me?.siteOwner || (auth.me?.role || '').toLowerCase() === 'admin');
    if (!isAdmin) return router.replace({ name: 'dashboard' });

    const params = {
      q:        filter.q || undefined,
      role:     filter.role !== 'all' ? filter.role : undefined,
      banned:   filter.banned === 'all' ? undefined : (filter.banned === 'yes' ? '1' : '0'),
      page:     page.value,
      limit:    limit.value,
    };

    // Expecting a server route like: GET /api/admin/users
    const { data } = await api.get('/api/admin/users', { params });
    // Accept either {rows,total} or an array
    const list = Array.isArray(data?.rows) ? data.rows : (Array.isArray(data) ? data : []);
    rows.value = list.map(shapeRow);
    total.value = Number.isFinite(data?.total) ? data.total : list.length;
  } catch (e) {
    alert(e?.response?.data?.error || 'Failed to load users');
  } finally {
    loading.value = false;
  }
}

function next() { if (page.value * limit.value < total.value) { page.value++; load(); } }
function prev() { if (page.value > 1) { page.value--; load(); } }

function startEdit(u){ u.__edit = true; }
function cancelEdit(u){
  u.__edit = false;
  u.__buf = {
    name: u.name || '',
    email: u.email || '',
    role: (u.role || 'user'),
    banned: !!u.banned,
    note: u.note || '',
  };
}

async function saveUser(u){
  const body = {
    name: u.__buf.name,
    // email edits disabled by default for safety — uncomment if you support it server-side:
    // email: u.__buf.email,
    role: u.__buf.role,
    banned: !!u.__buf.banned,
    note: u.__buf.note,
  };
  try {
    const { data } = await api.patch(`/api/admin/users/${u._id}`, body);
    Object.assign(u, data);
    u.__edit = false;
    u.__buf = {
      name: u.name || '',
      email: u.email || '',
      role: (u.role || 'user'),
      banned: !!u.banned,
      note: u.note || '',
    };
  } catch (e) {
    alert(e?.response?.data?.error || 'Failed to save user');
  }
}

async function toggleBan(u){
  try {
    const endpoint = u.banned ? `/api/admin/users/${u._id}/unban`
                              : `/api/admin/users/${u._id}/ban`;
    const { data } = await api.post(endpoint);
    Object.assign(u, data);
    u.__buf.banned = !!data.banned;
  } catch (e) {
    alert(e?.response?.data?.error || 'Failed to update ban state');
  }
}

async function deleteUser(u){
  if (u.siteOwner) return alert('This is the site owner and cannot be deleted.');
  if (!confirm(`Delete ${u.email}? This cannot be undone.`)) return;
  try {
    await api.delete(`/api/admin/users/${u._id}`);
    rows.value = rows.value.filter(r => r._id !== u._id);
    total.value = Math.max(0, total.value - 1);
  } catch (e) {
    alert(e?.response?.data?.error || 'Failed to delete user');
  }
}

onMounted(load);
</script>

<template>
  <section class="stack">
    <div class="row" style="justify-content: space-between; align-items: center;">
      <div>
        <h1 class="h1">Admin · Users</h1>
        <p class="muted">
          Inspect and manage user accounts. Changes apply immediately.
        </p>
      </div>
    </div>

    <!-- Filters -->
    <div class="toolbar card">
      <input class="input" v-model.trim="filter.q" placeholder="Search name or email…" @keyup.enter="load" />
      <select class="select" v-model="filter.role" @change="load" title="Role">
        <option value="all">Role: All</option>
        <option v-for="r in ROLE_OPTIONS" :key="r" :value="r">{{ r }}</option>
      </select>
      <select class="select" v-model="filter.banned" @change="load" title="Banned">
        <option value="all">Banned: All</option>
        <option value="no">Banned: No</option>
        <option value="yes">Banned: Yes</option>
      </select>
      <button class="btn" @click="load">Apply</button>
    </div>

    <div v-if="loading" class="card"><p class="muted">Loading…</p></div>
    <div v-else-if="!rows.length" class="card"><p class="muted">No users found.</p></div>

    <div v-else class="stack">
      <article v-for="u in rows" :key="u._id" class="card usercard">
        <div class="row top">
          <div class="left">
            <img v-if="u.avatarUrl" :src="u.avatarUrl" class="avatar" alt="" />
            <div>
              <div class="name">
                <span>{{ u.name || '—' }}</span>
                <span v-if="u.siteOwner" class="badge badge--owner">owner</span>
                <span v-else-if="(u.role || '').toLowerCase()==='admin'" class="badge badge--admin">admin</span>
                <span v-if="u.banned" class="badge badge--banned">banned</span>
              </div>
              <div class="email">{{ u.email }}</div>
              <div class="meta">
                <span>Created: {{ dateStr(u.createdAt) }}</span>
                <span v-if="u.provider">• via {{ u.provider }}</span>
                <span v-if="u.stripeCustomerId">• Stripe: {{ u.stripeCustomerId }}</span>
              </div>
            </div>
          </div>

          <div class="right">
            <button v-if="!u.__edit" class="btn" @click="startEdit(u)">Edit</button>
            <button v-else class="btn" @click="cancelEdit(u)">Cancel</button>
            <button class="btn" @click="toggleBan(u)">{{ u.banned ? 'Unban' : 'Ban' }}</button>
            <button class="btn btn--ghost" :disabled="u.siteOwner" @click="deleteUser(u)">Delete</button>
          </div>
        </div>

        <div v-if="u.__edit" class="editgrid">
          <div class="field">
            <label class="label">Name</label>
            <input class="input" v-model="u.__buf.name" />
          </div>
          <div class="field">
            <label class="label">Email</label>
            <input class="input" v-model="u.__buf.email" disabled title="Email editing disabled in UI" />
          </div>
          <div class="field">
            <label class="label">Role</label>
            <select class="select" v-model="u.__buf.role" :disabled="u.siteOwner">
              <option v-for="r in ROLE_OPTIONS" :key="r" :value="r">{{ r }}</option>
            </select>
          </div>
          <div class="field">
            <label class="label">Banned</label>
            <select class="select" v-model="u.__buf.banned">
              <option :value="false">No</option>
              <option :value="true">Yes</option>
            </select>
          </div>
          <div class="field field--wide">
            <label class="label">Note</label>
            <input class="input" v-model="u.__buf.note" placeholder="Admin note…" />
          </div>
          <div class="actions">
            <button class="btn btn--primary" @click="saveUser(u)">Save</button>
          </div>
        </div>
      </article>

      <div class="row pager">
        <div class="muted">Total: {{ total }}</div>
        <div class="row" style="gap:8px;">
          <button class="btn" :disabled="page<=1" @click="prev">Prev</button>
          <button class="btn" :disabled="page*limit>=total" @click="next">Next</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.h1 { font-size: 28px; margin: 6px 0 4px; }
.muted { color: #6b7280; }
.card { background:#fff; border:1px solid #eee; border-radius:12px; padding:14px; }
.stack { display:flex; flex-direction:column; gap:12px; }
.toolbar { display:flex; gap:8px; align-items:center; }
.row { display:flex; align-items:center; gap:8px; }
.input, .select, .textarea {
  border:1px solid #e5e7eb; border-radius:10px; padding:8px 10px; font:inherit; width:100%;
}
.btn { border-radius:10px; padding:8px 12px; border:1px solid #e5e7eb; background:#f9fafb; }
.btn--primary { background:#111827; color:#fff; border-color:#111827; }
.btn--ghost { background:transparent; }
.usercard .top { justify-content:space-between; align-items: center; }
.usercard .left { display:flex; gap:10px; align-items: center; }
.avatar { width:40px; height:40px; border-radius:50%; object-fit:cover; border:1px solid #e5e7eb; }
.name { font-weight:600; display:flex; align-items:center; gap:6px; }
.email { font-size: 13px; color:#374151; }
.meta { font-size:12px; color:#6b7280; display:flex; gap:8px; }
.badge {
  font-size:11px; padding:2px 6px; border-radius:9999px; border:1px solid #e5e7eb; background:#f9fafb;
  text-transform: lowercase;
}
.badge--admin { border-color:#111827; }
.badge--owner { border-color:#10b981; }
.badge--banned { border-color:#ef4444; color:#ef4444; }
.editgrid {
  display:grid; gap:12px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); margin-top:10px;
}
.field { display:flex; flex-direction:column; gap:6px; }
.field--wide { grid-column: 1 / -1; }
.label { font-size:12px; color:#6b7280; }
.actions { display:flex; justify-content:flex-end; grid-column: 1 / -1; }
.pager { justify-content: space-between; }
</style>
