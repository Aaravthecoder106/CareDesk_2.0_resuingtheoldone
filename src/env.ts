import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  /*
   * Serverside Environment variables, not available on the client.
   * Will throw if you access these variables on the client.
   */
  server: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).default('placeholder'),
    GEMINI_API_KEY: z.string().min(1).default('placeholder'),
    RAZORPAY_KEY_ID: z.string().min(1).default('placeholder'),
    RAZORPAY_KEY_SECRET: z.string().min(1).default('placeholder'),
    RAZORPAY_WEBHOOK_SECRET: z.string().min(1).default('placeholder'),
    RAZORPAY_PLAN_PRO_INDIVIDUAL_MONTHLY: z.string().min(1).default('placeholder'),
    RAZORPAY_PLAN_PRO_INDIVIDUAL_ANNUAL: z.string().min(1).default('placeholder'),
    RAZORPAY_PLAN_FAMILY_MONTHLY: z.string().min(1).default('placeholder'),
    RAZORPAY_PLAN_FAMILY_ANNUAL: z.string().min(1).default('placeholder'),
    WHATSAPP_ACCESS_TOKEN: z.string().min(1).default('placeholder'),
    WHATSAPP_PHONE_NUMBER_ID: z.string().min(1).default('placeholder'),
    WHATSAPP_VERIFY_TOKEN: z.string().min(1).default('placeholder'),
    OPENWA_BASE_URL: z.string().min(1).default('placeholder'),
    OPENWA_API_KEY: z.string().min(1).default('placeholder'),
    OPENWA_SESSION_ID: z.string().min(1).default('placeholder'),
    OPENWA_WEBHOOK_SECRET: z.string().min(1).default('placeholder'),
    TWILIO_ACCOUNT_SID: z.string().min(1).default('placeholder'),
    TWILIO_AUTH_TOKEN: z.string().min(1).default('placeholder'),
    TWILIO_WHATSAPP_FROM: z.string().min(1).default('placeholder'),
    TWILIO_CONSENT_CONTENT_SID: z.string().min(1).default('placeholder'),
    TWILIO_CHECKIN_CONTENT_SID: z.string().min(1).default('placeholder'),
    CRON_SECRET: z.string().min(1).default('placeholder'),
  },

  /*
   * Environment variables available on the client (and server).
   * MUST be prefixed with `NEXT_PUBLIC_`.
   */
  client: {
    NEXT_PUBLIC_SUPABASE_URL: z.string().url().default('https://cjunddxfqxlryobvnoyh.supabase.co'),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).default('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNqdW5kZHhmcXhscnlvYnZub3loIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQyOTEzNDIsImV4cCI6MjA5OTg2NzM0Mn0.etYPoZdwnEbFW-UXdknSqXlmHL1XqLXt6916l_XFG4I'),
  },

  /*
   * Due to how Next.js bundles environment variables on Edge and Client,
   * we need to manually destructure them to make sure all are included in bundle.
   */
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
    RAZORPAY_PLAN_PRO_INDIVIDUAL_MONTHLY: process.env.RAZORPAY_PLAN_PRO_INDIVIDUAL_MONTHLY,
    RAZORPAY_PLAN_PRO_INDIVIDUAL_ANNUAL: process.env.RAZORPAY_PLAN_PRO_INDIVIDUAL_ANNUAL,
    RAZORPAY_PLAN_FAMILY_MONTHLY: process.env.RAZORPAY_PLAN_FAMILY_MONTHLY,
    RAZORPAY_PLAN_FAMILY_ANNUAL: process.env.RAZORPAY_PLAN_FAMILY_ANNUAL,
    WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN,
    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
    WHATSAPP_VERIFY_TOKEN: process.env.WHATSAPP_VERIFY_TOKEN,
    OPENWA_BASE_URL: process.env.OPENWA_BASE_URL,
    OPENWA_API_KEY: process.env.OPENWA_API_KEY,
    OPENWA_SESSION_ID: process.env.OPENWA_SESSION_ID,
    OPENWA_WEBHOOK_SECRET: process.env.OPENWA_WEBHOOK_SECRET,
    TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
    TWILIO_WHATSAPP_FROM: process.env.TWILIO_WHATSAPP_FROM,
    TWILIO_CONSENT_CONTENT_SID: process.env.TWILIO_CONSENT_CONTENT_SID,
    TWILIO_CHECKIN_CONTENT_SID: process.env.TWILIO_CHECKIN_CONTENT_SID,
    CRON_SECRET: process.env.CRON_SECRET,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  },

  /*
   * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,

  /*
   * Makes it so that empty strings are treated as undefined.
   */
  emptyStringAsUndefined: true,
});
