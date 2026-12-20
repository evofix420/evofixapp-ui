import { Routes } from '@angular/router';
import { InicioComponent } from './features/publico/inicio/inicio';
import { LoginComponent } from './features/auth/login/login.component';
import { ConsultaQrComponent } from './features/publico/consulta-qr/consulta-qr.component';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', component: InicioComponent, pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'consulta/:codigo', component: ConsultaQrComponent },
  { path: 'ticket/:codigo', component: ConsultaQrComponent },
  {
    path: 'panel',
    canActivate: [authGuard],
    loadComponent: () => import('./features/panel/dashboard/dashboard.component').then(m => m.DashboardComponent)
  },
  { path: '**', redirectTo: '' }
];