import { envVars } from "../../config/env";
import AppError from "../../errorHelpers/AppError";
import { verifyAppleToken } from "../../utils/appleVerify";
import { verifyToken } from "../../utils/jwt";
import { createNewAccessTokenWithRefreshToken, createUserTokens } from "../../utils/userTokens"
import { AuthProviderType } from "../user/user.interface";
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
export const appleLogin = async (
  identityToken: string,
  firstName?: string,
  lastName?: string,
  emailFromRequest?: string
) => {
  const appleUser: any = await verifyAppleToken(identityToken);

  const appleId = appleUser.sub;
  const email = appleUser.email || emailFromRequest;
  
  // Apple name object: { firstName: '...', lastName: '...' }
  const nameFromToken = appleUser.name 
    ? `${appleUser.name.firstName || ""} ${appleUser.name.lastName || ""}`.trim() 
    : null;
    
  const providedName = firstName || lastName 
    ? `${firstName || ""} ${lastName || ""}`.trim() 
    : null;

  const finalName = firstName || lastName || "Apple User";

  console.log("appleuser getting after decode", appleUser);

  // 1. Try finding by appleId (auth_providers)
  let user = await User.findOne({
    auth_providers: {
      $elemMatch: { provider: AuthProviderType.APPLE, providerID: appleId },
    },
  });

  if (!user && email) {
    user = await User.findOne({ email });
    if (user) {
      user.auth_providers = user.auth_providers ?? [];
      user.auth_providers.push({
        provider: AuthProviderType.APPLE,
        providerID: appleId,
      });
      await user.save();
    }
  }

  if (!user) {
    user = await User.create({
      email: email || `apple_${appleId}@placeholder.com`,
      name: finalName,
      isVerified: true,
      auth_providers: [
        { provider: AuthProviderType.APPLE, providerID: appleId },
      ],
    });

    const tokens = createUserTokens(user.toObject());
    const { password: pwd, ...userWithoutPassword } = user.toObject();

    return {
      success: true,
      isNewUser: true,
      message: "User registered successfully",
      data: {
        user: userWithoutPassword,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    };
  }

  const tokens = createUserTokens(user.toObject());
  const { password: pwd, ...userWithoutPassword } = user.toObject();

  return {
    success: true,
    isNewUser: false,
    message: "Login successful",
    data: {
      user: userWithoutPassword,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    },
  };
};

export const AuthServices={
    getNewAccessToken,
    getMe,
    appleLogin, 
}