import { Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface FotoCapturada {
  file: File;
  preview: string;
}

@Component({
  selector: 'app-camara-evidencia',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './camara-evidencia.html',
  styleUrl: './camara-evidencia.css'
})
export class CamaraEvidenciaComponent implements OnDestroy {
  @Input() maxFotos = 5;
  @Output() fotosCambiadas = new EventEmitter<File[]>();

  @ViewChild('videoElement') videoRef!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasElement') canvasRef!: ElementRef<HTMLCanvasElement>;

  camaraActiva = signal(false);
  errorCamara = signal('');
  fotos = signal<FotoCapturada[]>([]);

  private stream: MediaStream | null = null;
  private usarCamaraTrasera = true;

  async iniciarCamara() {
    this.errorCamara.set('');
    try {
      this.detenerStream();
      this.camaraActiva.set(true);

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: this.usarCamaraTrasera ? 'environment' : 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });

      setTimeout(() => {
        if (this.videoRef?.nativeElement) {
          this.videoRef.nativeElement.srcObject = this.stream;
        }
      }, 50);
    } catch {
      this.camaraActiva.set(false);
      this.errorCamara.set('No se pudo acceder a la cámara. Verifica los permisos o usa "Subir / Foto Móvil".');
    }
  }

  cambiarCamara() {
    this.usarCamaraTrasera = !this.usarCamaraTrasera;
    this.iniciarCamara();
  }

  capturarFoto() {
    if (this.fotos().length >= this.maxFotos || !this.videoRef?.nativeElement) return;

    const video = this.videoRef.nativeElement;
    const canvas = this.canvasRef.nativeElement;
    canvas.width = video.videoWidth || 800;
    canvas.height = video.videoHeight || 600;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const nombre = `evidencia_${Date.now()}.jpg`;
      const file = new File([blob], nombre, { type: 'image/jpeg' });
      const preview = canvas.toDataURL('image/jpeg', 0.85);

      this.fotos.update(lista => [...lista, { file, preview }]);
      this.emitirArchivos();
    }, 'image/jpeg', 0.85);
  }

  onArchivoSeleccionado(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files) return;

    const archivos = Array.from(input.files);
    for (const file of archivos) {
      if (this.fotos().length >= this.maxFotos) break;
      const preview = URL.createObjectURL(file);
      this.fotos.update(lista => [...lista, { file, preview }]);
    }

    this.emitirArchivos();
    input.value = '';
  }

  eliminarFoto(index: number) {
    this.fotos.update(lista => lista.filter((_, i) => i !== index));
    this.emitirArchivos();
  }

  limpiarFotos() {
    this.fotos.set([]);
    this.emitirArchivos();
  }

  detenerCamara() {
    this.detenerStream();
    this.camaraActiva.set(false);
  }

  private detenerStream() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
  }

  private emitirArchivos() {
    this.fotosCambiadas.emit(this.fotos().map(f => f.file));
  }

  ngOnDestroy() {
    this.detenerStream();
  }
}