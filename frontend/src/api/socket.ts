import { io, type Socket } from 'socket.io-client';
import { API_URL } from './client';
import type { AppNotification, ChatMessage, ChatSide } from './types';

export interface ServerEvents {
  'chat:message': (p: { groupId: string; side: ChatSide; message: ChatMessage }) => void;
  notification: (n: AppNotification) => void;
  'group:updated': (p: { groupId: string }) => void;
}

let socket: Socket<ServerEvents> | null = null;

export function connectSocket(token: string) {
  socket?.disconnect();
  socket = io(API_URL || window.location.origin, { auth: { token } });
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

export const getSocket = () => socket;
