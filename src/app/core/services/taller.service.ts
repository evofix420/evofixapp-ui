import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class TallerService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/taller`;

  // =========================================================
  // 1. CONFIGURACIÓN DEL TALLER ACTUAL
  // =========================================================
  obtenerMiTaller() {
    return this.http.get<any>(`${this.apiUrl}/mi-taller`);
  }

  actualizarMiTaller(datos: any) {
    return this.http.put<any>(`${this.apiUrl}/mi-taller`, datos);
  }

  // =========================================================
  // 2. EQUIPO DEL TALLER (TÉCNICOS Y CAJEROS)
  // =========================================================
  listarEquipo() {
    return this.http.get<any>(`${this.apiUrl}/equipo`);
  }

  crearUsuarioEquipo(datos: any) {
    return this.http.post<any>(`${this.apiUrl}/equipo`, datos);
  }

  actualizarUsuarioEquipo(id: number, datos: any) {
    return this.http.put<any>(`${this.apiUrl}/equipo/${id}`, datos);
  }

  // =========================================================
  // 3. PANEL SUPER ADMIN (GESTIÓN MULTI-TALLER)
  // =========================================================
  listarTalleresSuperAdmin() {
    return this.http.get<any>(`${this.apiUrl}/super-admin/talleres`);
  }

  crearTallerSuperAdmin(datos: any) {
    return this.http.post<any>(`${this.apiUrl}/super-admin/talleres`, datos);
  }

  actualizarTallerSuperAdmin(id: number, datos: any) {
    return this.http.put<any>(`${this.apiUrl}/super-admin/talleres/${id}`, datos);
  }
}