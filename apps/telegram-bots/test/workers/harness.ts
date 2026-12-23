import type { D1Database } from '@cloudflare/workers-types';
import type { Update } from 'grammy/types';
import type { D1Repository } from '../../src/db/drizzle-repository';

/**
 * Shared Workers-pool e2e harness for bot-level tests.
 *
 * Provides:
 * - applyTestSchema(): idempotent D1 table creation (mirrors drizzle migrations)
 * - TelegramStub: grammY `client.fetch` stub that captures outbound API calls,
 *   including the attach://-indirected multipart file uploads grammY emits
 * - Update builders that include the bot_command entity grammY's
 *   bot.command() requires to match
 * - bmpToRgba(): decode the pure-JS isolate BMP renderer output for jsQR
 *
 * See AGENTS.md "Workers e2e Bot Harness" for the runtime gotchas this encodes.
 */

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const TEST_SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    telegram_id INTEGER PRIMARY KEY,
    payee_type TEXT NOT NULL CHECK(payee_type IN ('mobile', 'uen')),
    payee_value TEXT NOT NULL,
    display_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ref TEXT NOT NULL UNIQUE,
    chat_id INTEGER NOT NULL,
    topic_id INTEGER NOT NULL DEFAULT 0,
    name TEXT NOT NULL,
    payee_type TEXT NOT NULL CHECK(payee_type IN ('mobile', 'uen')),
    payee_value TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'closed')),
    created_at TEXT NOT NULL,
    closed_at TEXT,
    default_amount_cents INTEGER,
    website_url TEXT,
    form_fields TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ref TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL,
    event_id INTEGER,
    description TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    payee_type TEXT NOT NULL CHECK(payee_type IN ('mobile', 'uen')),
    payee_value TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending', 'received', 'voided')),
    source TEXT NOT NULL CHECK(source IN ('manual', 'notification')),
    qr_payload TEXT NOT NULL,
    payer_type TEXT,
    payer_value TEXT,
    payer_name TEXT,
    payer_email TEXT,
    answers TEXT,
    created_at TEXT NOT NULL,
    received_at TEXT,
    received_by INTEGER,
    voided_by INTEGER,
    checked_in_at TEXT,
    checked_in_by INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS paybacks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ref TEXT NOT NULL UNIQUE,
    payment_id INTEGER NOT NULL,
    payer_type TEXT NOT NULL CHECK(payer_type IN ('mobile', 'uen')),
    payer_value TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending', 'sent', 'cancelled')),
    qr_payload TEXT NOT NULL,
    created_at TEXT NOT NULL,
    sent_at TEXT,
    created_by INTEGER,
    sent_by INTEGER,
    cancelled_by INTEGER,
    FOREIGN KEY (payment_id) REFERENCES payments(id)
  )`,
  `CREATE TABLE IF NOT EXISTS usage_counters (
    day TEXT NOT NULL,
    metric TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, metric)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_ref ON payments(ref)`,
  `CREATE INDEX IF NOT EXISTS idx_paybacks_payment_id ON paybacks(payment_id)`,
  `CREATE INDEX IF NOT EXISTS idx_paybacks_ref ON paybacks(ref)`,
];

export async function applyTestSchema(db: D1Database): Promise<void> {
  for (const stmt of TEST_SCHEMA_STATEMENTS) {
    await db.prepare(stmt).run();
  }
}

// ---------------------------------------------------------------------------
// grammY bot info (skips the getMe bootstrap when passed to Bot config)
// ---------------------------------------------------------------------------

export const TEST_BOT_INFO = {
  id: 777000,
  is_bot: true,
  first_name: 'Test Bot',
  username: 'event_paynow_bot',
  can_join_groups: true,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
};

// ---------------------------------------------------------------------------
// Telegram API fetch stub
// ---------------------------------------------------------------------------

export interface CapturedSend {
  chatId: string;
  messageId?: number;
  /** The forum topic the message was sent to, when it was sent to one. */
  threadId?: number;
  text: string;
  replyMarkup?: Record<string, unknown>;
  parseMode?: string;
}

export interface CapturedPhoto {
  chatId: string;
  messageId: number;
  caption: string;
  filename: string;
  bytes: Uint8Array;
  replyMarkup?: { inline_keyboard: Array<Array<{ text: string; callback_data?: string }>> };
}

export interface CapturedEdit {
  chatId: string;
  messageId: number;
  text: string;
  replyMarkup?: { inline_keyboard: Array<Array<{ text: string; callback_data?: string }>> };
}

export interface CapturedCaptionEdit {
  chatId: string;
  caption: string;
  replyMarkup?: { inline_keyboard: Array<Array<{ text: string; callback_data?: string }>> };
}

const asciiEnc = new TextEncoder();

function indexOfBytes(hay: Uint8Array, needle: Uint8Array, from: number): number {
  outer: for (let i = from; i <= hay.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (hay[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

async function collectBody(body: unknown): Promise<Uint8Array> {
  if (body instanceof Uint8Array) return body;
  if (typeof body === 'string') return asciiEnc.encode(body);
  if (body && typeof body === 'object' && 'getReader' in body) {
    const reader = (body as ReadableStream<Uint8Array>).getReader();
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  }
  throw new Error('unsupported request body type in Telegram fetch stub');
}

/**
 * Parse grammY's hand-rolled multipart stream into named fields.
 * Headers look like: content-disposition:form-data;name="photo";filename=x.bmp
 */
function parseMultipart(
  body: Uint8Array,
  boundary: string
): Record<string, { value?: string; bytes?: Uint8Array; filename?: string }> {
  const out: Record<string, { value?: string; bytes?: Uint8Array; filename?: string }> = {};
  const delim = asciiEnc.encode(`--${boundary}`);
  const headerSep = asciiEnc.encode('\r\n\r\n');

  let pos = indexOfBytes(body, delim, 0);
  while (pos >= 0) {
    const next = indexOfBytes(body, delim, pos + delim.length);
    const end = next < 0 ? body.length : next;
    let seg = body.subarray(pos + delim.length, end);
    if (seg.length >= 2 && seg[0] === 13 && seg[1] === 10) seg = seg.subarray(2);
    if (seg.length >= 2 && seg[seg.length - 2] === 13 && seg[seg.length - 1] === 10) {
      seg = seg.subarray(0, seg.length - 2);
    }

    const hsep = indexOfBytes(seg, headerSep, 0);
    if (hsep >= 0) {
      const headerText = new TextDecoder().decode(seg.subarray(0, hsep));
      const rawBody = seg.subarray(hsep + 4);
      const nameMatch = /name="([^"]+)"/.exec(headerText);
      const fileMatch = /filename=([^;\r\n]+)/.exec(headerText);
      if (nameMatch?.[1] !== undefined) {
        if (fileMatch?.[1] !== undefined) {
          out[nameMatch[1]] = { filename: fileMatch[1], bytes: rawBody.slice() };
        } else {
          out[nameMatch[1]] = { value: new TextDecoder().decode(rawBody) };
        }
      }
    }

    if (next < 0) break;
    pos = next;
  }
  return out;
}

const isPng = (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

/** The inverse of `bmpToPng` for its own output (8-bit RGB, filter 0 on every row). */
export async function pngToBmp(png: Uint8Array): Promise<Uint8Array> {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let width = 0;
  let height = 0;
  const idat: Uint8Array[] = [];
  for (let at = 8; at < png.length; ) {
    const len = view.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (type === 'IHDR') {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
    } else if (type === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + len));
    at += 12 + len;
  }
  const stream = new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer());
  const stride = (width * 3 + 3) & ~3;
  const bmp = new Uint8Array(54 + stride * height);
  const out = new DataView(bmp.buffer);
  bmp[0] = 0x42;
  bmp[1] = 0x4d;
  out.setUint32(2, bmp.length, true);
  out.setUint32(10, 54, true);
  out.setUint32(14, 40, true);
  out.setInt32(18, width, true);
  out.setInt32(22, -height, true); // top-down
  out.setUint16(26, 1, true);
  out.setUint16(28, 24, true);
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 3);
    if (raw[row] !== 0) throw new Error('pngToBmp: only filter 0 is supported');
    for (let x = 0; x < width; x++) {
      const i = row + 1 + x * 3;
      const o = 54 + y * stride + x * 3;
      bmp[o] = raw[i + 2]!; // B
      bmp[o + 1] = raw[i + 1]!; // G
      bmp[o + 2] = raw[i]!; // R
    }
  }
  return bmp;
}

/**
 * Captures every outbound Telegram API call a grammY Bot makes when driven
 * via handleUpdate. Pass `stub.fetch` as `client.fetch` in the Bot config.
 */
export class TelegramStub {
  sentMessages: CapturedSend[] = [];
  sentPhotos: CapturedPhoto[] = [];
  editedMessages: CapturedEdit[] = [];
  editedCaptions: CapturedCaptionEdit[] = [];
  deletedMessages: Array<{ chatId: string; messageId: number }> = [];
  callbackAnswers: string[] = [];
  /** The answers that were popups (`show_alert`), as opposed to the short toasts. */
  callbackAlerts: string[] = [];
  /** The url a callback answer opened (a start link), in order. */
  callbackUrls: string[] = [];
  /** Chats that refuse photos, as a user who never started or has blocked the bot would. */
  blockedChats = new Set<string>();
  otherCalls: { method: string; body: string }[] = [];

  private messageId = 1000;

  constructor(private readonly strict = false) {}

  reset(): void {
    this.sentMessages = [];
    this.sentPhotos = [];
    this.editedMessages = [];
    this.editedCaptions = [];
    this.deletedMessages = [];
    this.callbackAnswers = [];
    this.callbackAlerts = [];
    this.callbackUrls = [];
    this.blockedChats = new Set();
    this.otherCalls = [];
  }

  /** Id of the most recent message the stub handed out (survives `reset`). */
  lastMessageId(): number {
    return this.messageId;
  }

  /** Last captured sendMessage text (convenience for step assertions). */
  lastText(): string {
    return this.sentMessages[this.sentMessages.length - 1]?.text ?? '';
  }

  fetch = async (url: string | URL, init?: RequestInit): Promise<Response> => {
    const u = String(url);
    const method = u.split('/').pop()?.split('?')[0] ?? '';

    if (method === 'sendMessage') {
      const body = JSON.parse(String(init?.body)) as {
        chat_id: number | string;
        text: string;
        parse_mode?: string;
        reply_markup?: Record<string, unknown>;
        message_thread_id?: number;
      };
      this.messageId += 1;
      this.sentMessages.push({
        chatId: String(body.chat_id),
        messageId: this.messageId,
        ...(body.message_thread_id ? { threadId: body.message_thread_id } : {}),
        text: body.text,
        replyMarkup: body.reply_markup,
        parseMode: body.parse_mode,
      });
      return this.ok(this.message(this.messageId, String(body.chat_id)));
    }

    if (method === 'sendPhoto') {
      const headers = new Headers(init?.headers as HeadersInit | undefined);
      const boundaryMatch = /boundary=([^\s;]+)/.exec(headers.get('content-type') ?? '');
      if (!boundaryMatch?.[1]) {
        throw new Error(`sendPhoto without multipart boundary: ${headers.get('content-type')}`);
      }
      const fields = parseMultipart(await collectBody(init?.body), boundaryMatch[1]);

      // grammY uploads files via attach:// indirection: the `photo` part holds
      // `attach://<token>` and the bytes arrive as a separate part named <token>.
      const photoField = fields.photo;
      let photoBytes: Uint8Array | undefined;
      let photoName = '';
      if (photoField?.bytes) {
        photoBytes = photoField.bytes;
        photoName = photoField.filename ?? '';
      } else if (photoField?.value?.startsWith('attach://')) {
        const attached = fields[photoField.value.slice('attach://'.length)];
        if (!attached?.bytes) throw new Error('sendPhoto: attach:// target part missing');
        photoBytes = attached.bytes;
        photoName = attached.filename ?? '';
      }
      if (!photoBytes) throw new Error('sendPhoto: no photo file part captured');

      const chatId = fields.chat_id?.value ?? '0';
      if (this.blockedChats.has(chatId)) {
        return new Response(
          JSON.stringify({
            ok: false,
            error_code: 403,
            description: 'Forbidden: bot was blocked by the user',
          }),
          { status: 403, headers: { 'content-type': 'application/json' } }
        );
      }
      const replyMarkupRaw = fields.reply_markup?.value;
      let replyMarkup: CapturedPhoto['replyMarkup'] | undefined;
      if (replyMarkupRaw) {
        try {
          replyMarkup = JSON.parse(replyMarkupRaw);
        } catch {
          /* ignore malformed reply_markup */
        }
      }
      this.sentPhotos.push({
        chatId,
        messageId: this.messageId + 1,
        caption: fields.caption?.value ?? '',
        filename: photoName,
        // A PNG is turned back into the renderer's BMP, so every test decodes photos the same way
        bytes: isPng(photoBytes) ? await pngToBmp(photoBytes) : photoBytes,
        replyMarkup,
      });
      this.messageId += 1;
      return this.ok(this.message(this.messageId, chatId));
    }

    if (method === 'editMessageText') {
      const body = JSON.parse(String(init?.body)) as {
        chat_id: number | string;
        message_id: number;
        text: string;
        reply_markup?: CapturedEdit['replyMarkup'];
      };
      this.editedMessages.push({
        chatId: String(body.chat_id),
        messageId: body.message_id,
        text: body.text,
        replyMarkup: body.reply_markup,
      });
      this.messageId += 1;
      return this.ok(this.message(this.messageId, String(body.chat_id)));
    }

    if (method === 'editMessageCaption') {
      const body = JSON.parse(String(init?.body)) as {
        chat_id: number | string;
        caption: string;
        reply_markup?: CapturedCaptionEdit['replyMarkup'];
      };
      this.editedCaptions.push({
        chatId: String(body.chat_id),
        caption: body.caption,
        replyMarkup: body.reply_markup,
      });
      this.messageId += 1;
      return this.ok(this.message(this.messageId, String(body.chat_id)));
    }

    if (method === 'answerCallbackQuery') {
      const body = JSON.parse(String(init?.body)) as {
        text?: string;
        url?: string;
        show_alert?: boolean;
      };
      this.callbackAnswers.push(body.text ?? '');
      if (body.show_alert) this.callbackAlerts.push(body.text ?? '');
      if (body.url) this.callbackUrls.push(body.url);
      return this.ok(true);
    }

    if (method === 'deleteMessage') {
      const body = JSON.parse(String(init?.body)) as {
        chat_id: number | string;
        message_id: number;
      };
      this.deletedMessages.push({
        chatId: String(body.chat_id),
        messageId: body.message_id,
      });
      return this.ok(true);
    }

    this.otherCalls.push({ method, body: String(init?.body ?? '') });
    if (this.strict && method !== 'editMessageReplyMarkup') {
      throw new Error(`Unexpected Telegram method: ${method}`);
    }
    return this.ok(true);
  };

  private ok(result: unknown): Response {
    return new Response(JSON.stringify({ ok: true, result }), {
      headers: { 'content-type': 'application/json' },
    });
  }

  private message(id: number, chatId: string): Record<string, unknown> {
    return {
      message_id: id,
      date: Math.floor(Date.now() / 1000),
      chat: { id: Number(chatId), type: 'private' },
    };
  }
}

