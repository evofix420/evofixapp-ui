import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TallerService } from '../../../core/services/taller.service';
import { ConsultasService } from '../../../core/services/consultas.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-super-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './super-admin.html',
  styleUrl: './super-admin.css'
})
export class SuperAdminComponent implements OnInit {
  private tallerService = inject(TallerService);
  private consultasService = inject(ConsultasService);
  auth = inject(AuthService);

  talleres = signal<any[]>([]);
  filtro = signal('');
  cargando = signal(false);
  creando = signal(false);
  consultandoRuc = signal(false);
  exito = signal('');
  error = signal('');

  nuevoTaller = {
    nombre_comercial: '',
    ruc: '',
    direccion: '',
    telefono: '',
    admin_nombres: '',
    admin_apellidos: '',
    admin_dni: '',
    admin_email: '',
    admin_password: ''
  };

  talleresFiltrados = computed(() => {
    const q = this.filtro().toLowerCase().trim();
    if (!q) return this.talleres();
    return this.talleres().filter(t =>
      (t.nombre_comercial || '').toLowerCase().includes(q) ||
      (t.ruc || '').includes(q) ||
      (t.admin?.email || '').toLowerCase().includes(q)
    );
  });

  totalActivos = computed(() => this.talleres().filter(t => t.activo).length);
  totalOrdenesGlobal = computed(() => this.talleres().reduce((acc, t) => acc + Number(t.total_ordenes || 0), 0));
  totalVentasGlobal = computed(() => this.talleres().reduce((acc, t) => acc + Number(t.total_ventas || 0), 0));

  ngOnInit() {
    this.cargarTalleres();
  }

  cargarTalleres() {
    this.cargando.set(true);
    this.tallerService.listarTalleresSuperAdmin().subscribe({
      next: (res) => {
        this.cargando.set(false);
        this.talleres.set(res.talleres || []);
      },
      error: (err) => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje || 'No se pudieron cargar los talleres');
      }
    });
  }

  consultarRucNuevo() {
    const ruc = this.nuevoTaller.ruc.trim();
    if (!/^\d{11}$/.test(ruc)) return;
    this.consultandoRuc.set(true);
    this.consultasService.buscarDocumento(ruc).subscribe({
      next: (res) => {
        this.consultandoRuc.set(false);
        if (res.ok && res.datos) {
          if (!this.nuevoTaller.nombre_comercial.trim()) {
            this.nuevoTaller.nombre_comercial = res.datos.razon_social || res.datos.nombre_completo || '';
          }
          if (res.datos.direccion) {
            this.nuevoTaller.direccion = res.datos.direccion;
          }
        }
      },
      error: () => this.consultandoRuc.set(false)
    });
  }

  registrarTaller() {
    this.error.set('');
    this.exito.set('');

    if (
      !this.nuevoTaller.nombre_comercial.trim() ||
      !this.nuevoTaller.admin_nombres.trim() ||
      !this.nuevoTaller.admin_email.trim() ||
      this.nuevoTaller.admin_password.trim().length < 6
    ) {
      this.error.set('Completa el nombre del taller, dueño, correo y contraseña (mín. 6 caracteres)');
      return;
    }

    this.creando.set(true);
    this.tallerService.crearTallerSuperAdmin(this.nuevoTaller).subscribe({
      next: (res) => {
        this.creando.set(false);
        this.exito.set(res.mensaje || 'Taller registrado con éxito');
        this.nuevoTaller = {
          nombre_comercial: '',
          ruc: '',
          direccion: '',
          telefono: '',
          admin_nombres: '',
          admin_apellidos: '',
          admin_dni: '',
          admin_email: '',
          admin_password: ''
        };
        this.cargarTalleres();
      },
      error: (err) => {
        this.creando.set(false);
        this.error.set(err.error?.mensaje || 'Error al crear taller');
      }
    });
  }

  toggleTallerActivo(taller: any) {
    const nuevoEstado = !taller.activo;
    this.tallerService.actualizarTallerSuperAdmin(taller.id, { activo: nuevoEstado }).subscribe({
      next: () => {
        this.exito.set(
          nuevoEstado
            ? `Taller "${taller.nombre_comercial}" reactivado`
            : `Taller "${taller.nombre_comercial}" suspendido`
        );
        this.cargarTalleres();
      },
      error: (err) => this.error.set(err.error?.mensaje || 'No se pudo cambiar el estado del taller')
    });
  }

  resetearClaveAdmin(taller: any) {
    if (!taller.admin?.id) return;
    const nueva = prompt(`Nueva clave para el dueño de "${taller.nombre_comercial}" (${taller.admin.email}):`);
    if (!nueva) return;
    if (nueva.trim().length < 6) {
      this.error.set('La clave debe tener al menos 6 caracteres');
      return;
    }

    this.tallerService
      .actualizarTallerSuperAdmin(taller.id, {
        admin_id: taller.admin.id,
        nueva_password_admin: nueva.trim()
      })
      .subscribe({
        next: () => this.exito.set(`Contraseña actualizada para ${taller.admin.email}`),
        error: (err) => this.error.set(err.error?.mensaje || 'Error al actualizar clave')
      });
  }
}