import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
  Output,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  Cliente,
  ClientePayload,
  ClientesService,
  ComprobanteHistorialCliente,
  OrdenHistorialCliente,
  ResumenHistorialCliente,
  TipoCliente,
  TipoDocCodigo
} from '../../../core/services/clientes.service';
import { ConsultasService } from '../../../core/services/consultas.service';
import { AuthService } from '../../../core/services/auth.service';

interface ClienteForm {
  tipo_doc_codigo: TipoDocCodigo;
  numero_documento: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  razon_social: string;
  tipo_cliente: TipoCliente;
  telefono: string;
  telefono_secundario: string;
  email: string;
  direccion: string;
  distrito: string;
  ubigeo: string;
  notas: string;
}

interface ClienteDuplicadoInfo {
  id: number;
  tipo_doc_codigo: string;
  numero_documento: string;
  nombres: string | null;
  apellido_paterno: string | null;
  apellido_materno: string | null;
  razon_social: string | null;
  nombre_completo: string;
  tipo_cliente: string;
  telefono: string | null;
  telefono_secundario: string | null;
  email: string | null;
  direccion: string | null;
  distrito: string | null;
  ubigeo: string | null;
  notas: string | null;
  activo: boolean;
}

const REGEX_DNI = /^\d{8}$/;
const REGEX_RUC = /^\d{11}$/;
const REGEX_CE = /^[A-Z0-9-]{4,15}$/;
const REGEX_TEL = /^[0-9+\-\s()]{6,30}$/;
const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_UBIGEO = /^\d{6}$/;

@Component({
  selector: 'app-clientes',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './clientes.html',
  styleUrl: './clientes.css'
})
export class ClientesComponent implements OnInit, OnDestroy {
  private clientesService = inject(ClientesService);
  private consultasService = inject(ConsultasService);
  private auth = inject(AuthService);

  // Se activa desde Dashboard cuando conectemos nueva-orden y punto-venta
  @Input() habilitarAtajos = false;
  @Output() nuevaOrden = new EventEmitter<Cliente>();
  @Output() enviarAPos = new EventEmitter<Cliente>();

  // Listado y filtros
  clientes = signal<Cliente[]>([]);
  cargando = signal(false);
  exportando = signal(false);
  exitoLista = signal('');
  errorLista = signal('');

  busqueda = '';
  filtroTipoDoc = signal('');
  filtroTipoCliente = signal('');
  filtroActivo = signal<'todos' | 'true' | 'false'>('todos');

  pagina = signal(1);
  readonly limite = 25;
  total = signal(0);
  totalPaginas = signal(1);

  // Permisos (alineado con PATCH /:id/estado y DELETE /:id)
  puedeGestionarEstado = computed(() => {
    const rol = String(this.auth.usuarioActual()?.rol || '').trim().toLowerCase();
    return rol === 'admin' || rol === 'super_admin';
  });

  tieneFiltrosActivos = computed(() => {
    return Boolean(
      this.busqueda.trim() ||
        this.filtroTipoDoc() ||
        this.filtroTipoCliente() ||
        this.filtroActivo() !== 'todos'
    );
  });

  // Modal crear / editar
  modalAbierto = signal(false);
  editandoId = signal<number | null>(null);
  guardando = signal(false);
  buscandoDoc = signal(false);
  errorModal = signal('');
  infoConsulta = signal('');
  estadoSunat = signal('');
  condicionSunat = signal('');
  duplicadoEncontrado = signal<ClienteDuplicadoInfo | null>(null);
  mostrarExtras = signal(false);

  form: ClienteForm = this.crearFormVacio();

  // Modal historial
  clienteHistorial = signal<Cliente | null>(null);
  cargandoHistorial = signal(false);
  errorHistorial = signal('');
  resumenHistorial = signal<ResumenHistorialCliente | null>(null);
  ordenesHistorial = signal<OrdenHistorialCliente[]>([]);
  comprobantesHistorial = signal<ComprobanteHistorialCliente[]>([]);
  tabHistorial = signal<'ordenes' | 'comprobantes'>('ordenes');

  // Modal confirmar eliminar / inactivar
  clienteAccion = signal<Cliente | null>(null);
  tipoAccionModal = signal<'eliminar' | 'inactivar' | null>(null);
  procesandoAccion = signal(false);
  errorAccionModal = signal('');
  ofrecerInactivar = signal(false);
  cambiandoEstadoId = signal<number | null>(null);

