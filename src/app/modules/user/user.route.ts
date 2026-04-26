import express, { NextFunction, Request, Response } from "express"
import { UserControllers } from "./user.controller";
import { checkAuth } from "../../middlewares/checkAuth";
import { Role } from "./user.interface";

import { fileUploader } from "../../helpers/fileUpload";
import { s3fileUploader } from "../../helpers/s3Uploader";

const router = express.Router();

router.post("/register", UserControllers.createDriver);

router.post("/register/admin",
  fileUploader.upload.single('file'), checkAuth(Role.ADMIN),
  (req: Request, res: Response, next: NextFunction) => {
    return UserControllers.createAdmin(req, res, next);
  });



// Step 1: User enters email → send OTP
router.post("/forgot-password", UserControllers.forgotPassword);

// Step 2: Verify OTP
router.post("/verify-otp", UserControllers.verifyOtp);

// Step 3:Reset password
router.post("/reset-password", UserControllers.resetPassword);

router.get("/all-users",checkAuth(Role.ADMIN), UserControllers.getAllUsers)
router.get('/:id', UserControllers.getUserById)

router.delete('/delete',checkAuth(Role.DRIVER), UserControllers.deleteMyAccount)



router.patch(
  "/updateUsers",
  s3fileUploader.upload.single('file'),
  checkAuth(...Object.values(Role)),
  (req: Request, res: Response, next: NextFunction) => {
    return UserControllers.updateUser(req, res, next);
  }
);
router.delete('/admin/:id', checkAuth(Role.ADMIN), UserControllers.deleteUser)
router.patch( "/admin-update/:id",s3fileUploader.upload.single('file'),checkAuth(Role.ADMIN),
  (req: Request, res: Response, next: NextFunction) => {
    return UserControllers.updateUserById(req, res, next);
  }
);





export const UserRoutes = router;