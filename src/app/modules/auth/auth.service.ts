import { envVars } from "../../config/env";
import AppError from "../../errorHelpers/AppError";
import { verifyToken } from "../../utils/jwt";
import { createNewAccessTokenWithRefreshToken } from "../../utils/userTokens"
import { User } from "../user/user.model";

const getNewAccessToken = async (refreshToken: string) => {
    const newAccessToken = await createNewAccessTokenWithRefreshToken(refreshToken)

    return {
        accessToken: newAccessToken
    }

}

const getMe = async (accessToken: string) => {
  // 1️⃣ Verify token
  const decoded = verifyToken(
    accessToken,
    envVars.JWT_ACCESS_SECRET as string
  );

  if (
    typeof decoded === "string" ||
    !decoded ||
    typeof (decoded as any).email !== "string"
  ) {
    throw new AppError(401, "Invalid token payload");
  }

  const email = (decoded as any).email;

  // 2️⃣ Find user
  const user = await User.findOne({ email });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  // 3️⃣ Return safe user data
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    picture: user.picture ?? null,
    phone: user.phone ?? null,
    address: user.address ?? null,
  };
};

export const AuthServices={
    getNewAccessToken,
    getMe,
}