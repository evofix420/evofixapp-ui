import { Component, EventEmitter, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrdenesService } from '../../../core/services/ordenes.service';
import { ConsultasService } from '../../../core/services/consultas.service';
import { PatronDesbloqueoComponent } from '../../../shared/components/patron-desbloqueo/patron-desbloqueo';
import { CamaraEvidenciaComponent } from '../../../shared/components/camara-evidencia/camara-evidencia';

@Component({
  selector: 'app-nueva-orden',
  standalone: true,
  imports: [CommonModule, FormsModule, PatronDesbloqueoComponent, CamaraEvidenciaComponent],
  templateUrl: './nueva-orden.html',
  styleUrl: './nueva-orden.css'
})
export class NuevaOrdenComponent {
  private ordenesService = inject(OrdenesService);
  private consultasService = inject(ConsultasService);

  @Output() ordenRegistrada = new EventEmitter<any>();

  form = this.crearFormularioVacio();
  fotos: File[] = [];

  buscandoDoc = signal(false);
  guardando = signal(false);
  error = signal('');

  ordenCreada = signal<{
    orden: any;
    qr: {
      codigo_tracking: string;
      codigo_barras: string;
      url_consulta: string;
      imagen_base64: string;
    };
    telefonoCliente: string;
    nombreCliente: string;
  } | null>(null);

  crearFormularioVacio() {
    return {
      tipo_doc_codigo: '1',
      numero_documento: '',
      nombres: '',
      apellido_paterno: '',
      apellido_materno: '',
      razon_social: '',
      telefono: '',
      modelo: '',
      color: '',
      serie_imei: '',
      clave_equipo: '',
      patron_desbloqueo: '',
      falla_reportada: '',
      observaciones: '',
      costo_total: 0,
      adelanto: 0,
      metodo_pago_adelanto: 'efectivo'
    };
  }

  buscarDocumento() {
    const doc = this.form.numero_documento.trim();
    if (doc.length !== 8 && doc.length !== 11) return;

    this.form.tipo_doc_codigo = doc.length === 11 ? '6' : '1';
    this.buscandoDoc.set(true);
    this.error.set('');

    this.consultasService.buscarDocumento(doc).subscribe({
      next: (res: any) => {
        this.buscandoDoc.set(false);
        const d = res.datos || res.data || res;
        if (d) {
          this.form.nombres = d.nombres || '';
          this.form.apellido_paterno = d.apellido_paterno || '';
          this.form.apellido_materno = d.apellido_materno || '';
          this.form.razon_social = d.razon_social || '';
          if (d.telefono) this.form.telefono = d.telefono;
        }
      },
      error: () => {
        this.buscandoDoc.set(false);
      }
    });
  }

  onFotosChange(archivos: File[]) {
    this.fotos = archivos;
  }

  registrarOrden() {
    if (!this.form.numero_documento.trim() || !this.form.modelo.trim() || !this.form.falla_reportada.trim()) {
      this.error.set('Completa el documento del cliente, el modelo del equipo y la falla reportada.');
      return;
    }

    this.guardando.set(true);
    this.error.set('');

    const formData = new FormData();
    Object.entries(this.form).forEach(([key, value]) => {
      formData.append(key, value !== null && value !== undefined ? String(value) : '');
    });

    this.fotos.forEach((file) => {
      formData.append('fotos', file);
    });

    const nombreCliente = this.form.razon_social
      || [this.form.nombres, this.form.apellido_paterno, this.form.apellido_materno]
          .filter(Boolean)
          .join(' ')
      || 'Cliente';
    const telefonoCliente = this.form.telefono || '';

    this.ordenesService.crearOrden(formData).subscribe({
      next: (res: any) => {
        this.guardando.set(false);

        if (res.qr) {
          this.ordenCreada.set({
            orden: res.orden,
            qr: res.qr,
            telefonoCliente,
            nombreCliente
          });
        }

        this.form = this.crearFormularioVacio();
        this.fotos = [];
        this.ordenRegistrada.emit(res.orden);
      },
      error: (err: any) => {
        this.guardando.set(false);
        this.error.set(err.error?.mensaje || 'Error al registrar la orden de servicio');
      }
    });
  }

  cerrarModalQr() {
    this.ordenCreada.set(null);
  }

imprimirTicketQr() {
    const ticketEl = document.querySelector('.ticket-imprimible');
    if (!ticketEl) return;

    const ventana = window.open('', '_blank', 'width=360,height=650');
    if (!ventana) {
      window.print();
      return;
    }

    ventana.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Ticket de Recepción</title>
        <style>
          @page { margin: 2mm; }
          * { box-sizing: border-box; color: #000; }
          body {
            margin: 0;
            padding: 2mm;
            width: 74mm; /* Cambia a 54mm si tu ticketera es de 58mm */
            font-family: 'Courier New', Courier, monospace;
            font-size: 11px;
            line-height: 1.3;
            text-align: center;
          }
          .no-print { display: none !important; }
          .solo-impresion { display: block !important; }
          .ticket-header h2 { margin: 0 0 2px; font-size: 14px; font-weight: 800; text-transform: uppercase; }
          .ticket-header p { margin: 1px 0; font-size: 10px; }
          .ticket-titulo { font-weight: 700; font-size: 11px; margin-top: 3px; }
          .ticket-codigo { font-size: 14px; font-weight: 800; letter-spacing: 0.5px; }
          .linea-punteada { border-top: 1px dashed #000; margin: 5px 0; }
          .ticket-bloque, .ticket-montos { text-align: left; font-size: 11px; }
          .fila { display: flex; justify-content: space-between; gap: 6px; margin-bottom: 3px; }
          .fila strong { text-align: right; }
          .fila-columna { display: flex; flex-direction: column; margin-top: 4px; }
          .fila-saldo { border-top: 1px solid #000; padding-top: 4px; margin-top: 4px; font-size: 12px; }
          .qr-imagen-box { margin: 8px 0; display: flex; flex-direction: column; align-items: center; }
          .qr-imagen-box img { width: 130px; height: 130px; object-fit: contain; }
          .qr-imagen-box small { font-size: 9px; margin-top: 3px; }
          .condiciones { text-align: left; font-size: 9px; margin: 4px 0 10px; line-height: 1.25; }
          .firma-box { margin-top: 24px; text-align: center; }
          .linea-firma { border-top: 1px solid #000; width: 80%; margin: 0 auto 3px; }
          .firma-box span { font-size: 9px; }
          .gracias { margin: 8px 0 0; font-weight: 700; font-size: 10px; }
        </style>
      </head>
      <body>
        ${ticketEl.innerHTML}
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

  enviarPorWhatsApp() {
    const data = this.ordenCreada();
    if (!data) return;

    const tel = data.telefonoCliente.replace(/\D/g, '');
    const numero = tel.length === 9 ? `51${tel}` : tel;
    const texto = `Hola ${data.nombreCliente}, tu equipo (${data.orden.modelo}) fue registrado con la orden *${data.qr.codigo_tracking}*.\n\nPuedes ver el estado en tiempo real aquí:\n${data.qr.url_consulta}`;

    const url = numero
      ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`;

    window.open(url, '_blank');
  }
}