import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { VentasService } from '../../../../core/services/ventas.service';

@Component({
  selector: 'app-resumen-estadisticas',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './resumen-estadisticas.html',
  styleUrl: './resumen-estadisticas.css'
})
export class ResumenEstadisticasComponent implements OnInit {
  private ventasService = inject(VentasService);

  cargando = signal(true);
  datos = signal<any>(null);

  maxDiaGrafico = computed(() => {
    const lista = this.datos()?.grafico_7_dias || [];
    const max = Math.max(...lista.map((d: any) => Number(d.total || 0)), 1);
    return max;
  });

  ngOnInit() {
    this.cargar();
  }

  cargar() {
    this.cargando.set(true);
    this.ventasService.obtenerEstadisticas().subscribe({
      next: (res) => {
        this.datos.set(res);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false)
    });
  }

  alturaBarra(monto: number): number {
    const max = this.maxDiaGrafico();
    if (!monto || max <= 0) return 6;
    return Math.max(8, Math.round((monto / max) * 100));
  }
}