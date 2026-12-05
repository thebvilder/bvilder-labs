import { ImageResponse } from "next/og";
import { getAllProjects, getProjectBySlug } from "@/lib/content";

export const dynamic = "force-static";
export const alt = "BVILDER LABS Project Case Study";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export async function generateStaticParams() {
  const projects = await getAllProjects();
  return projects.map((project) => ({ slug: project.slug }));
}

export default async function ProjectOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);

  const title = project?.name ?? "BVILDER LABS Project";
  const tagline = project?.tagline ?? "Independent research and product development.";
  const statusDetail = project?.statusDetail ?? "Studio Portfolio";
  const statusColor = project?.status === "Shipped" ? "#7DB892" : "#D4A36A";
  const categories = project?.categories.join(" · ") ?? "SOFTWARE · AI";
  const releaseDate = project?.releaseDate ?? "2026";

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0B0C0E",
          color: "#F4F1EA",
          padding: "68px",
          border: "1px solid rgba(244, 241, 234, 0.14)",
          fontFamily: "Georgia, serif",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "1px solid rgba(244, 241, 234, 0.14)",
            paddingBottom: "24px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "34px",
                height: "34px",
                border: "2px solid #F4F1EA",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: "monospace",
                fontSize: "18px",
                color: "#D4A36A",
              }}
            >
              B
            </div>
            <div
              style={{
                fontSize: "18px",
                letterSpacing: "0.22em",
                fontFamily: "monospace",
                color: "#F4F1EA",
              }}
            >
              BVILDER LABS / CASE STUDY
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              border: `1px solid ${statusColor}`,
              padding: "8px 16px",
              fontSize: "14px",
              fontFamily: "monospace",
              letterSpacing: "0.14em",
              color: statusColor,
              textTransform: "uppercase",
            }}
          >
            {statusDetail}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "76px",
              lineHeight: 1.04,
              color: "#F4F1EA",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: "34px",
              fontStyle: "italic",
              color: "#D4A36A",
              maxWidth: "960px",
            }}
          >
            {tagline}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(244, 241, 234, 0.14)",
            paddingTop: "24px",
            fontSize: "15px",
            fontFamily: "monospace",
            color: "#B8B2A6",
          }}
        >
          <span>{categories.toUpperCase()}</span>
          <span>{releaseDate} · BUILT TO WORK</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
