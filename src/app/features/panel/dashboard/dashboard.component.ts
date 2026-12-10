import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../core/services/auth.service';
import { ResumenEstadisticasComponent } from './resumen-estadisticas/resumen-estadisticas';
import { ListaOrdenesComponent } from '../lista-ordenes/lista-ordenes';
import { NuevaOrdenComponent } from '../nueva-orden/nueva-orden';
import { PuntoVentaComponent } from '../punto-venta/punto-venta';
import { HistorialVentasComponent } from '../historial-ventas/historial-ventas';
import { ProductosComponent } from '../productos/productos';
import { ClientesComponent } from '../clientes/clientes';
import { ConfiguracionTallerComponent } from '../configuracion-taller/configuracion-taller';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    ResumenEstadisticasComponent,
    ListaOrdenesComponent,
    NuevaOrdenComponent,
    PuntoVentaComponent,
    HistorialVentasComponent,
    ProductosComponent,
    ClientesComponent,
    ConfiguracionTallerComponent
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent {
  auth = inject(AuthService);

  tabActiva = signal<'estadisticas' | 'ordenes' | 'nueva' | 'pos' | 'historial' | 'productos' | 'clientes' | 'config'>('estadisticas');
  ordenSeleccionadaParaCobro = signal<any>(null);

  irACobrarOrden(orden: any) {
    this.ordenSeleccionadaParaCobro.set(orden);
    this.tabActiva.set('pos');
  }
}