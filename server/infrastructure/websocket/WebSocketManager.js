/**
 * WebSocket Manager
 *
 * Centralized manager for all WebSocket operations using Socket.IO
 * Handles real-time communication for order tracking, notifications, and live updates.
 * Uses Redis adapter for horizontal scaling across multiple processes.
 */
const socketIO = require("socket.io");
const { createAdapter } = require("@socket.io/redis-adapter");
const redis = require("redis");
const logger = require("../../shared/utils/logger");
const verifyToken = require("../../core/auth/verifyToken");

class WebSocketManager {
  constructor(httpServer, redisClient, dbPool = null) {
    this.io = null;
    this.httpServer = httpServer;
    this.redisClient = redisClient;
    this.dbPool = dbPool;
    this.redisSubscriber = null;
    this.authenticatedUsers = new Map(); // userId -> Set of socketIds
  }

  /**
   * Initialize Socket.IO with Redis adapter
   */
  async initialize() {
    try {
      // Create Socket.IO instance
      this.io = socketIO(this.httpServer, {
        cors: {
          origin: process.env.FRONTEND_URL || "http://localhost:5173",
          credentials: true,
          methods: ["GET", "POST"],
        },
        transports: ["websocket", "polling"],
        path: "/socket.io/",
        pingInterval: 25000,
        pingTimeout: 60000,
        maxHttpBufferSize: 1e6, // 1MB
      });

      // Create Redis subscriber for adapter
      this.redisSubscriber = redis.createClient({
        url:
          process.env.REDIS_URL ||
          `redis://:${process.env.REDIS_PASSWORD || ""}@${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`,
        db: parseInt(process.env.REDIS_DB || "0"),
      });

      await this.redisSubscriber.connect();

      // Use Redis adapter for multi-process support
      this.io.adapter(createAdapter(this.redisClient, this.redisSubscriber));

      this._setupMiddleware();
      this._setupEventHandlers();

      logger.info("WebSocket manager initialized successfully");
      return this.io;
    } catch (error) {
      logger.error("Failed to initialize WebSocket manager", { error });
      throw error;
    }
  }

  /**
   * Setup Socket.IO middleware
   */
  _setupMiddleware() {
    // Authentication middleware
    this.io.use(async (socket, next) => {
      try {
        const token =
          socket.handshake.auth?.token ||
          this._extractCookieValue(socket.handshake.headers?.cookie, "token") ||
          this._extractCookieValue(
            socket.handshake.headers?.cookie,
            "access_token",
          );

        if (token) {
          const payload = await this._verifyToken(token);
          if (!payload?.id) {
            throw new Error("Invalid token");
          }

          const user = await this._getActiveUser(String(payload.id));
          if (!user) throw new Error('Inactive account');
          socket.userId = String(user.id);
          socket.isGuest = false;
          socket.accessToken = token;
          return next();
        }

        throw new Error("Authentication required");
      } catch (error) {
        logger.error("WebSocket authentication failed", { error });
        next(new Error("Authentication failed"));
      }
    });
  }

  /**
   * Setup Socket.IO event handlers
   */
  _setupEventHandlers() {
    this.io.on("connection", (socket) => {
      logger.debug("Client connected", {
        socketId: socket.id,
        userId: socket.userId,
      });

      // Track authenticated user
      if (socket.userId) {
        if (!this.authenticatedUsers.has(socket.userId)) {
          this.authenticatedUsers.set(socket.userId, new Set());
        }
        this.authenticatedUsers.get(socket.userId).add(socket.id);

        // Join user-specific room for targeted updates
        socket.join(`user:${socket.userId}`);

        this._trackSocketConnection(socket).catch((error) => {
          logger.warn("Failed to persist websocket connection", {
            socketId: socket.id,
            userId: socket.userId,
            error: error.message,
          });
        });
      }

      // Handle order tracking subscription
      socket.on("subscribe:order", async (orderId, callback) => {
        const reply = typeof callback === 'function' ? callback : () => {};
        try {
          if (!await this._canSubscribeOrder(socket, orderId)) return reply({ error: 'Unauthorized' });
          await socket.join(`order:${orderId}`);
          reply({ success: true });
        } catch { reply({ error: 'Unauthorized' }); }
      });
      socket.on("unsubscribe:order", (orderId, callback) => {
        if (typeof orderId === 'string' || typeof orderId === 'number') socket.leave(`order:${orderId}`);
        if (typeof callback === 'function') callback({ success: true });
      });
      socket.on("subscribe:admin-dashboard", async (callback) => {
        const reply = typeof callback === 'function' ? callback : () => {};
        try {
          const user = await this._currentUser(socket);
          if (user?.role !== 'admin') return reply({ error: 'Unauthorized' });
          await socket.join('admin:dashboard');
          reply({ success: true });
        } catch { reply({ error: 'Unauthorized' }); }
      });
      // Expire subscriptions after account/token changes; bounded revalidation.
      const timer = setInterval(async () => {
        try { if (!await this._currentUser(socket)) socket.disconnect(true);
          else if (socket.rooms.has('admin:dashboard') && (await this._currentUser(socket))?.role !== 'admin') socket.leave('admin:dashboard');
        } catch { socket.disconnect(true); }
      }, 30000);
      timer.unref?.();
      socket.once('disconnect', () => clearInterval(timer));

      // Handle disconnection
      socket.on("disconnect", () => {
        if (socket.userId) {
          const sockets = this.authenticatedUsers.get(socket.userId);
          if (sockets) {
            sockets.delete(socket.id);
            if (sockets.size === 0) {
              this.authenticatedUsers.delete(socket.userId);
            }
          }
        }

        this._markSocketDisconnected(socket.id).catch((error) => {
          logger.warn("Failed to persist websocket disconnection", {
            socketId: socket.id,
            error: error.message,
          });
        });

        logger.debug("Client disconnected", { socketId: socket.id });
      });

      // Error handler
      socket.on("error", (error) => {
        logger.error("WebSocket error", { socketId: socket.id, error });
      });
    });
  }

