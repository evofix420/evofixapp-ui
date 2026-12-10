import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TallerService } from '../../../core/services/taller.service';
import { ConsultasService } from '../../../core/services/consultas.service';
import { NotificacionService } from '../../../core/services/notificacion.service';
import { AuthService } from '../../../core/services/auth.service';
import { GestionSeriesComponent } from './gestion-series/gestion-series';
import { GestionEquipoComponent } from './gestion-equipo/gestion-equipo';

@Component({
  selector: 'app-configuracion-taller',
  standalone: true,
  imports: [CommonModule, FormsModule, GestionSeriesComponent, GestionEquipoComponent],
  templateUrl: './configuracion-taller.html',
  styleUrl: './configuracion-taller.css'
})
export class ConfiguracionTallerComponent implements OnInit {
  private tallerService = inject(TallerService);
  private consultasService = inject(ConsultasService);
  private notiService = inject(NotificacionService);
  private authService = inject(AuthService);

  cargando = signal(false);
  guardando = signal(false);
  consultandoRuc = signal(false);
  exito = signal('');
  error = signal('');

  tipoPreview = signal<'recepcion' | 'venta'>('recepcion');
  anchoPreview = signal<'80mm' | '58mm'>('80mm');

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
          this.authService.actualizarTallerLocal(res.taller);
        }
      },
      error: (err) => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje || `No se pudo cargar la configuración (HTTP ${err.status || 0})`);
      }
    });
  }

  consultarSunatPorRuc() {
    const rucLimpio = (this.form.ruc || '').trim();
    if (!/^\d{11}$/.test(rucLimpio)) {
      this.error.set('Ingresa un RUC válido de 11 dígitos para consultar SUNAT');
      return;
    }

    this.consultandoRuc.set(true);
    this.error.set('');
    this.exito.set('');

    this.consultasService.buscarDocumento(rucLimpio).subscribe({
      next: (res) => {
        this.consultandoRuc.set(false);
        if (res.ok && res.datos) {
          const razon = (res.datos.razon_social || res.datos.nombre_completo || '').trim();
          const dir = (res.datos.direccion || '').trim();

          if (razon && !this.form.nombre_comercial.trim()) {
            this.form.nombre_comercial = razon;
          }
          if (dir) {
            this.form.direccion = dir;
          }

          this.notiService.mostrar(
            'SUNAT Consultado',
            razon ? `Datos obtenidos para ${razon}` : 'RUC verificado correctamente',
            'info',
            4500
          );
        } else {
          this.error.set('No se encontraron datos públicos para ese RUC');
        }
      },
      error: (err) => {
        this.consultandoRuc.set(false);
        this.error.set(err.error?.mensaje || 'No se pudo consultar SUNAT en este momento');
      }
    });
  }

  onLogoSeleccionado(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      this.error.set('Selecciona un archivo de imagen válido (PNG, JPG o WebP)');
      return;
    }

    this.error.set('');
    const reader = new FileReader();

    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxAncho = 320;
        const escala = img.width > maxAncho ? maxAncho / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          this.form.logo_url = canvas.toDataURL('image/png');
        } else {
          this.form.logo_url = reader.result as string;
        }
      };
      img.src = reader.result as string;
    };

    reader.readAsDataURL(file);
    input.value = '';
  }

  quitarLogo() {
    this.form.logo_url = '';
  }

  limpiarTelefono() {
    this.form.telefono = (this.form.telefono || '').replace(/[^\d+]/g, '');
  }

  guardar() {
    if (!this.form.nombre_comercial?.trim()) {
      this.error.set('El nombre comercial es obligatorio');
      return;
    }

    const rucLimpio = (this.form.ruc || '').trim();
    if (rucLimpio && !/^\d{11}$/.test(rucLimpio)) {
      this.error.set('El RUC debe tener exactamente 11 dígitos numéricos');
      return;
    }

    this.guardando.set(true);
    this.exito.set('');
    this.error.set('');

    const payload = {
      nombre_comercial: this.form.nombre_comercial.trim(),
      ruc: rucLimpio,
      direccion: (this.form.direccion || '').trim(),
      telefono: (this.form.telefono || '').trim(),
      logo_url: this.form.logo_url || ''
    };

    this.tallerService.actualizarMiTaller(payload).subscribe({
      next: (res) => {
        this.guardando.set(false);
        const msg = res.mensaje || 'Configuración del taller actualizada correctamente';
        this.exito.set(msg);
        if (res.taller) {
          this.authService.actualizarTallerLocal(res.taller);
        }
        this.notiService.mostrar('✅ Taller Actualizado', msg, 'success', 4500);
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