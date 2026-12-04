import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  LineSegments,
  Mesh,
  NormalBlending,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { computeChapterWeights } from "./chapters";
import {
  AdaptivePerformanceController,
  isIntegratedGpuRenderer,
  isSoftwareWebGLRenderer,
  type QualityTier,
} from "./performance-controller";
import {
  ARCH_GLASS_FRAGMENT_SHADER,
  ARCH_GLASS_VERTEX_SHADER,
  ARCH_LINE_FRAGMENT_SHADER,
  ARCH_LINE_VERTEX_SHADER,
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_VERTEX_SHADER,
  SINGULARITY_FRAGMENT_SHADER,
  SINGULARITY_VERTEX_SHADER,
} from "./shaders";

export interface TelemetrySnapshot {
  fps: number;
  p95FrameMs: number;
  droppedFrames: number;
  targetFps: 30 | 60 | 0;
  qualityTier: QualityTier;
  effectiveDpr: number;
  particleCount: number;
  cameraZ: number;
  progress: number;
  blueprintMode: boolean;
}

interface EngineOptions {
  container: HTMLElement;
  initialTier: QualityTier;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onFallbackToStatic?: () => void;
  onTelemetry?: (snapshot: TelemetrySnapshot) => void;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function createLineShaderMaterial(
  colorHex: number,
  opacity: number,
  additive = false
): ShaderMaterial {
  const mat = new ShaderMaterial({
    vertexShader: ARCH_LINE_VERTEX_SHADER,
    fragmentShader: ARCH_LINE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NormalBlending,
    uniforms: {
      uColor: { value: new Color(colorHex) },
      uOpacity: { value: opacity },
    },
  });
  mat.customProgramCacheKey = () => "bvilder-arch-line-v1";
  return mat;
}

function createArchGlassMaterial(
  colorHex: number,
  opacity: number,
  focus: number,
  blueprint: boolean,
  depthWrite = false
): ShaderMaterial {
  const mat = new ShaderMaterial({
    vertexShader: ARCH_GLASS_VERTEX_SHADER,
    fragmentShader: ARCH_GLASS_FRAGMENT_SHADER,
    transparent: true,
    depthWrite,
    uniforms: {
      uOpacity: { value: opacity },
      uFocus: { value: focus },
      uBlueprint: { value: blueprint ? 1 : 0 },
      uBaseColor: { value: new Color(colorHex) },
    },
  });
  mat.customProgramCacheKey = () => "bvilder-arch-glass-v1";
  return mat;
}

/**
 * Builds one merged static BufferGeometry for the 48 architectural monolith nodes
 * so they reuse the exact same compiled ARCH_GLASS WebGL program as the 4 plates
 * (eliminates #define USE_INSTANCING shader variant compilation and reduces draw calls).
 */
function buildMergedNodesGeometry(): BufferGeometry {
  const baseBox = new BoxGeometry(0.11, 0.11, 0.11);
  const srcPos = baseBox.getAttribute("position") as BufferAttribute;
  const srcNorm = baseBox.getAttribute("normal") as BufferAttribute;
  const srcIdx = baseBox.getIndex()!;

  const instCount = 48;
  const vertsPerBox = srcPos.count;
  const idxPerBox = srcIdx.count;

  const positions = new Float32Array(instCount * vertsPerBox * 3);
  const normals = new Float32Array(instCount * vertsPerBox * 3);
  const indices = new Uint16Array(instCount * idxPerBox);

  for (let idx = 0; idx < instCount; idx++) {
    const layer = idx % 4;
    const slot = Math.floor(idx / 4);
    const col = slot % 4;
    const row = Math.floor(slot / 4);
    const ox = (col - 1.5) * 0.82;
    const oy = -1.25 + layer * 0.84 + 0.09;
    const oz = (row - 1) * 0.68;
    const scale = layer === 1 ? 1.15 : 0.9;

    const vBase = idx * vertsPerBox;
    for (let v = 0; v < vertsPerBox; v++) {
      const dst3 = (vBase + v) * 3;
      positions[dst3] = srcPos.getX(v) * scale + ox;
      positions[dst3 + 1] = srcPos.getY(v) * scale + oy;
      positions[dst3 + 2] = srcPos.getZ(v) * scale + oz;

      normals[dst3] = srcNorm.getX(v);
      normals[dst3 + 1] = srcNorm.getY(v);
      normals[dst3 + 2] = srcNorm.getZ(v);
    }

    const iBase = idx * idxPerBox;
    for (let k = 0; k < idxPerBox; k++) {
      indices[iBase + k] = srcIdx.getX(k) + vBase;
    }
  }

  baseBox.dispose();

  const merged = new BufferGeometry();
  merged.setAttribute("position", new BufferAttribute(positions, 3));
  merged.setAttribute("normal", new BufferAttribute(normals, 3));
  merged.setIndex(new BufferAttribute(indices, 1));
  return merged;
}

/**
 * Single-context modular Three.js engine engineered for minimal main-thread blocking:
 * - Tree-shakeable named Three.js imports & 4 tiny shared custom GLSL programs total
 *   (singularity, particle, arch-line, arch-glass) — zero LineBasicMaterial or PBR bloat
 * - Staggered 4-stage progressive scene construction across isolated frames with
 *   single-shader warm-up (zero synchronous multi-chapter compile spikes, no compileAsync)
 * - Resolution-first AdaptivePerformanceController with integrated GPU detection,
 *   rapid severe-lag downshift, and conservative upshift hysteresis
 * - Deterministic GPU, scene-graph, and listener disposal for zero memory leaks
 */
export class LaboratoryWebGLEngine {
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene: Scene;
  private readonly camera: PerspectiveCamera;
  private readonly rootGroup: Group;
  private readonly controller: AdaptivePerformanceController;
  private readonly maxParticleCapacity: number;

