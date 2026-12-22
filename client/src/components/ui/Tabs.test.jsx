import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { TabPanel, Tabs } from './Tabs.jsx';

const ITEMS = [
  { id: 'resumen', etiqueta: 'Resumen' },
  { id: 'notas', etiqueta: 'Notas' },
  { id: 'asistencia', etiqueta: 'Asistencia' },
];

function Ejemplo() {
  const [valor, setValor] = useState('resumen');
  return (
    <>
      <Tabs idBase="demo" label="Secciones" items={ITEMS} value={valor} onChange={setValor} conPaneles />
      {ITEMS.map((item) => (
        <TabPanel key={item.id} idBase="demo" id={item.id} value={valor}>
          Contenido de {item.etiqueta}
        </TabPanel>
      ))}
    </>
  );
}

describe('Tabs', () => {
  it('expone roles tablist, tab y tabpanel con relaciones ARIA', () => {
    render(<Ejemplo />);
    expect(screen.getByRole('tablist', { name: 'Secciones' })).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[0]).toHaveAttribute('aria-controls', 'demo-panel-resumen');
    expect(tabs[0]).toHaveAttribute('id', 'demo-tab-resumen');
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('id', 'demo-panel-resumen');
    expect(panel).toHaveAttribute('aria-labelledby', 'demo-tab-resumen');
    expect(panel).toHaveTextContent('Contenido de Resumen');
  });

  it('navega con flechas, Home y End', async () => {
    const usuario = userEvent.setup();
    render(<Ejemplo />);
    const resumen = screen.getByRole('tab', { name: 'Resumen' });
    resumen.focus();
    await usuario.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Notas' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Notas' })).toHaveAttribute('aria-selected', 'true');
    await usuario.keyboard('{ArrowLeft}');
    expect(resumen).toHaveFocus();
    await usuario.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Asistencia' })).toHaveFocus();
    await usuario.keyboard('{Home}');
    expect(resumen).toHaveFocus();
  });

  it('cambia de pestaña con clic', async () => {
    const usuario = userEvent.setup();
    render(<Ejemplo />);
    await usuario.click(screen.getByRole('tab', { name: 'Notas' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Contenido de Notas');
  });
});
