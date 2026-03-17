import { Truck } from "../Truck/truck.model";
import { Role } from "../user/user.interface";
import { User } from "../user/user.model";
import mongoose from "mongoose";


const getDashboardStats = async () => {
  const now = new Date();

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);

  const endOfYesterday = new Date(startOfToday);
  endOfYesterday.setMilliseconds(-1);

  // Week ranges
  const startOfThisWeek = new Date();
  startOfThisWeek.setDate(now.getDate() - 7);

  const startOfLastWeek = new Date();
  startOfLastWeek.setDate(now.getDate() - 14);

  const endOfLastWeek = new Date();
  endOfLastWeek.setDate(now.getDate() - 7);

  const [
    totalYardageResult,
    totalTickets,
    totalDrivers,
    todaysYardageResult,
    ticketsPerDriver,
    yardagePerDay,
    yardagePerMonth,

    // weekly yardage
    thisWeekYardage,
    lastWeekYardage,

    // weekly tickets
    thisWeekTickets,
    lastWeekTickets,

    // yesterday yardage
    yesterdayYardage,

    // yesterday tickets
    yesterdayTickets,

    // today tickets
    todayTickets,

    // total unique trucks
    totalTrucksResult,
  ] = await Promise.all([
    Truck.aggregate([{ $group: { _id: null, total: { $sum: "$yardage" } } }]),

    Truck.countDocuments(),

    User.countDocuments({
      role: Role.DRIVER,
      isDeleted: false,
    }),

    Truck.aggregate([
      { $match: { createdAt: { $gte: startOfToday, $lte: endOfToday } } },
      { $group: { _id: null, total: { $sum: "$yardage" } } },
    ]),

    // tickets per driver
    Truck.aggregate([
      {
        $group: {
          _id: "$driver",
          totalTickets: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "driverInfo",
        },
      },
      { $unwind: "$driverInfo" },
      {
        $project: {
          driverName: "$driverInfo.name",
          totalTickets: 1,
        },
      },
    ]),

    // yardage per day
    Truck.aggregate([
      {
        $group: {
          _id: {
            year: { $year: "$createdAt" },
            month: { $month: "$createdAt" },
            day: { $dayOfMonth: "$createdAt" },
          },
          totalYardage: { $sum: "$yardage" },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1, "_id.day": 1 } },
    ]),

    // yardage per month
    Truck.aggregate([
      {
        $group: {
          _id: {
            year: { $year: "$createdAt" },
            month: { $month: "$createdAt" },
          },
          totalYardage: { $sum: "$yardage" },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),

    // this week yardage
    Truck.aggregate([
      { $match: { createdAt: { $gte: startOfThisWeek } } },
      { $group: { _id: null, total: { $sum: "$yardage" } } },
    ]),

    // last week yardage
    Truck.aggregate([
      {
        $match: {
          createdAt: { $gte: startOfLastWeek, $lt: endOfLastWeek },
        },
      },
      { $group: { _id: null, total: { $sum: "$yardage" } } },
    ]),

    // this week tickets
    Truck.countDocuments({
      createdAt: { $gte: startOfThisWeek },
    }),

    // last week tickets
    Truck.countDocuments({
      createdAt: { $gte: startOfLastWeek, $lt: endOfLastWeek },
    }),

    // yesterday yardage
    Truck.aggregate([
      {
        $match: {
          createdAt: { $gte: startOfYesterday, $lte: endOfYesterday },
        },
      },
      { $group: { _id: null, total: { $sum: "$yardage" } } },
    ]),

    // yesterday tickets
    Truck.countDocuments({
      createdAt: { $gte: startOfYesterday, $lte: endOfYesterday },
    }),

    // today tickets
    Truck.countDocuments({
      createdAt: { $gte: startOfToday, $lte: endOfToday },
    }),

    // total unique trucks
    Truck.distinct("truckNo"),
  ]);

  const thisWeekYardageTotal = thisWeekYardage[0]?.total || 0;
  const lastWeekYardageTotal = lastWeekYardage[0]?.total || 0;

  const todayYardage = todaysYardageResult[0]?.total || 0;
  const yesterdayYardageTotal = yesterdayYardage[0]?.total || 0;

  const yardageChange =
    lastWeekYardageTotal === 0
      ? 0
      : ((thisWeekYardageTotal - lastWeekYardageTotal) / lastWeekYardageTotal) *
      100;

  const ticketChange =
    lastWeekTickets === 0
      ? 0
      : ((thisWeekTickets - lastWeekTickets) / lastWeekTickets) * 100;

  const todayYardageChange =
    yesterdayYardageTotal === 0
      ? 0
      : ((todayYardage - yesterdayYardageTotal) / yesterdayYardageTotal) * 100;

  return {
    totalYardage: totalYardageResult[0]?.total || 0,
    totalDrivers,
    totalTrucks: totalTrucksResult.length,
    todaysYardage: todayYardage,
    totalTickets,

    ticketsPerDriver,
    yardagePerDay,
    yardagePerMonth,

    rawStats: {
      thisWeekYardage: thisWeekYardageTotal,
      lastWeekYardage: lastWeekYardageTotal,
      yesterdayYardage: yesterdayYardageTotal,
      todayYardage: todayYardage,
      thisWeekTickets,
      lastWeekTickets,
      yesterdayTickets,
      todayTickets,
    },

    changes: {
      yardageVsLastWeek: yardageChange,
      ticketsVsLastWeek: ticketChange,
      todaysYardageVsYesterday: todayYardageChange,
    },
  };
};

interface ExportFilters {
  startDate?: string;
  endDate?: string;
  driverId?: string;
  driverName?: string;
}

const getDriverTicketsForExport = async (filters: ExportFilters = {}) => {
  const query: any = {};

  // 1. Date Range Filter
  if (filters.startDate || filters.endDate) {
    query.createdAt = {};
    if (filters.startDate) query.createdAt.$gte = new Date(filters.startDate);
    if (filters.endDate) {
      const end = new Date(filters.endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  // 2. Driver Filter (by ID) directly on Truck if provided
  if (filters.driverId) {
    query.driver = filters.driverId;
  }

  let tickets = await Truck.find(query).populate("driver", "name email contactNumber role").lean();

  // 3. Driver Filter (by Name) - requires filtering in memory or complex aggregation
  // Since we populate, we can filter in memory or use aggregation.
  // Given the previous pattern, let's filter in memory if driverName is provided,
  // or we could use aggregation. Let's stick to `find` and filter in memory for simplicity if dataset is reasonable,
  // or use aggregation if we want to be robust. 
  // However, if driverName is partial match, memory filter is easier on populated field.
  if (filters.driverName) {
    const searchTerm = filters.driverName.toLowerCase();
    tickets = tickets.filter((ticket: any) =>
      ticket.driver && ticket.driver.name.toLowerCase().includes(searchTerm)
    );
  }

  return tickets;
};


const getDriverComparisonStats = async (filters: ExportFilters = {}) => {
  const matchStage: any = {};

  // 1. Date Range Filter
  if (filters.startDate || filters.endDate) {
    matchStage.createdAt = {};
    if (filters.startDate) matchStage.createdAt.$gte = new Date(filters.startDate);
    if (filters.endDate) {
      const end = new Date(filters.endDate);
      end.setHours(23, 59, 59, 999);
      matchStage.createdAt.$lte = end;
    }
  }

  // 2. Driver ID Filter
  if (filters.driverId) {
    matchStage.driver = new mongoose.Types.ObjectId(filters.driverId);
  }

  const pipeline: any[] = [
    { $match: matchStage },
    {
      $facet: {
        // 1. Calculate overall total yardage
        grandTotal: [
          { $group: { _id: null, totalYardage: { $sum: "$yardage" }, totalTickets: { $sum: 1 } } }
        ],
        // 2. Calculate per-driver stats
        byDriver: [
          {
            $group: {
              _id: "$driver",
              totalYardage: { $sum: "$yardage" },
              totalTickets: { $sum: 1 }
            }
          },
          {
            $lookup: {
              from: "users",
              localField: "_id",
              foreignField: "_id",
              as: "driverInfo"
            }
          },
          { $unwind: "$driverInfo" },
          {
            $project: {
              driverId: "$_id",
              driverName: "$driverInfo.name",
              driverEmail: "$driverInfo.email",
              driverPhone: { $ifNull: ["$driverInfo.phone", "N/A"] },
              totalYardage: 1,
              totalTickets: 1
            }
          },
          { $sort: { totalYardage: -1 } }
        ]
      }
    }
  ];

  // If filtering by driver name, we need to filter AFTER lookup in the `byDriver` pipeline
  if (filters.driverName) {
    // Inject a match stage into the `byDriver` pipeline after $project
    const byDriverPipeline = pipeline[1].$facet.byDriver;
    byDriverPipeline.push({
      $match: {
        driverName: { $regex: filters.driverName, $options: "i" }
      }
    });
  }

  const result = await Truck.aggregate(pipeline);

  const grandTotalYardage = result[0].grandTotal[0]?.totalYardage || 0;
  const grandTotalTickets = result[0].grandTotal[0]?.totalTickets || 0;
  const driverStats = result[0].byDriver || [];

  return {
    grandTotalYardage,
    grandTotalTickets,
    driverStats
  };
};


const getUnifiedStats = async (filters: ExportFilters = {}) => {
  const matchStage: any = {};

  // 1. Date Range Handling (Default to TODAY if not provided)
  if (!filters.startDate && !filters.endDate) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    matchStage.createdAt = {
      $gte: startOfToday,
      $lte: endOfToday
    };
  } else {
    // Use provided dates
    if (filters.startDate || filters.endDate) {
      matchStage.createdAt = {};
      if (filters.startDate) matchStage.createdAt.$gte = new Date(filters.startDate);
      if (filters.endDate) {
        const end = new Date(filters.endDate);
        end.setHours(23, 59, 59, 999);
        matchStage.createdAt.$lte = end;
      }
    }
  }

  // 2. Driver ID Filter
  if (filters.driverId) {
    matchStage.driver = new mongoose.Types.ObjectId(filters.driverId);
  }

  const result = await Truck.aggregate([
    { $match: matchStage },
    {
      $facet: {
        // Facet 1: Day Wise
        dayWise: [
          {
            $group: {
              _id: {
                year: { $year: "$createdAt" },
                month: { $month: "$createdAt" },
                day: { $dayOfMonth: "$createdAt" },
              },
              totalYardage: { $sum: "$yardage" },
              totalTickets: { $sum: 1 }
            },
          },
          { $sort: { "_id.year": 1, "_id.month": 1, "_id.day": 1 } },
        ],
        // Facet 2: Driver Wise
        driverWise: [
          {
            $group: {
              _id: "$driver",
              totalYardage: { $sum: "$yardage" },
              totalTickets: { $sum: 1 }
            }
          },
          {
            $lookup: {
              from: "users",
              localField: "_id",
              foreignField: "_id",
              as: "driverInfo"
            }
          },
          { $unwind: "$driverInfo" },
          {
            $project: {
              driverId: "$_id",
              driverName: "$driverInfo.name",
              totalYardage: 1,
              totalTickets: 1
            }
          }
        ]
      }
    }
  ]);

  return {
    dayWise: result[0].dayWise || [],
    driverWise: result[0].driverWise || []
  };
};
const getSpecificDriverData = async (driverId: string) => {
  const driver = await User.findOne({ _id: driverId, role: Role.DRIVER, isDeleted: false }).lean();
  if (!driver) {
    throw new Error("Driver not found");
  }

  const tickets = await Truck.find({ driver: driverId }).sort({ createdAt: -1 }).lean();

  const totalYardage = tickets.reduce((sum, t) => sum + (t.yardage || 0), 0);
  const totalTickets = tickets.length;

  return {
    driver,
    tickets,
    summary: {
      totalYardage,
      totalTickets,
    },
  };
};
export const DashboardService = {
  getDashboardStats,
  getDriverTicketsForExport,
  getDriverComparisonStats,
  getUnifiedStats,
  getSpecificDriverData
};
