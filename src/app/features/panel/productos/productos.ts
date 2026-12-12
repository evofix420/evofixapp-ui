import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ProductosService } from '../../../core/services/productos.service';
import { EscanerCodigoComponent } from '../../../shared/components/escaner-codigo/escaner-codigo';

@Component({
  selector: 'app-productos',
  standalone: true,
  imports: [CommonModule, FormsModule, EscanerCodigoComponent],
  templateUrl: './productos.html',
  styleUrl: './productos.css'
})
export class ProductosComponent implements OnInit {
  private productosService = inject(ProductosService);

  productos = signal<any[]>([]);
  categorias = signal<{ id: number; nombre: string }[]>([]);
  marcas = signal<{ id: number; nombre: string }[]>([]);

  cargando = signal(false);
  busqueda = '';

  modalAbierto = signal(false);
  editandoId = signal<number | null>(null);
  guardando = signal(false);
  errorModal = signal('');

  form = {
    categoria_id: null as number | null,
    marca_id: null as number | null,
    codigo_barras: '',
    sku: '',
    nombre: '',
    descripcion: '',
    precio_compra: 0,
    precio_venta: 0,
    stock: 0,
    stock_minimo: 3
  };

  ngOnInit() {
    this.cargarProductos();
    this.cargarCatalogos();
  }

  cargarCatalogos() {
    this.productosService.obtenerCatalogos().subscribe({
      next: (res) => {
        if (res.ok) {
          this.categorias.set(res.categorias || []);
          this.marcas.set(res.marcas || []);
        }
      }
    });
  }

  cargarProductos() {
    this.cargando.set(true);
    this.productosService.listar(this.busqueda.trim()).subscribe({
      next: (res) => {
        this.productos.set(res.productos || []);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false)
    });
  }

  onCodigoEscaneadoBusqueda(codigo: string) {
    this.busqueda = (codigo || '').trim();
    this.cargarProductos();
  }

  abrirModalNuevo() {
    this.editandoId.set(null);
    this.errorModal.set('');
    this.form = {
      categoria_id: null,
      marca_id: null,
      codigo_barras: '',
      sku: '',
      nombre: '',
      descripcion: '',
      precio_compra: 0,
      precio_venta: 0,
      stock: 1,
      stock_minimo: 3
    };
    this.modalAbierto.set(true);
  }

  abrirModalEditar(prod: any) {
    this.editandoId.set(prod.id);
    this.errorModal.set('');
    this.form = {
      categoria_id: prod.categoria_id ? Number(prod.categoria_id) : null,
      marca_id: prod.marca_id ? Number(prod.marca_id) : null,
      codigo_barras: prod.codigo_barras || '',
      sku: prod.sku || '',
      nombre: prod.nombre || '',
      descripcion: prod.descripcion || '',
      precio_compra: Number(prod.precio_compra || 0),
      precio_venta: Number(prod.precio_venta || 0),
      stock: Math.max(0, Math.floor(Number(prod.stock ?? 0))),
      stock_minimo:
        prod.stock_minimo !== undefined && prod.stock_minimo !== null
          ? Math.max(0, Math.floor(Number(prod.stock_minimo)))
          : 3
    };
    this.modalAbierto.set(true);
  }

  crearCategoriaRapida() {
    const nombre = prompt('Nombre de la nueva categoría (Ej: Pantallas, Baterías, Pines, Equipos):');
    if (!nombre?.trim()) return;

    this.productosService.crearCategoria(nombre).subscribe({
      next: (res) => {
        if (res.ok && res.categoria) {
          this.categorias.update((lista) => [...lista, res.categoria]);
          this.form.categoria_id = res.categoria.id;
        }
      },
      error: (err) => this.errorModal.set(err.error?.mensaje || 'No se pudo crear la categoría')
    });
  }

  crearMarcaRapida() {
    const nombre = prompt('Nombre de la nueva marca (Ej: Samsung, Xiaomi, Honor, Apple):');
    if (!nombre?.trim()) return;

    this.productosService.crearMarca(nombre).subscribe({
      next: (res) => {
        if (res.ok && res.marca) {
          this.marcas.update((lista) => [...lista, res.marca]);
          this.form.marca_id = res.marca.id;
        }
      },
      error: (err) => this.errorModal.set(err.error?.mensaje || 'No se pudo crear la marca')
    });
  }

  generarCodigoBarrasRapido() {
    this.form.codigo_barras = '775' + Math.floor(1000000000 + Math.random() * 9000000000).toString();
  }

  calcularGananciaUnitaria(): number {
    return Number((Number(this.form.precio_venta || 0) - Number(this.form.precio_compra || 0)).toFixed(2));
  }

  calcularMargenPorcentaje(): number {
    const venta = Number(this.form.precio_venta || 0);
    const compra = Number(this.form.precio_compra || 0);
    if (venta <= 0) return 0;
    if (compra <= 0) return 100;
    return ((venta - compra) / compra) * 100;
  }

  guardar() {
    if (!this.form.nombre.trim() || Number(this.form.precio_venta) <= 0) {
      this.errorModal.set('El nombre y un precio de venta mayor a 0 son obligatorios.');
      return;
    }

    this.guardando.set(true);
    this.errorModal.set('');

    const payload = {
      ...this.form,
      nombre: this.form.nombre.trim(),
      codigo_barras: (this.form.codigo_barras || '').trim(),
      sku: (this.form.sku || '').trim(),
      descripcion: (this.form.descripcion || '').trim(),
      precio_compra: Math.max(0, Number(this.form.precio_compra || 0)),
      precio_venta: Math.max(0, Number(this.form.precio_venta || 0)),
      stock: Math.max(0, Math.floor(Number(this.form.stock ?? 0))),
      stock_minimo: Math.max(0, Math.floor(Number(this.form.stock_minimo ?? 3)))
    };

    const id = this.editandoId();
    const peticion = id
      ? this.productosService.actualizar(id, payload)
      : this.productosService.crear(payload);

    peticion.subscribe({
      next: () => {
        this.guardando.set(false);
        this.modalAbierto.set(false);
        this.cargarProductos();
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorModal.set(err.error?.mensaje || 'Error al guardar producto');
      }
    });
  }

  eliminar(prod: any) {
    if (!confirm(`¿Seguro que deseas eliminar "${prod.nombre}" del inventario?`)) return;
    this.productosService.eliminar(prod.id).subscribe({
      next: () => this.cargarProductos()
    });
  }
}