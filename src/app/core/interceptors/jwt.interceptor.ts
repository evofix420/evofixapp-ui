import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.obtenerToken();

  const esRutaPublica = req.url.includes('/publico/') || req.url.includes('/auth/login');

  const requestToSend =
    token && !esRutaPublica
      ? req.clone({
          setHeaders: { Authorization: `Bearer ${token}` }
        })
      : req;

  return next(requestToSend).pipe(
    catchError((err: HttpErrorResponse) => {
      if (!esRutaPublica) {
        const msg = String(err.error?.mensaje || '').toLowerCase();
        const sesionInvalida =
          err.status === 401 ||
          (err.status === 403 && (msg.includes('token') || msg.includes('suspendido')));

        if (sesionInvalida && authService.estaAutenticado()) {
          authService.logout();
        }
      }

      return throwError(() => err);
    })
  );
};