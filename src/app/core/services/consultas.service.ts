import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export interface DatosConsultaDocumento {
  id: number | null;
  tipo_doc_codigo: '1' | '6' | '4' | string;
  numero_documento: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  razon_social: string;
  nombre_completo: string;
  telefono: string;
  telefono_secundario: string;
  email: string;
  direccion: string;
  distrito: string;
  ubigeo: string;
  tipo_cliente: string;
  notas: string;
  activo: boolean | null;
  reservado: boolean;
  estado_sunat: string;
  condicion_sunat: string;
}

export interface RespuestaConsultaDocumento {
  ok: boolean;
  origen?: 'local' | 'api';
  mensaje?: string;
  datos?: DatosConsultaDocumento;
}

@Injectable({ providedIn: 'root' })
export class ConsultasService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/consultas`;

  buscarDocumento(numero: string, forzarApi: boolean = false) {
    const numeroLimpio = (numero || '').trim().replace(/\s+/g, '');
    let params = new HttpParams();

    if (forzarApi) {
      params = params.set('forzar_api', 'true');
    }

    return this.http.get<RespuestaConsultaDocumento>(
      `${this.apiUrl}/documento/${encodeURIComponent(numeroLimpio)}`,
      { params }
    );
  }
}