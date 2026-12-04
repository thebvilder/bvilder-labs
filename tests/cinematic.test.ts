import { describe, expect, it } from "vitest";
import {
  computeChapterWeights,
  detectQualityProfile,
  NARRATIVE_CHAPTERS,
  STUDIO_ARCHITECTURE_MODULES,
} from "@/lib/cinematic/chapters";

describe("Cinematic narrative storyboard & quality profiles", () => {
  it("defines all 5 canonical chapters with accurate narrative statements", () => {
    expect(NARRATIVE_CHAPTERS).toHaveLength(5);
    expect(NARRATIVE_CHAPTERS[0]?.headline).toBe("Everything begins with an idea.");
    expect(NARRATIVE_CHAPTERS[1]?.headline).toBe("Ideas become systems.");
    expect(NARRATIVE_CHAPTERS[2]?.headline).toBe("Systems become products.");
    expect(NARRATIVE_CHAPTERS[4]?.headline).toBe(
      "The future is built, not predicted."
    );
    expect(STUDIO_ARCHITECTURE_MODULES).toHaveLength(4);
  });

  it("computes smooth chapter weights across scroll progress [0, 1]", () => {
    const genesis = computeChapterWeights(0);
    expect(genesis.activeChapterIndex).toBe(0);
    expect(genesis.genesis).toBe(1);
    expect(genesis.beyond).toBe(0);

    const intelligence = computeChapterWeights(0.32);
    expect(intelligence.activeChapterIndex).toBe(1);
    expect(intelligence.intelligence).toBeGreaterThan(0.8);

    const engineering = computeChapterWeights(0.55);
    expect(engineering.activeChapterIndex).toBe(2);
    expect(engineering.engineering).toBeGreaterThan(0.8);

    const lab = computeChapterWeights(0.76);
    expect(lab.activeChapterIndex).toBe(3);
    expect(lab.lab).toBeGreaterThan(0.8);

    const beyond = computeChapterWeights(1);
    expect(beyond.activeChapterIndex).toBe(4);
    expect(beyond.beyond).toBe(1);
    expect(beyond.genesis).toBe(0);
  });

  it("clamps out-of-range scroll progress safely", () => {
    expect(computeChapterWeights(-0.5).activeChapterIndex).toBe(0);
    expect(computeChapterWeights(2.5).activeChapterIndex).toBe(4);
  });

  it("scales graphics quality adaptively for low-end mobile, mid-tier, and desktop", () => {
    const lowMobile = detectQualityProfile(390, 4, 3);
    expect(lowMobile.tier).toBe("low");
    expect(lowMobile.maxDpr).toBe(1);
    expect(lowMobile.particleCount).toBeLessThan(400);

    const midMobile = detectQualityProfile(390, 8, 3);
    expect(midMobile.tier).toBe("balanced");
    expect(midMobile.maxDpr).toBeLessThanOrEqual(1.5);

    const desktop = detectQualityProfile(1440, 8, 2);
    expect(desktop.tier).toBe("high");
    expect(desktop.maxDpr).toBe(2);
    expect(desktop.particleCount).toBeGreaterThan(1000);
  });
});
