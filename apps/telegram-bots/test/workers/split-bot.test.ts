import { env, runInDurableObject } from 'cloudflare:test';
import type { Update } from 'grammy/types';
import jsQR from 'jsqr';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { D1UsageRepository } from '../../src/db/usage-repository';
import { ReceiptReaderError } from '../../src/receipt-reader';
import { handleSplitAppApi } from '../../src/split-app/api';
import { acceptUpdate, createSplitBot } from '../../src/split-bot';
import worker from '../../src/worker';
import type { ConversationDO } from '../../src/worker/conversation-do';
import { launchFields, signInitData } from '../helpers/sign-init-data';
import {
  applyTestSchema,
  bmpToRgba,
  callbackUpdate,
  editedTextUpdate,
  groupTextUpdate,
  hasPayNowQrLogo,
  photoUpdate,
  TEST_BOT_INFO,
  TelegramStub,
  textUpdate,
} from './harness';

const stub = new TelegramStub();
let memberCount: unknown = 7;
let uid = 8000;
let upd = 1;
beforeAll(async () => {
  await applyTestSchema(env.paynow_db);
});
beforeEach(() => {
  stub.reset();
  memberCount = 7;
});

function bot() {
  return createSplitBot(env, 'split-token', {
    botInfo: TEST_BOT_INFO,
    client: {
      fetch: async (url, init) =>
        String(url).endsWith('/getChatMemberCount')
          ? new Response(JSON.stringify({ ok: true, result: memberCount }))
          : stub.fetch(url, init),
    },
  });
}
type B = ReturnType<typeof bot>;

const say = (b: B, user: number, text: string) => b.handleUpdate(textUpdate(user, text, upd++));
// A tap lands on the latest message the bot sent, as it does for a user pressing a fresh button
const lastId = () => stub.lastMessageId();
const tap = (b: B, user: number, data: string) =>
  b.handleUpdate(callbackUpdate(user, data, lastId(), upd++));
const gsay = (b: B, chat: number, user: number, text: string, topic?: number) =>
  b.handleUpdate(groupTextUpdate(chat, user, text, topic, upd++));
function gtap(b: B, chat: number, user: number, data: string, topic?: number) {
  const u = callbackUpdate(user, data, lastId(), upd++) as unknown as {
    callback_query: { message: Record<string, unknown> };
  };
  u.callback_query.message.chat = { id: chat, type: 'group' };
  if (topic) u.callback_query.message.message_thread_id = topic;
  return b.handleUpdate(u as unknown as Update);
}

function peek(key: string) {
  const s = env.CHAT_SESSION.get(env.CHAT_SESSION.idFromName(key)) as unknown as ConversationDO;
  return s.fetch(new Request('http://localhost/peek')).then((r) => r.json()) as Promise<{
    flow: string;
    step: number;
  }>;
}
const buttons = () =>
  stub.sentMessages
    .at(-1)
    ?.replyMarkup?.inline_keyboard?.flat()
    .map((k) => k.callback_data);

function decode() {
  expect(stub.sentPhotos).toHaveLength(1);
  const photo = stub.sentPhotos[0]!;
  const { data, width, height } = bmpToRgba(photo.bytes);
  expect(hasPayNowQrLogo(data, width)).toBe(true);
  const result = jsQR(data, width, height);
  expect(result).not.toBeNull();
  return { payload: result!.data, caption: photo.caption };
}

describe('Split_PayNow_Bot in a private chat', () => {
  it('splits 187.40 by 4 into a fixed 46.85 QR with no payee number in the caption', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_even');
    await say(b, u, '91234567');
    expect(stub.lastText()).toContain('How much is the bill');
    await say(b, u, '187.40');
    expect(stub.lastText()).toContain('Add a short description'); // right after the total
    await say(b, u, 'Dinner');
    expect(stub.lastText()).toContain('How many people'); // no question about the split type
    expect(buttons()).toBeUndefined(); // no member-count button in a private chat
    await say(b, u, '4');

    expect(stub.sentPhotos).toHaveLength(0);
    const summary = stub.lastText();
    expect(summary).toContain('Payee: Mobile +6591234567');
    expect(summary).toContain('Each share: SGD 46.85');
    expect(summary).not.toContain('over');
    expect(buttons()).toEqual(['split_confirm', 'split_amend', 'split_cancel']);
    await tap(b, u, 'split_confirm');

    const { payload, caption } = decode();
    expect(payload).toContain('+6591234567');
    expect(payload).toContain('540546.85');
    expect(payload).toContain('03010'); // not editable
    expect(payload).toContain('Dinner');
    expect(caption).toContain('SGD 46.85 each (split 4 ways)');
    expect(caption).not.toContain('91234567');
    expect((await peek(`split-${u}`)).flow).toBe('idle');
  });

  it('rounds up and shows the over-collection; skip leaves the description out', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_even');
    await say(b, u, '201900000A');
    await say(b, u, '100');
    await tap(b, u, 'split_skip_description');
    await say(b, u, '3');
    expect(stub.lastText()).toContain('Each share: SGD 33.34');
    expect(stub.lastText()).toContain('SGD 0.02 over');
    expect(stub.lastText()).toContain('Description: none');
    await tap(b, u, 'split_confirm');
    expect(decode().payload).toContain('540533.34');
  });

  it('re-asks on bad input and a double Confirm sends one QR; Cancel sends none', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_even');
    await say(b, u, '12345');
    expect(stub.lastText()).toContain('not a valid payee');
    await say(b, u, '91234567');
    await say(b, u, 'abc');
    expect(stub.lastText()).toContain('positive amount');
    await say(b, u, '10');
    await say(b, u, 'x'.repeat(26));
    expect(stub.lastText()).toContain('25 characters');
    await tap(b, u, 'split_skip_description');
    for (const v of ['1', '101', 'x', '2.5']) {
      await say(b, u, v);
      expect(stub.lastText()).toContain('2 to 100');
    }
    await say(b, u, '2');
    await Promise.all([tap(b, u, 'split_confirm'), tap(b, u, 'split_confirm')]);
    expect(stub.sentPhotos).toHaveLength(1);

    await say(b, u, '/split_even');
    await say(b, u, '91234567');
    await say(b, u, '10');
    await tap(b, u, 'split_skip_description');
    await say(b, u, '2');
    stub.reset();
    await tap(b, u, 'split_cancel');
    expect(stub.sentPhotos).toHaveLength(0);
    expect(stub.lastText()).toContain('/split_even');
    expect((await peek(`split-${u}`)).flow).toBe('idle');
  });
});

describe('Split_PayNow_Bot in a group', () => {
  it('offers the member count minus the bot, uses it, hides the payee and deletes the message', async () => {
    const chat = -uid++;
    const owner = uid++;
    const b = bot();
    await gsay(b, chat, owner, '/split_even');
    await gsay(b, chat, owner, '91234567');
    const first = stub.sentMessages.at(-1)!;
    expect(first.text).toContain('How much is the bill');
    expect(first.replyMarkup).toMatchObject({ force_reply: true, selective: true });
    await gsay(b, chat, owner, '120');
    await gtap(b, chat, owner, 'split_skip_description');
    expect(buttons()).toEqual(['split_people:6']);
    await gtap(b, chat, owner, 'split_people:6');
    expect(stub.deletedMessages).toHaveLength(1);
    const summary = stub.lastText();
    expect(summary).toContain('…4567');
    expect(summary).not.toContain('91234567');
    expect(summary).toContain('Each share: SGD 20.00');
    await gtap(b, chat, owner, 'split_confirm');
    const { caption } = decode();
    expect(caption).not.toContain('91234567');
  });

  it('lets the owner type another number, and offers no button without a usable count', async () => {
    const chat = -uid++;
    const owner = uid++;
    const b = bot();
    memberCount = 'nope';
    await gsay(b, chat, owner, '/split_even');
    await gsay(b, chat, owner, '91234567');
    await gsay(b, chat, owner, '50');
    await gtap(b, chat, owner, 'split_skip_description');
    expect(buttons()).toBeUndefined();
    await gsay(b, chat, owner, '4');
    expect(stub.lastText()).toContain('Please check the split');

    memberCount = 2; // only the bot and one person: below 2 people
    const chat2 = -uid++;
    await gsay(b, chat2, owner, '/split_even');
    await gsay(b, chat2, owner, '91234567');
    await gsay(b, chat2, owner, '50');
    await gtap(b, chat2, owner, 'split_skip_description');
    expect(buttons()).toBeUndefined();
  });

  it('ignores other members, who cannot tap the owner’s buttons either', async () => {
    const chat = -uid++;
    const owner = uid++;
    const other = uid++;
    const b = bot();
    await gsay(b, chat, owner, '/split_even');
    await gsay(b, chat, owner, '91234567');
    stub.reset();
    await gsay(b, chat, other, '99');
    await gtap(b, chat, owner, 'split_skip_description');
    expect(stub.sentMessages).toHaveLength(0);
    await gsay(b, chat, owner, '60');
    await gtap(b, chat, owner, 'split_skip_description');
    await gsay(b, chat, owner, '3');
    stub.reset();
    await gtap(b, chat, other, 'split_confirm');
    expect(stub.callbackAnswers).toContain('This split is not yours.');
    expect(stub.sentPhotos).toHaveLength(0);
    expect((await peek(`split-${chat}`)).step).toBe(8);
    await gtap(b, chat, owner, 'split_confirm');
    expect(stub.sentPhotos).toHaveLength(1);
  });

  it('keeps going if the payee message cannot be deleted', async () => {
    const chat = -uid++;
    const owner = uid++;
    const b = createSplitBot(env, 'split-token', {
      botInfo: TEST_BOT_INFO,
      client: {
        fetch: async (url, init) =>
          String(url).endsWith('/deleteMessage')
            ? new Response(JSON.stringify({ ok: false, error_code: 400, description: 'no' }), {
                status: 400,
              })
            : String(url).endsWith('/getChatMemberCount')
              ? new Response(JSON.stringify({ ok: true, result: 5 }))
              : stub.fetch(url, init),
      },
    });
    await gsay(b, chat, owner, '/split_even');
    await gsay(b, chat, owner, '91234567');
    await gsay(b, chat, owner, '40');
    await gtap(b, chat, owner, 'split_skip_description');
    await gsay(b, chat, owner, '2');
    expect(stub.lastText()).toContain('Please check the split');
  });
});

describe('Split_PayNow_Bot a split that is no longer open', () => {
  const CLOSED = 'This split is no longer open';
  /** What the conversation looks like once the time ran out (the alarm deletes it). */
  const timeOut = (key: string) =>
    env.CHAT_SESSION.get(env.CHAT_SESSION.idFromName(key)).fetch(
      new Request('http://localhost/reset', { method: 'POST' })
    );
  /** The keyboard the bot last put on a message (the markup is a JSON string inside the body). */
  const lastKeyboard = () => {
    const body = stub.otherCalls.findLast((c) => c.method === 'editMessageReplyMarkup')?.body;
    const markup = body ? JSON.parse(body).reply_markup : undefined;
    return (typeof markup === 'string' ? JSON.parse(markup) : markup) as
      | { inline_keyboard: unknown[] }
      | undefined;
  };
  async function toSummary(b: B, u: number) {
    await say(b, u, '/split_even');
    await say(b, u, '91234567');
    await say(b, u, '100');
    await tap(b, u, 'split_skip_description');
    await say(b, u, '4');
    expect(buttons()).toEqual(['split_confirm', 'split_amend', 'split_cancel']);
  }

  it('tells whoever taps Confirm after the time ran out that no split is open, in a popup, and takes the buttons off', async () => {
    const u = uid++;
    const b = bot();
    await toSummary(b, u);
    await timeOut(`split-${u}`);
    await tap(b, u, 'split_confirm');
    const popup = stub.callbackAlerts.at(-1)!;
    expect(popup).toContain(CLOSED);
    expect(popup).toContain('timed out after 30 minutes');
    expect(popup).toContain('Send /split_even or /split_custom to start a new one');
    expect(stub.callbackAnswers.at(-1)).toBe(popup);
    expect(lastKeyboard()?.inline_keyboard.flat()).toEqual([]); // no buttons left
    expect(stub.sentPhotos).toHaveLength(0); // nothing was created
  });

  it('says the same after the split was confirmed or cancelled', async () => {
    const u = uid++;
    const b = bot();
    await toSummary(b, u);
    await tap(b, u, 'split_cancel');
    await tap(b, u, 'split_confirm'); // a client still showing the old buttons
    expect(stub.callbackAlerts.at(-1)).toContain(CLOSED);

    const v = uid++;
    await toSummary(b, v);
    await tap(b, v, 'split_confirm');
    expect(stub.sentPhotos).toHaveLength(1);
    await tap(b, v, 'split_confirm');
    expect(stub.callbackAlerts.at(-1)).toContain(CLOSED);
    expect(stub.sentPhotos).toHaveLength(1); // not a second QR
  });

  it('keeps the short notice, with no popup, when the split is still open at another step', async () => {
    const u = uid++;
    const b = bot();
    await toSummary(b, u);
    await tap(b, u, 'split_skip_description'); // a button of an earlier step
    expect(stub.callbackAnswers.at(-1)).toBe('That step is over.');
    expect(stub.callbackAlerts).toEqual([]);
    expect(buttons()).toEqual(['split_confirm', 'split_amend', 'split_cancel']); // still tappable
  });

  it('answers the voice button and an old menu button of a closed split with the popup too', async () => {
    const u = uid++;
    const b = bot();
    await toSummary(b, u);
    await timeOut(`split-${u}`);
    await tap(b, u, 'split_voice:use');
    expect(stub.callbackAlerts.at(-1)).toContain(CLOSED);
    stub.reset();
    await tap(b, u, 'split_who:1:mine');
    expect(stub.callbackAlerts.at(-1)).toContain(CLOSED);
  });

  it('replies once to a typed answer in a private chat when no split is open', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_even');
    await say(b, u, '91234567'); // now waiting for the total
    await timeOut(`split-${u}`);
    const sent = stub.sentMessages.length;
    await say(b, u, '100');
    expect(stub.sentMessages).toHaveLength(sent + 1);
    expect(stub.lastText()).toBe(
      'No split is open. Send /split_even or /split_custom to start one. (A split is forgotten after 30 minutes without an answer.)'
    );
    await say(b, u, '/help'); // a command is not answered by the hint
    expect(stub.lastText()).not.toContain('No split is open');
  });

  it('stays silent about chatter in a group with no split open', async () => {
    const chat = -uid++;
    const user = uid++;
    const b = bot();
    stub.reset();
    await gsay(b, chat, user, 'who is paying tonight?');
    expect(stub.sentMessages).toHaveLength(0);
  });

  it('still reads a typed answer as the answer while a split is open', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_even');
    await say(b, u, '91234567');
    await say(b, u, '100');
    expect(stub.lastText()).toContain('Add a short description');
    expect(stub.lastText()).not.toContain('No split is open');
  });

  it('keeps a split open for 30 minutes outside the claiming', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_even');
    await say(b, u, '91234567');
    expect(((await peek(`split-${u}`)) as unknown as { idleMs?: number }).idleMs).toBe(
      30 * 60 * 1000
    );
    const alarm = await runInDurableObject(
      env.CHAT_SESSION.get(env.CHAT_SESSION.idFromName(`split-${u}`)),
      async (_instance, state) => state.storage.getAlarm()
    );
    expect(alarm).toBeGreaterThan(Date.now() + 29 * 60 * 1000);
    expect(alarm).toBeLessThan(Date.now() + 31 * 60 * 1000);
  });
});

