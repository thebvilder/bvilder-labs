import * as THREE from "three";
import {
  computeChapterWeights,
  detectQualityProfile,
  type QualityProfile,
} from "./chapters";
import {
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_VERTEX_SHADER,
  SINGULARITY_FRAGMENT_SHADER,
  SINGULARITY_VERTEX_SHADER,
} from "./shaders";

export interface TelemetrySnapshot {
  fps: number;
  targetFps: 30 | 60;
  qualityTier: QualityProfile["tier"];
  particleCount: number;
  cameraZ: number;
  progress: number;
  blueprintMode: boolean;
}

interface EngineOptions {
  container: HTMLElement;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onTelemetry?: (snapshot: TelemetrySnapshot) => void;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Single-context modular Three.js WebGL engine powering "From Thought to Reality".
 * - Targets smooth 60 FPS on capable desktop/mobile GPUs and stable 30 FPS on low-power devices
 * - Adaptive runtime FPS governor steps down DPR & cadence cleanly if sustained frame drops occur
 * - Safari/iOS-safe WebGL initialization, context-loss/restore handlers, and deterministic GPU disposal
 */
export class LaboratoryWebGLEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly rootGroup: THREE.Group;
  private readonly quality: QualityProfile;

  private readonly particleMaterial: THREE.ShaderMaterial;
  private readonly particleGeometry: THREE.BufferGeometry;
  private readonly singularityMaterial: THREE.ShaderMaterial;
  private readonly singularityMesh: THREE.Mesh;

  private readonly networkLines: THREE.LineSegments;
  private readonly networkMaterial: THREE.LineBasicMaterial;

  private readonly architectureGroup: THREE.Group;
  private readonly plateGeometry: THREE.BoxGeometry;
  private readonly plateEdgesGeometry: THREE.EdgesGeometry;
  private readonly conduitGeometry: THREE.BufferGeometry;
  private readonly instancedNodes: THREE.InstancedMesh;
  private readonly layerPlates: THREE.Mesh[] = [];
  private readonly layerEdges: THREE.LineSegments[] = [];
  private readonly conduitMaterial: THREE.LineBasicMaterial;

  private rafId: number | null = null;
  private disposed = false;
  private paused = false;

  private targetFps: 30 | 60;
  private activeDpr: number;
  private lastRenderTime = 0;
  private slowWindows = 0;

  private targetProgress = 0;
  private smoothProgress = 0;
  private focusedLayer: number | null = null;
  private blueprintMode = false;

  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerSmooth = new THREE.Vector2(0, 0);

  private dragRotTarget = new THREE.Vector2(0, 0);
  private dragRotSmooth = new THREE.Vector2(0, 0);

  private elapsed = 0;
  private frameCounter = 0;
  private fpsWindowStart = performance.now();
  private currentFps = 60;
  private readonly onTelemetry?: (snapshot: TelemetrySnapshot) => void;
  private readonly handleResizeBound: () => void;
  private readonly handleContextLostBound: (e: Event) => void;
  private readonly handleContextRestoredBound: () => void;

  constructor(options: EngineOptions) {
    this.container = options.container;
    this.onTelemetry = options.onTelemetry;

    const width = Math.max(options.container.clientWidth, 320);
    const height = Math.max(options.container.clientHeight, 320);
    const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const isMobileViewport = width < 768;

    this.quality = detectQualityProfile(width, cores, dpr);
    this.targetFps = this.quality.tier === "low" ? 30 : 60;
    this.activeDpr = this.quality.maxDpr;

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.quality.antialias,
      alpha: true,
      // Safari/iOS WebKit avoids aggressive GPU context eviction with "default" power preference on mobile
      powerPreference: isMobileViewport ? "default" : "high-performance",
      failIfMajorPerformanceCaveat: false,
      preserveDrawingBuffer: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(this.activeDpr);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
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

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x07080a, 0.042);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    this.camera.position.set(0, 0.15, 7.6);

