const formatoNota = new Intl.NumberFormat('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatoNumero = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });
const formatoFecha = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', year: 'numeric' });
const formatoHora = new Intl.DateTimeFormat('es-EC', { hour: 'numeric', minute: '2-digit' });
const formatoFechaHora = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
});

function parsearFecha(valor) {
  if (valor instanceof Date) return valor;
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [anio, mes, dia] = valor.split('-').map(Number);
    return new Date(anio, mes - 1, dia);
  }
  return new Date(valor);
}

export function formatearNota(valor) {
  if (valor === null || valor === undefined || valor === '' || Number.isNaN(Number(valor))) return 'Sin nota';
  return formatoNota.format(Number(valor));
}

export function formatearPorcentaje(valor) {
  if (valor === null || valor === undefined || Number.isNaN(Number(valor))) return 'Sin registros';
  return `${formatoNumero.format(Number(valor))}%`;
}

export function formatearFechaCorta(valor) {
  const fecha = parsearFecha(valor);
  return Number.isNaN(fecha.getTime()) ? '' : formatoFecha.format(fecha);
}

export function formatearFechaHora(valor) {
  const fecha = parsearFecha(valor);
  return Number.isNaN(fecha.getTime()) ? '' : formatoFechaHora.format(fecha);
}

export function formatearHora(valor) {
  const fecha = parsearFecha(valor);
  return Number.isNaN(fecha.getTime()) ? '' : formatoHora.format(fecha);
}

export function fechaLocalISO(fecha = new Date()) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

export function diferenciaEnDias(valor) {
  const objetivo = parsearFecha(valor);
  if (Number.isNaN(objetivo.getTime())) return 0;
  const hoy = new Date();
  const inicioObjetivo = Date.UTC(objetivo.getFullYear(), objetivo.getMonth(), objetivo.getDate());
  const inicioHoy = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((inicioObjetivo - inicioHoy) / 86400000);
}

export function formatearTamano(bytes) {
  const valor = Number(bytes) || 0;
  if (valor < 1024) return `${valor} B`;
  if (valor < 1024 * 1024) return `${formatoNumero.format(valor / 1024)} KB`;
  return `${formatoNumero.format(valor / (1024 * 1024))} MB`;
}
