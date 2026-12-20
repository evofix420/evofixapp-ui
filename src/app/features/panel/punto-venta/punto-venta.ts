import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ProductosService } from '../../../core/services/productos.service';
import { OrdenesService } from '../../../core/services/ordenes.service';
import { VentasService } from '../../../core/services/ventas.service';
import { ConsultasService } from '../../../core/services/consultas.service';
import type { Cliente } from '../../../core/services/clientes.service';
import { NotificacionService } from '../../../core/services/notificacion.service';
import { EscanerCodigoComponent } from '../../../shared/components/escaner-codigo/escaner-codigo';
import { TicketTermicoComponent } from '../../../shared/components/ticket-termico/ticket-termico';

@Component({
  selector: 'app-punto-venta',
  standalone: true,
  imports: [CommonModule, FormsModule, EscanerCodigoComponent, TicketTermicoComponent],
  templateUrl: './punto-venta.html',
  styleUrl: './punto-venta.css'
})
export class PuntoVentaComponent implements OnInit, OnChanges {
  private productosService = inject(ProductosService);
  private ordenesService = inject(OrdenesService);
  private ventasService = inject(VentasService);
  private consultasService = inject(ConsultasService);
  private notiService = inject(NotificacionService);

  @Input() ordenParaCobrar: any = null;
  @Input() clientePrecargado: Cliente | null = null;
  @Output() clientePrecargadoUsado = new EventEmitter<void>();
  @Output() ventaEmitida = new EventEmitter<void>();

  productosCatalogo = signal<any[]>([]);
  productosFiltrados = signal<any[]>([]);
  categorias = signal<{ id: number; nombre: string }[]>([]);
  marcas = signal<{ id: number; nombre: string }[]>([]);

  filtroProducto = '';
  categoriaFiltroId: number | null = null;

  servicioDesc = '';
  servicioPrecio: number | null = null;

  carrito = signal<any[]>([]);
  descuento = 0;
  efectivoRecibido: number | null = null;

  tipoComprobante = '00';
  metodoPago = 'efectivo';
  numeroOperacion = '';
  clienteDocNum = '';
  clienteNombre = '';
  clienteDatosReniec: any = null;
  buscandoCliente = signal(false);

  private clienteIdSeleccionado: number | null = null;
  private docClienteVinculado = '';

  ordenVinculada: any = null;
  mensajeError = signal('');
  procesando = signal(false);
  ticketGenerado = signal<any>(null);

  // Verificador y reimpresión de ticket por QR
  modalVerificarQR = signal(false);
  codigoTicketBuscar = '';
  buscandoTicketQR = signal(false);
  errorTicketQR = signal('');

  private consultaScannerActiva = false;

  // Modal nuevo producto completo
  modalProducto = signal(false);
  guardandoProducto = signal(false);
  errorModalProducto = signal('');
  nuevoProd = {
    categoria_id: null as number | null,
    marca_id: null as number | null,
    codigo_barras: '',
    sku: '',
    nombre: '',
    descripcion: '',
    precio_compra: 0,
    precio_venta: 0,
    stock: 1,
    stock_minimo: 3
  };

