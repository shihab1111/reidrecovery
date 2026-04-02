import AppError from "../../errorHelpers/AppError";
import { IUser, Role } from "./user.interface";
import { User } from "./user.model";
import httpStatus from "http-status-codes"
import bcrypt from "bcrypt";
import { envVars } from "../../config/env";
import { fileUploader } from "../../helpers/fileUpload";
import { generateOtp, verifytheOtp } from "../../utils/otp.util";

import { redisClient } from "../../config/redis.config";
import { Truck } from "../Truck/truck.model";
import { s3fileUploader } from "../../helpers/s3Uploader";
import { sendOTPEmail } from "../../utils/email.util";

const OTP_EXPIRE = 3 * 60;

const createDriver = async (payload: Partial<IUser>) => {
    const { email, password, ...rest } = payload;

    if (!email || !password) {
        throw new AppError(httpStatus.BAD_REQUEST, "Email and password are required");
    }

    const isUserExist = await User.findOne({ email });
    
    if (isUserExist ) {
        throw new AppError(httpStatus.BAD_REQUEST, "User already exists");
    }

    const hashedPassword = await bcrypt.hash(
        password,
        Number(envVars.BCRYPT_SALT_ROUND)
    );

    const user = await User.create({
        email,
        password: hashedPassword,
        role: Role.DRIVER,
        ...rest,
    });

    return user;
};


const forgotPassword = async (email: string) => {
    const user = await User.findOne({ email });
    if (!user) throw new AppError(httpStatus.NOT_FOUND, "User not found");

    const otp = generateOtp(5);
    await redisClient.setex(`otp:email:${email}`, OTP_EXPIRE, otp);
    await sendOTPEmail(email, otp );

    return otp;
};

// Step 2: Verify OTP
const verifyOtp = async (email: string, otp: string) => {
    const storedOtp = await redisClient.get(`otp:email:${email}`);
    if (!storedOtp || !verifytheOtp(otp, storedOtp)) {
        throw new AppError(httpStatus.BAD_REQUEST, "Invalid or expired OTP");
    }

    // Optional: Return a temporary flag/token to allow password reset
    // Here, we just delete OTP after verification
    await redisClient.del(`otp:email:${email}`);
    await redisClient.setex(`otp-verified:${email}`, 300, "true");
    return true;
};

// Step 3: Reset Password
const resetPassword = async (email: string, password: string) => {
    const verified = await redisClient.get(`otp-verified:${email}`);
    if (!verified) throw new AppError(400, "OTP not verified");
    await redisClient.del(`otp-verified:${email}`);
    const hashedPassword = await bcrypt.hash(password, Number(envVars.BCRYPT_SALT_ROUND));
    const user = await User.findOneAndUpdate(
        { email },
        { password: hashedPassword },
        { new: true }
    );

    if (!user) throw new AppError(httpStatus.NOT_FOUND, "User not found");
    return null;
};

const createadmin = async (payload: Partial<IUser>, file?: Express.Multer.File) => {
    const { email, password, ...rest } = payload;

    const isUserExist = await User.findOne({ email });
    if (isUserExist) {
        throw new AppError(httpStatus.BAD_REQUEST, "User already Exist")
    }

    let profilePicture: string | undefined;
    if (file) {
        const uploadResult = await fileUploader.uploadToCloudinary(file);
        profilePicture = uploadResult?.secure_url;
    }

    const hashedPassword = await bcrypt.hash(password as string, Number(envVars.BCRYPT_SALT_ROUND))
    const user = await User.create({
        email,
        role: 'ADMIN',
        password: hashedPassword,
        picture: profilePicture,
        ...rest
    })
    return user;
}



const updateUser = async (id: string, payload: Partial<IUser>, file?: Express.Multer.File) => {
   

    if (file) {
        // Get the current user to access old picture
        const currentUser = await User.findById(id);
        
        // Delete old picture from S3 if it exists
        if (currentUser?.picture) {
            try {
                await s3fileUploader.deleteFromS3ByUrl(currentUser.picture);
            } catch (error) {
                
                // Continue with update even if S3 deletion fails
            }
        }
        
        // Upload new picture to S3
        const uploadResult = await s3fileUploader.uploadToS3(file);
        ;
        payload.picture = uploadResult.url; // store S3 URL
    }
    
   if (payload.password && payload.password.trim() !== '') {
        payload.password = await bcrypt.hash(payload.password, Number(envVars.BCRYPT_SALT_ROUND));
    } else {
 
        delete payload.password;
    }

    const updatedUser = await User.findByIdAndUpdate(id, payload, { new: true });

    if (!updatedUser) {
        throw new AppError(httpStatus.NOT_FOUND, 'User not found');
    }

    return updatedUser;
};

