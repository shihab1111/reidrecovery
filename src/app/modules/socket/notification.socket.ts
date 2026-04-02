import { Server, Socket } from "socket.io";

export const notificationSocket = (io: Server) => {
  io.on("connection", (socket: Socket) => {
    ;

    socket.on("join-notification", (userId: string) => {
      socket.join(`notification_${userId}`);
      ;
    });

    socket.on("leave-notification", (userId: string) => {
      socket.leave(`notification_${userId}`);
      ;
    });

    socket.on("join-task", (taskId: string) => {
      socket.join(`task_${taskId}`);
      ;
    });

    socket.on("leave-task", (taskId: string) => {
      socket.leave(`task_${taskId}`);
      ;
    });

    socket.on("join-ticket", (ticketId: string) => {
      socket.join(`ticket_${ticketId}`);
      ;
    });

    socket.on("leave-ticket", (ticketId: string) => {
      socket.leave(`ticket_${ticketId}`);
      ;
    });

    socket.on("disconnect", () => {
      ;
    });
  });
};
