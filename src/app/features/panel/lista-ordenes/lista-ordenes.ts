import { Component, EventEmitter, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrdenesService } from '../../../core/services/ordenes.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificacionService } from '../../../core/services/notificacion.service';
import { EscanerCodigoComponent } from '../../../shared/components/escaner-codigo/escaner-codigo';

type VistaOrdenes = 'activas' | 'finalizadas';

@Component({
  selector: 'app-lista-ordenes',
  standalone: true,
  imports: [CommonModule, FormsModule, EscanerCodigoComponent],
  templateUrl: './lista-ordenes.html',
  styleUrl: './lista-ordenes.css'
})
export class ListaOrdenesComponent implements OnInit {
  private ordenesService = inject(OrdenesService);
  authService = inject(AuthService);
  private notiService = inject(NotificacionService);

  @Output() cobrarOrden = new EventEmitter<any>();

  ordenesTodas = signal<any[]>([]);
  cargando = signal(false);
  busqueda = signal('');
  filtroEstado = signal('');
  vistaActual = signal<VistaOrdenes>('activas');

  // IDs retirados manualmente de la bandeja activa tras pagarse/finalizarse
  ocultasDeActivas = signal<number[]>(this.cargarOcultasLocal());

  // Modal de detalle / cambio de estado
  ordenSeleccionada = signal<any | null>(null);
  nuevoEstado = '';
  notasTecnico = '';
  costoFinalEdit = 0;
  guardandoEstado = signal(false);

  ordenesActivas = computed(() => {
    const ocultas = new Set(this.ocultasDeActivas());
    return this.ordenesTodas().filter(o => !this.esFinalizada(o) && !ocultas.has(o.id));
  });

  ordenesFinalizadasOPagadas = computed(() => {
    const ocultas = new Set(this.ocultasDeActivas());
    return this.ordenesTodas().filter(
      o => this.esFinalizada(o) || this.esPagada(o) || ocultas.has(o.id)
    );
  });

  ordenesVisibles = computed(() => {
    const base =
      this.vistaActual() === 'activas'
        ? this.ordenesActivas()
        : this.ordenesFinalizadasOPagadas();

    const q = this.busqueda().toLowerCase().trim();
    const est = this.filtroEstado().toLowerCase().trim();

    return base.filter(o => {
      if (est && String(o.estado || '').toLowerCase() !== est) {
        return false;
      }
      if (!q) return true;

      const cliente = this.obtenerNombreCliente(o).toLowerCase();
      const tracking = String(o.codigo_tracking || '').toLowerCase();
      const equipo = `${o.marca || ''} ${o.modelo || ''}`.toLowerCase();
      const imei = String(o.imei || o.serie || '').toLowerCase();

      return (
        tracking.includes(q) ||
        cliente.includes(q) ||
        equipo.includes(q) ||
        imei.includes(q)
      );
    });
  });

  ngOnInit() {
    this.cargarOrdenes();
  }

  cargarOrdenes() {
    this.cargando.set(true);
    this.ordenesService.listarOrdenes('', '').subscribe({
      next: (res) => {
        const lista = res?.ordenes || res?.data || (Array.isArray(res) ? res : []);
        this.ordenesTodas.set(lista);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false)
    });
  }

  esFinalizada(orden: any): boolean {
    const est = String(orden?.estado || '').toLowerCase();
    return est === 'entregado' || est === 'finalizado' || est === 'completado';
  }

  esPagada(orden: any): boolean {
    const total = Number(orden?.costo_total || 0);
    const pagado = Number(orden?.total_pagado || 0);
    return total > 0 && pagado >= total;
  }

  saldoPendiente(orden: any): number {
    return Math.max(0, Number(orden?.costo_total || 0) - Number(orden?.total_pagado || 0));
  }

  obtenerNombreCliente(orden: any): string {
    return (
      orden?.clientes?.nombre_completo ||
      orden?.cliente_nombre ||
      orden?.clientes?.razon_social ||
      'Cliente General'
    );
  }

  cambiarVista(vista: VistaOrdenes) {
    this.vistaActual.set(vista);
    this.filtroEstado.set('');
  }

