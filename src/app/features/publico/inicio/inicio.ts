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

  buscarConsulta() {
    const limpio = this.codigoConsulta().trim();
    if (!limpio) {
      this.errorBusqueda.set('Ingresa tu código de orden (Ej: ORD-0012) o N° de ticket (Ej: NV01-00000001)');
      return;
    }
    this.errorBusqueda.set('');
    this.router.navigate(['/consulta', limpio]);
  }
}