interface UserFilters {
    role?: string;
    email?: string;
    contactNumber?: string;
    searchTerm?: string;
    page?:any;
    limit?:any
}

const getAllUsers = async (filters?: UserFilters) => {
  const query: any = { isDeleted: { $ne: true } };

  if (filters?.role) {
    query.role = filters.role;
  }

  if (filters?.email) {
    query.email = { $regex: filters.email, $options: 'i' };
  }

  if (filters?.contactNumber) {
    query.phone = { $regex: filters.contactNumber, $options: 'i' };
  }

  if (filters?.searchTerm) {
    query.$or = [
      { name: { $regex: filters.searchTerm, $options: 'i' } },
      { email: { $regex: filters.searchTerm, $options: 'i' } },
      { phone: { $regex: filters.searchTerm, $options: 'i' } }
    ];
  }

  const page = filters?.page ?? 1;
  const limit = filters?.limit ?? 10;
  const skip = (page - 1) * limit;

  const users = await User.find(query)
    .skip(skip)
    .limit(limit)
    .sort({ createdAt: -1 })
    .lean();

  const totalUsers = await User.countDocuments(query);

  const userIds = users.map(user => user._id);

  const ticketCounts = await Truck.aggregate([
    { $match: { driver: { $in: userIds } } },
    { $group: { _id: "$driver", count: { $sum: 1 } } }
  ]);

  const ticketCountMap = ticketCounts.reduce((acc, curr) => {
    acc[curr._id.toString()] = curr.count;
    return acc;
  }, {} as Record<string, number>);

  const yardageCounts = await Truck.aggregate([
    { $match: { driver: { $in: userIds } } },
    { $group: { _id: "$driver", totalYardage: { $sum: "$yardage" } } }
  ]);

  const yardageCountMap = yardageCounts.reduce((acc, curr) => {
    acc[curr._id.toString()] = curr.totalYardage;
    return acc;
  }, {} as Record<string, number>);

  const data = users.map(user => ({
    ...user,
    totalTickets: ticketCountMap[user._id.toString()] || 0,
    totalYardage: yardageCountMap[user._id.toString()] || 0
  }));

  return {
    data: data,
    meta: {
      total: totalUsers,
      page,
      limit,
      totalPages: Math.ceil(totalUsers / limit),
    }
  };
};

const getUserById = async (id: string) => {
    const user = await User.findById(id);
    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, 'User not found');
    }
    return user;
};

const deleteUser = async (id: string) => {
    const user = await User.findById(id);
    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, 'User not found');
    }
    
    // Delete user's picture from S3 if it exists
    if (user.picture) {
        try {
            await s3fileUploader.deleteFromS3ByUrl(user.picture);
        } catch (error) {
            
            // Continue with user deletion even if S3 deletion fails
        }
    }
    
    const deletedUser = await User.findByIdAndUpdate(id, { isDeleted: true }, { new: true });
    return deletedUser;
};

const blockUser = async (id: string) => {
    const user = await User.findByIdAndUpdate(id, { isblocked: true }, { new: true });
    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, 'User not found');
    }
    return user;
};

const unblockUser = async (id: string) => {
    const user = await User.findByIdAndUpdate(id, { isblocked: false }, { new: true });
    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, 'User not found');
    }
    return user;
};

const deleteMyAccount = async (id: string) => {
    const user = await User.deleteOne({ _id: id });
    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, 'User not found');
    }
    return user;
};


export const UserServices = {
    getAllUsers,

    createDriver,
    createadmin,
    updateUser,
    getUserById,
    deleteUser,
    blockUser,
    unblockUser,
    forgotPassword,
    verifyOtp,
    resetPassword,
    deleteMyAccount

}