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

const serverKey = `server_online_users:${process.env.NODE_APP_INSTANCE || 'default'}`;

// Clear any stale local keys on startup for this instance
if (pubClient) {
  pubClient.del(serverKey).then(() => {
    console.log(`[Socket Redis] Cleared stale server key on startup: ${serverKey}`);
  }).catch((err) => {
    console.error(`[Socket Redis] Failed to clear stale server key on startup:`, err.message);
  });
}

const initSocket = (server) => {
  const frontendUrl = process.env.FRONTEND_URL;
  const wwwFrontendUrl = frontendUrl 
    ? (frontendUrl.includes('://www.') ? frontendUrl.replace('://www.', '://') : frontendUrl.replace('://', '://www.')) 
    : null;

  const allowedOrigins = [
    frontendUrl,
    wwwFrontendUrl,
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
        if (allowedOrigins.includes(normalizedOrigin) || 
            normalizedOrigin.endsWith('.ngrok-free.dev') || 
            normalizedOrigin.endsWith('.vercel.app')) {
          callback(null, true);
        } else {
          console.warn(`[Socket.io] Connection from origin ${origin} blocked by CORS`);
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

    // Join user-specific room for targeted notifications
    socket.join("user_" + userId);

    // Track user socket
    const isFirstConnectionLocally = !onlineUsers.has(userId);
    if (isFirstConnectionLocally) {
      onlineUsers.set(userId, new Set());
      
      if (pubClient) {
        isUserOnline(userId).then((wasOnline) => {
          pubClient.sadd(serverKey, userId).catch(err => console.error("[Socket Redis] SADD failed:", err.message));
          if (!wasOnline) {
            console.log(`User ${userId} is now online. Broadcasting user_status_change.`);
            ioInstance.to("admins").emit("user_status_change", { userId, status: "online" });
          }
        }).catch(err => {
          console.error("[Socket] Failed to check user online status:", err.message);
          pubClient.sadd(serverKey, userId).catch(err2 => console.error("[Socket Redis] SADD failed:", err2.message));
          ioInstance.to("admins").emit("user_status_change", { userId, status: "online" });
        });
      } else {
        console.log(`User ${userId} is now online. Broadcasting user_status_change.`);
        ioInstance.to("admins").emit("user_status_change", { userId, status: "online" });
      }
    }
    onlineUsers.get(userId).add(socket.id);

    // If the connected user is an admin, join the admins room and send the current online users list
    if (socket.userRole === "admin") {
      console.log(`Admin user ${userId} joined room "admins"`);
      socket.join("admins");
      getOnlineUsers().then(currentList => {
        console.log(`Sending online users list to admin:`, currentList);
        socket.emit("online_users_list", currentList);
      }).catch(err => {
        console.error("Failed to fetch online users for admin socket connection:", err.message);
      });
    }

    socket.on("disconnect", () => {
      console.log(`Socket disconnected for user ${userId} (socketId: ${socket.id})`);
      const userSockets = onlineUsers.get(userId);
      if (userSockets) {
        userSockets.delete(socket.id);
        if (userSockets.size === 0) {
          onlineUsers.delete(userId);
          
          if (pubClient) {
            pubClient.srem(serverKey, userId).then(() => {
              isUserOnline(userId).then((stillOnline) => {
                if (!stillOnline) {
                  console.log(`User ${userId} went offline. Broadcasting user_status_change.`);
                  ioInstance.to("admins").emit("user_status_change", { userId, status: "offline" });
                }
              }).catch(err => {
                console.error("[Socket] Failed to check user offline status:", err.message);
                ioInstance.to("admins").emit("user_status_change", { userId, status: "offline" });
              });
            }).catch(err => {
              console.error("[Socket Redis] SREM failed:", err.message);
              ioInstance.to("admins").emit("user_status_change", { userId, status: "offline" });
            });
          } else {
            console.log(`User ${userId} went offline. Broadcasting user_status_change.`);
            ioInstance.to("admins").emit("user_status_change", { userId, status: "offline" });
          }
        }
      }
    });
  });

  return ioInstance;
};

const getOnlineUsers = async () => {
  if (pubClient) {
    try {
      const keys = await pubClient.keys("server_online_users:*");
      if (keys.length > 0) {
        const union = await pubClient.sunion(...keys);
        return union.map(Number);
      }
      return [];
    } catch (err) {
      console.error("[Socket Redis] SUNION failed, falling back to local Map:", err.message);
    }
  }
  return Array.from(onlineUsers.keys()).map(Number);
};

const isUserOnline = async (userId) => {
  if (pubClient) {
    try {
      const keys = await pubClient.keys("server_online_users:*");
      for (const key of keys) {
        const isMember = await pubClient.sismember(key, Number(userId));
        if (isMember) return true;
      }
      return false;
    } catch (err) {
      console.error("[Socket Redis] SISMEMBER failed, falling back to local Map:", err.message);
    }
  }
  return onlineUsers.has(Number(userId));
};

const sendAdminNotification = (notification) => {
  if (ioInstance) {
    ioInstance.to("admins").emit("new_admin_notification", notification);
  }
};

const sendUserNotification = (userId, notification) => {
  if (ioInstance) {
    ioInstance.to("user_" + userId).emit("new_user_notification", notification);
  }
};

// Graceful cleanup of this process's online user key on shutdown
const cleanupRedisServerKey = async () => {
  if (pubClient) {
    try {
      await pubClient.del(serverKey);
      console.log(`[Socket Redis] Cleaned up server key on shutdown: ${serverKey}`);
    } catch (err) {
      console.error(`[Socket Redis] Failed to delete server key: ${err.message}`);
    }
  }
};

process.on("SIGINT", async () => {
  await cleanupRedisServerKey();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await cleanupRedisServerKey();
  process.exit(0);
});

module.exports = {
  initSocket,
  getOnlineUsers,
  isUserOnline,
  sendAdminNotification,
  sendUserNotification
};
