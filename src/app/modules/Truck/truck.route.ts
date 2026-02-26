import express from "express";
import { TruckController } from "./truck.controller";
import { fileUploader } from "../../helpers/fileUpload";
import { checkAuth } from "../../middlewares/checkAuth";
import { Role } from "../user/user.interface";

const router = express.Router();

router.post("/create", checkAuth(Role.DRIVER), TruckController.createTruck);


// router.get("/all", TruckController.getAllTrucks);// Updated to support filtering and pagination
// router.post(
//   "/create-from-image",
//   fileUploader.memoryUpload.single("image"),
//   TruckController.createTruckFromImage,
// );
// router.get("/yardage-stats", checkAuth(Role.DRIVER), TruckController.getDriverYardageStats);
router.get("/my-tickets", checkAuth(Role.DRIVER), TruckController.getMyTickets);

router.get("/", checkAuth(Role.DRIVER), TruckController.getUserAllTrucks);

//admin routes
router.get("/admin/all-trucks", checkAuth(Role.ADMIN), TruckController.getadminAllTrucks);
router.patch("/update/:id", checkAuth(Role.ADMIN), TruckController.updateTruck);
router.get("/:id", checkAuth(Role.ADMIN), TruckController.getTruck);
router.delete("/:id", checkAuth(Role.ADMIN), TruckController.deleteTruck);

export const TruckRoutes = router;