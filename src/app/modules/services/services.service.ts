import { Service } from "./services.model";
import AppError from "../../errorHelpers/AppError";
import { s3fileUploader } from "../../helpers/s3Uploader";
import httpStatus from "http-status-codes";
import { IService } from "./services.interface";

const createService = async (payload: Partial<IService>, files?: Express.Multer.File[]) => {
  let documentUrls: string[] = [];

  if (files && files.length > 0) {
    const uploadResults = await s3fileUploader.uploadMultipleToS3(files);
    documentUrls = uploadResults.map(result => result.url);
  }

  const service = await Service.create({
    ...payload,
    document: documentUrls,
  });

  return service;
};

const getServiceById = async (id: string) => {
  const service = await Service.findById(id);
  if (!service) {
    throw new AppError(httpStatus.NOT_FOUND, "Service not found");
  }
  return service;
};

const getAllServices = async (page: number = 1, limit: number = 10) => {
  const skip = (page - 1) * limit;

  const [data, total] = await Promise.all([
    Service.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Service.countDocuments(),
  ]);

  return {
    data,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const deleteService = async (id: string) => {
  const service = await Service.findById(id);

  if (!service) {
    throw new AppError(httpStatus.NOT_FOUND, "Service not found");
  }

  // Delete associated documents from S3 if they exist
  if (service.document && service.document.length > 0) {
    const deletePromises = service.document.map((url) =>
      s3fileUploader.deleteFromS3ByUrl(url)
    );
    try {
      await Promise.all(deletePromises);
    } catch (error) {
      
      // Continue with service deletion even if S3 deletion fails
    }
  }

  const deletedService = await Service.findByIdAndDelete(id);
  return deletedService;
};

export const ServicesService = {
  createService,
  getServiceById,
  getAllServices,
  deleteService,
};