// ---------------------------------------------------------------------------
// Update builders
// ---------------------------------------------------------------------------

/** Private-chat text message update; commands include the bot_command entity. */
export function textUpdate(userId: number, text: string, updateId = 1): Update {
  const message: Record<string, unknown> = {
    message_id: updateId,
    date: Math.floor(Date.now() / 1000),
    chat: { id: userId, type: 'private' },
    from: { id: userId, is_bot: false, first_name: 'Test User' },
    text,
  };
  if (text.startsWith('/')) {
    message.entities = [{ type: 'bot_command', offset: 0, length: text.split(' ')[0]!.length }];
  }
  return { update_id: updateId, message } as Update;
}

/** Group-chat text message from `userId`, optionally inside a forum topic; commands get the entity. */
export function groupTextUpdate(
  chatId: number,
  userId: number,
  text: string,
  topicId?: number,
  updateId = 1
): Update {
  const message: Record<string, unknown> = {
    message_id: updateId,
    date: Math.floor(Date.now() / 1000),
    chat: { id: chatId, type: topicId ? 'supergroup' : 'group' },
    from: { id: userId, is_bot: false, first_name: `User${userId}` },
    text,
  };
  if (topicId) {
    message.message_thread_id = topicId;
    message.is_topic_message = true;
  }
  if (text.startsWith('/')) {
    message.entities = [{ type: 'bot_command', offset: 0, length: text.split(' ')[0]!.length }];
  }
  return { update_id: updateId, message } as Update;
}

