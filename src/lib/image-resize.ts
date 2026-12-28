import { MAX_IMAGE_CHARS, type ImageKind } from "./settings-schema";

// Discord's recommended shapes: a square avatar and a wide banner.
const TARGETS: Record<ImageKind, { width: number; height: number }> = {
  avatar: { width: 512, height: 512 },
  banner: { width: 1020, height: 360 },
};

/** Crops a chosen picture to the right shape and shrinks it. Browser only. */
export async function resizeImage(file: File, kind: ImageKind): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = TARGETS[kind];
  const scale = Math.max(width / bitmap.width, height / bitmap.height);
  const drawWidth = bitmap.width * scale;
  const drawHeight = bitmap.height * scale;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't prepare pictures");
  context.drawImage(bitmap, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
  bitmap.close();

  // PNG keeps transparent logos intact; photos that come out too large go to JPEG.
  const png = canvas.toDataURL("image/png");
  if (png.length <= MAX_IMAGE_CHARS * 0.8) return png;
  return canvas.toDataURL("image/jpeg", 0.9);
}
