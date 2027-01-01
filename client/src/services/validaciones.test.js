import { describe, expect, it } from 'vitest';
import {
  esCorreo,
  normalizarNumero,
  validarNota,
  validarPassword,
  validarProgramacion,
  validarSolicitud,
} from './validaciones.js';

function corte(numero, ponderacion = 25, extra = {}) {
  return {
    numero_corte: numero,
    nombre_corte: `Corte ${numero}`,
    ponderacion_corte: ponderacion,
    temas: [{ orden: 1, titulo: 'Tema' }],
    evaluaciones: [{ titulo: 'Evaluación', ponderacion: 25, nota_maxima: 20 }],
    ...extra,
  };
}

describe('validaciones', () => {
  describe('validarNota', () => {
    it('acepta coma y punto', () => {
      expect(validarNota('14,5', 20)).toBeNull();
      expect(validarNota('14.5', 20)).toBeNull();
      expect(normalizarNumero('14,5')).toBe(14.5);
    });

    it('valida rango, vacío obligatorio y texto', () => {
      expect(validarNota('', 20)).toBeNull();
      expect(validarNota('', 20, { obligatoria: true })).toBe('Escribe una calificación.');
      expect(validarNota('21', 20)).toContain('no puede superar 20');
      expect(validarNota('-1', 20)).toContain('no puede ser negativa');
      expect(validarNota('abc', 20)).toContain('Usa solo números');
    });
  });

  describe('validarPassword', () => {
    it('exige entre 6 y 72 caracteres', () => {
      expect(validarPassword('')).toBe('Escribe una contraseña.');
      expect(validarPassword('12345')).toContain('al menos 6');
      expect(validarPassword('a'.repeat(73))).toContain('72');
      expect(validarPassword('Demo1234!')).toBeNull();
    });
  });

  it('esCorreo valida formato básico', () => {
    expect(esCorreo('profe@example.com')).toBe(true);
    expect(esCorreo('profe@')).toBe(false);
    expect(esCorreo('sin-arroba.com')).toBe(false);
  });

  describe('validarSolicitud', () => {
    it('exige materia, al menos un tema y motivo máximo', () => {
      expect(validarSolicitud({ materiaId: 1, temaIds: [1], motivo: 'Hola' })).toEqual({});
      expect(validarSolicitud({ materiaId: null, temaIds: [], motivo: '' })).toMatchObject({
        materia_id: expect.any(String),
        tema_ids: expect.any(String),
      });
      const muchos = Array.from({ length: 51 }, (_, i) => i + 1);
      expect(validarSolicitud({ materiaId: 1, temaIds: muchos })).toMatchObject({
        tema_ids: expect.stringContaining('50'),
      });
      expect(
        validarSolicitud({ materiaId: 1, temaIds: [1], motivo: 'x'.repeat(1001) }),
      ).toMatchObject({ motivo: expect.stringContaining('1000') });
    });
  });

  describe('validarProgramacion', () => {
    it('acepta una programación válida de 4 cortes', () => {
      expect(validarProgramacion([1, 2, 3, 4].map((n) => corte(n)))).toEqual([]);
    });

    it('rechaza cantidad distinta de 4 cortes', () => {
      const errores = validarProgramacion([corte(1), corte(2)]);
      expect(errores).toHaveLength(1);
      expect(errores[0].mensaje).toContain('4 cortes');
    });

    it('rechaza ponderaciones que no suman 100', () => {
      const cortes = [corte(1, 20), corte(2), corte(3), corte(4)];
      expect(validarProgramacion(cortes).map((e) => e.campo)).toContain(
        'cortes.ponderacion_corte',
      );
    });

    it('rechaza corte sin evaluaciones, suma distinta a la del corte, evaluación mayor al corte y nota máxima inválida', () => {
      const cortes = [1, 2, 3, 4].map((n) => corte(n));
      cortes[0].evaluaciones = [];
      cortes[1].evaluaciones = [{ titulo: 'Parcial', ponderacion: 20, nota_maxima: 0 }];
      cortes[2].evaluaciones = [{ titulo: 'Parcial', ponderacion: 30, nota_maxima: 20 }];
      const errores = validarProgramacion(cortes);
      const mensajes = errores.map((e) => e.mensaje);
      expect(mensajes.some((m) => m.includes('al menos una evaluación'))).toBe(true);
      expect(mensajes.some((m) => m.includes('deben sumar 25'))).toBe(true);
      expect(mensajes.some((m) => m.includes('no puede superar la ponderación del corte'))).toBe(true);
      expect(mensajes.some((m) => m.includes('nota máxima debe ser mayor'))).toBe(true);
    });

    it('rechaza órdenes de tema repetidos', () => {
      const cortes = [1, 2, 3, 4].map((n) => corte(n));
      cortes[0].temas = [
        { orden: 1, titulo: 'A' },
        { orden: 1, titulo: 'B' },
      ];
      const errores = validarProgramacion(cortes);
      expect(errores.some((e) => e.mensaje.includes('órdenes de tema repetidos'))).toBe(true);
    });
  });
});
