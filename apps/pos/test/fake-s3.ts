import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'vitest';
import { photoStorage } from '../src/photo-storage';

/** A tiny in-memory stand-in for R2's S3 API (path-style, one bucket). */
export async function fakeS3(t: TestContext, options: { failPuts?: () => boolean } = {}) {
  const objects = new Map<string, { type: string; body: Buffer }>();
  const unsigned: string[] = [];
  const server = createServer(async (request, response) => {
    const key = decodeURIComponent((request.url ?? '').split('?')[0]!).replace(/^\/photos\//, '');
    if (!request.headers.authorization?.startsWith('AWS4-HMAC-SHA256 ')) unsigned.push(key);
    if (request.method === 'PUT') {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk as Buffer);
      if (options.failPuts?.()) return void response.writeHead(500).end();
      objects.set(key, {
        type: String(request.headers['content-type']),
        body: Buffer.concat(chunks),
      });
      return void response.writeHead(200).end();
    }
    const object = objects.get(key);
    if (request.method === 'GET') {
      if (!object) return void response.writeHead(404).end();
      return void response.writeHead(200, { 'content-type': object.type }).end(object.body);
    }
    if (request.method === 'DELETE') {
      objects.delete(key);
      return void response.writeHead(204).end();
    }
    response.writeHead(405).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.onTestFinished(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const settings = {
    endpoint,
    bucket: 'photos',
    accessKeyId: 'test-key',
    secretAccessKey: 'test-secret',
  };
  return { objects, unsigned, settings, storage: photoStorage(settings) };
}
