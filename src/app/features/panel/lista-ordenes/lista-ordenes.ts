import {
  Component,
  ElementRef,
  EventEmitter,
  OnDestroy,
  OnInit,
  Output,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrdenesService } from '../../../core/services/ordenes.service';
import { AuthService } from '../../../core/services/auth.service';
import { PatronDesbloqueoComponent } from '../../../shared/components/patron-desbloqueo/patron-desbloqueo';
import { EscanerCodigoComponent } from '../../../shared/components/escaner-codigo/escaner-codigo';

type VistaOrdenes = 'activas' | 'finalizadas';

export interface EvidenciaOrden {
  url: string;
  etapa: string;
}

@Component({
  selector: 'app-lista-ordenes',
  standalone: true,
  imports: [CommonModule, FormsModule, PatronDesbloqueoComponent, EscanerCodigoComponent],
  templateUrl: './lista-ordenes.html',
  styleUrl: './lista-ordenes.css'
})
export class ListaOrdenesComponent implements OnInit, OnDestroy {
  private ordenesService = inject(OrdenesService);
  private authService = inject(AuthService);

  @Output() cobrarOrden = new EventEmitter<any>();
  @ViewChild('videoCamara') videoCamaraRef?: ElementRef<HTMLVideoElement>;

  ordenes = signal<any[]>([]);
  cargando = signal(false);
  error = signal('');
  aviso = signal<{ texto: string; tipo: 'ok' | 'info' | 'error' } | null>(null);

  buscar = signal('');
  estadoFiltro = signal('');
  vistaActual = signal<VistaOrdenes>('activas');
  archivadasIds = signal<number[]>(this.cargarArchivadasLocal());

  ordenDetalle = signal<any>(null);
  fotoAmpliada = signal<string | null>(null);
  actualizandoId = signal<number | null>(null);

  // Modal de confirmación personalizado para eliminar
  ordenAEliminar = signal<any>(null);
  eliminandoOrden = signal(false);

  // Formulario de actualización de estado + diagnóstico + solución + fotos de avance
  estadoEdit = 'recibido';
  diagnosticoEdit = '';
  solucionEdit = '';
  costoTotalEdit = 0;
  fotosAvanceFiles: File[] = [];
  previewsAvance = signal<string[]>([]);
  guardandoAvance = signal(false);

  // Cámara en vivo (WebRTC para PC / cámara USB / navegador)
  camaraActiva = signal(false);
  errorCamara = signal('');
  private mediaStream: MediaStream | null = null;

  readonly maxFotosAvance = 5;

  readonly estados = [
    { valor: 'recibido', label: 'Recibido' },
    { valor: 'en_diagnostico', label: 'En Diagnóstico' },
    { valor: 'esperando_repuesto', label: 'Esperando Repuesto' },
    { valor: 'en_reparacion', label: 'En Reparación' },
    { valor: 'listo', label: 'Listo para Entrega' },
    { valor: 'entregado', label: 'Entregado' },
    { valor: 'cancelado', label: 'Cancelado' }
  ];

  readonly filtrosRapidosActivos = [
    { valor: 'recibido', label: 'Recibidos', icono: '📥' },
    { valor: 'en_diagnostico', label: 'Diagnóstico', icono: '🔬' },
    { valor: 'en_reparacion', label: 'En Reparación', icono: '🛠️' },
    { valor: 'esperando_repuesto', label: 'Esp. Repuesto', icono: '⏳' },
    { valor: 'listo', label: 'Listos', icono: '✅' }
  ];

  ordenesActivas = computed(() => {
    const ocultas = new Set(this.archivadasIds());
    return this.ordenes().filter(o => !this.esFinalizada(o) && !ocultas.has(o.id));
  });

  ordenesFinalizadas = computed(() => {
    const ocultas = new Set(this.archivadasIds());
    return this.ordenes().filter(
      o => this.esFinalizada(o) || this.esPagada(o) || ocultas.has(o.id)
    );
  });

