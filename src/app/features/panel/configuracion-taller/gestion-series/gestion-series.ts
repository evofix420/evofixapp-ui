import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VentasService } from '../../../../core/services/ventas.service';

@Component({
  selector: 'app-gestion-series',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './gestion-series.html',
  styleUrl: './gestion-series.css'
})
export class GestionSeriesComponent implements OnInit {
  private ventasService = inject(VentasService);

  series = signal<any[]>([]);
  cargando = signal(false);
  guardando = signal(false);
  mensajeExito = signal('');
  mensajeError = signal('');

  nuevaSerie = {
    tipo_comprobante: '01',
    serie: 'F001',
    correlativo_actual: 0,
    activo: true
  };

  ngOnInit() {
    this.cargarSeries();
  }

  cargarSeries() {
    this.cargando.set(true);
    this.ventasService.listarSeries().subscribe({
      next: (res) => {
        this.cargando.set(false);
        this.series.set(res.series || []);
      },
      error: () => this.cargando.set(false)
    });
  }

  faltanSeriesBase(): boolean {
    const tipos = new Set(this.series().map(s => s.tipo_comprobante));
    return !tipos.has('00') || !tipos.has('03') || !tipos.has('01');
  }

  sugerirPrefijo() {
    const t = this.nuevaSerie.tipo_comprobante;
    const cantidad = this.series().filter(s => s.tipo_comprobante === t).length + 1;
    const num = String(cantidad).padStart(3, '0');
    if (t === '01') this.nuevaSerie.serie = `F${num}`;
    else if (t === '03') this.nuevaSerie.serie = `B${num}`;
    else this.nuevaSerie.serie = `NV${String(cantidad).padStart(2, '0')}`;
  }

  generarSeriesBase() {
    this.cargando.set(true);
    this.limpiarMensajes();
    this.ventasService.inicializarSeriesDefecto().subscribe({
      next: (res) => {
        this.cargando.set(false);
        this.series.set(res.series || []);
        this.mensajeExito.set(res.mensaje || 'Series activadas');
      },
      error: (err) => {
        this.cargando.set(false);
        this.mensajeError.set(err.error?.mensaje || 'Error al inicializar series');
      }
    });
  }

  agregarSerie() {
    this.limpiarMensajes();
    this.guardando.set(true);
    this.ventasService.crearSerie(this.nuevaSerie).subscribe({
      next: () => {
        this.guardando.set(false);
        this.mensajeExito.set(`Serie ${this.nuevaSerie.serie.toUpperCase()} agregada`);
        this.nuevaSerie.correlativo_actual = 0;
        this.ventasService.listarSeries().subscribe({
          next: (res) => {
            this.series.set(res.series || []);
            this.sugerirPrefijo();
          }
        });
      },
      error: (err) => {
        this.guardando.set(false);
        this.mensajeError.set(err.error?.mensaje || 'No se pudo crear la serie');
      }
    });
  }

  toggleActiva(s: any) {
    if (s.activo) return;
    this.limpiarMensajes();
    this.ventasService.actualizarSerie(s.id, { activo: true }).subscribe({
      next: () => {
        this.mensajeExito.set(`Serie ${s.serie} marcada como activa`);
        this.cargarSeries();
      },
      error: (err) => this.mensajeError.set(err.error?.mensaje || 'Error al activar serie')
    });
  }

  guardarCorrelativo(s: any) {
    this.limpiarMensajes();
    this.ventasService.actualizarSerie(s.id, { correlativo_actual: s.correlativo_actual }).subscribe({
      next: () => this.mensajeExito.set(`Correlativo de ${s.serie} actualizado`),
      error: (err) => this.mensajeError.set(err.error?.mensaje || 'Error al actualizar correlativo')
    });
  }

  nombreTipo(tipo: string): string {
    if (tipo === '01') return 'Factura (01)';
    if (tipo === '03') return 'Boleta (03)';
    return 'Nota de Venta (00)';
  }

  formatearCorrelativo(num: number): string {
    return String(Math.max(1, Number(num || 1))).padStart(8, '0');
  }

  private limpiarMensajes() {
    this.mensajeExito.set('');
    this.mensajeError.set('');
  }
}