describe('Split_PayNow_Bot custom amounts', () => {
  const qrs = () =>
    stub.sentPhotos.map((photo) => {
      const { data, width, height } = bmpToRgba(photo.bytes);
      return { payload: jsQR(data, width, height)!.data, caption: photo.caption ?? '' };
    });
  async function toPayee(b: B, u: number, list: string, total = '100') {
    await say(b, u, '/split_custom');
    await say(b, u, '91234567');
    await say(b, u, total);
    await tap(b, u, 'split_skip_description');
    expect(stub.lastText()).toContain('one person per line');
    await say(b, u, list);
  }

  it('sends one QR per distinct amount, labelled with names', async () => {
    const u = uid++;
    const b = bot();
    await toPayee(b, u, 'Ann 40\nBob 25\nCy 25\nDee 10'); // exactly the bill: no leftover question
    const summary = stub.lastText();
    expect(summary).toContain('Ann: SGD 40.00');
    expect(summary).not.toContain('Leftover');
    await tap(b, u, 'split_confirm');
    const sent = qrs();
    expect(sent).toHaveLength(3);
    expect(sent[0]!.payload).toContain('540540.00');
    expect(sent[0]!.caption).toContain('Ann');
    expect(sent[1]!.payload).toContain('540525.00');
    expect(sent[1]!.caption).toContain('Bob, Cy');
    expect(sent[1]!.caption).not.toContain('91234567');
    expect((await peek(`split-${u}`)).flow).toBe('idle');
  });

  it('leaves the leftover out when asked: the organiser covers it', async () => {
    const u = uid++;
    const b = bot();
    await toPayee(b, u, 'Ann 40\nBob 40');
    expect(stub.lastText()).toContain('leaves SGD 20.00');
    await tap(b, u, 'split_leftover:omit');
    expect(stub.lastText()).toContain('Leftover SGD 20.00 left out: your own share (you get a QR)');
    await tap(b, u, 'split_confirm');
    // Ann and Bob share one QR; the organiser's own 20.00 is a QR of its own, with their name
    expect(qrs()).toHaveLength(2);
    expect(qrs()[0]!.payload).toContain('540540.00');
    expect(qrs()[0]!.caption).toContain('Ann, Bob');
    expect(qrs()[1]!.payload).toContain('540520.00');
    expect(qrs()[1]!.caption).toContain('Test User');
  });

  it('splits the leftover evenly with rounding, and skips the question on an exact sum', async () => {
    const u = uid++;
    const b = bot();
    await toPayee(b, u, 'Ann 30\nBob 30\nCy 30'); // leftover 10.00 over 3 people
    await tap(b, u, 'split_leftover:even');
    expect(stub.lastText()).toContain('split evenly (SGD 3.34 each)');
    expect(stub.lastText()).toContain('SGD 0.02 over');
    await tap(b, u, 'split_confirm');
    expect(qrs()).toHaveLength(1);
    expect(qrs()[0]!.payload).toContain('540533.34');

    stub.reset();
    const v = uid++;
    await toPayee(b, v, 'Ann 60\nBob 40');
    expect(stub.lastText()).toContain('Please check the split'); // no leftover question
  });

  it('rejects an over-sum, bad lines and repeated names, asking for the whole list again', async () => {
    const u = uid++;
    const b = bot();
    await toPayee(b, u, 'Ann 70\nBob 40');
    expect(stub.lastText()).toContain('SGD 10.00 over the bill');
    await say(b, u, 'Ann 10\nBob');
    expect(stub.lastText()).toContain('"Bob" needs a name');
    await say(b, u, 'Ann 10\nann 20');
    expect(stub.lastText()).toContain('listed twice');
    expect((await peek(`split-${u}`)).step).toBe(4);
  });

  it('asks the payee first and then the total, in every command', async () => {
    const b = bot();
    const first = async (command: string) => {
      const u = uid++;
      await say(b, u, command);
      expect(stub.lastText()).toContain('Who should be paid');
      await say(b, u, '91234567');
      expect(stub.lastText()).toContain('How much is the bill'); // no "is this payee you?" any more
      expect(stub.sentMessages.some((m) => m.text.includes('Is this payee you?'))).toBe(false);
      return u;
    };
    await first('/split_even');
    await first('/split_custom');
  });

  it('accepts an edited payee while the total is awaited and keeps waiting for the total', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_even');
    const payeeId = upd;
    await say(b, u, '91234567');
    expect(stub.lastText()).toContain('How much is the bill');
    await b.handleUpdate(editedTextUpdate(u, u, payeeId, '98765432', upd++));
    expect(stub.lastText()).toBe('Updated.');
    expect((await peek(`split-${u}`)).step).toBe(1); // still the total
  });

  it('/split_custom skips the mode question, in a private chat and in a group', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_custom');
    await say(b, u, '91234567');
    await say(b, u, 'abc');
    expect(stub.lastText()).toContain('positive amount');
    await say(b, u, '100');
    expect(stub.lastText()).toContain('Add a short description');
    await tap(b, u, 'split_skip_description');
    expect(stub.lastText()).toContain('one person per line');
    expect(buttons()).toBeUndefined();

    // restarting discards the earlier answers
    await say(b, u, '/split_custom');
    await say(b, u, '91234567');
    expect(stub.lastText()).toContain('How much is the bill');
    expect((await peek(`split-${u}`)).step).toBe(1);

    const chat = -uid++;
    const owner = uid++;
    const other = uid++;
    await gsay(b, chat, owner, '/split_custom');
    await gsay(b, chat, owner, '91234567');
    expect(stub.sentMessages.at(-1)!.replyMarkup).toMatchObject({ force_reply: true });
    await gsay(b, chat, owner, '60');
    await gtap(b, chat, owner, 'split_skip_description');
    expect(stub.lastText()).toContain('one person per line');
    stub.reset();
    await gsay(b, chat, other, 'Eve 60');
    expect(stub.sentMessages).toHaveLength(0);
    await gsay(b, chat, owner, 'Ann 30\nBob 30');
    expect(stub.lastText()).toContain('Please check the split');
  });

  it('sends each QR as a small PNG', async () => {
    const u = uid++;
    const b = bot();
    await toPayee(b, u, 'Ann 60\nBob 40');
    await tap(b, u, 'split_confirm');
    expect(stub.sentPhotos.map((p) => p.filename)).toEqual(['paynow-qr.png', 'paynow-qr.png']);
  });

  it('stops starting QR sends after 20 seconds and names the ones not sent', async () => {
    const u = uid++;
    let offset = 0;
    const realNow = Date.now.bind(Date);
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
    const b = createSplitBot(env, 'split-token', {
      botInfo: TEST_BOT_INFO,
      client: {
        fetch: async (url, init) => {
          const res = await stub.fetch(url, init);
          if (String(url).endsWith('/sendPhoto')) offset += 21_000; // a very slow upload
          return res;
        },
      },
    });
    try {
      await toPayee(b, u, 'Ann 50\nBob 30\nCy 20');
      stub.reset();
      await tap(b, u, 'split_confirm');
    } finally {
      clock.mockRestore();
    }
    expect(stub.sentPhotos).toHaveLength(1);
    expect(stub.lastText()).toContain('Sent 1 of 3 QRs; the other 2 could not be sent');
    expect(stub.lastText()).toContain('SGD 30.00 Bob');
    expect(stub.lastText()).toContain('SGD 20.00 Cy');
    expect(stub.lastText()).not.toContain('91234567');
  });

  it('stops and reports counts when a send fails part way', async () => {
    const u = uid++;
    let photos = 0;
    const b = createSplitBot(env, 'split-token', {
      botInfo: TEST_BOT_INFO,
      client: {
        fetch: async (url, init) =>
          String(url).endsWith('/sendPhoto') && ++photos === 2
            ? new Response(
                JSON.stringify({ ok: false, error_code: 429, description: 'slow down' }),
                {
                  status: 429,
                }
              )
            : stub.fetch(url, init),
      },
    });
    await toPayee(b, u, 'Ann 40\nBob 30\nCy 30');
    stub.reset();
    await tap(b, u, 'split_confirm');
    expect(stub.sentPhotos).toHaveLength(1);
    expect(stub.lastText()).toContain('Sent 1 of 2 QRs');
    expect(stub.lastText()).not.toContain('91234567');
  });
});

describe('Split_PayNow_Bot amend and edited messages', () => {
  const sayId = async (b: B, user: number, text: string) => {
    const id = upd++;
    await b.handleUpdate(textUpdate(user, text, id));
    return id;
  };
  const edit = (b: B, chat: number, user: number, id: number, text: string) =>
    b.handleUpdate(editedTextUpdate(chat, user, id, text, upd++));
  const tapOn = (b: B, user: number, data: string, messageId: number) =>
    b.handleUpdate(callbackUpdate(user, data, messageId, upd++));
  const summaryText = () => stub.sentMessages.findLast((m) => m.text.startsWith('Please check'))!;
  const qrAmount = () => {
    const { data, width, height } = bmpToRgba(stub.sentPhotos[0]!.bytes);
    return jsQR(data, width, height)!.data;
  };

  /** Equal split of `total` between 2 people, payee 91234567, description skipped: at the summary. */
  async function toSummary(b: B, u: number, total = '100') {
    await say(b, u, '/split_even');
    await say(b, u, '91234567');
    const totalId = await sayId(b, u, total);
    await tap(b, u, 'split_skip_description');
    await say(b, u, '2');
    return { totalId };
  }

  it('Amend total: one live summary, the old Confirm is stale, the new one sends the new amount', async () => {
    const u = uid++;
    const b = bot();
    await toSummary(b, u);
    const oldSummary = summaryText();
    expect(oldSummary.text).toContain('Each share: SGD 50.00');
    const oldId = oldSummary.messageId!;
    await tap(b, u, 'split_amend');
    expect((await peek(`split-${u}`)).step).toBe(9);
    await tap(b, u, 'split_pick:total');
    expect(stub.lastText()).toContain('How much is the bill');
    expect(buttons()).toEqual(['split_keep']);
    stub.otherCalls = [];
    await say(b, u, '120');
    expect(summaryText().text).toContain('Each share: SGD 60.00');
    // the earlier summary lost its buttons
    expect(stub.otherCalls.some((c) => c.method === 'editMessageReplyMarkup')).toBe(true);
    // its Confirm is dead
    stub.callbackAnswers = [];
    await tapOn(b, u, 'split_confirm', oldId);
    expect(stub.callbackAnswers).toContain('That step is over.');
    expect(stub.sentPhotos).toHaveLength(0);
    await tap(b, u, 'split_confirm');
    expect(qrAmount()).toContain('540560.00');
  });

  it('Keep as is and Back both return to the summary unchanged', async () => {
    const u = uid++;
    const b = bot();
    await toSummary(b, u);
    await tap(b, u, 'split_amend');
    await tap(b, u, 'split_pick:payee');
    expect(stub.lastText()).toContain('Who should be paid');
    await tap(b, u, 'split_keep');
    expect(stub.lastText()).toContain('Payee: Mobile +6591234567');
    expect(buttons()).toEqual(['split_confirm', 'split_amend', 'split_cancel']);

    await tap(b, u, 'split_amend');
    await tap(b, u, 'split_back');
    expect((await peek(`split-${u}`)).step).toBe(8);
    await tap(b, u, 'split_confirm');
    expect(stub.sentPhotos).toHaveLength(1);
  });

  it('Amend payee and description', async () => {
    const u = uid++;
    const b = bot();
    await toSummary(b, u);
    await tap(b, u, 'split_amend');
    await tap(b, u, 'split_pick:payee');
    await say(b, u, '98765432');
    expect(stub.lastText()).toContain('+6598765432');
    await tap(b, u, 'split_amend');
    await tap(b, u, 'split_pick:description');
    await say(b, u, 'Lunch');
    expect(stub.lastText()).toContain('Description: Lunch');
  });

  it('Amend → Split keeps the kind of split: an even split asks for the people again', async () => {
    const u = uid++;
    const b = bot();
    await toSummary(b, u);
    await tap(b, u, 'split_amend');
    await tap(b, u, 'split_pick:split');
    expect(stub.lastText()).toContain('How many people');
    expect(buttons()).toEqual(['split_keep']); // no switch to custom amounts
    await say(b, u, '5');
    expect(stub.lastText()).toContain('between 5 people');
  });

  it('Amend → Split on a custom split asks about the leftover of the new list again', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_custom');
    await say(b, u, '91234567');
    await say(b, u, '100');
    await tap(b, u, 'split_skip_description');
    await say(b, u, 'Ann 30\nBob 30');
    await tap(b, u, 'split_leftover:even');
    await tap(b, u, 'split_amend');
    await tap(b, u, 'split_pick:split');
    await say(b, u, 'Ann 20\nBob 20');
    expect(buttons()).toContain('split_leftover:even'); // asked again, not reused
  });

  it('Amend → Split on a custom split asks for the list again', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_custom');
    await say(b, u, '91234567');
    await say(b, u, '100');
    await tap(b, u, 'split_skip_description');
    await say(b, u, 'Ann 60\nBob 40');
    await tap(b, u, 'split_amend');
    await tap(b, u, 'split_pick:split');
    expect(stub.lastText()).toContain('one person per line');
    await say(b, u, 'Ann 50\nBob 50');
    expect(stub.lastText()).toContain('Ann: SGD 50.00');
  });

  it('a total that breaks the list asks for the list again; a gap asks about the leftover; a stored choice is kept', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_custom');
    await say(b, u, '91234567');
    await say(b, u, '100');
    await tap(b, u, 'split_skip_description');
    await say(b, u, 'Ann 60\nBob 40');
    await tap(b, u, 'split_amend');
    await tap(b, u, 'split_pick:total');
    await say(b, u, '80');
    expect(stub.lastText()).toContain('SGD 20.00 over the bill of SGD 80.00');
    await say(b, u, 'Ann 50\nBob 30');
    expect(stub.lastText()).toContain('Ann: SGD 50.00');

    await tap(b, u, 'split_amend');
    await tap(b, u, 'split_pick:total');
    await say(b, u, '100'); // list adds up to 80: a gap of 20, no choice yet
    expect(stub.lastText()).toContain('leaves SGD 20.00');
    await tap(b, u, 'split_leftover:even');
    expect(stub.lastText()).toContain('split evenly (SGD 10.00 each)');

    await tap(b, u, 'split_amend');
    await tap(b, u, 'split_pick:total');
    await say(b, u, '120'); // gap 40, the earlier choice (even) is kept
    expect(stub.lastText()).toContain('split evenly (SGD 20.00 each)');
  });

  it('editing the total at the summary gives a new summary', async () => {
    const u = uid++;
    const b = bot();
    const { totalId } = await toSummary(b, u);
    await edit(b, u, u, totalId, '150');
    expect(summaryText().text).toContain('Each share: SGD 75.00');
    await tap(b, u, 'split_confirm');
    expect(qrAmount()).toContain('540575.00');
  });

  it('editing an earlier answer while a later question is open says Updated and does not repeat it', async () => {
    const u = uid++;
    const b = bot();
    await say(b, u, '/split_even');
    await say(b, u, '91234567');
    const totalId = await sayId(b, u, '100');
    expect(stub.lastText()).toContain('Add a short description');
    const before = stub.sentMessages.length;
    await edit(b, u, u, totalId, '200');
    expect(stub.sentMessages.length).toBe(before + 1);
    expect(stub.lastText()).toBe('Updated.');
    await tap(b, u, 'split_skip_description');
    await say(b, u, '2');
    expect(stub.lastText()).toContain('Each share: SGD 100.00');
  });

  it('refuses an invalid edit and keeps the earlier answer; ignores unrecorded and late edits', async () => {
    const u = uid++;
    const b = bot();
    const { totalId } = await toSummary(b, u);
    await edit(b, u, u, totalId, 'abc');
    expect(stub.lastText()).toContain('That edit was not used');
    expect((await peek(`split-${u}`)).step).toBe(8);
    stub.reset();
    await edit(b, u, u, 987654, '5'); // not an answer of this split
    expect(stub.sentMessages).toHaveLength(0);
    await tapOn(b, u, 'split_confirm', stub.lastMessageId() - 1); // the summary, before the refusal note
    expect(stub.sentPhotos).toHaveLength(1);
    stub.reset();
    await edit(b, u, u, totalId, '999'); // after the QR
    expect(stub.sentMessages).toHaveLength(0);
  });

  it('in a group: Amend works, edits by others are ignored, an edited payee message is deleted', async () => {
    const chat = -uid++;
    const owner = uid++;
    const other = uid++;
    const b = bot();
    await gsay(b, chat, owner, '/split_even');
    const payeeId = upd;
    await gsay(b, chat, owner, '91234567');
    const totalId = upd;
    await gsay(b, chat, owner, '60');
    await gtap(b, chat, owner, 'split_skip_description');
    await gsay(b, chat, owner, '3');
    expect(summaryText().text).toContain('…4567');

    stub.reset();
    await edit(b, chat, other, totalId, '90'); // someone else's edit
    expect(stub.sentMessages).toHaveLength(0);

    await edit(b, chat, owner, payeeId, '98765432'); // may still be in the chat if it could not be deleted
    expect(stub.deletedMessages).toHaveLength(1);
    expect(summaryText().text).toContain('…5432');

    await gtap(b, chat, owner, 'split_amend');
    await gtap(b, chat, owner, 'split_pick:total');
    await gsay(b, chat, owner, '90');
    expect(summaryText().text).toContain('Each share: SGD 30.00');
  });
});

