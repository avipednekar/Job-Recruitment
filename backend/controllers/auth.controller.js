import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import crypto from "crypto";
import User from "../models/User.js";
import { generateOTP, sendOTPEmail, sendPasswordResetEmail } from "../utils/email.utils.js";

const JWT_SECRET = process.env.JWT_SECRET || "default_jwt_secret_change_me";
const JWT_EXPIRES_IN = "7d";
const OTP_EXPIRY_MINUTES = 10;
const IS_PRODUCTION = process.env.NODE_ENV === "production";

const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN },
  );
};

// Cookie options
const cookieOptions = {
  httpOnly: true, // JS cannot access (XSS-safe)
  secure: process.env.NODE_ENV === "production", // HTTPS only in prod
  sameSite: "lax", // CSRF protection
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
};

// Helper: send token in both cookie and JSON response
const sendTokenResponse = (res, statusCode, user, token) => {
  res.cookie("token", token, cookieOptions);
  res.status(statusCode).json({
    success: true,
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      profileComplete: user.profileComplete || false,
    },
  });
};

const buildOtpResponse = ({
  email,
  emailSent,
  devOtp,
  successMessage = "Verification code sent to your email",
  failureMessage = "Email delivery failed. Use the development OTP shown here.",
  requiresVerification = true,
}) => {
  const response = {
    success: true,
    email,
    emailSent,
    message: emailSent ? successMessage : failureMessage,
  };

  if (requiresVerification) {
    response.requiresVerification = true;
  }

  if (!emailSent && devOtp) {
    response.devOtp = devOtp;
  }

  return response;
};

const sendVerificationOtp = async ({ email, otp, name, context }) => {
  try {
    await sendOTPEmail(email, otp, name);
    return { emailSent: true };
  } catch (emailErr) {
    console.error(`[AUTH] Failed to ${context} OTP email:`, emailErr.message);

    if (IS_PRODUCTION) {
      throw emailErr;
    }

    console.warn(`[AUTH] Development OTP for ${email}: ${otp}`);
    return { emailSent: false, devOtp: otp };
  }
};

// ─────────────────────────────────────────────
// POST /api/auth/register
// ─────────────────────────────────────────────
export const register = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ error: "Name, email, and password are required" });
    }

    const validRoles = ["job_seeker", "recruiter"];
    const userRole = validRoles.includes(role) ? role : "job_seeker";

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      // If they exist but aren't verified, let them re-register (resend OTP)
      if (!existingUser.isVerified) {
        const otp = generateOTP();
        existingUser.otp = otp;
        existingUser.otpExpiry = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
        existingUser.name = name;
        existingUser.password = password;
        existingUser.role = userRole;
        await existingUser.save();

        const delivery = await sendVerificationOtp({
          email: existingUser.email,
          otp,
          name,
          context: "send",
        });

        return res.status(200).json(buildOtpResponse({
          email: existingUser.email,
          ...delivery,
        }));
      }

      return res
        .status(400)
        .json({ error: "An account with this email already exists" });
    }

    // Generate OTP
    const otp = generateOTP();

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password,
      role: userRole,
      isVerified: false,
      otp,
      otpExpiry: new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000),
    });

    console.log("[AUTH] User registered (pending verification):", user.email, "| role:", user.role);

    // Send OTP email (best-effort — don't fail registration if email fails)
    const delivery = await sendVerificationOtp({
      email: user.email,
      otp,
      name,
      context: "send",
    });

    res.status(201).json(buildOtpResponse({
      email: user.email,
      ...delivery,
    }));
  } catch (error) {
    console.error("[AUTH] Register Error:", error.message);
    if (error.code === 11000) {
      return res.status(400).json({ error: "Email already exists" });
    }
    res.status(500).json({ error: "Registration failed" });
  }
};

// ─────────────────────────────────────────────
// POST /api/auth/verify-otp
// ─────────────────────────────────────────────
export const verifyOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ error: "Email and OTP are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select(
      "+otp +otpExpiry +password",
    );

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    if (user.isVerified) {
      return res.status(400).json({ error: "Email is already verified" });
    }

    if (!user.otp || !user.otpExpiry) {
      return res.status(400).json({ error: "No OTP found. Please request a new one." });
    }

    if (new Date() > user.otpExpiry) {
      return res.status(400).json({ error: "OTP has expired. Please request a new one." });
    }

    if (user.otp !== otp.trim()) {
      return res.status(400).json({ error: "Invalid OTP. Please try again." });
    }

    // Mark as verified and clear OTP fields
    user.isVerified = true;
    user.otp = undefined;
    user.otpExpiry = undefined;
    await user.save({ validateModifiedOnly: true });

    console.log("[AUTH] Email verified:", user.email);

    const token = generateToken(user);
    sendTokenResponse(res, 200, user, token);
  } catch (error) {
    console.error("[AUTH] Verify OTP Error:", error.message);
    res.status(500).json({ error: "Verification failed" });
  }
};

// ─────────────────────────────────────────────
// POST /api/auth/resend-otp
// ─────────────────────────────────────────────
export const resendOTP = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: "Email is required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    if (user.isVerified) {
      return res.status(400).json({ error: "Email is already verified" });
    }

    const otp = generateOTP();
    user.otp = otp;
    user.otpExpiry = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
    await user.save({ validateModifiedOnly: true });

    const delivery = await sendVerificationOtp({
      email: user.email,
      otp,
      name: user.name,
      context: "resend",
    });

    res.json(
      buildOtpResponse({
        email: user.email,
        ...delivery,
        successMessage: "A new verification code has been sent to your email",
      })
    );
  } catch (error) {
    console.error("[AUTH] Resend OTP Error:", error.message);
    res.status(500).json({ error: "Failed to resend OTP" });
  }
};

