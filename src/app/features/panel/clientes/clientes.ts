import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ClientesService } from '../../../core/services/clientes.service';
import { ConsultasService } from '../../../core/services/consultas.service';

@Component({
  selector: 'app-clientes',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './clientes.html',
  styleUrl: './clientes.css'
})
export class ClientesComponent implements OnInit {
  private clientesService = inject(ClientesService);
  private consultasService = inject(ConsultasService);

  clientes = signal<any[]>([]);
  cargando = signal(false);
  busqueda = '';

  modalAbierto = signal(false);
  editandoId = signal<number | null>(null);
  guardando = signal(false);
  buscandoDoc = signal(false);
  errorModal = signal('');

  form = {
    tipo_doc_codigo: '1',
    numero_documento: '',
    nombres: '',
    apellido_paterno: '',
    apellido_materno: '',
    razon_social: '',
    telefono: '',
    email: '',
    direccion: ''
  };

  ngOnInit() {
    this.cargarClientes();
  }

  cargarClientes() {
    this.cargando.set(true);
    this.clientesService.listar(this.busqueda).subscribe({
      next: (res) => {
        this.clientes.set(res.clientes || []);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false)
    });
  }

  etiquetaDoc(codigo: string): string {
    if (codigo === '6') return 'RUC';
    if (codigo === '4') return 'CE';
    return 'DNI';
  }

  onDocumentoInput() {
    if (this.editandoId()) return; // Solo autocompletar al crear uno nuevo
    const num = this.form.numero_documento.trim();
    const esDni = this.form.tipo_doc_codigo === '1' && num.length === 8;
    const esRuc = this.form.tipo_doc_codigo === '6' && num.length === 11;
    if (!esDni && !esRuc) return;

    this.buscandoDoc.set(true);
    this.consultasService.buscarDocumento(num).subscribe({
      next: (res) => {
        this.buscandoDoc.set(false);
        if (res.ok && res.datos) {
          this.form.nombres = res.datos.nombres || '';
          this.form.apellido_paterno = res.datos.apellido_paterno || '';
          this.form.apellido_materno = res.datos.apellido_materno || '';
          this.form.razon_social = res.datos.razon_social || '';
        }
      },
      error: () => this.buscandoDoc.set(false)
    });
  }

  abrirModalNuevo() {
    this.editandoId.set(null);
    this.errorModal.set('');
    this.form = {
      tipo_doc_codigo: '1',
      numero_documento: '',
      nombres: '',
      apellido_paterno: '',
      apellido_materno: '',
      razon_social: '',
      telefono: '',
      email: '',
      direccion: ''
    };
    this.modalAbierto.set(true);
  }

  abrirModalEditar(cli: any) {
    this.editandoId.set(cli.id);
    this.errorModal.set('');
    this.form = {
      tipo_doc_codigo: cli.tipo_doc_codigo || '1',
      numero_documento: cli.numero_documento || '',
      nombres: cli.nombres || '',
      apellido_paterno: cli.apellido_paterno || '',
      apellido_materno: cli.apellido_materno || '',
      razon_social: cli.razon_social || '',
      telefono: cli.telefono || '',
      email: cli.email || '',
      direccion: cli.direccion || ''
    };
    this.modalAbierto.set(true);
  }

  guardar() {
    if (!this.form.numero_documento.trim()) {
      this.errorModal.set('El número de documento es obligatorio.');
      return;
    }

    this.guardando.set(true);
    this.errorModal.set('');

    const id = this.editandoId();
    const peticion = id
      ? this.clientesService.actualizar(id, this.form)
      : this.clientesService.crear(this.form);

    peticion.subscribe({
      next: () => {
        this.guardando.set(false);
        this.modalAbierto.set(false);
        this.cargarClientes();
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorModal.set(err.error?.mensaje || 'Error al guardar cliente');
      }
    });
  }

  eliminar(cli: any) {
    if (!confirm(`¿Seguro que deseas eliminar a este cliente?`)) return;
    this.clientesService.eliminar(cli.id).subscribe({
      next: () => this.cargarClientes(),
      error: (err) => alert(err.error?.mensaje || 'No se pudo eliminar el cliente')
    });
  }
}