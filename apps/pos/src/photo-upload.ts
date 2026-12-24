import Busboy from 'busboy';
import type { Request } from 'express';
import { maxPhotoBytes } from './photo-storage';

export type PhotoForm = { fields: Record<string, string>; photo?: Buffer; tooLarge: boolean };

/** Reads a small multipart form with at most one file. Resolves undefined when it is malformed. */
export function readPhotoForm(request: Request): Promise<PhotoForm | undefined> {
  const declared = Number(request.get('content-length') ?? 0);
  if (!request.is('multipart/form-data')) return Promise.resolve(undefined);
  // Headroom for the other fields and the multipart framing.
  const ceiling = maxPhotoBytes + 64 * 1024;
  if (declared > ceiling) return Promise.resolve({ fields: {}, tooLarge: true });
  return new Promise((resolve) => {
    const result: PhotoForm = { fields: {}, tooLarge: false };
    const chunks: Buffer[] = [];
    let received = 0;
    let settled = false;
    const finish = (value: PhotoForm | undefined) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    let form: Busboy.Busboy;
    try {
      form = Busboy({
        headers: request.headers,
        limits: { files: 1, fields: 4, fieldSize: 1024, parts: 6, fileSize: maxPhotoBytes },
      });
    } catch {
      return resolve(undefined);
    }
    form.on('field', (name, value) => {
      result.fields[name] = value;
    });
    form.on('file', (name, stream) => {
      stream.on('data', (chunk: Buffer) => {
        if (name === 'photo' && !result.tooLarge) chunks.push(chunk);
      });
      stream.on('limit', () => {
        result.tooLarge = true;
      });
    });
    form.on('error', () => finish(undefined));
    form.on('close', () => {
      if (chunks.length && !result.tooLarge) result.photo = Buffer.concat(chunks);
      finish(result);
    });
    request.on('data', (chunk: Buffer) => {
      received += chunk.length;
      // A body without a length can still not run past the ceiling.
      if (received > ceiling) {
        result.tooLarge = true;
        request.unpipe(form);
        request.resume();
        finish(result);
      }
    });
    request.pipe(form);
  });
}
