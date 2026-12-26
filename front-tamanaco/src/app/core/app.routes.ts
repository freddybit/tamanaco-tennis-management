import { Routes } from '@angular/router';
import { Login } from '../features/auth/pages/login/login';
import { AuthLayout } from '../shared/ui/layouts/auth-layout/auth-layout';
import { BackofficeLayout } from '../shared/ui/layouts/backoffice-layout/backoffice-layout';
import { ManagePlayers } from '../features/players/pages/manage-players/manage-players';
import { CreatePlayers } from '../features/players/pages/create-players/create-players';
import { DetailsPlayer } from '../features/players/pages/details-player/details-player';
import { ManageTournaments } from '../features/tournaments/pages/manage-tournaments/manage-tournaments';
import { TournamentWorkspace } from '../features/tournaments/pages/tournament-workspace/tournament-workspace';
import { ManageFinances } from '../features/finances/pages/manage-finances/manage-finances';
import { AccountDetails } from '../features/finances/pages/account-details/account-details';
import { ManageProducts } from '../features/finances/pages/manage-products/manage-products';
import { CreateProduct } from '../features/finances/pages/create-product/create-product';
import { ManagePayments } from '../features/finances/pages/manage-payments/manage-payments';
import { ManageCharges } from '../features/finances/pages/manage-charges/manage-charges';
import { PlayerSelfProfile } from '../features/finances/pages/player-self-profile/player-self-profile';
import { authChildGuard, authGuard } from './guards/auth.guard';
import { guestGuard } from './guards/guest.guard';
import { permissionGuard } from './guards/permission.guard';
import { playerSelfGuard } from './guards/player-self.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'auth/login', pathMatch: 'full' },
  {
    path: 'auth',
    component: AuthLayout,
    children: [{ path: 'login', component: Login, canActivate: [guestGuard] }],
  },
  {
    path: 'my-profile',
    component: PlayerSelfProfile,
    canActivate: [playerSelfGuard],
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
      {
        path: 'tournaments/:id',
        component: TournamentWorkspace,
        canActivate: [permissionGuard],
        data: { permissions: ['tournaments:read'] },
      },
      // Finances routes
      {
        path: 'finances',
        component: ManageFinances,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:read'] },
      },
      {
        path: 'finances/accounts/:accountKey',
        component: AccountDetails,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:read'] },
      },
      {
        path: 'finances/products',
        component: ManageProducts,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:read'] },
      },
      {
        path: 'finances/products/new',
        component: CreateProduct,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:create'] },
      },
      {
        path: 'finances/products/:id/edit',
        component: CreateProduct,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:update'] },
      },
      {
        path: 'finances/charges',
        component: ManageCharges,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:read'] },
      },
      {
        path: 'finances/payments',
        component: ManagePayments,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:read'] },
      },
    ],
  },
];
