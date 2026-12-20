import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './inicio.html',
  styleUrl: './inicio.css'
})
export class InicioComponent {
  private router = inject(Router);

  codigoConsulta = signal('');
  errorBusqueda = signal('');

  onCodigoChange(valor: string) {
    this.codigoConsulta.set(valor);
    if (this.errorBusqueda()) {
      this.errorBusqueda.set('');
    }
  }

  limpiarBusqueda() {
    this.codigoConsulta.set('');
    this.errorBusqueda.set('');
  }

  buscarConsulta() {
    const raw = this.codigoConsulta().trim();
    if (!raw) {
      this.errorBusqueda.set(
        'Ingresa tu código de orden (Ej: TRK-84920) o N° de comprobante (Ej: NV01-00000004).'
      );
      return;
    }

    const limpio = this.extraerCodigo(raw);
    this.errorBusqueda.set('');
    this.router.navigate(['/consulta', limpio]);
  }

  irAServicios(event: Event) {
    const seccion = document.getElementById('servicios');
    if (seccion) {
      event.preventDefault();
      seccion.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  private extraerCodigo(entrada: string): string {
    // Si el usuario pega la URL completa del QR, extrae solo el código final
    const matchUrl = entrada.match(/\/(?:consulta|ticket)\/([^?#]+)/i);
    if (matchUrl?.[1]) {
      try {
        return decodeURIComponent(matchUrl[1]).trim();
      } catch {
        return matchUrl[1].trim();
      }
    }

    // Normaliza a mayúsculas los códigos estándar de seguimiento y comprobantes
    if (/^[a-z0-9-]+$/i.test(entrada)) {
      return entrada.toUpperCase();
    }
    return entrada;
  }
}