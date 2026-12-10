import { Component, EventEmitter, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrdenesService } from '../../../core/services/ordenes.service';
import { PatronDesbloqueoComponent } from '../../../shared/components/patron-desbloqueo/patron-desbloqueo';

@Component({
  selector: 'app-lista-ordenes',
  standalone: true,
  imports: [CommonModule, FormsModule, PatronDesbloqueoComponent],
  templateUrl: './lista-ordenes.html',
  styleUrl: './lista-ordenes.css'
})
export class ListaOrdenesComponent implements OnInit {
  private ordenesService = inject(OrdenesService);

  @Output() cobrarOrden = new EventEmitter<any>();

  ordenes = signal<any[]>([]);
  cargando = signal(false);
  error = signal('');

  buscar = '';
  estadoFiltro = '';

  ordenDetalle = signal<any>(null);
  fotoAmpliada = signal<string | null>(null);
  actualizandoId = signal<number | null>(null);

  readonly estados = [
    { valor: 'recibido', label: 'Recibido' },
    { valor: 'en_diagnostico', label: 'En Diagnóstico' },
    { valor: 'esperando_repuesto', label: 'Esperando Repuesto' },
    { valor: 'en_reparacion', label: 'En Reparación' },
    { valor: 'listo', label: 'Listo para Entrega' },
    { valor: 'entregado', label: 'Entregado' },
    { valor: 'cancelado', label: 'Cancelado' }
  ];

  ngOnInit() {
    this.cargarOrdenes();
  }

