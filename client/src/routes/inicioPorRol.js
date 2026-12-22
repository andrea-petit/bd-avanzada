export const INICIO_POR_ROL = {
  admin: '/admin/materias',
  profesor: '/profesor/materias',
  estudiante: '/estudiante/materias',
};

export function inicioPorRol(rol) {
  return INICIO_POR_ROL[rol] ?? '/login';
}
