import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ClientesService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/clientes`;

  listar(buscar: string = '') {
    return this.http.get<any>(`${this.apiUrl}?buscar=${encodeURIComponent(buscar)}`);
  }

  crear(cliente: any) {
    return this.http.post<any>(this.apiUrl, cliente);
  }

  actualizar(id: number, cliente: any) {
    return this.http.put<any>(`${this.apiUrl}/${id}`, cliente);
  }

  eliminar(id: number) {
    return this.http.delete<any>(`${this.apiUrl}/${id}`);
  }
}