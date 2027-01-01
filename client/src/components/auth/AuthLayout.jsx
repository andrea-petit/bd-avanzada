import { BookOpen } from 'lucide-react';
import { BotonTema } from '../ui/BotonTema.jsx';
import styles from './AuthLayout.module.css';

export function AuthLayout({ titulo, descripcion, children, introMovil = false }) {
  return (
    <main className={`${styles.pagina} ${introMovil ? styles.conIntro : ''}`}>
      {introMovil && (
        <div className={styles.introMovil} aria-hidden="true">
          <div className={`${styles.escena} ${styles.introEscena}`}>
            <span className={styles.aroEscena} />
            <span className={`${styles.destello} ${styles.destelloEscenaUno}`} />
            <span className={`${styles.destello} ${styles.destelloEscenaDos}`} />
            <span className={`${styles.destello} ${styles.destelloEscenaTres}`} />
            <div className={styles.libros}>
              <span className={`${styles.libro} ${styles.libroUno}`} />
              <span className={`${styles.libro} ${styles.libroDos}`} />
              <span className={`${styles.libro} ${styles.libroTres}`} />
            </div>
          </div>
        </div>
      )}

      <div className={styles.fondo} aria-hidden="true">
        <span className={styles.orbeUno} />
        <span className={styles.orbeDos} />
        <span className={styles.orbeTres} />
        <span className={`${styles.destello} ${styles.destelloUno}`} />
        <span className={`${styles.destello} ${styles.destelloDos}`} />
        <span className={`${styles.destello} ${styles.destelloTres}`} />
      </div>

      <BotonTema variante="superficie" className={styles.tema} />

      <div className={styles.composicion}>
        <aside className={styles.presentacion} aria-hidden="true">
          <div className={styles.marcaPanel}>
            <span className={styles.logoMarca}>
              <BookOpen size={22} strokeWidth={2.4} />
            </span>
            <div className={styles.marcaTexto}>
              <span className={styles.logo}>Tutorías</span>
              <span className={styles.lema}>Sala de estudio</span>
            </div>
          </div>

          <div className={styles.escena}>
            <span className={styles.aroEscena} />
            <span className={`${styles.destello} ${styles.destelloEscenaUno}`} />
            <span className={`${styles.destello} ${styles.destelloEscenaDos}`} />
            <span className={`${styles.destello} ${styles.destelloEscenaTres}`} />
            <div className={styles.libros}>
              <span className={`${styles.libro} ${styles.libroUno}`} />
              <span className={`${styles.libro} ${styles.libroDos}`} />
              <span className={`${styles.libro} ${styles.libroTres}`} />
            </div>
          </div>

          <div className={styles.mensajePanel}>
            <h2>Tu espacio de estudio, más claro y más tuyo.</h2>
            <p>
              Organiza tus materias, conversa con la tutora IA y revisa tu progreso en un solo
              lugar.
            </p>
          </div>
        </aside>

        <section className={styles.tarjeta}>
          <div className={styles.marca}>
            <span className={styles.logoMarca} aria-hidden="true">
              <BookOpen size={20} strokeWidth={2.4} />
            </span>
            <div className={styles.marcaTexto}>
              <span className={styles.logo}>Tutorías</span>
              <span className={styles.lema}>Sala de estudio</span>
            </div>
          </div>

          <header className={styles.encabezado}>
            <h1 className={styles.titulo}>{titulo}</h1>
            {descripcion && <p className={styles.descripcion}>{descripcion}</p>}
          </header>

          <div className="pila">{children}</div>

          <p className={styles.piePagina}>
            Notas, tutorías con IA y seguimiento docente en un solo lugar.
          </p>
        </section>
      </div>
    </main>
  );
}
