import { describe, expect, it } from "vitest";
import {
  computeChapterWeights,
  detectQualityProfile,
  NARRATIVE_CHAPTERS,
  STUDIO_ARCHITECTURE_MODULES,
} from "@/lib/cinematic/chapters";
import {
  AdaptivePerformanceController,
  isSoftwareWebGLRenderer,
  selectInitialQualityTier,
} from "@/lib/cinematic/performance-controller";

describe("Cinematic narrative storyboard & 5-tier adaptive performance controller", () => {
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

  it("selects all 5 tiers honestly based on runtime hardware capabilities", () => {
    expect(
      selectInitialQualityTier({
        viewportWidth: 1440,
        hardwareConcurrency: 12,
        devicePixelRatio: 2,
        deviceMemoryGb: 16,
        prefersReducedMotion: false,
        webglSupported: true,
        rendererString: "Apple M3 Pro",
      })
    ).toBe("ultra");

    expect(
      selectInitialQualityTier({
        viewportWidth: 1200,
        hardwareConcurrency: 6,
        devicePixelRatio: 2,
        deviceMemoryGb: 8,
        prefersReducedMotion: false,
        webglSupported: true,
        rendererString: "Intel Iris Plus",
      })
    ).toBe("high");

    expect(
      selectInitialQualityTier({
        viewportWidth: 390,
        hardwareConcurrency: 6,
        devicePixelRatio: 3,
        deviceMemoryGb: 6,
        prefersReducedMotion: false,
        webglSupported: true,
        rendererString: "Apple GPU",
      })
    ).toBe("balanced");

    expect(
      selectInitialQualityTier({
        viewportWidth: 390,
        hardwareConcurrency: 4,
        devicePixelRatio: 2,
        deviceMemoryGb: 2,
        prefersReducedMotion: false,
        webglSupported: true,
      })
    ).toBe("lite");

    expect(
      selectInitialQualityTier({
        viewportWidth: 1440,
        hardwareConcurrency: 8,
        devicePixelRatio: 2,
        prefersReducedMotion: false,
        webglSupported: true,
        rendererString: "Google SwiftShader",
      })
    ).toBe("static");

    expect(isSoftwareWebGLRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))")).toBe(
      true
    );
    expect(isSoftwareWebGLRenderer("Apple M2 GPU")).toBe(false);
  });

  it("scales profile counts & target FPS via detectQualityProfile helper", () => {
    const liteMobile = detectQualityProfile(390, 4, 3);
    expect(liteMobile.tier).toBe("lite");
    expect(liteMobile.targetFps).toBe(30);
    expect(liteMobile.maxDpr).toBe(1);

    const desktop = detectQualityProfile(1440, 8, 2);
    expect(desktop.tier).toBe("ultra");
    expect(desktop.targetFps).toBe(60);
    expect(desktop.maxDpr).toBe(2);
  });

  it("downshifts proactively on sustained P95 degradation, enforces cooldown, and recovers gradually", () => {
    const controller = new AdaptivePerformanceController("high");
    expect(controller.getProfile().tier).toBe("high");

    // Simulate 3 degraded evaluation windows (frame times ~34ms on a 60 FPS / 16.6ms budget)
    let t = 1000;
    for (let win = 0; win < 3; win++) {
      for (let f = 0; f < 15; f++) {
        controller.recordFrame(34);
      }
      t += 1000;
      const metrics = controller.evaluate(t);
      if (win < 2) {
        expect(metrics.changed).toBe(false);
      } else {
        expect(metrics.changed).toBe(true);
        expect(metrics.tier).toBe("balanced");
      }
    }

    // During 10s hysteresis cooldown, even slow frames must not oscillate immediately
    for (let f = 0; f < 15; f++) {
      controller.recordFrame(40);
    }
    expect(controller.evaluate(t + 2000).tier).toBe("balanced");

    // After cooldown + 8 consecutive healthy windows (~12ms frames), recover one tier back to "high"
    t += 11_000;
    let recovered = false;
    for (let win = 0; win < 9; win++) {
      for (let f = 0; f < 15; f++) {
        controller.recordFrame(12);
      }
      t += 1000;
      const metrics = controller.evaluate(t);
      if (metrics.changed && metrics.tier === "high") {
        recovered = true;
      }
    }
    expect(recovered).toBe(true);
    expect(controller.getProfile().tier).toBe("high");
  });
});
