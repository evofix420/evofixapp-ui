import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export type TipoDocCodigo = '1' | '6' | '4';
export type TipoCliente = 'final' | 'tecnico' | 'empresa' | 'frecuente';

export interface Cliente {
  id: number;
  taller_id: number;
  tipo_doc_codigo: TipoDocCodigo | string;
  numero_documento: string;
  nombres: string | null;
  apellido_paterno: string | null;
  apellido_materno: string | null;
  razon_social: string | null;
  nombre_completo?: string;
  direccion: string | null;
  telefono: string | null;
  telefono_secundario: string | null;
  email: string | null;
  tipo_cliente: TipoCliente | string;
  distrito: string | null;
  ubigeo: string | null;
  notas: string | null;
  activo: boolean;
  creado_en?: string;
  actualizado_en?: string;
}

export interface ClientePayload {
  tipo_doc_codigo: TipoDocCodigo | string;
  numero_documento: string;
  nombres?: string | null;
  apellido_paterno?: string | null;
  apellido_materno?: string | null;
  razon_social?: string | null;
  direccion?: string | null;
  telefono?: string | null;
  telefono_secundario?: string | null;
  email?: string | null;
  tipo_cliente?: TipoCliente | string;
  distrito?: string | null;
  ubigeo?: string | null;
  notas?: string | null;
  activo?: boolean;
}

export interface FiltrosClientes {
  buscar?: string;
  tipo_doc?: string;
  tipo_cliente?: string;
  activo?: 'todos' | 'true' | 'false' | boolean;
  page?: number;
  limit?: number;
}

export interface RespuestaListaClientes {
  ok: boolean;
  clientes: Cliente[];
  total: number;
  page: number;
  limit: number;
  total_paginas: number;
}

export interface RespuestaCliente {
  ok: boolean;
  mensaje?: string;
  cliente: Cliente;
}

export interface RespuestaVerificarDocumento {
  ok: boolean;
  existe: boolean;
  reservado: boolean;
  mensaje?: string;
  cliente: Cliente | null;
}

export interface OrdenHistorialCliente {
  id: number;
  codigo_tracking: string;
  modelo: string | null;
  color: string | null;
  serie_imei: string | null;
  falla_reportada: string | null;
  estado: string;
  costo_total: number;
  total_pagado: number;
  saldo_pendiente: number;
  fecha_ingreso: string | null;
  fecha_prometida: string | null;
  fecha_entrega: string | null;
}

export interface ComprobanteHistorialCliente {
  id: number;
  serie_id: number;
  correlativo: number;
  orden_id: number | null;
  op_gravada: number;
  igv: number;
  descuento: number;
  total: number;
  estado: string;
  hash_qr: string | null;
  creado_en: string;
  serie: string;
  tipo_comprobante: string | null;
  numero_comprobante: string;
}

export interface ResumenHistorialCliente {
  total_ordenes: number;
  ordenes_activas: number;
  ordenes_entregadas: number;
  total_ventas: number;
  ventas_anuladas: number;
  total_facturado: number;
  total_pagado_ordenes: number;
  saldo_pendiente: number;
  ultima_actividad: string | null;
  ordenes_truncadas: boolean;
  ventas_truncadas: boolean;
}

export interface RespuestaHistorialCliente {
  ok: boolean;
  cliente: Cliente;
  resumen: ResumenHistorialCliente;
  ordenes: OrdenHistorialCliente[];
  comprobantes: ComprobanteHistorialCliente[];
}

export interface RespuestaMensajeCliente {
  ok: boolean;
  mensaje: string;
}

@Injectable({ providedIn: 'root' })
export class ClientesService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/clientes`;

  listar(filtros: string | FiltrosClientes = '') {
    let params = new HttpParams();

    if (typeof filtros === 'string') {
      const termino = filtros.trim();
      if (termino) {
        params = params.set('buscar', termino);
      }
    } else if (filtros) {
      const termino = (filtros.buscar || '').trim();
      if (termino) params = params.set('buscar', termino);

      const tipoDoc = (filtros.tipo_doc || '').trim();
      if (tipoDoc) params = params.set('tipo_doc', tipoDoc);

      const tipoCliente = (filtros.tipo_cliente || '').trim().toLowerCase();
      if (tipoCliente) params = params.set('tipo_cliente', tipoCliente);

      if (filtros.activo === true || filtros.activo === 'true') {
        params = params.set('activo', 'true');
      } else if (filtros.activo === false || filtros.activo === 'false') {
        params = params.set('activo', 'false');
      }

      if (filtros.page && filtros.page > 0) {
        params = params.set('page', String(Math.floor(filtros.page)));
      }
      if (filtros.limit && filtros.limit > 0) {
        params = params.set('limit', String(Math.floor(filtros.limit)));
      }
    }

    return this.http.get<RespuestaListaClientes>(this.apiUrl, { params });
  }

  verificarDocumento(numero: string, tipoDoc?: string, excluirId?: number | null) {
    let params = new HttpParams().set('numero', (numero || '').trim());

    if (tipoDoc && tipoDoc.trim()) {
      params = params.set('tipo_doc', tipoDoc.trim());
    }
    if (excluirId && excluirId > 0) {
      params = params.set('excluir_id', String(excluirId));
    }

    return this.http.get<RespuestaVerificarDocumento>(
      `${this.apiUrl}/verificar-documento`,
      { params }
    );
  }

  obtenerPorId(id: number) {
    return this.http.get<RespuestaCliente>(`${this.apiUrl}/${id}`);
  }

  obtenerHistorial(id: number) {
    return this.http.get<RespuestaHistorialCliente>(`${this.apiUrl}/${id}/historial`);
  }

  crear(cliente: ClientePayload) {
    return this.http.post<RespuestaCliente>(this.apiUrl, cliente);
  }

  actualizar(id: number, cliente: ClientePayload) {
    return this.http.put<RespuestaCliente>(`${this.apiUrl}/${id}`, cliente);
  }

  cambiarEstado(id: number, activo: boolean) {
    return this.http.patch<RespuestaCliente>(`${this.apiUrl}/${id}/estado`, { activo });
  }

  eliminar(id: number) {
    return this.http.delete<RespuestaMensajeCliente>(`${this.apiUrl}/${id}`);
  }
}