  ngOnInit() {
    this.cargarCatalogo();
    this.cargarCatalogosAuxiliares();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['ordenParaCobrar'] && this.ordenParaCobrar) {
      this.cargarOrdenParaCobro(this.ordenParaCobrar);
    }
    if (changes['clientePrecargado'] && this.clientePrecargado) {
      this.aplicarClientePrecargado(this.clientePrecargado);
    }
  }

  private aplicarClientePrecargado(cli: Cliente) {
    const tipoDoc =
      cli.tipo_doc_codigo === '6' || cli.tipo_doc_codigo === '4'
        ? cli.tipo_doc_codigo
        : '1';
    const doc = (cli.numero_documento || '').trim().replace(/\s+/g, '');
    const nombreCompleto =
      cli.nombre_completo?.trim() ||
      (tipoDoc === '6'
        ? (cli.razon_social || '').trim()
        : [cli.nombres, cli.apellido_paterno, cli.apellido_materno]
            .filter(Boolean)
            .join(' ')
            .trim());

    let avisoOrdenDesvinculada = false;
    if (this.ordenVinculada && Number(this.ordenVinculada.cliente_id) !== Number(cli.id)) {
      this.limpiarCarrito();
      avisoOrdenDesvinculada = true;
    }

    this.clienteIdSeleccionado = cli.id ?? null;
    this.docClienteVinculado = this.clienteIdSeleccionado ? doc : '';
    this.clienteDocNum = doc;
    this.clienteNombre = nombreCompleto;
    this.clienteDatosReniec = {
      id: cli.id ?? null,
      tipo_doc_codigo: tipoDoc,
      numero_documento: doc,
      nombres: tipoDoc === '6' ? '' : (cli.nombres || ''),
      apellido_paterno: tipoDoc === '6' ? '' : (cli.apellido_paterno || ''),
      apellido_materno: tipoDoc === '6' ? '' : (cli.apellido_materno || ''),
      razon_social: tipoDoc === '6' ? (cli.razon_social || '') : '',
      nombre_completo: nombreCompleto,
      direccion: cli.direccion || '',
      activo: cli.activo !== false
    };

    if (tipoDoc === '6') {
      this.tipoComprobante = '01';
    } else if (this.tipoComprobante === '01') {
      this.tipoComprobante = '00';
    }

    this.mensajeError.set('');

    const etiqueta = nombreCompleto || doc;
    const detalleExtra = avisoOrdenDesvinculada
      ? ' (se desvinculó la orden anterior)'
      : cli.activo === false
        ? ' (cliente inactivo)'
        : '';

    this.notiService.mostrar(
      'Cliente cargado en POS',
      `${etiqueta}${detalleExtra}`,
      cli.activo === false || avisoOrdenDesvinculada ? 'info' : 'success',
      3000
    );

    queueMicrotask(() => this.clientePrecargadoUsado.emit());
  }

  private cargarOrdenParaCobro(orden: any) {
    const total = Number(orden.costo_total || 0);
    const pagado = Number(orden.total_pagado || 0);

    if (total > 0 && pagado >= total) {
      const msg = `La orden ${orden.codigo_tracking} ya está cancelada al 100% (S/ ${total.toFixed(2)}).`;
      this.mensajeError.set(msg);
      this.notiService.mostrar('Orden ya pagada', msg, 'info', 4000);
      return;
    }

    if (
      this.clienteIdSeleccionado !== null &&
      Number(orden.cliente_id) !== Number(this.clienteIdSeleccionado)
    ) {
      this.clienteIdSeleccionado = null;
      this.docClienteVinculado = '';
    }

    this.mensajeError.set('');
    this.ordenVinculada = orden;
    const marcaNombre =
      typeof orden.marca === 'string'
        ? orden.marca
        : orden.marcas?.nombre || orden.marca?.nombre || '';
    const equipoTexto = [marcaNombre, orden.modelo].filter(Boolean).join(' ') || 'Equipo';

    this.carrito.set([
      {
        producto_id: null,
        stock_max: 999,
        descripcion: `Reparación: ${equipoTexto} (${orden.codigo_tracking})`,
        cantidad: 1,
        precio_unitario: total
      }
    ]);
  }

  private extraerCodigoOrden(valor: string): string | null {
    const match = (valor || '').trim().match(/\b(TRK-[A-Z0-9-]+)\b/i);
    return match ? match[1].toUpperCase() : null;
  }

  private buscarYCargarOrdenPorQR(codigoTracking: string) {
    if (this.consultaScannerActiva) return;
    this.consultaScannerActiva = true;
    this.mensajeError.set('');

    this.ordenesService.listarOrdenes(codigoTracking, '').subscribe({
      next: (res) => {
        this.consultaScannerActiva = false;
        const lista = res?.ordenes || res?.data || (Array.isArray(res) ? res : []);
        const orden =
          lista.find((o: any) => String(o.codigo_tracking || '').toUpperCase() === codigoTracking) ||
          lista[0];

        if (!orden) {
          const msg = `No se encontró ninguna orden con código "${codigoTracking}"`;
          this.mensajeError.set(msg);
          this.notiService.mostrar('Orden no encontrada', msg, 'info', 3500);
          return;
        }

        this.cargarOrdenParaCobro(orden);
        if (!this.mensajeError()) {
          this.notiService.mostrar(
            '📋 Orden cargada a caja',
            `${orden.codigo_tracking} · Saldo: S/ ${this.montoACobrarAhora().toFixed(2)}`,
            'success',
            2800
          );
        }
      },
      error: (err) => {
        this.consultaScannerActiva = false;
        const msg = err.error?.mensaje || `No se pudo consultar la orden ${codigoTracking}`;
        this.mensajeError.set(msg);
        this.notiService.mostrar('Error al buscar orden', msg, 'info', 3500);
      }
    });
  }

  cargarCatalogosAuxiliares() {
    this.productosService.obtenerCatalogos().subscribe({
      next: (res) => {
        if (res.ok) {
          this.categorias.set(res.categorias || []);
          this.marcas.set(res.marcas || []);
        }
      }
    });
  }

  onClienteDocChange() {
    const num = this.clienteDocNum.trim().replace(/\s+/g, '');

    if (num && num === this.docClienteVinculado && this.clienteIdSeleccionado !== null) {
      return;
    }

    this.clienteDatosReniec = null;
    this.clienteIdSeleccionado = null;
    this.docClienteVinculado = '';

    if (num === '00000000') return;
    if (!/^\d{8}$/.test(num) && !/^\d{11}$/.test(num)) return;

    if (num.length === 11 && this.tipoComprobante !== '01') {
      this.tipoComprobante = '01';
    }

    this.buscandoCliente.set(true);
    this.consultasService.buscarDocumento(num).subscribe({
      next: (res) => {
        this.buscandoCliente.set(false);
        if (this.clienteDocNum.trim().replace(/\s+/g, '') !== num) return;

        if (res?.ok && res.datos) {
          const d = res.datos;
          if (d.reservado) return;

          this.clienteDatosReniec = d;
          this.clienteNombre = d.nombre_completo || d.razon_social || '';

          if (res.origen === 'local' && d.id) {
            this.clienteIdSeleccionado = d.id;
            this.docClienteVinculado = num;
            if (d.activo === false) {
              this.notiService.mostrar(
                'Cliente inactivo',
                `${this.clienteNombre || num} está marcado como inactivo en el directorio.`,
                'info',
                3500
              );
            }
          }
        }
      },
      error: () => this.buscandoCliente.set(false)
    });
  }

  cargarCatalogo() {
    this.productosService.listar().subscribe({
      next: (res) => {
        this.productosCatalogo.set(res.productos || []);
        this.filtrarCatalogo();
      }
    });
  }

  seleccionarCategoriaFiltro(catId: number | null) {
    this.categoriaFiltroId = catId;
    this.filtrarCatalogo();
  }

  filtrarCatalogo() {
    const q = this.filtroProducto.toLowerCase().trim();
    const filtrados = this.productosCatalogo().filter(p => {
      const coincideCat = this.categoriaFiltroId === null || Number(p.categoria_id) === this.categoriaFiltroId;
      if (!coincideCat) return false;
      if (!q) return true;

      return (
        p.nombre.toLowerCase().includes(q) ||
        (p.codigo_barras && p.codigo_barras.toLowerCase().includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q))
      );
    });
    this.productosFiltrados.set(filtrados);
  }

  procesarEnterBuscador() {
    const val = this.filtroProducto.trim();
    if (!val) return;

    if (val.includes('|') || val.includes('/ticket/') || /^(NV|B|F)\d{2,3}-\d+$/i.test(val)) {
      this.buscarTicketPorQR(val);
      this.filtroProducto = '';
      this.filtrarCatalogo();
      return;
    }

    const tracking = this.extraerCodigoOrden(val);
    if (tracking) {
      this.buscarYCargarOrdenPorQR(tracking);
      this.filtroProducto = '';
      this.filtrarCatalogo();
      return;
    }

    const exacto = this.productosCatalogo().find(
      p => p.codigo_barras === val || (p.sku && p.sku.toLowerCase() === val.toLowerCase())
    );
    if (exacto) {
      this.agregarProductoAlCarrito(exacto);
      this.filtroProducto = '';
      this.filtrarCatalogo();
    } else if (this.productosFiltrados().length === 1) {
      this.agregarProductoAlCarrito(this.productosFiltrados()[0]);
      this.filtroProducto = '';
      this.filtrarCatalogo();
    }
  }

  escanearYAgregar(codigo: string) {
    this.mensajeError.set('');
    const limpio = (codigo || '').trim();
    if (!limpio) return;

    // 1. QR de comprobante (SUNAT con pipes, URL /ticket/ o serie NV01/B001/F001)
    if (
      limpio.includes('|') ||
      limpio.includes('/ticket/') ||
      /^(NV|B|F)\d{2,3}-\d+$/i.test(limpio)
    ) {
      this.buscarTicketPorQR(limpio);
      return;
    }

    // 2. QR de orden de servicio (TRK-... o enlace de seguimiento)
    const tracking = this.extraerCodigoOrden(limpio);
    if (tracking) {
      this.buscarYCargarOrdenPorQR(tracking);
      return;
    }

    // 3. Coincidencia inmediata en catálogo cargado (código de barras o SKU)
    const q = limpio.toLowerCase();
    const enMemoria = this.productosCatalogo().find(
      p =>
        (p.codigo_barras && String(p.codigo_barras).trim().toLowerCase() === q) ||
        (p.sku && String(p.sku).trim().toLowerCase() === q)
    );

    if (enMemoria) {
      this.agregarProductoAlCarrito(enMemoria);
      if (!this.mensajeError()) {
        this.notiService.mostrar('✅ Agregado (+1)', enMemoria.nombre, 'success', 2000);
      }
      return;
    }

    // 4. Consulta al backend por código de barras (bloqueada si ya hay una en curso)
    if (this.consultaScannerActiva) return;
    this.consultaScannerActiva = true;

    this.productosService.buscarPorBarras(limpio).subscribe({
      next: (res) => {
        this.consultaScannerActiva = false;
        if (res?.producto) {
          this.agregarProductoAlCarrito(res.producto);
          if (!this.mensajeError()) {
            this.notiService.mostrar('✅ Agregado (+1)', res.producto.nombre, 'success', 2000);
          }
        } else {
          const msg = `No se encontró producto con código "${limpio}"`;
          this.mensajeError.set(msg);
          this.notiService.mostrar('Código no encontrado', msg, 'info', 3500);
        }
      },
      error: (err) => {
        this.consultaScannerActiva = false;
        const msg = err.error?.mensaje || `No se encontró producto con código "${limpio}"`;
        this.mensajeError.set(msg);
        this.notiService.mostrar('Código no encontrado', msg, 'info', 3500);
      }
    });
  }

  agregarProductoAlCarrito(prod: any) {
    const stockDisponible = Math.max(0, Math.floor(Number(prod.stock ?? 0)));
    if (stockDisponible <= 0) {
      this.mensajeError.set(`Sin stock disponible para ${prod.nombre}`);
      return;
    }
    this.mensajeError.set('');

    this.carrito.update(items => {
      const idx = items.findIndex(i => i.producto_id === prod.id);
      if (idx >= 0) {
        if (items[idx].cantidad + 1 > stockDisponible) {
          this.mensajeError.set(`Stock máximo alcanzado (${stockDisponible} uds)`);
          return items;
        }
        const copia = [...items];
        copia[idx] = {
          ...copia[idx],
          stock_max: stockDisponible,
          cantidad: copia[idx].cantidad + 1
        };
        return copia;
      }
      return [
        ...items,
        {
          producto_id: prod.id,
          stock_max: stockDisponible,
          descripcion: prod.nombre,
          cantidad: 1,
          precio_unitario: Number(prod.precio_venta || 0)
        }
      ];
    });
  }

  agregarServicioLibre() {
    if (!this.servicioDesc.trim() || !this.servicioPrecio || this.servicioPrecio <= 0) return;
    this.carrito.update(items => [
      ...items,
      {
        producto_id: null,
        stock_max: 999,
        descripcion: this.servicioDesc.trim(),
        cantidad: 1,
        precio_unitario: Number(this.servicioPrecio)
      }
    ]);
    this.servicioDesc = '';
    this.servicioPrecio = null;
  }

  cambiarCantidad(index: number, delta: number) {
    this.carrito.update(items => {
      const item = items[index];
      const nueva = item.cantidad + delta;
      if (nueva <= 0) return items.filter((_, i) => i !== index);
      if (nueva > item.stock_max) {
        this.mensajeError.set(`Solo hay ${item.stock_max} unidades en stock`);
        return items;
      }
      const copia = [...items];
      copia[index] = { ...item, cantidad: nueva };
      return copia;
    });
  }

  actualizarPrecioItem(index: number, nuevoPrecio: number) {
    const valor = Math.max(0, Number(nuevoPrecio || 0));
    this.carrito.update(items => {
      const copia = [...items];
      copia[index] = { ...copia[index], precio_unitario: valor };
      return copia;
    });
  }

  quitarItem(index: number) {
    this.carrito.update(items => items.filter((_, i) => i !== index));
  }

  limpiarCarrito() {
    this.carrito.set([]);
    this.descuento = 0;
    this.efectivoRecibido = null;
    this.ordenVinculada = null;
    this.mensajeError.set('');
  }

  subtotalBruto(): number {
    return this.carrito().reduce((acc, i) => acc + i.cantidad * i.precio_unitario, 0);
  }

  montoACobrarAhora(): number {
    const neto = Math.max(0, this.subtotalBruto() - Number(this.descuento || 0));
    if (this.ordenVinculada) {
      return Math.max(0, neto - Number(this.ordenVinculada.total_pagado || 0));
    }
    return neto;
  }

  vueltoCalculado(): number {
    if (this.metodoPago !== 'efectivo' || !this.efectivoRecibido) return 0;
    return Math.max(0, Number((this.efectivoRecibido - this.montoACobrarAhora()).toFixed(2)));
  }

  fijarEfectivoRapido(monto: number) {
    this.efectivoRecibido = monto;
  }

  emitirVenta() {
    if (this.procesando()) return;

    if (this.carrito().length === 0) {
      this.mensajeError.set('Agrega al menos un producto o servicio para cobrar');
      return;
    }

    const docLimpio = this.clienteDocNum.trim().replace(/\s+/g, '');

    if (this.tipoComprobante === '01' && (!/^\d{11}$/.test(docLimpio) || !this.clienteNombre.trim())) {
      this.mensajeError.set('Para Factura debes ingresar RUC de 11 dígitos y Razón Social');
      return;
    }

    if (
      this.metodoPago === 'efectivo' &&
      this.efectivoRecibido !== null &&
      this.efectivoRecibido > 0 &&
      this.efectivoRecibido < this.montoACobrarAhora()
    ) {
      this.mensajeError.set('El efectivo recibido es menor al importe a cobrar');
      return;
    }

    this.procesando.set(true);
    this.mensajeError.set('');

    const efectivoIngresado = this.metodoPago === 'efectivo' ? Number(this.efectivoRecibido || 0) : 0;
    const vueltoFinal = this.vueltoCalculado();

    const clienteIdDirectorio =
      this.clienteIdSeleccionado && this.docClienteVinculado === docLimpio
        ? this.clienteIdSeleccionado
        : null;
    const clienteIdFinal = this.ordenVinculada?.cliente_id || clienteIdDirectorio || null;

    const payload: any = {
      tipo_comprobante: this.tipoComprobante,
      cliente_id: clienteIdFinal,
      orden_id: this.ordenVinculada?.id || null,
      items: this.carrito(),
      descuento: Number(this.descuento || 0),
      metodo_pago: this.metodoPago,
      numero_operacion: this.metodoPago !== 'efectivo' ? (this.numeroOperacion.trim() || null) : null,
      monto_pagado: this.montoACobrarAhora()
    };

    if (!this.ordenVinculada && !clienteIdDirectorio && docLimpio) {
      const esRuc = /^\d{11}$/.test(docLimpio);
      const tipoDoc = this.clienteDatosReniec?.tipo_doc_codigo || (esRuc ? '6' : '1');
      payload.cliente_nuevo = {
        tipo_doc_codigo: tipoDoc,
        numero_documento: docLimpio,
        nombres: esRuc ? null : (this.clienteDatosReniec?.nombres || this.clienteNombre.trim()),
        apellido_paterno: esRuc ? null : (this.clienteDatosReniec?.apellido_paterno || ''),
        apellido_materno: esRuc ? null : (this.clienteDatosReniec?.apellido_materno || ''),
        razon_social: esRuc ? (this.clienteDatosReniec?.razon_social || this.clienteNombre.trim()) : null,
        nombre_completo: this.clienteNombre.trim() || 'CLIENTE'
      };
    }

    this.ventasService.emitirTicket(payload).subscribe({
      next: (res) => {
        this.procesando.set(false);
        const ticket = res.ticket;
        if (ticket?.pago && efectivoIngresado > 0) {
          ticket.pago.efectivo_recibido = efectivoIngresado;
          ticket.pago.vuelto = vueltoFinal;
        }
        this.ticketGenerado.set(ticket);

        if (res.advertencias?.length > 0) {
          this.notiService.mostrar('Aviso al emitir', res.advertencias.join(' '), 'info', 4500);
        }
        if (res.alertas_stock?.length > 0) {
          this.notiService.notificarStockBajo(res.alertas_stock);
        }
        this.ventaEmitida.emit();

        this.limpiarCarrito();
        this.clienteDocNum = '';
        this.clienteNombre = '';
        this.clienteDatosReniec = null;
        this.clienteIdSeleccionado = null;
        this.docClienteVinculado = '';
        this.numeroOperacion = '';
        this.cargarCatalogo();
      },
      error: (err) => {
        this.procesando.set(false);
        this.mensajeError.set(err.error?.mensaje || 'Error al emitir el comprobante');
      }
    });
  }

  // --- Verificador y Reimpresión de Ticket por QR ---
  abrirVerificadorQR() {
    this.codigoTicketBuscar = '';
    this.errorTicketQR.set('');
    this.modalVerificarQR.set(true);
  }

  buscarTicketPorQR(codigoParam?: string) {
    const codigo = (codigoParam ?? this.codigoTicketBuscar).trim();
    if (!codigo) return;

    this.buscandoTicketQR.set(true);
    this.errorTicketQR.set('');

    this.ventasService.consultarPorQR(codigo).subscribe({
      next: (res) => {
        this.buscandoTicketQR.set(false);
        if (res.ok && res.ticket) {
          this.modalVerificarQR.set(false);
          this.ticketGenerado.set(res.ticket);
        }
      },
      error: (err) => {
        this.buscandoTicketQR.set(false);
        const msg = err.error?.mensaje || 'No se encontró ningún comprobante con ese QR';
        this.errorTicketQR.set(msg);
        if (!this.modalVerificarQR()) {
          this.mensajeError.set(msg);
        }
      }
    });
  }

  // --- Modal Nuevo Repuesto Completo ---
  abrirModalNuevoProducto() {
    this.errorModalProducto.set('');
    this.nuevoProd = {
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
    this.modalProducto.set(true);
  }

  generarCodigoBarrasRapido() {
    this.nuevoProd.codigo_barras = '775' + Math.floor(1000000000 + Math.random() * 9000000000).toString();
  }

  crearCategoriaRapida() {
    const nombre = prompt('Nombre de la nueva categoría (Ej: Pantallas, Baterías, Pines, Equipos):');
    if (!nombre?.trim()) return;

    this.productosService.crearCategoria(nombre).subscribe({
      next: (res) => {
        if (res.ok && res.categoria) {
          this.categorias.update(lista => [...lista, res.categoria]);
          this.nuevoProd.categoria_id = res.categoria.id;
        }
      },
      error: (err) => this.errorModalProducto.set(err.error?.mensaje || 'No se pudo crear la categoría')
    });
  }

  crearMarcaRapida() {
    const nombre = prompt('Nombre de la nueva marca (Ej: Samsung, Xiaomi, Honor, Apple):');
    if (!nombre?.trim()) return;

    this.productosService.crearMarca(nombre).subscribe({
      next: (res) => {
        if (res.ok && res.marca) {
          this.marcas.update(lista => [...lista, res.marca]);
          this.nuevoProd.marca_id = res.marca.id;
        }
      },
      error: (err) => this.errorModalProducto.set(err.error?.mensaje || 'No se pudo crear la marca')
    });
  }

  calcularGananciaNuevoProd(): number {
    return Number((Number(this.nuevoProd.precio_venta || 0) - Number(this.nuevoProd.precio_compra || 0)).toFixed(2));
  }

  guardarNuevoProducto() {
    if (!this.nuevoProd.nombre.trim() || this.nuevoProd.precio_venta <= 0) {
      this.errorModalProducto.set('El nombre y un precio de venta mayor a 0 son obligatorios.');
      return;
    }

    this.guardandoProducto.set(true);
    this.errorModalProducto.set('');

    this.productosService.crear(this.nuevoProd).subscribe({
      next: (res) => {
        this.guardandoProducto.set(false);
        this.modalProducto.set(false);
        this.cargarCatalogo();
        if (res.producto && res.producto.stock > 0) {
          this.agregarProductoAlCarrito(res.producto);
        }
      },
      error: (err) => {
        this.guardandoProducto.set(false);
        this.errorModalProducto.set(err.error?.mensaje || 'Error al guardar repuesto');
      }
    });
  }
}