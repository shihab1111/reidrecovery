import { Request, Response } from "express";
import { JwtPayload } from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";
import { NotificationService } from "./notification.service";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";

const myNotifications = catchAsync(async (req: Request, res: Response) => {
  const userId = (req.user as any)?.id;
  const result = await NotificationService.getMyNotifications(userId, req.query as any);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: "Notifications fetched",
    meta: result.meta,
    data: result.data,
  });
});

const markRead = catchAsync(async (req: Request, res: Response) => {
  const userId = (req.user as any)?.id;
  await NotificationService.markAsRead(userId, req.params.notificationId as string);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: "Notification marked as read",
    data: null,
  });
});

const markAllRead = catchAsync(async (req: Request, res: Response) => {
  const userId = (req.user as any)?.id;
  const result = await NotificationService.markAllRead(userId);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: "All notifications marked as read",
    data: result,
  });
});

const deleteNotificationController = catchAsync(async (req: Request, res: Response) => {
  await NotificationService.deleteNotification(req.params.id as string);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: "Notification deleted successfully",
    data: null,
  });
});

const getAllNotifications = catchAsync(async (req: Request, res: Response) => {
  const { page = "1", limit = "20" } = req.query;
  const result = await NotificationService.getAllNotifications({
    page: Number(page),
    limit: Number(limit),
  });

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: "All notifications fetched",
    meta: result.meta,
    data: result.data,
  });
});

const unreadCount = catchAsync(async (req: Request, res: Response) => {
  const userId = (req.user as any)?.id;
  const result = await NotificationService.getUnreadCount(userId);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: "Unread count fetched",
    data: result,
  });
});
const deleteAllNotification = catchAsync(async (req: Request, res: Response) => {
  const userId = (req.user as any)?.id;

  const result = await NotificationService.deleteAllNotifications(userId);

  sendResponse(res, {
    success: true,
    statusCode: StatusCodes.OK,
    message: "All notifications deleted successfully",
    data: result,
  });
});
export const NotificationController = {
  myNotifications,
  markRead,
  markAllRead,
  deleteNotificationController,
  getAllNotifications,
  unreadCount,
  deleteAllNotification
};
