import io from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';

import Constants from 'expo-constants';

const getSocketUrl = () => {
  const envUrl = process.env.EXPO_PUBLIC_SOCKET_URL;
  const hostUri = Constants?.expoConfig?.hostUri || Constants?.manifest2?.extra?.expoGo?.debuggerHost || Constants?.manifest?.debuggerHost;
  if (hostUri) {
    const hostIp = hostUri.split(':')[0];
    if (hostIp && hostIp !== 'localhost' && hostIp !== '127.0.0.1') {
      return `http://${hostIp}:3000`;
    }
  }
  return envUrl || 'http://localhost:3000';
};

const SOCKET_URL = getSocketUrl();

class SocketService {
  constructor() {
    this.socket = null;
    this._listeners = new Map(); // event -> Set of callbacks
    this.pendingIncomingCall = null;
    this.pendingAcceptCall = null;
    this.pendingRejectCall = null;
    this.pendingSimulatedCall = null;
  }

  async connect() {
    if (this.socket?.connected) return;

    try {
      const token = (await AsyncStorage.getItem('token')) || (await AsyncStorage.getItem('userToken'));
      if (!token) return;

      const socket = io(SOCKET_URL, {
        auth: { token },
        transports: ['websocket'],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
      });

      this.socket = socket;

      // Debug: Log all incoming events
      socket.onAny((eventName, ...args) => {
        console.log(`[SocketService Debug] Incoming Event: ${eventName}, Data:`, args);
      });

      socket.on('connect', () => {
        console.log('Socket connected:', socket.id);
        socket.emit('authenticate', token);
        
        // Re-attach all listeners to the new socket object
        this._listeners.forEach((callbacks, event) => {
          callbacks.forEach(cb => {
            socket.on(event, cb);
          });
        });
      });

      socket.on('connect_error', (err) => {
        console.error('Socket connection error:', err.message);
      });

      socket.on('disconnect', (reason) => {
        console.log('Socket disconnected:', reason);
      });

    } catch (e) {
      console.error('Failed to init socket', e);
    }
  }

  disconnect() {
    this.pendingSimulatedCall = null;
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    // We keep _listeners so they can be re-attached on next connect
  }

  isConnected() {
    return this.socket?.connected || false;
  }

  emit(event, data) {
    if (this.socket) {
      console.log(`[SocketService] Emitting ${event}:`, data);
      this.socket.emit(event, data);
    } else {
      console.log(`[SocketService] Cannot emit ${event} - no socket`);
    }
  }

  on(event, callback) {
    console.log(`[SocketService] Registering listener for: ${event}`);
    if (!this._listeners.has(event)) {
      this._listeners.set(event, new Set());
    }
    this._listeners.get(event).add(callback);

    if (this.socket) {
      this.socket.on(event, callback);
    }

    if (event === 'simulated_incoming_call' && this.pendingSimulatedCall) {
      const pending = this.pendingSimulatedCall;
      this.pendingSimulatedCall = null;
      try {
        callback(pending);
      } catch (err) {
        console.error('Error delivering pendingSimulatedCall:', err);
      }
    }
  }

  off(event, callback) {
    console.log(`[SocketService] Removing listener for: ${event}`);
    if (this._listeners.has(event)) {
      if (callback) {
        this._listeners.get(event).delete(callback);
      } else {
        this._listeners.delete(event);
      }
    }

    if (this.socket) {
      if (callback) {
        this.socket.off(event, callback);
      } else {
        this.socket.off(event);
      }
    }
  }

  joinRoom(roomId) {
    console.log('[SocketService] Calling joinRoom:', roomId);
    this.emit('join_conversation', roomId);
  }

  leaveRoom(roomId) {
    this.emit('leave_conversation', roomId);
  }

  triggerLocalEvent(event, ...args) {
    console.log(`[SocketService] Triggering local event: ${event}`, args);
    const callbacks = this._listeners.get(event);
    if (callbacks && callbacks.size > 0) {
      callbacks.forEach(cb => {
        try {
          cb(...args);
        } catch (err) {
          console.error(`Error in local socket event callback for ${event}:`, err);
        }
      });
    } else {
      if (event === 'incoming_call') {
        console.log('[SocketService] No active listener. Storing pendingIncomingCall:', args[0]);
        this.pendingIncomingCall = args[0];
      } else if (event === 'accept_incoming_call') {
        console.log('[SocketService] No active listener. Storing pendingAcceptCall:', args[0]);
        this.pendingAcceptCall = args[0];
      } else if (event === 'reject_incoming_call') {
        console.log('[SocketService] No active listener. Storing pendingRejectCall:', args[0]);
        this.pendingRejectCall = args[0];
      } else if (event === 'simulated_incoming_call') {
        console.log('[SocketService] No active listener. Storing pendingSimulatedCall:', args[0]);
        this.pendingSimulatedCall = args[0];
      }
    }
  }
}

export const socketService = new SocketService();
