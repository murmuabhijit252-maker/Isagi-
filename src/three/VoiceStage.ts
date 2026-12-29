import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type {
  AudioMetrics,
  CameraPresetId,
  CharacterId,
  StageThemeId,
} from "../types/studio";
import { STAGE_THEMES } from "../types/studio";
import { createCharacterRig, type CharacterRig } from "./characters";
import { createProceduralTextures, type ProceduralTextureSet } from "./textures";

const _dummy = new THREE.Object3D();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _barColor = new THREE.Color();
const _baseColor = new THREE.Color();
const _secColor = new THREE.Color();

const CAMERA_PRESETS: Record<CameraPresetId, { pos: [number, number, number]; target: [number, number, number] }> = {
  hero: { pos: [0.0, 2.35, 6.2], target: [0, 1.58, 0] },
  closeup: { pos: [0.45, 2.22, 3.65], target: [0, 1.98, 0] },
  orbit: { pos: [3.2, 2.6, 5.2], target: [0, 1.55, 0] },
  wide: { pos: [0.0, 3.35, 9.4], target: [0, 1.35, 0] },
};

const SPECTRUM_BAR_COUNT = 64;
const PARTICLE_COUNT = 160;

export interface VoiceStageCallbacks {
  getMetrics: () => AudioMetrics;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export class VoiceStage {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextureSet;
  private isSoftwareGl: boolean;
  private callbacks: VoiceStageCallbacks;

  private activeRig: CharacterRig;
  private activeCharacterId: CharacterId = "aurelia";
  private activeThemeId: StageThemeId = "indigo-cyan";
  private activeAccentOverride: string | undefined;
  private activeCameraPreset: CameraPresetId = "hero";
  private energyScale = 0.85;

  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private stagePointLight: THREE.PointLight;
  private fog: THREE.FogExp2;
  private skyMat: THREE.ShaderMaterial;
  private daisRingMat: THREE.MeshStandardMaterial;

  private spectrumMesh: THREE.InstancedMesh;
  private spectrumHeights = new Float32Array(SPECTRUM_BAR_COUNT);
  private particles: THREE.Points;
  private particleMat: THREE.PointsMaterial;
  private particleSpeeds: Float32Array;

  private transitionActive = false;
  private orbitAutoActive = false;
  private disposed = false;
  private frameId = 0;
  private clock = new THREE.Clock();
  private resizeObserver: ResizeObserver;
  private lastMetrics: AudioMetrics = {
    rms: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    centroid: 0,
    bins: new Float32Array(64),
    active: false,
  };

  constructor(container: HTMLElement, callbacks: VoiceStageCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    // Detect software WebGL via GPU renderer string (only affects rendering cost)
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement("canvas").getContext("webgl2");
        if (!probe) return true;
        const ext = probe.getExtension("WEBGL_debug_renderer_info");
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension("WEBGL_lose_context")?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";

    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    // Handle context loss/restoration
    this.renderer.domElement.addEventListener("webglcontextlost", this.handleContextLost);
    this.renderer.domElement.addEventListener("webglcontextrestored", this.handleContextRestored);

    this.scene = new THREE.Scene();
    const initialTheme = STAGE_THEMES[this.activeThemeId];
    this.scene.background = new THREE.Color(initialTheme.bgBottom);
    this.fog = new THREE.FogExp2(initialTheme.fogColor, 0.042);
    this.scene.fog = this.fog;

    // Procedural studio environment map reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera & controls
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const heroPreset = CAMERA_PRESETS.hero;
    this.camera.position.set(...heroPreset.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...heroPreset.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 13.5;
    this.controls.minPolarAngle = Math.PI * 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.51;
    this.controls.update();

    this.controls.addEventListener("start", () => {
      this.transitionActive = false;
      this.orbitAutoActive = false;
    });

    // Procedural textures
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Atmospheric gradient sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(initialTheme.bgTop) },
        uBottom: { value: new THREE.Color(initialTheme.bgBottom) },
        uGlow: { value: new THREE.Color(initialTheme.secondary) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        uniform vec3 uTop;
        uniform vec3 uBottom;
        uniform vec3 uGlow;
        void main() {
          float h = clamp((vWorldPos.y + 8.0) / 36.0, 0.0, 1.0);
          vec3 base = mix(uBottom, uTop, pow(h, 0.72));
          float halo = exp(-pow(length(vWorldPos.xy - vec2(0.0, 4.0)) / 24.0, 2.0));
          gl_FragColor = vec4(base + uGlow * halo * 0.16, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(48, 32, 24), this.skyMat);
    this.scene.add(skyDome);

    // Balanced 3-point studio lighting rig
    this.hemiLight = new THREE.HemisphereLight(initialTheme.hemiSky, initialTheme.hemiGround, 0.75);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(initialTheme.keyColor, 2.25);
    this.keyLight.position.set(4.5, 7.2, 5.5);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    const d = 5.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(initialTheme.rimColor, 1.75);
    this.rimLight.position.set(-4.2, 4.4, -5.0);
    this.scene.add(this.rimLight);

    this.stagePointLight = new THREE.PointLight(initialTheme.accent, 2.2, 11, 2);
    this.stagePointLight.position.set(0, 1.8, 2.2);
    this.scene.add(this.stagePointLight);

    // Stepped circular studio dais floor
    const daisGroup = new THREE.Group();
    this.scene.add(daisGroup);

    const floorPlane = new THREE.Mesh(
      new THREE.CircleGeometry(30, 64),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color("#0b0a18"),
        roughness: 0.88,
        metalness: 0.15,
      })
    );
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.position.y = -0.26;
    floorPlane.receiveShadow = true;
    daisGroup.add(floorPlane);

    const daisProfile = [
      new THREE.Vector2(0.0, -0.25),
      new THREE.Vector2(3.6, -0.25),
      new THREE.Vector2(3.45, -0.11),
      new THREE.Vector2(2.72, -0.1),
      new THREE.Vector2(2.6, 0.0),
      new THREE.Vector2(0.0, 0.0),
    ];
    const daisMesh = new THREE.Mesh(
      new THREE.LatheGeometry(daisProfile, 72),
      new THREE.MeshStandardMaterial({
        map: this.textures.daisAlbedo,
        roughnessMap: this.textures.daisRoughness,
        roughness: 0.6,
        metalness: 0.55,
      })
    );
    daisMesh.receiveShadow = true;
    daisGroup.add(daisMesh);

    // Thin accent ring around top plinth edge (offset to prevent z-fighting)
    this.daisRingMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialTheme.accent),
      emissive: new THREE.Color(initialTheme.accent),
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.2,
    });
    const daisRing = new THREE.Mesh(new THREE.TorusGeometry(2.61, 0.018, 10, 96), this.daisRingMat);
    daisRing.rotation.x = Math.PI / 2;
    daisRing.position.y = 0.004;
    daisGroup.add(daisRing);

    // Contact shadow grounding plane
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.008;
    daisGroup.add(contactShadow);

    // 64-bar radial InstancedMesh audio spectrum ring
    const barGeo = new THREE.BoxGeometry(0.075, 1, 0.14);
    barGeo.translate(0, 0.5, 0);
    const barMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#ffffff"),
      roughness: 0.25,
      metalness: 0.35,
      emissive: new THREE.Color(initialTheme.accent),
      emissiveIntensity: 0.55,
    });
    this.spectrumMesh = new THREE.InstancedMesh(barGeo, barMat, SPECTRUM_BAR_COUNT);
    this.spectrumMesh.frustumCulled = false;
    this.scene.add(this.spectrumMesh);
    this.updateSpectrumRing(this.lastMetrics, 0, 0.016);
    this.spectrumMesh.computeBoundingSphere();

    // Ambient floating dust particles
    const pPositions = new Float32Array(PARTICLE_COUNT * 3);
    this.particleSpeeds = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const r = 1.6 + Math.random() * 7.2;
      const theta = Math.random() * Math.PI * 2;
      pPositions[i * 3] = Math.cos(theta) * r;
      pPositions[i * 3 + 1] = 0.3 + Math.random() * 5.2;
      pPositions[i * 3 + 2] = Math.sin(theta) * r;
      this.particleSpeeds[i] = 0.12 + Math.random() * 0.35;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    this.particleMat = new THREE.PointsMaterial({
      color: new THREE.Color(initialTheme.accent),
      size: 0.085,
      map: this.textures.particleSprite,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.particles = new THREE.Points(pGeo, this.particleMat);
    this.scene.add(this.particles);

    // Mount initial character rig
    this.activeRig = createCharacterRig(this.activeCharacterId, this.textures, this.isSoftwareGl);
    this.activeRig.applyTheme(initialTheme, this.activeAccentOverride);
    this.scene.add(this.activeRig.group);

    // Pre-warm shaders on real GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Observe container resize
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Start render loop
    this.tick();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.callbacks.onContextLost?.();
  };

  private handleContextRestored = () => {
    this.callbacks.onContextRestored?.();
    this.tick();
  };

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  }

  public getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public renderSnapshot(): void {
    this.renderer.render(this.scene, this.camera);
  }

  public setCharacter(id: CharacterId): void {
    if (this.activeCharacterId === id) return;
    this.scene.remove(this.activeRig.group);
    this.activeRig.dispose();
    this.activeCharacterId = id;
    this.activeRig = createCharacterRig(id, this.textures, this.isSoftwareGl);
    this.activeRig.applyTheme(STAGE_THEMES[this.activeThemeId], this.activeAccentOverride);
    this.scene.add(this.activeRig.group);
  }

  public setTheme(themeId: StageThemeId, accentOverride?: string): void {
    this.activeThemeId = themeId;
    this.activeAccentOverride = accentOverride;
    const theme = STAGE_THEMES[themeId];
    const accentHex = accentOverride || theme.accent;

    this.scene.background = new THREE.Color(theme.bgBottom);
    this.fog.color.set(theme.fogColor);
    this.skyMat.uniforms.uTop.value.set(theme.bgTop);
    this.skyMat.uniforms.uBottom.value.set(theme.bgBottom);
    this.skyMat.uniforms.uGlow.value.set(theme.secondary);

    this.hemiLight.color.set(theme.hemiSky);
    this.hemiLight.groundColor.set(theme.hemiGround);
    this.keyLight.color.set(theme.keyColor);
    this.rimLight.color.set(accentHex);
    this.stagePointLight.color.set(accentHex);

    this.daisRingMat.color.set(accentHex);
    this.daisRingMat.emissive.set(accentHex);
    (this.spectrumMesh.material as THREE.MeshStandardMaterial).emissive.set(accentHex);
    this.particleMat.color.set(accentHex);

    this.activeRig.applyTheme(theme, accentOverride);
  }

  public setCameraPreset(preset: CameraPresetId): void {
    this.activeCameraPreset = preset;
    this.orbitAutoActive = preset === "orbit";
    this.transitionActive = true;
  }

  public setEnergyScale(energy: number): void {
    this.energyScale = THREE.MathUtils.clamp(energy, 0.25, 1.25);
  }

  private updateSpectrumRing(metrics: AudioMetrics, elapsed: number, delta: number) {
    const dt = Math.min(delta, 0.05);
    const theme = STAGE_THEMES[this.activeThemeId];
    _baseColor.set(this.activeAccentOverride || theme.accent);
    _secColor.set(theme.secondary);

    const radius = 2.98;
    for (let i = 0; i < SPECTRUM_BAR_COUNT; i++) {
      const mirrorIdx = i < SPECTRUM_BAR_COUNT / 2 ? i : SPECTRUM_BAR_COUNT - 1 - i;
      const binIdx = Math.min(metrics.bins.length - 1, Math.floor((mirrorIdx / (SPECTRUM_BAR_COUNT / 2)) * 42));
      const rawVal = metrics.active
        ? metrics.bins[binIdx] * this.energyScale
        : 0.08 + Math.sin(elapsed * 1.9 + i * 0.28) * 0.045;

      const targetH = 0.08 + rawVal * 1.38;
      this.spectrumHeights[i] = THREE.MathUtils.damp(this.spectrumHeights[i], targetH, 16, dt);

      const angle = (i / SPECTRUM_BAR_COUNT) * Math.PI * 2;
      _dummy.position.set(Math.cos(angle) * radius, -0.09, Math.sin(angle) * radius);
      _dummy.rotation.set(0, -angle + Math.PI / 2, 0);
      _dummy.scale.set(1, Math.max(0.06, this.spectrumHeights[i]), 1);
      _dummy.updateMatrix();
      this.spectrumMesh.setMatrixAt(i, _dummy.matrix);

      const mixAmt = THREE.MathUtils.clamp(this.spectrumHeights[i] / 1.15, 0, 1);
      _barColor.copy(_secColor).lerp(_baseColor, 0.35 + mixAmt * 0.65);
      this.spectrumMesh.setColorAt(i, _barColor);
    }

    this.spectrumMesh.instanceMatrix.needsUpdate = true;
    if (this.spectrumMesh.instanceColor) {
      this.spectrumMesh.instanceColor.needsUpdate = true;
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== "function") {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const delta = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    const metrics = this.callbacks.getMetrics();
    this.lastMetrics = metrics;

    // Smooth camera preset interpolation
    if (this.orbitAutoActive) {
      const orbitAngle = elapsed * 0.24;
      _targetPos.set(Math.sin(orbitAngle) * 6.3, 2.35 + Math.sin(elapsed * 0.4) * 0.25, Math.cos(orbitAngle) * 6.3);
      _targetLook.set(0, 1.55, 0);
      this.camera.position.lerp(_targetPos, 1 - Math.exp(-3.5 * delta));
      this.controls.target.lerp(_targetLook, 1 - Math.exp(-4.0 * delta));
    } else if (this.transitionActive) {
      const preset = CAMERA_PRESETS[this.activeCameraPreset];
      _targetPos.set(...preset.pos);
      _targetLook.set(...preset.target);
      const t = 1 - Math.exp(-5.0 * delta);
      this.camera.position.lerp(_targetPos, t);
      this.controls.target.lerp(_targetLook, t);
      if (
        this.camera.position.distanceToSquared(_targetPos) < 0.002 &&
        this.controls.target.distanceToSquared(_targetLook) < 0.002
      ) {
        this.transitionActive = false;
      }
    }

    this.controls.update();

    // Animate character, spectrum ring, particles & reactive stage glow
    this.activeRig.update(metrics, elapsed, delta, this.energyScale);
    this.updateSpectrumRing(metrics, elapsed, delta);

    this.stagePointLight.intensity = 1.9 + metrics.rms * 2.8 * this.energyScale;
    this.daisRingMat.emissiveIntensity = 1.15 + metrics.bass * 1.9 * this.energyScale;

    const posAttr = this.particles.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const yIdx = i * 3 + 1;
      arr[yIdx] += delta * (this.particleSpeeds[i] + metrics.rms * 0.9);
      if (arr[yIdx] > 5.8) {
        arr[yIdx] = 0.2;
      }
    }
    posAttr.needsUpdate = true;
    this.particles.rotation.y = elapsed * 0.035;

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLost);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.handleContextRestored);
    this.controls.dispose();
    this.activeRig.dispose();
    this.textures.dispose();
    this.skyMat.dispose();
    this.daisRingMat.dispose();
    this.spectrumMesh.geometry.dispose();
    (this.spectrumMesh.material as THREE.Material).dispose();
    this.particles.geometry.dispose();
    this.particleMat.dispose();
    this.renderer.dispose();
  }
}
