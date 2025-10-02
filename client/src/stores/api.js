import { defineStore } from 'pinia';
import api from '../api/index.js';


export const useAuth = defineStore('auth', {
state: () => ({ token: localStorage.getItem('token') || '', me: null }),
actions: {
async bootstrap() {
if (!this.token) return;
try { this.me = (await api.get('/api/me')).data; } catch { this.logout(); }
},
setToken(t) {
this.token = t || '';
if (t) localStorage.setItem('token', t); else localStorage.removeItem('token');
api.setToken(this.token);
},
async login(payload) {
const { data } = await api.post('/api/auth/login', payload);
this.setToken(data.token);
await this.bootstrap();
},
logout() {
this.setToken('');
this.me = null;
}
}
});