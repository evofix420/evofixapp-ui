import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TallerService } from '../../../core/services/taller.service';
import { GestionSeriesComponent } from './gestion-series/gestion-series';

@Component({
  selector: 'app-configuracion-taller',
  standalone: true,
  imports: [CommonModule, FormsModule, GestionSeriesComponent],
  templateUrl: './configuracion-taller.html',
  styleUrl: './configuracion-taller.css'
})
export class ConfiguracionTallerComponent implements OnInit {
  private tallerService = inject(TallerService);

  cargando = signal(false);
  guardando = signal(false);
  exito = signal('');
  error = signal('');

  form = {
    nombre_comercial: '',
    ruc: '',
    direccion: '',
    telefono: '',
    logo_url: ''
  };

  ngOnInit() {
    this.cargarDatos();
  }

  cargarDatos() {
    this.cargando.set(true);
    this.tallerService.obtenerMiTaller().subscribe({
      next: (res) => {
        this.cargando.set(false);
        if (res.taller) {
          this.form = {
            nombre_comercial: res.taller.nombre_comercial || '',
            ruc: res.taller.ruc || '',
            direccion: res.taller.direccion || '',
            telefono: res.taller.telefono || '',
            logo_url: res.taller.logo_url || ''
          };
        }
      },
      error: (err) => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje || `No se pudo cargar la configuración (HTTP ${err.status || 0})`);
      }
    });
  }

  onLogoSeleccionado(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (file.size > 1.5 * 1024 * 1024) {
      this.error.set('El logo debe pesar menos de 1.5 MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      this.form.logo_url = reader.result as string;
      this.error.set('');
    };
    reader.readAsDataURL(file);
  }

  quitarLogo() {
    this.form.logo_url = '';
  }

  guardar() {
    if (!this.form.nombre_comercial?.trim()) {
      this.error.set('El nombre comercial es obligatorio');
      return;
    }

    this.guardando.set(true);
    this.exito.set('');
    this.error.set('');

    this.tallerService.actualizarMiTaller(this.form).subscribe({
      next: (res) => {
        this.guardando.set(false);
        this.exito.set(res.mensaje || 'Datos guardados correctamente');
      },
      error: (err) => {
        this.guardando.set(false);
        const detalle =
          err.error?.mensaje ||
          err.error?.error ||
          (err.status === 404
            ? 'Ruta no encontrada en el servidor (404)'
            : err.status === 413
              ? 'El logo es demasiado pesado para el servidor (413)'
              : `Error al guardar los cambios (HTTP ${err.status || 'sin conexión'})`);
        this.error.set(detalle);
      }
    });
  }
}