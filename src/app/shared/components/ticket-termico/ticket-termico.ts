import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { numeroALetras } from '../../utils/numero-a-letras';

@Component({
  selector: 'app-ticket-termico',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ticket-termico.html',
  styleUrl: './ticket-termico.css'
})
export class TicketTermicoComponent {
  @Input() ticket: any = null;
  @Output() cerrar = new EventEmitter<void>();

  logoOculto = false;

  obtenerTituloDocumento(): string {
    switch (this.ticket?.tipo_comprobante) {
      case '01':
        return 'FACTURA ELECTRÓNICA';
      case '03':
        return 'BOLETA DE VENTA ELECTRÓNICA';
      default:
        return 'NOTA DE VENTA / TICKET';
    }
  }

  esComprobanteSunat(): boolean {
    return this.ticket?.tipo_comprobante === '01' || this.ticket?.tipo_comprobante === '03';
  }

  obtenerClienteNombre(): string {
    const cli = this.ticket?.cliente;
    if (!cli) return 'CLIENTES VARIOS';

    if (cli.nombre_mostrar && cli.nombre_mostrar.trim()) {
      return cli.nombre_mostrar.trim();
    }

    if (cli.tipo_doc_codigo === '6' && cli.razon_social) {
      return cli.razon_social.trim();
    }

    const completo = [cli.nombres, cli.apellido_paterno, cli.apellido_materno]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    return completo || cli.razon_social || 'CLIENTES VARIOS';
  }

  obtenerTotalLetras(): string {
    if (this.ticket?.total_letras) {
      return this.ticket.total_letras;
    }
    return numeroALetras(Number(this.ticket?.total || 0));
  }

  onLogoError(): void {
    this.logoOculto = true;
  }

  imprimir(): void {
    const contenido = document.getElementById('area-impresion-ticket');
    if (!contenido) return;

    const ventana = window.open('', '_blank', 'width=360,height=720');
    if (!ventana) {
      window.print();
      return;
    }

    ventana.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>${this.obtenerTituloDocumento()} ${this.ticket?.numero_documento || ''}</title>
        <style>
          @page { margin: 2mm; }
          * { box-sizing: border-box; color: #000; }
          body {
            margin: 0;
            padding: 2mm;
            width: 74mm; /* Cambia a 54mm si usas rollo de 58mm */
            font-family: 'Courier New', Courier, monospace;
            font-size: 11px;
            line-height: 1.28;
          }
          .centrado { text-align: center; }
          .ticket-logo {
            max-width: 64px;
            max-height: 64px;
            object-fit: contain;
            margin: 0 auto 4px;
            display: block;
          }
          .empresa {
            display: block;
            font-size: 14px;
            font-weight: 800;
            text-transform: uppercase;
            margin-bottom: 2px;
          }
          .ruc-emisor { font-weight: 700; font-size: 11px; }
          .sub-emisor { font-size: 10px; }
          .box-comprobante {
            border: 1px solid #000;
            padding: 4px 2px;
            margin: 6px 0;
            text-align: center;
          }
          .doc-titulo { font-size: 11px; font-weight: 800; text-transform: uppercase; }
          .doc-numero { font-size: 13px; font-weight: 800; letter-spacing: 0.5px; }
          .linea { border-top: 1px dashed #000; margin: 5px 0; }
          .datos-cliente, .pago-info { font-size: 10px; }
          .fila-dato {
            display: flex;
            justify-content: space-between;
            gap: 6px;
            margin-bottom: 2px;
          }
          .fila-dato strong { text-align: right; }
          .tabla-items {
            width: 100%;
            border-collapse: collapse;
            font-size: 10px;
            margin: 4px 0;
          }
          .tabla-items th {
            border-bottom: 1px solid #000;
            padding: 2px 0;
            font-size: 9.5px;
          }
          .tabla-items td {
            padding: 3px 0;
            vertical-align: top;
          }
          .col-cant { width: 11%; text-align: center; }
          .col-desc { width: 45%; text-align: left; padding-right: 4px; }
          .col-num { width: 22%; text-align: right; white-space: nowrap; padding-left: 6px; }
          .totales { font-size: 11px; }
          .fila-total { display: flex; justify-content: space-between; margin-bottom: 2px; }
          .total-final {
            font-size: 13px;
            font-weight: 800;
            border-top: 1px solid #000;
            padding-top: 3px;
            margin-top: 3px;
          }
          .total-letras {
            font-size: 9.5px;
            font-weight: 700;
            text-transform: uppercase;
            margin-top: 5px;
            padding: 4px 0;
            border-top: 1px dashed #000;
            line-height: 1.25;
          }
          .qr-box { margin: 8px 0 4px; }
          .qr-img { width: 115px; height: 115px; object-fit: contain; }
          .pie-legal { font-size: 9px; margin-top: 4px; line-height: 1.25; }
          .pie-gracias { font-size: 10px; font-weight: 700; margin-top: 6px; }
        </style>
      </head>
      <body>
        ${contenido.innerHTML}
        <script>
          window.onload = function () {
            window.focus();
            window.print();
            window.close();
          };
        </script>
      </body>
      </html>
    `);
    ventana.document.close();
  }
}
