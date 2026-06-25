const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

const onlineUsers = new Map(); // Map: userId -> Set of socketIds (to handle multiple tabs/devices)
let ioInstance = null;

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
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
      // Broadcast that this user is now online to all admins
      console.log(`User ${userId} is now online. Broadcasting user_status_change.`);
      ioInstance.to("admins").emit("user_status_change", { userId, status: "online" });
    }
    onlineUsers.get(userId).add(socket.id);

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
        if (userSockets.size === 0) {
          onlineUsers.delete(userId);
          // Broadcast that this user is now offline to all admins
          console.log(`User ${userId} went offline. Broadcasting user_status_change.`);
          ioInstance.to("admins").emit("user_status_change", { userId, status: "offline" });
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
