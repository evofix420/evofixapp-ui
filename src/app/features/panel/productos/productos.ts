import { Component, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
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
export class ProductosComponent implements OnInit, OnDestroy {
  private productosService = inject(ProductosService);

  productos = signal<any[]>([]);
  categorias = signal<{ id: number; nombre: string }[]>([]);
  marcas = signal<{ id: number; nombre: string }[]>([]);

  cargando = signal(false);
  busqueda = '';
  exitoLista = signal('');
  errorLista = signal('');

  // Modal crear / editar producto
  modalAbierto = signal(false);
  editandoId = signal<number | null>(null);
  guardando = signal(false);
  errorModal = signal('');

  // Submodal rápido: nueva categoría o marca
  modalCatalogoTipo = signal<'categoria' | 'marca' | null>(null);
  nombreCatalogo = signal('');
  guardandoCatalogo = signal(false);
  errorCatalogo = signal('');

  // Modal confirmar eliminación
  productoEliminar = signal<any>(null);
  eliminando = signal(false);
  errorEliminar = signal('');

  private exitoTimer: ReturnType<typeof setTimeout> | null = null;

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

  ngOnDestroy() {
    this.limpiarTimerExito();
  }

  @HostListener('window:keydown.escape')
  onEscape() {
    if (this.modalCatalogoTipo()) {
      if (!this.guardandoCatalogo()) {
        this.cerrarModalCatalogo();
      }
      return;
    }

    if (this.productoEliminar()) {
      if (!this.eliminando()) {
        this.cerrarModalEliminar();
      }
      return;
    }

    if (this.modalAbierto() && !this.guardando()) {
      this.cerrarModalProducto();
    }
  }

  cargarCatalogos() {
    this.productosService.obtenerCatalogos().subscribe({
      next: (res) => {
        if (res?.ok) {
          this.categorias.set(
            (res.categorias || []).map((c: any) => ({ ...c, id: Number(c.id) }))
          );
          this.marcas.set(
            (res.marcas || []).map((m: any) => ({ ...m, id: Number(m.id) }))
          );
        }
      }
    });
  }

  cargarProductos() {
    this.cargando.set(true);
    this.errorLista.set('');

    this.productosService.listar(this.busqueda.trim()).subscribe({
      next: (res) => {
        this.productos.set(res?.productos || []);
        this.cargando.set(false);
      },
      error: (err) => {
        this.cargando.set(false);
        this.errorLista.set(
          err?.error?.mensaje || 'No se pudo cargar el inventario. Intenta nuevamente.'
        );
      }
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

  cerrarModalProducto() {
    if (this.guardando()) return;
    this.modalAbierto.set(false);
    this.errorModal.set('');
  }

  // =========================================================
  // SUBMODAL RÁPIDO: CATEGORÍA Y MARCA
  // =========================================================

  crearCategoriaRapida() {
    this.abrirModalCatalogo('categoria');
  }

  crearMarcaRapida() {
    this.abrirModalCatalogo('marca');
  }

  private abrirModalCatalogo(tipo: 'categoria' | 'marca') {
    this.nombreCatalogo.set('');
    this.errorCatalogo.set('');
    this.modalCatalogoTipo.set(tipo);
  }

  cerrarModalCatalogo() {
    if (this.guardandoCatalogo()) return;
    this.modalCatalogoTipo.set(null);
    this.nombreCatalogo.set('');
    this.errorCatalogo.set('');
  }

  onNombreCatalogoChange(valor: string) {
    this.nombreCatalogo.set(valor);
    if (this.errorCatalogo()) {
      this.errorCatalogo.set('');
    }
  }

  guardarCatalogoRapido() {
    const tipo = this.modalCatalogoTipo();
    if (!tipo || this.guardandoCatalogo()) return;

    const nombre = this.nombreCatalogo().trim();
    if (!nombre) {
      this.errorCatalogo.set(
        tipo === 'categoria'
          ? 'Ingresa el nombre de la categoría.'
          : 'Ingresa el nombre de la marca.'
      );
      return;
    }

    this.guardandoCatalogo.set(true);
    this.errorCatalogo.set('');

    if (tipo === 'categoria') {
      this.productosService.crearCategoria(nombre).subscribe({
        next: (res) => {
          this.guardandoCatalogo.set(false);
          if (res?.ok && res.categoria) {
            const cat = { ...res.categoria, id: Number(res.categoria.id) };
            this.categorias.update((lista) =>
              lista.some((c) => c.id === cat.id) ? lista : [...lista, cat]
            );
            this.form.categoria_id = cat.id;
            this.cerrarModalCatalogo();
            return;
          }
          this.errorCatalogo.set(res?.mensaje || 'No se pudo crear la categoría.');
        },
        error: (err) => {
          this.guardandoCatalogo.set(false);
          this.errorCatalogo.set(err?.error?.mensaje || 'No se pudo crear la categoría.');
        }
      });
      return;
    }

    this.productosService.crearMarca(nombre).subscribe({
      next: (res) => {
        this.guardandoCatalogo.set(false);
        if (res?.ok && res.marca) {
          const marca = { ...res.marca, id: Number(res.marca.id) };
          this.marcas.update((lista) =>
            lista.some((m) => m.id === marca.id) ? lista : [...lista, marca]
          );
          this.form.marca_id = marca.id;
          this.cerrarModalCatalogo();
          return;
        }
        this.errorCatalogo.set(res?.mensaje || 'No se pudo crear la marca.');
      },
      error: (err) => {
        this.guardandoCatalogo.set(false);
        this.errorCatalogo.set(err?.error?.mensaje || 'No se pudo crear la marca.');
      }
    });
  }

  // =========================================================
  // UTILIDADES DE PRODUCTO
  // =========================================================

  generarCodigoBarrasRapido() {
    const cuerpo = Math.floor(100000000 + Math.random() * 900000000).toString();
    const base12 = `775${cuerpo}`;
    let suma = 0;
    for (let i = 0; i < 12; i++) {
      suma += Number(base12[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const digitoControl = (10 - (suma % 10)) % 10;
    this.form.codigo_barras = `${base12}${digitoControl}`;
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
    if (this.guardando()) return;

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
        this.mostrarExito(
          id ? 'Producto actualizado correctamente.' : 'Producto agregado al inventario.'
        );
        this.cargarProductos();
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorModal.set(err?.error?.mensaje || 'Error al guardar producto.');
      }
    });
  }

  // =========================================================
  // MODAL DE CONFIRMACIÓN PARA ELIMINAR
  // =========================================================

  eliminar(prod: any) {
    this.errorLista.set('');
    this.errorEliminar.set('');
    this.productoEliminar.set(prod);
  }

  cerrarModalEliminar() {
    if (this.eliminando()) return;
    this.productoEliminar.set(null);
    this.errorEliminar.set('');
  }

  confirmarEliminar() {
    const prod = this.productoEliminar();
    if (!prod || this.eliminando()) return;

    this.eliminando.set(true);
    this.errorEliminar.set('');

    this.productosService.eliminar(prod.id).subscribe({
      next: () => {
        this.eliminando.set(false);
        this.productoEliminar.set(null);
        this.mostrarExito(`Producto "${prod.nombre}" eliminado del inventario.`);
        this.cargarProductos();
      },
      error: (err) => {
        this.eliminando.set(false);
        this.errorEliminar.set(
          err?.error?.mensaje ||
            'No se pudo eliminar el producto. Puede estar asociado a ventas u órdenes.'
        );
      }
    });
  }

  private mostrarExito(mensaje: string) {
    this.limpiarTimerExito();
    this.errorLista.set('');
    this.exitoLista.set(mensaje);
    this.exitoTimer = setTimeout(() => {
      this.exitoLista.set('');
    }, 3500);
  }

  private limpiarTimerExito() {
    if (this.exitoTimer !== null) {
      clearTimeout(this.exitoTimer);
      this.exitoTimer = null;
    }
  }
}