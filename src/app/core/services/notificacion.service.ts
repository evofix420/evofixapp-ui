import { Injectable, signal } from '@angular/core';

export interface AlertaToast {
  id: number;
  titulo: string;
  mensaje: string;
  tipo: 'warning' | 'danger' | 'success' | 'info';
}

@Injectable({
  providedIn: 'root'
})
export class NotificacionService {
  notificaciones = signal<AlertaToast[]>([]);
  private contadorId = 0;

  mostrar(
    titulo: string,
    mensaje: string,
    tipo: 'warning' | 'danger' | 'success' | 'info' = 'warning',
    duracionMs = 7000
  ) {
    const id = ++this.contadorId;
    this.notificaciones.update((lista) => [...lista, { id, titulo, mensaje, tipo }]);

    if (duracionMs > 0) {
      setTimeout(() => this.cerrar(id), duracionMs);
    }
  }

  notificarStockBajo(productos: any[]) {
    if (!productos || productos.length === 0) return;

    if (productos.length === 1) {
      const p = productos[0];
      const agotado = Number(p.stock) === 0;
      this.mostrar(
        agotado ? '🚨 Producto Agotado' : '⚠️ Alerta de Stock Bajo',
        agotado
          ? `${p.nombre} se quedó sin unidades (0 stock).`
          : `${p.nombre} tiene ${p.stock} unid. (mínimo: ${p.stock_minimo ?? 2}).`,
        agotado ? 'danger' : 'warning',
        8000
      );
      return;
    }

    const agotados = productos.filter((p) => Number(p.stock) === 0).length;
    const resumen =
      agotados > 0
        ? `${productos.length} productos en alerta (${agotados} agotado(s)). Revisa el inventario.`
        : `${productos.length} productos alcanzaron su stock mínimo. Revisa el inventario.`;

    this.mostrar('⚠️ Inventario con Stock Bajo', resumen, agotados > 0 ? 'danger' : 'warning', 8000);
  }

  cerrar(id: number) {
    this.notificaciones.update((lista) => lista.filter((n) => n.id !== id));
  }
}