  private readonly singularityMaterial: ShaderMaterial;
  private readonly singularityMesh: Mesh;

  private particlePoints: Points | null = null;
  private particleMaterial: ShaderMaterial | null = null;
  private particleGeometry: BufferGeometry | null = null;

  private networkLines: LineSegments | null = null;
  private networkMaterial: ShaderMaterial | null = null;

  private architectureGroup: Group | null = null;
  private plateGeometry: BoxGeometry | null = null;
  private plateEdgesGeometry: EdgesGeometry | null = null;
  private conduitGeometry: BufferGeometry | null = null;
  private conduitMaterial: ShaderMaterial | null = null;
  private conduitLines: LineSegments | null = null;
  private mergedNodesGeometry: BufferGeometry | null = null;
  private mergedNodesMaterial: ShaderMaterial | null = null;
  private mergedNodesMesh: Mesh | null = null;

  private readonly layerPlates: Mesh[] = [];
  private readonly layerPlateMaterials: ShaderMaterial[] = [];
  private readonly layerEdges: LineSegments[] = [];
  private readonly layerEdgeMaterials: ShaderMaterial[] = [];

  private rafId: number | null = null;
  private stageTimerId: number | null = null;
  private buildStage = 0; // 0=genesis, 1=particles, 2=network, 3=plates, 4=nodes+conduits
  private warmupLinesFrames = 0;
  private warmupArchFrames = 0;
  private cachedNetworkNodes: Vector3[] | null = null;
  private randFn: (() => number) | null = null;

  private disposed = false;
  private paused = false;

  private activeDpr: number;
  private lastRenderTime = 0;
  private lastEvalTime = 0;

  private targetProgress = 0;
  private smoothProgress = 0;
  private focusedLayer: number | null = null;
  private blueprintMode = false;

  private readonly pointerTarget = new Vector2(0, 0);
  private readonly pointerSmooth = new Vector2(0, 0);
  private readonly dragRotTarget = new Vector2(0, 0);
  private readonly dragRotSmooth = new Vector2(0, 0);

  private elapsed = 0;
  private readonly onTelemetry?: (snapshot: TelemetrySnapshot) => void;
  private readonly onFallbackToStatic?: () => void;
  private readonly handleResizeBound: () => void;
  private readonly handleContextLostBound: (e: Event) => void;
  private readonly handleContextRestoredBound: () => void;

