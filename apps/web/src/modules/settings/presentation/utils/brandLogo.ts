import { BRAND_LOGO_SIZE } from "@pingo/shared-types";

/** Keep the aspect ratio and transparent margins of a non-square logo. */
export async function brandLogo(file: File): Promise<string | null> {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 2 * 1024 * 1024
  )
    return null;
  const image = await createImageBitmap(file);
  try {
    const size = BRAND_LOGO_SIZE;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const scale = size / Math.max(image.width, image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.imageSmoothingQuality = "high";
    context.drawImage(
      image,
      (size - width) / 2,
      (size - height) / 2,
      width,
      height,
    );
    return canvas.toDataURL("image/png");
  } finally {
    image.close();
  }
}
