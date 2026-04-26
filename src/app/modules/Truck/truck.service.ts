import { Truck, ITruck } from "./truck.model";
import AppError from "../../errorHelpers/AppError";
import httpStatus from "http-status-codes";
import { extractTextFromImageBuffer } from "../../utils/vision";
import { parseTruckFromOcrText } from "./truck.parser";
import { NotificationType } from "../notification/notification.interface";
import { Notification } from "../notification/notification.model";
import mongoose from "mongoose";
import { NotificationService } from "../notification/notification.service";
import { s3fileUploader } from "../../helpers/s3Uploader";
import { User } from "../user/user.model";
import { getTicketData } from "../../utils/texttract";

const TRUCK_IMAGES = [
  "https://nicole-reid-bucket.s3.us-east-1.amazonaws.com/trucks/ReidRecovery1.png",
  "https://nicole-reid-bucket.s3.us-east-1.amazonaws.com/trucks/ReidRecovery2.png",
  "https://nicole-reid-bucket.s3.us-east-1.amazonaws.com/trucks/ReidRecovery3.png"
];

const createTruck = async (payload: ITruck, driverId: string, file?: Express.Multer.File) => {
  const { ticket, date: dateString, truckNo, yardage } = payload;

  const yardageNum = Number(yardage);
  if (isNaN(yardageNum)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Yardage must be a number");
  }

  const parsedDate = new Date(dateString);
  if (isNaN(parsedDate.getTime())) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid date format");
  }

  const photo = TRUCK_IMAGES[Math.floor(Math.random() * TRUCK_IMAGES.length)];

  let scanTicket: string | undefined;
  if (file) {
    const uploadResult = await s3fileUploader.uploadToS3(file);
    scanTicket = uploadResult.url;
  }

  const driver = await User.findById(driverId).select("name");
  const driverName = driver?.name || "Unknown";

  const truck = await Truck.create({
    ticket,
    date: dateString,
    truckNo,
    yardage: yardageNum,
    photo,
    driver: driverId,
    ticketphoto: scanTicket,
    driverName: driverName,
  });

  NotificationService.notifyAdminsTicketSubmitted(truck);
  return truck;
};

const updateTruck = async (id: string, payload: Partial<ITruck>) => {
  
  const updatedTruck = await Truck.findByIdAndUpdate(id, payload, { new: true });

  if (!updatedTruck) {
    throw new AppError(httpStatus.NOT_FOUND, "Truck not found");
  }

  return updatedTruck;
};

