// import nodemailer from "nodemailer";
// import { envVars } from "../config/env";

// interface SendOtpEmailParams {
//   to: string;
//   otp: string;
// }

// export async function sendOtpEmail({ to, otp }: SendOtpEmailParams): Promise<boolean> {
//   const transporter = nodemailer.createTransport({
//     host: envVars.SMTP_HOST,
//     port: Number(envVars.SMTP_HOST_PORT),
//     secure: false, // false for TLS port 587
//     auth: {
//       user: envVars.SMTP_USER,
//       pass: envVars.SMTP_PASS,
//     },
//   });

//   const mailOptions = {
//     from: envVars.SMTP_USER, // must match your SMTP account
//     to,
//     subject: "Your OTP Code",
//     text: `Your OTP code is: ${otp}`,
//   };

//   // Send email asynchronously so it doesn't block login
//   transporter.sendMail(mailOptions, (err: Error | null, info: nodemailer.SentMessageInfo) => {
//     if (err) console.error("OTP email error:", err);
//     else console.log("OTP email sent:", info.response);
//   });

//   // Return immediately
//   return true;
// }
import sgMail from "@sendgrid/mail";
import { envVars } from "../config/env";

sgMail.setApiKey(envVars.SENDGRID_API_KEY);

export const sendOTPEmail = async (
  to: string,
  otp: string,
  
) => {
  const msg = {
    to,
    from: envVars.EMAIL_FROM, // must be verified
    templateId: envVars.SENDGRID_TEMPLATE_ID,
    dynamicTemplateData: {
      OTP_CODE: otp,
      USER_NAME: "Reid Recovery",
      EXPIRY_MINUTES: 5,
    },
    subject: "Forgot Password OTP"
  };

  try {
    await sgMail.send(msg);
    console.log("✅ OTP email sent");
  } catch (error: any) {
    console.error(
      "❌ SendGrid error:",
      error.response?.body || error.message
    );
    throw new Error("Email sending failed");
  }
};