    const ambient = new THREE.AmbientLight(0xd8d3c8, 0.45);
    const keyLight = new THREE.DirectionalLight(0xf4f1ea, 1.25);
    keyLight.position.set(5, 7, 6);
    const rimLight = new THREE.DirectionalLight(0xd4a36a, 0.95);
    rimLight.position.set(-6, -2, -5);
    const coolFill = new THREE.PointLight(0x88b4cc, 0.7, 18);
    coolFill.position.set(-4, 3, 4);
    this.scene.add(ambient, keyLight, rimLight, coolFill);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    // 1. Genesis Singularity Core (Custom GLSL Shader)
    this.singularityMaterial = new THREE.ShaderMaterial({
      vertexShader: SINGULARITY_VERTEX_SHADER,
      fragmentShader: SINGULARITY_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1 },
        uBlueprint: { value: 0 },
      },
    });
    this.singularityMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      this.singularityMaterial
    );
    this.rootGroup.add(this.singularityMesh);

    // 2. GPU-Accelerated Multi-Chapter Particle System
    const rand = seededRandom(20261204);
    const count = this.quality.particleCount;
    const genesisArr = new Float32Array(count * 3);
    const intelligenceArr = new Float32Array(count * 3);
    const engineeringArr = new Float32Array(count * 3);
    const beyondArr = new Float32Array(count * 3);
    const phaseArr = new Float32Array(count);
    const scaleArr = new Float32Array(count);
    const layerArr = new Float32Array(count);
    const accentArr = new Float32Array(count);

    const networkNodes: THREE.Vector3[] = [];
    for (let n = 0; n < this.quality.networkNodeCount; n++) {
      const phi = Math.acos(1 - (2 * (n + 0.5)) / this.quality.networkNodeCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * n;
      const radius = 1.65 + (rand() - 0.5) * 1.45;
      networkNodes.push(
        new THREE.Vector3(
          radius * Math.sin(phi) * Math.cos(theta),
          radius * Math.cos(phi) * 0.78,
          radius * Math.sin(phi) * Math.sin(theta)
        )
      );
    }

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const layer = i % 4;
      layerArr[i] = layer;
      phaseArr[i] = rand() * Math.PI * 2;
      scaleArr[i] = 0.65 + rand() * 1.35;
      accentArr[i] = rand();

      const gRadius = i < count * 0.55 ? Math.pow(rand(), 2.2) * 0.95 : 1.1 + rand() * 3.8;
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
      const gridCols = 14;
      const cell = Math.floor(i / 4);
      const gx = ((cell % gridCols) / (gridCols - 1) - 0.5) * 3.5;
      const gz = (((Math.floor(cell / gridCols) % gridCols) / (gridCols - 1)) - 0.5) * 2.4;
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

    this.particleGeometry = new THREE.BufferGeometry();
    this.particleGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(genesisArr.slice(), 3)
    );
    this.particleGeometry.setAttribute(
      "aGenesisPos",
      new THREE.BufferAttribute(genesisArr, 3)
    );
    this.particleGeometry.setAttribute(
      "aIntelligencePos",
      new THREE.BufferAttribute(intelligenceArr, 3)
    );
    this.particleGeometry.setAttribute(
      "aEngineeringPos",
      new THREE.BufferAttribute(engineeringArr, 3)
    );
    this.particleGeometry.setAttribute(
      "aBeyondPos",
      new THREE.BufferAttribute(beyondArr, 3)
    );
    this.particleGeometry.setAttribute("aPhase", new THREE.BufferAttribute(phaseArr, 1));
    this.particleGeometry.setAttribute("aScale", new THREE.BufferAttribute(scaleArr, 1));
    this.particleGeometry.setAttribute("aLayer", new THREE.BufferAttribute(layerArr, 1));
    this.particleGeometry.setAttribute("aAccent", new THREE.BufferAttribute(accentArr, 1));

    this.particleMaterial = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.activeDpr },
        uGenesis: { value: 1 },
        uIntelligence: { value: 0 },
        uEngineering: { value: 0 },
        uLab: { value: 0 },
        uBeyond: { value: 0 },
        uFocusedLayer: { value: -1 },
        uBlueprint: { value: 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
      },
    });

    const points = new THREE.Points(this.particleGeometry, this.particleMaterial);
    this.rootGroup.add(points);

    // 3. Procedural 3D Network Connections
    const edgeCoords: number[] = [];
    for (let i = 0; i < networkNodes.length; i++) {
      let connections = 0;
      for (let j = i + 1; j < networkNodes.length; j++) {
        if (connections >= 3) break;
        const d = networkNodes[i].distanceTo(networkNodes[j]);
        if (d < 1.38) {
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
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(edgeCoords, 3));
    this.networkMaterial = new THREE.LineBasicMaterial({
      color: 0xd4a36a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.networkLines = new THREE.LineSegments(lineGeo, this.networkMaterial);
    this.rootGroup.add(this.networkLines);

    // 4. Physically Inspired 4-Layer Architectural Monolith
    this.architectureGroup = new THREE.Group();
    this.architectureGroup.visible = false;
    this.rootGroup.add(this.architectureGroup);

    this.plateGeometry = new THREE.BoxGeometry(3.55, 0.055, 2.35);
    this.plateEdgesGeometry = new THREE.EdgesGeometry(this.plateGeometry);

    for (let l = 0; l < 4; l++) {
      const y = -1.25 + l * 0.84;
      const plateMat = new THREE.MeshStandardMaterial({
        color: 0x181c22,
        metalness: 0.72,
        roughness: 0.28,
        transparent: true,
        opacity: 0.34,
      });
      const plate = new THREE.Mesh(this.plateGeometry, plateMat);
      plate.position.y = y;
      this.architectureGroup.add(plate);
      this.layerPlates.push(plate);

      const edgeMat = new THREE.LineBasicMaterial({
        color: l === 1 ? 0xd4a36a : 0x8f8a80,
        transparent: true,
        opacity: 0.5,
      });
      const wireframe = new THREE.LineSegments(this.plateEdgesGeometry, edgeMat);
      wireframe.position.y = y;
      this.architectureGroup.add(wireframe);
      this.layerEdges.push(wireframe);
    }

    const nodeGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xe8e2d6,
      metalness: 0.8,
      roughness: 0.22,
      emissive: new THREE.Color(0x3a2a18),
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.88,
    });
    const instCount = 48;
    this.instancedNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, instCount);
    const dummy = new THREE.Object3D();
    for (let idx = 0; idx < instCount; idx++) {
      const layer = idx % 4;
      const slot = Math.floor(idx / 4);
      const col = slot % 4;
      const row = Math.floor(slot / 4);
      dummy.position.set(
        (col - 1.5) * 0.82,
        -1.25 + layer * 0.84 + 0.09,
        (row - 1) * 0.68
      );
      dummy.scale.setScalar(layer === 1 ? 1.15 : 0.9);
      dummy.updateMatrix();
      this.instancedNodes.setMatrixAt(idx, dummy.matrix);
    }
    this.instancedNodes.instanceMatrix.needsUpdate = true;
    this.architectureGroup.add(this.instancedNodes);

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
    this.conduitGeometry = new THREE.BufferGeometry();
    this.conduitGeometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(conduitPoints, 3)
    );
    this.conduitMaterial = new THREE.LineBasicMaterial({
      color: 0xd4a36a,
      transparent: true,
      opacity: 0.42,
    });
    const conduits = new THREE.LineSegments(this.conduitGeometry, this.conduitMaterial);
    this.architectureGroup.add(conduits);

    this.handleResizeBound = this.handleResize.bind(this);
    window.addEventListener("resize", this.handleResizeBound, { passive: true });
    this.lastRenderTime = performance.now();
    this.startLoop();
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
    this.networkMaterial.color.setHex(accentHex);
    this.conduitMaterial.color.setHex(accentHex);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && !this.disposed && this.rafId === null) {
      this.lastRenderTime = performance.now();
      this.startLoop();
    }
  }

  public handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      if (this.paused) {
        this.rafId = null;
        return;
      }

      this.rafId = window.requestAnimationFrame(tick);

      // Frame-cadence governor: 60 FPS on capable devices, stable 30 FPS on low-power tiers
      const minIntervalMs = this.targetFps === 30 ? 32 : 14;
      const frameDeltaMs = now - this.lastRenderTime;
      if (frameDeltaMs < minIntervalMs) {
        return;
      }
      this.lastRenderTime = now;

      const delta = Math.min(frameDeltaMs / 1000, 0.05);
      const dampScale = Math.min(1, delta * 60);
      this.elapsed += delta;

      this.smoothProgress += (this.targetProgress - this.smoothProgress) * (0.085 * dampScale);
      this.pointerSmooth.lerp(this.pointerTarget, Math.min(1, 0.075 * dampScale));
      this.dragRotSmooth.lerp(this.dragRotTarget, Math.min(1, 0.08 * dampScale));
      this.dragRotTarget.x *= Math.pow(0.992, dampScale);

      const weights = computeChapterWeights(this.smoothProgress);
      const engPresence = Math.min(1, weights.engineering + weights.lab * 0.75);

      const pu = this.particleMaterial.uniforms;
      pu.uTime.value = this.elapsed;
      pu.uGenesis.value = weights.genesis;
      pu.uIntelligence.value = weights.intelligence;
      pu.uEngineering.value = weights.engineering;
      pu.uLab.value = weights.lab;
      pu.uBeyond.value = weights.beyond;
      pu.uFocusedLayer.value = this.focusedLayer === null ? -1 : this.focusedLayer;
      pu.uBlueprint.value = this.blueprintMode ? 1 : 0;
      (pu.uPointer.value as THREE.Vector2).copy(this.pointerSmooth);

      this.singularityMaterial.uniforms.uTime.value = this.elapsed;
      this.singularityMaterial.uniforms.uBlueprint.value = this.blueprintMode ? 1 : 0;
      const coreOpacity = Math.max(0, weights.genesis * 0.95 + weights.intelligence * 0.25);
      this.singularityMaterial.uniforms.uOpacity.value = coreOpacity;
      this.singularityMesh.visible = coreOpacity > 0.015;
      this.singularityMesh.position.set(
        this.pointerSmooth.x * 0.28,
        this.pointerSmooth.y * 0.2,
        0
      );
      this.singularityMesh.lookAt(this.camera.position);

      const netOpacity = Math.min(
        0.48,
        weights.intelligence * 0.42 + weights.beyond * 0.16 + (this.blueprintMode ? 0.14 : 0)
      );
      this.networkMaterial.opacity = netOpacity;
      this.networkLines.visible = netOpacity > 0.01;
      const netScale = 0.85 + weights.intelligence * 0.22 + weights.beyond * 0.6;
      this.networkLines.scale.setScalar(netScale);

      this.architectureGroup.visible = engPresence > 0.03;
      if (this.architectureGroup.visible) {
        const archScale = 0.72 + engPresence * 0.28;
        this.architectureGroup.scale.setScalar(archScale);

        for (let l = 0; l < this.layerPlates.length; l++) {
          const plate = this.layerPlates[l];
          const edge = this.layerEdges[l];
          const isFocused = this.focusedLayer === l;
          const targetY = -1.25 + l * 0.84 + (isFocused ? 0.14 : 0);
          plate.position.y += (targetY - plate.position.y) * Math.min(1, 0.12 * dampScale);
          edge.position.y = plate.position.y;

          const plateMat = plate.material as THREE.MeshStandardMaterial;
          plateMat.opacity = engPresence * (isFocused ? 0.56 : 0.28);
          plateMat.wireframe = this.blueprintMode;

          const edgeMat = edge.material as THREE.LineBasicMaterial;
          edgeMat.opacity = engPresence * (isFocused ? 0.95 : 0.42);
          edgeMat.color.setHex(
            this.blueprintMode
              ? 0x8ad0ec
              : isFocused
                ? 0xd4a36a
                : l === 1
                  ? 0xc4955e
                  : 0x7c786f
          );
        }

        const nodeMat = this.instancedNodes.material as THREE.MeshStandardMaterial;
        nodeMat.opacity = engPresence * 0.9;
        nodeMat.wireframe = this.blueprintMode;
        this.conduitMaterial.opacity = engPresence * 0.45;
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
        0.1 + weights.engineering * 0.85 + weights.beyond * 1.15 - this.pointerSmooth.y * 0.35;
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

      // Adaptive performance monitoring every 600ms
      this.frameCounter++;
      if (now - this.fpsWindowStart >= 600) {
        this.currentFps = Math.round((this.frameCounter * 1000) / (now - this.fpsWindowStart));
        this.frameCounter = 0;
        this.fpsWindowStart = now;

        // Auto-downshift DPR & cadence to stable 30 FPS on struggling GPUs
        if (this.currentFps < 26) {
          this.slowWindows++;
          if (this.slowWindows >= 3) {
            this.slowWindows = 0;
            if (this.activeDpr > 1) {
              this.activeDpr = Math.max(1, Number((this.activeDpr * 0.8).toFixed(2)));
              this.renderer.setPixelRatio(this.activeDpr);
              this.particleMaterial.uniforms.uPixelRatio.value = this.activeDpr;
            }
            this.targetFps = 30;
          }
        } else {
          this.slowWindows = 0;
        }

        this.onTelemetry?.({
          fps: this.currentFps,
          targetFps: this.targetFps,
          qualityTier: this.quality.tier,
          particleCount: this.quality.particleCount,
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
    window.removeEventListener("resize", this.handleResizeBound);
    this.renderer.domElement.removeEventListener(
      "webglcontextlost",
      this.handleContextLostBound
    );
    this.renderer.domElement.removeEventListener(
      "webglcontextrestored",
      this.handleContextRestoredBound
    );

    this.particleGeometry.dispose();
    this.particleMaterial.dispose();
    this.singularityMesh.geometry.dispose();
    this.singularityMaterial.dispose();
    this.networkLines.geometry.dispose();
    this.networkMaterial.dispose();
    this.plateGeometry.dispose();
    this.plateEdgesGeometry.dispose();
    this.conduitGeometry.dispose();
    this.conduitMaterial.dispose();
    this.instancedNodes.geometry.dispose();
    (this.instancedNodes.material as THREE.Material).dispose();

    for (const plate of this.layerPlates) {
      (plate.material as THREE.Material).dispose();
    }
    for (const edge of this.layerEdges) {
      (edge.material as THREE.Material).dispose();
    }

    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
