import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";
import profile from "../assets/madmax.jpg";

export async function socialImage(image: ImageMetadata | string = profile) {
  if (typeof image === "string") return image;
  return (await getImage({ src: image, format: "jpg", width: Math.min(image.width, 1200) })).src;
}
