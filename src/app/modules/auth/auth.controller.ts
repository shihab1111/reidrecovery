import { catchAsync } from "../../utils/catchAsync";
import { NextFunction, Request, Response } from "express";
import AppError from "../../errorHelpers/AppError";
import { createUserTokens } from "../../utils/userTokens";
import { setAuthCookie } from "../../utils/setCookie";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus, { StatusCodes } from "http-status-codes";
import { appleLogin, AuthServices } from "./auth.service";
import { User } from "../user/user.model";
import { IsActive } from "../user/user.interface";
import bcrypt from "bcrypt";
import passport from "passport";
import { envVars } from "../../config/env";
import { normalizeTokens } from "../../utils/normalizeTokens";
import { UserServices } from "../user/user.service";


function sanitizeRedirect(input: unknown) {
  if (typeof input !== "string") return "/";
  if (!input.startsWith("/")) return "/";
  if (input.startsWith("//")) return "/";
  return input;
}

function encodeState(payload: any) {
  const json = JSON.stringify(payload);
  return Buffer.from(json, "utf8").toString("base64url");
}
function decodeState(state?: string) {
  if (!state) return null;
  try {
    const json = Buffer.from(state, "base64url").toString("utf8");
    return JSON.parse(json);
  } catch {
    return null;
  }
}

const credentialsLogin = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    passport.authenticate(
      "local",
      { session: false },
      async (err: any, user: any, info: any) => {
        if (err) return next(err);
        if (!user)
          return next(
            new AppError(
              StatusCodes.FORBIDDEN,
              info?.message || "Login failed",
            ),
          );

        // ✅ Check if user is active
        if (user.isActive !== IsActive.ACTIVE) {
          return next(
            new AppError(
              StatusCodes.FORBIDDEN,
              `Your account is ${user.isActive.toLowerCase()}. Please contact support.`,
            ),
          );
        }

        const userTokens = await createUserTokens(user);

        // Remove password from response
        const { password: pwd, ...rest } = (user as any).toObject ? (user as any).toObject() : user;

        // Set cookies
        setAuthCookie(res, userTokens);

        sendResponse(res, {
          success: true,
          statusCode: httpStatus.OK,
          message: "User Logged In Successfully",
          data: {
            accessToken: userTokens.accessToken,
            refreshToken: userTokens.refreshToken,
            user: rest,
          },
        });
      },
    )(req, res, next);
  },
);
// --------------------
// Logout
// --------------------
const logout = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  res.clearCookie("accessToken", {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
  });
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
  });

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "User Logged Out Successfully",
    data: null,
  });
});

// --------------------
// Get Logged-in User
// --------------------
// auth.controller.ts

const getMe = catchAsync(async (req: Request, res: Response) => {
  let accessToken: string | undefined;

  // 1️⃣ Check Authorization Header
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer ")
  ) {
    accessToken = req.headers.authorization.split(" ")[1];
  }

  // 2️⃣ If not in header, check cookies
  if (!accessToken && req.cookies?.accessToken) {
    accessToken = req.cookies.accessToken;
  }

  // 3️⃣ If still missing
  if (!accessToken) {
    throw new AppError(403, "No token received");
  }

  // ✅ Pass token directly to service
  const result = await AuthServices.getMe(accessToken);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "User retrieved successfully!",
    data: result,
  });
});
// --------------------
// Social Login
// --------------------
const googleLogin = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  const platform = req.query.platform as string;
  const state = encodeState({ platform }); // encodes {platform: "mobile"}

  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
    state,
  })(req, res, next);
});

