import { handleRazorpayWebhook } from "../../../api/razorpay-webhook.js";
import { serveNodeHandler } from "../_shared/node-handler-adapter.ts";

serveNodeHandler(handleRazorpayWebhook, { rawBody: true });
