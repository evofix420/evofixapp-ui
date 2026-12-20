import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

function tokenExpirado(token: string): boolean {
  try {
    const payloadBase64 = token.split('.')[1];
    if (!payloadBase64) return true;

    const base64Normalizado = payloadBase64.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64Normalizado));

    if (!payload.exp) return false;
    return Date.now() >= payload.exp * 1000;
  } catch {
    return true;
  }
}

export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const token = authService.obtenerToken();
  const usuario = authService.usuarioActual();

  if (!token || !usuario || tokenExpirado(token)) {
    authService.logout();
    return false;
  }

  return true;
};

export const roleGuard = (...rolesPermitidos: string[]): CanActivateFn => {
  return () => {
    const authService = inject(AuthService);
    const router = inject(Router);

    const token = authService.obtenerToken();
    if (!token || tokenExpirado(token)) {
      authService.logout();
      return false;
    }

    if (authService.tieneRol(...rolesPermitidos)) {
      return true;
    }

    return router.createUrlTree(['/panel']);
  };
};