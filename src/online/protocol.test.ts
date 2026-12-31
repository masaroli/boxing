import { describe, expect, it } from 'vitest';
import { ROSTER } from '../art/skins';
import { createMatch } from '../engine/matchEngine';
import {
  buildInviteUrl,
  generateRoomCode,
  isValidSkinId,
  MAX_NICKNAME_LENGTH,
  normalizeRoomCode,
  parseClientMessage,
  parseInviteRoomCode,
  parseQueueClientMessage,
  parseQueueServerMessage,
  parseServerMessage,
  parseSessionToken,
  pickContrastingSkinId,
  RECONNECT_GRACE_SECONDS,
  resolveDisplayNickname,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  ROSTER_SKIN_IDS,
  sanitizeNickname,
  SELECT_COUNTDOWN_SECONDS,
  serializeMessage,
  type ClientMessage,
  type MatchResult,
  type QueueClientMessage,
  type QueueServerMessage,
  type ServerMessage,
} from './protocol';

describe('online protocol', () => {
  describe('room codes', () => {
    it('generates 4-character uppercase codes excluding ambiguous O, 0, I, 1', () => {
      expect(ROOM_CODE_LENGTH).toBe(4);
      expect(ROOM_CODE_ALPHABET).not.toMatch(/[O0I1]/);

      for (let i = 0; i < 64; i++) {
        const code = generateRoomCode(() => ((i * 7 + 3) % 32) / 32);
        expect(code).toHaveLength(4);
        for (const ch of code) {
          expect(ROOM_CODE_ALPHABET).toContain(ch);
        }
      }
    });

    it('normalizes valid room codes and rejects ambiguous or wrong-length codes', () => {
      expect(normalizeRoomCode(' ab2c ')).toBe('AB2C');
      expect(normalizeRoomCode('WXYZ')).toBe('WXYZ');
      expect(normalizeRoomCode('AB0C')).toBeNull();
      expect(normalizeRoomCode('ABOC')).toBeNull();
      expect(normalizeRoomCode('AB1C')).toBeNull();
      expect(normalizeRoomCode('ABIC')).toBeNull();
      expect(normalizeRoomCode('ABC')).toBeNull();
      expect(normalizeRoomCode('ABCDE')).toBeNull();
      expect(normalizeRoomCode('')).toBeNull();
    });

    it('parses and builds shareable ?room=ABCD invite links', () => {
      expect(parseInviteRoomCode('?room=ab2c')).toBe('AB2C');
      expect(parseInviteRoomCode('?foo=1&room=WXYZ')).toBe('WXYZ');
      expect(parseInviteRoomCode('?room=0000')).toBeNull();
      expect(parseInviteRoomCode('')).toBeNull();

      expect(buildInviteUrl('https://boxing.example.com', '/', 'K9M2')).toBe(
        'https://boxing.example.com/?room=K9M2',
      );
    });
  });

  describe('nicknames', () => {
    it('sanitizes nicknames to uppercase ASCII up to 12 chars and falls back to P1/P2 when blank', () => {
      expect(MAX_NICKNAME_LENGTH).toBe(12);
      expect(sanitizeNickname('  iron_mike!@# ')).toBe('IRON_MIKE');
      expect(sanitizeNickname('kid-dynamite-99')).toBe('KID-DYNAMITE');
      expect(sanitizeNickname('   $$$  ')).toBe('');

      expect(resolveDisplayNickname('  mac  ', 'left')).toBe('MAC');
      expect(resolveDisplayNickname('', 'left')).toBe('P1');
      expect(resolveDisplayNickname('   ', 'right')).toBe('P2');
    });
  });

  describe('client message parsing', () => {
    it('round-trips valid input, nickname, cursor, and fighter-lock messages', () => {
      const messages: ClientMessage[] = [
        {
          type: 'input',
          seq: 12,
          input: { moveX: -1, moveY: 1, punch: true },
        },
        { type: 'set_nickname', nickname: 'IRON MIKE' },
        { type: 'select_cursor', skinId: '03' },
        { type: 'select_lock', skinId: '06' },
        { type: 'ping', sentAt: 123456 },
        { type: 'forfeit' },
        { type: 'post_match_action', action: 'rematch' },
        { type: 'post_match_action', action: 'change-fighter' },
        { type: 'post_match_action', action: 'leave' },
      ];
      for (const msg of messages) {
        expect(parseClientMessage(serializeMessage(msg))).toEqual(msg);
      }
      expect(SELECT_COUNTDOWN_SECONDS).toBe(20);
      expect(RECONNECT_GRACE_SECONDS).toBe(5);
      expect(parseSessionToken('tok-abc_123')).toBe('tok-abc_123');
      expect(parseSessionToken('')).toBeUndefined();
      expect(parseSessionToken('   ')).toBeUndefined();
      expect(ROSTER_SKIN_IDS).toEqual(ROSTER.map((skin) => skin.id));
      for (const id of ROSTER_SKIN_IDS) {
        expect(isValidSkinId(id)).toBe(true);
        const contrast = pickContrastingSkinId(id);
        expect(isValidSkinId(contrast)).toBe(true);
        expect(contrast).not.toBe(id);
      }
    });

    it('rejects malformed JSON, unknown types, invalid skin IDs, and out-of-range axes', () => {
      expect(parseClientMessage('{bad')).toBeNull();
      expect(parseClientMessage(JSON.stringify({ type: 'unknown' }))).toBeNull();
      expect(parseClientMessage(JSON.stringify({ type: 'select_cursor', skinId: '99' }))).toBeNull();
      expect(parseClientMessage(JSON.stringify({ type: 'select_lock', skinId: '' }))).toBeNull();
      expect(parseClientMessage(JSON.stringify({ type: 'set_nickname', nickname: 123 }))).toBeNull();
      expect(parseClientMessage(JSON.stringify({ type: 'ping', sentAt: -5 }))).toBeNull();
      expect(parseClientMessage(JSON.stringify({ type: 'ping', sentAt: 'now' }))).toBeNull();
      expect(parseClientMessage(JSON.stringify({ type: 'post_match_action', action: 'bogus' }))).toBeNull();
      expect(
        parseClientMessage(
          JSON.stringify({ type: 'input', seq: -1, input: { moveX: 0, moveY: 0, punch: false } }),
        ),
      ).toBeNull();
      expect(
        parseClientMessage(
          JSON.stringify({ type: 'input', seq: 1, input: { moveX: 2, moveY: 0, punch: false } }),
        ),
      ).toBeNull();
      expect(
        parseClientMessage(
          JSON.stringify({ type: 'input', seq: 1, input: { moveX: 0, moveY: 0, punch: 'yes' } }),
        ),
      ).toBeNull();
    });
  });

  describe('server message parsing', () => {
    it('round-trips welcome, room_state, snapshot, match_end, and error messages', () => {
      const state = createMatch({ seed: 42 });
      const result: MatchResult = {
        roomCode: 'ABCD',
        leftSkinId: '01',
        rightSkinId: '02',
        leftNickname: 'MAC',
        rightNickname: 'P2',
        leftScore: 50,
        rightScore: 12,
        outcome: { winner: 'left', reason: 'ko' },
        durationTicks: 1400,
      };

      const messages: ServerMessage[] = [
        {
          type: 'welcome',
          roomCode: 'ABCD',
          seat: 'left',
          phase: 'waiting',
          sessionToken: 'seat-tok-1',
          leftSkinId: '01',
          rightSkinId: '02',
        },
        {
          type: 'room_state',
          roomCode: 'ABCD',
          phase: 'selecting',
          connectedSeats: ['left', 'right'],
          leftSkinId: '01',
          rightSkinId: '05',
          seats: {
            left: { connected: true, nickname: 'MAC', cursorSkinId: '01', lockedSkinId: '01' },
            right: { connected: true, nickname: '', cursorSkinId: '05', lockedSkinId: null },
          },
          selectSecondsRemaining: 17,
          reconnectingSeat: null,
          reconnectSecondsRemaining: null,
          postMatchVotes: { left: 'rematch', right: null },
          opponentLeft: false,
        },
        {
          type: 'snapshot',
          tick: 2,
          state,
          events: [{ type: 'bell', tick: 90 }],
          lastProcessedSeq: { left: 4, right: 3 },
        },
        {
          type: 'match_end',
          result,
          state,
          events: [{ type: 'match-ended', outcome: { winner: 'left', reason: 'ko' }, tick: 1400 }],
          lastProcessedSeq: { left: 99, right: 88 },
        },
        {
          type: 'match_end',
          result: { ...result, outcome: { winner: 'right', reason: 'disconnect' } },
          state,
          events: [],
          lastProcessedSeq: { left: 99, right: 88 },
        },
        {
          type: 'error',
          code: 'ROOM_FULL',
          message: 'Room is already full.',
        },
        {
          type: 'pong',
          sentAt: 123456,
        },
      ];

      for (const message of messages) {
        expect(parseServerMessage(serializeMessage(message))).toEqual(message);
      }
    });

    it('rejects malformed, version-mismatched, or structurally invalid server payloads', () => {
      expect(parseServerMessage('not json')).toBeNull();
      expect(parseServerMessage(JSON.stringify({ v: 999, type: 'error', code: 'ROOM_FULL', message: 'Full' }))).toBeNull();
      expect(parseServerMessage(JSON.stringify({ type: 'error', code: 'BOGUS' }))).toBeNull();
      expect(parseServerMessage(JSON.stringify({ type: 'welcome', seat: 'center' }))).toBeNull();
      expect(
        parseServerMessage(
          JSON.stringify({
            type: 'snapshot',
            tick: 1,
            state: {},
            events: [],
            lastProcessedSeq: { left: 0, right: 0 },
          }),
        ),
      ).toBeNull();
    });
  });

  describe('quickmatch queue messages', () => {
    it('round-trips queue client and server messages and rejects malformed payloads', () => {
      const cancel: QueueClientMessage = { type: 'queue_cancel' };
      expect(parseQueueClientMessage(serializeMessage(cancel))).toEqual(cancel);
      expect(parseQueueClientMessage(JSON.stringify({ type: 'unknown' }))).toBeNull();

      const serverMessages: QueueServerMessage[] = [
        { type: 'queued', position: 1 },
        { type: 'matched', roomCode: 'ABCD', seat: 'left' },
        { type: 'queue_error', code: 'MATCHMAKING_FAILED', message: 'Could not create match.' },
      ];
      for (const msg of serverMessages) {
        expect(parseQueueServerMessage(serializeMessage(msg))).toEqual(msg);
      }

      expect(parseQueueServerMessage(JSON.stringify({ type: 'matched', roomCode: '0000', seat: 'left' }))).toBeNull();
      expect(parseQueueServerMessage(JSON.stringify({ type: 'queued', position: 0 }))).toBeNull();
      expect(parseQueueServerMessage(JSON.stringify({ v: 99, type: 'queued', position: 1 }))).toBeNull();
    });
  });
});
