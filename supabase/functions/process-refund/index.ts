import { handleProcessRefund } from "../../../api/process-refund.js";
import { serveNodeHandler } from "../_shared/node-handler-adapter.ts";

serveNodeHandler(handleProcessRefund);