describe('Split_PayNow_Bot mentions', () => {
  const asUser = (update: Update, username: string) => {
    (update as unknown as { message: { from: Record<string, unknown> } }).message.from.username =
      username;
    return update;
  };
  /** A person messaging the bot privately with a Telegram username. */
  const privately = (b: B, id: number, username: string, text: string) =>
    b.handleUpdate(asUser(textUpdate(id, text, upd++), username));
  /** Run a confirmed custom split of `list` (total `total`) from a fresh organiser. */
  async function confirmSplit(b: B, organiser: number, total: string, list: string, desc?: string) {
    await say(b, organiser, '/split_custom');
    await say(b, organiser, '91234567');
    await say(b, organiser, total);
    if (desc) await say(b, organiser, desc);
    else await tap(b, organiser, 'split_skip_description');
    await say(b, organiser, list);
    await tap(b, organiser, 'split_confirm');
  }
  const chatQrs = () => stub.sentPhotos.map((p) => ({ to: p.chatId, caption: p.caption ?? '' }));

  it('posts the QR of every mentioned person in the chat, with their name, and sends no direct message', async () => {
    const b = bot();
    const [ann, bob, org] = [uid++, uid++, uid++];
    await privately(b, ann, `ann_${ann}`, '/start'); // known to the bot: it still does not matter
    stub.reset();
    await say(b, org, '/split_custom');
    await say(b, org, '91234567');
    await say(b, org, '65');
    await tap(b, org, 'split_skip_description');
    await say(b, org, `@ann_${ann} 40\n@Bob_${bob} 25`);
    expect(stub.lastText()).toContain(`@ann_${ann}: SGD 40.00`);
    await tap(b, org, 'split_confirm');

    const sent = chatQrs();
    expect(sent.map((q) => q.to)).toEqual([String(org), String(org)]); // all in the chat
    expect(sent[0]!.caption).toContain(`@ann_${ann}`);
    expect(sent[1]!.caption).toContain(`@Bob_${bob}`);
    expect(sent.some((q) => q.caption.includes('91234567'))).toBe(false);
    expect(stub.sentMessages.some((m) => m.text.includes('direct message'))).toBe(false);
    expect((await peek(`split-${org}`)).flow).toBe('idle');
  });

  it('a mixed list: the mentioned person and the plain name both get a chat QR', async () => {
    const b = bot();
    const [ann, org] = [uid++, uid++];
    stub.reset();
    await confirmSplit(b, org, '65', `@ann_${ann} 40\nCy 25`);
    const sent = chatQrs();
    expect(sent).toHaveLength(2);
    expect(sent.every((q) => q.to === String(org))).toBe(true);
    expect(sent.map((q) => q.caption).join('\n')).toContain('Cy');
  });

  it('a text mention is just a name: the QR is posted in the chat', async () => {
    const b = bot();
    const [target, org] = [uid++, uid++];
    await say(b, org, '/split_custom');
    await say(b, org, '91234567');
    await say(b, org, '40');
    await tap(b, org, 'split_skip_description');
    const update = textUpdate(org, 'Ann Lee 40', upd++);
    (update as unknown as { message: Record<string, unknown> }).message.entities = [
      {
        type: 'text_mention',
        offset: 0,
        length: 7,
        user: { id: target, is_bot: false, first_name: 'Ann' },
      },
    ];
    await b.handleUpdate(update);
    expect(stub.lastText()).toContain('Ann Lee: SGD 40.00');
    await tap(b, org, 'split_confirm');
    expect(chatQrs().map((q) => q.to)).toEqual([String(org)]);
    expect(chatQrs()[0]!.caption).toContain('Ann Lee');
  });

  it('the summary counts the organiser when an amount is shown for them', async () => {
    const run = async (list: string, leftover?: 'omit' | 'even') => {
      const b = bot();
      const u = uid++;
      await say(b, u, '/split_custom');
      await say(b, u, '91234567');
      await say(b, u, '100');
      await tap(b, u, 'split_skip_description');
      await say(b, u, list);
      if (leftover) await tap(b, u, `split_leftover:${leftover}`);
      return stub.lastText();
    };
    expect(await run('Ann 60\nBob 40')).toContain('shared by 2 people');
    expect(await run('Ann 40\nBob 30', 'omit')).toContain('shared by 3 people');
    expect(await run('Ann 40\nBob 30', 'even')).toContain('shared by 2 people');
  });
});

describe('Split_PayNow_Bot /start and /forget', () => {
  it('/start in a private chat shows the three commands and starts nothing', async () => {
    const b = bot();
    const u = uid++;
    await b.handleUpdate(
      (() => {
        const x = textUpdate(u, '/start', upd++) as unknown as {
          message: { from: Record<string, unknown> };
        };
        x.message.from.username = `person_${u}`;
        return x as unknown as Update;
      })()
    );
    const help = stub.lastText();
    for (const c of ['/split_even', '/split_custom', '/split_receipt']) expect(help).toContain(c);
    expect(help).not.toMatch(/\/split(?![_a-z])/);
    expect((await peek(`split-${u}`)).flow).not.toBe('split');
  });

  it('/start in a group says nothing', async () => {
    const b = bot();
    const chat = -uid++;
    const before = stub.sentMessages.length;
    await gsay(b, chat, uid++, '/start');
    expect(stub.sentMessages.length).toBe(before);
  });

  it('/split is no longer a command: no reply and no split', async () => {
    const b = bot();
    const u = uid++;
    const before = stub.sentMessages.length;
    await say(b, u, '/split');
    expect(stub.sentMessages.length).toBe(before);
    expect((await peek(`split-${u}`)).flow).not.toBe('split');
  });

  it('an old Equally / Custom amounts button starts nothing', async () => {
    const b = bot();
    const u = uid++;
    await say(b, u, '/split_even');
    await say(b, u, '91234567');
    await tap(b, u, 'split_mode:custom');
    expect((await peek(`split-${u}`)).context.mode).toBe('equal');
    expect(stub.sentPhotos).toHaveLength(0);
  });

  it('/forget is no longer a command: the bot does not answer it', async () => {
    const b = bot();
    stub.reset();
    await say(b, uid++, '/forget');
    expect(stub.sentMessages).toHaveLength(0);
  });
});