  conteoEstadosActivos = computed(() => {
    const conteo: Record<string, number> = {
      recibido: 0,
      en_diagnostico: 0,
      esperando_repuesto: 0,
      en_reparacion: 0,
      listo: 0
    };
    for (const o of this.ordenesActivas()) {
      const est = String(o.estado || 'recibido').toLowerCase();
      if (est in conteo) {
        conteo[est]++;
      }
    }
    return conteo;
  });

  ordenesVisibles = computed(() => {
    const base =
      this.vistaActual() === 'activas'
        ? this.ordenesActivas()
        : this.ordenesFinalizadas();

    const q = this.buscar().toLowerCase().trim();
    const est = this.estadoFiltro().toLowerCase().trim();

    return base.filter(o => {
      if (est && String(o.estado || '').toLowerCase() !== est) return false;
      if (!q) return true;

      const tracking = String(o.codigo_tracking || '').toLowerCase();
      const modelo = String(o.modelo || '').toLowerCase();
      const imei = String(o.serie_imei || '').toLowerCase();
      const cliente = this.obtenerNombreCliente(o).toLowerCase();
      const falla = String(o.falla_reportada || '').toLowerCase();

      return (
        tracking.includes(q) ||
        modelo.includes(q) ||
        imei.includes(q) ||
        cliente.includes(q) ||
        falla.includes(q)
      );
    });
  });

  ngOnInit() {
    this.cargarOrdenes();
  }

  ngOnDestroy() {
    this.cerrarCamaraDirecta();
    this.limpiarPreviewsAvance();
  }

  private mostrarAviso(texto: string, tipo: 'ok' | 'info' | 'error' = 'ok') {
    this.aviso.set({ texto, tipo });
    setTimeout(() => {
      if (this.aviso()?.texto === texto) {
        this.aviso.set(null);
      }
    }, 3500);
  }

  puedeEliminarOrden(): boolean {
    const auth: any = this.authService;
    if (typeof auth.tieneRol === 'function') {
      return auth.tieneRol('super_admin', 'admin');
    }
    const user =
      (typeof auth.usuario === 'function' ? auth.usuario() : auth.usuario) ||
      (typeof auth.obtenerUsuario === 'function' ? auth.obtenerUsuario() : null);
    const rol = String(user?.rol || '').toLowerCase();
    return rol === 'super_admin' || rol === 'admin';
  }

