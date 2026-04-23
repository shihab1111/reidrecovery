import { Types } from "mongoose";
import { Notification } from "./notification.model";
import { INotificationData, NotificationType } from "./notification.interface";
import { getIo } from "../socket/socket.store";
import { sendPushToTokens } from "../../utils/sendPushNotification";
import { User } from "../user/user.model";
import { Role } from "../user/user.interface";

const NOTI_ROOM = (userId: string) => `notification_${userId}`;

// ------------------------------
// SOCKET EMIT
// ------------------------------
const emitNotification = (userIds: (string | Types.ObjectId)[], payload: any,) => {
  try {
    const io = getIo();
    userIds.forEach((id) => io.to(NOTI_ROOM(String(id))).emit("notification", payload));
  } catch (error) {
    
  }
};

// ------------------------------
// SAVE IN-APP
// ------------------------------
const createInApp = async (
  userIds: Types.ObjectId[],
  type: NotificationType,
  title: string,
  body: string,
  data?: INotificationData,
) => {
  if (!userIds.length) return [];

  const docs = userIds.map((id) => ({
    user: id,
    type,
    title,
    body,
    data,
    isRead: false,
  }));

  return Notification.insertMany(docs);
};

// ------------------------------
// PUSH
// ------------------------------
const pushToUserIds = async (
  userIds: Types.ObjectId[],
  title: string,
  body: string,
  data?: INotificationData,
) => {
  const users = await User.find({ _id: { $in: userIds } }).select("fcmTokens");
  const tokens = users.flatMap((u: any) => u.fcmTokens || []).filter(Boolean);
  if (!tokens.length) return;
  return sendPushToTokens(tokens, title, body, data);
};

// ------------------------------
// CORE NOTIFICATIONS
// ------------------------------

// 1️⃣ Driver submits ticket -> notify all admins
const notifyAdminsTicketSubmitted = async (ticket: any) => {

  const admins = await User.find({ role: Role.ADMIN }).select("_id");
  const adminIds = admins.map((a) => a._id as Types.ObjectId);
  if (!adminIds.length) return;

  const title = `${ticket.driverName} submitted a new ticket`; // You can customize this title as needed}";
  const body = `Truck ${ticket.truckNo} - Ticket ${ticket.ticket} submitted (${ticket.yardage} yd)`;
  const data: INotificationData = { ticketId: String(ticket._id), deepLink: `/tickets/${ticket._id}` };

  const notifications = await createInApp(adminIds, NotificationType.TICKET, title, body, data);
  await pushToUserIds(adminIds, title, body, data);

  // Emit each saved notification to its respective user room
  notifications.forEach((notif) => {
    emitNotification([notif.user], notif);
  });
};

// 2️⃣ Admin edits ticket -> notify driver
const notifyDriverTicketUpdated = async (ticket: any) => {
  ;
  const driverId = ticket.driver;
  const userIds = [new Types.ObjectId(driverId)];

  const title = "Ticket Updated";
  const body = `Truck ${ticket.truckNo} - Ticket ${ticket.ticket} was updated by admin.`;
  const data: INotificationData = { ticketId: String(ticket._id), deepLink: `/tickets/${ticket._id}` };

  const notifications = await createInApp(userIds, NotificationType.TICKET, title, body, data);
  await pushToUserIds(userIds, title, body, data);

  notifications.forEach((notif) => {
    emitNotification([notif.user], notif);
  });
};

// 3️⃣ Sync failed -> notify driver
const notifyDriverSyncFailed = async (driverId: string) => {
  const userIds = [new Types.ObjectId(driverId)];
  const title = "Sync Failed";
  const body = "Some tickets failed to sync. Please check your connection.";

  const notifications = await createInApp(userIds, NotificationType.SYSTEM, title, body);
  await pushToUserIds(userIds, title, body);

  notifications.forEach((notif) => {
    emitNotification([notif.user], notif);
  });
};

// 4️⃣ Daily summary -> notify driver
const notifyDriverDailySummary = async (
  driverId: string,
  totalTickets: number,
  totalYardage: number,
) => {
  const userIds = [new Types.ObjectId(driverId)];
  const title = "Daily Summary";
  const body = `You scanned ${totalTickets} tickets. Total: ${totalYardage} yd`;

  const notifications = await createInApp(userIds, NotificationType.SUMMARY, title, body);
  await pushToUserIds(userIds, title, body);

  notifications.forEach((notif) => {
    emitNotification([notif.user], notif);
  });
};

// ------------------------------
// CRUD for Controller
// ------------------------------

const getMyNotifications = async (userId: string, query: Record<string, string>) => {
  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);
  const skip = (page - 1) * limit;
  const userObjectId = new Types.ObjectId(userId);

  const [data, total] = await Promise.all([
    Notification.find({ user: userObjectId }).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments({ user: userObjectId }),
  ]);

  return {
    meta: { page, limit, total, totalPage: Math.ceil(total / limit) },
    data,
  };
};

const markAsRead = async (userId: string, notificationId: string) => {
  await Notification.updateOne({ _id: notificationId, user: userId }, { $set: { isRead: true } });
};

const markAllRead = async (userId: string) => {
  const result = await Notification.updateMany({ user: userId, isRead: false }, { $set: { isRead: true } });
  return { matchedCount: result.matchedCount, modifiedCount: result.modifiedCount };
};

const getUnreadCount = async (userId: string) => {
  const userObjectId = new Types.ObjectId(userId);
  return Notification.countDocuments({ user: userObjectId, isRead: false });
};
const deleteAllNotifications = async (userId: string) => {
  const userObjectId = new Types.ObjectId(userId);

  const result = await Notification.deleteMany({
    user: userObjectId,
  });

  return result;
};
const deleteNotification = async (notificationId: string) => {
  return Notification.deleteOne({ _id: notificationId });
};

const getAllNotifications = async ({ page = 1, limit = 20 }) => {
  const skip = (page - 1) * limit;
  const [data, total] = await Promise.all([
    Notification.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(),
  ]);

  return {
    meta: { page, limit, total, totalPage: Math.ceil(total / limit) },
    data,
  };
};

export const NotificationService = {
  notifyAdminsTicketSubmitted,
  notifyDriverTicketUpdated,
  notifyDriverSyncFailed,
  notifyDriverDailySummary,
  getMyNotifications,
  getUnreadCount,
  markAsRead,
  markAllRead,
  deleteNotification,
  getAllNotifications,
  deleteAllNotifications
};
