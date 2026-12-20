import { Component, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TallerService } from '../../../../core/services/taller.service';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-gestion-equipo',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './gestion-equipo.html',
  styleUrl: './gestion-equipo.css'
})
export class GestionEquipoComponent implements OnInit, OnDestroy {
  private tallerService = inject(TallerService);
  auth = inject(AuthService);

  equipo = signal<any[]>([]);
  cargando = signal(false);
  guardando = signal(false);
  exito = signal('');
  error = signal('');

  // Modal: restablecer contraseña de integrante
  usuarioClave = signal<any>(null);
  nuevaClave = signal('');
  confirmarClave = signal('');
  mostrarNuevaClave = signal(false);
  mostrarConfirmarClave = signal(false);
  guardandoClave = signal(false);
  errorClave = signal('');
  exitoClave = signal('');

  // Modal: confirmar bloqueo de acceso
  usuarioBloquear = signal<any>(null);
  procesandoEstado = signal(false);

  private cierreModalTimer: ReturnType<typeof setTimeout> | null = null;

  nuevoUsuario = {
    nombres: '',
    apellido_paterno: '',
    apellido_materno: '',
    numero_documento: '',
    email: '',
    password: '',
    rol: 'tecnico' as 'tecnico' | 'cajero'
  };

  ngOnInit() {
    this.cargarEquipo();
  }

  ngOnDestroy() {
    this.limpiarTimer();
  }

  @HostListener('window:keydown.escape')
  onEscape() {
    if (this.usuarioClave() && !this.guardandoClave()) {
      this.cerrarModalClave();
      return;
    }
    if (this.usuarioBloquear() && !this.procesandoEstado()) {
      this.cerrarModalBloqueo();
    }
  }

  cargarEquipo() {
    this.cargando.set(true);
    this.tallerService.listarEquipo().subscribe({
      next: (res) => {
        this.cargando.set(false);
        this.equipo.set(res?.equipo || []);
      },
      error: (err) => {
        this.cargando.set(false);
        this.error.set(err?.error?.mensaje || 'No se pudo cargar el equipo del taller');
      }
    });
  }

  agregarIntegrante() {
    this.error.set('');
    this.exito.set('');

    if (!this.nuevoUsuario.nombres.trim() || !this.nuevoUsuario.email.trim()) {
      this.error.set('El nombre y el correo electrónico son obligatorios');
      return;
    }

    if (this.nuevoUsuario.password.trim().length < 6) {
      this.error.set('La contraseña debe tener al menos 6 caracteres');
      return;
    }

    this.guardando.set(true);
    this.tallerService.crearUsuarioEquipo({
      ...this.nuevoUsuario,
      nombres: this.nuevoUsuario.nombres.trim(),
      apellido_paterno: this.nuevoUsuario.apellido_paterno.trim(),
      apellido_materno: this.nuevoUsuario.apellido_materno.trim(),
      numero_documento: this.nuevoUsuario.numero_documento.trim(),
      email: this.nuevoUsuario.email.trim(),
      password: this.nuevoUsuario.password.trim()
    }).subscribe({
      next: (res) => {
        this.guardando.set(false);
        this.exito.set(res?.mensaje || 'Integrante agregado correctamente');
        this.nuevoUsuario = {
          nombres: '',
          apellido_paterno: '',
          apellido_materno: '',
          numero_documento: '',
          email: '',
          password: '',
          rol: 'tecnico'
        };
        this.cargarEquipo();
      },
      error: (err) => {
        this.guardando.set(false);
        this.error.set(err?.error?.mensaje || 'Error al registrar integrante');
      }
    });
  }

  cambiarRol(usuario: any, nuevoRol: string) {
    this.error.set('');
    this.exito.set('');
    this.tallerService.actualizarUsuarioEquipo(usuario.id, { rol: nuevoRol }).subscribe({
      next: () => {
        this.exito.set(`Rol actualizado para ${usuario.nombre_completo}`);
        this.cargarEquipo();
      },
      error: (err) => {
        this.error.set(err?.error?.mensaje || 'No se pudo cambiar el rol');
        this.cargarEquipo();
      }
    });
  }