  constructor(options: EngineOptions) {
    this.container = options.container;
    this.onTelemetry = options.onTelemetry;
    this.onFallbackToStatic = options.onFallbackToStatic;

    this.controller = new AdaptivePerformanceController(options.initialTier);

    const width = Math.max(options.container.clientWidth, 320);
    const height = Math.max(options.container.clientHeight, 320);
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const isMobileViewport = width < 768;

    const initialProfile = this.controller.getProfile();
    this.renderer = new WebGLRenderer({
      // Skip redundant 4x MSAA on HiDPI screens (>=1.5x) where analytic shaders
      // and supersampled DPR already smooth edges without starving integrated GPUs
      antialias: initialProfile.antialias && dpr < 1.5,
      alpha: true,
      powerPreference: isMobileViewport ? "default" : "high-performance",
      failIfMajorPerformanceCaveat: true,
      preserveDrawingBuffer: false,
      stencil: false,
    });

    // Single-context GPU capability check (no secondary probe context needed)
    const gl = this.renderer.getContext();
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    if (dbg) {
      const rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
      if (isSoftwareWebGLRenderer(rendererStr)) {
        this.renderer.dispose();
        throw new Error("Software WebGL renderer detected; using static architectural tier.");
      }
      // Integrated laptop GPUs (e.g., Intel Iris/UHD) are fill-rate bound at Retina DPR;
      // start in Balanced (1.0x native CSS DPR, 60 FPS target, full 5-chapter visuals).
      if (!isMobileViewport && isIntegratedGpuRenderer(rendererStr)) {
        this.controller.clampMaxTier("balanced");
      }
    }

    const activeProfile = this.controller.getProfile();
    this.maxParticleCapacity = Math.max(activeProfile.particleCount, 240);
    this.activeDpr = this.controller.computeEffectiveDpr(dpr);

    this.renderer.setPixelRatio(this.activeDpr);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.setAttribute("aria-hidden", "true");

    this.handleContextLostBound = (event: Event) => {
      event.preventDefault();
      this.paused = true;
      options.onContextLost?.();
    };
    this.handleContextRestoredBound = () => {
      this.paused = false;
      this.lastRenderTime = performance.now();
      options.onContextRestored?.();
      if (!this.disposed && this.rafId === null) {
        this.startLoop();
      }
    };
    this.renderer.domElement.addEventListener(
      "webglcontextlost",
      this.handleContextLostBound,
      false
    );
    this.renderer.domElement.addEventListener(
      "webglcontextrestored",
      this.handleContextRestoredBound,
      false
    );

    options.container.appendChild(this.renderer.domElement);

    this.scene = new Scene();

    this.camera = new PerspectiveCamera(44, width / height, 0.1, 80);
    this.camera.position.set(0, 0.15, isMobileViewport ? 9.4 : 7.4);

    this.rootGroup = new Group();
    this.scene.add(this.rootGroup);

    // STAGE 0 (Immediate): Genesis Singularity Core (1 quad, 1 minimal shader)
    this.singularityMaterial = new ShaderMaterial({
      vertexShader: SINGULARITY_VERTEX_SHADER,
      fragmentShader: SINGULARITY_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1 },
        uBlueprint: { value: 0 },
      },
    });
    this.singularityMesh = new Mesh(
      new PlaneGeometry(3.4, 3.4),
      this.singularityMaterial
    );
    this.rootGroup.add(this.singularityMesh);

    this.handleResizeBound = this.handleResize.bind(this);
    window.addEventListener("resize", this.handleResizeBound, { passive: true });

    this.prepareNetworkAnchors();

    const now = performance.now();
    this.lastRenderTime = now;
    this.lastEvalTime = now;
    this.startLoop();