  private busquedaTimer: ReturnType<typeof setTimeout> | null = null;
  private exitoTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit() {
    this.cargarClientes();
  }

  ngOnDestroy() {
    this.limpiarTimers();
  }

  @HostListener('window:keydown.escape')
  onEscape() {
    if (this.tipoAccionModal()) {
      if (!this.procesandoAccion()) this.cerrarModalAccion();
      return;
    }
    if (this.clienteHistorial()) {
      this.cerrarModalHistorial();
      return;
    }
    if (this.modalAbierto() && !this.guardando()) {
      this.cerrarModalCliente();
    }
  }

  // =========================================================
  // LISTADO, FILTROS Y PAGINACIÓN
  // =========================================================

  cargarClientes(resetPagina = false) {
    if (resetPagina) this.pagina.set(1);

    this.cargando.set(true);
    this.errorLista.set('');

    this.clientesService
      .listar({
        buscar: this.busqueda.trim(),
        tipo_doc: this.filtroTipoDoc(),
        tipo_cliente: this.filtroTipoCliente(),
        activo: this.filtroActivo(),
        page: this.pagina(),
        limit: this.limite
      })
      .subscribe({
        next: (res) => {
          this.cargando.set(false);
          this.clientes.set(res?.clientes || []);
          this.total.set(res?.total ?? (res?.clientes || []).length);
          this.totalPaginas.set(Math.max(1, res?.total_paginas || 1));
          if (this.pagina() > this.totalPaginas()) {
            this.pagina.set(this.totalPaginas());
          }
        },
        error: (err) => {
          this.cargando.set(false);
          this.errorLista.set(
            err?.error?.mensaje || 'No se pudo cargar el directorio de clientes.'
          );
        }
      });
  }

  onBusquedaChange(valor: string) {
    this.busqueda = valor;
    if (this.busquedaTimer !== null) clearTimeout(this.busquedaTimer);
    this.busquedaTimer = setTimeout(() => {
      this.cargarClientes(true);
    }, 350);
  }

  aplicarBusquedaManual() {
    if (this.busquedaTimer !== null) {
      clearTimeout(this.busquedaTimer);
      this.busquedaTimer = null;
    }
    this.cargarClientes(true);
  }

  seleccionarFiltroDoc(codigo: string) {
    this.filtroTipoDoc.set(codigo);
    this.aplicarBusquedaManual();
  }

  seleccionarFiltroTipoCliente(tipo: string) {
    this.filtroTipoCliente.set(tipo);
    this.aplicarBusquedaManual();
  }

  seleccionarFiltroEstado(estado: 'todos' | 'true' | 'false') {
    this.filtroActivo.set(estado);
    this.aplicarBusquedaManual();
  }

  limpiarFiltros() {
    this.busqueda = '';
    this.filtroTipoDoc.set('');
    this.filtroTipoCliente.set('');
    this.filtroActivo.set('todos');
    this.aplicarBusquedaManual();
  }

  cambiarPagina(delta: number) {
    const destino = this.pagina() + delta;
    if (destino < 1 || destino > this.totalPaginas() || this.cargando()) return;
    this.pagina.set(destino);
    this.cargarClientes(false);
  }

  // =========================================================
  // HELPERS DE PRESENTACIÓN
  // =========================================================

  etiquetaDoc(codigo: string): string {
    if (codigo === '6') return 'RUC';
    if (codigo === '4') return 'CE';
    return 'DNI';
  }

  etiquetaTipoCliente(tipo?: string): string {
    switch ((tipo || 'final').toLowerCase()) {
      case 'tecnico':
        return 'Técnico';
      case 'empresa':
        return 'Empresa';
      case 'frecuente':
        return 'Frecuente';
      default:
        return 'Final';
    }
  }

  nombreMostrar(cli: Cliente): string {
    if (cli.nombre_completo && cli.nombre_completo.trim()) {
      return cli.nombre_completo.trim();
    }
    if (cli.tipo_doc_codigo === '6') {
      return (cli.razon_social || '').trim();
    }
    return [cli.nombres, cli.apellido_paterno, cli.apellido_materno]
      .filter(Boolean)
      .join(' ')
      .trim();
  }

