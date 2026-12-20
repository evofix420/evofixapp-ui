import { Component, HostListener, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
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
export class SuperAdminComponent implements OnInit, OnDestroy {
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

  // Modal: restablecer contraseña del administrador del taller
  tallerClave = signal<any>(null);
  nuevaClaveAdmin = signal('');
  confirmarClaveAdmin = signal('');
  mostrarNuevaClave = signal(false);
  mostrarConfirmarClave = signal(false);
  guardandoClave = signal(false);
  errorClave = signal('');
  exitoClave = signal('');
  claveCopiada = signal(false);

  // Modal: confirmar suspensión de taller
  tallerSuspender = signal<any>(null);
  procesandoEstado = signal(false);

  private cierreModalTimer: ReturnType<typeof setTimeout> | null = null;
  private copiaTimer: ReturnType<typeof setTimeout> | null = null;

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
  totalOrdenesGlobal = computed(() =>
    this.talleres().reduce((acc, t) => acc + Number(t.total_ordenes || 0), 0)
  );
  totalVentasGlobal = computed(() =>
    this.talleres().reduce((acc, t) => acc + Number(t.total_ventas || 0), 0)
  );

  ngOnInit() {
    this.cargarTalleres();
  }

  ngOnDestroy() {
    this.limpiarTimers();
  }

  @HostListener('window:keydown.escape')
  onEscape() {
    if (this.tallerClave() && !this.guardandoClave()) {
      this.cerrarModalClaveAdmin();
      return;
    }
    if (this.tallerSuspender() && !this.procesandoEstado()) {
      this.cerrarModalSuspension();
    }
  }

  cargarTalleres() {
    this.cargando.set(true);
    this.tallerService.listarTalleresSuperAdmin().subscribe({
      next: (res) => {
        this.cargando.set(false);
        this.talleres.set(res?.talleres || []);
      },
      error: (err) => {
        this.cargando.set(false);
        this.error.set(err?.error?.mensaje || 'No se pudieron cargar los talleres');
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
        if (res?.ok && res?.datos) {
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
    this.tallerService.crearTallerSuperAdmin({
      ...this.nuevoTaller,
      nombre_comercial: this.nuevoTaller.nombre_comercial.trim(),
      ruc: this.nuevoTaller.ruc.trim(),
      direccion: this.nuevoTaller.direccion.trim(),
      telefono: this.nuevoTaller.telefono.trim(),
      admin_nombres: this.nuevoTaller.admin_nombres.trim(),
      admin_apellidos: this.nuevoTaller.admin_apellidos.trim(),
      admin_dni: this.nuevoTaller.admin_dni.trim(),
      admin_email: this.nuevoTaller.admin_email.trim(),
      admin_password: this.nuevoTaller.admin_password.trim()
    }).subscribe({
      next: (res) => {
        this.creando.set(false);
        this.exito.set(res?.mensaje || 'Taller registrado con éxito');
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
        this.error.set(err?.error?.mensaje || 'Error al crear taller');
      }
    });
  }

  // =========================================================
  // ACTIVAR / SUSPENDER TALLER
  // =========================================================

  toggleTallerActivo(taller: any) {
    this.error.set('');
    this.exito.set('');

    if (taller.id === this.auth.usuarioActual()?.taller_id && taller.activo) {
      this.error.set('No puedes suspender tu propio taller principal');
      return;
    }

    if (taller.activo) {
      this.tallerSuspender.set(taller);
      return;
    }

    this.aplicarCambioEstadoTaller(taller, true);
  }

  confirmarSuspension() {
    const taller = this.tallerSuspender();
    if (!taller || this.procesandoEstado()) return;
    this.aplicarCambioEstadoTaller(taller, false);
  }

  cerrarModalSuspension() {
    if (this.procesandoEstado()) return;
    this.tallerSuspender.set(null);
  }

  private aplicarCambioEstadoTaller(taller: any, nuevoEstado: boolean) {
    this.procesandoEstado.set(true);
    this.tallerService.actualizarTallerSuperAdmin(taller.id, { activo: nuevoEstado }).subscribe({
      next: () => {
        this.procesandoEstado.set(false);
        this.tallerSuspender.set(null);
        this.exito.set(
          nuevoEstado
            ? `Taller "${taller.nombre_comercial}" reactivado`
            : `Taller "${taller.nombre_comercial}" suspendido`
        );
        this.cargarTalleres();
      },
      error: (err) => {
        this.procesandoEstado.set(false);
        this.tallerSuspender.set(null);
        this.error.set(err?.error?.mensaje || 'No se pudo cambiar el estado del taller');
      }
    });
  }

  // =========================================================
  // MODAL: RESTABLECER CONTRASEÑA DEL ADMIN
  // =========================================================

  abrirModalClaveAdmin(taller: any) {
    if (!taller?.admin?.id) {
      this.exito.set('');
      this.error.set(`El taller "${taller?.nombre_comercial || ''}" no tiene un administrador vinculado.`);
      return;
    }

    this.limpiarTimers();
    this.error.set('');
    this.exito.set('');
    this.tallerClave.set(taller);
    this.nuevaClaveAdmin.set('');
    this.confirmarClaveAdmin.set('');
    this.mostrarNuevaClave.set(false);
    this.mostrarConfirmarClave.set(false);
    this.errorClave.set('');
    this.exitoClave.set('');
    this.claveCopiada.set(false);
  }

  cerrarModalClaveAdmin() {
    if (this.guardandoClave()) return;
    this.limpiarTimers();
    this.tallerClave.set(null);
    this.nuevaClaveAdmin.set('');
    this.confirmarClaveAdmin.set('');
    this.errorClave.set('');
    this.exitoClave.set('');
    this.claveCopiada.set(false);
  }

  onCampoClaveChange(campo: 'nueva' | 'confirmar', valor: string) {
    if (campo === 'nueva') {
      this.nuevaClaveAdmin.set(valor);
      this.claveCopiada.set(false);
    } else {
      this.confirmarClaveAdmin.set(valor);
    }

    if (this.errorClave()) {
      this.errorClave.set('');
    }
  }

  generarClaveTemporal() {
    const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = new Uint32Array(10);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * alfabeto.length);
      }
    }

    let generada = '';
    for (let i = 0; i < bytes.length; i++) {
      generada += alfabeto[bytes[i] % alfabeto.length];
    }

    this.nuevaClaveAdmin.set(generada);
    this.confirmarClaveAdmin.set(generada);
    this.mostrarNuevaClave.set(true);
    this.mostrarConfirmarClave.set(true);
    this.errorClave.set('');
    this.claveCopiada.set(false);
  }

  async copiarClave() {
    const clave = this.nuevaClaveAdmin().trim();
    if (!clave || !navigator.clipboard?.writeText) return;

    try {
      await navigator.clipboard.writeText(clave);
      this.claveCopiada.set(true);
      if (this.copiaTimer !== null) clearTimeout(this.copiaTimer);
      this.copiaTimer = setTimeout(() => this.claveCopiada.set(false), 1800);
    } catch {
      this.claveCopiada.set(false);
    }
  }

  guardarNuevaClaveAdmin() {
    const taller = this.tallerClave();
    if (!taller?.admin?.id || this.guardandoClave()) return;

    const nueva = this.nuevaClaveAdmin().trim();
    const confirmar = this.confirmarClaveAdmin().trim();

    if (nueva.length < 6) {
      this.errorClave.set('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (nueva !== confirmar) {
      this.errorClave.set('La confirmación no coincide con la nueva contraseña.');
      return;
    }

    this.errorClave.set('');
    this.exitoClave.set('');
    this.guardandoClave.set(true);

    this.tallerService
      .actualizarTallerSuperAdmin(taller.id, {
        admin_id: taller.admin.id,
        nueva_password_admin: nueva
      })
      .subscribe({
        next: () => {
          this.guardandoClave.set(false);
          this.exitoClave.set(`Contraseña actualizada para ${taller.admin.email}.`);
          this.exito.set(`Contraseña actualizada para ${taller.admin.email}`);
          this.nuevaClaveAdmin.set('');
          this.confirmarClaveAdmin.set('');
          this.claveCopiada.set(false);

          this.cierreModalTimer = setTimeout(() => {
            this.tallerClave.set(null);
            this.exitoClave.set('');
          }, 1200);
        },
        error: (err) => {
          this.guardandoClave.set(false);
          this.errorClave.set(err?.error?.mensaje || 'Error al actualizar la contraseña.');
        }
      });
  }

  private limpiarTimers() {
    if (this.cierreModalTimer !== null) {
      clearTimeout(this.cierreModalTimer);
      this.cierreModalTimer = null;
    }
    if (this.copiaTimer !== null) {
      clearTimeout(this.copiaTimer);
      this.copiaTimer = null;
    }
  }
}