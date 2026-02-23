import { Server } from "socket.io";
import { notificationSocket } from "./notification.socket";

export const initSockets = (io: Server) => {
  notificationSocket(io);
};
