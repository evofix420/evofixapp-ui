import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VentasService } from '../../../core/services/ventas.service';

@Component({
  selector: 'app-historial-ventas',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './historial-ventas.html',
  styleUrl: './historial-ventas.css'
})
export class HistorialVentasComponent implements OnInit {
  private ventasService = inject(VentasService);

  cargando = signal(false);
  cargandoTicket = signal(false);
  datos = signal<any>(null);

  // Filtros
  fechaInicio = signal(this.obtenerFechaHoyPeru());
  fechaFin = signal(this.obtenerFechaHoyPeru());
  metodoPago = signal('');
  tipoComprobante = signal('');
  busqueda = signal('');

  // Fondo inicial / sencillo en gaveta (guardado por fecha en localStorage)
  cajaInicial = signal<number>(0);

  // Modales de impresión (Ticket individual o Cierre de Caja Z)
  ticketModal = signal<any>(null);
  mostrarCierreModal = signal(false);

  efectivoEsperadoEnCaja = computed(() => {
    const base = Number(this.cajaInicial() || 0);
    const ventasEfectivo = Number(this.datos()?.resumen_caja?.total_efectivo || 0);
    return Number((base + ventasEfectivo).toFixed(2));
  });

  ngOnInit() {
    this.cargarCajaInicialGuardada();
    this.buscar();
  }

  obtenerFechaHoyPeru(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  }

  seleccionarHoy() {
    const hoy = this.obtenerFechaHoyPeru();
    this.fechaInicio.set(hoy);
    this.fechaFin.set(hoy);
    this.cargarCajaInicialGuardada();
    this.buscar();
  }

  seleccionarAyer() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const ayer = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(d);
    this.fechaInicio.set(ayer);
    this.fechaFin.set(ayer);
    this.cargarCajaInicialGuardada();
    this.buscar();
  }

  cargarCajaInicialGuardada() {
    const raw = localStorage.getItem(`caja_inicial_${this.fechaInicio()}`);
    this.cajaInicial.set(raw ? Number(raw) : 0);
  }

  actualizarCajaInicial(valor: number) {
    const num = Math.max(0, Number(valor || 0));
    this.cajaInicial.set(num);
    localStorage.setItem(`caja_inicial_${this.fechaInicio()}`, String(num));
  }

  buscar() {
    this.cargando.set(true);
    this.ventasService
      .obtenerHistorialVentas({
        fecha_inicio: this.fechaInicio(),
        fecha_fin: this.fechaFin(),
        metodo_pago: this.metodoPago(),
        tipo_comprobante: this.tipoComprobante(),
        q: this.busqueda()
      })
      .subscribe({
        next: (res) => {
          this.datos.set(res);
          this.cargando.set(false);
        },
        error: () => this.cargando.set(false)
      });
  }

  nombreTipo(codigo: string): string {
    if (codigo === '01') return 'Factura';
    if (codigo === '03') return 'Boleta';
    return 'Nota Venta';
  }

  verTicket(ventaId: number) {
    this.cargandoTicket.set(true);
    this.ventasService.obtenerPorId(ventaId).subscribe({
      next: (res: any) => {
        this.cargandoTicket.set(false);
        if (res.ticket) {
          this.ticketModal.set(res.ticket);
        }
      },
      error: () => this.cargandoTicket.set(false)
    });
  }

  compartirWhatsApp(venta: any) {
    const urlPublica = `${window.location.origin}/consulta/${venta.numero_documento}`;
    const mensaje =
      `Hola ${venta.cliente_nombre}, adjuntamos el enlace de tu comprobante *${venta.numero_documento}* ` +
      `por *S/ ${Number(venta.total).toFixed(2)}*:\n${urlPublica}`;

    const telLimpio = String(venta.cliente_telefono || '').replace(/\D/g, '');
    const destino = telLimpio.length === 9 ? `51${telLimpio}` : telLimpio;
    const waUrl = destino
      ? `https://wa.me/${destino}?text=${encodeURIComponent(mensaje)}`
      : `https://wa.me/?text=${encodeURIComponent(mensaje)}`;

    window.open(waUrl, '_blank');
  }

  imprimirElemento(elementId: string) {
    const contenido = document.getElementById(elementId)?.innerHTML;
    if (!contenido) return;

    const ventana = window.open('', '_blank', 'width=380,height=650');
    if (!ventana) return;

    ventana.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Impresión Térmica 80mm</title>
          <style>
            @page { margin: 4mm; }
            body {
              font-family: 'Courier New', Courier, monospace;
              font-size: 12px;
              color: #000;
              width: 72mm;
              margin: 0 auto;
            }
            .t-center { text-align: center; }
            .t-right { text-align: right; }
            .t-bold { font-weight: bold; }
            .t-line { border-top: 1px dashed #000; margin: 6px 0; }
            .t-row { display: flex; justify-content: space-between; margin: 2px 0; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th, td { padding: 2px 0; vertical-align: top; }
            th { border-bottom: 1px dashed #000; text-align: left; }
            img { display: block; margin: 6px auto; max-width: 120px; }
          </style>
        </head>
        <body onload="window.print(); window.close();">
          ${contenido}
        </body>
      </html>
    `);
    ventana.document.close();
  }
}