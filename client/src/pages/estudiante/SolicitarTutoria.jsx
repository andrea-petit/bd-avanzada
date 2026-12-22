import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { BookOpen } from 'lucide-react';
import { useAppShell } from '../../components/layout/AppShell.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { SelectorTemas } from '../../components/ui/SelectorTemas.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Textarea } from '../../components/ui/Textarea.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges.js';
import { api } from '../../services/api.js';
import { erroresDeCampos, mensajeDeError } from '../../services/codigosError.js';
import { validarSolicitud } from '../../services/validaciones.js';
import estilos from '../../styles/paginas.module.css';

export function SolicitarTutoria() {
  useDocumentTitle('Solicitar tutoría');
  const navigate = useNavigate();
  const { refrescarContadores } = useAppShell();
  const { notificar } = useToast();

  const {
    data: materias,
    cargando: cargandoMaterias,
    error: errorMaterias,
    recargar: recargarMaterias,
  } = useResource((signal) => api.materias.listar({ signal }), []);

  const [materiaId, setMateriaId] = useState('');
  const [temaIds, setTemaIds] = useState([]);
  const [motivo, setMotivo] = useState('');
  const [errores, setErrores] = useState({});
  const [errorServidor, setErrorServidor] = useState(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!Array.isArray(materias)) return;
    if (materias.length === 1 && !materiaId) {
      setMateriaId(String(materias[0].id));
    }
  }, [materias, materiaId]);

  const {
    data: programacion,
    cargando: cargandoProgramacion,
    error: errorProgramacion,
    recargar: recargarProgramacion,
  } = useResource(
    (signal) => api.programacion.obtener(materiaId, { signal }),
    [materiaId],
    { habilitado: Boolean(materiaId) },
  );

  const temas = useMemo(() => {
    const cortes = Array.isArray(programacion?.cortes) ? programacion.cortes : [];
    return [...cortes]
      .sort((a, b) => Number(a.numero_corte) - Number(b.numero_corte))
      .flatMap((corte) =>
        [...(corte.temas ?? [])]
          .sort((a, b) => Number(a.orden) - Number(b.orden))
          .map((tema) => ({
            ...tema,
            numero_corte: corte.numero_corte,
            nombre_corte: corte.nombre_corte,
          })),
      );
  }, [programacion]);

  const hayCambios = Boolean(materiaId || temaIds.length > 0 || motivo.trim());
  useUnsavedChanges(hayCambios);

  function cambiarMateria(valor) {
    setMateriaId(valor);
    setTemaIds([]);
    setErrores({});
    setErrorServidor(null);
  }

  function enfocarPrimerError(locales) {
    if (locales.materia_id) {
      document.getElementById('solicitud-materia')?.focus();
    } else if (locales.tema_ids) {
      document.querySelector('#solicitud-temas input[type="checkbox"]')?.focus();
    } else if (locales.motivo) {
      document.getElementById('solicitud-motivo')?.focus();
    }
  }

  async function solicitar(evento) {
    evento.preventDefault();
    if (enviando) return;
    const locales = validarSolicitud({
      materiaId: materiaId ? Number(materiaId) : null,
      temaIds,
      motivo,
    });
    setErrores(locales);
    setErrorServidor(null);
    if (Object.keys(locales).length > 0) {
      enfocarPrimerError(locales);
      return;
    }

    setEnviando(true);
    try {
      const resultado = await api.tutorias.solicitar({
        materia_id: Number(materiaId),
        tema_ids: temaIds,
        motivo: motivo.trim() || undefined,
      });
      notificar('Tutoría creada. Ya puedes escribirle a la tutora.');
      refrescarContadores();
      navigate(`/estudiante/tutorias/${resultado.id}`, { replace: true });
    } catch (err) {
      setErrorServidor(err);
      const campos = erroresDeCampos(err);
      if (Object.keys(campos).length > 0) setErrores(campos);
    } finally {
      setEnviando(false);
    }
  }

  const listaMaterias = materias ?? [];
  const sinTemas =
    Boolean(materiaId) &&
    !cargandoProgramacion &&
    !errorProgramacion &&
    temas.length === 0;
  const deshabilitarEnvio =
    enviando || cargandoMaterias || (Boolean(materiaId) && cargandoProgramacion) || sinTemas;

  return (
    <div className="pila pila--holgada">
      <PageHeader
        volver={{ a: '/estudiante/tutorias', etiqueta: 'Mis tutorías' }}
        titulo="Solicitar tutoría"
        descripcion="Elige la materia y los temas que quieres trabajar con la tutora. Ella te responderá en el chat."
      />

      {cargandoMaterias && !materias ? (
        <div className="pila" aria-busy="true">
          <span className="solo-lectores">Cargando tus materias…</span>
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
        </div>
      ) : errorMaterias && !materias ? (
        <ErrorState
          error={errorMaterias}
          titulo="No pudimos cargar tus materias."
          onReintentar={recargarMaterias}
        />
      ) : listaMaterias.length === 0 ? (
        <EmptyState
          icono={BookOpen}
          titulo="Aún no tienes materias inscritas"
          accion={
            <Button onClick={() => navigate('/estudiante/materias')}>
              Volver a mis materias
            </Button>
          }
        >
          No puedes solicitar tutoría hasta estar inscrito.
        </EmptyState>
      ) : (
        <form className={estilos.tarjeta} onSubmit={solicitar} noValidate>
          <div className="pila pila--holgada">
            {errorServidor &&
              (errorServidor.code === 'SOLICITUD_ACTIVA' ? (
                <Alert
                  tono="aviso"
                  titulo="Ya tienes una solicitud activa"
                  accion={
                    <Button
                      variante="secondary"
                      tamano="sm"
                      onClick={() => navigate('/estudiante/tutorias')}
                    >
                      Ir a mis tutorías
                    </Button>
                  }
                >
                  {mensajeDeError(errorServidor)}
                </Alert>
              ) : (
                <Alert tono="peligro" titulo="No pudimos crear tu solicitud.">
                  {mensajeDeError(errorServidor)}
                </Alert>
              ))}

            <Select
              id="solicitud-materia"
              label="Materia"
              value={materiaId}
              onChange={(evento) => cambiarMateria(evento.target.value)}
              error={errores.materia_id}
              disabled={enviando}
            >
              <option value="">Elige una materia</option>
              {listaMaterias.map((materia) => (
                <option key={materia.id} value={materia.id}>
                  {materia.nombre} ({materia.codigo})
                </option>
              ))}
            </Select>

            {materiaId && (
              <div id="solicitud-temas" className="pila">
                {cargandoProgramacion && !programacion ? (
                  <div className="pila" aria-busy="true">
                    <span className="solo-lectores">Cargando los temas de la materia…</span>
                    <Skeleton variante="bloque" />
                    <Skeleton variante="bloque" />
                  </div>
                ) : errorProgramacion && !programacion ? (
                  <Alert
                    tono="peligro"
                    titulo="No pudimos cargar los temas de esta materia."
                    accion={
                      <Button variante="secondary" tamano="sm" onClick={recargarProgramacion}>
                        Reintentar
                      </Button>
                    }
                  >
                    {mensajeDeError(errorProgramacion)}
                  </Alert>
                ) : temas.length === 0 ? (
                  <Alert tono="aviso">
                    Esta materia aún no tiene temas en su programación. Elige otra materia o pide a
                    tu profesor que los agregue.
                  </Alert>
                ) : (
                  <>
                    <SelectorTemas
                      temas={temas}
                      seleccionados={temaIds}
                      onCambiar={(nuevos) => {
                        setTemaIds(nuevos);
                        setErrores((previos) => ({ ...previos, tema_ids: undefined }));
                      }}
                      maximo={50}
                      disabled={enviando}
                      leyenda="Temas que quieres trabajar"
                    />
                    {errores.tema_ids && (
                      <p className={estilos.errorCampo} role="alert">
                        {errores.tema_ids}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            <div>
              <Textarea
                id="solicitud-motivo"
                label="Motivo (opcional)"
                value={motivo}
                onChange={(evento) => setMotivo(evento.target.value.slice(0, 1000))}
                maxLength={1000}
                rows={4}
                hint="Cuéntale a la tutora qué te cuesta de estos temas. Puedes dejarlo vacío."
                error={errores.motivo}
                disabled={enviando}
              />
              <p className={estilos.contador} aria-hidden="true">
                {motivo.length}/1000
              </p>
            </div>

            <div>
              <Button type="submit" cargando={enviando} disabled={deshabilitarEnvio}>
                Solicitar tutoría
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