  // --- Escáner QR de orden ---
  onQrOrdenEscaneado(codigo: string) {
    const raw = (codigo || '').trim();
    if (!raw) return;

    const match = raw.match(/\b(TRK-[A-Z0-9-]+)\b/i);
    const tracking = (match ? match[1] : raw).toUpperCase();

    this.busqueda.set(tracking);

    const encontrada = this.ordenesTodas().find(
      o => String(o.codigo_tracking || '').toUpperCase() === tracking
    );

    if (encontrada) {
      // Cambiar automáticamente a la pestaña donde se encuentra la orden
      const enFinalizadas =
        this.esFinalizada(encontrada) ||
        this.ocultasDeActivas().includes(encontrada.id);
      this.vistaActual.set(enFinalizadas ? 'finalizadas' : 'activas');
      this.abrirDetalle(encontrada);
      this.notiService.mostrar('📋 Orden localizada', tracking, 'success', 2000);
    } else {
      this.notiService.mostrar(
        'Orden no encontrada',
        `No existe la orden ${tracking} en este taller`,
        'info',
        3500
      );
    }
  }

  // --- Retirar de la lista activa cuando está pagada o finalizada ---
  quitarDeListaActiva(orden: any, event?: Event) {
    event?.stopPropagation();
    const actuales = this.ocultasDeActivas();
    if (!actuales.includes(orden.id)) {
      const actualizadas = [...actuales, orden.id];
      this.ocultasDeActivas.set(actualizadas);
      localStorage.setItem('ordenes_archivadas_ui', JSON.stringify(actualizadas));
    }
    this.notiService.mostrar(
      'Orden archivada',
      `${orden.codigo_tracking} pasó a "Finalizadas / Pagadas"`,
      'info',
      2500
    );
  }

  restaurarAListaActiva(orden: any, event?: Event) {
    event?.stopPropagation();
    const actualizadas = this.ocultasDeActivas().filter(id => id !== orden.id);
    this.ocultasDeActivas.set(actualizadas);
    localStorage.setItem('ordenes_archivadas_ui', JSON.stringify(actualizadas));
  }

  eliminarOrdenDefinitiva(orden: any, event?: Event) {
    event?.stopPropagation();
    if (!this.esFinalizada(orden) && !this.esPagada(orden)) {
      this.notiService.mostrar(
        'Acción no permitida',
        'Solo puedes eliminar órdenes que ya estén pagadas o finalizadas.',
        'info',
        3000
      );
      return;
    }

    if (!confirm(`¿Eliminar permanentemente la orden ${orden.codigo_tracking}?`)) return;

    this.ordenesService.eliminarOrden(orden.id).subscribe({
      next: () => {
        this.ordenesTodas.update(lista => lista.filter(o => o.id !== orden.id));
        if (this.ordenSeleccionada()?.id === orden.id) {
          this.ordenSeleccionada.set(null);
        }
        this.notiService.mostrar('Orden eliminada', orden.codigo_tracking, 'success', 2200);
      },
      error: (err) => {
        // Si el backend no permite borrar por tener comprobante asociado, la retira de la lista
        this.quitarDeListaActiva(orden);
        this.notiService.mostrar(
          'Movida a historial',
          err.error?.mensaje || 'La orden tiene comprobantes y fue archivada de la vista activa.',
          'info',
          3500
        );
      }
    });
  }

  abrirDetalle(orden: any) {
    this.ordenSeleccionada.set(orden);
    this.nuevoEstado = orden.estado || 'recibido';
    this.notasTecnico = orden.diagnostico || orden.observaciones || '';
    this.costoFinalEdit = Number(orden.costo_total || 0);
  }

  guardarCambioEstado() {
    const orden = this.ordenSeleccionada();
    if (!orden) return;

    this.guardandoEstado.set(true);
    const fd = new FormData();
    fd.append('estado', this.nuevoEstado);
    fd.append('diagnostico', this.notasTecnico);
    fd.append('costo_total', String(this.costoFinalEdit));

    this.ordenesService.actualizarEstado(orden.id, fd).subscribe({
      next: () => {
        this.guardandoEstado.set(false);
        this.ordenSeleccionada.set(null);
        this.cargarOrdenes();
        this.notiService.mostrar('Estado actualizado', orden.codigo_tracking, 'success', 2000);
      },
      error: (err) => {
        this.guardandoEstado.set(false);
        this.notiService.mostrar('Error', err.error?.mensaje || 'No se pudo actualizar', 'info', 3000);
      }
    });
  }

  irACobrar(orden: any, event?: Event) {
    event?.stopPropagation();
    this.cobrarOrden.emit(orden);
  }

  private cargarOcultasLocal(): number[] {
    try {
      return JSON.parse(localStorage.getItem('ordenes_archivadas_ui') || '[]');
    } catch {
      return [];
    }
  }
}