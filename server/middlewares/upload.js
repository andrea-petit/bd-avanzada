import multer from 'multer';
import { HttpError } from '../utils/httpError.js';

export function crearUpload({ extensiones, maxSizeMB = 5, campo = 'archivo' }) {
  const extensionesNormalizadas = extensiones.map((ext) => ext.toLowerCase());

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxSizeMB * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      const nombre = (file.originalname || '').toLowerCase();
      const permitido = extensionesNormalizadas.some((ext) => nombre.endsWith(ext));
      if (!permitido) {
        return cb(
          new HttpError(
            400,
            'ARCHIVO_INVALIDO',
            `Tipo de archivo no permitido. Extensiones válidas: ${extensionesNormalizadas.join(', ')}`,
          ),
        );
      }
      return cb(null, true);
    },
  });

  return upload.single(campo);
}
