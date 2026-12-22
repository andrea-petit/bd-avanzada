import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { Pencil } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { TabPanel, Tabs } from '../../components/ui/Tabs.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';
import { erroresDeCampos, mensajeDeError } from '../../services/codigosError.js';
import { TabAsistencia } from './materia/TabAsistencia.jsx';
import { TabEstudiantes } from './materia/TabEstudiantes.jsx';
import { TabNotas } from './materia/TabNotas.jsx';
import { TabProgramacion } from './materia/TabProgramacion.jsx';
import { TabResumen } from './materia/TabResumen.jsx';
import estilos from '../../styles/paginas.module.css';

const TABS = [
  { id: 'resumen', etiqueta: 'Resumen' },
  { id: 'programacion', etiqueta: 'Programación' },
  { id: 'estudiantes', etiqueta: 'Estudiantes' },
  { id: 'notas', etiqueta: 'Notas' },
  { id: 'asistencia', etiqueta: 'Asistencia' },
];

const IDS_TAB = new Set(TABS.map((tab) => tab.id));

export function Materia() {
  useDocumentTitle('Materia');
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { notificar } = useToast();
  const tabParam = searchParams.get('tab');
  const tabActiva = IDS_TAB.has(tabParam) ? tabParam : 'resumen';

  const { data: materia, cargando, error, recargar } = useResource(
    (signal) => api.materias.obtener(id, { signal }),
    [id],
  );

  const [modalEdicion, setModalEdicion] = useState(false);
  const [valores, setValores] = useState(null);
  const [errores, setErrores] = useState({});
  const [errorGuardado, setErrorGuardado] = useState(null);
  const [guardando, setGuardando] = useState(false);

  function cambiarTab(nuevo) {
    const siguientes = new URLSearchParams(searchParams);
    siguientes.set('tab', nuevo);
    setSearchParams(siguientes);
  }

  function abrirEdicion() {
    if (!materia) return;
    setValores({
      nombre: materia.nombre ?? '',
      periodo: materia.periodo ?? '',
      escala_maxima: String(materia.escala_maxima ?? ''),
      nota_aprobatoria: String(materia.nota_aprobatoria ?? ''),
      porcentaje_min_asistencia: String(materia.porcentaje_min_asistencia ?? ''),
      max_ausencias: String(materia.max_ausencias ?? ''),
    });
    setErrores({});
    setErrorGuardado(null);
    setModalEdicion(true);
  }

  function cambiar(campo, valor) {
    setValores((previos) => ({ ...previos, [campo]: valor }));
  }

  function validar() {
    const nuevos = {};
    if (!valores.nombre.trim()) nuevos.nombre = 'El nombre es obligatorio.';
    if (!valores.periodo.trim()) nuevos.periodo = 'El periodo es obligatorio.';
    const escala = Number(valores.escala_maxima);
    const aprobatoria = Number(valores.nota_aprobatoria);
    const asistencia = Number(valores.porcentaje_min_asistencia);
    const ausencias = Number(valores.max_ausencias);
    if (!(escala > 0)) nuevos.escala_maxima = 'Debe ser mayor que 0.';
    if (!(aprobatoria > 0) || aprobatoria > escala) {
      nuevos.nota_aprobatoria = 'Debe ser mayor que 0 y no superar la escala máxima.';
    }
    if (valores.porcentaje_min_asistencia.trim() === '' || !(asistencia >= 0 && asistencia <= 100)) {
      nuevos.porcentaje_min_asistencia = 'Debe estar entre 0 y 100.';
    }
    if (!Number.isInteger(ausencias) || ausencias <= 0) {
      nuevos.max_ausencias = 'Debe ser un entero mayor que 0.';
    }
    return nuevos;
  }

  async function guardarMateria(evento) {
    evento.preventDefault();
    if (guardando) return;
    const locales = validar();
    setErrores(locales);
    if (Object.keys(locales).length > 0) return;

    const cambios = {};
    if (valores.nombre.trim() !== materia.nombre) cambios.nombre = valores.nombre.trim();
    if (valores.periodo.trim() !== materia.periodo) cambios.periodo = valores.periodo.trim();
    if (Number(valores.escala_maxima) !== Number(materia.escala_maxima)) {
      cambios.escala_maxima = Number(valores.escala_maxima);
    }
    if (Number(valores.nota_aprobatoria) !== Number(materia.nota_aprobatoria)) {
      cambios.nota_aprobatoria = Number(valores.nota_aprobatoria);
    }
    if (Number(valores.porcentaje_min_asistencia) !== Number(materia.porcentaje_min_asistencia)) {
      cambios.porcentaje_min_asistencia = Number(valores.porcentaje_min_asistencia);
    }
    if (Number(valores.max_ausencias) !== Number(materia.max_ausencias)) {
      cambios.max_ausencias = Number(valores.max_ausencias);
    }

    if (Object.keys(cambios).length === 0) {
      setModalEdicion(false);
      return;
    }

    setGuardando(true);
    setErrorGuardado(null);
    try {
      await api.materias.actualizar(id, cambios);
      setModalEdicion(false);
      notificar('Materia actualizada.');
      recargar();
    } catch (err) {
      setErrorGuardado(err);
      setErrores(erroresDeCampos(err));
    } finally {
      setGuardando(false);
    }
  }

  if (cargando && !materia) {
    return (
      <div className="pila pila--holgada" aria-busy="true">
        <span className="solo-lectores">Cargando la materia…</span>
        <Skeleton variante="titulo" />
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (error && !materia) {
    return (
      <div className="pila pila--holgada">
        <PageHeader
          volver={{ a: '/profesor/materias', etiqueta: 'Mis materias' }}
          titulo="Materia"
        />
        <ErrorState
          error={error}
          titulo="No pudimos cargar esta materia."
          onReintentar={recargar}
        />
      </div>
    );
  }

  if (!materia) return null;

  return (
    <div className="pila pila--holgada">
      <PageHeader
        volver={{ a: '/profesor/materias', etiqueta: 'Mis materias' }}
        titulo={materia.nombre}
        descripcion={`${materia.codigo}, periodo ${materia.periodo}`}
        acciones={
          <Button variante="secondary" iconoIzquierda={Pencil} onClick={abrirEdicion}>
            Editar materia
          </Button>
        }
      />

      <Tabs
        idBase="materia"
        label="Secciones de la materia"
        items={TABS}
        value={tabActiva}
        onChange={cambiarTab}
        conPaneles
      />

      <TabPanel idBase="materia" id="resumen" value={tabActiva}>
        <TabResumen materia={materia} onEditar={abrirEdicion} />
      </TabPanel>
      <TabPanel idBase="materia" id="programacion" value={tabActiva}>
        <TabProgramacion materia={materia} />
      </TabPanel>
      <TabPanel idBase="materia" id="estudiantes" value={tabActiva}>
        <TabEstudiantes materia={materia} />
      </TabPanel>
      <TabPanel idBase="materia" id="notas" value={tabActiva}>
        <TabNotas materia={materia} />
      </TabPanel>
      <TabPanel idBase="materia" id="asistencia" value={tabActiva}>
        <TabAsistencia materia={materia} />
      </TabPanel>

      <Modal
        abierto={modalEdicion}
        titulo="Editar materia"
        descripcion="Ajusta el nombre, el periodo y los umbrales de aprobación."
        onCerrar={guardando ? () => {} : () => setModalEdicion(false)}
      >
        {valores && (
          <form className="pila" onSubmit={guardarMateria} noValidate>
            {errorGuardado && (
              <Alert tono="peligro" titulo="No pudimos actualizar la materia.">
                {mensajeDeError(errorGuardado)}
              </Alert>
            )}
            <Input
              label="Nombre"
              value={valores.nombre}
              onChange={(evento) => cambiar('nombre', evento.target.value)}
              error={errores.nombre}
              autoFocus
            />
            <Input
              label="Periodo"
              value={valores.periodo}
              onChange={(evento) => cambiar('periodo', evento.target.value)}
              error={errores.periodo}
            />
            <div className={estilos.franja}>
              <Input
                label="Escala máxima"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={valores.escala_maxima}
                onChange={(evento) => cambiar('escala_maxima', evento.target.value)}
                error={errores.escala_maxima}
              />
              <Input
                label="Nota aprobatoria"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={valores.nota_aprobatoria}
                onChange={(evento) => cambiar('nota_aprobatoria', evento.target.value)}
                error={errores.nota_aprobatoria}
              />
            </div>
            <div className={estilos.franja}>
              <Input
                label="Porcentaje mínimo de asistencia"
                type="number"
                inputMode="decimal"
                min="0"
                max="100"
                step="0.01"
                value={valores.porcentaje_min_asistencia}
                onChange={(evento) => cambiar('porcentaje_min_asistencia', evento.target.value)}
                error={errores.porcentaje_min_asistencia}
              />
              <Input
                label="Máximo de ausencias"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                value={valores.max_ausencias}
                onChange={(evento) => cambiar('max_ausencias', evento.target.value)}
                error={errores.max_ausencias}
              />
            </div>
            <div className={estilos.modalPie}>
              <Button
                variante="secondary"
                onClick={() => setModalEdicion(false)}
                disabled={guardando}
              >
                Cancelar
              </Button>
              <Button type="submit" cargando={guardando}>
                Guardar cambios
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
