import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { SfxId, SoundEngine } from '../audio/soundEngine';
import { READY_LOCK_TICKS, ROUND_DURATION_TICKS } from '../engine/matchEngine';
import { BoxingRoomCore, type RoomSocket } from '../../worker/boxingRoomCore';
import {
  createWebSocketOnlineClient,
  type ClientWebSocketLike,
} from './onlineClient';
import { normalizeRoomCode, type MatchResult } from './protocol';

function createMockAudioEngine() {
  const sfxLog: SfxId[] = [];
  const engine: SoundEngine = {
    unlock: vi.fn(),
    setMuted: vi.fn(),
    startIntroTrack: vi.fn(),
    stopIntroTrack: vi.fn(),
    playSfx: vi.fn((id: SfxId) => {
      sfxLog.push(id);
    }),
    dispose: vi.fn(),
  };
  return { engine, sfxLog };
}

function createMockCanvasContext(): CanvasRenderingContext2D {
  return {
    imageSmoothingEnabled: false,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    putImageData: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

/**
 * In-memory bridge connecting createWebSocketOnlineClient directly to real BoxingRoomCore instances.
 */
function createInMemoryRoomServer(onMatchResult?: (result: MatchResult) => void) {
  const rooms = new Map<string, { core: BoxingRoomCore; tick: (() => void) | null }>();
  let nextCodeIndex = 0;
  const allocatedCodes = ['ABCD', 'WXYZ', 'K9M2'];

  const getOrCreateEntry = (code: string) => {
    let entry = rooms.get(code);
    if (!entry) {
      const box = { tick: null as (() => void) | null, core: null as unknown as BoxingRoomCore };
      box.core = new BoxingRoomCore({
        startLoop(onTick) {
          box.tick = onTick;
        },
        stopLoop() {
          box.tick = null;
        },
        onMatchResult,
        seed: 11,
      });
      rooms.set(code, box);
      entry = box;
    }
    return entry;
  };

  const makeClient = () =>
    createWebSocketOnlineClient({
      baseOrigin: 'http://localhost:5173',
      fetchFn: async (input) => {
        if (input === '/api/rooms') {
          const roomCode = allocatedCodes[nextCodeIndex++];
          const entry = getOrCreateEntry(roomCode);
          entry.core.init(roomCode);
          return {
            ok: true,
            status: 201,
            json: async () => ({ roomCode }),
          };
        }
        return { ok: false, status: 404, json: async () => ({ error: 'NOT_FOUND' }) };
      },
      createSocket: (url) => {
        const parsedUrl = new URL(url);
        const rawCode = parsedUrl.pathname.split('/').pop() ?? '';
        const code = normalizeRoomCode(rawCode) ?? rawCode;
        const entry = getOrCreateEntry(code);

        const clientWs: ClientWebSocketLike = {
          readyState: 0,
          onopen: null,
          onmessage: null,
          onerror: null,
          onclose: null,
          send(data: string) {
            entry.core.handleMessage(serverSocket, data);
          },
          close(closeCode = 1000, reason = '') {
            if (clientWs.readyState === 3) return;
            (clientWs as { readyState: number }).readyState = 3;
            entry.core.disconnect(serverSocket);
            clientWs.onclose?.({ code: closeCode, reason });
          },
        };

        const serverSocket: RoomSocket = {
          send(payload: string) {
            clientWs.onmessage?.({ data: payload });
          },
          close(closeCode = 1000, reason = '') {
            if (clientWs.readyState === 3) return;
            (clientWs as { readyState: number }).readyState = 3;
            clientWs.onclose?.({ code: closeCode, reason });
          },
        };

        queueMicrotask(() => {
          if (clientWs.readyState === 3) return;
          (clientWs as { readyState: number }).readyState = 1;
          clientWs.onopen?.();
          entry.core.connect(serverSocket);
        });

        return clientWs;
      },
    });

  const advanceRoomTicks = (code: string, ticks: number) => {
    const entry = rooms.get(code);
    if (!entry) return;
    for (let i = 0; i < ticks; i++) {
      if (!entry.tick) break;
      entry.tick();
    }
  };

  return { makeClient, advanceRoomTicks };
}

describe('Online Room End-to-End Flow', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(createMockCanvasContext());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('plays a complete 2-player online bout with bell SFX once, live inputs, and terminal MatchResult', async () => {
    const onMatchResult = vi.fn();
    const server = createInMemoryRoomServer(onMatchResult);
    const p1Client = server.makeClient();
    const p2Client = server.makeClient();
    const p3Client = server.makeClient();
    const { engine: audioEngine, sfxLog } = createMockAudioEngine();

    render(<App audioEngine={audioEngine} onlineClient={p1Client} />);

    // Enter Online Room tracer-bullet screen
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('button', { name: /online room/i }));

    // Host creates room ABCD
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('online-room-code')).toHaveTextContent('ABCD');
    expect(screen.getByText(/waiting for rival/i)).toBeInTheDocument();

    // Guest joins room ABCD -> match starts with READY — FIGHT!
    await act(async () => {
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('ring-canvas')).toBeInTheDocument();
    expect(screen.getByText(/ready — fight!/i)).toBeInTheDocument();

    // Third player attempting to join gets ROOM_FULL without disrupting active players
    await act(async () => {
      await p3Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(p3Client.getState().errorCode).toBe('ROOM_FULL');

    // Step through 90-tick ready lock -> bell SFX plays exactly once
    act(() => {
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
    });
    expect(sfxLog.filter((id) => id === 'bell')).toHaveLength(1);

    // P1 moves via keyboard and triggers rAF sampling
    act(() => {
      fireEvent.keyDown(window, { code: 'KeyD', key: 'd' });
      vi.advanceTimersByTime(34);
      server.advanceRoomTicks('ABCD', 10);
    });
    expect(p1Client.getState().matchState?.left.x).toBeGreaterThan(60);

    // Complete round to timeout -> DRAW overlay and MatchResult emitted
    act(() => {
      server.advanceRoomTicks('ABCD', ROUND_DURATION_TICKS);
    });
    expect(screen.getByText('DRAW')).toBeInTheDocument();
    expect(onMatchResult).toHaveBeenCalledTimes(1);
    expect(onMatchResult.mock.calls[0][0]).toMatchObject({
      roomCode: 'ABCD',
      outcome: { reason: 'draw' },
    });

    act(() => {
      p2Client.disconnect();
      p3Client.disconnect();
    });
  });

  it('triggers punch SFX and Batman streak callout from authoritative server events without duplicate playback', async () => {
    const server = createInMemoryRoomServer();
    const p1Client = server.makeClient();
    const p2Client = server.makeClient();
    const { engine: audioEngine, sfxLog } = createMockAudioEngine();

    render(<App audioEngine={audioEngine} onlineClient={p1Client} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('button', { name: /online room/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    // Clear READY lock, walk P1 up to idle P2 and angle slightly off-center to slip past passive glove guard
    act(() => {
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
      p1Client.sendInput({ moveX: 1, moveY: -1, punch: false });
      server.advanceRoomTicks('ABCD', 8);
      p1Client.sendInput({ moveX: 1, moveY: 0, punch: false });
      server.advanceRoomTicks('ABCD', 30);
    });

    for (let hit = 0; hit < 16; hit++) {
      act(() => {
        // Re-align vertically slightly off-center (toward center of ring when rival hits top/bottom ropes)
        const state = p1Client.getState().matchState;
        const targetY = state ? state.right.y + (state.right.y < 100 ? 8 : -8) : 100;
        const dy = state ? targetY - state.left.y : 0;
        const moveY = dy > 2 ? 1 : dy < -2 ? -1 : 0;
        p1Client.sendInput({ moveX: 1, moveY, punch: false });
        server.advanceRoomTicks('ABCD', 18);
        p1Client.sendInput({ moveX: 1, moveY: 0, punch: true });
        server.advanceRoomTicks('ABCD', 4);
        p1Client.sendInput({ moveX: 1, moveY: 0, punch: false });
        server.advanceRoomTicks('ABCD', 18);
        vi.advanceTimersByTime(34);
      });
      if (screen.queryByTestId('streak-callout')) {
        break;
      }
    }

    expect(screen.getByTestId('streak-callout')).toHaveTextContent('Flurry!');
    expect(sfxLog.filter((id) => id === 'streak-flurry')).toHaveLength(1);
    expect(sfxLog.some((id) => id === 'jab' || id === 'power')).toBe(true);

    act(() => {
      p2Client.disconnect();
    });
  });

  it('shows ROOM NOT FOUND when joining an uncreated room code and does not hijack arrow keys in the input', async () => {
    const server = createInMemoryRoomServer();
    const guestClient = server.makeClient();

    render(<App onlineClient={guestClient} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('button', { name: /online room/i }));

    const input = screen.getByLabelText(/room code/i);
    const arrowEvent = new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', cancelable: true });
    input.dispatchEvent(arrowEvent);
    expect(arrowEvent.defaultPrevented).toBe(false);

    fireEvent.change(input, { target: { value: 'ZZZZ' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /join room/i }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('online-room-error')).toHaveTextContent('ROOM NOT FOUND');
  });
});