const googleCallback = catchAsync(async (req: Request, res: Response) => {
  const user = req.user as any;
  if (!user?._id)
    throw new AppError(StatusCodes.FORBIDDEN, "Google login failed");

  // ✅ Check if user is active
  if (user.isActive !== IsActive.ACTIVE) {
    throw new AppError(
      StatusCodes.FORBIDDEN,
      `Your account is ${user.isActive.toLowerCase()}. Please contact support.`,
    );
  }

  const userTokens = await createUserTokens(user);
  setAuthCookie(res, userTokens);


  // Get redirect from state
  const decoded = decodeState(req.query.state as string);
  const redirect = sanitizeRedirect(decoded?.redirect);

  const isMobile = decoded?.platform === "mobile";

  if (isMobile) {

    return res.redirect(
      `reidrecovery://auth/callback?token=${userTokens.accessToken}&userId=${user._id}`
    );
  }

  res.redirect(
    `${redirect}?token=${userTokens.accessToken}&userId=${user._id}`,
  );
});


// --------------------
// Refresh Token
// --------------------
const refreshToken = catchAsync(async (req: Request, res: Response) => {
  const { refreshToken: token } = req.cookies;

  const result = await AuthServices.getNewAccessToken(token);

  setAuthCookie(res, { accessToken: result.accessToken });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Access token refreshed successfully",
    data: result,
  });
});

const appleStart = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const platform = req.query.platform as string;
    const redirect = sanitizeRedirect(req.query.redirect);
    const state = encodeState({ platform, redirect });
    passport.authenticate("apple", {
      session: false,
      scope: ["name", "email"],
      state, // comes back in req.body (form_post) or req.query
    })(req, res, next);
  },
);

const appleCallback = catchAsync(async (req: Request, res: Response) => {
  const user = req.user as any;
  if (!user?._id)
    throw new AppError(StatusCodes.FORBIDDEN, "Apple login failed");

  // ✅ Check if user is active
  if (user.isActive !== IsActive.ACTIVE) {
    throw new AppError(
      StatusCodes.FORBIDDEN,
      `Your account is ${user.isActive.toLowerCase()}. Please contact support.`,
    );
  }

  // const { fcmToken, fcmTokens } = req.query; // app can send via query
  // const tokensToAdd = normalizeTokens(fcmTokens ?? fcmToken);
  // if (tokensToAdd.length > 0) {
  //   await UserServices.fcmTokenUpdate(
  //     user._id.toString(),
  //     undefined,
  //     tokensToAdd,
  //   );
  // }

  const tokens = await createUserTokens(user);
  setAuthCookie(res, tokens);

  // Apple uses response_mode=form_post - state comes in req.body, not req.query
  const rawState = req.body?.state ?? req.query?.state;
  const stateString =
    typeof rawState === "string"
      ? rawState
      : Array.isArray(rawState) && typeof rawState[0] === "string"
        ? rawState[0]
        : undefined;

  const decoded = decodeState(stateString);
  const redirect = sanitizeRedirect(decoded?.redirect);
  const isMobile = decoded?.platform === "mobile";

  if (isMobile) {
    return res.redirect(
      `reidrecovery://auth/callback?token=${tokens.accessToken}&userId=${user._id}`
    );
  }

  res.redirect(
    `${redirect}?token=${tokens.accessToken}&userId=${user._id}`,
  );
});

export const appleLoginController = async (req: Request, res: Response) => {
  try {
    const { identityToken, firstName, lastName, email } = req.body;
    console.log("send from frontend", identityToken, firstName, lastName, email);

    if (!identityToken) {
      return sendResponse(res, {
        statusCode: 400,
        success: false,
        message: "identityToken required",
        data: null,
      });
    }

    const result = await appleLogin(identityToken, firstName, lastName, email);

    if (result.data?.accessToken && result.data?.refreshToken) {
      setAuthCookie(res, {
        accessToken: result.data.accessToken,
        refreshToken: result.data.refreshToken,
      });
    }

    console.log("Response sending to flutter", result);
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: result.message,
      data: result.data,
    });
  } catch (err: any) {
    sendResponse(res, {
      statusCode: 500,
      success: false,
      message: err.message,
      data: null,
    });
  }
};
export const AuthControllers = {
  credentialsLogin,
  logout,
  getMe,
  appleLoginController,
  googleLogin,
  googleCallback,
  refreshToken,
  appleStart,
  appleCallback,
};
