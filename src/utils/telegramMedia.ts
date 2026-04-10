import type { Context } from "telegraf";
import { fetch } from "undici";
import sharp from "sharp";

export const downloadTelegramFile = async (
  ctx: Context,
  fileId: string,
): Promise<Buffer> => {
  const url = await ctx.telegram.getFileLink(fileId);
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Failed to download file: HTTP ${res.status}`);
  }
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
};

export const convertWebpToPng = async (input: Buffer): Promise<Buffer> => {
  return sharp(input).png().toBuffer();
};

export const convertToJpeg = async (input: Buffer): Promise<Buffer> => {
  return sharp(input).jpeg({ quality: 85 }).toBuffer();
};