describe('Split_PayNow_Bot receipt scan', () => {
  // 30 + 10 + 20 = 60.00 of items on a 72.00 receipt: 12.00 of service charge and GST
  const RECEIPT = {
    merchant: 'Ah Seng Cafe',
    items: [
      { name: 'Chilli crab', price: 30 },
      { name: 'Rice', price: 10 },
      { name: 'Beer', price: 20 },
    ],
    serviceCharge: 6,
    gst: 6,
    total: 72,
  };
  let scanned: unknown = RECEIPT;
  const asked: string[] = [];
  const reader = {
    async read(image: Uint8Array) {
      asked.push(`${image.length} bytes`);
      if (scanned instanceof Error) throw scanned;
      return scanned;
    },
  };
  const download = async () => new Uint8Array([1, 2, 3]);
  const receiptBot = (withReader = true) =>
    createSplitBot(
      { ...env, AI: undefined } as never,
      'split-token',
      {
        botInfo: TEST_BOT_INFO,
        client: {
          fetch: async (url, init) =>
            String(url).endsWith('/getChatMemberCount')
              ? new Response(JSON.stringify({ ok: true, result: 7 }))
              : stub.fetch(url, init),
        },
      },
      withReader ? { reader, download } : { download }
    );
  const photo = (b: B, user: number) => b.handleUpdate(photoUpdate(user, user, 'file-1', upd++));
  const sayId = async (b: B, user: number, text: string) => {
    const id = upd++;
    await b.handleUpdate(textUpdate(user, text, id));
    return id;
  };
  const qrs = () =>
    stub.sentPhotos.map((p) => {
      const { data, width, height } = bmpToRgba(p.bytes);
      return { to: p.chatId, payload: jsQR(data, width, height)!.data, caption: p.caption };
    });
  beforeEach(() => {
    scanned = RECEIPT;
    asked.length = 0;
  });

  async function toSummary(b: B, org: number, assignment: string) {
    await say(b, org, '/split_receipt');
    await say(b, org, '91234567');
    await photo(b, org);
    await tap(b, org, 'split_scan:use');
    await tap(b, org, 'split_skip_description');
    await say(b, org, assignment);
  }

  it('rounds every share up to the cent and shows what it was rounded up from', async () => {
    // Huevos: 17.00 + 21.00 + 19.00 = 57.00, service charge 5.70, GST 5.64, total 68.34
    scanned = {
      merchant: 'Huevos',
      items: [
        { name: 'Chipotle Chicken Tacos', price: 17 },
        { name: 'Birria Beef Tacos', price: 21 },
        { name: 'Baja Fish Tacos', price: 19 },
      ],
      serviceCharge: 5.7,
      gst: 5.64,
      total: 68.34,
    };
    const org = uid++;
    await toSummary(receiptBot(), org, '1,3 Dylan, Ash, me\n2 Dylan, me');
    const text = stub.lastText();
    expect(text).toContain('Bill: SGD 68.34 shared by 3 people');
    expect(text).toContain('Dylan: SGD 26.98 (rounded up from SGD 26.976)');
    expect(text).toContain('Ash: SGD 14.39 (rounded up from SGD 14.387)');
    expect(text).toContain('Your own share: SGD 26.98 (rounded up from SGD 26.976)');
    expect(text).toContain('Amounts add up to SGD 68.35, SGD 0.01 over, from rounding up');
  });

  it('posts QRs for the rounded-up amounts in the chat, the organiser own share merged in', async () => {
    scanned = {
      items: [
        { name: 'Chipotle Chicken Tacos', price: 17 },
        { name: 'Birria Beef Tacos', price: 21 },
        { name: 'Baja Fish Tacos', price: 19 },
      ],
      serviceCharge: 5.7,
      gst: 5.64,
      total: 68.34,
    };
    const org = uid++;
    const b = receiptBot();
    await say(b, org, '/split_receipt');
    await say(b, org, '91234567');
    await photo(b, org);
    await tap(b, org, 'split_scan:use');
    await tap(b, org, 'split_skip_description');
    await say(b, org, '1,3 Dylan, Ash, me\n2 Dylan, me');
    expect(stub.lastText()).toContain(
      'Your own share: SGD 26.98 (rounded up from SGD 26.976) (you get a QR)'
    );
    await tap(b, org, 'split_confirm');
    const sent = qrs();
    expect(sent.every((q) => q.to === String(org))).toBe(true); // all in the chat
    const amounts = sent.map((q) => /54\d\d(\d+\.\d\d)/.exec(q.payload)?.[1]);
    expect([...amounts].sort()).toEqual(['14.39', '26.98']); // Dylan and the organiser owe the same
    expect(sent.find((q) => q.payload.includes('540526.98'))!.caption).toContain(
      'Dylan, Test User'
    );
  });

  it('a typed description wins over the receipt default; a long merchant is cut; no merchant, no default', async () => {
    const run = async (receipt: unknown, answer: string | null) => {
      scanned = receipt;
      const org = uid++;
      const b = receiptBot();
      await say(b, org, '/split_receipt');
      await say(b, org, '91234567');
      await photo(b, org);
      await tap(b, org, 'split_scan:use');
      const prompt = stub.lastText();
      if (answer) await say(b, org, answer);
      else await tap(b, org, 'split_skip_description');
      await say(b, org, '1 Ann\n2 Bob\n3 me');
      return { prompt, summary: stub.lastText() };
    };
    const items = {
      items: [
        { name: 'Crab', price: 30 },
        { name: 'Rice', price: 10 },
        { name: 'Beer', price: 20 },
      ],
      serviceCharge: 12,
      total: 72,
    };
    expect((await run({ ...items, merchant: 'Huevos' }, 'Late lunch')).summary).toContain(
      'Description: Late lunch'
    );
    const long = await run({ ...items, merchant: 'Huevos @ North Bridge Road Singapore' }, null);
    const description = /Description: (.*)$/m.exec(long.summary)![1]!;
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(25);
    expect('Huevos @ North Bridge Road Singapore').toContain(description.replace(/…$/, ''));
    const none = await run(items, null);
    expect(none.prompt).not.toContain('to use');
    expect(none.summary).toContain('Description: none');
  });

  it('reads the receipt, shares GST and service charge pro rata, and posts every QR in the chat', async () => {
    const [ann, org] = [uid++, uid++];
    const b = receiptBot();
    stub.reset();
    await say(b, org, '/split_receipt');
    await say(b, org, '91234567');
    expect(stub.lastText()).toContain('Send a photo of the receipt');
    await photo(b, org);
    expect(asked).toEqual(['3 bytes']);
    const review = stub.lastText();
    expect(review).toContain('Ah Seng Cafe');
    expect(review).toContain('1. Chilli crab: SGD 30.00');
    expect(review).toContain('Total: SGD 72.00');
    expect(buttons()).toEqual([
      'split_scan:edit',
      'split_scan:use',
      'split_scan:again',
      'split_scan:manual',
    ]);
    const reviewId = lastId();
    await tap(b, org, 'split_scan:use');
    expect(stub.lastText()).toContain('Add a short description');
    expect(stub.lastText()).toContain('or tap Skip to use "Ah Seng Cafe"'); // the receipt's merchant
    await tap(b, org, 'split_skip_description');
    expect(stub.deletedMessages.map((d) => d.messageId)).toContain(reviewId);
    expect(stub.lastText()).toContain('Who had what?');
    expect(stub.lastText()).toContain('your share gets a QR too');
    // the list is its own bubble, just before the question
    expect(stub.sentMessages.at(-2)!.text).toBe(
      '1. Chilli crab SGD 30.00\n2. Rice SGD 10.00\n3. Beer SGD 20.00'
    );
    await say(b, org, `1 @ann_${ann}\n2 Bob\n3 me`);
    const summary = stub.lastText();
    expect(summary).toContain('Description: Ah Seng Cafe');
    expect(summary).toContain(`@ann_${ann}: SGD 36.00`);
    expect(summary).toContain('Bob: SGD 12.00');
    expect(summary).toContain('Your own share: SGD 24.00');
    await tap(b, org, 'split_confirm');
    const sent = qrs();
    expect(sent.every((q) => q.to === String(org))).toBe(true); // nothing by direct message
    expect(sent.find((q) => q.caption.includes(`@ann_${ann}`))!.payload).toContain('540536.00');
    expect(sent.find((q) => q.caption.includes('Bob'))!.payload).toContain('540512.00');
    expect(sent.find((q) => q.caption.includes('Test User'))!.payload).toContain('540524.00');
    expect(sent.every((q) => q.payload.includes('Ah Seng Cafe'))).toBe(true); // the default description
    expect(sent.every((q) => !q.caption.includes('91234567'))).toBe(true);
  });

  it('assigns a receipt from a pasted list with names above the items', async () => {
    const org = uid++;
    const ann = uid++;
    const b = receiptBot();
    await b.handleUpdate(
      (() => {
        const u = textUpdate(ann, '/start', upd++);
        (u as unknown as { message: { from: Record<string, unknown> } }).message.from.username =
          `ann_${ann}`;
        return u;
      })()
    );
    stub.reset();
    await say(b, org, '/split_receipt');
    await say(b, org, '91234567');
    await photo(b, org);
    await tap(b, org, 'split_scan:use');
    await tap(b, org, 'split_skip_description');
    expect(stub.lastText()).toContain('put a name above each group');
    expect(stub.lastText()).toContain('\n\nAll\n2. …');
    expect(stub.lastText()).toContain('colon after a name is optional');
    await say(b, org, `@ann_${ann}\n1. Chilli crab SGD 30.00\n\nBob\n2. whatever\n\nme\n3. Beer`);
    const summary = stub.lastText();
    expect(summary).toContain(`@ann_${ann}: SGD 36.00`);
    expect(summary).toContain('Bob: SGD 12.00');
    expect(summary).toContain('Your own share: SGD 24.00');
  });

  it('shows the review as one-button rows and removes the reading notice after a good scan only', async () => {
    const org = uid++;
    const b = receiptBot();
    await say(b, org, '/split_receipt');
    await say(b, org, '91234567');
    await photo(b, org);
    const rows = (stub.sentMessages.at(-1)!.replyMarkup as { inline_keyboard: unknown[][] })
      .inline_keyboard;
    expect(rows.map((r) => r.length)).toEqual([1, 1, 1, 1]);
    const notice = stub.sentMessages.at(-2)!;
    expect(notice.text).toContain('Reading your receipt');
    expect(stub.deletedMessages.map((d) => d.messageId)).toContain(notice.messageId);

    // a failed read keeps the notice
    stub.deletedMessages = [];
    scanned = new ReceiptReaderError('model', 'model down');
    await tap(b, org, 'split_scan:again');
    await photo(b, org);
    expect(stub.lastText()).toContain('receipt reader failed (model)');
    expect(stub.deletedMessages).toEqual([]);
  });

  it('Scan again keeps the review', async () => {
    const org = uid++;
    const b = receiptBot();
    await say(b, org, '/split_receipt');
    await say(b, org, '91234567');
    await photo(b, org);
    const reviewId = lastId();
    await tap(b, org, 'split_scan:again');
    expect(stub.deletedMessages.map((d) => d.messageId)).not.toContain(reviewId);
    await photo(b, org);
    await tap(b, org, 'split_scan:use');
    await tap(b, org, 'split_skip_description');
    await say(b, org, '1 Ann\n2 Bob\n3 me');
    expect(stub.lastText()).toContain('Please check the split');
  });

  it('/split_receipt asks the payee before the photo, and nothing else', async () => {
    const org = uid++;
    const b = receiptBot();
    await say(b, org, '/split_receipt');
    expect(stub.lastText()).toContain('Who should be paid');
    await say(b, org, '91234567');
    expect(stub.lastText()).toContain('Send a photo of the receipt');
    expect(stub.sentMessages.some((m) => m.text.includes('Is this payee you?'))).toBe(false);
    await photo(b, org);
    expect(stub.lastText()).toContain('I read this receipt');
  });

  it('reads a photo sent at the total prompt, and Type the total instead goes back to a normal split', async () => {
    const org = uid++;
    const b = receiptBot();
    await say(b, org, '/split_even');
    await say(b, org, '91234567');
    await photo(b, org);
    expect(stub.lastText()).toContain('I read this receipt');
    await tap(b, org, 'split_scan:manual');
    expect(stub.lastText()).toContain('How much is the bill');
    await say(b, org, '100');
    expect(stub.lastText()).toContain('Add a short description');
    expect(stub.lastText()).not.toContain('to use'); // a typed total has no receipt to take a default from
    await tap(b, org, 'split_skip_description');
    expect(stub.lastText()).toContain('Send who owes what'); // the typed total continues as a custom split
  });

  it('warns when the items exceed the total, and says so when a photo cannot be read', async () => {
    const org = uid++;
    const b = receiptBot();
    scanned = { items: [{ name: 'Crab', price: 50 }], total: 40 };
    await say(b, org, '/split_receipt');
    await say(b, org, '91234567');
    await photo(b, org);
    expect(stub.lastText()).toContain('⚠️ The items add up to more than the total');

    scanned = { items: [] };
    await tap(b, org, 'split_scan:again');
    await photo(b, org);
    expect(stub.lastText()).toContain('could not find a total');
    expect(buttons()).toEqual(['split_scan:again', 'split_scan:manual']);

    scanned = new ReceiptReaderError('model', 'model down');
    await photo(b, org);
    expect(stub.lastText()).toContain('receipt reader failed (model)');
    scanned = new ReceiptReaderError('reply', 'no JSON in reply');
    await photo(b, org);
    expect(stub.lastText()).toContain('could not use its answer (reply)');

    // at the total prompt a failed photo just asks again, with no extra buttons
    await say(b, org, '/split_even');
    await say(b, org, '91234567');
    await photo(b, org);
    expect(stub.lastText()).toContain('(reply)');
    expect(buttons()).toBeUndefined();
  });

  it('is unavailable without a reader', async () => {
    const org = uid++;
    const b = receiptBot(false);
    await say(b, org, '/split_receipt');
    expect(stub.lastText()).toContain('not available');
    expect((await peek(`split-${org}`)).flow).not.toBe('split');
    await say(b, org, '91234567'); // no split was started, so a typed answer gets the hint
    expect(stub.lastText()).toContain('No split is open');
  });

  it('names assignment mistakes and asks for the whole message again', async () => {
    const org = uid++;
    const b = receiptBot();
    await say(b, org, '/split_receipt');
    await say(b, org, '91234567');
    await photo(b, org);
    await tap(b, org, 'split_scan:use');
    await tap(b, org, 'split_skip_description');
    await say(b, org, '1 Ann\n2 Ann\n3 me\n3 Bob');
    expect(stub.lastText()).toContain('Item 3 is listed twice');
    await say(b, org, '9 Ann');
    expect(stub.lastText()).toContain('There is no item 9');
    await say(b, org, '1 me\n2 me\n3 me');
    expect(stub.lastText()).toContain('Nobody else owes anything');
    await say(b, org, '1 me'); // items 2 and 3 are unassigned, but only the organiser is named
    expect(stub.lastText()).toContain('Nobody else owes anything');
    expect((await peek(`split-${org}`)).step).toBe(12);
    await say(b, org, '1,2 Ann\n3 Bob');
    expect(stub.lastText()).toContain('Please check the split');
  });

  describe('items nobody was given', () => {
    async function toGap(b: B, org: number, text = '1 Ann\n3 Bob') {
      await say(b, org, '/split_receipt');
      await say(b, org, '91234567');
      await photo(b, org);
      await tap(b, org, 'split_scan:use');
      await tap(b, org, 'split_skip_description');
      const id = await sayId(b, org, text);
      return id;
    }

    it('asks, naming the items and their price, and does not guess', async () => {
      const org = uid++;
      const b = receiptBot();
      await toGap(b, org);
      expect(stub.lastText()).toContain(
        'Item 2 (SGD 10.00 before charges) was not given to anyone'
      );
      expect(buttons()).toEqual(['split_unassigned:even', 'split_unassigned:me']);
      expect((await peek(`split-${org}`)).step).toBe(13);
    });

    it('Split evenly shares the gap between those named', async () => {
      const org = uid++;
      const b = receiptBot();
      await toGap(b, org);
      await tap(b, org, 'split_unassigned:even');
      expect(stub.lastText()).toContain('Please check the split');
      // item 2 (10.00) is split 5.00 each: Ann 30+5, Bob 20+5, then 12.00 of charges pro rata
      expect(stub.lastText()).toContain('Ann: SGD 42.00');
      expect(stub.lastText()).toContain('Bob: SGD 30.00');
      expect(stub.lastText()).not.toContain('Your own share');
    });

    it('Leave them out makes the organiser carry the gap, not collected', async () => {
      const org = uid++;
      const b = receiptBot();
      await toGap(b, org);
      await tap(b, org, 'split_unassigned:me');
      expect(stub.lastText()).toContain('Ann: SGD 36.00');
      expect(stub.lastText()).toContain('Bob: SGD 24.00');
      expect(stub.lastText()).toContain('Your own share: SGD 12.00');
    });

    it('lists several items together', async () => {
      const org = uid++;
      const b = receiptBot();
      await toGap(b, org, '1 Ann');
      expect(stub.lastText()).toContain('Items 2, 3 (SGD 30.00 before charges) were not given');
    });

    it('keeps the choice when an edit leaves the same gap, and asks again for a different gap', async () => {
      const org = uid++;
      const b = receiptBot();
      const id = await toGap(b, org);
      await tap(b, org, 'split_unassigned:me');
      expect(stub.lastText()).toContain('Ann: SGD 36.00');

      // same gap (item 2): the earlier choice applies and a new summary appears
      await b.handleUpdate(editedTextUpdate(org, org, id, '1 Ann, Bob\n3 Bob', upd++));
      expect(stub.lastText()).toContain('Please check the split');
      expect(stub.lastText()).toContain('Ann: SGD 18.00');
      expect(stub.lastText()).toContain('Bob: SGD 42.00');

      // a different gap (item 1): the bot asks again
      await b.handleUpdate(editedTextUpdate(org, org, id, '2 Ann\n3 Bob', upd++));
      expect(stub.lastText()).toContain('Item 1 (SGD 30.00 before charges) was not given');
      expect(buttons()).toEqual(['split_unassigned:even', 'split_unassigned:me']);
    });

    it('no question once every item is given, and an old choice is dropped', async () => {
      const org = uid++;
      const b = receiptBot();
      const id = await toGap(b, org);
      await tap(b, org, 'split_unassigned:even');
      // the summary is showing: the edit gives a new one, and the old choice is dropped
      await b.handleUpdate(editedTextUpdate(org, org, id, '1 Ann\n2 Ann\n3 Bob', upd++));
      expect(stub.lastText()).toContain('Please check the split');
      const ctx = await peek(`split-${org}`);
      expect(ctx.context).not.toHaveProperty('unassignedChoice');
    });

    it('Amend → Items goes through the same question', async () => {
      const org = uid++;
      const b = receiptBot();
      await toGap(b, org);
      await tap(b, org, 'split_unassigned:me');
      await tap(b, org, 'split_amend');
      await tap(b, org, 'split_pick:items');
      await say(b, org, '1 Ann\n3 Bob'); // the same gap: the choice stays
      expect(stub.lastText()).toContain('Please check the split');
      await tap(b, org, 'split_amend');
      await tap(b, org, 'split_pick:items');
      await say(b, org, '1 Ann\n2 Bob\n3 Bob'); // gap closed: no question
      expect(stub.lastText()).toContain('Please check the split');
      expect(stub.lastText()).toContain('Bob: SGD 36.00');
    });
  });

  it('Amend offers Items (not Total), and editing the assignment message updates the summary', async () => {
    const org = uid++;
    const b = receiptBot();
    await say(b, org, '/split_receipt');
    await say(b, org, '91234567');
    await photo(b, org);
    await tap(b, org, 'split_scan:use');
    await tap(b, org, 'split_skip_description');
    await say(b, org, '1 Ann\n2 Bob\n3 me');
    expect(stub.lastText()).toContain('Ann: SGD 36.00');

    await tap(b, org, 'split_amend');
    const menu = stub.otherCalls.findLast((c) => c.method === 'editMessageReplyMarkup')?.body ?? '';
    expect(menu).toContain('split_pick:items');
    expect(menu).not.toContain('split_pick:total');
    await tap(b, org, 'split_pick:items');
    expect(stub.lastText()).toContain('Who had what?');
    const assignId = await sayId(b, org, '1 Ann\n2 Bob\n3 Bob');
    expect(stub.lastText()).toContain('Bob: SGD 36.00');
    expect(stub.lastText()).toContain('Ann: SGD 36.00');

    // an edit of the latest assignment message re-reads it
    await b.handleUpdate(editedTextUpdate(org, org, assignId, '1 Ann\n2 me\n3 Bob', upd++));
    expect(stub.lastText()).toContain('Bob: SGD 24.00');
    expect(stub.lastText()).toContain('Your own share: SGD 12.00');
  });

  it('someone else paid: the organiser gets their own QR for their items', async () => {
    const org = uid++;
    const b = receiptBot();
    const start = textUpdate(org, '/start', upd++);
    (start as unknown as { message: { from: Record<string, unknown> } }).message.from.username =
      `org_${org}`;
    await b.handleUpdate(start);
    stub.reset();
    await say(b, org, '/split_receipt');
    await say(b, org, '91234567');
    await photo(b, org);
    await tap(b, org, 'split_scan:use');
    await tap(b, org, 'split_skip_description');
    await say(b, org, '1 Ann\n2 Bob\n3 me');
    expect(stub.lastText()).toContain('Your own share: SGD 24.00 (you get a QR)');
    await tap(b, org, 'split_confirm');
    const payloads = qrs().map((q) => q.payload);
    expect(payloads.some((q) => q.includes('540524.00'))).toBe(true); // the organiser's 24.00
    expect(payloads.some((q) => q.includes('540536.00'))).toBe(true); // Ann
    expect(payloads.some((q) => q.includes('540512.00'))).toBe(true); // Bob
  });

  it('counts receipt scans read and failed, and the receipt split', async () => {
    const org = uid++;
    const b = receiptBot();
    const counts = () => new D1UsageRepository(env.paynow_db).splitSnapshot();
    const before = await counts();
    scanned = new ReceiptReaderError('model', 'down');
    await say(b, org, '/split_receipt');
    await say(b, org, '91234567');
    await photo(b, org);
    scanned = RECEIPT;
    await tap(b, org, 'split_scan:again');
    await photo(b, org);
    await tap(b, org, 'split_scan:use');
    await tap(b, org, 'split_skip_description');
    await say(b, org, '1 Ann\n2 Bob\n3 me');
    await tap(b, org, 'split_confirm');
    const after = await counts();
    expect(after.scans.failed - before.scans.failed).toBe(1);
    expect(after.scans.ok - before.scans.ok).toBe(1);
    expect(after.types.receipt - before.types.receipt).toBe(1);
  });

  describe('a scan that dropped an item', () => {
    // nine items read (107.60) of ten, the printed subtotal is 117.10, service 11.71, GST 11.59
    const DROPPED = {
      merchant: 'Bistrot',
      items: [14.9, 12.9, 9.5, 11.9, 1.8, 9.9, 14.9, 12.0, 19.8].map((price, i) => ({
        name: `Item ${i + 1}`,
        price,
      })),
      subtotal: 117.1,
      serviceCharge: 11.71,
      gst: 11.59,
      total: 140.4,
    };
    async function toReview(b: B, org: number, raw: unknown = DROPPED) {
      scanned = raw;
      await say(b, org, '/split_receipt');
      await say(b, org, '91234567');
      await photo(b, org);
    }

    it('says how much is missing and offers the button; nothing when the numbers add up', async () => {
      const [org, org2] = [uid++, uid++];
      const b = receiptBot();
      await toReview(b, org);
      expect(stub.lastText()).toContain(
        'The items add up to SGD 107.60 but the subtotal is SGD 117.10: SGD 9.50 looks missing.'
      );
      expect(buttons()).toEqual([
        'split_scan:add',
        'split_scan:edit',
        'split_scan:again',
        'split_scan:manual',
      ]);
      await toReview(b, org2, RECEIPT); // 30 + 10 + 20 + 12 charges = 72: it adds up
      expect(stub.lastText()).not.toContain('looks missing');
      expect(buttons()).toEqual([
        'split_scan:edit',
        'split_scan:use',
        'split_scan:again',
        'split_scan:manual',
      ]);
    });

    it('adds a named item as the next number and clears the warning', async () => {
      const org = uid++;
      const b = receiptBot();
      await toReview(b, org);
      await tap(b, org, 'split_scan:add');
      expect(stub.lastText()).toContain('SGD 9.50 looks missing. Send the missing item(s)');
      expect(buttons()).toEqual(['split_scan:oneline', 'split_scan:back']);
      await say(b, org, 'Sapporo Black 9.50');
      expect(stub.lastText()).toContain('10. Sapporo Black: SGD 9.50');
      expect(stub.lastText()).toContain('9. Item 9: SGD 19.80'); // earlier numbers unchanged
      expect(stub.lastText()).not.toContain('looks missing');
      expect(buttons()).toEqual([
        'split_scan:edit',
        'split_scan:use',
        'split_scan:again',
        'split_scan:manual',
      ]);
    });

    it('blocks an unexplained gap until a missing modifier is added', async () => {
      const org = uid++;
      const b = receiptBot();
      await toReview(b, org, {
        items: [{ name: 'Tea', price: 1.8 }],
        gst: 0,
        total: 2,
      });
      expect(buttons()).not.toContain('split_scan:use');
      await tap(b, org, 'split_scan:use');
      expect((await peek(`split-${org}`)).step).toBe(11);
      await tap(b, org, 'split_scan:add');
      await say(b, org, 'Cup modifier 0.20');
      expect(buttons()).toContain('split_scan:use');
      await tap(b, org, 'split_scan:use');
      expect((await peek(`split-${org}`)).step).not.toBe(11);
    });

    it('corrects a misread charge before continuing', async () => {
      const org = uid++;
      const b = receiptBot();
      await toReview(b, org, { items: [{ name: 'Tea', price: 2 }], gst: 1, total: 2 });
      await tap(b, org, 'split_scan:edit');
      await say(b, org, 'gst 0');
      expect(buttons()).toContain('split_scan:use');
      expect(stub.lastText()).not.toContain('GST:');
    });

    it('charges only item prices when GST and service charge are absent', async () => {
      const org = uid++;
      const b = receiptBot();
      await toReview(b, org, {
        items: [
          { name: 'Tea', price: 1.8 },
          { name: 'Milo', price: 3.8 },
        ],
        gst: 0,
        total: 5.6,
      });
      await tap(b, org, 'split_scan:use');
      await tap(b, org, 'split_skip_description');
      expect(stub.lastText()).not.toContain('GST and service charge');
      await say(b, org, '1 Ann\n2 Bob');
      expect(stub.lastText()).toContain('Ann: SGD 1.80');
      expect(stub.lastText()).toContain('Bob: SGD 3.80');
    });

    it('Add as one line adds Unread items for exactly the gap', async () => {
      const org = uid++;
      const b = receiptBot();
      await toReview(b, org);
      await tap(b, org, 'split_scan:add');
      expect(buttons()?.[0]).toBe('split_scan:oneline');
      await tap(b, org, 'split_scan:oneline');
      expect(stub.lastText()).toContain('10. Unread items: SGD 9.50');
      expect(stub.lastText()).not.toContain('looks missing');
    });

    it('adds several items, refuses a bad line, and keeps the button while still short', async () => {
      const org = uid++;
      const b = receiptBot();
      await toReview(b, org);
      await tap(b, org, 'split_scan:add');
      await say(b, org, 'Sapporo Black 9.50\nWater');
      expect(stub.lastText()).toContain('"Water" needs a price');
      expect((await peek(`split-${org}`)).step).toBe(15);
      await say(b, org, 'Sapporo Black 4.00\nPeanuts 1.50');
      expect(stub.lastText()).toContain('10. Sapporo Black: SGD 4.00');
      expect(stub.lastText()).toContain('11. Peanuts: SGD 1.50');
      expect(stub.lastText()).toContain('SGD 4.00 looks missing'); // 9.50 - 5.50 still short
      expect(buttons()?.[0]).toBe('split_scan:add');
    });

    it('Back shows the review again unchanged', async () => {
      const org = uid++;
      const b = receiptBot();
      await toReview(b, org);
      await tap(b, org, 'split_scan:add');
      await tap(b, org, 'split_scan:back');
      expect(stub.lastText()).toContain('I read this receipt');
      expect(stub.lastText()).toContain('SGD 9.50 looks missing');
      expect((await peek(`split-${org}`)).step).toBe(11);
    });

    it('the added item is part of what the bot asks about, and shares the receipt total correctly', async () => {
      const org = uid++;
      const b = receiptBot();
      await toReview(b, org);
      await tap(b, org, 'split_scan:add');
      await say(b, org, 'Sapporo Black 9.50');
      await tap(b, org, 'split_scan:use');
      await tap(b, org, 'split_skip_description');
      expect(stub.sentMessages.at(-2)!.text).toContain('10. Sapporo Black SGD 9.50');
      await say(b, org, '1,2,3,4,5,6,7,8,9 Ann\n10 Bob');
      // Bob: 9.50 of the 117.10 of items, plus 9.50/117.10 of the 23.30 charges (1.89), then Ann the rest
      const summary = stub.lastText();
      const amounts = [...summary.matchAll(/(Ann|Bob): SGD (\d+\.\d\d)/g)].map((m) => Number(m[2]));
      expect(amounts.reduce((x, y) => x + y, 0)).toBeCloseTo(140.41, 2); // each share rounded up
      expect(summary).toContain('Bob: SGD 11.40 (rounded up from SGD 11.390)');
      expect(summary).toContain('Ann: SGD 129.01 (rounded up from SGD 129.009)');
      expect(summary).toContain('Amounts add up to SGD 140.41, SGD 0.01 over, from rounding up');
    });

    it('a new photo discards the added items', async () => {
      const org = uid++;
      const b = receiptBot();
      await toReview(b, org);
      await tap(b, org, 'split_scan:add');
      await say(b, org, 'Sapporo Black 9.50');
      await tap(b, org, 'split_scan:again');
      await photo(b, org);
      expect(stub.lastText()).not.toContain('Sapporo Black');
      expect(stub.lastText()).toContain('SGD 9.50 looks missing');
    });

    it('stale buttons do nothing', async () => {
      const org = uid++;
      const b = receiptBot();
      await toReview(b, org);
      const reviewId = stub.lastMessageId();
      await tap(b, org, 'split_scan:add');
      stub.callbackAnswers = [];
      await b.handleUpdate(callbackUpdate(org, 'split_scan:add', reviewId, upd++)); // already in ADD_ITEM
      expect(stub.callbackAnswers).toContain('That step is over.');
    });
  });

  it('keeps no receipt data in the conversation after the split', async () => {
    const org = uid++;
    const b = receiptBot();
    await toSummary(b, org, '1 Ann\n2 Bob\n3 me');
    await tap(b, org, 'split_confirm');
    const state = await peek(`split-${org}`);
    expect(state.flow).toBe('idle');
    expect(JSON.stringify(state.context)).not.toContain('Chilli crab');
  });
});

