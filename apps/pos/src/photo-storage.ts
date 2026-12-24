import { AwsClient } from 'aws4fetch';

export const maxPhotoBytes = 10 * 1024 * 1024;
export type PhotoType = 'image/jpeg' | 'image/png' | 'image/webp';
export type PhotoSettings = {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};
export type PhotoStorage = {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Response | undefined>;
  /** Deletes the objects and returns how many deletions failed. */
  remove(keys: string[]): Promise<number>;
};

const startsWith = (bytes: Uint8Array, at: number, expected: number[]) =>
  expected.every((value, index) => bytes[at + index] === value);

/** Decides the type from the file's own bytes; the name and declared type are never trusted. */
export function imageType(bytes: Uint8Array): PhotoType | undefined {
  if (startsWith(bytes, 0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (
    startsWith(bytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, 8, [0x57, 0x45, 0x42, 0x50])
  ) {
    return 'image/webp';
  }
  return undefined;
}

export function photoStorage(settings: PhotoSettings): PhotoStorage {
  const client = new AwsClient({
    accessKeyId: settings.accessKeyId,
    secretAccessKey: settings.secretAccessKey,
    service: 's3',
    region: 'auto',
  });
  const send = async (method: string, key: string, init: RequestInit = {}) =>
    fetch(
      await client.sign(`${settings.endpoint}/${settings.bucket}/${key}`, {
        ...init,
        method,
      })
    );
  return {
    async put(key, body, contentType) {
      const response = await send('PUT', key, {
        body: body as BodyInit,
        headers: { 'Content-Type': contentType },
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error(`Photo storage refused the upload (${response.status}).`);
    },
    async get(key) {
      const response = await send('GET', key);
      if (response.status === 404) {
        await response.body?.cancel();
        return undefined;
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`Photo storage refused the download (${response.status}).`);
      }
      return response;
    },
    async remove(keys) {
      let failed = 0;
      for (let start = 0; start < keys.length; start += 10) {
        const results = await Promise.allSettled(
          keys.slice(start, start + 10).map(async (key) => {
            const response = await send('DELETE', key);
            await response.body?.cancel();
            if (!response.ok && response.status !== 404) throw new Error('delete failed');
          })
        );
        failed += results.filter((result) => result.status === 'rejected').length;
      }
      return failed;
    },
  };
}
