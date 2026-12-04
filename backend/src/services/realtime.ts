import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { config } from '../config.js';
import { verifyToken } from '../lib/auth.js';

let io: Server | null = null;

export function initRealtime(server: HttpServer) {
  io = new Server(server, { cors: { origin: config.FRONTEND_URL.split(',') } });
  io.use((socket, next) => {
    const userId = verifyToken(String(socket.handshake.auth?.token ?? ''));
    if (!userId) return next(new Error('UNAUTHORIZED'));
    socket.data.userId = userId;
    next();
  });
  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.userId}`);
  });
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToUsers(userIds: string[], event: string, payload: unknown) {
  for (const id of userIds) emitToUser(id, event, payload);
}

export function disconnectUser(userId: string) {
  io?.in(`user:${userId}`).disconnectSockets(true);
}
