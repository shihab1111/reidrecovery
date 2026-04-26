import { Request, Response, NextFunction } from "express";
import { TruckService } from "./truck.service";
import { sendResponse } from "../../utils/sendResponse";
import { catchAsync } from "../../utils/catchAsync";
import httpStatus from "http-status-codes";
import { Truck } from "./truck.model";
import AppError from "../../errorHelpers/AppError";
import { User } from "../user/user.model";
import mongoose from "mongoose";
import { get } from "http";
import { NotificationService } from "../notification/notification.service";
import { getTicketData } from "../../utils/texttract";


const createTruck = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = (req.user as any)?.id;
  ;

  let payload = {};
  if (req.body.data) {
    payload = JSON.parse(req.body.data);
  } else {
    payload = req.body;
  }

  const file = req.file;

  const truck = await TruckService.createTruck(payload as any, userId, file);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Truck created successfully",
    data: truck,
  });
});

const updateTruck = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  const { id } = req.params;
  const updatedTruck = await TruckService.updateTruck(id as string, req.body);
  await NotificationService.notifyDriverTicketUpdated(updatedTruck);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Truck updated successfully",
    data: updatedTruck,
  });
});

const getTruck = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  const { id } = req.params;
  const truck = await TruckService.getTruck(id as string);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Truck retrieved successfully",
    data: truck,
  });
});


const getUserAllTrucks = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = (req.user as any)?.id;// Extract logged-in user's ID
  const { ticket, date } = req.query;

  const filters = {
    ticket: ticket as string,
    date: date as string
  };

  const result = await TruckService.getUserAllTrucks(filters, userId);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "All trucks retrieved successfully",
    data: result.data,
    meta: result.meta,
  });
});

const getadminAllTrucks = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
const { ticket, date, driverId, page, limit } = req.query;

  const filters = {
    ticket: ticket as string,
    date: date as string,
    driverId: driverId as string,
    page: page ? Number(page) : undefined,
    limit: limit ? Number(limit) : undefined,
  };


  const result = await TruckService.getadminAllTrucks(filters);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "All trucks retrieved successfully",
    data: result.data,
    meta: result.meta,
  });
});

const deleteTruck = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  const { id } = req.params;
  const deletedTruck = await TruckService.deleteTruck(id as string);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Truck deleted successfully",
    data: deletedTruck,
  });
});
// const createTruckFromImage = catchAsync(async (req: Request, res: Response) => {
//   const result = await TruckService.createTruckFromImage(req.file as any);

//   sendResponse(res, {
//     success: true,
//     statusCode: httpStatus.CREATED,
//     message: "Truck created from image successfully",
//     data: result.truck,
//     meta: {
//       parsed: result.parsed,
//       // remove ocrText in production if you want
//       ocrText: result.ocrText,
//     },
//   });
// });

const getMyTickets = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = (req.user as any)?.id;// Extract logged-in user's ID
  const result = await TruckService.getTicketsByDriver(userId);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Tickets retrieved successfully",
    data: result,
  });
});
const getDriverYardageStats = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = (req.user as any)?.id;
  const stats = await TruckService.getDriverYardageStats(userId);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Driver yardage stats retrieved successfully",
    data: stats,
  });
});

const scanTicket = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  const file = req.file;

  if (!file) {
    throw new AppError(httpStatus.BAD_REQUEST, "No image file provided");
  }

  const ticketData = await TruckService.scanTicket(file);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Ticket scanned successfully",
    data: ticketData,
  });
});

export const TruckController = {
  createTruck,
  updateTruck,
  getTruck,
  deleteTruck,
  getUserAllTrucks,
  // createTruckFromImage,
  getMyTickets,
  getadminAllTrucks,
  getDriverYardageStats,
  scanTicket
};
