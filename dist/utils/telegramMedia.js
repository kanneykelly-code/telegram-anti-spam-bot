"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.convertToJpeg = exports.convertWebpToPng = exports.downloadTelegramFile = void 0;
const undici_1 = require("undici");
const sharp_1 = __importDefault(require("sharp"));
const downloadTelegramFile = async (ctx, fileId) => {
    const url = await ctx.telegram.getFileLink(fileId);
    const res = await (0, undici_1.fetch)(url.toString());
    if (!res.ok) {
        throw new Error(`Failed to download file: HTTP ${res.status}`);
    }
    const ab = await res.arrayBuffer();
    return Buffer.from(ab);
};
exports.downloadTelegramFile = downloadTelegramFile;
const convertWebpToPng = async (input) => {
    return (0, sharp_1.default)(input).png().toBuffer();
};
exports.convertWebpToPng = convertWebpToPng;
const convertToJpeg = async (input) => {
    return (0, sharp_1.default)(input).jpeg({ quality: 85 }).toBuffer();
};
exports.convertToJpeg = convertToJpeg;
