import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ZXingScannerModule } from '@zxing/ngx-scanner';
import { BarcodeFormat } from '@zxing/library';

@Component({
  selector: 'app-escaner-codigo',
  standalone: true,
  imports: [CommonModule, ZXingScannerModule],
  templateUrl: './escaner-codigo.html',
  styleUrl: './escaner-codigo.css'
})
export class EscanerCodigoComponent {
  @Input() cerrarAlLeer = true;
  @Output() codigoDetectado = new EventEmitter<string>();

  activo = signal(false);
  sinPermiso = signal(false);
  camaras = signal<MediaDeviceInfo[]>([]);
  camaraSeleccionada = signal<MediaDeviceInfo | undefined>(undefined);

  linternaActiva = signal(false);
  linternaDisponible = signal(false);
  lecturaReciente = signal(false);

  // Solo los formatos necesarios para que ZXing decodifique QR y barras más rápido
  formatosPermitidos: BarcodeFormat[] = [
    BarcodeFormat.QR_CODE,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39
  ];

  videoConstraints: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet]
  };

  private ultimoCodigo = '';
  private ultimoTiempo = 0;
  private bloqueoGlobalHasta = 0;

  alternarEscaner() {
    const nuevoEstado = !this.activo();
    this.activo.set(nuevoEstado);
    this.sinPermiso.set(false);
    this.linternaActiva.set(false);
    this.linternaDisponible.set(false);

    if (nuevoEstado) {
      setTimeout(() => this.detectarLinterna(), 800);
    }
  }

  onCamarasEncontradas(devices: MediaDeviceInfo[]) {
    this.camaras.set(devices);
    if (!devices.length) return;

    const actual = this.camaraSeleccionada();
    if (actual && devices.some(d => d.deviceId === actual.deviceId)) {
      setTimeout(() => this.detectarLinterna(), 600);
      return;
    }

    const noFrontales = devices.filter(
      d => !/front|frontal|delantera|selfie|user/i.test(d.label)
    );

    const traseraPrincipal =
      noFrontales.find(d => /camera\s*0|0,\s*facing\s*back/i.test(d.label)) ||
      noFrontales.find(d => /back|rear|trasera|posterior|environment/i.test(d.label)) ||
      noFrontales[0] ||
      devices[0];

    this.camaraSeleccionada.set(traseraPrincipal);
    setTimeout(() => this.detectarLinterna(), 800);
  }

  seleccionarCamara(event: Event) {
    const id = (event.target as HTMLSelectElement).value;
    const encontrada = this.camaras().find(c => c.deviceId === id);
    if (encontrada) {
      this.linternaActiva.set(false);
      this.camaraSeleccionada.set(encontrada);
      setTimeout(() => this.detectarLinterna(), 800);
    }
  }

  private obtenerTrackActivo(): MediaStreamTrack | null {
    const video = document.querySelector('.visor-scanner video') as HTMLVideoElement | null;
    const stream = video?.srcObject as MediaStream | null;
    return stream?.getVideoTracks()?.[0] || null;
  }

  private detectarLinterna() {
    try {
      const track = this.obtenerTrackActivo();
      const caps = (track?.getCapabilities ? track.getCapabilities() : {}) as any;
      this.linternaDisponible.set(!!caps?.torch);
    } catch {
      this.linternaDisponible.set(false);
    }
  }

  async toggleLinterna() {
    try {
      const track = this.obtenerTrackActivo();
      if (!track) return;
      const nuevoEstado = !this.linternaActiva();
      await track.applyConstraints({
        advanced: [{ torch: nuevoEstado } as MediaTrackConstraintSet]
      });
      this.linternaActiva.set(nuevoEstado);
    } catch {
      this.linternaDisponible.set(false);
      this.linternaActiva.set(false);
    }
  }

  private emitirBeepConfirmacion() {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } catch {
      // Ignora si el navegador bloquea audio sin interacción previa
    }
  }

  onPermiso(tienePermiso: boolean) {
    this.sinPermiso.set(!tienePermiso);
  }

  onCodigoLeido(codigo: string) {
    const raw = (codigo || '').trim();
    if (!raw) return;

    const ahora = Date.now();

    // 1. Pausa mínima de 700 ms entre cualquier lectura para evitar rebotes
    if (ahora < this.bloqueoGlobalHasta) return;

    // 2. Evita sumar 2 o 3 veces el mismo código si sigues apuntando al QR/barra (3.5 segundos)
    if (raw === this.ultimoCodigo && ahora - this.ultimoTiempo < 3500) return;

    this.ultimoCodigo = raw;
    this.ultimoTiempo = ahora;
    this.bloqueoGlobalHasta = ahora + 700;

    this.emitirBeepConfirmacion();
    this.lecturaReciente.set(true);
    setTimeout(() => this.lecturaReciente.set(false), 650);

    // Extrae código solo si es URL de seguimiento de orden; conserva URLs de /ticket/ y QR SUNAT
    let limpio = raw;
    if (/\/(consulta|seguimiento)\//i.test(raw)) {
      const ultimoSegmento = raw.split('/').filter(Boolean).pop();
      if (ultimoSegmento) {
        limpio = ultimoSegmento;
      }
    }

    this.codigoDetectado.emit(limpio.trim());

    if (this.cerrarAlLeer) {
      this.activo.set(false);
    }
  }
}