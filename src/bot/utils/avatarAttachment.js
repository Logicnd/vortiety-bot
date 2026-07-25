import { AttachmentBuilder } from "discord.js";

export function avatarAttachmentFromDataUri(dataUri, filename = "avatar.jpg") {
  const match = String(dataUri || "").match(/^data:(image\/[\w.+-]+);base64,(.+)$/);
  if (!match) return null;

  const extension =
    match[1] === "image/png"
      ? "png"
      : match[1] === "image/webp"
        ? "webp"
        : "jpg";
  const safeName = filename.replace(/\.[^.]+$/, "");

  return new AttachmentBuilder(Buffer.from(match[2], "base64"), {
    name: `${safeName}.${extension}`,
  });
}
