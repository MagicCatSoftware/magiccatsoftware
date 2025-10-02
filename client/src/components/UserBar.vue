<script setup>
import { computed, onMounted } from 'vue';
import { storeToRefs } from 'pinia';
import { useAuth } from '../stores/auth.js';
import api from '../api/index.js';

const auth = useAuth();
const { me, ready } = storeToRefs(auth);
const isAuthed = computed(() => !!auth.token);
const isAdmin = computed(() => !!(auth.me?.siteOwner || (auth.me?.role || '').toLowerCase() === 'admin'));

onMounted(async () => {
  if (typeof auth.ensureInit === 'function') {
    await auth.ensureInit();
  } else if (!ready.value && typeof auth.bootstrap === 'function') {
    await auth.bootstrap();
  }
});

const logout = () => auth.logout();

async function openPortal() {
  try {
    const { data } = await api.post('/api/billing/portal');
    if (data?.url) window.location.href = data.url;
    else alert('Could not open customer portal.');
  } catch (e) {
    alert(e?.response?.data?.error || 'Failed to open portal.');
  }
}
</script>

<template>
  <div class="userbar">
    <div class="container ub-inner">
      <div class="left">
        <RouterLink class="brand" :to="isAuthed ? { name: 'dashboard' } : { name: 'home' }">
          Magic Cat • Workspace
        </RouterLink>
      </div>

      <div class="right" v-if="!ready">
        <span class="muted">Loading…</span>
      </div>

      <div class="right" v-else-if="isAuthed">
        <RouterLink class="link" :to="{ name:'projects' }">Projects</RouterLink>
        <RouterLink class="link" :to="{ name:'billing' }">Billing</RouterLink>
        <button class="link" @click="openPortal">Portal</button>
        <RouterLink class="link" :to="{ name:'profile' }">Profile</RouterLink>

        <!-- Admin links -->
        <RouterLink v-if="isAdmin" class="link link--admin" :to="{ name:'admin-projects' }">Admin</RouterLink>
        <RouterLink v-if="isAdmin" class="link link--admin" :to="{ name:'admin-blog' }">Blog Admin</RouterLink>
        <RouterLink v-if="isAdmin" class="link link--admin" :to="{ name:'admin-users' }">Users</RouterLink> <!-- NEW -->
        <RouterLink v-if="isAdmin" class="link" :to="{ name:'ledger' }">Ledger</RouterLink>
        <div class="userchip">
          <img v-if="me?.avatarUrl" :src="me.avatarUrl" class="avatar" alt="" />
          <span class="uname">{{ me?.name || me?.email || 'You' }}</span>
          <span v-if="isAdmin" class="role">admin</span>
        </div>

        <button class="btn" @click="logout">Logout</button>
      </div>

      <div class="right" v-else>
        <RouterLink class="btn" :to="{ name:'login' }">Login</RouterLink>
      </div>
    </div>
  </div>
</template>



<style scoped>
.userbar {
  position: sticky;
  top: 0;
  z-index: 50;
  background: #0b0f19;
  color: #fff;
  border-bottom: 1px solid rgba(255,255,255,0.08);
}
.ub-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  gap: 10px;
}
.left { display: flex; align-items: center; gap: 10px; }
.right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }

.brand {
  color: #fff;
  text-decoration: none;
  font-weight: 600;
  letter-spacing: .2px;
}
.link {
  color: #cfd5e1;
  background: transparent;
  border: none;
  padding: 6px 8px;
  border-radius: 8px;
  text-decoration: none;
  cursor: pointer;
}
.link:hover { color: #fff; background: rgba(255,255,255,0.08); }
.link--admin { color: #fcd34d; }
.link--admin:hover { background: rgba(252, 211, 77, 0.15); }

.userchip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(255,255,255,0.06);
}
.avatar {
  width: 22px; height: 22px; border-radius: 999px; object-fit: cover;
  border: 1px solid rgba(255,255,255,0.2);
}
.uname { font-size: 12px; color: #e5e7eb; }
.role {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: .4px;
  background: rgba(252, 211, 77, 0.15);
  color: #fcd34d;
  padding: 2px 6px;
  border-radius: 999px;
}

.btn {
  background: #ffffff;
  color: #0b0f19;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 6px 10px;
  font-weight: 600;
}
.btn:hover { filter: brightness(0.95); }

@media (max-width: 640px) {
  .uname { display: none; }
  .role { display: none; }
}
</style>

