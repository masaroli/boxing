import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { SfxId, SoundEngine } from '../audio/soundEngine';
import { READY_LOCK_TICKS, ROUND_DURATION_TICKS } from '../engine/matchEngine';
import { PREFERENCES_STORAGE_KEY } from '../storage/preferences';
import { BoxingRoomCore, type RoomSocket } from '../../worker/boxingRoomCore';
import { MatchmakingQueueCore } from '../../worker/matchmakingQueueCore';
import {
  createWebSocketOnlineClient,
  type ClientWebSocketLike,
} from './onlineClient';
import {
  normalizeRoomCode,
  parsePreferredSeat,
  parseSessionToken,
  RECONNECT_GRACE_SECONDS,
  type MatchResult,
} from './protocol';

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
  const rooms = new Map<
    string,
    {
      core: BoxingRoomCore;
      tick: (() => void) | null;
      selectTick: (() => void) | null;
      reconnectTick: (() => void) | null;
      seatSockets: Partial<Record<'left' | 'right', { clientWs: ClientWebSocketLike; serverSocket: RoomSocket }>>;
    }
  >();
  let nextCodeIndex = 0;
  const allocatedCodes = ['ABCD', 'WXYZ', 'K9M2', 'R7T8'];

  const getOrCreateEntry = (code: string) => {
    let entry = rooms.get(code);
    if (!entry) {
      const box = {
        tick: null as (() => void) | null,
        selectTick: null as (() => void) | null,
        reconnectTick: null as (() => void) | null,
        seatSockets: {} as Partial<
          Record<'left' | 'right', { clientWs: ClientWebSocketLike; serverSocket: RoomSocket }>
        >,
        core: null as unknown as BoxingRoomCore,
      };
      box.core = new BoxingRoomCore({
        startLoop(onTick) {
          box.tick = onTick;
        },
        stopLoop() {
          box.tick = null;
        },
        startSelectTimer(onSecond) {
          box.selectTick = onSecond;
        },
        stopSelectTimer() {
          box.selectTick = null;
        },
        startReconnectTimer(onSecond) {
          box.reconnectTick = onSecond;
        },
        stopReconnectTimer() {
          box.reconnectTick = null;
        },
        onMatchResult,
        seed: 11,
      });
      rooms.set(code, box);
      entry = box;
    }
    return entry;
  };

  const allocateNextRoom = (): string | null => {
    const roomCode = allocatedCodes[nextCodeIndex++];
    if (!roomCode) return null;
    const entry = getOrCreateEntry(roomCode);
    entry.core.init(roomCode);
    return roomCode;
  };

  const queue = new MatchmakingQueueCore({
    allocateRoom: async () => allocateNextRoom(),
  });

  const makeClient = () =>
    createWebSocketOnlineClient({
      baseOrigin: 'http://localhost:5173',
      fetchFn: async (input) => {
        if (input === '/api/rooms') {
          const roomCode = allocateNextRoom();
          if (!roomCode) {
            return { ok: false, status: 503, json: async () => ({ error: 'ALLOC_FAILED' }) };
          }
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

        const createPairedSocket = (handlers: {
          onOpen: (serverSocket: RoomSocket) => void;
          onMessage: (serverSocket: RoomSocket, data: string) => void;
          onDisconnect: (serverSocket: RoomSocket) => void;
        }): ClientWebSocketLike => {
          const clientWs: ClientWebSocketLike = {
            readyState: 0,
            onopen: null,
            onmessage: null,
            onerror: null,
            onclose: null,
            send(data: string) {
              handlers.onMessage(serverSocket, data);
            },
            close(closeCode = 1000, reason = '') {
              if (clientWs.readyState === 3) return;
              (clientWs as { readyState: number }).readyState = 3;
              handlers.onDisconnect(serverSocket);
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
            isOpen: () => clientWs.readyState === 1,
          };

          queueMicrotask(() => {
            if (clientWs.readyState === 3) return;
            (clientWs as { readyState: number }).readyState = 1;
            clientWs.onopen?.();
            handlers.onOpen(serverSocket);
          });

          return clientWs;
        };

        let createdClientWs!: ClientWebSocketLike;
        const bindRoomSocket = (ws: ClientWebSocketLike) => {
          createdClientWs = ws;
          return ws;
        };

        if (parsedUrl.pathname === '/ws/quickmatch') {
          return createPairedSocket({
            onOpen: (serverSocket) => queue.enqueue(serverSocket),
            onMessage: (serverSocket, data) => queue.handleMessage(serverSocket, data),
            onDisconnect: (serverSocket) => queue.disconnect(serverSocket),
          });
        }

        const rawCode = parsedUrl.pathname.split('/').pop() ?? '';
        const code = normalizeRoomCode(rawCode) ?? rawCode;
        const preferredSeat = parsePreferredSeat(parsedUrl.searchParams.get('seat'));
        const sessionToken = parseSessionToken(parsedUrl.searchParams.get('token'));
        const entry = getOrCreateEntry(code);

        return bindRoomSocket(
          createPairedSocket({
            onOpen: (serverSocket) => {
              const seat = entry.core.connect(serverSocket, { preferredSeat, sessionToken });
              if (seat) {
                entry.seatSockets[seat] = { clientWs: createdClientWs, serverSocket };
              }
            },
            onMessage: (serverSocket, data) => entry.core.handleMessage(serverSocket, data),
            onDisconnect: (serverSocket) => entry.core.disconnect(serverSocket),
          }),
        );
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

  const advanceSelectSeconds = (code: string, seconds: number) => {
    const entry = rooms.get(code);
    if (!entry) return;
    for (let i = 0; i < seconds; i++) {
      if (!entry.selectTick) break;
      entry.selectTick();
    }
  };

  const advanceReconnectSeconds = (code: string, seconds: number) => {
    const entry = rooms.get(code);
    if (!entry) return;
    for (let i = 0; i < seconds; i++) {
      if (!entry.reconnectTick) break;
      entry.reconnectTick();
    }
  };

  const dropRoomSocket = (code: string, seat: 'left' | 'right') => {
    const pair = rooms.get(code)?.seatSockets[seat];
    if (!pair) return;
    pair.clientWs.close(1006, 'Simulated network drop');
  };

  return {
    makeClient,
    advanceRoomTicks,
    advanceSelectSeconds,
    advanceReconnectSeconds,
    dropRoomSocket,
  };
}

describe('Online Room End-to-End Flow', () => {
  const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
    vi.useFakeTimers();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(createMockCanvasContext());
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
    if (originalClipboardDescriptor) {
      Object.defineProperty(navigator, 'clipboard', originalClipboardDescriptor);
    } else {
      delete (navigator as unknown as Record<string, unknown>).clipboard;
    }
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

    // Enter Online Lobby via Screen 1's 3-row pixel menu (ONLINE FIGHT)
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    // Host creates room ABCD
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('online-room-code')).toHaveTextContent('ABCD');
    expect(screen.getByText(/waiting for rival/i)).toBeInTheDocument();

    // Guest joins room ABCD -> both enter live 2-player Character Select lobby
    await act(async () => {
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('select-countdown')).toHaveTextContent('20');

    // Both players lock in fighters -> match starts with READY — FIGHT!
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /lock fighter/i }));
      p2Client.lockFighter('05');
    });

    expect(screen.getByTestId('ring-canvas')).toBeInTheDocument();
    expect(screen.getByText(/ready — fight!/i)).toBeInTheDocument();
    // Blank nicknames default cleanly to P1 / P2 above scores on the Online Ring HUD
    expect(screen.getByTestId('hud-name-left')).toHaveTextContent('P1');
    expect(screen.getByTestId('hud-name-right')).toHaveTextContent('P2');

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
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /lock fighter/i }));
      p2Client.lockFighter('05');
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

  it('shows ROOM NOT FOUND and ROOM FULL errors in the lobby and does not hijack arrow keys in inputs', async () => {
    const server = createInMemoryRoomServer();
    const hostClient = server.makeClient();
    const guest1 = server.makeClient();
    const guest2 = server.makeClient();

    render(<App onlineClient={guest2} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    const input = screen.getByLabelText(/join code/i);
    const arrowEvent = new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', cancelable: true });
    input.dispatchEvent(arrowEvent);
    expect(arrowEvent.defaultPrevented).toBe(false);

    // Short / invalid 4-char code validation fails inline without calling server
    fireEvent.change(input, { target: { value: 'AB' } });
    fireEvent.click(screen.getByRole('button', { name: /^join$/i }));
    expect(screen.getByTestId('online-room-error')).toHaveTextContent('ROOM NOT FOUND');

    // Editing the input clears the error instead of resurrecting stale errors
    fireEvent.change(input, { target: { value: 'ZZZZ' } });
    expect(screen.queryByTestId('online-room-error')).not.toBeInTheDocument();

    // Non-existent room code -> ROOM NOT FOUND
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^join$/i }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId('online-room-error')).toHaveTextContent('ROOM NOT FOUND');

    // Fill room ABCD with host + guest1, then guest2 tries to join -> ROOM FULL
    await act(async () => {
      await hostClient.createRoom();
      await Promise.resolve();
      await Promise.resolve();
      await guest1.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    fireEvent.change(input, { target: { value: 'ABCD' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^join$/i }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId('online-room-error')).toHaveTextContent('ROOM FULL');

    // Typing after a server error dismisses it cleanly
    fireEvent.change(input, { target: { value: 'WXYZ' } });
    expect(screen.queryByTestId('online-room-error')).not.toBeInTheDocument();

    act(() => {
      hostClient.disconnect();
      guest1.disconnect();
    });
  });

  it('shows connection error inline on server failure without leaving the lobby stuck', async () => {
    const failingClient = createWebSocketOnlineClient({
      baseOrigin: 'http://localhost:5173',
      fetchFn: async () => {
        throw new Error('network down');
      },
    });

    render(<App onlineClient={failingClient} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
    });

    expect(screen.getByTestId('online-room-error')).toHaveTextContent(/unable to reach/i);
    expect(screen.getByRole('button', { name: /create room/i })).not.toBeDisabled();
  });

  it('Screen 1 has 3-row menu (1P VS CPU, ONLINE FIGHT, OPTIONS), persists nickname, and copies ?room= invite link', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const server = createInMemoryRoomServer();
    const client = server.makeClient();
    const { unmount } = render(<App onlineClient={client} />);

    // Unlock Screen 1 and check all 3 pure-pixel menu rows
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    const items = screen.getAllByRole('menuitem');
    expect(items.map((el) => el.getAttribute('aria-label'))).toEqual([
      '1P vs CPU',
      'Online Fight',
      'Options',
    ]);

    // Navigate via ArrowDown + Enter to ONLINE FIGHT
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'Enter' });

    // Lobby shows Nickname, Quickmatch, Create Room, Join Code, Back
    const nickInput = screen.getByLabelText(/nickname/i);
    expect(screen.getByRole('button', { name: /quickmatch/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create room/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/join code/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^back$/i })).toBeInTheDocument();

    // Typing multi-word nicknames preserves trailing spaces during editing and trims on blur
    fireEvent.change(nickInput, { target: { value: 'LITTLE ' } });
    expect(nickInput).toHaveValue('LITTLE ');
    fireEvent.change(nickInput, { target: { value: 'iron_mike!@#' } });
    fireEvent.blur(nickInput);
    expect(nickInput).toHaveValue('IRON_MIKE');
    const saved = JSON.parse(window.localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? '{}');
    expect(saved.nickname).toBe('IRON_MIKE');

    // Create Room and tap 1-tap COPY INVITE LINK
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId('online-room-code')).toHaveTextContent('ABCD');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /copy invite link/i }));
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/?room=ABCD`);
    expect(screen.getByRole('button', { name: /link copied!/i })).toBeInTheDocument();

    // Cancel room & return to title, then reload to confirm nickname persists
    fireEvent.click(screen.getByRole('button', { name: /cancel room/i }));
    fireEvent.click(screen.getByRole('button', { name: /^back$/i }));
    expect(screen.getByRole('menuitem', { name: /online fight/i })).toBeInTheDocument();

    unmount();
    render(<App onlineClient={server.makeClient()} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));
    expect(screen.getByLabelText(/nickname/i)).toHaveValue('IRON_MIKE');
  });

  it('deep-links ?room=ABCD through the PRESS START audio-unlock gate and joins automatically on tap', async () => {
    const server = createInMemoryRoomServer();
    const hostClient = server.makeClient();
    const guestClient = server.makeClient();
    const { engine: audioEngine } = createMockAudioEngine();

    // Host allocates room ABCD first
    await act(async () => {
      await hostClient.createRoom();
      await Promise.resolve();
      await Promise.resolve();
    });

    // Guest lands directly on /?room=ABCD
    window.history.replaceState(null, '', '/?room=ABCD');
    render(<App audioEngine={audioEngine} onlineClient={guestClient} />);

    // Shows JOINING ROOM ABCD badge on the PRESS START gate before audio unlock
    expect(screen.getByTestId('invite-gate-badge')).toHaveTextContent('JOINING ROOM ABCD');
    expect(audioEngine.unlock).not.toHaveBeenCalled();

    // Tapping PRESS START unlocks Web Audio, clears ?room=, and connects straight into room ABCD's 2P Character Select
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /press start/i }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(audioEngine.unlock).toHaveBeenCalledTimes(1);
    expect(window.location.search).toBe('');
    expect(screen.getByTestId('select-countdown')).toHaveTextContent('20');

    act(() => {
      hostClient.lockFighter('01');
      fireEvent.click(screen.getByRole('button', { name: /lock fighter/i }));
    });
    expect(screen.getByTestId('ring-canvas')).toBeInTheDocument();

    act(() => {
      hostClient.disconnect();
      guestClient.disconnect();
    });
  });

  it('Quickmatch searches with a live elapsed timer, cancels cleanly, and pairs two searchers into live 2P Character Select', async () => {
    const server = createInMemoryRoomServer();
    const p1Client = server.makeClient();
    const p2Client = server.makeClient();

    render(<App onlineClient={p1Client} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    // Enter Quickmatch -> shows SEARCHING FOR RIVAL... and live timer 0:00 -> 0:03
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /quickmatch/i }));
      await Promise.resolve();
    });
    expect(screen.getByText(/searching for rival/i)).toBeInTheDocument();
    expect(screen.getByTestId('quickmatch-timer')).toHaveTextContent('0:00');

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId('quickmatch-timer')).toHaveTextContent('0:03');

    // Cancel returns cleanly to lobby options
    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(screen.getByRole('button', { name: /quickmatch/i })).toBeInTheDocument();

    // Re-enter Quickmatch with both players -> pairs into allocated room and enters live Character Select
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /quickmatch/i }));
      await Promise.resolve();
      p2Client.startQuickmatch();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('select-countdown')).toHaveTextContent('20');
    expect(p1Client.getState().seat).toBe('left');
    expect(p2Client.getState().seat).toBe('right');

    // Lock both -> enters live ring
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /lock fighter/i }));
      p2Client.lockFighter('05');
    });
    expect(screen.getByTestId('ring-canvas')).toBeInTheDocument();
    expect(screen.getByText(/ready — fight!/i)).toBeInTheDocument();
    // Blank nicknames default cleanly to P1 / P2 above scores on the Online Ring HUD
    expect(screen.getByTestId('hud-name-left')).toHaveTextContent('P1');
    expect(screen.getByTestId('hud-name-right')).toHaveTextContent('P2');

    act(() => {
      p1Client.disconnect();
      p2Client.disconnect();
    });
  });

  it('Live 2P Character Select syncs nicknames & cursors, disables rival-locked tile, auto-locks at 0s, and shows player names above scores', async () => {
    const server = createInMemoryRoomServer();
    const p1Client = server.makeClient();
    const p2Client = server.makeClient();
    p2Client.setNickname('TYSON');

    render(<App onlineClient={p1Client} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    fireEvent.change(screen.getByLabelText(/nickname/i), { target: { value: 'MARTIN' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    // Both nicknames show in the Hero VS stage
    expect(screen.getByTestId('online-hero-left')).toHaveTextContent('MARTIN');
    expect(screen.getByTestId('online-hero-right')).toHaveTextContent('TYSON');

    // P1 moves cursor right to CANELO ('02'), rival locks CANELO first -> tile disabled & P1 nudged off
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowRight' });
    });
    expect(screen.getByTestId('online-hero-left')).toHaveTextContent('CANELO');

    act(() => {
      p2Client.lockFighter('02');
    });
    expect(screen.getByRole('option', { name: /canelo/i })).toBeDisabled();
    expect(screen.getByTestId('online-hero-left')).not.toHaveTextContent('CANELO');

    // 20-second server countdown ticks down and auto-locks P1 at 0 -> enters ring with both player names on HUD!
    act(() => {
      server.advanceSelectSeconds('ABCD', 19);
    });
    expect(screen.getByTestId('select-countdown')).toHaveTextContent('1');

    act(() => {
      server.advanceSelectSeconds('ABCD', 1);
    });

    expect(screen.getByTestId('ring-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('hud-name-left')).toHaveTextContent('MARTIN');
    expect(screen.getByTestId('hud-name-right')).toHaveTextContent('TYSON');

    act(() => {
      p1Client.disconnect();
      p2Client.disconnect();
    });
  });

  it('Online Character Select displays flag-backed tiles, Hero VS country names & flag backdrops, and authoritative idle -> taunt lock-in expressions', async () => {
    const server = createInMemoryRoomServer();
    const p1Client = server.makeClient();
    const p2Client = server.makeClient();
    p2Client.setNickname('CANELO_FAN');

    const { unmount } = render(<App onlineClient={p1Client} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));
    fireEvent.change(screen.getByLabelText(/nickname/i), { target: { value: 'ROQUE_FAN' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    // All 6 roster tiles use flag backdrops with country codes
    for (const [name, code] of [
      ['ROQUE', 'ARG'],
      ['CANELO', 'MEX'],
      ['CASSIUS', 'USA'],
      ['IVAN', 'RUS'],
      ['PACO', 'ESP'],
      ['LENNOX', 'ENG'],
    ] as const) {
      const tile = screen.getByRole('option', { name: new RegExp(name, 'i') });
      expect(tile).toHaveTextContent(code);
      const tileCanvas = tile.querySelector('canvas');
      expect(tileCanvas).toHaveAttribute('data-bg-mode', 'flag');
      expect(tileCanvas).toHaveAttribute('data-country', code);
      expect(tileCanvas).toHaveAttribute('data-expression', 'idle');
    }

    // Both Hero VS corners start idle with full country names & flag backdrops
    const heroLeft = screen.getByTestId('online-hero-left');
    const heroRight = screen.getByTestId('online-hero-right');
    expect(heroLeft).toHaveTextContent('ROQUE_FAN');
    expect(heroLeft).toHaveTextContent('ROQUE');
    expect(heroLeft).toHaveTextContent('ARGENTINA');
    expect(screen.getByTestId('hero-flag-left')).toHaveAttribute('data-country', 'ARG');
    expect(heroLeft.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'idle');

    expect(heroRight).toHaveTextContent('CANELO_FAN');
    expect(screen.getByTestId('hero-flag-right')).toBeInTheDocument();
    expect(heroRight.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'idle');

    // Rival (P2) locks CANELO (02, MEXICO) -> right Hero VS + CANELO tile switch to taunt; left stays idle
    act(() => {
      p2Client.lockFighter('02');
    });
    expect(heroRight).toHaveTextContent('CANELO');
    expect(heroRight).toHaveTextContent('MEXICO');
    expect(screen.getByTestId('hero-flag-right')).toHaveAttribute('data-country', 'MEX');
    expect(heroRight.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'taunt');
    const caneloTile = screen.getByRole('option', { name: /canelo/i });
    expect(caneloTile).toBeDisabled();
    expect(caneloTile.querySelector('canvas')).toHaveAttribute('data-expression', 'taunt');
    expect(heroLeft.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'idle');

    // Move P1 cursor to IVAN (04, RUSSIA) -> Hero left updates country & flag while staying idle
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowDown' });
    });
    expect(heroLeft).toHaveTextContent('IVAN');
    expect(heroLeft).toHaveTextContent('RUSSIA');
    expect(screen.getByTestId('hero-flag-left')).toHaveAttribute('data-country', 'RUS');
    expect(heroLeft.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'idle');

    // Also verify local P1 locking first switches left Hero VS + tile to taunt while rival stays idle
    act(() => {
      p1Client.disconnect();
      p2Client.disconnect();
    });
    unmount();

    const p1b = server.makeClient();
    const p2b = server.makeClient();
    render(<App onlineClient={p1b} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      await p2b.joinRoom('WXYZ');
      await Promise.resolve();
      await Promise.resolve();
    });

    const cassiusTile = screen.getByRole('option', { name: /cassius/i });
    fireEvent.click(cassiusTile);
    const heroLeftB = screen.getByTestId('online-hero-left');
    const heroRightB = screen.getByTestId('online-hero-right');
    expect(heroLeftB).toHaveTextContent('CASSIUS');
    expect(heroLeftB).toHaveTextContent('USA');
    expect(screen.getByTestId('hero-flag-left')).toHaveAttribute('data-country', 'USA');
    expect(heroLeftB.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'taunt');
    expect(cassiusTile.querySelector('canvas')).toHaveAttribute('data-expression', 'taunt');
    expect(heroRightB.querySelector('canvas[data-expression]')).toHaveAttribute('data-expression', 'idle');

    act(() => {
      p1b.disconnect();
      p2b.disconnect();
    });
  });

  it('shows OPPONENT LEFT overlay during online Character Select when rival disconnects and lets player return to lobby', async () => {
    const server = createInMemoryRoomServer();
    const p1Client = server.makeClient();
    const p2Client = server.makeClient();

    render(<App onlineClient={p1Client} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('select-countdown')).toHaveTextContent('20');

    act(() => {
      p2Client.disconnect();
    });

    expect(screen.getByText('OPPONENT LEFT')).toBeInTheDocument();
    expect(screen.queryByTestId('select-countdown')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /main screen/i }));
    expect(screen.getByRole('menuitem', { name: /online fight/i })).toBeInTheDocument();
  });

  it('uses mobile two-tap selection (1st tap highlights with SELECT pill, 2nd tap locks) in online Character Select', async () => {
    const server = createInMemoryRoomServer();
    const p1Client = server.makeClient();
    const p2Client = server.makeClient();

    render(<App onlineClient={p1Client} />);
    // Trigger live touch detection so touchEnabled becomes true
    fireEvent(window, new Event('touchstart'));

    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    const cassiusTile = screen.getByRole('option', { name: /cassius/i });
    // Synthetic mouseenter on touch must NOT pre-select Cassius
    fireEvent.mouseEnter(cassiusTile);
    expect(p1Client.getState().seats.left.lockedSkinId).toBeNull();

    // 1st tap highlights Cassius with SELECT pill without locking
    const heroLeft = screen.getByTestId('online-hero-left');
    fireEvent.click(cassiusTile);
    expect(cassiusTile).toHaveTextContent('SELECT');
    expect(p1Client.getState().seats.left.lockedSkinId).toBeNull();
    expect(cassiusTile.querySelector('canvas')).toHaveAttribute('data-expression', 'idle');
    expect(heroLeft.querySelector('canvas[data-expression]')).toHaveAttribute(
      'data-expression',
      'idle',
    );

    // 2nd tap confirms lock on Cassius
    fireEvent.click(cassiusTile);
    expect(p1Client.getState().seats.left.lockedSkinId).toBe('03');
    expect(cassiusTile.querySelector('canvas')).toHaveAttribute('data-expression', 'taunt');
    expect(heroLeft.querySelector('canvas[data-expression]')).toHaveAttribute(
      'data-expression',
      'taunt',
    );

    // Lock rival too -> online ring renders mobile VirtualJoystick & TouchPunchButton and forwards touch movement + punch!
    act(() => {
      p2Client.lockFighter('05');
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
    });
    const punchBtn = screen.getByRole('button', { name: /punch/i });
    const stick = screen.getByRole('application', { name: /8-way movement joystick/i });
    expect(punchBtn).toBeInTheDocument();
    expect(stick).toBeInTheDocument();

    // Drag virtual joystick right and tap PUNCH button -> verify server receives touch movement and punch!
    vi.spyOn(stick, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 100,
      height: 100,
      right: 100,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const startX = p1Client.getState().matchState!.left.x;
    const dispatchPointer = (
      target: Element,
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      pointerId: number,
      clientX = 0,
      clientY = 0,
    ) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY });
      Object.defineProperty(ev, 'pointerId', { value: pointerId });
      fireEvent(target, ev);
    };

    act(() => {
      dispatchPointer(stick, 'pointerdown', 1, 90, 50);
      dispatchPointer(punchBtn, 'pointerdown', 2, 10, 10);
      vi.advanceTimersByTime(50);
      server.advanceRoomTicks('ABCD', 6);
    });
    expect(p1Client.getState().matchState!.left.x).toBeGreaterThan(startX);
    expect(p1Client.getState().matchState!.left.punch).not.toBeNull();

    act(() => {
      p1Client.disconnect();
      p2Client.disconnect();
    });
  });

  it('displays canonical HUD with YOU badge on the viewer corner and live ping readout for both Host (P1) and Guest (P2)', async () => {
    const server = createInMemoryRoomServer();
    const hostClient = server.makeClient();
    const guestClient = server.makeClient();

    // Render App from Host (P1 / left corner) perspective first
    window.localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ nickname: 'HOST1' }),
    );
    const { unmount } = render(<App onlineClient={hostClient} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      guestClient.setNickname('GUEST2');
      await guestClient.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    act(() => {
      hostClient.lockFighter('01');
      guestClient.lockFighter('05');
    });

    // Verify Host (P1) sees canonical left/right names, YOU badge on LEFT side, and live ping readout
    expect(screen.getByTestId('hud-name-left')).toHaveTextContent('HOST1');
    expect(screen.getByTestId('hud-name-right')).toHaveTextContent('GUEST2');
    const hostYouBadge = screen.getByTestId('hud-you-badge');
    expect(hostYouBadge).toHaveTextContent('YOU');
    expect(hostYouBadge.closest('.hud-side--right')).toBeNull();
    expect(screen.getByTestId('hud-ping')).toHaveTextContent(/^\d+ms$/);

    unmount();

    // Now render App from Guest (P2 / right corner) perspective on the exact same live match!
    window.localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ nickname: 'GUEST2' }),
    );
    render(<App onlineClient={guestClient} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    // Verify Guest (P2) sees canonical left/right names, YOU badge on RIGHT side, and live ping readout
    expect(screen.getByTestId('hud-name-left')).toHaveTextContent('HOST1');
    expect(screen.getByTestId('hud-name-right')).toHaveTextContent('GUEST2');
    const guestYouBadge = screen.getByTestId('hud-you-badge');
    expect(guestYouBadge).toHaveTextContent('YOU');
    expect(guestYouBadge.closest('.hud-side--right')).not.toBeNull();
    expect(screen.getByTestId('hud-ping')).toHaveTextContent(/^\d+ms$/);

    act(() => {
      hostClient.disconnect();
      guestClient.disconnect();
    });
  });

  it('supports non-freezing Forfeit menu, 5s reconnect grace banner -> disconnect win, and mutual Rematch / Change Fighter / Opponent Left handshake', async () => {
    const server = createInMemoryRoomServer();
    const p1Client = server.makeClient();
    const p2Client = server.makeClient();

    render(<App onlineClient={p1Client} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    // Lock fighters to start bout 1
    act(() => {
      p1Client.lockFighter('01');
      p2Client.lockFighter('05');
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
    });

    // Press Esc -> non-freezing Match Menu opens while server clock keeps ticking underneath!
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: /online match menu/i })).toBeInTheDocument();
    expect(screen.getByText(/bout continues live/i)).toBeInTheDocument();

    act(() => {
      server.advanceRoomTicks('ABCD', 120); // 2 full seconds pass while menu is open
    });
    expect(screen.getByTestId('match-clock')).toHaveTextContent('0:58');

    // Resume closes menu; re-open via P and confirm FORFEIT MATCH -> ends bout decisively
    fireEvent.click(screen.getByRole('button', { name: /^resume$/i }));
    expect(screen.queryByRole('dialog', { name: /online match menu/i })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { code: 'KeyP', key: 'p' });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /forfeit match/i }));
    });
    expect(screen.getByText(/you forfeited — you lose/i)).toBeInTheDocument();

    // Mutual REMATCH handshake: P1 clicks REMATCH -> WAITING FOR RIVAL... -> P2 agrees -> instant bout 2!
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /^rematch$/i }));
    });
    expect(screen.getByText(/waiting for rival/i)).toBeInTheDocument();

    act(() => {
      p2Client.sendPostMatchAction('rematch');
    });
    expect(screen.getByText(/ready — fight!/i)).toBeInTheDocument();

    // End bout 2 -> P1 clicks CHANGE FIGHTER, P2 clicks REMATCH -> both return to 2P Character Select with 20s timer!
    act(() => {
      p2Client.forfeit();
    });
    expect(screen.getByText(/opponent forfeited — you win/i)).toBeInTheDocument();

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /change fighter/i }));
      p2Client.sendPostMatchAction('rematch');
    });
    expect(screen.getByTestId('select-countdown')).toHaveTextContent('20');

    // Lock into bout 3, then P2 drops mid-bout -> 5s OPPONENT RECONNECTING... -> expires -> OPPONENT DISCONNECTED — YOU WIN + OPPONENT LEFT!
    act(() => {
      p1Client.lockFighter('03');
      p2Client.lockFighter('04');
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
      p2Client.disconnect();
    });
    expect(screen.getByTestId('reconnect-banner')).toHaveTextContent('OPPONENT RECONNECTING...');

    act(() => {
      server.advanceReconnectSeconds('ABCD', RECONNECT_GRACE_SECONDS);
    });
    expect(screen.getByText(/opponent disconnected — you win/i)).toBeInTheDocument();
    expect(screen.getByText('OPPONENT LEFT')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /online lobby/i }));
    expect(screen.getByRole('button', { name: /create room/i })).toBeInTheDocument();
  });

  it('recovers seamlessly when rival or local player drops and auto-reconnects within 5s, and handles post-match leave / OPPONENT LEFT', async () => {
    const server = createInMemoryRoomServer();
    const p1Client = server.makeClient();
    const p2Client = server.makeClient();

    render(<App onlineClient={p1Client} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    act(() => {
      p1Client.lockFighter('01');
      p2Client.lockFighter('05');
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
    });

    // 1) Rival (P2) suffers an unexpected 1006 drop -> banner shows OPPONENT RECONNECTING... -> P2 auto-reconnects with token!
    act(() => {
      server.dropRoomSocket('ABCD', 'right');
    });
    expect(screen.getByTestId('reconnect-banner')).toHaveTextContent('OPPONENT RECONNECTING...');

    await act(async () => {
      vi.advanceTimersByTime(600);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.queryByTestId('reconnect-banner')).not.toBeInTheDocument();

    // 2) Local player (P1) suffers a 1006 drop -> auto-reconnects with token -> predictor resets cleanly & movement works!
    act(() => {
      server.dropRoomSocket('ABCD', 'left');
    });
    expect(screen.getByRole('status')).toHaveTextContent('RECONNECTING...');

    await act(async () => {
      vi.advanceTimersByTime(600);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.queryByText('RECONNECTING...')).not.toBeInTheDocument();

    const xAfterReconnect = p1Client.getState().matchState!.left.x;
    act(() => {
      fireEvent.keyDown(window, { code: 'ArrowRight', key: 'ArrowRight' });
      vi.advanceTimersByTime(50);
      server.advanceRoomTicks('ABCD', 6);
      fireEvent.keyUp(window, { code: 'ArrowRight', key: 'ArrowRight' });
    });
    expect(p1Client.getState().matchState!.left.x).toBeGreaterThan(xAfterReconnect);

    // 3) End bout, P2 leaves via MAIN SCREEN (post_match_action: 'leave') -> P1 sees OPPONENT LEFT and exits cleanly
    act(() => {
      p2Client.forfeit();
    });
    expect(screen.getByText(/opponent forfeited — you win/i)).toBeInTheDocument();
    expect(screen.queryByText('OPPONENT LEFT')).not.toBeInTheDocument();

    act(() => {
      p2Client.sendPostMatchAction('leave');
    });
    expect(screen.getByText('OPPONENT LEFT')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^rematch$/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /main screen/i }));
    expect(screen.getByRole('menuitem', { name: /online fight/i })).toBeInTheDocument();
  });

  it('Ticket 04 Online Post-Match: renders full-frame PostMatchScreen outside .ring-wrap across draw, forfeit, rival-vote banners, and disconnect while keeping HUD clean and Match Menu in-ring', async () => {
    const server = createInMemoryRoomServer();
    const p1Client = server.makeClient();
    const p2Client = server.makeClient();
    p2Client.setNickname('EL_TORO');

    window.localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ nickname: 'CHAMP' }),
    );

    const { container } = render(<App onlineClient={p1Client} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    // Lock ROQUE (01, ARG) vs CANELO (02, MEX)
    act(() => {
      p1Client.lockFighter('01');
      p2Client.lockFighter('02');
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
    });

    // In-ring HUD stays clean (no country flags) and Match Menu remains inside .ring-wrap
    const hud = container.querySelector('.ring-hud')!;
    expect(hud.querySelectorAll('canvas[data-country]')).toHaveLength(0);
    fireEvent.keyDown(window, { key: 'Escape' });
    const matchMenu = screen.getByRole('dialog', { name: /online match menu/i });
    expect(matchMenu.closest('.ring-wrap')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^resume$/i }));

    // 1) Timeout Draw -> both fighters bruised (defeat), DRAW_QUOTE, DECISION badge
    act(() => {
      server.advanceRoomTicks('ABCD', ROUND_DURATION_TICKS);
    });
    const drawPostMatch = screen.getByTestId('post-match-screen');
    expect(drawPostMatch.closest('.ring-wrap')).toBeNull();
    expect(drawPostMatch.parentElement).toHaveClass('ring-screen');
    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent('DECISION');
    expect(screen.getByTestId('post-match-card-left')).toHaveTextContent('CHAMP');
    expect(screen.getByTestId('post-match-card-left')).toHaveTextContent('ROQUE');
    expect(screen.getByTestId('post-match-card-left')).toHaveTextContent('ARGENTINA');
    expect(screen.getByTestId('post-match-card-right')).toHaveTextContent('EL_TORO');
    expect(screen.getByTestId('post-match-card-right')).toHaveTextContent('CANELO');
    expect(screen.getByTestId('post-match-card-right')).toHaveTextContent('MEXICO');
    expect(
      screen.getByTestId('post-match-card-left').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'defeat');
    expect(
      screen.getByTestId('post-match-card-right').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'defeat');
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(
      /NO QUARTER GIVEN — STILL DEADLOCKED AT THE BELL!/i,
    );

    // Rival votes CHANGE FIGHTER first -> banner displays RIVAL WANTS TO CHANGE FIGHTER
    act(() => {
      p2Client.sendPostMatchAction('change-fighter');
    });
    expect(screen.getByTestId('post-match-status')).toHaveTextContent(
      'RIVAL WANTS TO CHANGE FIGHTER',
    );

    // Local player votes REMATCH -> WAITING FOR RIVAL... -> wait, since rival already voted change-fighter, room moves to selecting!
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /^rematch$/i }));
    });
    expect(screen.getByTestId('select-countdown')).toHaveTextContent('20');

    // Lock CASSIUS (03, USA) vs IVAN (04, RUS) for Bout 2 -> P2 forfeits!
    act(() => {
      p1Client.lockFighter('03');
      p2Client.lockFighter('04');
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
      p2Client.forfeit();
    });

    expect(screen.getByTestId('post-match-screen')).toHaveTextContent(/OPPONENT FORFEITED — YOU WIN/i);
    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent('FORFEIT');
    expect(
      screen.getByTestId('post-match-card-left').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'taunt');
    expect(
      screen.getByTestId('post-match-card-right').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'defeat');
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(
      /FLOAT LIKE A BUTTERFLY, STING LIKE A BEE!/i,
    );
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(/CASSIUS · USA/i);

    // Rival votes REMATCH -> banner displays RIVAL WANTS REMATCH -> P1 clicks REMATCH -> Bout 3!
    act(() => {
      p2Client.sendPostMatchAction('rematch');
    });
    expect(screen.getByTestId('post-match-status')).toHaveTextContent('RIVAL WANTS REMATCH');
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /^rematch$/i }));
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
    });

    // Bout 3 -> P2 disconnects and grace expires -> DISCONNECT badge + Winner taunt vs Loser defeat + OPPONENT LEFT
    act(() => {
      p2Client.disconnect();
      server.advanceReconnectSeconds('ABCD', RECONNECT_GRACE_SECONDS);
    });
    expect(screen.getByTestId('post-match-screen')).toHaveTextContent(/OPPONENT DISCONNECTED — YOU WIN/i);
    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent('DISCONNECT');
    expect(screen.getByTestId('post-match-status')).toHaveTextContent('OPPONENT LEFT');
    expect(screen.getByRole('button', { name: /online lobby/i })).toBeInTheDocument();
  });

  it('Ticket 04 Online KO & Decision: renders K.O. and DECISION badges, winner quote, and 64x64 transparent portraits on real server endings', async () => {
    const server = createInMemoryRoomServer();
    const p1Client = server.makeClient();
    const p2Client = server.makeClient();
    p2Client.setNickname('LONDON_PRIDE');

    window.localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ nickname: 'MADRID' }),
    );

    render(<App onlineClient={p1Client} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create room/i }));
      await Promise.resolve();
      await Promise.resolve();
      await p2Client.joinRoom('ABCD');
      await Promise.resolve();
      await Promise.resolve();
    });

    // Bout 1: PACO (05, ESP) vs LENNOX (06, ENG) -> P1 lands a few hits and clock runs out -> DECISION win
    act(() => {
      p1Client.lockFighter('05');
      p2Client.lockFighter('06');
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
      p1Client.sendInput({ moveX: 1, moveY: -1, punch: false });
      server.advanceRoomTicks('ABCD', 8);
      p1Client.sendInput({ moveX: 1, moveY: 0, punch: false });
      server.advanceRoomTicks('ABCD', 30);
    });

    for (let hit = 0; hit < 4; hit++) {
      act(() => {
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
      });
    }

    act(() => {
      server.advanceRoomTicks('ABCD', ROUND_DURATION_TICKS);
    });

    expect(screen.getByTestId('post-match-screen')).toHaveTextContent(/YOU WIN — DECISION/i);
    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent('DECISION');
    expect(screen.getByTestId('post-match-card-left')).toHaveTextContent('WINNER');
    expect(screen.getByTestId('post-match-card-right')).toHaveTextContent('DEFEAT');
    expect(
      screen.getByTestId('post-match-card-left').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'taunt');
    expect(
      screen.getByTestId('post-match-card-left').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-bg-mode', 'transparent');
    expect(
      screen.getByTestId('post-match-card-right').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'defeat');
    const leftFlag = screen.getByTestId('post-match-flag-left') as HTMLCanvasElement;
    expect(leftFlag.width).toBe(64);
    expect(leftFlag.height).toBe(64);
    expect(leftFlag).toHaveAttribute('data-country', 'ESP');
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(/TOO FAST FOR YOU TO TOUCH!/i);
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(/PACO · SPAIN/i);

    // Rematch -> Bout 2: P1 punches until KO (50 pts)
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /^rematch$/i }));
      p2Client.sendPostMatchAction('rematch');
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
      p1Client.sendInput({ moveX: 1, moveY: -1, punch: false });
      server.advanceRoomTicks('ABCD', 8);
      p1Client.sendInput({ moveX: 1, moveY: 0, punch: false });
      server.advanceRoomTicks('ABCD', 30);
    });

    for (let hit = 0; hit < 100; hit++) {
      if (screen.queryByTestId('post-match-screen')) break;
      act(() => {
        const state = p1Client.getState().matchState;
        const targetY = state ? state.right.y + (state.right.y < 100 ? 8 : -8) : 100;
        const dy = state ? targetY - state.left.y : 0;
        const moveY = dy > 2 ? 1 : dy < -2 ? -1 : 0;
        p1Client.sendInput({ moveX: 1, moveY, punch: false });
        server.advanceRoomTicks('ABCD', 6);
        p1Client.sendInput({ moveX: 1, moveY: 0, punch: true });
        server.advanceRoomTicks('ABCD', 4);
        p1Client.sendInput({ moveX: 1, moveY: 0, punch: false });
        server.advanceRoomTicks('ABCD', 16);
        vi.advanceTimersByTime(50);
      });
    }

    expect(screen.getByTestId('post-match-screen')).toHaveTextContent(/YOU WIN — K\.O\.!/i);
    expect(screen.getByTestId('post-match-finish-badge')).toHaveTextContent('K.O.');
    expect(screen.getByTestId('post-match-card-right')).toHaveTextContent('K.O.');

    act(() => {
      p1Client.disconnect();
      p2Client.disconnect();
    });
  });

  it('Ticket 04 Guest (P2) Online Post-Match & Local Disconnect: renders RIVAL (P1) vs YOU (P2), Guest win/loss tones, and DISCONNECTED banner on closed socket', async () => {
    const server = createInMemoryRoomServer();
    const hostClient = server.makeClient();
    const guestClient = server.makeClient();
    hostClient.setNickname('HOST_P1');

    window.localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ nickname: 'GUEST_P2' }),
    );

    await act(async () => {
      await hostClient.createRoom();
      await Promise.resolve();
      await Promise.resolve();
    });

    const { container } = render(<App onlineClient={guestClient} />);
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /online fight/i }));

    fireEvent.change(screen.getByLabelText(/join code/i), { target: { value: 'ABCD' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^join$/i }));
      await Promise.resolve();
      await Promise.resolve();
    });

    // Host (left) locks ROQUE (01, ARG), Guest (right) locks CANELO (02, MEX)
    act(() => {
      hostClient.lockFighter('01');
      guestClient.lockFighter('02');
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
    });

    // Bout 1: Host forfeits -> Guest (P2 / right) wins!
    act(() => {
      hostClient.forfeit();
    });

    const hud = container.querySelector('.ring-hud')!;
    expect(hud).toHaveAttribute('aria-hidden', 'true');
    expect(hud.querySelector('.hud-icon-btn--sound')).toBeDisabled();

    expect(screen.getByRole('heading', { name: /opponent forfeited — you win/i })).toHaveClass(
      'pm-headline--win',
    );
    expect(screen.getByTestId('post-match-card-left')).toHaveTextContent('RIVAL (P1)');
    expect(screen.getByTestId('post-match-card-left')).toHaveTextContent('HOST_P1');
    expect(
      screen.getByTestId('post-match-card-left').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'defeat');
    expect(screen.getByTestId('post-match-card-right')).toHaveTextContent('YOU (P2)');
    expect(screen.getByTestId('post-match-card-right')).toHaveTextContent('GUEST_P2');
    expect(
      screen.getByTestId('post-match-card-right').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'taunt');
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(/NO BOXING, NO LIFE!/i);
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(/CANELO · MEXICO/i);

    // Rematch -> Bout 2: Guest forfeits -> Guest sees loss tone & Host quote, then socket closes -> DISCONNECTED branch
    act(() => {
      hostClient.sendPostMatchAction('rematch');
      fireEvent.click(screen.getByRole('button', { name: /^rematch$/i }));
      server.advanceRoomTicks('ABCD', READY_LOCK_TICKS);
      guestClient.forfeit();
    });

    expect(screen.getByRole('heading', { name: /you forfeited — you lose/i })).toHaveClass(
      'pm-headline--lose',
    );
    expect(
      screen.getByTestId('post-match-card-left').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'taunt');
    expect(
      screen.getByTestId('post-match-card-right').querySelector('canvas[data-expression]'),
    ).toHaveAttribute('data-expression', 'defeat');
    expect(screen.getByTestId('post-match-quote')).toHaveTextContent(/STEEL CHIN\. CHAMPION HEART\./i);

    act(() => {
      server.dropRoomSocket('ABCD', 'right');
    });
    expect(screen.getByTestId('post-match-status')).toHaveTextContent('DISCONNECTED');
    expect(screen.getByRole('button', { name: /online lobby/i })).toBeInTheDocument();

    act(() => {
      hostClient.disconnect();
      guestClient.disconnect();
    });
  });
});
