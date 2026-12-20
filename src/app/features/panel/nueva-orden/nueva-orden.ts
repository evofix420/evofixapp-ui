import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges,
  ViewChild,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrdenesService } from '../../../core/services/ordenes.service';
import { ConsultasService } from '../../../core/services/consultas.service';
import type { Cliente } from '../../../core/services/clientes.service';
import { PatronDesbloqueoComponent } from '../../../shared/components/patron-desbloqueo/patron-desbloqueo';
import { CamaraEvidenciaComponent } from '../../../shared/components/camara-evidencia/camara-evidencia';

@Component({
  selector: 'app-nueva-orden',
  standalone: true,
  imports: [CommonModule, FormsModule, PatronDesbloqueoComponent, CamaraEvidenciaComponent],
  templateUrl: './nueva-orden.html',
  styleUrl: './nueva-orden.css'
})
export class NuevaOrdenComponent implements OnInit, OnChanges {
  private ordenesService = inject(OrdenesService);
  private consultasService = inject(ConsultasService);

  @Input() clientePrecargado: Cliente | null = null;
  @Output() clientePrecargadoUsado = new EventEmitter<void>();
  @Output() ordenRegistrada = new EventEmitter<any>();
  @ViewChild('inputDoc') inputDocRef?: ElementRef<HTMLInputElement>;

  form = this.crearFormularioVacio();
  private docClienteVinculado = '';

  fotos: File[] = [];
  mostrarCamara = signal(true);

  buscandoDoc = signal(false);
  estadoBusquedaDoc = signal<{ texto: string; tipo: 'ok' | 'info' } | null>(null);
  guardando = signal(false);
  error = signal('');
  avisoLimpieza = signal(false);

  // Checklist visual de ingreso y fallas frecuentes
  checklistSeleccionado = signal<string[]>([]);
  ordenesActivasCache = signal<any[]>([]);
  imeiDuplicado = signal<any>(null);

  // Modal personalizado de confirmación (IMEI duplicado / Limpiar formulario)
  alertaModal = signal<{
    icono: string;
    titulo: string;
    mensaje: string;
    detalle?: string;
    textoConfirmar: string;
    variante: 'warning' | 'neutral';
    onConfirmar: () => void;
  } | null>(null);

  readonly fallasRapidas = [
    'Cambio de pantalla',
    'No carga / Pin de carga',
    'Cambio de batería',
    'Mojado / Humedad',
    'No enciende',
    'Software / Cuenta',
    'Sin señal / WiFi',
    'Audio / Micrófono'
  ];

