"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.moderationVerdictSchema = void 0;
const zod_1 = require("zod");
exports.moderationVerdictSchema = zod_1.z.object({
    risk_label: zod_1.z.string().min(1),
    confidence: zod_1.z.number().min(0).max(1),
    action_hint: zod_1.z.enum(["none", "delete", "mute", "ban"]),
    reasons: zod_1.z.array(zod_1.z.string().min(1)).min(1),
});
