const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const Redis = require("ioredis");
const { createAdapter } = require("@socket.io/redis-adapter");

const onlineUsers = new Map(); // Map: userId -> Set of socketIds (to handle multiple tabs/devices)
let ioInstance = null;

let pubClient = null;
let subClient = null;

if (process.env.REDIS_URL) {
  try {
    pubClient = new Redis(process.env.REDIS_URL);
    subClient = pubClient.duplicate();
    
    pubClient.on("error", (err) => console.error("[Socket Redis Pub] error:", err.message));
    subClient.on("error", (err) => console.error("[Socket Redis Sub] error:", err.message));

    // Clear stale connection counts on system start/reboot (primary instance only)
    const isFirstInstance = process.env.NODE_APP_INSTANCE === undefined || process.env.NODE_APP_INSTANCE === '0';
    if (isFirstInstance) {
      pubClient.del("user_connections").then(() => {
        console.log("[Socket] Cleaned user_connections tracking hash in Redis.");
      }).catch((err) => {
        console.error("[Socket] Failed to clean user_connections tracking hash in Redis:", err.message);
      });
    }
  } catch (err) {
    console.error("[Socket] Failed to initialize Redis client:", err.message);
  }
}

const initSocket = (server) => {
  const allowedOrigins = [
    process.env.FRONTEND_URL,
    process.env.NGROK_URL,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174"
  ].filter(Boolean).map(url => url.trim().replace(/\/$/, ""));

  ioInstance = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const normalizedOrigin = origin.trim().replace(/\/$/, "");
        if (allowedOrigins.includes(normalizedOrigin) || normalizedOrigin.endsWith('.ngrok-free.dev')) {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"]
    }
  });

  if (pubClient && subClient) {
    try {
      ioInstance.adapter(createAdapter(pubClient, subClient));
      console.log("[Socket.IO] Redis adapter initialized successfully.");

      // Subscribe to cross-process online status sync channel
      subClient.subscribe("online_users_sync", (err) => {
        if (err) {
          console.error("[Socket] Failed to subscribe to online_users_sync channel:", err.message);
        } else {
          console.log("[Socket] Subscribed to online_users_sync channel.");
        }
      });

      subClient.on("message", (channel, message) => {
        if (channel === "online_users_sync") {
          try {
            const { type, userId } = JSON.parse(message);
            if (type === "online") {
              if (!onlineUsers.has(userId)) {
                onlineUsers.set(userId, new Set()); // Empty set denotes online on another instance
              }
            } else if (type === "offline") {
              onlineUsers.delete(userId);
            }
            // Broadcast user status change to admin clients on this node
            ioInstance.to("admins").emit("user_status_change", { userId, status: type });
          } catch (e) {
            console.error("[Socket] Failed to parse sync message:", e.message);
          }
        }
      });

    } catch (redisErr) {
      console.error("[Socket.IO] Failed to initialize Redis adapter:", redisErr.message);
    }
  }

  ioInstance.use((socket, next) => {
    // Check for token in auth payload or query parameters
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) {
      console.error("Socket connection rejected: Token missing");
      return next(new Error("Authentication error: Token missing"));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = Number(decoded.id); // Ensure userId is always a Number
      socket.userRole = decoded.role;
      console.log(`Socket handshake successful for user ${decoded.id} (${decoded.role})`);
      next();
    } catch (err) {
      console.error("Socket authentication error:", err.message);
      return next(new Error("Authentication error: Invalid or expired token"));
    }
  });

  ioInstance.on("connection", (socket) => {
    const userId = Number(socket.userId); // Coerce to Number
    console.log(`Socket connected for user ${userId} (role: ${socket.userRole}, socketId: ${socket.id})`);

    // Track user socket
    const isFirstConnectionLocally = !onlineUsers.has(userId);
    if (isFirstConnectionLocally) {
      onlineUsers.set(userId, new Set());
    }
    
    const localSockets = onlineUsers.get(userId);
    const wasOfflineClusterWide = localSockets.size === 0 && isFirstConnectionLocally;
    localSockets.add(socket.id);

    if (pubClient) {
      // Use Redis Hash to track connection counts cluster-wide
      pubClient.hincrby("user_connections", String(userId), 1).then((count) => {
        if (count === 1) {
          pubClient.publish("online_users_sync", JSON.stringify({ type: "online", userId }));
        }
      }).catch((err) => {
        console.error("[Socket] Redis connection hincrby failed:", err.message);
      });
    } else {
      if (wasOfflineClusterWide) {
        console.log(`User ${userId} is now online. Broadcasting user_status_change.`);
        ioInstance.to("admins").emit("user_status_change", { userId, status: "online" });
      }
    }

    // If the connected user is an admin, join the admins room and send the current online users list
    if (socket.userRole === "admin") {
      console.log(`Admin user ${userId} joined room "admins"`);
      socket.join("admins");
      const currentList = Array.from(onlineUsers.keys()).map(Number);
      console.log(`Sending online users list to admin:`, currentList);
      socket.emit("online_users_list", currentList);
    }

    socket.on("disconnect", () => {
      console.log(`Socket disconnected for user ${userId} (socketId: ${socket.id})`);
      const userSockets = onlineUsers.get(userId);
      if (userSockets) {
        userSockets.delete(socket.id);
        const hasNoLocalSockets = userSockets.size === 0;

        if (pubClient) {
          pubClient.hincrby("user_connections", String(userId), -1).then((count) => {
            if (count <= 0) {
              pubClient.hdel("user_connections", String(userId));
              pubClient.publish("online_users_sync", JSON.stringify({ type: "offline", userId }));
            }
          }).catch((err) => {
            console.error("[Socket] Redis disconnect hincrby failed:", err.message);
          });
        } else {
          if (hasNoLocalSockets) {
            onlineUsers.delete(userId);
            console.log(`User ${userId} went offline. Broadcasting user_status_change.`);
            ioInstance.to("admins").emit("user_status_change", { userId, status: "offline" });
          }
        }
      }
    });
  });

  return ioInstance;
};

const getOnlineUsers = () => {
  return Array.from(onlineUsers.keys()).map(Number);
};

const isUserOnline = (userId) => {
  return onlineUsers.has(Number(userId));
};

const sendAdminNotification = (notification) => {
  if (ioInstance) {
    ioInstance.to("admins").emit("new_admin_notification", notification);
  }
};

module.exports = {
  initSocket,
  getOnlineUsers,
  isUserOnline,
  sendAdminNotification
};