  cargarOrdenes() {
    this.cargando.set(true);
    this.error.set('');

    this.ordenesService.listarOrdenes(this.buscar.trim(), this.estadoFiltro).subscribe({
      next: (res: any) => {
        this.cargando.set(false);
        this.ordenes.set(res.ordenes || res.datos || (Array.isArray(res) ? res : []));
      },
      error: (err: any) => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje || 'Error al cargar las órdenes');
      }
    });
  }

  cambiarEstado(orden: any, nuevoEstado: string) {
    this.actualizandoId.set(orden.id);
    const formData = new FormData();
    formData.append('estado', nuevoEstado);

    this.ordenesService.actualizarEstado(orden.id, formData).subscribe({
      next: () => {
        this.actualizandoId.set(null);
        orden.estado = nuevoEstado;
      },
      error: (err: any) => {
        this.actualizandoId.set(null);
        alert(err.error?.mensaje || 'No se pudo actualizar el estado');
        this.cargarOrdenes();
      }
    });
  }

  abrirDetalle(orden: any) {
    this.ordenDetalle.set(orden);
  }

  cerrarDetalle() {
    this.ordenDetalle.set(null);
    this.fotoAmpliada.set(null);
  }

  irACobrar(orden: any) {
    this.cobrarOrden.emit(orden);
  }

  obtenerNombreCliente(orden: any): string {
    const c = orden.clientes || orden.cliente;
    if (!c) return orden.cliente_nombre || 'Cliente general';
    if (c.razon_social) return c.razon_social;
    return [c.nombres, c.apellido_paterno, c.apellido_materno].filter(Boolean).join(' ') || 'Sin nombre';
  }

  obtenerTelefonoCliente(orden: any): string {
    return orden.clientes?.telefono || orden.cliente?.telefono || orden.telefono || '';
  }

  obtenerPagado(orden: any): number {
    return Number(orden.total_pagado ?? orden.adelanto ?? 0);
  }

  obtenerSaldo(orden: any): number {
    const total = Number(orden.costo_total || 0);
    return Math.max(0, total - this.obtenerPagado(orden));
  }

  obtenerFotos(orden: any): string[] {
    if (!orden) return [];
    const lista = orden.orden_evidencias || orden.fotos || [];
    if (!Array.isArray(lista)) return [];

    return lista
      .map((item: any) =>
        typeof item === 'string'
          ? item
          : item?.foto_url || item?.url_foto || item?.url || ''
      )
      .filter((url: string) => !!url);
  }

  // ==========================================
  // ACCIONES DE MOSTRADOR
  // ==========================================

  enviarWhatsAppEstado(orden: any) {
    const tel = (this.obtenerTelefonoCliente(orden) || '').replace(/\D/g, '');
    const numero = tel.length === 9 ? `51${tel}` : tel;
    const nombre = this.obtenerNombreCliente(orden);
    const urlConsulta = `${window.location.origin}/consulta/${orden.codigo_tracking}`;
    const saldo = Number(this.obtenerSaldo(orden) || 0).toFixed(2);

    let texto = '';

    if (orden.estado === 'listo') {
      texto = `Hola ${nombre}, ¡buenas noticias! Tu equipo (${orden.modelo}) de la orden *${orden.codigo_tracking}* ya está *LISTO* para recoger.\n\nSaldo pendiente: *S/ ${saldo}*\n\nPuedes ver los detalles aquí:\n${urlConsulta}`;
    } else if (orden.estado === 'esperando_repuesto') {
      texto = `Hola ${nombre}, te informamos que tu equipo (${orden.modelo}) - orden *${orden.codigo_tracking}* se encuentra *en espera de repuesto*. Te avisaremos apenas esté listo.\n\nSeguimiento:\n${urlConsulta}`;
    } else if (orden.estado === 'entregado') {
      texto = `Hola ${nombre}, gracias por confiar en nosotros. Tu equipo (${orden.modelo}) - orden *${orden.codigo_tracking}* fue entregado.\n\nResumen de servicio:\n${urlConsulta}`;
    } else {
      texto = `Hola ${nombre}, te compartimos el enlace de seguimiento de tu equipo (${orden.modelo}) - orden *${orden.codigo_tracking}* (Estado: ${(orden.estado || 'recibido').replace('_', ' ').toUpperCase()}):\n${urlConsulta}`;
    }

    const url = numero
      ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`;

    window.open(url, '_blank');
  }

  reimprimirTicket(orden: any) {
    const nombre = this.obtenerNombreCliente(orden);
    const urlConsulta = `${window.location.origin}/consulta/${orden.codigo_tracking}`;
    const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(urlConsulta)}`;
    const costo = Number(orden.costo_total || 0).toFixed(2);
    const pagado = Number(this.obtenerPagado(orden) || 0).toFixed(2);
    const saldo = Number(this.obtenerSaldo(orden) || 0).toFixed(2);
    const fecha = orden.fecha_ingreso
      ? new Date(orden.fecha_ingreso).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })
      : '';

    const ventana = window.open('', '_blank', 'width=360,height=650');
    if (!ventana) return;

    ventana.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Ticket ${orden.codigo_tracking}</title>
        <style>
          @page { margin: 2mm; }
          * { box-sizing: border-box; color: #000; }
          body {
            margin: 0; padding: 2mm; width: 74mm;
            font-family: 'Courier New', Courier, monospace;
            font-size: 11px; line-height: 1.3; text-align: center;
          }
          h2 { margin: 0 0 2px; font-size: 14px; font-weight: 800; text-transform: uppercase; }
          p { margin: 1px 0; font-size: 10px; }
          .codigo { font-size: 14px; font-weight: 800; margin: 3px 0; }
          .linea { border-top: 1px dashed #000; margin: 5px 0; }
          .bloque { text-align: left; font-size: 11px; }
          .fila { display: flex; justify-content: space-between; gap: 6px; margin-bottom: 3px; }
          .fila strong { text-align: right; }
          .saldo { border-top: 1px solid #000; padding-top: 4px; margin-top: 4px; font-size: 12px; }
          .qr-box { margin: 8px 0; }
          .qr-box img { width: 130px; height: 130px; }
          .condiciones { text-align: left; font-size: 9px; margin: 4px 0 10px; }
          .firma { margin-top: 22px; border-top: 1px solid #000; width: 80%; margin-left: auto; margin-right: auto; padding-top: 3px; font-size: 9px; }
        </style>
      </head>
      <body>
        <h2>${orden.talleres?.nombre_comercial || 'SERVICIO TÉCNICO'}</h2>
        ${orden.talleres?.direccion ? `<p>${orden.talleres.direccion}</p>` : ''}
        ${orden.talleres?.telefono ? `<p>Tel: ${orden.talleres.telefono}</p>` : ''}
        <div class="linea"></div>
        <p><strong>COPIA DE RECEPCIÓN</strong></p>
        <div class="codigo">${orden.codigo_tracking}</div>
        <p>${fecha}</p>
        <div class="linea"></div>

        <div class="bloque">
          <div class="fila"><span>Cliente:</span><strong>${nombre}</strong></div>
          <div class="fila"><span>Equipo:</span><strong>${orden.modelo} ${orden.color ? '(' + orden.color + ')' : ''}</strong></div>
          ${orden.serie_imei ? `<div class="fila"><span>IMEI:</span><span>${orden.serie_imei}</span></div>` : ''}
          <div><span>Falla:</span> <strong>${orden.falla_reportada || '—'}</strong></div>
        </div>

        <div class="linea"></div>
        <div class="bloque">
          <div class="fila"><span>Total:</span><span>S/ ${costo}</span></div>
          <div class="fila"><span>Pagado:</span><span>S/ ${pagado}</span></div>
          <div class="fila saldo"><span>SALDO:</span><strong>S/ ${saldo}</strong></div>
        </div>
        <div class="linea"></div>

        <div class="qr-box">
          <img src="${qrImgUrl}" alt="QR" />
          <p>Escanea para ver el estado de tu equipo</p>
        </div>

        <p class="condiciones">
          • Presentar este ticket o DNI para recoger el equipo.<br/>
          • No nos responsabilizamos por pérdida de datos.<br/>
          • Pasados 30 días de "Listo" no habrá lugar a reclamo.
        </p>
        <div class="firma">Firma de Conformidad</div>
        <script>
          window.onload = function() { window.focus(); window.print(); window.close(); };
        </script>
      </body>
      </html>
    `);
    ventana.document.close();
  }

  imprimirEtiquetaEquipo(orden: any) {
    const nombre = this.obtenerNombreCliente(orden);
    const clave = orden.clave_patron || orden.clave_equipo || 'Sin PIN';
    const patron = orden.patron_desbloqueo ? `Patrón: ${orden.patron_desbloqueo}` : '';

    const ventana = window.open('', '_blank', 'width=260,height=180');
    if (!ventana) return;

    ventana.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Etiqueta ${orden.codigo_tracking}</title>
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
          <span>${orden.codigo_tracking}</span>
          <span>${orden.modelo}</span>
        </div>
        <div class="row"><strong>Cli:</strong> ${nombre}</div>
        <div class="row"><strong>Falla:</strong> ${orden.falla_reportada || '—'}</div>
        <div class="row clave">PIN: ${clave} ${patron ? '| ' + patron : ''}</div>
        <script>
          window.onload = function() { window.focus(); window.print(); window.close(); };
        </script>
      </body>
      </html>
    `);
    ventana.document.close();
  }
}