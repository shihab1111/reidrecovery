import { Router } from "express";
import { AuthControllers } from "./auth.controller";
import passport from "passport";
import { envVars } from "../../config/env";


const router = Router();
router.get("/me", AuthControllers.getMe);
router.post("/login", AuthControllers.credentialsLogin);
router.post("/logout", AuthControllers.logout);
router.post("/refresh-token", AuthControllers.refreshToken);

// Social Login Routes
router.get("/google", AuthControllers.googleLogin);
router.get(
  "/google/callback",
  passport.authenticate("google", {
    session: false,
    failureRedirect: `${envVars.FRONTEND_URL}/login?error=google_auth_failed`,
  }),
  AuthControllers.googleCallback,
);
// router.get(
//   "/apple",
//   AuthControllers.appleStart, 
// );

// // Apple OAuth callback
// router.post(
//   "/apple/callback",
//   passport.authenticate("apple", {
//     session: false,
//     failureRedirect: `${envVars.FRONTEND_URL}/login?error=apple_auth_failed`,
//   }),
//   AuthControllers.appleCallback,
// );

router.post("/login/apple", AuthControllers.appleLoginController);

export const AuthRoutes = router;