import express from "express";
import { ServicesController } from "./services.controller";
import { s3fileUploader } from "../../helpers/s3Uploader";
import { checkAuth } from "../../middlewares/checkAuth";
import { Role } from "../user/user.interface";

const router = express.Router();

router.post(
  "/create",
  checkAuth(...Object.values(Role)),
  s3fileUploader.upload.array("files", 10),
  ServicesController.createService
);

router.get("/:id",checkAuth(...Object.values(Role)), ServicesController.getServiceById);

router.get("/", checkAuth(...Object.values(Role)), ServicesController.getAllServices);

router.delete("/:id", checkAuth(Role.ADMIN), ServicesController.deleteService);

export const ServicesRoutes = router;