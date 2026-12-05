import type { Metadata } from "next";
import { StudioClientShell } from "@/components/studio-client-shell";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Owner Editorial Desk",
  description: "Protected owner-only content management interface for BVILDER LABS.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function StudioPage() {
  return <StudioClientShell />;
}
