import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../core/services/auth.service';
import { VentasService } from '../../../core/services/ventas.service';
import { NotificacionService } from '../../../core/services/notificacion.service';
import { ToastNotificacionesComponent } from '../../../shared/components/toast-notificaciones/toast-notificaciones';
import { ResumenEstadisticasComponent } from './resumen-estadisticas/resumen-estadisticas';
import { ListaOrdenesComponent } from '../lista-ordenes/lista-ordenes';
import { NuevaOrdenComponent } from '../nueva-orden/nueva-orden';
import { PuntoVentaComponent } from '../punto-venta/punto-venta';
import { HistorialVentasComponent } from '../historial-ventas/historial-ventas';
import { ProductosComponent } from '../productos/productos';
import { ClientesComponent } from '../clientes/clientes';
import { ConfiguracionTallerComponent } from '../configuracion-taller/configuracion-taller';
import { SuperAdminComponent } from '../super-admin/super-admin';

export type TabPanel =
  | 'estadisticas'
  | 'ordenes'
  | 'nueva'
  | 'pos'
  | 'historial'
  | 'productos'
  | 'clientes'
  | 'config'
  | 'super_admin';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    ToastNotificacionesComponent,
    ResumenEstadisticasComponent,
    ListaOrdenesComponent,
    NuevaOrdenComponent,
    PuntoVentaComponent,
    HistorialVentasComponent,
    ProductosComponent,
    ClientesComponent,
    ConfiguracionTallerComponent,
    SuperAdminComponent
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent implements OnInit {
  auth = inject(AuthService);
  private ventasService = inject(VentasService);
  private notiService = inject(NotificacionService);

  tabActiva = signal<TabPanel>('estadisticas');
  ordenSeleccionadaParaCobro = signal<any>(null);
  productosBajoStock = signal<any[]>([]);
  panelAlertasAbierto = signal(false);

  ngOnInit() {
    const rol = this.rolActual();
    if (rol === 'cajero') {
      this.tabActiva.set('pos');
    } else if (rol === 'tecnico') {
      this.tabActiva.set('ordenes');
    } else {
      this.tabActiva.set('estadisticas');
    }

    this.verificarStockBajo(true);
  }

  rolActual(): string {
    return String(this.auth.usuarioActual()?.rol || 'tecnico').toLowerCase();
  }

  puedeVerTab(tab: TabPanel): boolean {
    const rol = this.rolActual();
    if (rol === 'super_admin') return true;
    if (rol === 'admin') return tab !== 'super_admin';
    if (rol === 'cajero') {
      return ['ordenes', 'nueva', 'pos', 'productos', 'clientes', 'historial'].includes(tab);
    }
    // tecnico
    return ['ordenes', 'nueva', 'productos', 'clientes'].includes(tab);
  }

  verificarStockBajo(mostrarToast = false) {
    this.ventasService.obtenerEstadisticas().subscribe({
      next: (res) => {
        if (res?.ok && res.productos_bajo_stock?.length > 0) {
          this.productosBajoStock.set(res.productos_bajo_stock);
          if (mostrarToast) {
            this.notiService.notificarStockBajo(res.productos_bajo_stock);
          }
        } else {
          this.productosBajoStock.set([]);
        }
      }
    });
  }

  seleccionarTab(tab: TabPanel) {
    if (!this.puedeVerTab(tab)) return;
    this.tabActiva.set(tab);
    this.panelAlertasAbierto.set(false);
    if (tab === 'estadisticas' || tab === 'productos') {
      this.verificarStockBajo(false);
    }
  }

  irAInventarioDesdeAlerta() {
    this.panelAlertasAbierto.set(false);
    this.tabActiva.set('productos');
  }

  irACobrarOrden(orden: any) {
    this.ordenSeleccionadaParaCobro.set(orden);
    this.tabActiva.set('pos');
  }
}