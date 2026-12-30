export interface RoomSocket {
  send(payload: string): void;
  close(code?: number, reason?: string): void;
  isOpen?(): boolean;
}