    // Schedule staggered non-blocking construction of Stages 1 -> 2 -> 3 -> 4
    this.scheduleNextBuildStage(28);
  }

  private prepareNetworkAnchors(): void {
    const profile = this.controller.getProfile();
    const rand = seededRandom(20261204);
    this.randFn = rand;

    const nodeCount = Math.max(profile.networkNodeCount, 24);
    const networkNodes: Vector3[] = [];
    for (let n = 0; n < nodeCount; n++) {
      const phi = Math.acos(1 - (2 * (n + 0.5)) / nodeCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * n;
      const radius = 1.65 + (rand() - 0.5) * 1.45;
      networkNodes.push(
        new Vector3(
          radius * Math.sin(phi) * Math.cos(theta),
          radius * Math.cos(phi) * 0.78,
          radius * Math.sin(phi) * Math.sin(theta)
        )
      );
    }
    this.cachedNetworkNodes = networkNodes;
  }

  private scheduleNextBuildStage(delayMs: number): void {
    if (this.disposed || this.buildStage >= 4) return;
    if (this.stageTimerId !== null) {
      window.clearTimeout(this.stageTimerId);
    }
    this.stageTimerId = window.setTimeout(() => {
      this.stageTimerId = null;
      if (this.disposed || this.paused) return;
      this.advanceOneBuildStage();
      if (this.buildStage < 4) {
        this.scheduleNextBuildStage(95);
      }
    }, delayMs);
  }

  /**
   * Executes strictly ONE lightweight scene construction step per frame slice so
   * geometry uploads and custom GLSL PSO compiles never stack into a long task.
   */
  private advanceOneBuildStage(): void {
    if (this.disposed || this.buildStage >= 4) return;

    if (this.buildStage === 0) {
      this.buildStage = 1;
      if (this.cachedNetworkNodes && this.randFn) {
        this.buildParticleSystem(this.cachedNetworkNodes, this.randFn);
      }
      return;
    }

    if (this.buildStage === 1) {
      this.buildStage = 2;
      if (this.cachedNetworkNodes) {
        this.buildNetworkLines(this.cachedNetworkNodes);
        this.warmupLinesFrames = 1;
      }
      return;
    }

    if (this.buildStage === 2) {
      this.buildStage = 3;
      this.buildArchitecturalPlatesAndEdges();
      this.warmupArchFrames = 1;
      return;
    }

    if (this.buildStage === 3) {
      this.buildStage = 4;
      this.buildMergedNodesAndConduits();
      // Release temporary builder buffers once all stages are constructed
      this.cachedNetworkNodes = null;
      this.randFn = null;
    }
  }

  private buildParticleSystem(networkNodes: Vector3[], rand: () => number): void {
    const count = this.maxParticleCapacity;
    const genesisArr = new Float32Array(count * 3);
    const intelligenceArr = new Float32Array(count * 3);
    const engineeringArr = new Float32Array(count * 3);
    const beyondArr = new Float32Array(count * 3);
    const phaseArr = new Float32Array(count);
    const scaleArr = new Float32Array(count);
    const layerArr = new Float32Array(count);
    const accentArr = new Float32Array(count);

    const gridCols = 14;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const layer = i % 4;
      layerArr[i] = layer;
      phaseArr[i] = rand() * Math.PI * 2;
      scaleArr[i] = 0.65 + rand() * 1.35;
      accentArr[i] = rand();

      const gRadius =
        i < count * 0.55 ? Math.pow(rand(), 2.2) * 0.95 : 1.1 + rand() * 3.8;
      const gTheta = rand() * Math.PI * 2;
      const gPhi = Math.acos(2 * rand() - 1);
      genesisArr[i3] = gRadius * Math.sin(gPhi) * Math.cos(gTheta);
      genesisArr[i3 + 1] = gRadius * Math.cos(gPhi);
      genesisArr[i3 + 2] = gRadius * Math.sin(gPhi) * Math.sin(gTheta);

      const anchor = networkNodes[i % networkNodes.length];
      const jitter = 0.38 * Math.pow(rand(), 1.4);
      intelligenceArr[i3] = anchor.x + (rand() - 0.5) * jitter;
      intelligenceArr[i3 + 1] = anchor.y + (rand() - 0.5) * jitter;
      intelligenceArr[i3 + 2] = anchor.z + (rand() - 0.5) * jitter;

      const layerY = -1.25 + layer * 0.84;
      const cell = Math.floor(i / 4);
      const gx = ((cell % gridCols) / (gridCols - 1) - 0.5) * 3.5;
      const gz =
        (((Math.floor(cell / gridCols) % gridCols) / (gridCols - 1)) - 0.5) * 2.4;
      engineeringArr[i3] = gx + (rand() - 0.5) * 0.08;
      engineeringArr[i3 + 1] = layerY + (rand() - 0.5) * 0.08;
      engineeringArr[i3 + 2] = gz + (rand() - 0.5) * 0.08;

      const arm = i % 5;
      const armAngle = (arm / 5) * Math.PI * 2;
      const dist = 1.4 + Math.pow(rand(), 0.78) * 6.4;
      const spiralAngle = armAngle + dist * 0.42 + (rand() - 0.5) * 0.55;
      beyondArr[i3] = Math.cos(spiralAngle) * dist;
      beyondArr[i3 + 1] = (rand() - 0.5) * (1.8 / (0.6 + dist * 0.22));
      beyondArr[i3 + 2] = Math.sin(spiralAngle) * dist * 0.82;
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(genesisArr.slice(), 3));
    geometry.setAttribute("aGenesisPos", new BufferAttribute(genesisArr, 3));
    geometry.setAttribute("aIntelligencePos", new BufferAttribute(intelligenceArr, 3));
    geometry.setAttribute("aEngineeringPos", new BufferAttribute(engineeringArr, 3));
    geometry.setAttribute("aBeyondPos", new BufferAttribute(beyondArr, 3));
    geometry.setAttribute("aPhase", new BufferAttribute(phaseArr, 1));
    geometry.setAttribute("aScale", new BufferAttribute(scaleArr, 1));
    geometry.setAttribute("aLayer", new BufferAttribute(layerArr, 1));
    geometry.setAttribute("aAccent", new BufferAttribute(accentArr, 1));
    geometry.setDrawRange(0, this.controller.getProfile().particleCount);

    const material = new ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uTime: { value: this.elapsed },
        uPixelRatio: { value: this.activeDpr },
        uGenesis: { value: 1 },
        uIntelligence: { value: 0 },
        uEngineering: { value: 0 },
        uLab: { value: 0 },
        uBeyond: { value: 0 },
        uFocusedLayer: { value: this.focusedLayer === null ? -1 : this.focusedLayer },
        uBlueprint: { value: this.blueprintMode ? 1 : 0 },
        uPointer: { value: this.pointerSmooth },
      },
    });

    this.particleGeometry = geometry;
    this.particleMaterial = material;
    this.particlePoints = new Points(geometry, material);
    this.rootGroup.add(this.particlePoints);
  }

  private buildNetworkLines(networkNodes: Vector3[]): void {
    const edgeCoords: number[] = [];
    for (let i = 0; i < networkNodes.length; i++) {
      let connections = 0;
      for (let j = i + 1; j < networkNodes.length; j++) {
        if (connections >= 3) break;
        if (networkNodes[i].distanceTo(networkNodes[j]) < 1.38) {
          edgeCoords.push(
            networkNodes[i].x,
            networkNodes[i].y,
            networkNodes[i].z,
            networkNodes[j].x,
            networkNodes[j].y,
            networkNodes[j].z
          );
          connections++;
        }
      }
    }
    const lineGeo = new BufferGeometry();
    lineGeo.setAttribute("position", new Float32BufferAttribute(edgeCoords, 3));
    this.networkMaterial = createLineShaderMaterial(
      this.blueprintMode ? 0x8ad0ec : 0xd4a36a,
      0,
      true
    );
    this.networkLines = new LineSegments(lineGeo, this.networkMaterial);
    this.networkLines.visible = false;
    this.rootGroup.add(this.networkLines);
  }

  private buildArchitecturalPlatesAndEdges(): void {
    const group = new Group();
    group.visible = false;
    this.architectureGroup = group;
    this.rootGroup.add(group);

    this.plateGeometry = new BoxGeometry(3.55, 0.055, 2.35);
    this.plateEdgesGeometry = new EdgesGeometry(this.plateGeometry);

    for (let l = 0; l < 4; l++) {
      const y = -1.25 + l * 0.84;
      const plateMat = createArchGlassMaterial(
        0x14171d,
        0.3,
        0,
        this.blueprintMode,
        false
      );
      plateMat.wireframe = this.blueprintMode;
      const plate = new Mesh(this.plateGeometry, plateMat);
      plate.position.y = y;
      group.add(plate);
      this.layerPlates.push(plate);
      this.layerPlateMaterials.push(plateMat);

      const edgeMat = createLineShaderMaterial(
        l === 1 ? 0xd4a36a : 0x8f8a80,
        0.5,
        false
      );
      const wireframe = new LineSegments(this.plateEdgesGeometry, edgeMat);
      wireframe.position.y = y;
      group.add(wireframe);
      this.layerEdges.push(wireframe);
      this.layerEdgeMaterials.push(edgeMat);
    }
  }

  private buildMergedNodesAndConduits(): void {
    const group = this.architectureGroup;
    if (!group) return;

    this.mergedNodesGeometry = buildMergedNodesGeometry();
    this.mergedNodesMaterial = createArchGlassMaterial(
      0xdad4c8,
      0.85,
      0.45,
      this.blueprintMode,
      true
    );
    this.mergedNodesMaterial.wireframe = this.blueprintMode;
    this.mergedNodesMesh = new Mesh(
      this.mergedNodesGeometry,
      this.mergedNodesMaterial
    );
    group.add(this.mergedNodesMesh);

    const conduitPoints: number[] = [];
    const pillarCoords: Array<[number, number]> = [
      [-1.35, -0.82],
      [1.35, -0.82],
      [-1.35, 0.82],
      [1.35, 0.82],
      [0, 0],
    ];
    for (const [px, pz] of pillarCoords) {
      conduitPoints.push(px, -1.25, pz, px, 1.27, pz);
    }
    this.conduitGeometry = new BufferGeometry();
    this.conduitGeometry.setAttribute(
      "position",
      new Float32BufferAttribute(conduitPoints, 3)
    );
    this.conduitMaterial = createLineShaderMaterial(
      this.blueprintMode ? 0x8ad0ec : 0xd4a36a,
      0.42,
      false
    );
    this.conduitLines = new LineSegments(this.conduitGeometry, this.conduitMaterial);
    group.add(this.conduitLines);
  }

  private applyCurrentTierProfile(): void {
    const profile = this.controller.getProfile();
    if (profile.tier === "static") {
      this.paused = true;
      this.onFallbackToStatic?.();
      return;
    }

    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const nextDpr = this.controller.computeEffectiveDpr(dpr);
    if (Math.abs(nextDpr - this.activeDpr) > 0.03) {
      this.activeDpr = nextDpr;
      this.renderer.setPixelRatio(this.activeDpr);
      const width = Math.max(this.container.clientWidth, 320);
      const height = Math.max(this.container.clientHeight, 320);
      this.renderer.setSize(width, height, false);
      if (this.particleMaterial) {
        this.particleMaterial.uniforms.uPixelRatio.value = this.activeDpr;
      }
    }

    if (this.particleGeometry) {
      const clampedCount = Math.min(profile.particleCount, this.maxParticleCapacity);
      this.particleGeometry.setDrawRange(0, clampedCount);
    }
  }

  public setProgress(progress: number): void {
    this.targetProgress = Math.max(0, Math.min(1, progress));
  }

  public setPointer(normX: number, normY: number): void {
    this.pointerTarget.set(
      Math.max(-1, Math.min(1, normX)),
      Math.max(-1, Math.min(1, normY))
    );
  }

  public applyDragDelta(deltaX: number, deltaY: number): void {
    this.dragRotTarget.y += deltaX * 0.0055;
    this.dragRotTarget.x = Math.max(
      -0.65,
      Math.min(0.65, this.dragRotTarget.x + deltaY * 0.004)
    );
  }

  public setFocusedLayer(layerIndex: number | null): void {
    this.focusedLayer = layerIndex;
  }

  public setBlueprintMode(enabled: boolean): void {
    this.blueprintMode = enabled;
    const accentHex = enabled ? 0x8ad0ec : 0xd4a36a;
    if (this.networkMaterial) {
      (this.networkMaterial.uniforms.uColor.value as Color).setHex(accentHex);
    }
    if (this.conduitMaterial) {
      (this.conduitMaterial.uniforms.uColor.value as Color).setHex(accentHex);
    }
    const bpVal = enabled ? 1 : 0;
    for (const mat of this.layerPlateMaterials) {
      mat.uniforms.uBlueprint.value = bpVal;
      mat.wireframe = enabled;
    }
    if (this.mergedNodesMaterial) {
      this.mergedNodesMaterial.uniforms.uBlueprint.value = bpVal;
      this.mergedNodesMaterial.wireframe = enabled;
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && !this.disposed) {
      if (this.buildStage < 4 && this.stageTimerId === null) {
        this.scheduleNextBuildStage(40);
      }
      if (this.rafId === null) {
        this.lastRenderTime = performance.now();
        this.startLoop();
      }
    }
  }

  public handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      if (this.paused) {
        this.rafId = null;
        return;
      }

      this.rafId = window.requestAnimationFrame(tick);

      const profile = this.controller.getProfile();
      if (profile.targetFps === 0) {
        this.paused = true;
        this.onFallbackToStatic?.();
        return;
      }

      const minIntervalMs = profile.targetFps === 30 ? 31.5 : 14;
      const frameDeltaMs = now - this.lastRenderTime;
      if (frameDeltaMs < minIntervalMs) {
        return;
      }
      this.lastRenderTime = now;

      // If visitor scrolls before idle timers finish, advance at most 1 build stage per frame
      if (this.targetProgress > 0.05 && this.buildStage < 4) {
        this.advanceOneBuildStage();
      }

      // Record steady-state frame budgets once progressive scene construction settles
      // so one-time shader warm-up frames do not prematurely force a lower quality tier.
      const isWarmupFrame =
        this.buildStage < 4 ||
        this.warmupLinesFrames > 0 ||
        this.warmupArchFrames > 0;
      if (!isWarmupFrame) {
        this.controller.recordFrame(frameDeltaMs);
      }

      const delta = Math.min(frameDeltaMs / 1000, 0.05);
      const dampScale = Math.min(1, delta * 60);
      this.elapsed += delta;

      this.smoothProgress +=
        (this.targetProgress - this.smoothProgress) * (0.085 * dampScale);
      this.pointerSmooth.lerp(this.pointerTarget, Math.min(1, 0.075 * dampScale));
      this.dragRotSmooth.lerp(this.dragRotTarget, Math.min(1, 0.08 * dampScale));
      this.dragRotTarget.x *= Math.pow(0.992, dampScale);

      const weights = computeChapterWeights(this.smoothProgress);
      const engPresence = Math.min(1, weights.engineering + weights.lab * 0.75);

      if (this.particleMaterial) {
        const pu = this.particleMaterial.uniforms;
        pu.uTime.value = this.elapsed;
        pu.uGenesis.value = weights.genesis;
        pu.uIntelligence.value = weights.intelligence;
        pu.uEngineering.value = weights.engineering;
        pu.uLab.value = weights.lab;
        pu.uBeyond.value = weights.beyond;
        pu.uFocusedLayer.value = this.focusedLayer === null ? -1 : this.focusedLayer;
        pu.uBlueprint.value = this.blueprintMode ? 1 : 0;
      }

      this.singularityMaterial.uniforms.uTime.value = this.elapsed;
      this.singularityMaterial.uniforms.uBlueprint.value = this.blueprintMode ? 1 : 0;
      const coreOpacity = Math.max(
        0,
        weights.genesis * 0.95 + weights.intelligence * 0.25
      );
      this.singularityMaterial.uniforms.uOpacity.value = coreOpacity;
      this.singularityMesh.visible = coreOpacity > 0.015;
      this.singularityMesh.position.set(
        this.pointerSmooth.x * 0.28,
        this.pointerSmooth.y * 0.2,
        0
      );
      this.singularityMesh.lookAt(this.camera.position);

      if (this.networkLines && this.networkMaterial) {
        if (this.warmupLinesFrames > 0) {
          // Single-frame sub-visible PSO warm-up for the tiny 12-line ARCH_LINE shader
          this.warmupLinesFrames--;
          this.networkMaterial.uniforms.uOpacity.value = 0.001;
          this.networkLines.visible = true;
          this.networkLines.scale.setScalar(0.01);
        } else {
          const netOpacity = profile.enableNetworkLines
            ? Math.min(
                0.48,
                weights.intelligence * 0.42 +
                  weights.beyond * 0.16 +
                  (this.blueprintMode ? 0.14 : 0)
              )
            : 0;
          this.networkMaterial.uniforms.uOpacity.value = netOpacity;
          this.networkLines.visible = netOpacity > 0.01;
          this.networkLines.scale.setScalar(
            0.85 + weights.intelligence * 0.22 + weights.beyond * 0.6
          );
        }
      }

      if (this.architectureGroup) {
        if (this.warmupArchFrames > 0) {
          // Single-frame sub-visible PSO warm-up for the shared 32-line ARCH_GLASS shader
          this.warmupArchFrames--;
          this.architectureGroup.visible = true;
          this.architectureGroup.scale.setScalar(0.001);
          for (let l = 0; l < this.layerPlateMaterials.length; l++) {
            this.layerPlateMaterials[l].uniforms.uOpacity.value = 0.001;
            this.layerEdgeMaterials[l].uniforms.uOpacity.value = 0.001;
          }
        } else {
          this.architectureGroup.visible = engPresence > 0.03;
          if (this.architectureGroup.visible) {
            this.architectureGroup.scale.setScalar(0.72 + engPresence * 0.28);

            for (let l = 0; l < this.layerPlates.length; l++) {
              const plate = this.layerPlates[l];
              const edge = this.layerEdges[l];
              const isFocused = this.focusedLayer === l;
              const targetY = -1.25 + l * 0.84 + (isFocused ? 0.14 : 0);
              plate.position.y +=
                (targetY - plate.position.y) * Math.min(1, 0.12 * dampScale);
              edge.position.y = plate.position.y;

              const plateMat = this.layerPlateMaterials[l];
              plateMat.uniforms.uOpacity.value = engPresence * (isFocused ? 0.56 : 0.28);
              plateMat.uniforms.uFocus.value = isFocused ? 1 : 0;

              const edgeMat = this.layerEdgeMaterials[l];
              edgeMat.uniforms.uOpacity.value = engPresence * (isFocused ? 0.95 : 0.42);
              (edgeMat.uniforms.uColor.value as Color).setHex(
                this.blueprintMode
                  ? 0x8ad0ec
                  : isFocused
                    ? 0xd4a36a
                    : l === 1
                      ? 0xc4955e
                      : 0x7c786f
              );
            }

            if (this.mergedNodesMesh && this.mergedNodesMaterial) {
              this.mergedNodesMesh.visible = profile.enableMonolithNodes;
              this.mergedNodesMaterial.uniforms.uOpacity.value = engPresence * 0.88;
            }
            if (this.conduitMaterial) {
              this.conduitMaterial.uniforms.uOpacity.value = engPresence * 0.45;
            }
          }
        }
      }

      const isPortrait = this.camera.aspect < 0.85;
      const baseZ = isPortrait ? 9.4 : 7.2;
      const targetZ =
        baseZ -
        weights.intelligence * 0.65 -
        weights.engineering * 0.45 +
        weights.lab * 0.8 +
        weights.beyond * 2.55;
      const targetY =
        0.1 +
        weights.engineering * 0.85 +
        weights.beyond * 1.15 -
        this.pointerSmooth.y * 0.35;
      const targetX = this.pointerSmooth.x * 0.55 + weights.lab * 0.45;

      const camLerp = Math.min(1, 0.06 * dampScale);
      this.camera.position.x += (targetX - this.camera.position.x) * camLerp;
      this.camera.position.y += (targetY - this.camera.position.y) * camLerp;
      this.camera.position.z += (targetZ - this.camera.position.z) * camLerp;
      this.camera.lookAt(0, weights.engineering * 0.05, 0);

      const autoYaw = this.elapsed * (0.065 + weights.beyond * 0.045);
      this.rootGroup.rotation.y = autoYaw + this.dragRotSmooth.y;
      this.rootGroup.rotation.x =
        weights.engineering * 0.24 + weights.beyond * 0.14 + this.dragRotSmooth.x;

      this.renderer.render(this.scene, this.camera);

      // Evaluate P95 frame times & resolution-first adaptive tiering every 550ms
      if (now - this.lastEvalTime >= 550) {
        this.lastEvalTime = now;
        const metrics = this.controller.evaluate(now);
        if (metrics.changed) {
          this.applyCurrentTierProfile();
        }
        const activeProfile = this.controller.getProfile();
        this.onTelemetry?.({
          fps: metrics.fps,
          p95FrameMs: metrics.p95FrameMs,
          droppedFrames: metrics.droppedFrames,
          targetFps: metrics.targetFps,
          qualityTier: metrics.tier,
          effectiveDpr: this.activeDpr,
          particleCount: activeProfile.particleCount,
          cameraZ: Number(this.camera.position.z.toFixed(2)),
          progress: Number(this.smoothProgress.toFixed(3)),
          blueprintMode: this.blueprintMode,
        });
      }
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stageTimerId !== null) {
      window.clearTimeout(this.stageTimerId);
      this.stageTimerId = null;
    }
    window.removeEventListener("resize", this.handleResizeBound);
    this.renderer.domElement.removeEventListener(
      "webglcontextlost",
      this.handleContextLostBound
    );
    this.renderer.domElement.removeEventListener(
      "webglcontextrestored",
      this.handleContextRestoredBound
    );

    this.particleGeometry?.dispose();
    this.particleMaterial?.dispose();
    this.singularityMesh.geometry.dispose();
    this.singularityMaterial.dispose();
    this.networkLines?.geometry.dispose();
    this.networkMaterial?.dispose();
    this.plateGeometry?.dispose();
    this.plateEdgesGeometry?.dispose();
    this.conduitGeometry?.dispose();
    this.conduitMaterial?.dispose();
    this.mergedNodesGeometry?.dispose();
    this.mergedNodesMaterial?.dispose();

    for (const mat of this.layerPlateMaterials) {
      mat.dispose();
    }
    for (const mat of this.layerEdgeMaterials) {
      mat.dispose();
    }

    this.layerPlates.length = 0;
    this.layerPlateMaterials.length = 0;
    this.layerEdges.length = 0;
    this.layerEdgeMaterials.length = 0;
    this.cachedNetworkNodes = null;
    this.randFn = null;

    this.architectureGroup?.clear();
    this.rootGroup.clear();
    this.scene.clear();

    this.particlePoints = null;
    this.particleGeometry = null;
    this.particleMaterial = null;
    this.networkLines = null;
    this.networkMaterial = null;
    this.architectureGroup = null;
    this.plateGeometry = null;
    this.plateEdgesGeometry = null;
    this.conduitGeometry = null;
    this.conduitMaterial = null;
    this.conduitLines = null;
    this.mergedNodesGeometry = null;
    this.mergedNodesMaterial = null;
    this.mergedNodesMesh = null;

    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
