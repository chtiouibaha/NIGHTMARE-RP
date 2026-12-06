import { Routes } from '@angular/router';
import { Home } from './features/home/home';
import { PortalPage } from './features/portal/portal-page';
import { authenticatedRouteGuard, staffRouteGuard } from './core/auth/staff-route.guard';
import { Players } from './features/players/players';
import { applicationsGuard } from './core/auth/applications.guard';
import { playersGuard } from './core/auth/players.guard';
import { bansGuard } from './core/auth/bans.guard';
import { newsGuard } from './core/auth/news.guard';
import { dashboardGuard } from './core/auth/dashboard.guard';
import { auditGuard } from './core/auth/audit.guard';
import { shopGuard } from './core/auth/shop.guard';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'concept', component: PortalPage, data: { page: 'concept' } },
  { path: 'rules', component: PortalPage, data: { page: 'rules' } },
  { path: 'activities', component: PortalPage, data: { page: 'activities' } },
  { path: 'news', component: PortalPage, data: { page: 'news' } },
  { path: 'news/:slug', component: PortalPage, data: { page: 'news-detail' } },
  { path: 'login', component: PortalPage, data: { page: 'login' } },
  { path: 'whitelist', component: PortalPage, data: { page: 'whitelist' } },
  { path: 'shop', component: PortalPage, data: { page: 'shop' } },
  { path: 'shop/product/:slug', component: PortalPage, data: { page: 'product' } },
  { path: 'cart', component: PortalPage, data: { page: 'cart' } },
  { path: 'checkout', component: PortalPage, data: { page: 'checkout' } },
  { path: 'payment', component: PortalPage, canActivate: [authenticatedRouteGuard], data: { page: 'payment' } },
  { path: 'hub', component: PortalPage, data: { page: 'hub' } },
  { path: 'portal/settings', component: PortalPage, canActivate: [authenticatedRouteGuard], data: { page: 'settings' } },
  { path: 'portal/notifications', component: PortalPage, canActivate: [authenticatedRouteGuard], data: { page: 'notifications' } },
  { path: 'tickets', component: PortalPage, canActivate: [authenticatedRouteGuard], data: { page: 'tickets', ticketMode: 'player' } },
  { path: 'admin', component: PortalPage, canActivate: [dashboardGuard], data: { page: 'admin' } },
  { path: 'admin/applications', component: PortalPage, canActivate: [applicationsGuard], data: { page: 'applications' } },
  { path: 'admin/players', component: PortalPage, canActivate: [playersGuard], data: { page: 'players' } },
  { path: 'admin/bans', component: PortalPage, canActivate: [bansGuard], data: { page: 'bans' } },
  { path: 'admin/roles', component: PortalPage, canActivate: [staffRouteGuard], data: { page: 'roles' } },
  { path: 'admin/shop', component: PortalPage, canActivate: [shopGuard], data: { page: 'shop-admin' } },
  { path: 'admin/vehicles', component: PortalPage, canActivate: [staffRouteGuard], data: { page: 'vehicles' } },
  { path: 'admin/businesses', component: PortalPage, canActivate: [staffRouteGuard], data: { page: 'businesses' } },
  { path: 'admin/houses', component: PortalPage, canActivate: [staffRouteGuard], data: { page: 'houses' } },
  { path: 'admin/orders', component: PortalPage, canActivate: [staffRouteGuard], data: { page: 'orders' } },
  { path: 'admin/announcements', component: PortalPage, canActivate: [newsGuard], data: { page: 'announcements' } },
  { path: 'admin/audit', component: PortalPage, canActivate: [auditGuard], data: { page: 'audit' } },
  { path: 'admin/tickets', component: PortalPage, canActivate: [staffRouteGuard], data: { page: 'tickets', ticketMode: 'staff' } },
  { path: 'admin/fivem', component: PortalPage, canActivate: [staffRouteGuard], data: { page: 'fivem' } },
  { path: 'admin/analytics', component: PortalPage, canActivate: [staffRouteGuard], data: { page: 'analytics' } },
  { path: 'admin/integrations', component: PortalPage, canActivate: [staffRouteGuard], data: { page: 'integrations' } },
  { path: 'staff/players', component: Players },
  { path: '**', redirectTo: '' }
];