describe("Split_PayNow_Bot the organiser's own share", () => {
  const qrOf = (p: { bytes: Uint8Array }) => {
    const { data, width, height } = bmpToRgba(p.bytes);
    return jsQR(data, width, height)!.data;
  };
  /** A custom split of 100.00: Ann 50, Bob 30, so 20.00 is left for the organiser. */
  async function toSummary(b: B, org: number) {
    await say(b, org, '/split_custom');
    await say(b, org, '91234567');
    await say(b, org, '100');
    await tap(b, org, 'split_skip_description');
    await say(b, org, 'Ann 50\nBob 30');
    await tap(b, org, 'split_leftover:omit');
  }

  it('custom split: the left-out remainder gets the organiser a QR in the chat, with their name', async () => {
    const org = uid++;
    const b = bot();
    await toSummary(b, org);
    expect(stub.lastText()).toContain('Leftover SGD 20.00 left out: your own share (you get a QR)');
    await tap(b, org, 'split_confirm');
    expect(stub.sentPhotos).toHaveLength(3);
    expect(stub.sentPhotos.every((p) => p.chatId === String(org))).toBe(true); // all in the chat
    const own = stub.sentPhotos.find((p) => qrOf(p).includes('540520.00'))!;
    expect(own.caption).toContain('Test User');
    expect(own.caption).not.toContain('91234567');
    expect(stub.sentPhotos.some((p) => qrOf(p).includes('540550.00'))).toBe(true); // Ann
  });

  it('no QR when the organiser owes nothing', async () => {
    const org = uid++;
    const b = bot();
    await say(b, org, '/split_custom');
    await say(b, org, '91234567');
    await say(b, org, '80');
    await tap(b, org, 'split_skip_description');
    await say(b, org, 'Ann 50\nBob 30'); // exactly the bill
    await tap(b, org, 'split_confirm');
    expect(stub.sentPhotos).toHaveLength(2); // Ann and Bob only
  });

  it('equal split: everyone pays the same, with one shared QR', async () => {
    const user = uid++;
    const b = bot();
    await say(b, user, '/split_even');
    await say(b, user, '91234567');
    await say(b, user, '100');
    await tap(b, user, 'split_skip_description');
    await say(b, user, '4');
    expect(stub.lastText()).toContain('Each share: SGD 25.00 (everyone pays this)');
    stub.reset();
    await tap(b, user, 'split_confirm');
    expect(stub.sentPhotos).toHaveLength(1);
  });

  it('amending the payee goes straight back to the summary', async () => {
    const org = uid++;
    const b = bot();
    await toSummary(b, org);
    await tap(b, org, 'split_amend');
    await tap(b, org, 'split_pick:payee');
    await say(b, org, '98765432');
    expect(stub.lastText()).toContain('Please check the split');
    expect(stub.lastText()).toContain('Leftover SGD 20.00 left out: your own share (you get a QR)');
  });
});

describe('Split_PayNow_Bot /stats and counting', () => {
  const snap = () => new D1UsageRepository(env.paynow_db).splitSnapshot();
  const statsBot = (list: string | undefined) =>
    createSplitBot({ ...env, STATS_USER_IDS: list } as never, 'split-token', {
      botInfo: TEST_BOT_INFO,
      client: { fetch: stub.fetch },
    });

  describe('access', () => {
    it('answers an authorized user in a private chat', async () => {
      const u = uid++;
      const b = statsBot(`1, ${u},abc`);
      await say(b, u, '/stats');
      expect(stub.lastText()).toContain('Split_PayNow_Bot usage');
      expect(stub.lastText()).not.toContain('People remembered');
      expect(stub.lastText()).toContain('QR codes posted in the chat');
    });

    it('stays silent for anyone else, in a group, and with no list', async () => {
      const [u, other] = [uid++, uid++];
      await say(statsBot(String(u)), other, '/stats');
      expect(stub.sentMessages).toHaveLength(0);
      await statsBot(String(u)).handleUpdate(
        groupTextUpdate(-uid++, u, '/stats', undefined, upd++)
      );
      expect(stub.sentMessages).toHaveLength(0);
      for (const none of [undefined, '', 'abc, ,']) {
        await say(statsBot(none), u, '/stats');
      }
      expect(stub.sentMessages).toHaveLength(0);
    });

    it('is not in /help', async () => {
      const u = uid++;
      await say(statsBot(String(u)), u, '/help');
      expect(stub.lastText()).not.toContain('/stats');
    });
  });

  describe('counting', () => {
    const diff = (a: Awaited<ReturnType<typeof snap>>, z: Awaited<ReturnType<typeof snap>>) => ({
      confirmed: z.confirmed.total - a.confirmed.total,
      equal: z.types.equal - a.types.equal,
      custom: z.types.custom - a.types.custom,
      receipt: z.types.receipt - a.types.receipt,
      priv: z.places.private - a.places.private,
      group: z.places.group - a.places.group,
      chat: z.qrs.chat - a.qrs.chat,
    });

    it('an equal split in a private chat', async () => {
      const u = uid++;
      const b = bot();
      const before = await snap();
      await say(b, u, '/split_even');
      await say(b, u, '91234567');
      await say(b, u, '100');
      await tap(b, u, 'split_skip_description');
      await say(b, u, '4');
      expect(diff(before, await snap()).confirmed).toBe(0); // nothing counted before Confirm
      await tap(b, u, 'split_confirm');
      expect(diff(before, await snap())).toMatchObject({
        confirmed: 1,
        equal: 1,
        custom: 0,
        priv: 1,
        group: 0,
        chat: 1,
      });
    });

    it('a custom split in a group counts each distinct amount', async () => {
      const chat = -uid++;
      const owner = uid++;
      const b = bot();
      const before = await snap();
      await gsay(b, chat, owner, '/split_custom');
      await gsay(b, chat, owner, '91234567');
      await gsay(b, chat, owner, '100');
      await gtap(b, chat, owner, 'split_skip_description');
      await gsay(b, chat, owner, 'Ann 50\nBob 30\nCy 20');
      await gtap(b, chat, owner, 'split_confirm');
      expect(diff(before, await snap())).toMatchObject({
        confirmed: 1,
        custom: 1,
        group: 1,
        priv: 0,
        chat: 3,
      });
    });

    it('a failure to count never stops the QR', async () => {
      const u = uid++;
      const b = bot();
      await env.paynow_db.prepare('ALTER TABLE usage_counters RENAME TO usage_counters_off').run();
      await say(b, u, '/split_even');
      await say(b, u, '91234567');
      await say(b, u, '10');
      await tap(b, u, 'split_skip_description');
      await say(b, u, '2');
      await tap(b, u, 'split_confirm');
      expect(stub.sentPhotos).toHaveLength(1);
      await env.paynow_db.prepare('ALTER TABLE usage_counters_off RENAME TO usage_counters').run();
    });

    it('counts the QRs posted in the chat', async () => {
      const [ann, dee, org] = [uid++, uid++, uid++];
      const b = bot();
      const before = await snap();
      await say(b, org, '/split_custom');
      await say(b, org, '91234567');
      await say(b, org, '65');
      await tap(b, org, 'split_skip_description');
      await say(b, org, `@ann_${ann} 40\n@dee_${dee} 25`);
      await tap(b, org, 'split_confirm');
      const after = await snap();
      expect(after.qrs.chat - before.qrs.chat).toBe(2);
    });

    it('records nothing but a day, a metric and a number', async () => {
      const u = uid++;
      const b = bot();
      await say(b, u, '/split_even');
      await say(b, u, '98765432');
      await say(b, u, '12.34');
      await say(b, u, '3');
      await say(b, u, 'Secret lunch');
      await tap(b, u, 'split_confirm');
      const rows = await env.paynow_db
        .prepare('SELECT day, metric, count FROM usage_counters')
        .all<{ day: string; metric: string; count: number }>();
      const text = JSON.stringify(rows.results);
      for (const secret of ['98765432', 'Secret', '12.34', String(u)]) {
        expect(text).not.toContain(secret);
      }
      expect(rows.results.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.day))).toBe(true);
    });
  });
});

