import { generateRoomCode } from '../src/online/protocol';

const MAX_ROOM_CODE_ATTEMPTS = 5;

/**
 * Allocates a fresh, collision-free 4-character room code and initializes its BoxingRoom DO.
 */
export async function allocateBoxingRoom(
  boxingRooms: DurableObjectNamespace,
): Promise<string | null> {
  for (let attempt = 0; attempt < MAX_ROOM_CODE_ATTEMPTS; attempt++) {
    const roomCode = generateRoomCode();
    const stub = boxingRooms.get(boxingRooms.idFromName(roomCode));
    const initRes = await stub.fetch('https://room/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomCode }),
    });
    await initRes.body?.cancel();
    if (initRes.status === 201) {
      return roomCode;
    }
  }
  return null;
}