  urlWhatsApp(cli: Cliente): string {
    const digitos = String(cli.telefono || '').replace(/\D/g, '');
    if (!digitos) return '';

    let numero = digitos;
    if (!numero.startsWith('51') && numero.length <= 9) {
      numero = `51${numero}`;
    }

    const nombre = this.nombreMostrar(cli);
    const saludo = nombre
      ? `Hola ${nombre}, te escribimos del servicio técnico.`
      : 'Hola, te escribimos del servicio técnico.';

    return `https://wa.me/${numero}?text=${encodeURIComponent(saludo)}`;
  }

  emitirNuevaOrden(cli: Cliente) {
    if (cli.activo === false) return;
    this.nuevaOrden.emit(cli);
  }

  emitirEnviarAPos(cli: Cliente) {
    if (cli.activo === false) return;
    this.enviarAPos.emit(cli);
  }

  etiquetaBotonBuscarDoc(): string {
    if (this.buscandoDoc()) return 'Buscando...';
    if (this.form.tipo_doc_codigo === '6') {
      return this.editandoId() ? '↻ SUNAT' : '🔍 SUNAT';
    }
    if (this.form.tipo_doc_codigo === '1') {
      return this.editandoId() ? '↻ RENIEC' : '🔍 RENIEC';
    }
    return 'Verificar';
  }

  maxLenDocumento(): number {
    if (this.form.tipo_doc_codigo === '1') return 8;
    if (this.form.tipo_doc_codigo === '6') return 11;
    return 15;
  }

  placeholderDocumento(): string {
    if (this.form.tipo_doc_codigo === '6') return 'Ej: 20601234567';
    if (this.form.tipo_doc_codigo === '4') return 'Ej: 001234567';
    return 'Ej: 71234567';
  }

  documentoListoParaBuscar(): boolean {
    const num = this.form.numero_documento.trim();
    if (this.form.tipo_doc_codigo === '1') return REGEX_DNI.test(num);
    if (this.form.tipo_doc_codigo === '6') return REGEX_RUC.test(num);
    return REGEX_CE.test(num.toUpperCase());
  }

  // =========================================================
  // EXPORTACIÓN CSV (UTF-8 con BOM para Excel)
  // =========================================================

