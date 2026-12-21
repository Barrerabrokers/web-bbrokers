import { uploadPublicFile } from '@/lib/authorized-upload';
import type { Scene } from '@/lib/development-tour';
export async function uploadScene(file: File, development: string, orden: number): Promise<Scene> {
  const ext: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  if (!Object.hasOwn(ext, file.type) || file.size > 50 * 1024 * 1024)
    throw Error('Usá JPG, PNG o WebP de hasta 50 MB.');
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    try {
      await img.decode();
    } catch {
      throw Error('No se pudo leer la imagen.');
    }
    if (img.naturalWidth !== img.naturalHeight * 2)
      throw Error(
        'El panorama debe ser equirectangular 2:1. Recibimos ' +
          img.naturalWidth +
          ' × ' +
          img.naturalHeight +
          '. Ejemplo válido: 4096 × 2048.',
      );
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 200;
    canvas.getContext('2d')!.drawImage(img, 0, 0, 400, 200);
    const thumb = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error('No se pudo crear la miniatura.'))),
        'image/jpeg',
        0.83,
      ),
    );
    const id = crypto.randomUUID();
    const path = 'tours/' + development + '/' + id;
    const upload = async (file: File, suffix: string) => {
      const result = await uploadPublicFile(path + suffix, file);
      if (!result.url || result.error) throw Error(result.error?.message || 'Falló la carga.');
      return result.url;
    };
    const panoramaUrl = await upload(
      new File([file], id + '.' + ext[file.type], { type: file.type }),
      '.' + ext[file.type],
    );
    const miniatura = await upload(new File([thumb], 'mini.jpg', { type: 'image/jpeg' }), '-a.jpg');
    return {
      id,
      nombre:
        file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[<>"&]/g, ' ')
          .trim()
          .slice(0, 90) || 'Escena ' + (orden + 1),
      panoramaUrl,
      miniatura,
      orden,
      yaw: 0,
      pitch: 0,
      hotspots: [],
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
