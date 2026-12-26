import { ObjectId } from "mongodb";
import sharp from "sharp";

export function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
export function string(value, max, label, optional = false) {
  if (value === undefined && optional) return "";
  check(
    typeof value === "string" && (optional || value.trim()) && value.trim().length <= max,
    `Enter a valid ${label} (up to ${max} characters).`,
  );
  return value.trim();
}
export function postId(id) {
  check(ObjectId.isValid(id), "Invalid post ID.");
  return new ObjectId(id);
}
// Account handles never change, so embedded author snapshots remain valid.
export function profile({ username, name, avatar }) {
  return { username, name, avatar };
}
export const today = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
export function account(user) {
  const daily =
    user.daily?.day === today() ? user.daily : { day: today(), posted: false, completed: [] };
  return { ...profile(user), points: user.points, following: user.following, daily };
}
export async function processImage(value) {
  if (value === undefined || value === null || value === "") return null;
  check(
    typeof value === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(value),
    "Choose a JPEG, PNG or WebP image.",
  );
  const bytes = Buffer.from(value.slice(value.indexOf(",") + 1), "base64");
  check(bytes.length <= 5 * 1024 * 1024, "Image must be 5 MB or smaller.", 413);
  try {
    const image = sharp(bytes, { limitInputPixels: 25_000_000, failOn: "error" });
    const info = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(info.format)) throw new Error();
    // Re-encode, limit dimensions and drop location/EXIF before storage.
    return await image
      .rotate()
      .resize(1440, 1440, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
  } catch {
    check(false, "That image could not be read. Use a JPEG, PNG or WebP up to 25 megapixels.");
  }
}
