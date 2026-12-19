/**
 * Hook del motor de riesgo.
 * En la Fase 3 es un no-op; la Fase 4 implementa la evaluación y persistencia.
 */
const riesgoService = {
  async evaluarInscripciones(/* materiaId, inscripcionIds */) {
    return { tutoriasCreadas: 0, alertasCreadas: 0 };
  },
};

export default riesgoService;
