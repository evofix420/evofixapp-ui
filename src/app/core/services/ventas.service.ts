import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class VentasService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/ventas`;

  emitirTicket(payload: any) {
    return this.http.post<any>(this.apiUrl, payload);
  }

  obtenerPorId(id: number) {
    return this.http.get<any>(`${this.apiUrl}/${id}`);
  }

  consultarPorQR(codigo: string) {
    return this.http.post<any>(`${this.apiUrl}/consultar-qr`, { codigo });
  }

  consultarPublico(codigo: string) {
    return this.http.post<any>(`${this.apiUrl}/publico/consultar`, { codigo });
  }

  // --- Series de comprobantes ---
  listarSeries() {
    return this.http.get<any>(`${this.apiUrl}/series`);
  }

  crearSerie(payload: { tipo_comprobante: string; serie: string; correlativo_actual: number; activo: boolean }) {
    return this.http.post<any>(`${this.apiUrl}/series`, payload);
  }

  actualizarSerie(id: number, payload: { serie?: string; correlativo_actual?: number; activo?: boolean }) {
    return this.http.put<any>(`${this.apiUrl}/series/${id}`, payload);
  }

  inicializarSeriesDefecto() {
    return this.http.post<any>(`${this.apiUrl}/series/inicializar`, {});
  }

  obtenerEstadisticas() {
    return this.http.get<any>(`${this.apiUrl}/estadisticas`);
  }

  obtenerHistorialVentas(filtros: {
    fecha_inicio?: string;
    fecha_fin?: string;
    metodo_pago?: string;
    tipo_comprobante?: string;
    q?: string;
  }) {
    let params = new HttpParams();
    if (filtros.fecha_inicio) params = params.set('fecha_inicio', filtros.fecha_inicio);
    if (filtros.fecha_fin) params = params.set('fecha_fin', filtros.fecha_fin);
    if (filtros.metodo_pago) params = params.set('metodo_pago', filtros.metodo_pago);
    if (filtros.tipo_comprobante) params = params.set('tipo_comprobante', filtros.tipo_comprobante);
    if (filtros.q?.trim()) params = params.set('q', filtros.q.trim());

    return this.http.get<any>(`${this.apiUrl}/historial`, { params });
  }
}