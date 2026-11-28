import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'R.M.P — Accesso',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/login/login.component').then((module) => module.LoginComponent),
  },
  {
    path: '',
    title: 'R.M.P — Archivio fotografico',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/dam/dam.component').then((module) => module.DamComponent),
  },
  { path: '**', redirectTo: '' },
];