/** A photo message (the file id stands in for the picture); private when chat and user are the same. */
export function photoUpdate(chatId: number, userId: number, fileId: string, updateId = 1): Update {
  return {
    update_id: updateId,
    message: {
      message_id: updateId,
      date: Math.floor(Date.now() / 1000),
      chat: { id: chatId, type: chatId === userId ? 'private' : 'group' },
      from: { id: userId, is_bot: false, first_name: 'Test User' },
      photo: [
        { file_id: `${fileId}-small`, file_unique_id: 'a', width: 90, height: 90 },
        { file_id: fileId, file_unique_id: 'b', width: 1280, height: 1280 },
      ],
    },
  } as unknown as Update;
}

/** A voice note (the file id stands in for the audio); private when chat and user are the same. */
export function voiceUpdate(
  chatId: number,
  userId: number,
  fileId: string,
  opts: { duration?: number; fileSize?: number } = {},
  updateId = 1
): Update {
  return {
    update_id: updateId,
    message: {
      message_id: updateId,
      date: Math.floor(Date.now() / 1000),
      chat: { id: chatId, type: chatId === userId ? 'private' : 'group' },
      from: { id: userId, is_bot: false, first_name: `User${userId}` },
      voice: {
        file_id: fileId,
        file_unique_id: 'v',
        duration: opts.duration ?? 8,
        mime_type: 'audio/ogg',
        file_size: opts.fileSize ?? 20_000,
      },
    },
  } as unknown as Update;
}

