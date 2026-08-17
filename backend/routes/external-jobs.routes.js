import { Router } from "express";
import {
  fetchExternalJobs,
  triggerExternalJobsSync,
  getExternalJobsSyncStatus,
} from "../controllers/external-jobs.controller.js";
import { optionalProtect } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/", optionalProtect, fetchExternalJobs);
router.post("/sync", triggerExternalJobsSync);
router.get("/sync-status", getExternalJobsSyncStatus);

export default router;

