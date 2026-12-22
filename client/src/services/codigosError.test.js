import { describe, expect, it } from 'vitest';
import {
  MENSAJES_ERROR,
  describirDetalleArchivo,
  detallesDeError,
  erroresDeCampos,
  mensajeDeCampo,
  mensajeDeError,
} from './codigosError.js';

describe('codigosError', () => {
  it('todo código de MENSAJES_ERROR tiene texto no vacío', () => {
    for (const [codigo, texto] of Object.entries(MENSAJES_ERROR)) {
      expect(typeof texto, codigo).toBe('string');
      expect(texto.trim().length, codigo).toBeGreaterThan(0);
    }
  });

  it('un código desconocido devuelve el mensaje genérico', () => {
    const generico = mensajeDeError({ code: 'CODIGO_QUE_NO_EXISTE', status: 500 });
    expect(generico).toBe('No pudimos completar la acción. Inténtalo de nuevo en unos minutos.');
    expect(mensajeDeError(null)).toBe(generico);
  });

  it('prioriza el código sobre el estado HTTP', () => {
    expect(mensajeDeError({ code: 'SIN_CONEXION', status: 0 })).toBe(MENSAJES_ERROR.SIN_CONEXION);
    expect(mensajeDeError({ status: 0 })).toBe(MENSAJES_ERROR.SIN_CONEXION);
  });

  it('normaliza detalles en formato zod y formato xlsx', () => {
    const detalles = detallesDeError({
      details: [
        { path: 'correo', message: 'Correo inválido' },
        { path: 'cortes.0.ponderacion', message: 'Debe ser mayor que 0' },
        { hoja: 'Notas', fila: 4, columna: 'C', mensaje: 'Nota fuera de rango' },
      ],
    });
    expect(detalles).toEqual([
      { tipo: 'campo', campo: 'correo', ruta: 'correo', mensaje: 'Correo inválido' },
      {
        tipo: 'campo',
        campo: 'cortes',
        ruta: 'cortes.0.ponderacion',
        mensaje: 'Debe ser mayor que 0',
      },
      { tipo: 'archivo', hoja: 'Notas', fila: 4, columna: 'C', mensaje: 'Nota fuera de rango' },
    ]);
  });

  it('erroresDeCampos agrupa por ruta y mensajeDeCampo busca por campo', () => {
    const error = {
      details: [
        { path: 'nombre', message: 'El nombre es obligatorio' },
        { path: 'nombre', message: 'Duplicado' },
        { path: 'correo', message: 'Correo inválido' },
      ],
    };
    expect(erroresDeCampos(error)).toEqual({
      nombre: 'El nombre es obligatorio',
      correo: 'Correo inválido',
    });
    expect(mensajeDeCampo(error, 'correo')).toBe('Correo inválido');
    expect(mensajeDeCampo(error, 'cedula')).toBeNull();
  });

  it('describirDetalleArchivo arma la ubicación legible', () => {
    expect(
      describirDetalleArchivo({
        hoja: 'Asistencia',
        fila: 7,
        columna: 'Estado',
        mensaje: 'Estado inválido',
      }),
    ).toBe('Hoja Asistencia, fila 7, columna Estado: Estado inválido');
    expect(describirDetalleArchivo({ hoja: '', fila: 0, columna: '', mensaje: 'Archivo vacío' })).toBe(
      'Archivo vacío',
    );
  });
});
