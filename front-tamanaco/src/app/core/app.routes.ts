import { Routes } from '@angular/router';
import { Login } from '../features/auth/pages/login/login';
import { AuthLayout } from '../shared/ui/layouts/auth-layout/auth-layout';
import { BackofficeLayout } from '../shared/ui/layouts/backoffice-layout/backoffice-layout';
import { ManagePlayers } from '../features/players/pages/manage-players/manage-players';
import { CreatePlayers } from '../features/players/pages/create-players/create-players';
import { DetailsPlayer } from '../features/players/pages/details-player/details-player';
import { ManageTournaments } from '../features/tournaments/pages/manage-tournaments/manage-tournaments';
import { authChildGuard, authGuard } from './guards/auth.guard';
import { guestGuard } from './guards/guest.guard';
import { permissionGuard } from './guards/permission.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'auth/login', pathMatch: 'full' },
  {
    path: 'auth',
    component: AuthLayout,
    children: [{ path: 'login', component: Login, canActivate: [guestGuard] }],
  },
  {
    path: 'backoffice',
    component: BackofficeLayout,
    canActivate: [authGuard],
    canActivateChild: [authChildGuard],
    children: [
      { path: '', redirectTo: 'players', pathMatch: 'full' },
      // Players routes
      {
        path: 'players',
        component: ManagePlayers,
        canActivate: [permissionGuard],
        data: { permissions: ['players:read'] },
      },
      {
        path: 'players/new',
        component: CreatePlayers,
        canActivate: [permissionGuard],
        data: { permissions: ['players:create'] },
      },
      {
        path: 'players/:id',
        component: DetailsPlayer,
        canActivate: [permissionGuard],
        data: { permissions: ['players:read'] },
      },
      {
        path: 'players/:id/edit',
        component: CreatePlayers,
        canActivate: [permissionGuard],
        data: { permissions: ['players:update'] },
      },
      // Tournaments routes
      {
        path: 'tournaments',
        component: ManageTournaments,
        canActivate: [permissionGuard],
        data: { permissions: ['tournaments:read'] },
      },
    ],
  },
];
