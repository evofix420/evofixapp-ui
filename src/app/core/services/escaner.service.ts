import { Injectable } from '@angular/core';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';

export interface CamaraDisponible {
  id: string;
  label: string;
}

@Injectable({ providedIn: 'root' })
export class EscanerService {
  private instancias = new Map<string, Html5Qrcode>();

  async listarCamaras(): Promise<CamaraDisponible[]> {
    const dispositivos = await Html5Qrcode.getCameras();
    return dispositivos.map(d => ({
      id: d.id,
      label: d.label || `Cámara ${d.id}`
    }));
  }

  seleccionarCamaraTrasera(camaras: CamaraDisponible[]): string {
    if (!camaras.length) return '';

    // Prioriza cámara trasera principal (evita front y gran angular/macro cuando es posible)
    const traseras = camaras.filter(c =>
      /back|rear|trasera|posterior|environment|camera 0/i.test(c.label)
    );

    if (traseras.length > 0) {
      return traseras[0].id;
    }

    // En Android, si no hay etiquetas claras, la trasera suele estar al final
    return camaras[camaras.length - 1].id;
  }

  async iniciar(
    elementId: string,
    onCodigoDetectado: (texto: string) => void,
    cameraIdOpcional?: string
  ): Promise<{ camaras: CamaraDisponible[]; camaraActivaId: string }> {
    await this.detener(elementId);

    const camaras = await this.listarCamaras();
    if (!camaras.length) {
      throw new Error('No se detectaron cámaras disponibles en este dispositivo');
    }

    const camaraId = cameraIdOpcional || this.seleccionarCamaraTrasera(camaras);

    const scanner = new Html5Qrcode(elementId, {
      verbose: false,
      formatsToSupport: [
        Html5QrcodeSupportedFormats.QR_CODE,
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.CODE_128,
        Html5QrcodeSupportedFormats.CODE_39,
        Html5QrcodeSupportedFormats.UPC_A,
        Html5QrcodeSupportedFormats.UPC_E
      ]
    });

    this.instancias.set(elementId, scanner);

    await scanner.start(
      camaraId,
      {
        fps: 12,
        // Área amplia para que entren tanto QR cuadrados como códigos de barras largos
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const ancho = Math.min(260, Math.floor(viewfinderWidth * 0.82));
          const alto = Math.min(230, Math.floor(viewfinderHeight * 0.68));
          return { width: Math.max(180, ancho), height: Math.max(160, alto) };
        },
        videoConstraints: {
          deviceId: { exact: camaraId },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          advanced: [{ focusMode: 'continuous' }]
        } as any
      },
      (decodedText) => {
        onCodigoDetectado(decodedText.trim());
      },
      () => {
        // Ignora frames sin lectura para no saturar consola
      }
    );

    return { camaras, camaraActivaId: camaraId };
  }

  async detener(elementId: string): Promise<void> {
    const scanner = this.instancias.get(elementId);
    if (!scanner) return;

    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
      scanner.clear();
    } catch {
      // Evita error si el DOM ya se destruyó al cambiar de pestaña
    } finally {
      this.instancias.delete(elementId);
    }
  }
}