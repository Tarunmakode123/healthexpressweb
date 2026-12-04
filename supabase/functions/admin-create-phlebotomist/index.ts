import handler from "../../../api/admin-create-phlebotomist.js";
import { serveNodeHandler } from "../_shared/node-handler-adapter.ts";

serveNodeHandler(handler);
