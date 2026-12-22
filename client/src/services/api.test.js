import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  api,
  configurarExpiracionSesion,
  construirQuery,
  descargar,
  guardarToken,
  solicitar,
} from './api.js';

function respuestaJson(cuerpo, status = 200, headers = {}) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('api', () => {
  beforeEach(() => {
    guardarToken('token-de-prueba');
  });

  afterEach(() => {
    configurarExpiracionSesion(null);
  });

  it('devuelve data cuando la respuesta es correcta', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuestaJson({ ok: true, data: [{ id: 1 }] })));
    await expect(api.materias.listar()).resolves.toEqual([{ id: 1 }]);
    const [, opciones] = fetch.mock.calls[0];
    expect(opciones.headers.get('Authorization')).toBe('Bearer token-de-prueba');
  });

  it('lanza ApiError con code, status y details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        respuestaJson(
          {
            ok: false,
            error: {
              code: 'VALIDACION',
              message: 'x',
              details: [{ path: 'nombre', message: 'Requerido' }],
            },
          },
          400,
        ),
      ),
    );
    const error = await api.materias.crear({}).catch((err) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'VALIDACION' });
    expect(error.details).toEqual([{ path: 'nombre', message: 'Requerido' }]);
  });

  it('avisa la expiración de sesión en 401 autenticado y no en login', async () => {
    const alExpirar = vi.fn();
    configurarExpiracionSesion(alExpirar);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        respuestaJson({ ok: false, error: { code: 'NO_AUTENTICADO', message: 'x' } }, 401),
      ),
    );
    await expect(api.auth.me()).rejects.toMatchObject({ code: 'NO_AUTENTICADO' });
    expect(alExpirar).toHaveBeenCalledTimes(1);
    await expect(api.auth.login({ identificador: 'a', password: 'b' })).rejects.toMatchObject({
      code: 'NO_AUTENTICADO',
    });
    expect(alExpirar).toHaveBeenCalledTimes(1);
  });

  it('no fija Content-Type cuando el cuerpo es FormData', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuestaJson({ ok: true, data: { id: 9 } })));
    const archivo = new File(['hola'], 'notas.xlsx');
    await api.notas.importar(1, 2, archivo);
    const [, opciones] = fetch.mock.calls[0];
    expect(opciones.body).toBeInstanceOf(FormData);
    expect(opciones.headers.get('Content-Type')).toBeNull();
  });

  it('convierte un fallo de red en SIN_CONEXION', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(solicitar('/materias')).rejects.toMatchObject({ status: 0, code: 'SIN_CONEXION' });
  });

  it('mapea un 413 sin JSON a ARCHIVO_INVALIDO', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 413 })));
    await expect(solicitar('/tutorias/1/material', { metodo: 'POST' })).rejects.toMatchObject({
      status: 413,
      code: 'ARCHIVO_INVALIDO',
    });
  });

  it('construirQuery omite vacíos y conserva false', () => {
    expect(
      construirQuery({ rol: '', estado: 'activo', leida: false, n: 0, x: null, y: undefined }),
    ).toBe('?estado=activo&leida=false&n=0');
    expect(construirQuery({})).toBe('');
  });

  it('descargar usa el nombre de Content-Disposition y crea el enlace', async () => {
    const click = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(click);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:prueba');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(new Blob(['contenido']), {
          status: 200,
          headers: {
            'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'content-disposition': 'attachment; filename="plantilla.xlsx"',
          },
        }),
      ),
    );
    const nombre = await descargar('/materias/1/plantilla-asistencia');
    expect(nombre).toBe('plantilla.xlsx');
    expect(click).toHaveBeenCalledTimes(1);
    const [, opciones] = fetch.mock.calls[0];
    expect(opciones.headers.get('Authorization')).toBe('Bearer token-de-prueba');
  });

  it('descargar propaga el error del servidor como ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        respuestaJson({ ok: false, error: { code: 'NO_AUTORIZADO', message: 'x' } }, 403),
      ),
    );
    await expect(descargar('/materias/1/plantilla')).rejects.toMatchObject({
      status: 403,
      code: 'NO_AUTORIZADO',
    });
  });
});