// ─────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select(
      "+password",
    );
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    // Check email verification
    if (!user.isVerified) {
      const otp = generateOTP();
      user.otp = otp;
      user.otpExpiry = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
      await user.save({ validateModifiedOnly: true });

      const delivery = await sendVerificationOtp({
        email: user.email,
        otp,
        name: user.name,
        context: "send",
      });

      return res.status(403).json({
        error: delivery.emailSent
          ? "Please verify your email first. A new verification code has been sent."
          : "Please verify your email first. Use the development OTP shown here.",
        ...buildOtpResponse({
          email: user.email,
          ...delivery,
        }),
      });
    }

    console.log("[AUTH] User logged in:", user.email);

    const token = generateToken(user);
    sendTokenResponse(res, 200, user, token);
  } catch (error) {
    console.error("[AUTH] Login Error:", error.message);
    res.status(500).json({ error: "Login failed" });
  }
};

// ─────────────────────────────────────────────
// POST /api/auth/logout
// ─────────────────────────────────────────────
export const logout = (req, res) => {
  res.cookie("token", "", { ...cookieOptions, maxAge: 0 });
  res.json({ success: true, message: "Logged out" });
};

// ─────────────────────────────────────────────
// GET /api/auth/me
// ─────────────────────────────────────────────
export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        candidate: user.candidate,
        profileComplete: user.profileComplete || false,
        savedJobsCount: (user.savedJobs || []).length,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch profile" });
  }
};

// ─────────────────────────────────────────────
// POST /api/auth/forgot-password
// ─────────────────────────────────────────────
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: "Email is required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() });

    if (!user) {
      // Don't reveal whether email exists — always return success
      return res.json({
        success: true,
        message: "If an account with that email exists, a reset code has been sent.",
      });
    }

    const otp = generateOTP();
    user.resetOtp = otp;
    user.resetOtpExpiry = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
    await user.save({ validateModifiedOnly: true });

    let emailSent = true;
    try {
      await sendPasswordResetEmail(user.email, otp, user.name);
    } catch (emailErr) {
      console.error("[AUTH] Failed to send reset email:", emailErr.message);
      emailSent = false;
    }

    // In development, expose the OTP if email failed
    const devOtp = !IS_PRODUCTION && !emailSent ? otp : undefined;
    if (devOtp) {
      console.warn(`[AUTH] Development reset OTP for ${user.email}: ${otp}`);
    }

    res.json(
      buildOtpResponse({
        email: user.email,
        emailSent,
        devOtp,
        successMessage: "Password reset code sent to your email.",
        failureMessage: "Email delivery failed.",
        requiresVerification: false,
      })
    );
  } catch (error) {
    console.error("[AUTH] Forgot Password Error:", error.message);
    res.status(500).json({ error: "Failed to process password reset request" });
  }
};

// ─────────────────────────────────────────────
// POST /api/auth/reset-password
// ─────────────────────────────────────────────
export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ error: "Email, OTP, and new password are required" });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select(
      "+resetOtp +resetOtpExpiry",
    );

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    if (!user.resetOtp || !user.resetOtpExpiry) {
      return res.status(400).json({ error: "No reset code found. Please request a new one." });
    }

    if (new Date() > user.resetOtpExpiry) {
      return res.status(400).json({ error: "Reset code has expired. Please request a new one." });
    }

    if (user.resetOtp !== otp.trim()) {
      return res.status(400).json({ error: "Invalid reset code. Please try again." });
    }

    // Update password and clear reset fields
    user.password = newPassword;
    user.resetOtp = undefined;
    user.resetOtpExpiry = undefined;
    await user.save();

    console.log("[AUTH] Password reset successful:", user.email);

    res.json({ success: true, message: "Password reset successful. You can now log in." });
  } catch (error) {
    console.error("[AUTH] Reset Password Error:", error.message);
    res.status(500).json({ error: "Failed to reset password" });
  }
};

// ─────────────────────────────────────────────
// POST /api/auth/google
// ─────────────────────────────────────────────
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

export const googleLogin = async (req, res) => {
  try {
    const { credential } = req.body;

    if (!credential) {
      return res.status(400).json({ error: "Google credential is required" });
    }

    // Verify the Google ID token
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();

    if (!payload || !payload.email) {
      return res.status(400).json({ error: "Invalid Google token" });
    }

    const { email, name, picture, email_verified } = payload;

    if (!email_verified) {
      return res.status(400).json({ error: "Google email is not verified" });
    }

    // Find or create user
    let user = await User.findOne({ email: email.toLowerCase() });

    if (user) {
      // Existing user — ensure verified
      if (!user.isVerified) {
        user.isVerified = true;
        await user.save({ validateModifiedOnly: true });
      }
    } else {
      // New user — auto-create with a random secure password
      const randomPassword = crypto.randomBytes(32).toString("hex");
      user = await User.create({
        name: name || email.split("@")[0],
        email: email.toLowerCase(),
        password: randomPassword,
        role: "job_seeker",
        isVerified: true,
      });
      console.log("[AUTH] New Google user created:", user.email);
    }

    console.log("[AUTH] Google login:", user.email);

    const token = generateToken(user);
    sendTokenResponse(res, 200, user, token);
  } catch (error) {
    console.error("[AUTH] Google Login Error:", error.message);
    res.status(500).json({ error: "Google authentication failed" });
  }
};
