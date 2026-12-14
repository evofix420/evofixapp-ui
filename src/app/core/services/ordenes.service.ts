import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class OrdenesService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/ordenes`;

  // Consulta pública (sin JWT) para cuando el cliente escanea su QR
  consultarPorTrackingPublico(codigoTracking: string) {
    return this.http.get<any>(`${this.apiUrl}/publico/${encodeURIComponent(codigoTracking)}`);
  }

  // Crear orden con FormData (datos + fotos de cámara)
  crearOrden(formData: FormData) {
    return this.http.post<any>(this.apiUrl, formData);
  }

  listarOrdenes(buscar: string = '', estado: string = '') {
    const q = encodeURIComponent(buscar);
    const est = encodeURIComponent(estado);
    return this.http.get<any>(`${this.apiUrl}?buscar=${q}&estado=${est}`);
  }

  buscarPorTracking(codigoTracking: string) {
    return this.listarOrdenes(codigoTracking.trim(), '');
  }

  actualizarEstado(id: number, formData: FormData) {
    return this.http.put<any>(`${this.apiUrl}/${id}/estado`, formData);
  }

  eliminarOrden(id: number) {
    return this.http.delete<any>(`${this.apiUrl}/${id}`);
  }
}