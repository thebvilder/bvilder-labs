import { ImageResponse } from "next/og";

export const dynamic = "force-static";
export const alt =
  "BVILDER LABS — Independent research and product development. Built to work.";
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
            paddingBottom: "26px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "38px",
                height: "38px",
                border: "2px solid #F4F1EA",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: "monospace",
                fontSize: "20px",
                color: "#D4A36A",
              }}
            >
              B
            </div>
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
          </div>
          <div
            style={{
              fontSize: "14px",
              letterSpacing: "0.18em",
              fontFamily: "monospace",
              color: "#D4A36A",
            }}
          >
            FROM THOUGHT TO REALITY
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "72px",
              lineHeight: 1.05,
              color: "#F4F1EA",
              maxWidth: "980px",
            }}
          >
            Independent research and product development.
          </div>
          <div
            style={{
              fontSize: "40px",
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
            fontSize: "15px",
            fontFamily: "monospace",
            color: "#B8B2A6",
          }}
        >
          <span>AI · FINTECH · CYBERSECURITY · SOFTWARE · CREATIVE TECH</span>
          <span style={{ color: "#7DB892" }}>bvilderlabs.com</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