/** An edit of the text of an earlier message (private chat, or a group when `chatId` differs from the user). */
export function editedTextUpdate(
  chatId: number,
  userId: number,
  messageId: number,
  text: string,
  updateId = 1
): Update {
  return {
    update_id: updateId,
    edited_message: {
      message_id: messageId,
      date: Math.floor(Date.now() / 1000),
      edit_date: Math.floor(Date.now() / 1000),
      chat: { id: chatId, type: chatId === userId ? 'private' : 'group' },
      from: { id: userId, is_bot: false, first_name: `User${userId}` },
      text,
    },
  } as Update;
}

/** Callback-query update (inline button press) on a message in the chat. */
export function callbackUpdate(
  userId: number,
  data: string,
  sourceMessageId = 500,
  updateId = 2,
  sourceIsPhoto = false
): Update {
  return {
    update_id: updateId,
    callback_query: {
      id: `cb-${updateId}`,
      from: { id: userId, is_bot: false, first_name: 'Test User' },
      chat_instance: 'ci',
      data,
      message: {
        message_id: sourceMessageId,
        date: Math.floor(Date.now() / 1000),
        chat: { id: userId, type: 'private' },
        from: { id: userId, is_bot: false, first_name: 'Test User' },
        ...(sourceIsPhoto
          ? { photo: [{ file_id: 'f', file_unique_id: 'u', width: 1, height: 1 }] }
          : { text: 'source message' }),
      },
    },
  } as unknown as Update;
}

