import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NotificacionService } from '../../../core/services/notificacion.service';

@Component({
  selector: 'app-toast-notificaciones',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="toast-contenedor" *ngIf="notiService.notificaciones().length > 0">
      <div
        class="toast-item"
        *ngFor="let item of notiService.notificaciones()"
        [ngClass]="'toast-' + item.tipo"
      >
        <div class="toast-cuerpo">
          <strong>{{ item.titulo }}</strong>
          <p>{{ item.mensaje }}</p>
        </div>
        <button type="button" class="toast-cerrar" (click)="notiService.cerrar(item.id)">✕</button>
      </div>
    </div>
  `,
  styles: [`
    .toast-contenedor {
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-width: 360px;
      width: calc(100% - 32px);
    }
    .toast-item {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 16px;
      border-radius: 12px;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.25);
      border-left: 5px solid #f59e0b;
      background: #1e293b;
      color: #f8fafc;
      animation: entrarToast 0.25s ease-out;
    }
    .toast-warning { border-left-color: #f59e0b; }
    .toast-danger  { border-left-color: #ef4444; background: #450a0a; }
    .toast-success { border-left-color: #10b981; }
    .toast-info    { border-left-color: #3b82f6; }
    .toast-cuerpo strong {
      display: block;
      font-size: 14px;
      margin-bottom: 4px;
    }
    .toast-cuerpo p {
      margin: 0;
      font-size: 13px;
      color: #cbd5e1;
      line-height: 1.35;
    }
    .toast-cerrar {
      background: transparent;
      border: none;
      color: #94a3b8;
      font-size: 15px;
      cursor: pointer;
      padding: 2px 4px;
    }
    .toast-cerrar:hover { color: #ffffff; }
    @keyframes entrarToast {
      from { opacity: 0; transform: translateY(14px); }
      to   { opacity: 1; transform: translateY(0); }
    }
  `]
})
export class ToastNotificacionesComponent {
  notiService = inject(NotificacionService);
}