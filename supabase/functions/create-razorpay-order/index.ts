import { handleCreateRazorpayOrder } from "../../../api/create-razorpay-order.js";
import { serveNodeHandler } from "../_shared/node-handler-adapter.ts";

serveNodeHandler(handleCreateRazorpayOrder);
