// client/src/stores/auth.js
import { defineStore } from 'pinia';
import api from '../api/index.js';

export const useAuth = defineStore('auth', {
  state: () => ({ token: localStorage.getItem('token') || '', me: null, loading: false, ready: false }),
  getters: {
    isAuthed: (s) => !!s.token,
    isAdmin:  (s) => !!(s.me?.siteOwner || (s.me?.role || '').toString().toLowerCase() === 'admin'),
  },
  actions: {
    setToken(t){ this.token = t || ''; t ? localStorage.setItem('token', t) : localStorage.removeItem('token'); api.setToken(this.token); },
    async ensureInit(){ if (!this.ready) await this.bootstrap(); },
    async bootstrap(){
      if (this.token) api.setToken(this.token);
      this.loading = true;
      try { this.me = this.token ? await this.fetchMeWithFallback() : null; }
      catch(e){ const st = e?.response?.status; if (st === 401 || st === 403){ this.setToken(''); this.me = null; } }
      finally { this.loading = false; this.ready = true; }
    },
    async fetchMeWithFallback(){
      const paths = ['/api/auth/me', '/api/me', '/api/me/protected']; // <— added 3rd fallback
      let err;
      for (const p of paths){
        try { const { data } = await api.get(p); return data; }
        catch(e){ const st = e?.response?.status; if (st === 401 || st === 403) throw e; err = e; }
      }
      throw err || new Error('Could not load current user');
    },
    async refreshMe(){ if (!this.token){ this.me = null; return null; } this.me = await this.fetchMeWithFallback(); return this.me; },
    async login(payload){ const { data } = await api.post('/api/auth/login', payload); this.setToken(data.token); await this.bootstrap(); },
    logout(){ try { api.post('/api/auth/logout'); } catch {} this.setToken(''); this.me = null; },
  },
});


