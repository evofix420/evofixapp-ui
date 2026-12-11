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

  formatosPermitidos: BarcodeFormat[] = [
    BarcodeFormat.QR_CODE,
    BarcodeFormat.DATA_MATRIX,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E
  ];

  videoConstraints: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet]
  };

  private ultimoCodigo = '';
  private ultimoTiempo = 0;

  alternarEscaner() {
    this.activo.update(v => !v);
    this.sinPermiso.set(false);
  }

  onCamarasEncontradas(devices: MediaDeviceInfo[]) {
    this.camaras.set(devices);
    if (!devices.length) return;

    const actual = this.camaraSeleccionada();
    if (actual && devices.some(d => d.deviceId === actual.deviceId)) {
      return;
    }

    // Descartar cámaras frontales (camera 1, facing front)
    const noFrontales = devices.filter(
      d => !/front|frontal|delantera|selfie|user/i.test(d.label)
    );

    // Priorizar cámara trasera principal (camera 0, facing back) con autoenfoque
    const traseraPrincipal =
      noFrontales.find(d => /camera\s*0|0,\s*facing\s*back/i.test(d.label)) ||
      noFrontales.find(d => /back|rear|trasera|posterior|environment/i.test(d.label)) ||
      noFrontales[0] ||
      devices[0];

    this.camaraSeleccionada.set(traseraPrincipal);
  }

  seleccionarCamara(event: Event) {
    const id = (event.target as HTMLSelectElement).value;
    const encontrada = this.camaras().find(c => c.deviceId === id);
    if (encontrada) {
      this.camaraSeleccionada.set(encontrada);
    }
  }

  onPermiso(tienePermiso: boolean) {
    this.sinPermiso.set(!tienePermiso);
  }

  onCodigoLeido(codigo: string) {
    const raw = (codigo || '').trim();
    if (!raw) return;

    const ahora = Date.now();
    if (raw === this.ultimoCodigo && ahora - this.ultimoTiempo < 1500) return;

    this.ultimoCodigo = raw;
    this.ultimoTiempo = ahora;

    // Extraer código si el QR contiene URL (ej: .../consulta/TRK-A1B2C3 o .../seguimiento/TRK-A1B2C3)
    let limpio = raw;
    if (/^https?:\/\//i.test(raw) && raw.includes('/')) {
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