  readonly opcionesChecklist = [
    'Enciende',
    'No enciende',
    'Táctil OK',
    'Tapa/Marco roto',
    'Con chip/SIM',
    'Con microSD',
    'Rastros de humedad',
    'Sin cargador'
  ];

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
    claveEquipo: string;
    patronDesbloqueo: string;
  } | null>(null);

  ngOnInit() {
    this.cargarOrdenesActivasParaValidacion();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['clientePrecargado'] && this.clientePrecargado) {
      this.aplicarClientePrecargado(this.clientePrecargado);
    }
  }

  private aplicarClientePrecargado(cli: Cliente) {
    const tipoDoc =
      cli.tipo_doc_codigo === '6' || cli.tipo_doc_codigo === '4'
        ? cli.tipo_doc_codigo
        : '1';
    const doc = (cli.numero_documento || '').trim();

    this.form.cliente_id = cli.id ?? null;
    this.docClienteVinculado = this.form.cliente_id ? doc : '';
    this.form.tipo_doc_codigo = tipoDoc;
    this.form.numero_documento = doc;
    this.form.nombres = tipoDoc === '6' ? '' : (cli.nombres || '');
    this.form.apellido_paterno = tipoDoc === '6' ? '' : (cli.apellido_paterno || '');
    this.form.apellido_materno = tipoDoc === '6' ? '' : (cli.apellido_materno || '');
    this.form.razon_social = tipoDoc === '6' ? (cli.razon_social || '') : '';
    this.form.telefono = cli.telefono || '';
    this.form.email = cli.email || '';

    this.error.set('');
    this.estadoBusquedaDoc.set({
      texto:
        cli.activo === false
          ? 'Cliente precargado desde Directorio (inactivo).'
          : '✓ Cliente cargado desde Directorio',
      tipo: cli.activo === false ? 'info' : 'ok'
    });

    queueMicrotask(() => this.clientePrecargadoUsado.emit());
  }

  private cargarOrdenesActivasParaValidacion() {
    this.ordenesService.listarOrdenes('', '').subscribe({
      next: (res: any) => {
        const lista = res.ordenes || res.datos || (Array.isArray(res) ? res : []);
        this.ordenesActivasCache.set(lista);
        this.verificarImeiDuplicado();
      },
      error: () => {}
    });
  }

  verificarImeiDuplicado(valor?: string) {
    const raw = valor !== undefined ? valor : this.form.serie_imei;
    const imeiLimpio = (raw || '').replace(/[\s-]+/g, '').toLowerCase();

    if (imeiLimpio.length < 6) {
      this.imeiDuplicado.set(null);
      return;
    }

    const encontrada =
      this.ordenesActivasCache().find(o => {
        const est = String(o.estado || '').toLowerCase();
        const activa =
          est !== 'entregado' &&
          est !== 'entregada' &&
          est !== 'finalizado' &&
          est !== 'finalizada' &&
          est !== 'cancelado' &&
          est !== 'cancelada';
        const imeiOrden = String(o.serie_imei || '').replace(/[\s-]+/g, '').toLowerCase();
        return activa && imeiOrden === imeiLimpio;
      }) || null;

    this.imeiDuplicado.set(encontrada);
  }

  crearFormularioVacio() {
    return {
      cliente_id: null as number | null,
      tipo_doc_codigo: '1',
      numero_documento: '',
      nombres: '',
      apellido_paterno: '',
      apellido_materno: '',
      razon_social: '',
      telefono: '',
      email: '',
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

  cerrarAlertaModal() {
    this.alertaModal.set(null);
  }

  nuevaOrdenLimpiar(pedirConfirmacion = true) {
    const tieneDatos =
      !!this.form.numero_documento.trim() ||
      !!this.form.nombres.trim() ||
      !!this.form.razon_social.trim() ||
      !!this.form.modelo.trim() ||
      !!this.form.falla_reportada.trim() ||
      this.fotos.length > 0 ||
      this.checklistSeleccionado().length > 0;

    if (pedirConfirmacion && tieneDatos) {
      this.alertaModal.set({
        icono: '🧹',
        titulo: '¿Limpiar todos los campos?',
        mensaje: 'Se borrarán los datos ingresados del cliente, equipo y fotos cargadas para iniciar una nueva orden.',
        textoConfirmar: 'Sí, limpiar formulario',
        variante: 'neutral',
        onConfirmar: () => {
          this.cerrarAlertaModal();
          this.ejecutarLimpiezaFormulario();
        }
      });
      return;
    }

    this.ejecutarLimpiezaFormulario();
  }

  private ejecutarLimpiezaFormulario() {
    this.form = this.crearFormularioVacio();
    this.docClienteVinculado = '';
    this.fotos = [];
    this.checklistSeleccionado.set([]);
    this.estadoBusquedaDoc.set(null);
    this.imeiDuplicado.set(null);
    this.error.set('');

    this.mostrarCamara.set(false);
    setTimeout(() => {
      this.mostrarCamara.set(true);
      this.inputDocRef?.nativeElement?.focus();
    }, 0);

    this.avisoLimpieza.set(true);
    setTimeout(() => this.avisoLimpieza.set(false), 2200);
  }

  onTipoDocChange() {
    this.estadoBusquedaDoc.set(null);
    this.form.cliente_id = null;
    this.docClienteVinculado = '';

    if (this.form.tipo_doc_codigo === '6') {
      this.form.nombres = '';
      this.form.apellido_paterno = '';
      this.form.apellido_materno = '';
    } else {
      this.form.razon_social = '';
    }
  }

  buscarDocumento() {
    const doc = this.form.numero_documento.trim().replace(/\s+/g, '');
    if (!doc) {
      this.estadoBusquedaDoc.set({ texto: 'Ingresa un DNI o RUC para buscar.', tipo: 'info' });
      return;
    }

    if (doc === '00000000') {
      this.form.cliente_id = null;
      this.docClienteVinculado = '';
      this.estadoBusquedaDoc.set({
        texto: 'El documento 00000000 está reservado para CLIENTES VARIOS.',
        tipo: 'info'
      });
      return;
    }

    if (doc.length === 11) {
      this.form.tipo_doc_codigo = '6';
    } else if (doc.length === 8) {
      this.form.tipo_doc_codigo = '1';
    }

    if (!/^\d{8}$/.test(doc) && !/^\d{11}$/.test(doc)) {
      this.estadoBusquedaDoc.set({
        texto: 'La búsqueda automática aplica a DNI (8 dígitos) o RUC (11 dígitos).',
        tipo: 'info'
      });
      return;
    }

    this.form.numero_documento = doc;
    this.buscandoDoc.set(true);
    this.estadoBusquedaDoc.set(null);
    this.error.set('');

    this.consultasService.buscarDocumento(doc).subscribe({
      next: (res) => {
        this.buscandoDoc.set(false);
        const d = res?.datos;

        if (!res?.ok || !d) {
          this.form.cliente_id = null;
          this.docClienteVinculado = '';
          this.estadoBusquedaDoc.set({
            texto: res?.mensaje || 'Sin resultados automáticos. Completa los datos manualmente.',
            tipo: 'info'
          });
          return;
        }

        if (d.reservado || d.numero_documento === '00000000') {
          this.form.cliente_id = null;
          this.docClienteVinculado = '';
          this.estadoBusquedaDoc.set({
            texto: 'El documento 00000000 está reservado para CLIENTES VARIOS.',
            tipo: 'info'
          });
          return;
        }

        if (d.nombres || d.razon_social) {
          this.form.nombres = d.nombres || '';
          this.form.apellido_paterno = d.apellido_paterno || '';
          this.form.apellido_materno = d.apellido_materno || '';
          this.form.razon_social = d.razon_social || '';
          if (d.telefono) this.form.telefono = d.telefono;
          if (d.email) this.form.email = d.email;

          if (res.origen === 'local' && d.id) {
            this.form.cliente_id = d.id;
            this.docClienteVinculado = doc;
            this.estadoBusquedaDoc.set({
              texto:
                d.activo === false
                  ? 'Cliente encontrado en tu taller (actualmente inactivo).'
                  : '✓ Cliente encontrado en tu taller',
              tipo: d.activo === false ? 'info' : 'ok'
            });
          } else {
            this.form.cliente_id = null;
            this.docClienteVinculado = '';
            this.estadoBusquedaDoc.set({
              texto: doc.length === 11 ? '✓ Datos cargados desde SUNAT' : '✓ Datos cargados desde RENIEC',
              tipo: 'ok'
            });
          }
        } else {
          this.form.cliente_id = null;
          this.docClienteVinculado = '';
          this.estadoBusquedaDoc.set({
            texto: 'Sin resultados automáticos. Completa los datos manualmente.',
            tipo: 'info'
          });
        }
      },
      error: (err) => {
        this.buscandoDoc.set(false);
        this.estadoBusquedaDoc.set({
          texto: err?.error?.mensaje || 'No se pudo consultar en línea. Puedes llenar los datos manualmente.',
          tipo: 'info'
        });
      }
    });
  }

  agregarFallaRapida(falla: string) {
    const actual = (this.form.falla_reportada || '').trim();
    if (!actual) {
      this.form.falla_reportada = falla;
      return;
    }
    if (actual.toLowerCase().includes(falla.toLowerCase())) return;
    this.form.falla_reportada = `${actual}, ${falla}`;
  }

  toggleChecklist(item: string) {
    this.checklistSeleccionado.update(lista =>
      lista.includes(item) ? lista.filter(x => x !== item) : [...lista, item]
    );
  }

  aplicarAdelantoRapido(porcentaje: number) {
    const total = Math.max(0, Number(this.form.costo_total || 0));
    this.form.adelanto = Number(((total * porcentaje) / 100).toFixed(2));
  }

  obtenerSaldoActual(): number {
    const total = Math.max(0, Number(this.form.costo_total || 0));
    const adelanto = Math.max(0, Number(this.form.adelanto || 0));
    return Math.max(0, total - adelanto);
  }

  onFotosChange(archivos: File[]) {
    this.fotos = archivos;
  }

  registrarOrden() {
    if (!this.form.numero_documento.trim() || !this.form.modelo.trim() || !this.form.falla_reportada.trim()) {
      this.error.set('Completa el documento del cliente, el modelo del equipo y la falla reportada.');
      return;
    }

    const total = Math.max(0, Number(this.form.costo_total || 0));
    const adelanto = Math.max(0, Number(this.form.adelanto || 0));
    if (adelanto > total && total > 0) {
      this.error.set('El adelanto no puede ser mayor al costo estimado.');
      return;
    }

    this.verificarImeiDuplicado();
    const duplicado = this.imeiDuplicado();
    if (duplicado) {
      this.alertaModal.set({
        icono: '⚠️',
        titulo: 'IMEI / Serie ya registrado en taller',
        mensaje: 'Este equipo ya cuenta con una orden abierta en servicio. ¿Deseas registrar una nueva orden de todas formas?',
        detalle: `Orden ${duplicado.codigo_tracking} · ${duplicado.modelo} (${String(duplicado.estado || 'recibido').replace('_', ' ').toUpperCase()})`,
        textoConfirmar: 'Registrar de todas formas',
        variante: 'warning',
        onConfirmar: () => {
          this.cerrarAlertaModal();
          this.ejecutarRegistroOrden();
        }
      });
      return;
    }

    this.ejecutarRegistroOrden();
  }

  private ejecutarRegistroOrden() {
    const total = Math.max(0, Number(this.form.costo_total || 0));
    const adelanto = Math.max(0, Number(this.form.adelanto || 0));
    const docActual = this.form.numero_documento.trim();

    this.guardando.set(true);
    this.error.set('');

    const checklist = this.checklistSeleccionado();
    const obsTexto = (this.form.observaciones || '').trim();
    const observacionesFinal = [
      checklist.length ? `Checklist: ${checklist.join(', ')}` : '',
      obsTexto
    ]
      .filter(Boolean)
      .join(' | ');

    // Solo enviar cliente_id si el documento no fue cambiado manualmente después de precargar/buscar
    const clienteIdValido =
      this.form.cliente_id && this.docClienteVinculado === docActual
        ? this.form.cliente_id
        : null;

    const { cliente_id: _ignorado, ...restoForm } = this.form;
    const payload = {
      ...restoForm,
      numero_documento: docActual,
      telefono: (this.form.telefono || '').trim(),
      email: (this.form.email || '').trim(),
      modelo: this.form.modelo.trim(),
      color: (this.form.color || '').trim(),
      serie_imei: (this.form.serie_imei || '').trim(),
      falla_reportada: this.form.falla_reportada.trim(),
      observaciones: observacionesFinal,
      costo_total: total,
      adelanto
    };

    const formData = new FormData();
    if (clienteIdValido) {
      formData.append('cliente_id', String(clienteIdValido));
    }
    Object.entries(payload).forEach(([key, value]) => {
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
    const claveEquipo = this.form.clave_equipo || '';
    const patronDesbloqueo = this.form.patron_desbloqueo || '';

    this.ordenesService.crearOrden(formData).subscribe({
      next: (res: any) => {
        this.guardando.set(false);

        if (res.qr) {
          this.ordenCreada.set({
            orden: res.orden,
            qr: res.qr,
            telefonoCliente,
            nombreCliente,
            claveEquipo,
            patronDesbloqueo
          });
        }

        if (res.orden) {
          this.ordenesActivasCache.update(prev => [res.orden, ...prev]);
        }

        const advertencias: string[] = Array.isArray(res.advertencias) ? res.advertencias : [];
        this.ejecutarLimpiezaFormulario();
        if (advertencias.length > 0) {
          this.error.set(advertencias.join(' '));
        }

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
    this.ejecutarLimpiezaFormulario();
  }

  private escaparHtml(valor: unknown): string {
    return String(valor ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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
            width: 74mm;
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

  imprimirEtiquetaEquipoCreada() {
    const data = this.ordenCreada();
    if (!data) return;

    const clave = this.escaparHtml(data.claveEquipo || data.orden.clave_equipo || 'Sin PIN');
    const patronRaw = data.patronDesbloqueo || data.orden.patron_desbloqueo;
    const patron = patronRaw ? this.escaparHtml(patronRaw) : '';
    const tracking = this.escaparHtml(data.qr.codigo_tracking);
    const modelo = this.escaparHtml(data.orden.modelo);
    const cliente = this.escaparHtml(data.nombreCliente);
    const falla = this.escaparHtml(data.orden.falla_reportada || '—');

    const ventana = window.open('', '_blank', 'width=260,height=180');
    if (!ventana) return;

    ventana.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Etiqueta ${tracking}</title>
        <style>
          @page { size: 50mm 25mm; margin: 1mm; }
          * { box-sizing: border-box; color: #000; }
          body {
            margin: 0; padding: 1mm;
            width: 48mm; height: 23mm;
            font-family: Arial, sans-serif;
            font-size: 8px; line-height: 1.2;
            overflow: hidden;
          }
          .top { display: flex; justify-content: space-between; font-weight: 800; font-size: 9px; border-bottom: 1px solid #000; padding-bottom: 1px; margin-bottom: 2px; }
          .row { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 1px; }
          .clave { font-weight: 700; margin-top: 2px; border-top: 1px dashed #000; padding-top: 1px; }
        </style>
      </head>
      <body>
        <div class="top">
          <span>${tracking}</span>
          <span>${modelo}</span>
        </div>
        <div class="row"><strong>Cli:</strong> ${cliente}</div>
        <div class="row"><strong>Falla:</strong> ${falla}</div>
        <div class="row clave">PIN: ${clave} ${patron ? '| Patrón: ' + patron : ''}</div>
        <script>
          window.onload = function() { window.focus(); window.print(); window.close(); };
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
    let numero = tel;
    if (numero && !numero.startsWith('51') && numero.length <= 9) {
      numero = `51${numero}`;
    }

    const texto = `Hola ${data.nombreCliente}, tu equipo (${data.orden.modelo}) fue registrado con la orden *${data.qr.codigo_tracking}*.\n\nPuedes ver el estado en tiempo real aquí:\n${data.qr.url_consulta}`;

    const url = numero
      ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`;

    window.open(url, '_blank', 'noopener,noreferrer');
  }
}