  cargarOrdenes() {
    this.cargando.set(true);
    this.error.set('');

    this.ordenesService.listarOrdenes('', '').subscribe({
      next: (res: any) => {
        this.cargando.set(false);
        const lista = res.ordenes || res.datos || (Array.isArray(res) ? res : []);
        this.ordenes.set(lista);

        const abierta = this.ordenDetalle();
        if (abierta) {
          const actualizada = lista.find((item: any) => item.id === abierta.id);
          if (actualizada) {
            this.ordenDetalle.set(actualizada);
          }
        }
      },
      error: (err: any) => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje || 'Error al cargar las órdenes');
      }
    });
  }

  esFinalizada(orden: any): boolean {
    const est = String(orden?.estado || '').toLowerCase();
    return est === 'entregado' || est === 'finalizado' || est === 'cancelado';
  }

  esPagada(orden: any): boolean {
    const total = Number(orden?.costo_total || 0);
    return total > 0 && this.obtenerPagado(orden) >= total;
  }

  cambiarVista(vista: VistaOrdenes) {
    this.vistaActual.set(vista);
    this.estadoFiltro.set('');
  }

  toggleFiltroRapido(estado: string) {
    this.estadoFiltro.set(this.estadoFiltro() === estado ? '' : estado);
  }

  // ==========================================
  // ESCÁNER QR DE ORDEN
  // ==========================================

  onQrOrdenEscaneado(codigo: string) {
    const raw = (codigo || '').trim();
    if (!raw) return;

    const match = raw.match(/\b(TRK-[A-Z0-9-]+)\b/i);
    const tracking = (match ? match[1] : raw).toUpperCase();

    this.buscar.set(tracking);

    const encontrada = this.ordenes().find(
      o => String(o.codigo_tracking || '').toUpperCase() === tracking
    );

    if (encontrada) {
      const enHistorial =
        this.esFinalizada(encontrada) || this.archivadasIds().includes(encontrada.id);
      this.vistaActual.set(enHistorial ? 'finalizadas' : 'activas');
      this.abrirDetalle(encontrada);
      this.mostrarAviso(`Orden ${tracking} localizada`, 'ok');
    } else {
      this.mostrarAviso(`No se encontró ninguna orden con código ${tracking}`, 'info');
    }
  }

  // ==========================================
  // ACTUALIZAR ESTADO, CÁMARA Y GALERÍA DE AVANCE
  // ==========================================

  cambiarEstado(orden: any, nuevoEstado: string) {
    this.actualizandoId.set(orden.id);
    const formData = new FormData();
    formData.append('estado', nuevoEstado);

    this.ordenesService.actualizarEstado(orden.id, formData).subscribe({
      next: () => {
        this.actualizandoId.set(null);
        orden.estado = nuevoEstado;
        this.ordenes.update(lista => [...lista]);
        this.mostrarAviso(
          `${orden.codigo_tracking} → ${nuevoEstado.replace('_', ' ').toUpperCase()}`,
          'ok'
        );
      },
      error: (err: any) => {
        this.actualizandoId.set(null);
        this.mostrarAviso(err.error?.mensaje || 'No se pudo actualizar el estado', 'error');
        this.cargarOrdenes();
      }
    });
  }

  abrirDetalle(orden: any) {
    this.cerrarCamaraDirecta();
    this.limpiarPreviewsAvance();
    this.ordenDetalle.set(orden);
    this.estadoEdit = orden.estado || 'recibido';
    this.diagnosticoEdit = orden.diagnostico_tecnico || '';
    this.solucionEdit = orden.solucion_aplicada || '';
    this.costoTotalEdit = Number(orden.costo_total || 0);
  }

  cerrarDetalle() {
    this.cerrarCamaraDirecta();
    this.limpiarPreviewsAvance();
    this.ordenDetalle.set(null);
    this.fotoAmpliada.set(null);
  }

  async onFotosAvanceSeleccionadas(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;

    const cupo = Math.max(0, this.maxFotosAvance - this.fotosAvanceFiles.length);
    if (cupo === 0) {
      this.mostrarAviso(`Máximo ${this.maxFotosAvance} fotos por actualización`, 'info');
      input.value = '';
      return;
    }

    const seleccionados = Array.from(input.files).slice(0, cupo);
    input.value = '';

    for (const file of seleccionados) {
      const optimizado = await this.optimizarImagen(file);
      this.agregarArchivoPreview(optimizado);
    }
  }

  async abrirCamaraDirecta() {
    if (this.fotosAvanceFiles.length >= this.maxFotosAvance) {
      this.mostrarAviso(`Ya agregaste el máximo de ${this.maxFotosAvance} fotos`, 'info');
      return;
    }

    this.errorCamara.set('');

    if (!navigator.mediaDevices?.getUserMedia) {
      this.errorCamara.set('Este navegador no permite abrir la cámara en vivo. Usa "Tomar foto" o "Galería".');
      return;
    }

    try {
      this.cerrarCamaraDirecta();
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 }
        },
        audio: false
      });

      this.camaraActiva.set(true);

      setTimeout(() => {
        const video = this.videoCamaraRef?.nativeElement;
        if (video && this.mediaStream) {
          video.srcObject = this.mediaStream;
          video.play().catch(() => {});
        }
      }, 40);
    } catch {
      this.camaraActiva.set(false);
      this.errorCamara.set('No se pudo acceder a la cámara. Verifica los permisos o usa "Tomar foto".');
    }
  }

  capturarDesdeCamara() {
    const video = this.videoCamaraRef?.nativeElement;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    if (this.fotosAvanceFiles.length >= this.maxFotosAvance) {
      this.cerrarCamaraDirecta();
      return;
    }

    const maxDim = 1600;
    let width = video.videoWidth;
    let height = video.videoHeight;

    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const archivo = new File([blob], `captura_${Date.now()}.jpg`, {
          type: 'image/jpeg'
        });
        this.agregarArchivoPreview(archivo);
        this.mostrarAviso(
          `Foto capturada (${this.fotosAvanceFiles.length}/${this.maxFotosAvance})`,
          'ok'
        );

        if (this.fotosAvanceFiles.length >= this.maxFotosAvance) {
          this.cerrarCamaraDirecta();
        }
      },
      'image/jpeg',
      0.85
    );
  }

  cerrarCamaraDirecta() {
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
    this.camaraActiva.set(false);
    this.errorCamara.set('');
  }

  private agregarArchivoPreview(file: File) {
    const previewUrl = URL.createObjectURL(file);
    this.fotosAvanceFiles = [...this.fotosAvanceFiles, file];
    this.previewsAvance.update(prev => [...prev, previewUrl]);
  }

  private optimizarImagen(file: File): Promise<File> {
    return new Promise((resolve) => {
      if (!file.type.startsWith('image/') || file.size <= 900 * 1024) {
        resolve(file);
        return;
      }

      const img = new Image();
      const tempUrl = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(tempUrl);
        const maxDim = 1600;
        let { width, height } = img;

        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          resolve(file);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const nombreBase = file.name.replace(/\.[^.]+$/, '') || 'evidencia';
            resolve(
              new File([blob], `${nombreBase}.jpg`, { type: 'image/jpeg' })
            );
          },
          'image/jpeg',
          0.82
        );
      };

      img.onerror = () => {
        URL.revokeObjectURL(tempUrl);
        resolve(file);
      };

      img.src = tempUrl;
    });
  }

  quitarFotoAvancePreview(index: number) {
    const urls = this.previewsAvance();
    if (urls[index]) {
      URL.revokeObjectURL(urls[index]);
    }
    this.fotosAvanceFiles = this.fotosAvanceFiles.filter((_, i) => i !== index);
    this.previewsAvance.set(urls.filter((_, i) => i !== index));
  }

  private limpiarPreviewsAvance() {
    for (const url of this.previewsAvance()) {
      URL.revokeObjectURL(url);
    }
    this.fotosAvanceFiles = [];
    this.previewsAvance.set([]);
  }

  guardarAvanceOrden() {
    const orden = this.ordenDetalle();
    if (!orden) return;

    this.cerrarCamaraDirecta();
    this.guardandoAvance.set(true);

    const formData = new FormData();
    formData.append('estado', this.estadoEdit);
    formData.append('diagnostico_tecnico', this.diagnosticoEdit.trim());
    formData.append('solucion_aplicada', this.solucionEdit.trim());
    formData.append('costo_total', String(Math.max(0, Number(this.costoTotalEdit || 0))));

    for (const archivo of this.fotosAvanceFiles) {
      formData.append('fotos', archivo);
    }

    this.ordenesService.actualizarEstado(orden.id, formData).subscribe({
      next: () => {
        this.guardandoAvance.set(false);
        this.limpiarPreviewsAvance();
        this.cargarOrdenes();
        this.mostrarAviso(`Avance y estado guardados (${orden.codigo_tracking})`, 'ok');
      },
      error: (err: any) => {
        this.guardandoAvance.set(false);
        this.mostrarAviso(
          err.error?.mensaje || 'No se pudo guardar el avance de la orden',
          'error'
        );
      }
    });
  }

  // ==========================================
  // RETIRAR DE ACTIVOS / ELIMINAR ORDEN (MODAL)
  // ==========================================

  quitarDeListaActiva(orden: any) {
    const actuales = this.archivadasIds();
    if (!actuales.includes(orden.id)) {
      const actualizadas = [...actuales, orden.id];
      this.archivadasIds.set(actualizadas);
      localStorage.setItem('ordenes_archivadas_ui', JSON.stringify(actualizadas));
    }
    this.mostrarAviso(`${orden.codigo_tracking} movida a "Finalizadas / Pagadas"`, 'info');
  }

  restaurarAListaActiva(orden: any) {
    const actualizadas = this.archivadasIds().filter(id => id !== orden.id);
    this.archivadasIds.set(actualizadas);
    localStorage.setItem('ordenes_archivadas_ui', JSON.stringify(actualizadas));
    this.mostrarAviso(`${orden.codigo_tracking} devuelta a la lista activa`, 'ok');
  }

  solicitarEliminarOrden(orden: any) {
    if (!this.esFinalizada(orden) && !this.esPagada(orden)) {
      this.mostrarAviso(
        'Solo puedes eliminar órdenes que ya estén pagadas o finalizadas.',
        'error'
      );
      return;
    }
    this.ordenAEliminar.set(orden);
  }

  cancelarEliminacionOrden() {
    if (this.eliminandoOrden()) return;
    this.ordenAEliminar.set(null);
  }

  confirmarEliminacionOrden() {
    const orden = this.ordenAEliminar();
    if (!orden || this.eliminandoOrden()) return;

    this.eliminandoOrden.set(true);

    this.ordenesService.eliminarOrden(orden.id).subscribe({
      next: () => {
        this.eliminandoOrden.set(false);
        this.ordenAEliminar.set(null);
        this.ordenes.update(lista => lista.filter(o => o.id !== orden.id));
        if (this.ordenDetalle()?.id === orden.id) {
          this.cerrarDetalle();
        }
        this.mostrarAviso(`Orden ${orden.codigo_tracking} eliminada correctamente`, 'ok');
      },
      error: (err: any) => {
        this.eliminandoOrden.set(false);
        this.ordenAEliminar.set(null);

        if (err.status === 409) {
          this.quitarDeListaActiva(orden);
          this.mostrarAviso(
            err.error?.mensaje || 'La orden tiene tickets asociados y se archivó de activos.',
            'info'
          );
          return;
        }
        this.mostrarAviso(
          err.error?.mensaje || 'No se pudo eliminar la orden.',
          'error'
        );
      }
    });
  }

  private cargarArchivadasLocal(): number[] {
    try {
      return JSON.parse(localStorage.getItem('ordenes_archivadas_ui') || '[]');
    } catch {
      return [];
    }
  }

  // ==========================================
  // UTILIDADES Y ACCIONES DE MOSTRADOR
  // ==========================================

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

  obtenerEvidencias(orden: any): EvidenciaOrden[] {
    if (!orden) return [];
    const lista = orden.orden_evidencias || orden.fotos || [];
    if (!Array.isArray(lista)) return [];

    return lista
      .map((item: any) => {
        if (typeof item === 'string') {
          return { url: item, etapa: 'Evidencia' };
        }
        const url = item?.foto_url || item?.url_foto || item?.url || '';
        const etapaRaw = String(item?.etapa || 'recepcion').toLowerCase();
        const etapa =
          etapaRaw === 'entrega'
            ? 'Entrega'
            : etapaRaw === 'reparacion'
            ? 'Avance'
            : 'Recepción';
        return { url, etapa };
      })
      .filter((ev: EvidenciaOrden) => !!ev.url);
  }

  obtenerFotos(orden: any): string[] {
    return this.obtenerEvidencias(orden).map(e => e.url);
  }

  obtenerTiempoEnTaller(orden: any): { texto: string; urgente: boolean } | null {
    if (!orden?.fecha_ingreso) return null;
    const ingreso = new Date(orden.fecha_ingreso).getTime();
    if (Number.isNaN(ingreso)) return null;

    const dias = Math.floor((Date.now() - ingreso) / (1000 * 60 * 60 * 24));
    const activa = !this.esFinalizada(orden);

    if (dias <= 0) {
      return { texto: 'Hoy', urgente: false };
    }
    if (dias === 1) {
      return { texto: '1 día', urgente: false };
    }
    return {
      texto: `${dias} días`,
      urgente: activa && dias >= 3
    };
  }

  copiarEnlaceSeguimiento(orden: any) {
    const url = `${window.location.origin}/consulta/${orden.codigo_tracking}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        this.mostrarAviso(`Enlace de ${orden.codigo_tracking} copiado`, 'ok');
      });
    } else {
      this.mostrarAviso(url, 'info');
    }
  }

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
- Presentar este ticket o DNI para recoger el equipo.<br/>
- No nos responsabilizamos por pérdida de datos.<br/>
- Pasados 30 días de "Listo" no habrá lugar a reclamo.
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