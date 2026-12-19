import jwt from 'jsonwebtoken';

export function generarToken({ id = 1, rol = 'admin', cedula = '0000000000' } = {}) {
  return jwt.sign({ sub: id, rol, cedula }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '1h',
  });
}
