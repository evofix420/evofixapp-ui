import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private apiUrl = `${environment.apiUrl}/auth`;

  usuarioActual = signal<any>(this.obtenerUsuarioGuardado());

  rolActual = computed(() => String(this.usuarioActual()?.rol || '').toLowerCase());
  esSuperAdmin = computed(() => this.rolActual() === 'super_admin');
  esAdmin = computed(() => ['admin', 'super_admin'].includes(this.rolActual()));
  esCajero = computed(() => this.rolActual() === 'cajero');
  esTecnico = computed(() => this.rolActual() === 'tecnico');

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

  cambiarPassword(
    password_actual: string,
    password_nueva: string,
    confirmar_password: string
  ) {
    const token = this.obtenerToken();
    const headers = new HttpHeaders(
      token ? { Authorization: `Bearer ${token}` } : {}
    );

    return this.http.put<any>(
      `${this.apiUrl}/cambiar-password`,
      { password_actual, password_nueva, confirmar_password },
      { headers }
    );
  }

  tieneRol(...roles: string[]): boolean {
    const actual = this.rolActual();
    return roles.map(r => r.toLowerCase()).includes(actual);
  }

  actualizarTallerLocal(tallerActualizado: any) {
    const actual = this.usuarioActual();
    if (!actual) return;

    const usuarioSincronizado = {
      ...actual,
      taller: {
        ...(actual.taller || {}),
        ...tallerActualizado
      }
    };

    localStorage.setItem('taller_usuario', JSON.stringify(usuarioSincronizado));
    this.usuarioActual.set(usuarioSincronizado);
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
    try {
      const data = localStorage.getItem('taller_usuario');
      return data ? JSON.parse(data) : null;
    } catch {
      localStorage.removeItem('taller_usuario');
      return null;
    }
  }
}