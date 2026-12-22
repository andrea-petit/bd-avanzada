import { Link } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { inicioPorRol } from '../routes/inicioPorRol.js';
import styles from './NoEncontrada.module.css';

export function NoEncontrada() {
  useDocumentTitle('Página no encontrada');
  const { usuario } = useAuth();
  const destino = usuario ? inicioPorRol(usuario.rol) : '/login';
  const etiqueta = usuario ? 'Volver al inicio' : 'Ir a iniciar sesión';

  return (
    <main id="contenido-principal" tabIndex={-1} className={styles.pagina}>
      <div className={`contenedor ${styles.interior}`}>
        <p className={styles.cifra} aria-hidden="true">
          404
        </p>
        <h1 className={styles.titulo}>No encontramos esta página.</h1>
        <p className={styles.texto}>Revisa la dirección o vuelve al inicio.</p>
        <Link to={destino} className={styles.enlace}>
          {etiqueta}
        </Link>
      </div>
    </main>
  );
}
