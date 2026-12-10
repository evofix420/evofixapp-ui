import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class TallerService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/taller`;

  obtenerMiTaller() {
    return this.http.get<any>(`${this.apiUrl}/mi-taller`);
  }

  actualizarMiTaller(datos: any) {
    return this.http.put<any>(`${this.apiUrl}/mi-taller`, datos);
  }
}