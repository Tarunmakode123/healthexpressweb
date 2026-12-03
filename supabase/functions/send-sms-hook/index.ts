import { handleSendSmsHookRequest } from "../../../api/auth/send-sms-hook.js";
import { serveNodeHandler } from "../_shared/node-handler-adapter.ts";

serveNodeHandler(handleSendSmsHookRequest, { rawBody: true });
