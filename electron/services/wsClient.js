/**
 * WebSocket Client Service
 * 
 * Connect to Proxie backend WebSocket for:
 * - Receiving auto-type commands
 * - Sending activity events
 * - Receiving typing profile
 */

const WebSocket = require('ws');

class WebSocketClient {
  constructor() {
    this.ws = null;
    this.isConnected = false;
    this.reconnectInterval = 5000; // 5 seconds
    this.reconnectTimer = null;
    this.listeners = {};
    this.sessionId = null;
    this.wsUrl = null;
    this.token = null;
  }

  /**
   * Connect to backend WebSocket.
   */
  connect(sessionId, wsUrl, token) {
    this.sessionId = sessionId;
    this.wsUrl = wsUrl;
    this.token = token;

    const url = `${wsUrl}/activity/ws/${sessionId}?client_type=electron&token=${token}`;
    
    console.log('[WebSocket] Connecting to:', url);

    try {
      this.ws = new WebSocket(url);

      this.ws.on('open', () => {
        this.isConnected = true;
        console.log('[WebSocket] Connected');
        this.emit('connected');
        
        // Clear reconnect timer
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
      });

      this.ws.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          console.log('[WebSocket] Received:', message.type);
          this.handleMessage(message);
        } catch (error) {
          console.error('[WebSocket] Failed to parse message:', error);
        }
      });

      this.ws.on('close', () => {
        this.isConnected = false;
        console.log('[WebSocket] Disconnected');
        this.emit('disconnected');
        
        // Auto-reconnect
        this.scheduleReconnect();
      });

      this.ws.on('error', (error) => {
        console.error('[WebSocket] Error:', error.message);
        this.emit('error', error);
      });

    } catch (error) {
      console.error('[WebSocket] Connection error:', error);
      this.scheduleReconnect();
    }
  }

  /**
   * Disconnect WebSocket.
   */
  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.isConnected = false;
    console.log('[WebSocket] Manually disconnected');
  }

  /**
   * Send message to backend.
   */
  send(data) {
    if (!this.isConnected || !this.ws) {
      console.warn('[WebSocket] Not connected, cannot send');
      return false;
    }

    try {
      this.ws.send(JSON.stringify(data));
      return true;
    } catch (error) {
      console.error('[WebSocket] Send error:', error);
      return false;
    }
  }

  /**
   * Handle incoming messages from backend.
   */
  handleMessage(message) {
    const { type, ...data } = message;

    switch (type) {
      case 'connected':
        console.log('[WebSocket] Session connected:', data.session_id);
        break;

      case 'auto_type':
        // Auto-type command from backend
        this.emit('auto_type', data);
        break;

      case 'typing_profile':
        // Typing profile from backend
        this.emit('typing_profile', data);
        break;

      case 'pause_auto_type':
        // Pause command
        this.emit('pause');
        break;

      case 'resume_auto_type':
        // Resume command
        this.emit('resume');
        break;

      case 'activity_detected':
        // Activity from other clients (e.g., web)
        this.emit('activity', data);
        break;

      case 'error':
        console.error('[WebSocket] Server error:', data.message);
        this.emit('error', data);
        break;

      default:
        console.log('[WebSocket] Unknown message type:', type);
    }
  }

  /**
   * Schedule reconnection.
   */
  scheduleReconnect() {
    if (this.reconnectTimer) return; // Already scheduled

    console.log('[WebSocket] Reconnecting in', this.reconnectInterval / 1000, 'seconds');
    
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.sessionId && this.wsUrl && this.token) {
        this.connect(this.sessionId, this.wsUrl, this.token);
      }
    }, this.reconnectInterval);
  }

  /**
   * Send activity event to backend.
   */
  sendActivity(eventType, data) {
    return this.send({
      type: 'activity_detected',
      event_type: eventType,
      ...data,
    });
  }

  /**
   * Event emitter.
   */
  on(event, callback) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);
  }

  emit(event, data) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error('[WebSocket] Listener error:', error);
        }
      });
    }
  }

  /**
   * Get connection status.
   */
  getStatus() {
    return {
      isConnected: this.isConnected,
      sessionId: this.sessionId,
      wsUrl: this.wsUrl,
    };
  }
}

module.exports = new WebSocketClient();
