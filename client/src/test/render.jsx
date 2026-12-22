import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ToastProvider } from '../context/ToastContext.jsx';

export function renderSimple(ui) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

export function renderConRutas(ui, { ruta = '/', rutaInicial = '/', rutas = [] } = {}) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[rutaInicial]}>
        <Routes>
          <Route path={ruta} element={ui} />
          {rutas.map((extra) => (
            <Route key={extra.path} path={extra.path} element={extra.element} />
          ))}
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}
