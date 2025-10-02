const base = import.meta.env.VITE_API_URL || 'http://localhost:4000';
let token = localStorage.getItem('token') || '';
export default {
  setToken(t){ token = t || ''; },
  async get(p){ const r = await fetch(base+p, { headers: token?{Authorization:`Bearer ${token}`}:{}}); return r.json(); },
  async post(p, body){ const r = await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)}); return r.json(); },
  async patch(p, body){ const r = await fetch(base+p,{method:'PATCH',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)}); return r.json(); },
  async del(p){ const r = await fetch(base+p,{method:'DELETE',headers: token?{Authorization:`Bearer ${token}`}:{}}); return r.json(); },
};
