import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  diferenciaEnDias,
  fechaLocalISO,
  formatearNota,
  formatearPorcentaje,
  formatearTamano,
} from './formato.js';

describe('formato', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('formatearNota y formatearPorcentaje manejan valores nulos', () => {
    expect(formatearNota(null)).toBe('Sin nota');
    expect(formatearNota(undefined)).toBe('Sin nota');
    expect(formatearNota('')).toBe('Sin nota');
    expect(formatearPorcentaje(null)).toBe('Sin registros');
    expect(formatearPorcentaje(undefined)).toBe('Sin registros');
    expect(formatearNota(14.5)).toMatch(/14[,.]50/);
    expect(formatearPorcentaje(75)).toMatch(/75\s?%/);
  });

  it('fechaLocalISO usa la fecha local sin desfase de zona', () => {
    const fecha = new Date(2026, 0, 5, 23, 30, 0);
    expect(fechaLocalISO(fecha)).toBe('2026-01-05');
    expect(fechaLocalISO(new Date(2026, 11, 31, 0, 5))).toBe('2026-12-31');
  });

  it('diferenciaEnDias cuenta días de calendario', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 10, 15, 0, 0));
    expect(diferenciaEnDias('2026-05-10')).toBe(0);
    expect(diferenciaEnDias('2026-05-11')).toBe(1);
    expect(diferenciaEnDias('2026-05-13')).toBe(3);
    expect(diferenciaEnDias('2026-05-08')).toBe(-2);
  });

  it('formatearTamano usa B, KB y MB', () => {
    expect(formatearTamano(0)).toBe('0 B');
    expect(formatearTamano(512)).toBe('512 B');
    expect(formatearTamano(2048)).toMatch(/2\s?KB/);
    expect(formatearTamano(5 * 1024 * 1024)).toMatch(/5\s?MB/);
  });
});