// ---------------------------------------------------------------------------
// BMP → RGBA so jsQR can decode the isolate-rendered QR
// ---------------------------------------------------------------------------

export function bmpToRgba(bytes: Uint8Array): {
  data: Uint8ClampedArray;
  width: number;
  height: number;
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint8(0) !== 0x42 || view.getUint8(1) !== 0x4d) {
    throw new Error('not a BMP');
  }
  const dataOffset = view.getUint32(10, true);
  const width = view.getInt32(18, true);
  const heightRaw = view.getInt32(22, true); // negative = top-down rows
  const height = Math.abs(heightRaw);
  const bpp = view.getUint16(28, true);
  if (bpp !== 24) throw new Error(`unsupported bpp: ${bpp}`);

  const paddedRow = Math.ceil((width * 3) / 4) * 4;
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    const srcRow = dataOffset + (heightRaw < 0 ? y * paddedRow : (height - 1 - y) * paddedRow);
    for (let x = 0; x < width; x++) {
      const i = srcRow + x * 3;
      const j = (y * width + x) * 4;
      data[j] = bytes[i + 2] ?? 0; // R
      data[j + 1] = bytes[i + 1] ?? 0; // G
      data[j + 2] = bytes[i] ?? 0; // B
      data[j + 3] = 255; // A
    }
  }
  return { data, width, height };
}

/** Insert a payback through the bounded write (the only one the app has); fails the test if refused. */
export async function insertPayback(
  repo: D1Repository,
  input: Parameters<D1Repository['createPaybackBounded']>[0]
) {
  const result = await repo.createPaybackBounded(input);
  if (!result.ok) throw new Error(`payback refused: ${result.reason}`);
  return result.payback;
}

/** Verify the rendered mask color near the center of the square QR above its text band. */
export function hasPayNowQrLogo(data: Uint8ClampedArray, width: number): boolean {
  const start = Math.floor(width * 0.38);
  const end = Math.ceil(width * 0.62);
  for (let y = start; y < end; y++) {
    for (let x = start; x < end; x++) {
      const offset = (y * width + x) * 4;
      if (data[offset] === 148 && data[offset + 1] === 28 && data[offset + 2] === 128) return true;
    }
  }
  return false;
}