  exportarCsv() {
    if (this.exportando() || this.total() === 0) return;

    this.exportando.set(true);
    this.errorLista.set('');

    this.clientesService
      .listar({
        buscar: this.busqueda.trim(),
        tipo_doc: this.filtroTipoDoc(),
        tipo_cliente: this.filtroTipoCliente(),
        activo: this.filtroActivo(),
        page: 1,
        limit: 500
      })
      .subscribe({
        next: (res) => {
          this.exportando.set(false);
          const filas = res?.clientes || [];
          if (filas.length === 0) {
            this.errorLista.set('No hay clientes para exportar con los filtros actuales.');
            return;
          }

          const encabezado = [
            'Tipo Doc',
            'Nro Documento',
            'Nombre / Razón Social',
            'Tipo Cliente',
            'Teléfono',
            'Teléfono Secundario',
            'Email',
            'Dirección',
            'Distrito',
            'Ubigeo',
            'Notas',
            'Estado'
          ];

          const lineas = [
            encabezado.map((c) => this.escaparCsv(c)).join(','),
            ...filas.map((c) =>
              [
                this.etiquetaDoc(c.tipo_doc_codigo),
                c.numero_documento,
                this.nombreMostrar(c),
                this.etiquetaTipoCliente(c.tipo_cliente),
                c.telefono || '',
                c.telefono_secundario || '',
                c.email || '',
                c.direccion || '',
                c.distrito || '',
                c.ubigeo || '',
                c.notas || '',
                c.activo === false ? 'Inactivo' : 'Activo'
              ]
                .map((v) => this.escaparCsv(String(v)))
                .join(',')
            )
          ];

          const blob = new Blob(['\uFEFF' + lineas.join('\r\n')], {
            type: 'text/csv;charset=utf-8;'
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const fecha = new Date().toISOString().slice(0, 10);
          a.href = url;
          a.download = `clientes_${fecha}.csv`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);

          const totalDisponible = res?.total ?? filas.length;
          if (totalDisponible > filas.length) {
            this.mostrarExito(
              `CSV exportado con los primeros ${filas.length} de ${totalDisponible} clientes.`
            );
          } else {
            this.mostrarExito(`CSV exportado (${filas.length} clientes).`);
          }
        },
        error: (err) => {
          this.exportando.set(false);
          this.errorLista.set(err?.error?.mensaje || 'No se pudo exportar el directorio CSV.');
        }
      });
  }

  private escaparCsv(valor: string): string {
    const raw = String(valor ?? '').replace(/\r?\n/g, ' ');
    const seguro = /^[=@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${seguro.replace(/"/g, '""')}"`;
  }

  // =========================================================
  // MODAL CREAR / EDITAR + BÚSQUEDA RENIEC / SUNAT
  // =========================================================

  abrirModalNuevo() {
    this.editandoId.set(null);
    this.form = this.crearFormVacio();
    this.limpiarEstadoConsultaDoc();
    this.errorModal.set('');
    this.mostrarExtras.set(false);
    this.modalAbierto.set(true);
  }

  abrirModalEditar(cli: Cliente | ClienteDuplicadoInfo) {
    this.editandoId.set(cli.id);
    this.limpiarEstadoConsultaDoc();
    this.errorModal.set('');

    const tipoDoc: TipoDocCodigo =
      cli.tipo_doc_codigo === '6' || cli.tipo_doc_codigo === '4' ? cli.tipo_doc_codigo : '1';
    const tipoCliRaw = String(cli.tipo_cliente || 'final').toLowerCase();
    const tipoCliente: TipoCliente =
      tipoCliRaw === 'tecnico' || tipoCliRaw === 'empresa' || tipoCliRaw === 'frecuente'
        ? tipoCliRaw
        : 'final';

    this.form = {
      tipo_doc_codigo: tipoDoc,
      numero_documento: cli.numero_documento || '',
      nombres: cli.nombres || '',
      apellido_paterno: cli.apellido_paterno || '',
      apellido_materno: cli.apellido_materno || '',
      razon_social: cli.razon_social || '',
      tipo_cliente: tipoCliente,
      telefono: cli.telefono || '',
      telefono_secundario: cli.telefono_secundario || '',
      email: cli.email || '',
      direccion: cli.direccion || '',
      distrito: cli.distrito || '',
      ubigeo: cli.ubigeo || '',
      notas: cli.notas || ''
    };

    this.mostrarExtras.set(
      Boolean(
        this.form.telefono_secundario ||
          this.form.distrito ||
          this.form.ubigeo ||
          this.form.notas
      )
    );
    this.modalAbierto.set(true);
  }

  editarDuplicado() {
    const dup = this.duplicadoEncontrado();
    if (!dup) return;
    this.abrirModalEditar(dup);
  }

  cerrarModalCliente() {
    if (this.guardando()) return;
    this.modalAbierto.set(false);
    this.errorModal.set('');
    this.limpiarEstadoConsultaDoc();
  }

  onTipoDocChange(nuevoTipo: TipoDocCodigo) {
    this.form.tipo_doc_codigo = nuevoTipo;
    this.form.numero_documento = this.sanitizarDocumento(this.form.numero_documento, nuevoTipo);
    this.limpiarEstadoConsultaDoc();
    this.errorModal.set('');
  }

  onDocumentoDomInput(event: Event) {
    const input = event.target as HTMLInputElement;
    const limpio = this.sanitizarDocumento(input.value, this.form.tipo_doc_codigo);
    if (input.value !== limpio) {
      input.value = limpio;
    }
    if (this.form.numero_documento !== limpio) {
      this.form.numero_documento = limpio;
      this.limpiarEstadoConsultaDoc();
      this.errorModal.set('');
    }
  }

  onUbigeoDomInput(event: Event) {
    const input = event.target as HTMLInputElement;
    const limpio = input.value.replace(/\D/g, '').slice(0, 6);
    if (input.value !== limpio) {
      input.value = limpio;
    }
    this.form.ubigeo = limpio;
  }

  onDocumentoBlur() {
    if (this.buscandoDoc() || !this.documentoListoParaBuscar()) return;
    if (this.duplicadoEncontrado()) return;
    this.verificarDuplicadoSilencioso();
  }

  onDocumentoEnter(event: Event) {
    event.preventDefault();
    if (this.documentoListoParaBuscar()) {
      this.buscarDocumento();
    }
  }

  buscarDocumento() {
    if (this.buscandoDoc()) return;

    const num = this.form.numero_documento.trim();
    const tipo = this.form.tipo_doc_codigo;

    this.errorModal.set('');
    this.infoConsulta.set('');
    this.estadoSunat.set('');
    this.condicionSunat.set('');
    this.duplicadoEncontrado.set(null);

    if (num === '00000000') {
      this.errorModal.set('El documento 00000000 está reservado para CLIENTES VARIOS.');
      return;
    }

    if (!this.documentoListoParaBuscar()) {
      if (tipo === '1') this.errorModal.set('Ingresa un DNI válido de 8 dígitos.');
      else if (tipo === '6') this.errorModal.set('Ingresa un RUC válido de 11 dígitos.');
      else this.errorModal.set('El Carné de Extranjería debe tener entre 4 y 15 caracteres.');
      return;
    }

    // CE no tiene consulta externa: solo valida duplicados en el taller
    if (tipo === '4') {
      this.verificarDuplicadoExplicito();
      return;
    }

    // Si estamos editando, primero validar que no choque con otro cliente y luego refrescar desde API
    if (this.editandoId()) {
      this.buscandoDoc.set(true);
      this.clientesService.verificarDocumento(num, tipo, this.editandoId()).subscribe({
        next: (verif) => {
          if (verif?.existe && verif.cliente) {
            this.buscandoDoc.set(false);
            this.duplicadoEncontrado.set(this.mapearDesdeCliente(verif.cliente));
            return;
          }
          this.ejecutarConsultaDocumento(num, true);
        },
        error: () => this.ejecutarConsultaDocumento(num, true)
      });
      return;
    }

    this.buscandoDoc.set(true);
    this.ejecutarConsultaDocumento(num, false);
  }

  private ejecutarConsultaDocumento(num: string, forzarApi: boolean) {
    this.consultasService.buscarDocumento(num, forzarApi).subscribe({
      next: (res) => {
        this.buscandoDoc.set(false);
        if (!res?.ok || !res.datos) {
          this.errorModal.set(res?.mensaje || 'No se encontraron datos para este documento.');
          return;
        }

        const d = res.datos;

        if (res.origen === 'local' && !this.editandoId()) {
          if (d.reservado || d.numero_documento === '00000000') {
            this.errorModal.set('El documento 00000000 está reservado para CLIENTES VARIOS.');
            return;
          }
          if (d.id) {
            this.duplicadoEncontrado.set({
              id: d.id,
              tipo_doc_codigo: d.tipo_doc_codigo || this.form.tipo_doc_codigo,
              numero_documento: d.numero_documento,
              nombres: d.nombres || null,
              apellido_paterno: d.apellido_paterno || null,
              apellido_materno: d.apellido_materno || null,
              razon_social: d.razon_social || null,
              nombre_completo: d.nombre_completo || d.razon_social || d.nombres || '',
              tipo_cliente: d.tipo_cliente || 'final',
              telefono: d.telefono || null,
              telefono_secundario: d.telefono_secundario || null,
              email: d.email || null,
              direccion: d.direccion || null,
              distrito: d.distrito || null,
              ubigeo: d.ubigeo || null,
              notas: d.notas || null,
              activo: d.activo !== false
            });
            return;
          }
        }

        // Autocompletar datos fiscales / identidad
        if (this.form.tipo_doc_codigo === '6') {
          if (d.razon_social) this.form.razon_social = d.razon_social;
          if (d.direccion) this.form.direccion = d.direccion;
          if (d.distrito) this.form.distrito = d.distrito;
          if (d.ubigeo) this.form.ubigeo = d.ubigeo;
          if (d.distrito || d.ubigeo) this.mostrarExtras.set(true);
          this.estadoSunat.set(d.estado_sunat || '');
          this.condicionSunat.set(d.condicion_sunat || '');
          this.infoConsulta.set(
            forzarApi ? 'Datos actualizados desde SUNAT.' : 'Datos cargados desde SUNAT.'
          );
        } else {
          if (d.nombres) this.form.nombres = d.nombres;
          if (d.apellido_paterno) this.form.apellido_paterno = d.apellido_paterno;
          if (d.apellido_materno) this.form.apellido_materno = d.apellido_materno;
          this.infoConsulta.set(
            forzarApi ? 'Datos actualizados desde RENIEC.' : 'Datos cargados desde RENIEC.'
          );
        }
      },
      error: (err) => {
        this.buscandoDoc.set(false);
        this.errorModal.set(
          err?.error?.mensaje || 'No se pudo consultar el documento. Puedes completarlo manualmente.'
        );
      }
    });
  }

  private verificarDuplicadoSilencioso() {
    const num = this.form.numero_documento.trim();
    if (!num) return;

    this.clientesService.verificarDocumento(num, this.form.tipo_doc_codigo, this.editandoId()).subscribe({
      next: (res) => {
        if (this.form.numero_documento.trim() !== num) return;
        if (res?.reservado) {
          this.errorModal.set('El documento 00000000 está reservado para CLIENTES VARIOS.');
          return;
        }
        if (res?.existe && res.cliente) {
          this.duplicadoEncontrado.set(this.mapearDesdeCliente(res.cliente));
        }
      }
    });
  }

  private verificarDuplicadoExplicito() {
    const num = this.form.numero_documento.trim();
    this.buscandoDoc.set(true);
    this.clientesService.verificarDocumento(num, '4', this.editandoId()).subscribe({
      next: (res) => {
        this.buscandoDoc.set(false);
        if (res?.reservado) {
          this.errorModal.set('El documento 00000000 está reservado para CLIENTES VARIOS.');
          return;
        }
        if (res?.existe && res.cliente) {
          this.duplicadoEncontrado.set(this.mapearDesdeCliente(res.cliente));
          return;
        }
        this.infoConsulta.set('Documento disponible. No existe duplicado en tu taller.');
      },
      error: (err) => {
        this.buscandoDoc.set(false);
        this.errorModal.set(err?.error?.mensaje || 'No se pudo verificar el documento.');
      }
    });
  }

  guardar() {
    if (this.guardando()) return;

    const validacion = this.validarFormulario();
    if (validacion) {
      this.errorModal.set(validacion);
      return;
    }

    const esRuc = this.form.tipo_doc_codigo === '6';
    const payload: ClientePayload = {
      tipo_doc_codigo: this.form.tipo_doc_codigo,
      numero_documento: this.form.numero_documento.trim(),
      nombres: esRuc ? null : this.form.nombres.trim(),
      apellido_paterno: esRuc ? null : this.form.apellido_paterno.trim() || null,
      apellido_materno: esRuc ? null : this.form.apellido_materno.trim() || null,
      razon_social: esRuc ? this.form.razon_social.trim() : null,
      tipo_cliente: this.form.tipo_cliente,
      telefono: this.form.telefono.trim() || null,
      telefono_secundario: this.form.telefono_secundario.trim() || null,
      email: this.form.email.trim().toLowerCase() || null,
      direccion: this.form.direccion.trim() || null,
      distrito: this.form.distrito.trim() || null,
      ubigeo: this.form.ubigeo.trim() || null,
      notas: this.form.notas.trim() || null
    };

    this.guardando.set(true);
    this.errorModal.set('');

    const id = this.editandoId();
    const peticion = id
      ? this.clientesService.actualizar(id, payload)
      : this.clientesService.crear(payload);

    peticion.subscribe({
      next: (res) => {
        this.guardando.set(false);
        this.modalAbierto.set(false);
        this.limpiarEstadoConsultaDoc();
        this.mostrarExito(
          res?.mensaje || (id ? 'Cliente actualizado correctamente.' : 'Cliente registrado correctamente.')
        );
        this.cargarClientes(!id);
      },
      error: (err) => {
        this.guardando.set(false);
        if (err?.status === 409 && err?.error?.cliente_existente) {
          this.duplicadoEncontrado.set(this.mapearDesdeCliente(err.error.cliente_existente));
        }
        this.errorModal.set(err?.error?.mensaje || 'Error al guardar cliente.');
      }
    });
  }

  private validarFormulario(): string | null {
    const num = this.form.numero_documento.trim();
    if (!num) return 'El número de documento es obligatorio.';
    if (num === '00000000') return 'El documento 00000000 está reservado para CLIENTES VARIOS.';

    if (this.form.tipo_doc_codigo === '1' && !REGEX_DNI.test(num)) {
      return 'El DNI debe tener exactamente 8 dígitos numéricos.';
    }
    if (this.form.tipo_doc_codigo === '6' && !REGEX_RUC.test(num)) {
      return 'El RUC debe tener exactamente 11 dígitos numéricos.';
    }
    if (this.form.tipo_doc_codigo === '4' && !REGEX_CE.test(num)) {
      return 'El Carné de Extranjería debe tener entre 4 y 15 caracteres alfanuméricos.';
    }

    if (this.form.tipo_doc_codigo === '6') {
      if (!this.form.razon_social.trim()) return 'La razón social es obligatoria para RUC.';
    } else if (!this.form.nombres.trim()) {
      return 'Los nombres del cliente son obligatorios.';
    }

    if (this.form.telefono.trim() && !REGEX_TEL.test(this.form.telefono.trim())) {
      return 'El teléfono principal tiene un formato inválido.';
    }
    if (this.form.telefono_secundario.trim() && !REGEX_TEL.test(this.form.telefono_secundario.trim())) {
      return 'El teléfono secundario tiene un formato inválido.';
    }
    if (this.form.email.trim() && !REGEX_EMAIL.test(this.form.email.trim())) {
      return 'El correo electrónico no tiene un formato válido.';
    }
    if (this.form.ubigeo.trim() && !REGEX_UBIGEO.test(this.form.ubigeo.trim())) {
      return 'El ubigeo debe tener exactamente 6 dígitos.';
    }

    return null;
  }

  // =========================================================
  // MODAL DE HISTORIAL
  // =========================================================

  abrirHistorial(cli: Cliente) {
    this.clienteHistorial.set(cli);
    this.cargandoHistorial.set(true);
    this.errorHistorial.set('');
    this.resumenHistorial.set(null);
    this.ordenesHistorial.set([]);
    this.comprobantesHistorial.set([]);
    this.tabHistorial.set('ordenes');

    this.clientesService.obtenerHistorial(cli.id).subscribe({
      next: (res) => {
        this.cargandoHistorial.set(false);
        this.resumenHistorial.set(res?.resumen || null);
        this.ordenesHistorial.set(res?.ordenes || []);
        this.comprobantesHistorial.set(res?.comprobantes || []);
        if (
          (res?.ordenes || []).length === 0 &&
          (res?.comprobantes || []).length > 0
        ) {
          this.tabHistorial.set('comprobantes');
        }
      },
      error: (err) => {
        this.cargandoHistorial.set(false);
        this.errorHistorial.set(
          err?.error?.mensaje || 'No se pudo cargar el historial del cliente.'
        );
      }
    });
  }

  cerrarModalHistorial() {
    this.clienteHistorial.set(null);
    this.errorHistorial.set('');
  }

  // =========================================================
  // INACTIVAR / REACTIVAR / ELIMINAR
  // =========================================================

  alternarEstado(cli: Cliente) {
    if (!this.puedeGestionarEstado()) return;
    if (cli.activo !== false) {
      this.clienteAccion.set(cli);
      this.tipoAccionModal.set('inactivar');
      this.errorAccionModal.set('');
      this.ofrecerInactivar.set(false);
      return;
    }

    this.cambiandoEstadoId.set(cli.id);
    this.errorLista.set('');

    this.clientesService.cambiarEstado(cli.id, true).subscribe({
      next: () => {
        this.cambiandoEstadoId.set(null);
        this.mostrarExito(`Cliente "${this.nombreMostrar(cli)}" reactivado.`);
        this.cargarClientes(false);
      },
      error: (err) => {
        this.cambiandoEstadoId.set(null);
        this.errorLista.set(err?.error?.mensaje || 'No se pudo reactivar al cliente.');
      }
    });
  }

  abrirModalEliminar(cli: Cliente) {
    if (!this.puedeGestionarEstado()) return;
    this.clienteAccion.set(cli);
    this.tipoAccionModal.set('eliminar');
    this.errorAccionModal.set('');
    this.ofrecerInactivar.set(false);
  }

  cerrarModalAccion() {
    if (this.procesandoAccion()) return;
    this.clienteAccion.set(null);
    this.tipoAccionModal.set(null);
    this.errorAccionModal.set('');
    this.ofrecerInactivar.set(false);
  }

  confirmarAccionModal() {
    const cli = this.clienteAccion();
    const tipo = this.tipoAccionModal();
    if (!cli || !tipo || this.procesandoAccion()) return;

    this.procesandoAccion.set(true);
    this.errorAccionModal.set('');

    if (tipo === 'inactivar') {
      this.clientesService.cambiarEstado(cli.id, false).subscribe({
        next: () => {
          this.procesandoAccion.set(false);
          this.cerrarModalAccion();
          this.mostrarExito(`Cliente "${this.nombreMostrar(cli)}" inactivado.`);
          this.cargarClientes(false);
        },
        error: (err) => {
          this.procesandoAccion.set(false);
          this.errorAccionModal.set(err?.error?.mensaje || 'No se pudo inactivar al cliente.');
        }
      });
      return;
    }

    this.clientesService.eliminar(cli.id).subscribe({
      next: () => {
        this.procesandoAccion.set(false);
        this.cerrarModalAccion();
        this.mostrarExito(`Cliente "${this.nombreMostrar(cli)}" eliminado.`);
        this.cargarClientes(false);
      },
      error: (err) => {
        this.procesandoAccion.set(false);
        this.errorAccionModal.set(
          err?.error?.mensaje || 'No se pudo eliminar al cliente.'
        );
        if (err?.status === 409 && err?.error?.tiene_movimientos && cli.activo !== false) {
          this.ofrecerInactivar.set(true);
        }
      }
    });
  }

  inactivarDesdeModalEliminar() {
    const cli = this.clienteAccion();
    if (!cli || this.procesandoAccion()) return;
    this.tipoAccionModal.set('inactivar');
    this.ofrecerInactivar.set(false);
    this.errorAccionModal.set('');
    this.confirmarAccionModal();
  }

  // =========================================================
  // UTILIDADES PRIVADAS
  // =========================================================

  private crearFormVacio(): ClienteForm {
    return {
      tipo_doc_codigo: '1',
      numero_documento: '',
      nombres: '',
      apellido_paterno: '',
      apellido_materno: '',
      razon_social: '',
      tipo_cliente: 'final',
      telefono: '',
      telefono_secundario: '',
      email: '',
      direccion: '',
      distrito: '',
      ubigeo: '',
      notas: ''
    };
  }

  private sanitizarDocumento(valor: string, tipo: TipoDocCodigo): string {
    const sinEspacios = String(valor || '').replace(/\s+/g, '');
    if (tipo === '1') return sinEspacios.replace(/\D/g, '').slice(0, 8);
    if (tipo === '6') return sinEspacios.replace(/\D/g, '').slice(0, 11);
    return sinEspacios.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 15);
  }

  private mapearDesdeCliente(c: Cliente): ClienteDuplicadoInfo {
    return {
      id: c.id,
      tipo_doc_codigo: c.tipo_doc_codigo,
      numero_documento: c.numero_documento,
      nombres: c.nombres,
      apellido_paterno: c.apellido_paterno,
      apellido_materno: c.apellido_materno,
      razon_social: c.razon_social,
      nombre_completo: this.nombreMostrar(c),
      tipo_cliente: c.tipo_cliente || 'final',
      telefono: c.telefono,
      telefono_secundario: c.telefono_secundario,
      email: c.email,
      direccion: c.direccion,
      distrito: c.distrito,
      ubigeo: c.ubigeo,
      notas: c.notas,
      activo: c.activo !== false
    };
  }

  private limpiarEstadoConsultaDoc() {
    this.infoConsulta.set('');
    this.estadoSunat.set('');
    this.condicionSunat.set('');
    this.duplicadoEncontrado.set(null);
  }

  private mostrarExito(mensaje: string) {
    if (this.exitoTimer !== null) clearTimeout(this.exitoTimer);
    this.errorLista.set('');
    this.exitoLista.set(mensaje);
    this.exitoTimer = setTimeout(() => {
      this.exitoLista.set('');
    }, 3800);
  }

  private limpiarTimers() {
    if (this.busquedaTimer !== null) {
      clearTimeout(this.busquedaTimer);
      this.busquedaTimer = null;
    }
    if (this.exitoTimer !== null) {
      clearTimeout(this.exitoTimer);
      this.exitoTimer = null;
    }
  }
}