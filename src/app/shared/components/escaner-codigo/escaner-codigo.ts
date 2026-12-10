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
  camaraSeleccionada: MediaDeviceInfo | undefined;

  formatosPermitidos = [
    BarcodeFormat.QR_CODE,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39
  ];

  private ultimoCodigo = '';
  private ultimoTiempo = 0;

  alternarEscaner() {
    this.activo.update(v => !v);
    this.sinPermiso.set(false);
  }

  onCamarasEncontradas(devices: MediaDeviceInfo[]) {
    this.camaras.set(devices);
    // Preferir cámara trasera en celulares
    const trasera = devices.find(d => /back|rear|environment/i.test(d.label));
    this.camaraSeleccionada = trasera || devices[0];
  }

  seleccionarCamara(event: Event) {
    const id = (event.target as HTMLSelectElement).value;
    this.camaraSeleccionada = this.camaras().find(c => c.deviceId === id);
  }

  onPermiso(tienePermiso: boolean) {
    this.sinPermiso.set(!tienePermiso);
  }

  onCodigoLeido(codigo: string) {
    const ahora = Date.now();
    // Evitar lecturas duplicadas en menos de 1.5 segundos
    if (codigo === this.ultimoCodigo && ahora - this.ultimoTiempo < 1500) return;

    this.ultimoCodigo = codigo;
    this.ultimoTiempo = ahora;

    // Si es una URL de consulta QR (ej: http://.../consulta/TRK-A1B2C3), extraer solo el código
    const limpio = codigo.includes('/consulta/')
      ? codigo.split('/consulta/').pop() || codigo
      : codigo;

    this.codigoDetectado.emit(limpio.trim());

    if (this.cerrarAlLeer) {
      this.activo.set(false);
    }
  }
}