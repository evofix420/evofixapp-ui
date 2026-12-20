import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ProductosService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/productos`;

  obtenerCatalogos() {
    return this.http.get<any>(`${this.apiUrl}/catalogos`);
  }

  crearCategoria(nombre: string) {
    return this.http.post<any>(`${this.apiUrl}/categorias`, { nombre });
  }

  crearMarca(nombre: string) {
    return this.http.post<any>(`${this.apiUrl}/marcas`, { nombre });
  }

  listar(buscar: string = '') {
    return this.http.get<any>(`${this.apiUrl}?buscar=${encodeURIComponent(buscar)}`);
  }

  buscarPorBarras(codigo: string) {
    return this.http.get<any>(`${this.apiUrl}/barras/${encodeURIComponent(codigo)}`);
  }

  crear(producto: any) {
    return this.http.post<any>(this.apiUrl, producto);
  }

  actualizar(id: number, producto: any) {
    return this.http.put<any>(`${this.apiUrl}/${id}`, producto);
  }

  eliminar(id: number) {
    return this.http.delete<any>(`${this.apiUrl}/${id}`);
  }
}