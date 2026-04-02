import mongoose from "mongoose";
import http from "http";
import app from "./app";
import { envVars } from "./app/config/env";
import { connectRedis } from "./app/config/redis.config";
import { setIo } from "./app/modules/socket/socket.store";
import { initSockets } from "./app/modules/socket/socket";
import { Server as SocketIoServer } from "socket.io";

let server: http.Server;

server = http.createServer(app);

const io = new SocketIoServer(server, {
  cors: {
    origin: ["http://localhost:3000", "http://localhost:5173"],
    credentials: true,
  },
});

setIo(io);
initSockets(io);

const startServer = async () => {
  try {
    console.log("Connecting to Redis...");
    await connectRedis();
    console.log("Redis connected.");

    console.log("Connecting to MongoDB...");
    await mongoose.connect(envVars.DB_URL);
    console.log("MongoDB connected.");

    const serverInstance = server.listen(envVars.PORT, () => {
      console.log(`Server is running on port ${envVars.PORT}`);
    });

    serverInstance.on("error", (error: any) => {
      if (error.code === "EADDRINUSE") {
        console.error(`Port ${envVars.PORT} is already in use.`);
      } else {
        console.error("Server error:", error);
      }
    });

  } catch (error) {
    console.error("Failed to start server:", error);
  }
};

(async () => {
  await startServer();
})();