  async _getActiveUser(id) {
    if (!this.dbPool || !/^[1-9]\d{0,18}$/.test(id)) return null;
    const { rows } = await this.dbPool.query('SELECT id, role FROM users WHERE id = $1 AND is_active AND deleted_at IS NULL', [id]);
    return rows[0] || null;
  }
  async _currentUser(socket) {
    if (!socket.accessToken || socket.isGuest) return null;
    const payload = await verifyToken(socket.accessToken);
    if (!payload || String(payload.id) !== socket.userId) return null;
    return this._getActiveUser(socket.userId);
  }
  async _canSubscribeOrder(socket, orderId) {
    if (!/^[1-9]\d{0,18}$/.test(String(orderId)) || !await this._currentUser(socket)) return false;
    const result = await this.dbPool.query('SELECT 1 FROM orders WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL', [String(orderId), socket.userId]);
    return result.rows.length === 1;
  }

  _extractCookieValue(cookieHeader, name) {
    if (!cookieHeader) {
      return null;
    }

    const match = cookieHeader
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${name}=`));

    if (!match) {
      return null;
    }

    return decodeURIComponent(match.slice(name.length + 1));
  }

  async _verifyToken(token) {
    const payload = await verifyToken(token);
    if (!payload?.id) {
      throw new Error("Invalid token");
    }

    return payload;
  }

  async _trackSocketConnection(socket) {
    if (!this.io || !socket.userId || socket.isGuest) {
      return;
    }

    const userId = Number(socket.userId);
    if (!Number.isFinite(userId)) {
      return;
    }

    if (!this.dbPool) {
      return;
    }

    await this.dbPool.query(
      `INSERT INTO websocket_sessions (
        id,
        user_id,
        socket_id,
        connected_at,
        disconnected_at,
        is_active
      ) VALUES ($1, $2, $3, NOW(), NULL, true)
      ON CONFLICT (id) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        socket_id = EXCLUDED.socket_id,
        connected_at = EXCLUDED.connected_at,
        disconnected_at = NULL,
        is_active = true`,
      [socket.id, userId, socket.id],
    );
  }

  async _markSocketDisconnected(socketId) {
    if (!socketId) {
      return;
    }

    if (!this.dbPool) {
      return;
    }

    await this.dbPool.query(
      `UPDATE websocket_sessions
       SET disconnected_at = NOW(), is_active = false
       WHERE id = $1`,
      [socketId],
    );
  }

  /**
   * Emit order status update to specific order room
   */
  emitOrderStatusUpdate(orderId, statusChangeEvent) {
    if (!this.io) {
      logger.warn("WebSocket not initialized");
      return;
    }

    const payload = {
      orderId,
      previousStatus: statusChangeEvent.previousStatus,
      newStatus: statusChangeEvent.newStatus,
      message: statusChangeEvent.getStatusMessage(),
      priority: statusChangeEvent.getNotificationPriority(),
      timestamp: statusChangeEvent.occurredAt,
      reason: statusChangeEvent.reason,
      metadata: statusChangeEvent.metadata,
    };

    // Emit to order-specific room
    this.io.to(`order:${orderId}`).emit("order:status-updated", payload);

    // Emit to user's dashboard
    this.io
      .to(`user:${statusChangeEvent.userId}`)
      .emit("order:status-updated", payload);

    logger.debug("Order status update emitted", {
      orderId,
      newStatus: statusChangeEvent.newStatus,
    });
  }

  /**
   * Broadcast to admin dashboard
   */
  broadcastToAdmin(eventType, data) {
    if (!this.io) return;
    this.io.to("admin:dashboard").emit(`admin:${eventType}`, data);
  }

  /**
   * Emit notification to specific user
   */
  emitToUser(userId, eventType, data) {
    if (!this.io) return;
    this.io.to(`user:${userId}`).emit(eventType, data);
  }

  /**
   * Emit to multiple users
   */
  emitToUsers(userIds, eventType, data) {
    if (!this.io) return;
    userIds.forEach((userId) => {
      this.io.to(`user:${userId}`).emit(eventType, data);
    });
  }

  /**
   * Get connected users count
   */
  getConnectedUsersCount() {
    return this.authenticatedUsers.size;
  }

  /**
   * Check if user is connected
   */
  isUserConnected(userId) {
    return this.authenticatedUsers.has(String(userId));
  }

  /**
   * Shutdown WebSocket manager
   */
  async shutdown() {
    try {
      if (this.io) {
        this.io.close();
      }
      if (this.redisSubscriber) {
        await this.redisSubscriber.quit();
      }
      logger.info("WebSocket manager shut down successfully");
    } catch (error) {
      logger.error("Error shutting down WebSocket manager", { error });
    }
  }
}

module.exports = WebSocketManager;
