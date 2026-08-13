import { io } from 'socket.io-client';
import { API_URL } from './config.js';

let socket = null;

export function connectSocket(token) {
  if (socket) {
    socket.disconnect();
  }

  const options = {
    auth: {
      token
    },
    transports: ['websocket', 'polling']
  };

  socket = API_URL ? io(API_URL, options) : io(options);

  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}