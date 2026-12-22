import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
let io = null;
export function initRealtime(httpServer) {
  io = new Server(httpServer, { cors: { origin: env.clientUrl } });
  io.use((socket, next) => {
    try { socket.userId = jwt.verify(socket.handshake.auth?.token, env.jwtSecret).sub; next(); } catch { next(new Error('unauthorized')); }
  });
  io.on('connection', (socket) => socket.join(`user:${socket.userId}`));
  return io;
}
export const emitToUser = (userId, event, payload) => io?.to(`user:${userId}`).emit(event, payload);
