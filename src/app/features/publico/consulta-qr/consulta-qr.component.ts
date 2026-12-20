import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { OrdenesService } from '../../../core/services/ordenes.service';
import { VentasService } from '../../../core/services/ventas.service';

interface ObservacionesParseadas {
  checklist: string[];
  notas: string;
}

interface EvidenciaVista {
  url: string;
  etapaKey: string;
  etapaLabel: string;
}

@Component({
  selector: 'app-consulta-qr',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './consulta-qr.component.html',
  styleUrl: './consulta-qr.component.css'
})
export class ConsultaQrComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private ordenesService = inject(OrdenesService);
  private ventasService = inject(VentasService);
  private routeSub?: Subscription;

  orden = signal<any>(null);
  ticket = signal<any>(null);
  cargando = signal(true);
  actualizando = signal(false);
  error = signal('');
  ultimaActualizacion = signal<Date | null>(null);
  avisoCopia = signal('');

  // Galería y Lightbox
  filtroEtapa = signal('todas');
  fotoActivaIndex = signal<number | null>(null);

  private codigoActual = '';
  private esTicketActual = false;

  readonly pasosStepper = [
    { numero: 1, label: 'Recibido' },
    { numero: 2, label: 'Revisión' },
    { numero: 3, label: 'Reparación' },
    { numero: 4, label: 'Listo' }
  ];

  evidenciasOrden = computed<EvidenciaVista[]>(() => {
    const ord = this.orden();
    const lista = ord?.orden_evidencias;
    if (!Array.isArray(lista)) return [];

    return lista
      .map((item: any) => {
        const url = item?.foto_url || item?.url_foto || item?.url || '';
        const etapaRaw = String(item?.etapa || 'recepcion').toLowerCase().trim();
        const etapaKey =
          etapaRaw === 'entrega'
            ? 'entrega'
            : etapaRaw === 'reparacion'
            ? 'reparacion'
            : 'recepcion';
        return {
          url,
          etapaKey,
          etapaLabel: this.etiquetaEtapa(etapaKey)
        };
      })
      .filter((e: EvidenciaVista) => !!e.url);
  });

  etapasDisponibles = computed(() => {
    const presentes = new Set(this.evidenciasOrden().map(e => e.etapaKey));
    const ordenPreferido = ['recepcion', 'reparacion', 'entrega'];
    return ordenPreferido
      .filter(key => presentes.has(key))
      .map(key => ({ key, label: this.etiquetaEtapa(key) }));
  });

  evidenciasFiltradas = computed<EvidenciaVista[]>(() => {
    const filtro = this.filtroEtapa();
    const todas = this.evidenciasOrden();
    if (filtro === 'todas') return todas;
    return todas.filter(e => e.etapaKey === filtro);
  });

  fotoAmpliada = computed<EvidenciaVista | null>(() => {
    const idx = this.fotoActivaIndex();
    const lista = this.evidenciasFiltradas();
    if (idx === null || idx < 0 || idx >= lista.length) return null;
    return lista[idx];
  });

  ngOnInit() {
    this.routeSub = this.route.paramMap.subscribe(params => {
      const codigo = decodeURIComponent(params.get('codigo') || '').trim();
      const esRutaTicket = this.route.snapshot.routeConfig?.path?.startsWith('ticket') ?? false;

      this.codigoActual = codigo;
      this.esTicketActual = esRutaTicket || this.esCodigoComprobante(codigo);
      this.orden.set(null);
      this.ticket.set(null);
      this.error.set('');
      this.filtroEtapa.set('todas');
      this.fotoActivaIndex.set(null);

      if (!codigo) {
        this.error.set('Código QR inválido o vacío.');
        this.cargando.set(false);
        return;
      }

      this.cargarRegistro(false);
    });
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    if (this.fotoActivaIndex() === null) return;

    if (event.key === 'Escape') {
      this.cerrarLightbox();
    } else if (event.key === 'ArrowRight') {
      this.siguienteFoto();
    } else if (event.key === 'ArrowLeft') {
      this.anteriorFoto();
    }
  }

  cargarRegistro(esRefresco = true) {
    if (!this.codigoActual) return;

    if (esRefresco) {
      this.actualizando.set(true);
    } else {
      this.cargando.set(true);
      this.error.set('');
    }

    if (this.esTicketActual) {
      this.ventasService.consultarPublico(this.codigoActual).subscribe({
        next: (res) => {
          if (res.ok && res.ticket) {
            this.ticket.set(res.ticket);
            this.ultimaActualizacion.set(new Date());
          } else {
            this.error.set('Comprobante no encontrado.');
          }
          this.cargando.set(false);
          this.actualizando.set(false);
        },
        error: (err) => {
          if (!esRefresco) {
            this.error.set(err.error?.mensaje || 'No se pudo verificar el comprobante.');
          }
          this.cargando.set(false);
          this.actualizando.set(false);
        }
      });
      return;
    }

    this.ordenesService.consultarPorTrackingPublico(this.codigoActual).subscribe({
      next: (res) => {
        if (res?.orden) {
          this.orden.set(res.orden);
          this.ultimaActualizacion.set(new Date());
          this.error.set('');
        } else if (!esRefresco) {
          this.error.set('Orden de servicio no encontrada.');
        }
        this.cargando.set(false);
        this.actualizando.set(false);
      },
      error: (err) => {
        if (!esRefresco) {
          this.error.set(err.error?.mensaje || 'No se pudo consultar la orden.');
        }
        this.cargando.set(false);
        this.actualizando.set(false);
      }
    });
  }

  private esCodigoComprobante(codigo: string): boolean {
    return codigo.includes('|') || /^[A-Z0-9]{4}-\d+$/i.test(codigo);
  }

  // ==========================================
  // FORMATEO DE TEXTOS, ESTADOS Y STEPPER
  // ==========================================

  formatearEstado(estado?: string): string {
    const clave = String(estado || 'recibido').toLowerCase().trim();
    const mapa: Record<string, string> = {
      recibido: 'Recibido',
      en_diagnostico: 'En Diagnóstico',
      esperando_repuesto: 'Esperando Repuesto',
      en_reparacion: 'En Reparación',
      listo: 'Listo para Entrega',
      entregado: 'Entregado',
      cancelado: 'Cancelado',
      no_reparado: 'No Reparado'
    };
    return mapa[clave] || clave.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }

  etiquetaEtapa(etapa?: string): string {
    const clave = String(etapa || 'recepcion').toLowerCase().trim();
    if (clave === 'entrega') return 'Entrega';
    if (clave === 'reparacion') return 'Reparación';
    return 'Recepción';
  }

  esEstadoEspecial(estado?: string): boolean {
    const e = String(estado || '').toLowerCase();
    return e === 'cancelado' || e === 'no_reparado';
  }

  nivelEstado(estado?: string): number {
    switch (String(estado || '').toLowerCase()) {
      case 'en_diagnostico':
      case 'esperando_repuesto':
        return 2;
      case 'en_reparacion':
        return 3;
      case 'listo':
      case 'entregado':
        return 4;
      default:
        return 1;
    }
  }

  esPasoCompletado(numeroPaso: number, estado?: string): boolean {
    const est = String(estado || '').toLowerCase();
    if (est === 'entregado') return true;
    return numeroPaso < this.nivelEstado(est);
  }

  esPasoActual(numeroPaso: number, estado?: string): boolean {
    const est = String(estado || '').toLowerCase();
    if (est === 'entregado') return false;
    return numeroPaso === this.nivelEstado(est);
  }

  porcentajeProgreso(estado?: string): number {
    const est = String(estado || '').toLowerCase();
    if (est === 'entregado' || est === 'listo') return 100;
    const nivel = this.nivelEstado(est);
    return Math.round(((nivel - 1) / 3) * 100);
  }

  obtenerAvisoEstado(ord: any): { clase: string; icono: string; titulo: string; texto: string } | null {
    const est = String(ord?.estado || '').toLowerCase();
    const saldo = this.obtenerSaldo(ord).toFixed(2);

    if (est === 'esperando_repuesto') {
      return {
        clase: 'aviso-repuesto',
        icono: '⏳',
        titulo: 'Esperando repuesto',
        texto: 'Tu equipo se encuentra en pausa mientras recibimos el repuesto necesario. Te notificaremos apenas continúe la reparación.'
      };
    }
    if (est === 'listo') {
      return {
        clase: 'aviso-listo',
        icono: '✅',
        titulo: '¡Tu equipo está listo para recoger!',
        texto:
          this.obtenerSaldo(ord) > 0
            ? `Acércate al taller con tu ticket o DNI. Saldo pendiente: S/ ${saldo}.`
            : 'Tu orden está pagada al completo. Acércate al taller con tu ticket o DNI para retirarlo.'
      };
    }
    if (est === 'entregado') {
      return {
        clase: 'aviso-entregado',
        icono: '📦',
        titulo: 'Equipo entregado',
        texto: 'Este servicio ha finalizado. Guarda este enlace como constancia de tu reparación.'
      };
    }
    if (est === 'cancelado') {
      return {
        clase: 'aviso-cancelado',
        icono: '✖️',
        titulo: 'Orden cancelada',
        texto: 'La reparación fue cancelada. Si necesitas más información, contáctanos por WhatsApp.'
      };
    }
    if (est === 'no_reparado') {
      return {
        clase: 'aviso-cancelado',
        icono: 'ℹ️',
        titulo: 'Equipo sin reparación',
        texto: 'No fue posible completar la reparación solicitada. Comunícate con el taller para coordinar el recojo.'
      };
    }
    return null;
  }

  obtenerNombreCliente(orden: any): string {
    const c = orden?.clientes;
    if (!c) return 'Cliente';
    if (c.razon_social) return c.razon_social;

    const nombres = String(c.nombres || '').trim();
    const paterno = String(c.apellido_paterno || '').trim();
    const materno = String(c.apellido_materno || '').trim();

    if (!nombres && !paterno && !materno) return 'Cliente';

    // Por privacidad en enlaces compartidos se abrevian los apellidos (ej: Raul H. P.)
    const formatearInicial = (ap: string) => (ap ? `${ap.charAt(0).toUpperCase()}.` : '');
    const nombreCapitalizado = nombres
      .toLowerCase()
      .replace(/\b\w/g, l => l.toUpperCase());

    return [nombreCapitalizado, formatearInicial(paterno), formatearInicial(materno)]
      .filter(Boolean)
      .join(' ');
  }

  parsearObservaciones(texto?: string): ObservacionesParseadas {
    if (!texto || !String(texto).trim()) {
      return { checklist: [], notas: '' };
    }

    const segmentos = String(texto)
      .split('|')
      .map(s => s.trim())
      .filter(Boolean);

    const checklist: string[] = [];
    const notas: string[] = [];

    for (const seg of segmentos) {
      if (/^checklist\s*:/i.test(seg)) {
        const items = seg
          .replace(/^checklist\s*:/i, '')
          .split(',')
          .map(i => i.trim())
          .filter(Boolean);
        checklist.push(...items);
      } else {
        notas.push(seg);
      }
    }

    return {
      checklist,
      notas: notas.join(' · ')
    };
  }

  // ==========================================
  // MONTOS Y PAGOS
  // ==========================================

  obtenerCostoTotal(ord: any): number {
    return Math.max(0, Number(ord?.costo_total || 0));
  }

  obtenerTotalPagado(ord: any): number {
    return Math.max(0, Number(ord?.total_pagado || 0));
  }

  obtenerSaldo(ord: any): number {
    if (ord?.saldo_pendiente !== undefined && ord?.saldo_pendiente !== null) {
      return Math.max(0, Number(ord.saldo_pendiente));
    }
    return Math.max(0, this.obtenerCostoTotal(ord) - this.obtenerTotalPagado(ord));
  }

  porcentajePagado(ord: any): number {
    const total = this.obtenerCostoTotal(ord);
    if (total <= 0) return 0;
    return Math.min(100, Math.round((this.obtenerTotalPagado(ord) / total) * 100));
  }

  // ==========================================
  // GALERÍA Y LIGHTBOX
  // ==========================================

  cambiarFiltroEtapa(etapa: string) {
    this.filtroEtapa.set(etapa);
    this.fotoActivaIndex.set(null);
  }

  abrirLightbox(index: number) {
    this.fotoActivaIndex.set(index);
  }

  cerrarLightbox() {
    this.fotoActivaIndex.set(null);
  }

  siguienteFoto() {
    const total = this.evidenciasFiltradas().length;
    const actual = this.fotoActivaIndex();
    if (actual === null || total <= 1) return;
    this.fotoActivaIndex.set((actual + 1) % total);
  }

  anteriorFoto() {
    const total = this.evidenciasFiltradas().length;
    const actual = this.fotoActivaIndex();
    if (actual === null || total <= 1) return;
    this.fotoActivaIndex.set((actual - 1 + total) % total);
  }

  // ==========================================
  // CONTACTO, MAPS, COMPARTIR E IMPRESIÓN
  // ==========================================

  private normalizarTelefonoPeru(tel?: string): string {
    const digitos = String(tel || '').replace(/\D/g, '');
    if (!digitos) return '';
    return digitos.length === 9 ? `51${digitos}` : digitos;
  }

  obtenerUrlWhatsAppOrden(ord: any, aprobarPresupuesto = false): string {
    const num = this.normalizarTelefonoPeru(ord?.talleres?.telefono);
    const tracking = ord?.codigo_tracking || '';
    const modelo = [ord?.marcas?.nombre, ord?.modelo].filter(Boolean).join(' ').trim();
    const total = this.obtenerCostoTotal(ord).toFixed(2);

    const mensaje = aprobarPresupuesto
      ? `Hola, apruebo el presupuesto de S/ ${total} para la reparación de mi equipo (${modelo}) - orden ${tracking}. Quedo atento a su avance.`
      : `Hola, consulto por el estado de mi orden ${tracking} (${modelo}).`;

    return `https://wa.me/${num}?text=${encodeURIComponent(mensaje)}`;
  }

  obtenerUrlWhatsAppTicket(tck: any): string {
    const num = this.normalizarTelefonoPeru(tck?.emisor?.telefono);
    const mensaje = `Hola, consulto por mi comprobante ${tck?.numero_documento || ''}.`;
    return `https://wa.me/${num}?text=${encodeURIComponent(mensaje)}`;
  }

  puedeAprobarPresupuesto(ord: any): boolean {
    const est = String(ord?.estado || '').toLowerCase();
    return (
      (est === 'en_diagnostico' || est === 'esperando_repuesto') &&
      this.obtenerCostoTotal(ord) > 0 &&
      !!ord?.talleres?.telefono
    );
  }

  obtenerUrlMaps(direccion?: string): string {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion || '')}`;
  }

  async compartirEnlace() {
    const url = window.location.href;
    const titulo = this.orden()
      ? `Seguimiento ${this.orden().codigo_tracking}`
      : `Comprobante ${this.ticket()?.numero_documento || ''}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: titulo, url });
        return;
      } catch {
        // Usuario canceló o navegador no permitió compartir; intentamos copiar.
      }
    }

    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        this.mostrarAvisoCopia('✓ Enlace copiado');
        return;
      } catch {
        // Sin permiso de portapapeles
      }
    }

    this.mostrarAvisoCopia('Copia la URL de la barra superior');
  }

  private mostrarAvisoCopia(texto: string) {
    this.avisoCopia.set(texto);
    setTimeout(() => {
      if (this.avisoCopia() === texto) {
        this.avisoCopia.set('');
      }
    }, 2400);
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