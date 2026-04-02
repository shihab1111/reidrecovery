/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";

import { fcmMessaging } from "../config/firebase.config";
import AppError from "../errorHelpers/AppError";

/**
 * FCM data payload must be string -> string.
 * This helper converts any values to strings safely.
 */
const normalizeData = (data: Record<string, any> = {}) => {
  const normalized: Record<string, string> = {};
  Object.entries(data).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    normalized[k] = typeof v === "string" ? v : String(v);
  });
  return normalized;
};

interface PushResult {
  successCount: number;
  failureCount: number;
  invalidTokens: string[];
  failedTokens: string[];
  response: any;
}

export const sendPushNotification = async (
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, any> = {},
): Promise<PushResult> => {
  if (!tokens || tokens.length === 0) {
    ;
    return {
      successCount: 0,
      failureCount: 0,
      invalidTokens: [],
      failedTokens: [],
      response: null,
    };
  }

  // ✅ Remove empty tokens + duplicate tokens
  const uniqueTokens = Array.from(
    new Set(tokens.filter((t) => typeof t === "string" && t.trim().length > 0)),
  );

  if (uniqueTokens.length === 0) {
    ;
    return {
      successCount: 0,
      failureCount: 0,
      invalidTokens: [],
      failedTokens: [],
      response: null,
    };
  }

  try {
    const message = {
      notification: {
        title,
        body,
      },
      data: normalizeData(data),
      tokens: uniqueTokens,
    };

    // ✅ Firebase multicast send
    const response = await fcmMessaging().sendEachForMulticast(message);

    ;

    const invalidTokens: string[] = [];
    const failedTokens: string[] = [];

    if (response.failureCount > 0) {
      response.responses.forEach((resp: any, idx: number) => {
        if (!resp.success) {
          const token = uniqueTokens[idx];
          failedTokens.push(token);

          const code = resp?.error?.code;

          // Common invalid token codes
          if (
            code === "messaging/registration-token-not-registered" ||
            code === "messaging/invalid-registration-token"
          ) {
            invalidTokens.push(token);
          }

          
        }
      });

     
    } else {
     
    }

    return {
      successCount: response.successCount,
      failureCount: response.failureCount,
      invalidTokens,
      failedTokens,
      response,
    };
  } catch (error: any) {
   

    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      "Failed to send push notification",
    );
  }
};
