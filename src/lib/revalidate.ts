import { revalidatePath } from "next/cache";
import type { ContentCollection } from "@/lib/content";

export function revalidateTargetedPaths(collection: ContentCollection, itemId?: string) {
  revalidatePath("/studio");
  revalidatePath("/");
  revalidatePath("/sitemap.xml");

  if (collection === "projects") {
    revalidatePath("/projects");
    if (itemId) revalidatePath(`/projects/${itemId}`);
  } else if (collection === "research") {
    revalidatePath("/research");
    if (itemId) revalidatePath(`/research/${itemId}`);
  } else if (collection === "experiments") {
    revalidatePath("/experiments");
  } else if (collection === "journal") {
    revalidatePath("/journal");
  }
}
