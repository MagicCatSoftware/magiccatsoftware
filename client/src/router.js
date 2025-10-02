import { createRouter, createWebHistory } from 'vue-router';
import { useAuth } from '../stores/auth.js';


// --- Public pages (eager or lazy)
import Home from '../pages/Home.vue';
import About from '../pages/About.vue';
import Services from '../pages/Services.vue';
import Portfolio from '../pages/Portfolio.vue';
import Blog from '../pages/Blog.vue';
import Contact from '../pages/Contact.vue';
import NotFound from '../pages/NotFound.vue';
import Post from '../pages/Post.vue';
import Login from '../views/Login.vue';
import OAuthBridge from '../views/OAuthBridge.vue';


// --- New user/billing pages (lazy)
const Dashboard = () => import('../pages/Dashboard.vue');
const Projects = () => import('../pages/Projects.vue');
const ProjectDetail = () => import('../pages/ProjectDetail.vue');
const Profile = () => import('../pages/Profile.vue');
const Billing = () => import('../pages/Billing.vue');
const Ledger = () => import('../pages/Ledger.vue');
const CheckoutSuccess = () => import('../pages/CheckoutSuccess.vue');
const CheckoutCancel = () => import('../pages/CheckoutCancel.vue');


const routes = [
{ path: '/', component: Home, name: 'home' },
{ path: '/about', component: About, name: 'about' },
{ path: '/services', component: Services, name: 'services' },
{ path: '/portfolio', component: Portfolio, name: 'portfolio' },
{ path: '/blog', component: Blog, name: 'blog' },
{ path: '/blog/:slug', component: Post, name: 'post' },
{ path: '/contact', component: Contact, name: 'contact' },


{ path: '/login', component: Login, name: 'login', meta: { guestOnly: true } },
{ path: '/oauth', component: OAuthBridge, name: 'oauth' },


// --- Authenticated area
{ path: '/dashboard', component: Dashboard, name: 'dashboard', meta: { requiresAuth: true } },
{ path: '/projects', component: Projects, name: 'projects', meta: { requiresAuth: true } },
{ path: '/projects/:id', component: ProjectDetail, name: 'project-detail', meta: { requiresAuth: true } },
{ path: '/profile', component: Profile, name: 'profile', meta: { requiresAuth: true } },
{ path: '/billing', component: Billing, name: 'billing', meta: { requiresAuth: true } },
{ path: '/ledger', component: Ledger, name: 'ledger', meta: { requiresAuth: true, adminOnly: true } },


// Stripe result routes
{ path: '/checkout/success', component: CheckoutSuccess, name: 'checkout-success' },
{ path: '/checkout/cancel', component: CheckoutCancel, name: 'checkout-cancel' },


{ path: '/:pathMatch(.*)*', name: 'NotFound', component: NotFound }
];


const router = createRouter({ history: createWebHistory(), routes });


router.beforeEach((to, _from, next) => {
const auth = useAuth();
const isAuthed = !!auth.token;


if (to.meta?.requiresAuth && !isAuthed) {
return next({ name: 'login', query: { next: to.fullPath } });
}
if (to.meta?.guestOnly && isAuthed) {
return next({ name: 'dashboard' });
}
next();
});


export default router;