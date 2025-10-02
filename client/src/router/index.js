// client/src/router/index.js
import { createRouter, createWebHistory } from 'vue-router';
import { useAuth } from '../stores/auth.js';

// --- Public (eager)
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

// --- User (lazy)
const Dashboard = () => import('../pages/Dashboard.vue');
const Projects = () => import('../pages/Projects.vue');
const ProjectCreate = () => import('../pages/ProjectCreate.vue');
const ProjectDetail = () => import('../pages/ProjectDetail.vue');
const Profile = () => import('../pages/Profile.vue');
const Billing = () => import('../pages/Billing.vue');
const Ledger = () => import('../pages/Ledger.vue');
const CheckoutSuccess = () => import('../pages/CheckoutSuccess.vue');
const CheckoutCancel = () => import('../pages/CheckoutCancel.vue');

// --- Admin (lazy)
const AdminProjects = () => import('../pages/AdminProjects.vue');
const AdminBlog = () => import('../pages/AdminBlog.vue');
const AdminUsers = () => import('../pages/UserAdmin.vue');

const routes = [
  // Public
  { path: '/', component: Home, name: 'home', meta: { public: true } },
  { path: '/about', component: About, name: 'about', meta: { public: true } },
  { path: '/services', component: Services, name: 'services', meta: { public: true } },
  { path: '/portfolio', component: Portfolio, name: 'portfolio', meta: { public: true } },

  // Make both blog routes explicitly public
  { path: '/blog', component: Blog, name: 'blog', meta: { public: true } },
  { path: '/blog/:slug', component: Post, name: 'post', props: true, meta: { public: true } },

  { path: '/contact', component: Contact, name: 'contact', meta: { public: true } },

  { path: '/login', component: Login, name: 'login', meta: { guestOnly: true, public: true } },
  { path: '/oauth', component: OAuthBridge, name: 'oauth', meta: { public: true } },

  // Authenticated user area
  { path: '/dashboard', component: Dashboard, name: 'dashboard', meta: { requiresAuth: true } },
  { path: '/projects', component: Projects, name: 'projects', meta: { requiresAuth: true } },
  { path: '/projects/new', component: ProjectCreate, name: 'project-create', meta: { requiresAuth: true } },
  { path: '/projects/:id', component: ProjectDetail, name: 'project-detail', meta: { requiresAuth: true } },
  { path: '/profile', component: Profile, name: 'profile', meta: { requiresAuth: true } },
  { path: '/billing', component: Billing, name: 'billing', meta: { requiresAuth: true } },
  { path: '/ledger', component: Ledger, name: 'ledger', meta: { requiresAuth: true } },

  // Admin area
  { path: '/admin', redirect: { name: 'admin-projects' } },
  { path: '/admin/projects', component: AdminProjects, name: 'admin-projects', meta: { requiresAuth: true, adminOnly: true } },
  { path: '/admin/blog', component: AdminBlog, name: 'admin-blog', meta: { requiresAuth: true, adminOnly: true } },
  { path: '/admin/users', component: AdminUsers, name: 'admin-users', meta: { requiresAuth: true, adminOnly: true } },

  // Stripe result routes (public)
  { path: '/checkout/success', component: CheckoutSuccess, name: 'checkout-success', meta: { public: true } },
  { path: '/checkout/cancel', component: CheckoutCancel, name: 'checkout-cancel', meta: { public: true } },

  { path: '/:pathMatch(.*)*', name: 'NotFound', component: NotFound, meta: { public: true } },
];

const router = createRouter({ history: createWebHistory(), routes });

router.beforeEach(async (to, _from, next) => {
  const auth = useAuth();

  // Ensure store is hydrated once
  if (typeof auth.ensureInit === 'function') {
    await auth.ensureInit();
  } else if (typeof auth.bootstrap === 'function' && !auth.ready) {
    await auth.bootstrap();
  }

  const isAuthed = !!auth.token;
  const isAdmin = !!(auth.me?.siteOwner || (auth.me?.role || '').toString().toLowerCase() === 'admin');

  // Treat routes without any flags as public; also honor meta.public
  const isPublic = to.meta?.public === true ||
    (!to.meta?.requiresAuth && !to.meta?.guestOnly && !to.meta?.adminOnly);

  if (isPublic) return next();

  if (to.meta?.requiresAuth && !isAuthed) {
    return next({ name: 'login', query: { next: to.fullPath } });
  }
  if (to.meta?.guestOnly && isAuthed) {
    return next({ name: 'dashboard' });
  }
  if (to.meta?.adminOnly && !isAdmin) {
    return next({ name: 'dashboard' });
  }

  next();
});

export default router;


