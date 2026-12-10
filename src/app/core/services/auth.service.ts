import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private apiUrl = `${environment.apiUrl}/auth`;

  usuarioActual = signal<any>(this.obtenerUsuarioGuardado());

  login(email: string, password: string) {
    return this.http.post<any>(`${this.apiUrl}/login`, { email, password }).pipe(
      tap(res => {
        if (res.ok && res.token) {
          localStorage.setItem('taller_token', res.token);
          localStorage.setItem('taller_usuario', JSON.stringify(res.usuario));
          this.usuarioActual.set(res.usuario);
        }
      })
    );
  }

  obtenerToken(): string | null {
    return localStorage.getItem('taller_token');
  }

  estaAutenticado(): boolean {
    return !!this.obtenerToken();
  }

  logout() {
    localStorage.removeItem('taller_token');
    localStorage.removeItem('taller_usuario');
    this.usuarioActual.set(null);
    this.router.navigate(['/login']);
  }

  private obtenerUsuarioGuardado() {
    const data = localStorage.getItem('taller_usuario');
    return data ? JSON.parse(data) : null;
  }
}