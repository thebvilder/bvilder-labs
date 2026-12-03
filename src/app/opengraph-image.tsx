import { ImageResponse } from "next/og";

export const alt = "BVILDER LABS — Independent research and product development. Built to work.";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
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
          padding: "72px",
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
            paddingBottom: "28px",
          }}
        >
          <div
            style={{
              fontSize: "20px",
              letterSpacing: "0.24em",
              fontFamily: "monospace",
              color: "#F4F1EA",
            }}
          >
            BVILDER LABS
          </div>
          <div
            style={{
              fontSize: "16px",
              letterSpacing: "0.18em",
              fontFamily: "monospace",
              color: "#D4A36A",
            }}
          >
            INDEPENDENT TECHNOLOGY STUDIO
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "74px",
              lineHeight: 1.05,
              color: "#F4F1EA",
              maxWidth: "960px",
            }}
          >
            Independent research and product development.
          </div>
          <div
            style={{
              fontSize: "42px",
              fontStyle: "italic",
              color: "#D4A36A",
            }}
          >
            Built to work.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(244, 241, 234, 0.14)",
            paddingTop: "24px",
            fontSize: "16px",
            fontFamily: "monospace",
            color: "#B8B2A6",
          }}
        >
          <span>AI · SOFTWARE · FINTECH · APPLIED RESEARCH</span>
          <span>github.com/thebvilder</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
