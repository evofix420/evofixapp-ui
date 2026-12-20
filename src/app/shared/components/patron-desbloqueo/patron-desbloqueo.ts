import { Component, EventEmitter, Input, OnChanges, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

interface Punto {
  id: number;
  x: number;
  y: number;
}

@Component({
  selector: 'app-patron-desbloqueo',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './patron-desbloqueo.html',
  styleUrl: './patron-desbloqueo.css'
})
export class PatronDesbloqueoComponent implements OnChanges {
  @Input() patron: string = '';
  @Input() soloLectura: boolean = false;
  @Output() patronChange = new EventEmitter<string>();

  readonly puntos: Punto[] = [
    { id: 1, x: 35, y: 35 },  { id: 2, x: 100, y: 35 },  { id: 3, x: 165, y: 35 },
    { id: 4, x: 35, y: 100 }, { id: 5, x: 100, y: 100 }, { id: 6, x: 165, y: 100 },
    { id: 7, x: 35, y: 165 }, { id: 8, x: 100, y: 165 }, { id: 9, x: 165, y: 165 }
  ];

  seleccionados = signal<number[]>([]);
  dibujando = false;

  ngOnChanges() {
    if (this.patron) {
      const nums = this.patron
        .split('-')
        .map(n => Number(n))
        .filter(n => n >= 1 && n <= 9);
      this.seleccionados.set(nums);
    } else {
      this.seleccionados.set([]);
    }
  }

  iniciarDibujo(id: number, event: PointerEvent) {
    if (this.soloLectura) return;
    event.preventDefault();
    this.dibujando = true;
    this.seleccionados.set([id]);
    this.emitir();
  }

  moverPuntero(event: PointerEvent) {
    if (!this.dibujando || this.soloLectura) return;
    event.preventDefault();

    const el = document.elementFromPoint(event.clientX, event.clientY);
    const dotAttr = el?.getAttribute('data-dot');
    if (dotAttr) {
      const id = Number(dotAttr);
      if (!this.seleccionados().includes(id)) {
        this.seleccionados.update(lista => [...lista, id]);
        this.emitir();
      }
    }
  }

  terminarDibujo() {
    if (!this.dibujando) return;
    this.dibujando = false;
  }

  limpiar() {
    if (this.soloLectura) return;
    this.seleccionados.set([]);
    this.emitir();
  }

  estaActivo(id: number): boolean {
    return this.seleccionados().includes(id);
  }

  ordenPunto(id: number): number {
    return this.seleccionados().indexOf(id) + 1;
  }

  puntosLinea(): string {
    return this.seleccionados()
      .map(id => this.puntos.find(p => p.id === id))
      .filter((p): p is Punto => !!p)
      .map(p => `${p.x},${p.y}`)
      .join(' ');
  }

  private emitir() {
    const valor = this.seleccionados().join('-');
    this.patronChange.emit(valor);
  }
}