  toggleActivo(usuario: any) {
    this.error.set('');
    this.exito.set('');

    if (usuario.activo) {
      this.usuarioBloquear.set(usuario);
      return;
    }

    this.aplicarCambioEstado(usuario, true);
  }

  confirmarBloqueo() {
    const usuario = this.usuarioBloquear();
    if (!usuario || this.procesandoEstado()) return;
    this.aplicarCambioEstado(usuario, false);
  }

  cerrarModalBloqueo() {
    if (this.procesandoEstado()) return;
    this.usuarioBloquear.set(null);
  }

  private aplicarCambioEstado(usuario: any, nuevoEstado: boolean) {
    this.procesandoEstado.set(true);
    this.tallerService.actualizarUsuarioEquipo(usuario.id, { activo: nuevoEstado }).subscribe({
      next: () => {
        this.procesandoEstado.set(false);
        this.usuarioBloquear.set(null);
        this.exito.set(
          nuevoEstado
            ? `Acceso reactivado para ${usuario.nombre_completo}`
            : `Acceso suspendido para ${usuario.nombre_completo}`
        );
        this.cargarEquipo();
      },
      error: (err) => {
        this.procesandoEstado.set(false);
        this.usuarioBloquear.set(null);
        this.error.set(err?.error?.mensaje || 'No se pudo actualizar el estado');
      }
    });
  }

  // =========================================================
  // MODAL DE RESTABLECIMIENTO DE CONTRASEÑA
  // =========================================================

  abrirModalClave(usuario: any) {
    this.limpiarTimer();
    this.error.set('');
    this.exito.set('');
    this.usuarioClave.set(usuario);
    this.nuevaClave.set('');
    this.confirmarClave.set('');
    this.mostrarNuevaClave.set(false);
    this.mostrarConfirmarClave.set(false);
    this.errorClave.set('');
    this.exitoClave.set('');
  }

  cerrarModalClave() {
    if (this.guardandoClave()) return;
    this.limpiarTimer();
    this.usuarioClave.set(null);
    this.nuevaClave.set('');
    this.confirmarClave.set('');
    this.errorClave.set('');
    this.exitoClave.set('');
  }

  onCampoClaveChange(campo: 'nueva' | 'confirmar', valor: string) {
    if (campo === 'nueva') this.nuevaClave.set(valor);
    else this.confirmarClave.set(valor);

    if (this.errorClave()) {
      this.errorClave.set('');
    }
  }

  generarClaveTemporal() {
    const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = new Uint32Array(10);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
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

    this.nuevaClave.set(generada);
    this.confirmarClave.set(generada);
    this.mostrarNuevaClave.set(true);
    this.mostrarConfirmarClave.set(true);
    this.errorClave.set('');
  }

  guardarNuevaClave() {
    const usuario = this.usuarioClave();
    if (!usuario || this.guardandoClave()) return;

    const nueva = this.nuevaClave().trim();
    const confirmar = this.confirmarClave().trim();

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

    this.tallerService.actualizarUsuarioEquipo(usuario.id, { nueva_password: nueva }).subscribe({
      next: () => {
        this.guardandoClave.set(false);
        this.exitoClave.set(`Contraseña actualizada para ${usuario.nombre_completo}.`);
        this.exito.set(`Contraseña actualizada para ${usuario.nombre_completo}`);
        this.nuevaClave.set('');
        this.confirmarClave.set('');

        this.cierreModalTimer = setTimeout(() => {
          this.usuarioClave.set(null);
          this.exitoClave.set('');
        }, 1200);
      },
      error: (err) => {
        this.guardandoClave.set(false);
        this.errorClave.set(err?.error?.mensaje || 'Error al cambiar la contraseña.');
      }
    });
  }

  esDueno(rol: string): boolean {
    const r = (rol || '').toLowerCase();
    return r === 'admin' || r === 'super_admin';
  }

  private limpiarTimer() {
    if (this.cierreModalTimer !== null) {
      clearTimeout(this.cierreModalTimer);
      this.cierreModalTimer = null;
    }
  }
}