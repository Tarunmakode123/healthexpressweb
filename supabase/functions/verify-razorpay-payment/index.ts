import { handleVerifyRazorpayPayment } from "../../../api/verify-razorpay-payment.js";
import { serveNodeHandler } from "../_shared/node-handler-adapter.ts";

serveNodeHandler(handleVerifyRazorpayPayment);
