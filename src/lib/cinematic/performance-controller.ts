export type QualityTier = "ultra" | "high" | "balanced" | "lite" | "static";

export interface QualityProfile {
  tier: QualityTier;
  particleCount: number;
  networkNodeCount: number;
  targetFps: 30 | 60 | 0;
  maxDpr: number;
  antialias: boolean;
  enableNetworkLines: boolean;
  enableMonolithNodes: boolean;
}

export const TIER_ORDER: readonly QualityTier[] = [
  "ultra",
  "high",
  "balanced",
  "lite",
  "static",
] as const;

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
  ultra: {
    tier: "ultra",
    particleCount: 1200,
    networkNodeCount: 84,
    targetFps: 60,
    maxDpr: 2,
    antialias: true,
    enableNetworkLines: true,
    enableMonolithNodes: true,
  },
  high: {
    tier: "high",
    particleCount: 1050,
    networkNodeCount: 68,
    targetFps: 60,
    maxDpr: 1.75,
    antialias: true,
    enableNetworkLines: true,
    enableMonolithNodes: true,
  },
  balanced: {
    tier: "balanced",
    particleCount: 540,
    networkNodeCount: 44,
    targetFps: 60,
    maxDpr: 1.4,
    antialias: true,
    enableNetworkLines: true,
    enableMonolithNodes: true,
  },
  lite: {
    tier: "lite",
    particleCount: 240,
    networkNodeCount: 24,
    targetFps: 30,
    maxDpr: 1,
    antialias: false,
    enableNetworkLines: false,
    enableMonolithNodes: false,
  },
  static: {
    tier: "static",
    particleCount: 0,
    networkNodeCount: 0,
    targetFps: 0,
    maxDpr: 1,
    antialias: false,
    enableNetworkLines: false,
    enableMonolithNodes: false,
  },
};

const SOFTWARE_RENDERER_PATTERN =
  /(swiftshader|llvmpipe|softpipe|software renderer|microsoft basic render|mesa offscreen)/i;

export interface HardwareCapabilities {
  viewportWidth: number;
  hardwareConcurrency: number;
  devicePixelRatio: number;
  deviceMemoryGb?: number;
  prefersReducedMotion: boolean;
  saveData?: boolean;
  webglSupported: boolean;
  rendererString?: string;
}

export function isSoftwareWebGLRenderer(rendererString?: string): boolean {
  if (!rendererString) return false;
  return SOFTWARE_RENDERER_PATTERN.test(rendererString);
}

/**
 * Selects the initial quality ceiling honestly from runtime hardware capabilities.
 * Never inspects User-Agent strings or benchmark tools.
 */
export function selectInitialQualityTier(caps: HardwareCapabilities): QualityTier {
  if (caps.prefersReducedMotion || !caps.webglSupported) {
    return "static";
  }

  if (isSoftwareWebGLRenderer(caps.rendererString)) {
    return "static";
  }

  if (caps.saveData) {
    return "lite";
  }

  const isMobile = caps.viewportWidth < 768;
  const cores = caps.hardwareConcurrency || 4;
  const mem = caps.deviceMemoryGb ?? 8;

  if (isMobile) {
    if (cores <= 4 || mem <= 2) return "lite";
    return "balanced";
  }

  if (cores >= 8 && mem >= 8 && caps.viewportWidth >= 1280) {
    return "ultra";
  }

  if (cores >= 4 && mem >= 4) {
    return "high";
  }

  return "balanced";
}

export interface FrameBudgetMetrics {
  fps: number;
  p95FrameMs: number;
  droppedFrames: number;
  tier: QualityTier;
  targetFps: 30 | 60 | 0;
  changed: boolean;
}

/**
 * Hysteresis-guarded adaptive performance controller.
 * Monitors P95 frame times and dropped frames inside a zero-allocation Float32Array ring buffer,
 * stepping down proactively before visible stutter and recovering gradually after sustained stability.
 */
export class AdaptivePerformanceController {
  private readonly maxTierIndex: number;
  private currentTierIndex: number;
  private readonly frameRing = new Float32Array(30);
  private readonly sortedScratch = new Float32Array(30);
  private sampleCount = 0;
  private ringCursor = 0;
  private totalDroppedFrames = 0;
  private windowDroppedFrames = 0;
  private slowWindowStreak = 0;
  private stableWindowStreak = 0;
  private cooldownUntilMs = 0;

  constructor(initialTier: QualityTier) {
    const idx = TIER_ORDER.indexOf(initialTier);
    const safeIdx = idx >= 0 ? idx : 2;
    this.maxTierIndex = safeIdx;
    this.currentTierIndex = safeIdx;
  }

  public getProfile(): QualityProfile {
    const tier = TIER_ORDER[this.currentTierIndex] ?? "static";
    return QUALITY_PROFILES[tier];
  }

  public getDroppedFrames(): number {
    return this.totalDroppedFrames;
  }

