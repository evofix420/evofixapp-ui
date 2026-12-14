import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private router = inject(Router);

  email = '';
  password = '';
  recordarCorreo = true;

  mostrarPassword = signal(false);
  cargando = signal(false);
  servidorDespertando = signal(false);
  error = signal('');

  private timerDemora: ReturnType<typeof setTimeout> | null = null;

  ngOnInit() {
    if (this.authService.estaAutenticado()) {
      this.router.navigate(['/panel']);
      return;
    }

    const correoGuardado = localStorage.getItem('taller_ultimo_email');
    if (correoGuardado) {
      this.email = correoGuardado;
    }
  }

  ngOnDestroy() {
    this.limpiarTimers();
  }

  alternarPassword() {
    this.mostrarPassword.update(v => !v);
  }

  iniciarSesion() {
    const correoLimpio = this.email.trim().toLowerCase();
    const clave = this.password;

    if (!correoLimpio || !clave) {
      this.error.set('Ingresa tu correo electrónico y contraseña.');
      return;
    }

    this.cargando.set(true);
    this.servidorDespertando.set(false);
    this.error.set('');

    this.timerDemora = setTimeout(() => {
      if (this.cargando()) {
        this.servidorDespertando.set(true);
      }
    }, 3200);

    this.authService.login(correoLimpio, clave).subscribe({
      next: (res) => {
        this.limpiarTimers();
        this.cargando.set(false);

        if (res?.ok === false || !res?.token) {
          this.error.set(res?.mensaje || 'No se pudo iniciar sesión.');
          return;
        }

        if (this.recordarCorreo) {
          localStorage.setItem('taller_ultimo_email', correoLimpio);
        } else {
          localStorage.removeItem('taller_ultimo_email');
        }

        this.router.navigate(['/panel']);
      },
      error: (err) => {
        this.limpiarTimers();
        this.cargando.set(false);
        this.error.set(
          err.error?.mensaje ||
            err.error?.message ||
            'Error al conectar con el servidor'
        );
      }
    });
  }

  private limpiarTimers() {
    if (this.timerDemora) {
      clearTimeout(this.timerDemora);
      this.timerDemora = null;
    }
    this.servidorDespertando.set(false);
  }
}