import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import env from './config/env.js';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import usuariosRoutes from './routes/usuarios.routes.js';
import materiasRoutes from './routes/materias.routes.js';
import inscripcionesRoutes from './routes/inscripciones.routes.js';
import programacionRoutes from './routes/programacion.routes.js';
import notasRoutes from './routes/notas.routes.js';
import asistenciasRoutes from './routes/asistencias.routes.js';
import riesgoRoutes from './routes/riesgo.routes.js';
import alertasRoutes from './routes/alertas.routes.js';
import tutoriasRoutes from './routes/tutorias.routes.js';
import cronRoutes from './routes/cron.routes.js';
import estudianteRoutes from './routes/estudiante.routes.js';
import { errorHandler, notFound } from './middlewares/error.js';

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet());

const origenes = env.CORS_ORIGIN.split(',')
  .map((origen) => origen.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: origenes.includes('*') ? '*' : origenes,
  }),
);

app.use(express.json({ limit: '1mb' }));

app.use('/api', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/materias', inscripcionesRoutes);
app.use('/api/materias', programacionRoutes);
app.use('/api/materias', notasRoutes);
app.use('/api/materias', asistenciasRoutes);
app.use('/api/materias', riesgoRoutes);
app.use('/api/materias', materiasRoutes);
app.use('/api/estudiante', estudianteRoutes);
app.use('/api/alertas', alertasRoutes);
app.use('/api/tutorias', tutoriasRoutes);
app.use('/api/cron', cronRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