  public recordFrame(frameDeltaMs: number): void {
    const clamped = Math.max(1, Math.min(250, frameDeltaMs));
    this.frameRing[this.ringCursor] = clamped;
    this.ringCursor = (this.ringCursor + 1) % this.frameRing.length;
    if (this.sampleCount < this.frameRing.length) {
      this.sampleCount++;
    }

    const profile = this.getProfile();
    if (profile.targetFps > 0) {
      const targetMs = 1000 / profile.targetFps;
      if (clamped > targetMs * 1.65) {
        this.totalDroppedFrames++;
        this.windowDroppedFrames++;
      }
    }
  }

  public evaluate(nowMs: number): FrameBudgetMetrics {
    const profile = this.getProfile();
    if (this.sampleCount === 0 || profile.targetFps === 0) {
      return {
        fps: 0,
        p95FrameMs: 0,
        droppedFrames: this.totalDroppedFrames,
        tier: profile.tier,
        targetFps: profile.targetFps,
        changed: false,
      };
    }

    let sum = 0;
    for (let i = 0; i < this.sampleCount; i++) {
      const v = this.frameRing[i];
      sum += v;
      this.sortedScratch[i] = v;
    }

    // Insertion sort on small <=45 window (zero heap allocations)
    for (let i = 1; i < this.sampleCount; i++) {
      const key = this.sortedScratch[i];
      let j = i - 1;
      while (j >= 0 && this.sortedScratch[j] > key) {
        this.sortedScratch[j + 1] = this.sortedScratch[j];
        j--;
      }
      this.sortedScratch[j + 1] = key;
    }

    const avgMs = sum / this.sampleCount;
    const p95Index = Math.min(
      this.sampleCount - 1,
      Math.floor(this.sampleCount * 0.95)
    );
    const p95FrameMs = this.sortedScratch[p95Index];
    const fps = Math.round(1000 / Math.max(avgMs, 1));
    const targetMs = 1000 / profile.targetFps;

    let changed = false;

    if (nowMs >= this.cooldownUntilMs && this.sampleCount >= 12) {
      const degraded = p95FrameMs > targetMs * 1.45 || this.windowDroppedFrames >= 4;
      const healthy = p95FrameMs < targetMs * 0.92 && this.windowDroppedFrames === 0;

      if (degraded) {
        this.slowWindowStreak++;
        this.stableWindowStreak = 0;
        if (this.slowWindowStreak >= 3 && this.currentTierIndex < TIER_ORDER.length - 1) {
          this.currentTierIndex++;
          this.slowWindowStreak = 0;
          this.cooldownUntilMs = nowMs + 10_000;
          this.sampleCount = 0;
          this.ringCursor = 0;
          changed = true;
        }
      } else if (healthy) {
        this.stableWindowStreak++;
        this.slowWindowStreak = 0;
        if (this.stableWindowStreak >= 8 && this.currentTierIndex > this.maxTierIndex) {
          this.currentTierIndex--;
          this.stableWindowStreak = 0;
          this.cooldownUntilMs = nowMs + 12_000;
          this.sampleCount = 0;
          this.ringCursor = 0;
          changed = true;
        }
      } else {
        this.slowWindowStreak = Math.max(0, this.slowWindowStreak - 1);
      }
    }

    this.windowDroppedFrames = 0;
    const nextProfile = this.getProfile();

    return {
      fps,
      p95FrameMs: Number(p95FrameMs.toFixed(1)),
      droppedFrames: this.totalDroppedFrames,
      tier: nextProfile.tier,
      targetFps: nextProfile.targetFps,
      changed,
    };
  }
}

/**
 * Lightweight 1ms browser capability probe executed BEFORE dynamically importing Three.js.
 */
export function probeBrowserHardwareCapabilities(): HardwareCapabilities {
  if (typeof window === "undefined") {
    return {
      viewportWidth: 1280,
      hardwareConcurrency: 4,
      devicePixelRatio: 1,
      prefersReducedMotion: true,
      webglSupported: false,
    };
  }

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };

  let webglSupported = false;
  let rendererString: string | undefined;

  if (!prefersReducedMotion) {
    try {
      const canvas = document.createElement("canvas");
      const gl = (canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true }) ||
        canvas.getContext("webgl", {
          failIfMajorPerformanceCaveat: true,
        })) as WebGLRenderingContext | null;
      if (gl) {
        webglSupported = true;
        const dbg = gl.getExtension("WEBGL_debug_renderer_info");
        if (dbg) {
          rendererString = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
        }
        const loseExt = gl.getExtension("WEBGL_lose_context");
        loseExt?.loseContext();
      }
    } catch {
      webglSupported = false;
    }
  }

  return {
    viewportWidth: window.innerWidth,
    hardwareConcurrency: nav.hardwareConcurrency || 4,
    devicePixelRatio: window.devicePixelRatio || 1,
    deviceMemoryGb: nav.deviceMemory,
    prefersReducedMotion,
    saveData: nav.connection?.saveData,
    webglSupported,
    rendererString,
  };
}
