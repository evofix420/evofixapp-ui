import { Component, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { VentasService } from '../../../core/services/ventas.service';
import type { Cliente } from '../../../core/services/clientes.service';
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
    FormsModule,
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
export class DashboardComponent implements OnInit, OnDestroy {
  auth = inject(AuthService);
  private ventasService = inject(VentasService);
  private notiService = inject(NotificacionService);

  tabActiva = signal<TabPanel>('estadisticas');
  ordenSeleccionadaParaCobro = signal<any>(null);
  clienteParaNuevaOrden = signal<Cliente | null>(null);
  clienteParaPos = signal<Cliente | null>(null);
  productosBajoStock = signal<any[]>([]);
  panelAlertasAbierto = signal(false);

  // Modal de cambio de contraseña
  modalPasswordAbierto = signal(false);
  passwordActual = signal('');
  passwordNueva = signal('');
  confirmarPassword = signal('');
  mostrarPassActual = signal(false);
  mostrarPassNueva = signal(false);
  mostrarPassConfirm = signal(false);
  guardandoPassword = signal(false);
  errorPassword = signal('');
  exitoPassword = signal('');

  private cierreModalTimer: ReturnType<typeof setTimeout> | null = null;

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

  ngOnDestroy() {
    this.limpiarTimerModal();
  }

  @HostListener('window:keydown.escape')
  onEscape() {
    if (this.modalPasswordAbierto() && !this.guardandoPassword()) {
      this.cerrarModalPassword();
      return;
    }
    if (this.panelAlertasAbierto()) {
      this.panelAlertasAbierto.set(false);
    }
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
    this.clienteParaPos.set(null);
    this.ordenSeleccionadaParaCobro.set(orden);
    this.tabActiva.set('pos');
  }

  irANuevaOrdenDesdeCliente(cliente: Cliente) {
    if (!this.puedeVerTab('nueva')) return;
    this.panelAlertasAbierto.set(false);
    this.clienteParaNuevaOrden.set({ ...cliente });
    this.tabActiva.set('nueva');
  }

  limpiarClienteParaNuevaOrden() {
    this.clienteParaNuevaOrden.set(null);
  }

  irAPosDesdeCliente(cliente: Cliente) {
    if (!this.puedeVerTab('pos')) {
      this.notiService.mostrar(
        'Acceso restringido',
        'Tu rol no tiene acceso al Punto de Venta (POS).',
        'info',
        3000
      );
      return;
    }
    this.panelAlertasAbierto.set(false);
    this.ordenSeleccionadaParaCobro.set(null);
    this.clienteParaPos.set({ ...cliente });
    this.tabActiva.set('pos');
  }

  limpiarClienteParaPos() {
    this.clienteParaPos.set(null);
  }

  // =========================================================
  // CAMBIO DE CONTRASEÑA DEL USUARIO ACTUAL
  // =========================================================

  abrirModalPassword() {
    this.limpiarTimerModal();
    this.panelAlertasAbierto.set(false);
    this.passwordActual.set('');
    this.passwordNueva.set('');
    this.confirmarPassword.set('');
    this.mostrarPassActual.set(false);
    this.mostrarPassNueva.set(false);
    this.mostrarPassConfirm.set(false);
    this.errorPassword.set('');
    this.exitoPassword.set('');
    this.modalPasswordAbierto.set(true);
  }

  cerrarModalPassword() {
    if (this.guardandoPassword()) return;
    this.limpiarTimerModal();
    this.modalPasswordAbierto.set(false);
    this.passwordActual.set('');
    this.passwordNueva.set('');
    this.confirmarPassword.set('');
    this.errorPassword.set('');
    this.exitoPassword.set('');
  }

  onCampoPasswordChange(campo: 'actual' | 'nueva' | 'confirmar', valor: string) {
    if (campo === 'actual') this.passwordActual.set(valor);
    else if (campo === 'nueva') this.passwordNueva.set(valor);
    else this.confirmarPassword.set(valor);

    if (this.errorPassword()) {
      this.errorPassword.set('');
    }
  }

  guardarCambioPassword() {
    if (this.guardandoPassword()) return;

    const actual = this.passwordActual();
    const nueva = this.passwordNueva();
    const confirmar = this.confirmarPassword();

    if (!actual || !nueva || !confirmar) {
      this.errorPassword.set('Completa los tres campos para actualizar tu contraseña.');
      return;
    }

    if (nueva.trim().length < 6) {
      this.errorPassword.set('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (nueva !== confirmar) {
      this.errorPassword.set('La confirmación no coincide con la nueva contraseña.');
      return;
    }

    if (actual === nueva) {
      this.errorPassword.set('La nueva contraseña debe ser diferente a la actual.');
      return;
    }

    this.errorPassword.set('');
    this.exitoPassword.set('');
    this.guardandoPassword.set(true);

    this.auth.cambiarPassword(actual, nueva, confirmar).subscribe({
      next: (res) => {
        this.guardandoPassword.set(false);
        if (res?.ok === false) {
          this.errorPassword.set(res.mensaje || 'No se pudo actualizar la contraseña.');
          return;
        }

        this.exitoPassword.set(res?.mensaje || 'Contraseña actualizada correctamente.');
        this.passwordActual.set('');
        this.passwordNueva.set('');
        this.confirmarPassword.set('');

        this.cierreModalTimer = setTimeout(() => {
          this.modalPasswordAbierto.set(false);
          this.exitoPassword.set('');
        }, 1400);
      },
      error: (err) => {
        this.guardandoPassword.set(false);
        this.errorPassword.set(
          err?.error?.mensaje || 'Error al actualizar la contraseña. Intenta nuevamente.'
        );
      }
    });
  }

  private limpiarTimerModal() {
    if (this.cierreModalTimer !== null) {
      clearTimeout(this.cierreModalTimer);
      this.cierreModalTimer = null;
    }
  }
}