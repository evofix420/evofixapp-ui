import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { OrdenesService } from '../../../core/services/ordenes.service';
import { VentasService } from '../../../core/services/ventas.service';

@Component({
  selector: 'app-consulta-qr',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './consulta-qr.component.html',
  styleUrl: './consulta-qr.component.css'
})
export class ConsultaQrComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private ordenesService = inject(OrdenesService);
  private ventasService = inject(VentasService);

  orden = signal<any>(null);
  ticket = signal<any>(null);
  cargando = signal(true);
  error = signal('');

  ngOnInit() {
    const codigo = decodeURIComponent(this.route.snapshot.paramMap.get('codigo') || '').trim();
    const esRutaTicket = this.route.snapshot.routeConfig?.path?.startsWith('ticket') ?? false;

    if (!codigo) {
      this.error.set('Código QR inválido o vacío');
      this.cargando.set(false);
      return;
    }

    if (esRutaTicket || this.esCodigoComprobante(codigo)) {
      this.consultarComprobante(codigo);
    } else {
      this.consultarOrden(codigo);
    }
  }

  private esCodigoComprobante(codigo: string): boolean {
    // Cadena QR SUNAT (RUC|TIPO|SERIE|CORRELATIVO|...) o formato SERIE-CORRELATIVO (ej: NV01-00000001, B001-00000012, F001-00000005)
    return codigo.includes('|') || /^[A-Z0-9]{4}-\d+$/i.test(codigo);
  }

  private consultarComprobante(codigo: string) {
    this.ventasService.consultarPublico(codigo).subscribe({
      next: (res) => {
        if (res.ok && res.ticket) {
          this.ticket.set(res.ticket);
        } else {
          this.error.set('Comprobante no encontrado');
        }
        this.cargando.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.mensaje || 'No se pudo verificar el comprobante');
        this.cargando.set(false);
      }
    });
  }

  private consultarOrden(codigo: string) {
    this.ordenesService.consultarPorTrackingPublico(codigo).subscribe({
      next: (res) => {
        this.orden.set(res.orden);
        this.cargando.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.mensaje || 'No se pudo consultar la orden');
        this.cargando.set(false);
      }
    });
  }

  obtenerNombreCliente(orden: any): string {
    const c = orden?.clientes;
    if (!c) return 'Cliente';
    if (c.razon_social) return c.razon_social;
    return [c.nombres, c.apellido_paterno, c.apellido_materno]
      .filter(Boolean)
      .join(' ') || 'Cliente';
  }

  nombreComprobante(tipo: string): string {
    if (tipo === '01') return 'FACTURA ELECTRÓNICA';
    if (tipo === '03') return 'BOLETA DE VENTA ELECTRÓNICA';
    return 'NOTA DE VENTA';
  }

  imprimirComprobante() {
    window.print();
  }
}