import { MAX_BLOCK_IMAGE_CHARS, MAX_EMOJI_CHARS } from "./server-tools";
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

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("That file couldn't be read"));
    reader.readAsDataURL(file);
  });
}

async function draw(file: File, maxSide: number, background: string | null) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't prepare pictures");
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/** Shrinks a picture to emoji size. Moving GIFs are kept as they are, so they must already be small. Browser only. */
export async function prepareEmoji(file: File): Promise<string> {
  if (file.type === "image/gif") {
    const gif = await readAsDataUrl(file);
    if (gif.length > MAX_EMOJI_CHARS) throw new Error("Moving emojis must be under 256 KB. Make the GIF smaller first.");
    return gif;
  }
  for (const side of [128, 96, 64]) {
    const png = (await draw(file, side, null)).toDataURL("image/png");
    if (png.length <= MAX_EMOJI_CHARS) return png;
  }
  throw new Error("That picture is too detailed for an emoji. Try a simpler one.");
}

/** Shrinks a picture the bot should block; it compares shapes and colours, so a smaller copy matches just as well. Browser only. */
export async function prepareBlockedPicture(file: File): Promise<string> {
  for (const side of [1024, 640]) {
    const jpeg = (await draw(file, side, "#ffffff")).toDataURL("image/jpeg", 0.85);
    if (jpeg.length <= MAX_BLOCK_IMAGE_CHARS) return jpeg;
  }
  throw new Error("That picture is too large. Try a smaller one.");
}
