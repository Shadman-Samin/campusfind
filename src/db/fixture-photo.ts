import { readFile } from "node:fs/promises";
import { processUploadedImage } from "../services/media";

export async function fixturePhoto(name: string, sensitive: boolean) {
  const bytes = await readFile(new URL(`./photos/${name}.jpg`, import.meta.url));
  // Fixtures travel with the demo database, even where user uploads use disk storage.
  return processUploadedImage(bytes, sensitive, "db");
}
