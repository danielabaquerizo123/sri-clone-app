import { Router } from "express";
import {
  login,
  register,
  resendVerification,
  verifyEmail,
  findAccountForRecovery,
  forgotPassword,
  confirmRecoveryCode,
  verifyRecoveryOwnership,
  resetPasswordDirect,
} from "../controllers/auth.controller";

const router = Router();

router.post("/login", login);
router.post("/register", register);
router.post("/resend-verification", resendVerification);
router.get("/verify-email", verifyEmail);
router.post("/recovery/find", findAccountForRecovery);
router.post("/recovery/send-code", forgotPassword);
router.post("/recovery/confirm-code", confirmRecoveryCode);
router.post("/recovery/verify", verifyRecoveryOwnership);
router.post("/recovery/reset", resetPasswordDirect);
export default router;
