import { Component, OnInit, inject, signal } from '@angular/core';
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
export class GestionEquipoComponent implements OnInit {
  private tallerService = inject(TallerService);
  auth = inject(AuthService);

  equipo = signal<any[]>([]);
  cargando = signal(false);
  guardando = signal(false);
  exito = signal('');
  error = signal('');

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

  cargarEquipo() {
    this.cargando.set(true);
    this.tallerService.listarEquipo().subscribe({
      next: (res) => {
        this.cargando.set(false);
        this.equipo.set(res.equipo || []);
      },
      error: (err) => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje || 'No se pudo cargar el equipo del taller');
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
    this.tallerService.crearUsuarioEquipo(this.nuevoUsuario).subscribe({
      next: (res) => {
        this.guardando.set(false);
        this.exito.set(res.mensaje || 'Integrante agregado correctamente');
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
        this.error.set(err.error?.mensaje || 'Error al registrar integrante');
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
      error: (err) => this.error.set(err.error?.mensaje || 'No se pudo cambiar el rol')
    });
  }

  toggleActivo(usuario: any) {
    this.error.set('');
    this.exito.set('');
    const nuevoEstado = !usuario.activo;
    this.tallerService.actualizarUsuarioEquipo(usuario.id, { activo: nuevoEstado }).subscribe({
      next: () => {
        this.exito.set(
          nuevoEstado
            ? `Acceso reactivado para ${usuario.nombre_completo}`
            : `Acceso suspendido para ${usuario.nombre_completo}`
        );
        this.cargarEquipo();
      },
      error: (err) => this.error.set(err.error?.mensaje || 'No se pudo actualizar el estado')
    });
  }

  resetearClave(usuario: any) {
    const nueva = prompt(`Nueva contraseña para ${usuario.nombre_completo} (mínimo 6 caracteres):`);
    if (!nueva) return;
    if (nueva.trim().length < 6) {
      this.error.set('La nueva contraseña debe tener al menos 6 caracteres');
      return;
    }

    this.tallerService.actualizarUsuarioEquipo(usuario.id, { nueva_password: nueva.trim() }).subscribe({
      next: () => this.exito.set(`Contraseña actualizada para ${usuario.nombre_completo}`),
      error: (err) => this.error.set(err.error?.mensaje || 'Error al cambiar contraseña')
    });
  }

  esDueno(rol: string): boolean {
    const r = (rol || '').toLowerCase();
    return r === 'admin' || r === 'super_admin';
  }
}