describe('POST /webhook/split', () => {
  const post = (e: Record<string, unknown>, secret?: string) =>
    worker.fetch(
      new Request('https://x.test/webhook/split', {
        method: 'POST',
        headers: secret ? { 'X-Telegram-Bot-Api-Secret-Token': secret } : {},
        body: '{}',
      }),
      { ...env, ...e } as never,
      {} as ExecutionContext
    );
  it('is 404 until configured, 403 on a wrong secret', async () => {
    // .dev.vars may define these locally, so blank them for the unconfigured case
    const off = { SPLIT_BOT_TOKEN: undefined, SPLIT_WEBHOOK_SECRET: undefined };
    expect((await post(off)).status).toBe(404);
    const on = { SPLIT_BOT_TOKEN: 't', SPLIT_WEBHOOK_SECRET: 's' };
    expect((await post(on, 'wrong')).status).toBe(403);
    expect((await post(on)).status).toBe(403);
  });
});

describe('acceptUpdate', () => {
  it('answers Telegram at once and finishes a slow update in the background', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const b = createSplitBot(env, 'split-token', {
      botInfo: TEST_BOT_INFO,
      client: {
        fetch: async (url, init) => {
          await gate; // Telegram (or the model) is slow
          return stub.fetch(url, init);
        },
      },
    });
    const pending: Promise<unknown>[] = [];
    const request = new Request('https://x.test/webhook/split', {
      method: 'POST',
      body: JSON.stringify(textUpdate(uid++, '/split_even', upd++)),
    });
    const response = await acceptUpdate(b, request, { waitUntil: (p) => void pending.push(p) });
    expect(response.status).toBe(200); // returned although the update is still running
    expect(stub.sentMessages).toHaveLength(0);
    release();
    await Promise.all(pending);
    expect(stub.lastText()).toContain('Who should be paid');
  });

  it('logs a failing update instead of failing the webhook', async () => {
    const b = createSplitBot(env, 'split-token', {
      botInfo: TEST_BOT_INFO,
      client: {
        fetch: async () => {
          throw new Error('telegram down');
        },
      },
    });
    const pending: Promise<unknown>[] = [];
    const request = new Request('https://x.test/webhook/split', {
      method: 'POST',
      body: JSON.stringify(textUpdate(uid++, '/split_even', upd++)),
    });
    const response = await acceptUpdate(b, request, { waitUntil: (p) => void pending.push(p) });
    expect(response.status).toBe(200);
    await expect(Promise.all(pending)).resolves.toBeDefined();
  });
});

