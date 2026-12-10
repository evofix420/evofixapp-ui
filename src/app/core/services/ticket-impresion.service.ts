import { Injectable } from '@angular/core';

export interface DatosTallerTicket {
  nombre_comercial?: string;
  ruc?: string;
  direccion?: string;
  telefono?: string;
  logo_url?: string;
}

export interface ItemVentaTicket {
  descripcion: string;
  cantidad: number;
  precio_unitario: number;
  subtotal?: number;
}

export interface DatosVentaTicket {
  tipo_comprobante: 'ticket' | 'nota_venta' | 'boleta' | 'factura' | string;
  serie?: string;
  numero?: string | number;
  fecha?: string | Date;
  cliente_doc?: string;
  cliente_nombre?: string;
  metodo_pago?: string;
  items: ItemVentaTicket[];
  descuento?: number;
  total: number;
  efectivo_recibido?: number;
  vuelto?: number;
  codigo_tracking?: string;
}

@Injectable({ providedIn: 'root' })
export class TicketImpresionService {

  imprimirComprobante(venta: DatosVentaTicket, taller: DatosTallerTicket = {}) {
    const tipoNorm = (venta.tipo_comprobante || 'ticket').toLowerCase();
    const esFactura = tipoNorm.includes('factura');
    const esBoleta = tipoNorm.includes('boleta');
    const esElectronico = esFactura || esBoleta;

    // Título y serie por defecto
    let tituloDoc = 'NOTA DE VENTA / TICKET';
    let serie = venta.serie || 'NV01';
    let codigoTipoSunat = '00';

    if (esFactura) {
      tituloDoc = 'FACTURA ELECTRÓNICA';
      serie = venta.serie || 'F001';
      codigoTipoSunat = '01';
    } else if (esBoleta) {
      tituloDoc = 'BOLETA DE VENTA ELECTRÓNICA';
      serie = venta.serie || 'B001';
      codigoTipoSunat = '03';
    }

    const correlativo = String(venta.numero || '1').padStart(6, '0');
    const numeroCompleto = `${serie}-${correlativo}`;

    const fechaObj = venta.fecha ? new Date(venta.fecha) : new Date();
    const fechaTexto = fechaObj.toLocaleString('es-PE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    const fechaSunat = fechaObj.toISOString().split('T')[0];

    // Cálculos de montos (IGV 18% incluido en el precio en Perú)
    const total = Number(venta.total || 0);
    const descuento = Number(venta.descuento || 0);
    const opGravada = esElectronico ? total / 1.18 : total;
    const igv = esElectronico ? total - opGravada : 0;

    // Cliente
    const docCliente = (venta.cliente_doc || '').trim() || (esFactura ? '—' : '00000000');
    const tipoDocCliente = docCliente.length === 11 ? '6' : (docCliente.length === 8 ? '1' : '0');
    const etiquetaDoc = docCliente.length === 11 ? 'RUC' : 'DNI';
    const nombreCliente = (venta.cliente_nombre || '').trim() || 'CLIENTES VARIOS';

    // QR: Formato SUNAT para Boleta/Factura, o tracking si es ticket
    const rucTaller = taller.ruc || '00000000000';
    const dataQr = esElectronico
      ? `${rucTaller}|${codigoTipoSunat}|${serie}|${correlativo}|${igv.toFixed(2)}|${total.toFixed(2)}|${fechaSunat}|${tipoDocCliente}|${docCliente}|`
      : `TICKET:${numeroCompleto}|TOTAL:S/${total.toFixed(2)}|FECHA:${fechaSunat}`;

    const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(dataQr)}`;

    // Filas de productos / servicios
    const filasItems = (venta.items || [])
      .map((item) => {
        const cant = Number(item.cantidad || 1);
        const pu = Number(item.precio_unitario || 0);
        const imp = Number(item.subtotal ?? cant * pu);
        return `
          <tr>
            <td class="col-cant">${cant}</td>
            <td class="col-desc">${item.descripcion}</td>
            <td class="col-num">${pu.toFixed(2)}</td>
            <td class="col-num">${imp.toFixed(2)}</td>
          </tr>
        `;
      })
      .join('');

    const ventana = window.open('', '_blank', 'width=360,height=700');
    if (!ventana) return;

    ventana.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>${tituloDoc} ${numeroCompleto}</title>
        <style>
          @page { margin: 2mm; }
          * { box-sizing: border-box; color: #000; }
          body {
            margin: 0;
            padding: 2mm;
            width: 74mm; /* Cambia a 54mm si tu ticketera es de 58mm */
            font-family: 'Courier New', Courier, monospace;
            font-size: 11px;
            line-height: 1.28;
          }
          .center { text-align: center; }
          .right { text-align: right; }
          .bold { font-weight: 700; }
          .logo { width: 58px; height: 58px; object-fit: contain; margin-bottom: 4px; }
          h2 { margin: 0 0 2px; font-size: 14px; font-weight: 800; text-transform: uppercase; }
          p { margin: 1px 0; font-size: 10px; }
          .linea { border-top: 1px dashed #000; margin: 5px 0; }
          .linea-solida { border-top: 1px solid #000; margin: 4px 0; }
          .box-doc {
            border: 1px solid #000;
            padding: 4px 2px;
            margin: 5px 0;
            text-align: center;
          }
          .box-doc .titulo { font-size: 11px; font-weight: 800; }
          .box-doc .numero { font-size: 13px; font-weight: 800; letter-spacing: 0.5px; }
          .info-row { display: flex; justify-content: space-between; gap: 4px; font-size: 10px; margin-bottom: 2px; }
          .info-row strong { text-align: right; }
          table { width: 100%; border-collapse: collapse; margin: 4px 0; font-size: 10px; }
          th { border-bottom: 1px solid #000; padding: 2px 0; text-align: left; font-size: 9.5px; }
          td { padding: 3px 0; vertical-align: top; }
          .col-cant { width: 12%; text-align: center; }
          .col-desc { width: 48%; padding-right: 4px; }
          .col-num { width: 20%; text-align: right; white-space: nowrap; }
          .totales { margin-top: 4px; font-size: 11px; }
          .tot-row { display: flex; justify-content: space-between; margin-bottom: 2px; }
          .tot-final { font-size: 13px; font-weight: 800; border-top: 1px solid #000; padding-top: 3px; margin-top: 3px; }
          .qr-box { text-align: center; margin: 8px 0 4px; }
          .qr-box img { width: 115px; height: 115px; }
          .legal { text-align: center; font-size: 9px; margin-top: 4px; line-height: 1.25; }
        </style>
      </head>
      <body>
        <!-- Cabecera del Taller -->
        <div class="center">
          ${taller.logo_url ? `<img src="${taller.logo_url}" class="logo" alt="Logo" />` : ''}
          <h2>${taller.nombre_comercial || 'SERVICIO TÉCNICO'}</h2>
          ${taller.ruc ? `<p class="bold">RUC: ${taller.ruc}</p>` : ''}
          ${taller.direccion ? `<p>${taller.direccion}</p>` : ''}
          ${taller.telefono ? `<p>Tel: ${taller.telefono}</p>` : ''}
        </div>

        <!-- Tipo y Serie del Comprobante -->
        <div class="box-doc">
          <div class="titulo">${tituloDoc}</div>
          <div class="numero">${numeroCompleto}</div>
        </div>

        <!-- Datos de emisión y cliente -->
        <div class="info-row"><span>Fecha:</span><span>${fechaTexto}</span></div>
        <div class="info-row"><span>${etiquetaDoc}:</span><span>${docCliente}</span></div>
        <div class="info-row"><span>Cliente:</span><strong>${nombreCliente}</strong></div>
        <div class="info-row"><span>Pago:</span><span>${(venta.metodo_pago || 'Efectivo').toUpperCase()}</span></div>
        ${venta.codigo_tracking ? `<div class="info-row"><span>Orden:</span><strong>${venta.codigo_tracking}</strong></div>` : ''}

        <div class="linea"></div>

        <!-- Detalle de ítems -->
        <table>
          <thead>
            <tr>
              <th class="col-cant">CANT</th>
              <th class="col-desc">DESCRIPCIÓN</th>
              <th class="col-num">P.U.</th>
              <th class="col-num">IMP.</th>
            </tr>
          </thead>
          <tbody>
            ${filasItems}
          </tbody>
        </table>

        <div class="linea"></div>

        <!-- Totales -->
        <div class="totales">
          ${descuento > 0 ? `<div class="tot-row"><span>DESCUENTO:</span><span>- S/ ${descuento.toFixed(2)}</span></div>` : ''}
          ${
            esElectronico
              ? `
                <div class="tot-row"><span>OP. GRAVADA:</span><span>S/ ${opGravada.toFixed(2)}</span></div>
                <div class="tot-row"><span>I.G.V. (18%):</span><span>S/ ${igv.toFixed(2)}</span></div>
              `
              : ''
          }
          <div class="tot-row tot-final">
            <span>IMPORTE TOTAL:</span>
            <span>S/ ${total.toFixed(2)}</span>
          </div>
          ${
            venta.efectivo_recibido && venta.efectivo_recibido > 0
              ? `
                <div class="linea"></div>
                <div class="tot-row"><span>EFECTIVO RECIBIDO:</span><span>S/ ${Number(venta.efectivo_recibido).toFixed(2)}</span></div>
                <div class="tot-row bold"><span>VUELTO:</span><span>S/ ${Number(venta.vuelto || 0).toFixed(2)}</span></div>
              `
              : ''
          }
        </div>

        <!-- QR y Pie Legal -->
        <div class="qr-box">
          <img src="${qrImgUrl}" alt="QR Comprobante" />
        </div>

        <div class="legal">
          ${
            esElectronico
              ? `<p>Representación impresa de la ${tituloDoc}.<br/>Autorizado mediante Resolución de Superintendencia SUNAT.</p>`
              : `<p>Comprobante interno de control.<br/>Conserve este ticket para cualquier garantía o reclamo.</p>`
          }
          <p class="bold" style="margin-top: 6px;">¡Gracias por su compra!</p>
        </div>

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