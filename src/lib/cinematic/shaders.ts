export const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aGenesisPos;
  attribute vec3 aIntelligencePos;
  attribute vec3 aEngineeringPos;
  attribute vec3 aBeyondPos;
  attribute float aPhase;
  attribute float aScale;
  attribute float aLayer;
  attribute float aAccent;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uGenesis;
  uniform float uIntelligence;
  uniform float uEngineering;
  uniform float uLab;
  uniform float uBeyond;
  uniform float uFocusedLayer;
  uniform float uBlueprint;
  uniform vec2 uPointer;

  varying float vAccent;
  varying float vAlpha;
  varying float vLayerFocus;
  varying float vBlueprint;

  void main() {
    float engWeight = clamp(uEngineering + uLab * 0.85, 0.0, 1.0);
    float totalWeight = max(uGenesis + uIntelligence + engWeight + uBeyond, 0.0001);

    vec3 targetPos =
      (aGenesisPos * uGenesis +
       aIntelligencePos * uIntelligence +
       aEngineeringPos * engWeight +
       aBeyondPos * uBeyond) / totalWeight;

    // Organic breathing & subtle computational drift
    float breathe = sin(uTime * 0.75 + aPhase) * 0.08;
    float orbit = cos(uTime * 0.45 + aPhase * 1.7) * 0.06;

    // Gentle spiral emergence during Genesis -> Intelligence
    targetPos.x += breathe * (0.35 + uIntelligence * 0.8 + uBeyond * 0.9);
    targetPos.y += orbit * (0.25 + uIntelligence * 0.7 + uBeyond * 0.6);
    targetPos.z += sin(uTime * 0.55 + aPhase * 2.1) * 0.06 * (1.0 - engWeight * 0.65);

    // Subtle pointer influence in view-plane coordinates
    vec3 pointerWorld = vec3(uPointer.x * 3.8, uPointer.y * 2.4, 0.2);
    vec3 delta = targetPos - pointerWorld;
    float dist = length(delta);
    float influence = exp(-dist * dist * 0.28) * 0.45;
    targetPos += normalize(delta + vec3(0.0001)) * influence * (0.45 + uIntelligence * 0.75);

    // Subtle architectural elevation when a layer is focused
    float layerMatch = 1.0 - step(0.45, abs(aLayer - uFocusedLayer));
    float isFocused = step(-0.5, uFocusedLayer) * layerMatch * engWeight;
    targetPos.y += isFocused * 0.14;

    vec4 mvPosition = modelViewMatrix * vec4(targetPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float sizeFactor = aScale * (0.85 + uGenesis * 0.35 + isFocused * 0.65 + uBlueprint * 0.25);
    gl_PointSize = clamp(sizeFactor * uPixelRatio * (18.0 / max(-mvPosition.z, 1.5)), 1.5, 22.0);

    vAccent = aAccent;
    vLayerFocus = isFocused;
    vBlueprint = uBlueprint;

    float depthFade = smoothstep(26.0, 4.0, -mvPosition.z);
    vAlpha = clamp((0.32 + 0.52 * depthFade + isFocused * 0.35), 0.12, 0.95);
  }
`;

export const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  varying float vAccent;
  varying float vAlpha;
  varying float vLayerFocus;
  varying float vBlueprint;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    // Soft optical core with restrained micro-halo
    float core = smoothstep(0.5, 0.08, dist);
    float pinpoint = smoothstep(0.22, 0.0, dist);

    vec3 boneWhite = vec3(0.956, 0.945, 0.917);
    vec3 warmBrass = vec3(0.831, 0.639, 0.415);
    vec3 coolSlate = vec3(0.647, 0.768, 0.831);
    vec3 blueprintCyan = vec3(0.56, 0.82, 0.92);

    vec3 baseColor = mix(boneWhite, warmBrass, smoothstep(0.55, 0.95, vAccent));
    baseColor = mix(baseColor, coolSlate, smoothstep(0.0, 0.25, vAccent) * 0.45);
    baseColor = mix(baseColor, warmBrass * 1.15, vLayerFocus * 0.8);
    baseColor = mix(baseColor, blueprintCyan, vBlueprint * 0.72);

    float alpha = (core * 0.55 + pinpoint * 0.65) * vAlpha;
    gl_FragColor = vec4(baseColor, alpha);
  }
`;

export const SINGULARITY_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SINGULARITY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uBlueprint;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float pulse = 0.94 + 0.06 * sin(uTime * 1.8);
    float core = exp(-r * r * 26.0 * pulse);
    float innerHalo = exp(-r * r * 5.2) * 0.45;
    float outerAtmosphere = exp(-r * r * 1.9) * 0.16;

    // Subtle concentric optical ring
    float ring = exp(-pow((r - 0.36 - 0.015 * sin(uTime * 1.2)) * 22.0, 2.0)) * 0.24;

    vec3 bone = vec3(0.96, 0.945, 0.92);
    vec3 brass = vec3(0.83, 0.64, 0.42);
    vec3 blueprint = vec3(0.54, 0.82, 0.93);

    vec3 tint = mix(brass, blueprint, uBlueprint);
    vec3 col = bone * core + tint * (innerHalo + outerAtmosphere + ring);

    float alpha = clamp((core + innerHalo + outerAtmosphere + ring) * uOpacity, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;