describe('Split_PayNow_Bot group claiming', () => {
  // 30 + 10 + 20 = 60.00 of items on a 72.00 receipt: 12.00 of service charge and GST
  const RECEIPT = {
    items: [
      { name: 'Chilli crab', price: 30 },
      { name: 'Rice', price: 10 },
      { name: 'Beer', price: 20 },
    ],
    serviceCharge: 6,
    gst: 6,
    total: 72,
  };
  const reader = { read: async () => RECEIPT };
  const claimBot = (extra: Record<string, string> = {}) =>
    createSplitBot(
      { ...env, AI: undefined, ...extra } as never,
      'split-token',
      {
        botInfo: TEST_BOT_INFO,
        client: {
          fetch: async (url, init) =>
            String(url).endsWith('/getChatMemberCount')
              ? new Response(JSON.stringify({ ok: true, result: 7 }))
              : stub.fetch(url, init),
        },
      },
      { reader, download: async () => new Uint8Array([1, 2, 3]) }
    );
  const NAMES: Record<number, string> = {};
  /** A tap by any member on a given message (the claim message keeps its id across edits). */
  const tapOn = (b: B, chat: number, user: number, data: string, messageId: number) => {
    const u = callbackUpdate(user, data, messageId, upd++) as unknown as {
      callback_query: { from: Record<string, unknown>; message: Record<string, unknown> };
    };
    u.callback_query.from = { id: user, is_bot: false, first_name: NAMES[user] ?? `User${user}` };
    u.callback_query.message.chat = { id: chat, type: 'group' };
    return b.handleUpdate(u as unknown as Update);
  };
  /** The organiser taps an item: like any member, that claims it for them. */
  const orgClaim = async (b: B, chat: number, org: number, item: number, msg: number) => {
    await tapOn(b, chat, org, `split_claim:${item}`, msg);
  };
  const stateOf = async (chat: number) =>
    (await peek(`split-${chat}`)) as unknown as {
      step: number;
      context: { claims?: Record<string, number[]>; claimers?: Array<{ id: number }> };
    };

  /** Start /split_receipt in a group, scan, Use this, choose to claim; returns what the tests need. */
  async function startClaiming(extra: Record<string, string> = {}) {
    const chat = -uid++;
    const [org, ann, bob] = [uid++, uid++, uid++];
    NAMES[org] = 'Olive';
    NAMES[ann] = 'Ann';
    NAMES[bob] = 'Bob';
    const b = claimBot(extra);
    stub.reset();
    await gsay(b, chat, org, '/split_receipt');
    await gsay(b, chat, org, '91234567');
    await b.handleUpdate(photoUpdate(chat, org, 'file-1', upd++));
    await gtap(b, chat, org, 'split_scan:use');
    await gtap(b, chat, org, 'split_skip_description');
    expect(stub.lastText()).toContain('How do you want to share out the items?');
    await gtap(b, chat, org, 'split_how:claim');
    const msg = lastId();
    expect(stub.lastText()).toContain('1. Chilli crab SGD 30.00: unclaimed');
    return { b, chat, org, ann, bob, msg };
  }

  it('requires reconciliation in a group before claiming', async () => {
    const chat = -uid++;
    const org = uid++;
    const b = createSplitBot(
      { ...env, AI: undefined } as never,
      'split-token',
      { botInfo: TEST_BOT_INFO, client: { fetch: stub.fetch } },
      {
        reader: { read: async () => ({ items: [{ name: 'Tea', price: 1.8 }], gst: 0, total: 2 }) },
        download: async () => new Uint8Array([1]),
      }
    );
    await gsay(b, chat, org, '/split_receipt');
    await gsay(b, chat, org, '91234567');
    await b.handleUpdate(photoUpdate(chat, org, 'file-1', upd++));
    await gtap(b, chat, org, 'split_scan:use');
    expect((await peek(`split-${chat}`)).step).toBe(11);
    await gtap(b, chat, org, 'split_scan:add');
    await gsay(b, chat, org, 'Cup 0.20');
    await gtap(b, chat, org, 'split_scan:use');
    expect((await peek(`split-${chat}`)).step).not.toBe(11);
  });
  const appButton = (markup: unknown) =>
    (
      (markup as { inline_keyboard: Array<Array<{ text: string; url?: string }>> } | undefined)
        ?.inline_keyboard ?? []
    )
      .flat()
      .find((k) => k.text.includes('Edit in app'));
  const APP = { SPLIT_BOT_USERNAME: 'Split_PayNow_Bot', SPLIT_APP_NAME: 'Manage_Split_Claims' };

  it('offers Edit in app on the claim message only when the Mini App is configured, and keeps it after a tap', async () => {
    const on = await startClaiming(APP);
    expect(appButton(stub.sentMessages.at(-1)?.replyMarkup)?.url).toBe(
      `https://t.me/Split_PayNow_Bot/Manage_Split_Claims?startapp=${on.chat}_0`
    );
    await tapOn(on.b, on.chat, on.ann, 'split_claim:0', on.msg);
    expect(appButton(stub.editedMessages.at(-1)?.replyMarkup)).toBeDefined();

    const off = await startClaiming({ SPLIT_APP_NAME: '' });
    expect(appButton(stub.sentMessages.at(-1)?.replyMarkup)).toBeUndefined();
    const claimMessage = stub.lastText();
    expect(claimMessage).toContain('1. Chilli crab SGD 30.00: unclaimed');
    expect(off.msg).toBeGreaterThan(0);
  });

  it('puts the topic in the link when the split runs in a topic', async () => {
    const chat = -uid++;
    const org = uid++;
    NAMES[org] = 'Olive';
    const b = claimBot(APP);
    stub.reset();
    await gsay(b, chat, org, '/split_receipt', 9);
    await gsay(b, chat, org, '91234567', 9);
    const photo = photoUpdate(chat, org, 'file-1', upd++) as unknown as {
      message: { chat: Record<string, unknown>; message_thread_id?: number };
    };
    photo.message.chat = { id: chat, type: 'supergroup' };
    photo.message.message_thread_id = 9;
    await b.handleUpdate(photo as unknown as Update);
    await gtap(b, chat, org, 'split_scan:use', 9);
    await gtap(b, chat, org, 'split_skip_description', 9);
    await gtap(b, chat, org, 'split_how:claim', 9);
    expect(appButton(stub.sentMessages.at(-1)?.replyMarkup)?.url).toContain(`startapp=${chat}_9`);
  });

  // Done goes straight to the summary: the description was settled before the claiming
  const reachSummary = async (_b: B, _chat: number, _org: number) => stub.lastText();

  it("does not answer the organiser's chat while taps are awaited in a group, but does in private", async () => {
    const { b, chat, org, ann, msg } = await startClaiming();
    const quiet = async (text: string) => {
      const before = stub.sentMessages.length;
      await gsay(b, chat, org, text);
      expect(stub.sentMessages.length).toBe(before);
    };
    // while members claim
    await tapOn(b, chat, ann, 'split_claim:0', msg);
    await quiet('@Ann please tap item 3');
    await quiet('hmm...');
    expect((await stateOf(chat)).context.claims).toEqual({ '0': [ann] });

    // at the summary, a button-only step
    await tapOn(b, chat, ann, 'split_claim:1', msg);
    await tapOn(b, chat, ann, 'split_claim:2', msg);
    await tapOn(b, chat, org, 'split_claim:done', msg);
    await gsay(b, chat, org, '91234567'); // a typed answer is still read
    await gtap(b, chat, org, 'split_skip_description');
    expect(stub.lastText()).toContain('Please check the split');
    await quiet('is this right?');

    // a private chat keeps the hint
    const u = uid++;
    await say(b, u, '/split_receipt');
    await say(b, u, '91234567');
    await b.handleUpdate(photoUpdate(u, u, 'file-1', upd++));
    await say(b, u, 'hello?');
    expect(stub.lastText()).toContain('Please tap one of the buttons above');
  });

  it('offers the choice in a group but not in a private chat', async () => {
    const b = claimBot();
    const u = uid++;
    await say(b, u, '/split_receipt');
    await say(b, u, '91234567');
    await b.handleUpdate(photoUpdate(u, u, 'file-1', upd++));
    await tap(b, u, 'split_scan:use');
    await tap(b, u, 'split_skip_description');
    expect(stub.lastText()).toContain('Who had what?');
    expect(stub.lastText()).not.toContain('How do you want to share out');
  });

  it('lets members claim, share and take back items, and everyone claimed makes the amounts', async () => {
    const { b, chat, org, ann, bob, msg } = await startClaiming();
    await tapOn(b, chat, ann, 'split_claim:0', msg);
    expect(stub.callbackAnswers.at(-1)).toBe('Claimed');
    await tapOn(b, chat, bob, 'split_claim:0', msg);
    await tapOn(b, chat, bob, 'split_claim:1', msg);
    await orgClaim(b, chat, org, 2, msg);
    expect(stub.editedMessages.at(-1)!.text).toContain('1. Chilli crab SGD 30.00: Ann, Bob');
    expect(stub.editedMessages.at(-1)!.text).toContain('3. Beer SGD 20.00: Olive');

    // taking a claim back removes the name
    await tapOn(b, chat, bob, 'split_claim:1', msg);
    expect(stub.callbackAnswers.at(-1)).toBe('Removed');
    expect(stub.editedMessages.at(-1)!.text).toContain('2. Rice SGD 10.00: unclaimed');
    await tapOn(b, chat, bob, 'split_claim:1', msg);

    await tapOn(b, chat, org, 'split_claim:done', msg);
    expect(stub.lastText()).toContain('Please check the split');
    expect(stub.editedMessages.at(-1)!.text).toContain('Claiming is closed.');
    const summary = await reachSummary(b, chat, org);
    expect(summary).toContain('Ann: SGD 18.00');
    expect(summary).toContain('Bob: SGD 30.00');
    expect(summary).toContain('Your own share: SGD 24.00');
    expect(summary).toContain('shared by 3 people');

    // confirming posts every QR in the chat: Ann, Bob and the organiser's own share
    await gtap(b, chat, org, 'split_confirm');
    expect(stub.sentPhotos.map((p) => p.chatId)).toEqual([
      String(chat),
      String(chat),
      String(chat),
    ]);
    expect(stub.sentPhotos.some((p) => p.chatId === String(ann) || p.chatId === String(bob))).toBe(
      false
    );
  });

  it('keeps simultaneous taps, and stops at 20 claimers', async () => {
    const { b, chat, msg } = await startClaiming();
    const people = Array.from({ length: 6 }, () => uid++);
    await Promise.all(people.map((p, i) => tapOn(b, chat, p, `split_claim:${i % 3}`, msg)));
    const state = await stateOf(chat);
    expect(state.context.claimers).toHaveLength(6);
    const claimed = Object.values(state.context.claims ?? {}).flat();
    expect(claimed.sort()).toEqual([...people].sort());

    // 14 more fill the limit (20 people), the 21st is told no
    for (let i = 0; i < 14; i++) await tapOn(b, chat, uid++, 'split_claim:0', msg);
    await tapOn(b, chat, uid++, 'split_claim:0', msg);
    expect(stub.callbackAnswers.at(-1)).toContain('Up to 20 people');
    expect((await stateOf(chat)).context.claimers).toHaveLength(20);
  });

  it('refuses Done until someone else claimed, and only the organiser can close', async () => {
    const { b, chat, org, ann, msg } = await startClaiming();
    await orgClaim(b, chat, org, 0, msg);
    await tapOn(b, chat, org, 'split_claim:done', msg);
    expect(stub.callbackAnswers.at(-1)).toContain('Someone other than you');
    expect((await stateOf(chat)).step).toBe(17);

    await tapOn(b, chat, ann, 'split_claim:1', msg);
    await tapOn(b, chat, ann, 'split_claim:done', msg);
    expect(stub.callbackAnswers.at(-1)).toBe("That is the organiser's button.");
    expect((await stateOf(chat)).step).toBe(17);
  });

  it('asks what to do with unclaimed items: cover them, share them, or keep claiming', async () => {
    const run = async (choice: 'split_unassigned:me' | 'split_unassigned:even') => {
      const { b, chat, org, ann, bob, msg } = await startClaiming();
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await tapOn(b, chat, bob, 'split_claim:1', msg);
      await tapOn(b, chat, org, 'split_claim:done', msg);
      expect(stub.lastText()).toContain('Item 3');
      expect(stub.lastText()).toContain('not claimed by anyone');
      await gtap(b, chat, org, choice);
      return reachSummary(b, chat, org);
    };
    // 20.00 of beer: covered by the organiser, or split between the two claimers (Ann 40, Bob 20)
    expect(await run('split_unassigned:me')).toContain('Your own share: SGD 24.00');
    const shared = await run('split_unassigned:even');
    expect(shared).toContain('Ann: SGD 48.00');
    expect(shared).toContain('Bob: SGD 24.00');

    const { b, chat, org, ann, bob, msg } = await startClaiming();
    await tapOn(b, chat, ann, 'split_claim:0', msg);
    await tapOn(b, chat, bob, 'split_claim:1', msg);
    await tapOn(b, chat, org, 'split_claim:done', msg);
    await gtap(b, chat, org, 'split_claim:keep');
    expect(stub.lastText()).toContain('3. Beer SGD 20.00: unclaimed');
    const again = lastId();
    await tapOn(b, chat, bob, 'split_claim:2', again);
    expect(stub.editedMessages.at(-1)!.text).toContain('3. Beer SGD 20.00: Bob');
  });

  it('answers old claim buttons with "That step is over" and reopens earlier claims on Amend', async () => {
    const { b, chat, org, ann, bob, msg } = await startClaiming();
    await tapOn(b, chat, ann, 'split_claim:0', msg);
    await tapOn(b, chat, bob, 'split_claim:1', msg);
    await orgClaim(b, chat, org, 2, msg);
    await tapOn(b, chat, org, 'split_claim:done', msg);
    await reachSummary(b, chat, org);

    await tapOn(b, chat, ann, 'split_claim:1', msg);
    expect(stub.callbackAnswers.at(-1)).toBe('That step is over.');

    await gtap(b, chat, org, 'split_amend');
    await gtap(b, chat, org, 'split_pick:items');
    expect(stub.lastText()).toContain('How do you want to share out the items?');
    await gtap(b, chat, org, 'split_how:claim');
    expect(stub.lastText()).toContain('1. Chilli crab SGD 30.00: Ann');
    expect(stub.lastText()).toContain('2. Rice SGD 10.00: Bob');
  });

  describe('the organiser in the chat and in the Mini App', () => {
    const claimText = () =>
      stub.editedMessages.findLast((e) => e.text.startsWith('Tap the items'))!.text;
    const appEnv = {
      ...env,
      AI: undefined,
      SPLIT_BOT_TOKEN: 'split-token',
      SPLIT_BOT_USERNAME: 'Split_PayNow_Bot',
      SPLIT_APP_NAME: 'Manage_Split_Claims',
    } as never;
    /** The organiser changes the claims in the Mini App: the real interface with signed launch data. */
    async function inApp(
      chat: number,
      org: number,
      item: number,
      op: string,
      more: Record<string, unknown> = {}
    ) {
      const init = await signInitData(
        'split-token',
        launchFields({ id: org, first_name: NAMES[org] ?? `User${org}` }, `${chat}_0`)
      );
      const r = await handleSplitAppApi(
        new Request('https://worker.test/split-app/api/claim', {
          method: 'POST',
          headers: { Authorization: `tma ${init}` },
          body: JSON.stringify({ item, op, ...more }),
        }),
        appEnv,
        { fetch: stub.fetch }
      );
      return { status: r.status, body: (await r.json()) as { error?: string } };
    }

    /** Done in the Mini App: the real interface with signed launch data of `userId` for this chat. */
    async function appDone(chat: number, userId: number, topic = 0) {
      const init = await signInitData(
        'split-token',
        launchFields(
          { id: userId, first_name: NAMES[userId] ?? `User${userId}` },
          `${chat}_${topic}`
        )
      );
      const r = await handleSplitAppApi(
        new Request('https://worker.test/split-app/api/done', {
          method: 'POST',
          headers: { Authorization: `tma ${init}` },
        }),
        appEnv,
        { fetch: stub.fetch }
      );
      return { status: r.status, body: (await r.json()) as { ok?: boolean; error?: string } };
    }
    const closedMessages = () =>
      stub.editedMessages.filter((e) => e.text.includes('Claiming is closed.'));

    describe('Done in the Mini App', () => {
      async function claimAll(
        b: B,
        chat: number,
        org: number,
        ann: number,
        bob: number,
        msg: number
      ) {
        await tapOn(b, chat, ann, 'split_claim:0', msg);
        await tapOn(b, chat, bob, 'split_claim:1', msg);
        await orgClaim(b, chat, org, 2, msg);
      }

      it('has the same result as Done in the chat: the claim message closed, the summary posted, the conversation at the summary', async () => {
        const viaApp = await startClaiming();
        await claimAll(viaApp.b, viaApp.chat, viaApp.org, viaApp.ann, viaApp.bob, viaApp.msg);
        const r = await appDone(viaApp.chat, viaApp.org);
        expect(r).toEqual({ status: 200, body: { ok: true } });
        const appSummary = stub.lastText();
        expect(appSummary).toContain('Please check the split');
        expect((await stateOf(viaApp.chat)).step).toBe(8); // CONFIRM
        const closed = closedMessages();
        expect(closed).toHaveLength(1);
        expect(closed[0]!.chatId).toBe(String(viaApp.chat));
        expect(closed[0]!.replyMarkup).toBeUndefined(); // the buttons are gone

        const viaChat = await startClaiming();
        await claimAll(viaChat.b, viaChat.chat, viaChat.org, viaChat.ann, viaChat.bob, viaChat.msg);
        await tapOn(viaChat.b, viaChat.chat, viaChat.org, 'split_claim:done', viaChat.msg);
        expect(stub.lastText()).toBe(appSummary);
      });

      it('asks what to do with items nobody claimed, as Done in the chat does', async () => {
        const { b, chat, org, ann, msg } = await startClaiming();
        await tapOn(b, chat, ann, 'split_claim:0', msg);
        expect((await appDone(chat, org)).status).toBe(200);
        expect(stub.lastText()).toContain('not claimed by anyone');
        expect((await stateOf(chat)).step).toBe(13); // UNASSIGNED
        expect(closedMessages()).toHaveLength(1);
      });

      it('is refused, with the chat’s reason and nothing posted, until someone else has claimed', async () => {
        const { b, chat, org, ann, msg } = await startClaiming();
        await tapOn(b, chat, org, 'split_claim:1', msg);
        const sent = stub.sentMessages.length;
        const edits = stub.editedMessages.length;
        const r = await appDone(chat, org);
        expect(r.status).toBe(422);
        expect(r.body.error).toBe('Someone other than you must claim an item first.');
        expect(stub.sentMessages.length).toBe(sent);
        expect(stub.editedMessages.length).toBe(edits);
        expect((await stateOf(chat)).step).toBe(17); // still claiming, and the buttons still work
        await tapOn(b, chat, ann, 'split_claim:0', msg);
        expect((await stateOf(chat)).context.claims).toEqual({ '1': [org], '0': [ann] });
      });

      it('is refused for a member and for a stranger, and changes nothing', async () => {
        const { b, chat, ann, msg } = await startClaiming();
        await tapOn(b, chat, ann, 'split_claim:0', msg);
        const sent = stub.sentMessages.length;
        expect((await appDone(chat, ann)).status).toBe(403);
        expect((await appDone(chat, uid++)).status).toBe(403);
        expect(stub.sentMessages.length).toBe(sent);
        expect((await stateOf(chat)).step).toBe(17);
      });

      it('finds the claiming already closed when Done was tapped in the chat first, and the other way round', async () => {
        const first = await startClaiming();
        await tapOn(first.b, first.chat, first.ann, 'split_claim:0', first.msg);
        await tapOn(first.b, first.chat, first.org, 'split_claim:done', first.msg);
        const sent = stub.sentMessages.length;
        const late = await appDone(first.chat, first.org);
        expect(late).toEqual({ status: 409, body: { error: 'over' } });
        expect(stub.sentMessages.length).toBe(sent);

        const second = await startClaiming();
        await tapOn(second.b, second.chat, second.ann, 'split_claim:0', second.msg);
        expect((await appDone(second.chat, second.org)).status).toBe(200);
        const after = stub.sentMessages.length;
        await tapOn(second.b, second.chat, second.org, 'split_claim:done', second.msg);
        expect(stub.callbackAnswers.at(-1)).toBe('That step is over.');
        expect(stub.sentMessages.length).toBe(after);
      });

      it('posts in the forum topic of the split', async () => {
        const chat = -uid++;
        const org = uid++;
        const ann = uid++;
        NAMES[org] = 'Olive';
        NAMES[ann] = 'Ann';
        const b = claimBot();
        stub.reset();
        await gsay(b, chat, org, '/split_receipt', 9);
        await gsay(b, chat, org, '91234567', 9);
        const photo = photoUpdate(chat, org, 'file-1', upd++) as unknown as {
          message: { chat: Record<string, unknown>; message_thread_id?: number };
        };
        photo.message.chat = { id: chat, type: 'supergroup' };
        photo.message.message_thread_id = 9;
        await b.handleUpdate(photo as unknown as Update);
        await gtap(b, chat, org, 'split_scan:use', 9);
        await gtap(b, chat, org, 'split_skip_description', 9);
        await gtap(b, chat, org, 'split_how:claim', 9);
        await tapOn(b, chat, ann, 'split_claim:0', lastId());
        expect((await appDone(chat, org, 9)).status).toBe(200);
        expect(stub.sentMessages.at(-1)!.text).toContain('not claimed by anyone');
        expect(stub.sentMessages.at(-1)!.threadId).toBe(9);
        // the right user in the wrong topic is not the organiser of this split
        const other = await startClaiming();
        await tapOn(other.b, other.chat, other.ann, 'split_claim:0', other.msg);
        expect((await appDone(other.chat, other.org, 5)).status).toBe(403);
      });
    });

    it('the organiser taps an item like a member: it is claimed for them, no menu opens, and a second tap takes it back', async () => {
      const { b, chat, org, msg } = await startClaiming();
      const before = stub.sentMessages.length;
      await tapOn(b, chat, org, 'split_claim:1', msg);
      expect(stub.sentMessages.length).toBe(before); // no menu or other message
      expect(claimText()).toContain('2. Rice SGD 10.00: Olive');
      expect((await stateOf(chat)).context.claims).toEqual({ '1': [org] });
      await tapOn(b, chat, org, 'split_claim:1', msg);
      expect(claimText()).toContain('2. Rice SGD 10.00: unclaimed');
      expect((await stateOf(chat)).context.claims).toEqual({ '1': [] });
    });

    it('names Edit in app in the claim message only when the Mini App is configured', async () => {
      const on = await startClaiming({
        SPLIT_BOT_USERNAME: 'Split_PayNow_Bot',
        SPLIT_APP_NAME: 'Manage_Split_Claims',
      });
      const first = stub.sentMessages.find((m) => m.text.startsWith('Tap the items'))!.text;
      expect(first).toContain('The organiser can fix who had what with Edit in app.');
      expect(first).not.toContain('assign it to someone else');
      await tapOn(on.b, on.chat, on.ann, 'split_claim:0', on.msg);
      expect(claimText()).toContain('Edit in app');

      const off = await startClaiming({ SPLIT_APP_NAME: '' });
      expect(off.chat).not.toBe(on.chat);
      const plain = stub.sentMessages.find((m) => m.text.startsWith('Tap the items'))!.text;
      expect(plain).not.toContain('Edit in app');
      expect(plain).not.toContain('assign it to someone else');
    });

    it('answers a button of a menu posted before the menu was removed, and changes nothing', async () => {
      const { b, chat, org, ann, msg } = await startClaiming();
      await tapOn(b, chat, org, 'split_who:1:mine', msg);
      expect(stub.callbackAnswers.at(-1)).toBe('That menu is gone. Use Edit in app.');
      await tapOn(b, chat, ann, 'split_who:1:mine', msg);
      expect(stub.callbackAnswers.at(-1)).toBe("That is the organiser's button.");
      expect((await stateOf(chat)).context.claims ?? {}).toEqual({});
    });

    it('keeps working when the conversation still holds a menu from before', async () => {
      const { b, chat, org, ann, msg } = await startClaiming();
      const cur = (await peek(`split-${chat}`)) as unknown as { context: Record<string, unknown> };
      const response = await env.CHAT_SESSION.get(
        env.CHAT_SESSION.idFromName(`split-${chat}`)
      ).fetch(
        new Request('http://localhost/state', {
          method: 'POST',
          body: JSON.stringify({
            flow: 'split',
            step: 17,
            idleMs: 3_600_000,
            context: { ...cur.context, menu: { item: 1, msg: 5, awaiting: 'names' } },
          }),
        })
      );
      await response.body?.cancel();
      const sent = stub.sentMessages.length;
      await gsay(b, chat, org, 'Uncle Lim'); // what the old menu would have read: now ignored, quietly
      expect(stub.sentMessages.length).toBe(sent);
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      expect((await stateOf(chat)).context.claims).toEqual({ '0': [ann] });
      await tapOn(b, chat, org, 'split_claim:done', msg);
      expect(stub.lastText()).toContain('not claimed by anyone'); // the flow moves on as usual
    });

    it('preserves legacy allocation and already issued amounts in an active claim', async () => {
      const { b, chat, ann, bob, msg } = await startClaiming();
      const cur = (await peek(`split-${chat}`)) as unknown as { context: Record<string, unknown> };
      const receipt = cur.context.receipt as Record<string, unknown>;
      const { reconciled: _reconciled, ...legacy } = receipt;
      await env.CHAT_SESSION.get(env.CHAT_SESSION.idFromName(`split-${chat}`)).fetch(
        new Request('http://localhost/state', {
          method: 'POST',
          body: JSON.stringify({
            flow: 'split',
            step: 17,
            idleMs: 3_600_000,
            context: { ...cur.context, receipt: { ...legacy, serviceCents: 0, gstCents: 0 } },
          }),
        })
      );
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await tapOn(b, chat, ann, 'split_claim:qr', msg);
      const issued = (await peek(`split-${chat}`)).context.served as Record<string, number>;
      expect(issued[String(ann)]).toBe(3600);
      await tapOn(b, chat, bob, 'split_claim:1', msg);
      const after = (await peek(`split-${chat}`)).context.served as Record<string, number>;
      expect(after[String(ann)]).toBe(3600);
    });

    it("merges a typed @username added in the app with that member's own tap", async () => {
      const { b, chat, org, msg } = await startClaiming();
      const member = uid++;
      NAMES[member] = 'Zoe';
      expect((await inApp(chat, org, 0, 'add', { text: '@zoe_lee' })).status).toBe(200);
      const tap = callbackUpdate(member, 'split_claim:1', msg, upd++) as unknown as {
        callback_query: { from: Record<string, unknown>; message: Record<string, unknown> };
      };
      tap.callback_query.from = {
        id: member,
        is_bot: false,
        first_name: 'Zoe',
        username: 'Zoe_Lee',
      };
      tap.callback_query.message.chat = { id: chat, type: 'group' };
      await b.handleUpdate(tap as unknown as Update);
      const claimers = ((await stateOf(chat)).context.claimers ?? []) as Array<{ id: number }>;
      expect(claimers.map((x) => x.id)).toEqual([member]); // one person, holding both items
      expect((await stateOf(chat)).context.claims).toEqual({ '0': [member], '1': [member] });
    });

    it('shares an item N ways set in the app: one share each, and an unfilled share at Done', async () => {
      const { b, chat, org, ann, bob, msg } = await startClaiming();
      expect((await inApp(chat, org, 0, 'ways', { n: 3 })).status).toBe(200);
      expect(claimText()).toContain('1. Chilli crab SGD 30.00 (3 ways): 3 left');
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await tapOn(b, chat, bob, 'split_claim:0', msg);
      expect(claimText()).toContain('(3 ways): Ann, Bob, 1 left');

      await orgClaim(b, chat, org, 1, msg);
      await orgClaim(b, chat, org, 2, msg);
      await tapOn(b, chat, org, 'split_claim:done', msg);
      // one share of the crab (10.00) is nobody's
      expect(stub.lastText()).toContain('"Chilli crab (share 3 of 3)"');
      expect(stub.lastText()).toContain('not claimed by anyone');
      await gtap(b, chat, org, 'split_unassigned:me');
      const summary = await reachSummary(b, chat, org);
      // 10.00 a share plus 20% for the service charge and GST: 12.00 each; the organiser has
      // the open share, the rice and the beer: 40.00 plus 8.00
      expect(summary).toContain('Ann: SGD 12.00');
      expect(summary).toContain('Bob: SGD 12.00');
      expect(summary).toContain('Your own share: SGD 48.00');
    });

    it('stops member taps at the number of shares, and lets them in when the ways are removed', async () => {
      const { b, chat, org, ann, bob, msg } = await startClaiming();
      const cy = uid++;
      NAMES[cy] = 'Cy';
      await inApp(chat, org, 0, 'ways', { n: 2 });
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await tapOn(b, chat, bob, 'split_claim:0', msg);
      await tapOn(b, chat, cy, 'split_claim:0', msg);
      expect(stub.callbackAnswers.at(-1)).toBe('All 2 shares are taken.');
      expect((await stateOf(chat)).context.claims).toEqual({ '0': [ann, bob] });

      await inApp(chat, org, 0, 'ways', { n: null });
      await tapOn(b, chat, cy, 'split_claim:0', msg);
      expect((await stateOf(chat)).context.claims).toEqual({ '0': [ann, bob, cy] });
    });

    it('counts people added in the app towards the 20 person limit for member taps too', async () => {
      const { b, chat, org, ann, msg } = await startClaiming();
      const names = Array.from({ length: 20 }, (_, i) => `P${i}`).join(', ');
      expect((await inApp(chat, org, 0, 'add', { text: names })).status).toBe(200);
      expect(((await stateOf(chat)).context.claimers ?? []).length).toBe(20);
      const more = await inApp(chat, org, 0, 'add', { text: 'One more' });
      expect(more.status).toBe(422);
      expect(more.body.error).toContain('Up to 20 people');
      await tapOn(b, chat, ann, 'split_claim:1', msg);
      expect(stub.callbackAnswers.at(-1)).toContain('Up to 20 people');
    });

    it('pays for a person added in the app and for claimers with chat QRs, and sends nothing by direct message', async () => {
      const { b, chat, org, ann, msg } = await startClaiming();
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      expect((await inApp(chat, org, 1, 'add', { text: 'Uncle Lim' })).status).toBe(200);
      await orgClaim(b, chat, org, 2, msg);
      await tapOn(b, chat, org, 'split_claim:done', msg);
      expect(stub.lastText()).not.toContain('not claimed by anyone');
      const summary = await reachSummary(b, chat, org);
      expect(summary).toContain('Uncle Lim: SGD 12.00');
      expect(summary).toContain('Ann: SGD 36.00');
      await gtap(b, chat, org, 'split_confirm');
      const photos = stub.sentPhotos.map((p) => [p.chatId, p.caption ?? '']);
      expect(photos.every(([to]) => to === String(chat))).toBe(true); // nobody gets a DM
      expect(photos.some(([, cap]) => cap!.includes('Ann'))).toBe(true);
      expect(photos.some(([, cap]) => cap!.includes('Uncle Lim'))).toBe(true);
    });
  });

  describe('a claiming that is no longer open', () => {
    const CLOSED = 'This split is no longer open';
    const timeOut = (chat: number) =>
      env.CHAT_SESSION.get(env.CHAT_SESSION.idFromName(`split-${chat}`)).fetch(
        new Request('http://localhost/reset', { method: 'POST' })
      );

    it('tells a member who taps an item or Get my QR after the claiming timed out, and takes the buttons off', async () => {
      const { b, chat, ann, bob, msg } = await startClaiming();
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await timeOut(chat);
      await tapOn(b, chat, bob, 'split_claim:1', msg);
      expect(stub.callbackAlerts.at(-1)).toContain(CLOSED);
      expect(stub.callbackAlerts.at(-1)).toContain('Send /split');
      const keyboard = () => {
        const body = stub.otherCalls.findLast((c) => c.method === 'editMessageReplyMarkup')?.body;
        const markup = body ? JSON.parse(body).reply_markup : undefined;
        return (typeof markup === 'string' ? JSON.parse(markup) : markup) as {
          inline_keyboard: unknown[];
        };
      };
      expect(keyboard().inline_keyboard.flat()).toEqual([]);
      stub.reset();
      await tapOn(b, chat, ann, 'split_claim:qr', msg);
      expect(stub.callbackAlerts.at(-1)).toContain(CLOSED);
      expect(stub.sentPhotos).toHaveLength(0); // no QR from a closed claiming
    });

    it('keeps the short notice when the claiming was closed but the split goes on', async () => {
      const { b, chat, org, ann, bob, msg } = await startClaiming();
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await tapOn(b, chat, bob, 'split_claim:1', msg);
      await orgClaim(b, chat, org, 2, msg);
      await tapOn(b, chat, org, 'split_claim:done', msg); // now at the summary
      stub.reset();
      await tapOn(b, chat, bob, 'split_claim:0', msg);
      expect(stub.callbackAnswers.at(-1)).toBe('That step is over.');
      expect(stub.callbackAlerts).toEqual([]);
    });
  });

  describe('taking the QR early', () => {
    const decode = (photo: { bytes: Uint8Array }) => {
      const { data, width, height } = bmpToRgba(photo.bytes);
      expect(hasPayNowQrLogo(data, width)).toBe(true);
      return jsQR(data, width, height)!.data;
    };
    const claimText = () =>
      stub.editedMessages.findLast((e) => e.text.startsWith('Tap the items'))!.text;
    const qr = (b: B, chat: number, user: number, msg: number) =>
      tapOn(b, chat, user, 'split_claim:qr', msg);

    it('posts the member their QR in the chat while claiming stays open, and locks their items', async () => {
      const { b, chat, org, ann, bob, msg } = await startClaiming();
      await tapOn(b, chat, ann, 'split_claim:0', msg); // the 30.00 crab alone
      await qr(b, chat, ann, msg);
      expect(stub.callbackAnswers.at(-1)).toBe('Your QR is posted in the chat.');
      const photo = stub.sentPhotos.find((p) => p.chatId === String(chat))!;
      expect(stub.sentPhotos.some((p) => p.chatId === String(ann))).toBe(false);
      // 30.00 plus 20% for the service charge and GST, whatever the others claim later
      expect(decode(photo)).toContain('540536.00');
      expect(photo.caption).toContain('SGD 36.00\nAnn');
      expect(claimText()).toContain('🔒 1. Chilli crab SGD 30.00: Ann (QR sent)');
      expect((await stateOf(chat)).step).toBe(17); // claiming is still open

      // the locked item cannot be changed by a member or by the organiser
      await tapOn(b, chat, bob, 'split_claim:0', msg);
      expect(stub.callbackAnswers.at(-1)).toContain('locked');
      await tapOn(b, chat, org, 'split_claim:0', msg);
      expect(stub.callbackAnswers.at(-1)).toContain('locked');
      expect((await stateOf(chat)).context.claims).toEqual({ '0': [ann] });
      // a second QR is refused
      await qr(b, chat, ann, msg);
      expect(stub.callbackAnswers.at(-1)).toContain('already took your QR');
      // and the member cannot add more items now
      await tapOn(b, chat, ann, 'split_claim:1', msg);
      expect(stub.callbackAnswers.at(-1)).toContain('already have their QR');
    });

    it('refuses a member who holds nothing', async () => {
      const { b, chat, ann, msg } = await startClaiming();
      await qr(b, chat, ann, msg);
      expect(stub.callbackAnswers.at(-1)).toBe('Claim an item first.');
      expect(stub.sentPhotos).toHaveLength(0);
    });

    it('posts the organiser their own QR in the chat, with their name', async () => {
      const { b, chat, org, ann, msg } = await startClaiming();
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await orgClaim(b, chat, org, 1, msg); // the 10.00 rice: 12.00 with charges
      await qr(b, chat, org, msg);
      const photo = stub.sentPhotos.find((p) => p.chatId === String(chat))!;
      expect(decode(photo)).toContain('540512.00');
      expect(photo.caption).toContain('SGD 12.00\nOlive');
    });

    it('a member who never started the bot gets the QR in the chat all the same', async () => {
      const { b, chat, bob, msg } = await startClaiming();
      stub.blockedChats.add(String(bob)); // a direct message to Bob would be refused
      await tapOn(b, chat, bob, 'split_claim:1', msg);
      await qr(b, chat, bob, msg);
      expect(stub.callbackAnswers.at(-1)).toBe('Your QR is posted in the chat.');
      expect(stub.sentPhotos.map((p) => p.chatId)).toEqual([String(chat)]);
      expect(claimText()).toContain('Bob (QR sent)');
    });

    it('the early QR carries the description that was settled before the claiming', async () => {
      const chat = -uid++;
      const [org, ann] = [uid++, uid++];
      NAMES[org] = 'Olive';
      NAMES[ann] = 'Ann';
      const b = claimBot();
      stub.reset();
      await gsay(b, chat, org, '/split_receipt');
      await gsay(b, chat, org, '91234567');
      await b.handleUpdate(photoUpdate(chat, org, 'file-1', upd++));
      await gtap(b, chat, org, 'split_scan:use');
      await gsay(b, chat, org, 'Late lunch'); // asked before the claiming starts
      await gtap(b, chat, org, 'split_how:claim');
      const msg = lastId();
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await qr(b, chat, ann, msg);
      const photo = stub.sentPhotos.find((p) => p.chatId === String(chat))!;
      expect(decode(photo)).toContain('Late lunch');
      expect(photo.caption).toContain('Late lunch\nSGD 36.00\nAnn');
    });

    it('gives the member their items back when the QR cannot be posted', async () => {
      const chat = -uid++;
      const [org, ann] = [uid++, uid++];
      NAMES[ann] = 'Ann';
      const b = createSplitBot(
        { ...env, AI: undefined } as never,
        'split-token',
        {
          botInfo: TEST_BOT_INFO,
          client: {
            fetch: async (url, init) =>
              String(url).endsWith('/sendPhoto')
                ? new Response(
                    JSON.stringify({ ok: false, error_code: 429, description: 'slow' }),
                    {
                      status: 429,
                    }
                  )
                : String(url).endsWith('/getChatMemberCount')
                  ? new Response(JSON.stringify({ ok: true, result: 7 }))
                  : stub.fetch(url, init),
          },
        },
        { reader, download: async () => new Uint8Array([1, 2, 3]) }
      );
      stub.reset();
      await gsay(b, chat, org, '/split_receipt');
      await gsay(b, chat, org, '91234567');
      await b.handleUpdate(photoUpdate(chat, org, 'file-1', upd++));
      await gtap(b, chat, org, 'split_scan:use');
      await gtap(b, chat, org, 'split_skip_description');
      await gtap(b, chat, org, 'split_how:claim');
      const msg = lastId();
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await qr(b, chat, ann, msg);
      expect(stub.callbackAnswers.at(-1)).toContain('could not post the QR');
      expect((await stateOf(chat)).context).not.toHaveProperty(`served.${ann}`);
      await tapOn(b, chat, ann, 'split_claim:1', msg); // not locked: she can still change her items
      expect(stub.callbackAnswers.at(-1)).not.toContain('already have their QR');
    });

    it('uses the amount as sent at Done, does not send a second QR, and the amounts add up', async () => {
      const { b, chat, org, ann, bob, msg } = await startClaiming();
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await qr(b, chat, ann, msg); // 36.00
      await tapOn(b, chat, bob, 'split_claim:1', msg); // 12.00 with charges
      await orgClaim(b, chat, org, 2, msg); // the beer: 24.00
      await tapOn(b, chat, org, 'split_claim:done', msg);
      const summary = await reachSummary(b, chat, org);
      expect(summary).toContain('Ann: SGD 36.00 (QR already sent)');
      expect(summary).toContain('Bob: SGD 12.00');
      expect(summary).toContain('Your own share: SGD 24.00');
      stub.sentPhotos.length = 0;
      await gtap(b, chat, org, 'split_confirm');
      const amounts = stub.sentPhotos.map((p) => decode(p));
      expect(stub.sentPhotos.every((p) => p.chatId === String(chat))).toBe(true);
      expect(amounts).toHaveLength(2); // Bob (12.00) and the organiser (24.00): Ann already has hers
      expect(amounts.some((a) => a.includes('540536.00'))).toBe(false);
      expect(amounts.some((a) => a.includes('540512.00'))).toBe(true);
      expect(amounts.some((a) => a.includes('540524.00'))).toBe(true);
      expect(stub.sentMessages.some((m) => m.text.includes('Already sent their QR: Ann'))).toBe(
        true
      );
    });

    it('shares unclaimed items only with members whose amount is not fixed', async () => {
      const { b, chat, org, ann, bob, msg } = await startClaiming();
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await qr(b, chat, ann, msg); // fixed at 36.00
      await tapOn(b, chat, bob, 'split_claim:1', msg);
      await tapOn(b, chat, org, 'split_claim:done', msg); // the beer is unclaimed
      const buttons = (
        stub.sentMessages.at(-1)!.replyMarkup as {
          inline_keyboard: Array<Array<{ callback_data: string }>>;
        }
      ).inline_keyboard
        .flat()
        .map((k) => k.callback_data);
      expect(buttons).toContain('split_unassigned:even');
      await gtap(b, chat, org, 'split_unassigned:even');
      const summary = await reachSummary(b, chat, org);
      // Bob alone takes the 20.00 beer: 10.00 + 20.00 plus 20% = 36.00; Ann stays at 36.00
      expect(summary).toContain('Ann: SGD 36.00 (QR already sent)');
      expect(summary).toContain('Bob: SGD 36.00');
    });

    it('does not offer an even share when everyone who claimed has their QR', async () => {
      const { b, chat, org, ann, bob, msg } = await startClaiming();
      await tapOn(b, chat, ann, 'split_claim:0', msg);
      await tapOn(b, chat, bob, 'split_claim:1', msg);
      await qr(b, chat, ann, msg);
      await qr(b, chat, bob, msg);
      await tapOn(b, chat, org, 'split_claim:done', msg);
      const buttons = (
        stub.sentMessages.at(-1)!.replyMarkup as {
          inline_keyboard: Array<Array<{ callback_data: string }>>;
        }
      ).inline_keyboard
        .flat()
        .map((k) => k.callback_data);
      expect(buttons).toEqual(['split_unassigned:me', 'split_claim:keep']);
      await gtap(b, chat, org, 'split_unassigned:me');
      const summary = await reachSummary(b, chat, org);
      expect(summary).toContain('Ann: SGD 36.00 (QR already sent)');
      expect(summary).toContain('Bob: SGD 12.00 (QR already sent)');
      expect(summary).toContain('Your own share: SGD 24.00');
    });
  });
});
