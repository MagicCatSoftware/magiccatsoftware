// client/src/main.js
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router/index.js';

import './assets/global.css'; // <-- add this line

const app = createApp(App);
app.use(createPinia());
app.use(router);

import { useAuth } from './stores/auth.js';
const auth = useAuth();
if (typeof auth.bootstrap === 'function') auth.bootstrap();

app.mount('#app');