const getTruck = async (id: string) => {
  const truck = await Truck.findById(id);

  if (!truck) {
    throw new AppError(httpStatus.NOT_FOUND, "Truck not found");
  }

  return truck;
};


 const getadminAllTrucks = async (filters: {
  ticket?: string;
  date?: string;
  driverId?: string;
  page?: number;
  limit?: number;
} = {}) => {
  const { ticket, date, driverId, page = 1, limit = 20 } = filters;
  const query: any = {};

  if (ticket && ticket.trim() !== "") {
    query.ticket = { $regex: ticket, $options: "i" };
  }

  if (date && date.trim() !== "") {
    // Since date is stored as a string in the model, we filter by string match
    // If it's stored as "YYYY-MM-DD", this will work for exact matches.
    query.date = { $regex: date, $options: "i" };
  }

  if (driverId && mongoose.Types.ObjectId.isValid(driverId)) {
    query.driver = driverId;
  }

  const skip = (page - 1) * limit;
  const trucks = await Truck.find(query)
    .populate({ path: "driver", select: "name email phone" })
    .skip(skip)
    .limit(limit)
    .sort({ createdAt: -1 });

  const total = await Truck.countDocuments(query);

  return {
    data: trucks,
    meta: {
      total,
       page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}
const getAllTrucks = async (filters: {
  ticket?: string;
  date?: string;
  driverId?: string;
  driverName?: string;
  page?: number;
  limit?: number;
}) => {
  const { ticket, date, driverId, driverName, page = 1, limit = 10 } = filters;

  const query: any = {};

  // Ticket filter
  if (ticket && ticket.trim() !== "") {
    query.ticket = { $regex: ticket, $options: "i" };
  }

  // Date filter
  if (date && date.trim() !== "") {
    const parsedDate = new Date(date);
    if (!isNaN(parsedDate.getTime())) {
      query.date = parsedDate;
    }
  }

  // Driver ID filter (only if valid)
  if (
    driverId &&
    driverId.trim() !== "" &&
    mongoose.Types.ObjectId.isValid(driverId)
  ) {
    query.driver = driverId;
  }

  const skip = (page - 1) * limit;

  const trucks = await Truck.find(query)
    .populate({ path: "driver", select: "name" })
    .skip(skip)
    .limit(limit);

  const total = await Truck.countDocuments(query);

  return {
    data: trucks,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const getUserAllTrucks = async (filters: { ticket?: string; date?: string },userId: string) => {
  const { ticket, date } = filters;

  const query: any = {
    driver: userId,
  };


  if (ticket) {
    query.ticket = { $regex: ticket, $options: "i" };
  }

  if (date) {
    const parsedDate = new Date(date);

    if (isNaN(parsedDate.getTime())) {
      throw new AppError(httpStatus.BAD_REQUEST, "Invalid date format");
    }

    const startOfDay = new Date(parsedDate);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(parsedDate);
    endOfDay.setHours(23, 59, 59, 999);

    query.date = {
      $gte: startOfDay,
      $lte: endOfDay,
    };
  }

  
  const trucks = await Truck.find(query)
    .populate({ path: "driver", select: "name" })
    .sort({ createdAt: -1 });

  const totalDocuments = await Truck.countDocuments(query);

 
  //  Yardage Stats
  

  const now = new Date();

  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  const startOfYesterday = new Date(now);
  startOfYesterday.setDate(now.getDate() - 1);
  startOfYesterday.setHours(0, 0, 0, 0);

  const endOfYesterday = new Date(now);
  endOfYesterday.setDate(now.getDate() - 1);
  endOfYesterday.setHours(23, 59, 59, 999);

  const stats = await Truck.aggregate([
    { $match: { driver: new mongoose.Types.ObjectId(userId) } },
    {
      $facet: {
        todayYardage: [
          {
            $match: {
              createdAt: { $gte: startOfToday, $lte: endOfToday },
            },
          },
          { $group: { _id: null, total: { $sum: "$yardage" } } },
        ],
        yesterdayYardage: [
          {
            $match: {
              createdAt: { $gte: startOfYesterday, $lte: endOfYesterday },
            },
          },
          { $group: { _id: null, total: { $sum: "$yardage" } } },
        ],
        totalYardage: [
          { $group: { _id: null, total: { $sum: "$yardage" } } },
        ],
      },
    },
  ]);

  const today = stats[0]?.todayYardage[0]?.total || 0;
  const yesterday = stats[0]?.yesterdayYardage[0]?.total || 0;
  const totalYardage = stats[0]?.totalYardage[0]?.total || 0;

  let percentChange = 0;
  let trend: "increment" | "decrement" | "stable" = "stable";

  if (yesterday > 0) {
    percentChange = ((today - yesterday) / yesterday) * 100;
  } else if (today > 0) {
    percentChange = 100;
  }

  if (percentChange > 0) trend = "increment";
  else if (percentChange < 0) trend = "decrement";

  return {
    data: trucks,
    meta: {
      totalDocuments,      
      todayYardage: today,
      yesterdayYardage: yesterday,
      totalYardage,        
      percentChange: Number(percentChange.toFixed(2)),
      trend,
    },
  };
};
const deleteTruck = async (id: string) => {
  const truck = await Truck.findById(id);

  if (!truck) {
    throw new AppError(httpStatus.NOT_FOUND, "Truck not found");
  }

 

  if (truck.ticketphoto) {
    ;
    try {
      const res=await s3fileUploader.deleteFromS3ByUrl(truck.ticketphoto);
      ;
    } catch (error) {
      
      // Continue with deletion even if S3 deletion fails
    }
  }

  const deletedTruck = await Truck.findByIdAndDelete(id);
  return deletedTruck;
};
const getDriverYardageStats = async (driverId: string) => {
  const now = new Date();

  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  const startOfYesterday = new Date(now);
  startOfYesterday.setDate(now.getDate() - 1);
  startOfYesterday.setHours(0, 0, 0, 0);

  const endOfYesterday = new Date(now);
  endOfYesterday.setDate(now.getDate() - 1);
  endOfYesterday.setHours(23, 59, 59, 999);

  const stats = await Truck.aggregate([
    { $match: { driver: new mongoose.Types.ObjectId(driverId) } },
    {
      $facet: {
        todayYardage: [
          {
            $match: {
              createdAt: { $gte: startOfToday, $lte: endOfToday }
            }
          },
          { $group: { _id: null, total: { $sum: "$yardage" } } }
        ],
        yesterdayYardage: [
          {
            $match: {
              createdAt: { $gte: startOfYesterday, $lte: endOfYesterday }
            }
          },
          { $group: { _id: null, total: { $sum: "$yardage" } } }
        ],
        totalYardage: [
          { $group: { _id: null, total: { $sum: "$yardage" } } }
        ]
      }
    }
  ]);

  const today = stats[0]?.todayYardage[0]?.total || 0;
  const yesterday = stats[0]?.yesterdayYardage[0]?.total || 0;
  const total = stats[0]?.totalYardage[0]?.total || 0;

  let percentChange = 0;
  let trend: "increment" | "decrement" | "stable" = "stable";

  if (yesterday > 0) {
    percentChange = ((today - yesterday) / yesterday) * 100;
  } else if (today > 0) {
    percentChange = 100;
  }

  if (percentChange > 0) trend = "increment";
  else if (percentChange < 0) trend = "decrement";

  return {
    todayYardage: today,
    totalYardage: total,
    yesterdayYardage: yesterday,
    percentChange: Number(percentChange.toFixed(2)),
    trend
  };
};
// const createTruckFromImage = async (file: Express.Multer.File) => {
//   if (!file?.buffer) {
//     throw new Error("Image file is required");
//   }

//   const ocrText = await extractTextFromImageBuffer(file.buffer);

//   const parsed = parseTruckFromOcrText(ocrText);

//   // If you want to store the photo, you should upload it to S3/Cloudinary.
//   // For now, you can keep your random photo logic or store placeholder:
//   const photo = undefined;

//   const truck = await Truck.create({
//     ...parsed,
//     photo,
//   });

//   return { truck, ocrText, parsed };
// };
const getTicketsByDriver = async (driverId: string) => {
  const tickets = await Truck.find({ driver: driverId });
  return tickets;
};

const scanTicket = async (file: Express.Multer.File) => {
  if (!file?.buffer) {
    throw new AppError(httpStatus.BAD_REQUEST, "Image file is required");
  }

  try {
    const ticketData = await getTicketData(file.buffer);

    if (!ticketData) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        "Could not extract ticket data from image"
      );
    }

    return {
      success: true,
      ticketInfo: ticketData,
    };
  } catch (error: any) {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      error.message || "Error scanning ticket"
    );
  }
};

export const TruckService = {
  createTruck,
  updateTruck,
  getTruck,
  getAllTrucks,
  getUserAllTrucks,
  deleteTruck,
  // createTruckFromImage,
  getTicketsByDriver,
  getadminAllTrucks,
  getDriverYardageStats,
  scanTicket
};
