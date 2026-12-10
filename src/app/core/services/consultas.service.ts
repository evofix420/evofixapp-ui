import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ConsultasService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/consultas`;

  buscarDocumento(numero: string) {
    return this.http.get<any>(`${this.apiUrl}/documento/${encodeURIComponent(numero)}`);
  }
}