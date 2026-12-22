export function rutaInternaSegura(valor) {
  if (typeof valor !== 'string') return null;
  if (!valor.startsWith('/') || valor.startsWith('//') || valor.startsWith('/\\')) return null;
  return valor;
}

export function urlMaterialSegura(valor) {
  if (typeof valor !== 'string' || !valor.trim()) return null;
  try {
    const url = new URL(valor);
    if (url.protocol === 'https:') return url.href;
    if (url.protocol === 'http:' && import.meta.env.DEV) return url.href;
    return null;
  } catch {
    return null;
  }
}
