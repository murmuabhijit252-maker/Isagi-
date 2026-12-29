import * as THREE from "three";
import type { AudioMetrics, CharacterId, StageThemeSpec } from "../types/studio";
import type { ProceduralTextureSet } from "./textures";

export interface CharacterRig {
  id: CharacterId;
  group: THREE.Group;
  update: (metrics: AudioMetrics, elapsed: number, delta: number, energyScale: number) => void;
  applyTheme: (theme: StageThemeSpec, accentOverride?: string) => void;
  dispose: () => void;
}

function disposeGroup(group: THREE.Group) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry) geometries.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => materials.add(m));
      } else if (obj.material) {
        materials.add(obj.material);
      }
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

/**
 * Character 1: Aurelia — Sculpted Android Host
 * Multi-part ceramic shell, obsidian curved visor, blinking eye bars,
 * 9-band articulated lip-sync voice bar array, beveled collar/shoulders,
 * dual ear transducers, and floating acoustic halo.
 */
function buildAurelia(isSoftwareGl: boolean): CharacterRig {
  const group = new THREE.Group();
  group.name = "AureliaRig";

  const ceramicMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#dde2f0"),
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.22,
  });

  const slateMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#1d2038"),
    roughness: 0.58,
    metalness: 0.45,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#8b96b0"),
    roughness: 0.24,
    metalness: 0.92,
  });

  const visorMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#070812"),
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
  });

  const accentEmissiveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#22d3ee"),
    emissive: new THREE.Color("#22d3ee"),
    emissiveIntensity: 1.65,
    roughness: 0.2,
    metalness: 0.1,
  });

  const secondaryEmissiveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#7c3aed"),
    emissive: new THREE.Color("#7c3aed"),
    emissiveIntensity: 0.9,
    roughness: 0.3,
    metalness: 0.2,
  });

  // Base pedestal collar (grounded at y = 0)
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.14, 48), slateMat);
  basePlate.position.y = 0.07;
  basePlate.receiveShadow = true;
  basePlate.castShadow = !isSoftwareGl;
  group.add(basePlate);

  const baseTrim = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.025, 12, 64), titaniumMat);
  baseTrim.rotation.x = Math.PI / 2;
  baseTrim.position.y = 0.13;
  group.add(baseTrim);

  // Torso / Shoulders bust assembly
  const bustGroup = new THREE.Group();
  bustGroup.position.y = 0.14;
  group.add(bustGroup);

  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.68, 0.0),
    new THREE.Vector2(0.76, 0.18),
    new THREE.Vector2(0.84, 0.62),
    new THREE.Vector2(0.98, 0.92),
    new THREE.Vector2(0.72, 1.06),
    new THREE.Vector2(0.32, 1.16),
    new THREE.Vector2(0.0, 1.16),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 40), slateMat);
  torso.scale.set(1.18, 1.0, 0.72);
  torso.castShadow = !isSoftwareGl;
  torso.receiveShadow = true;
  bustGroup.add(torso);

  // Ceramic shoulder armor shells
  const shoulderGeo = new THREE.SphereGeometry(0.46, 28, 22);
  const leftShoulder = new THREE.Mesh(shoulderGeo, ceramicMat);
  leftShoulder.scale.set(1.0, 0.62, 0.78);
  leftShoulder.position.set(-0.88, 0.88, 0.0);
  leftShoulder.rotation.z = 0.28;
  leftShoulder.castShadow = !isSoftwareGl;
  bustGroup.add(leftShoulder);

  const rightShoulder = new THREE.Mesh(shoulderGeo, ceramicMat);
  rightShoulder.scale.set(1.0, 0.62, 0.78);
  rightShoulder.position.set(0.88, 0.88, 0.0);
  rightShoulder.rotation.z = -0.28;
  rightShoulder.castShadow = !isSoftwareGl;
  bustGroup.add(rightShoulder);

  // Sculpted chest plate with subtle acoustic chevron core
  const chestPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.42, 0.56, 24, 1, false, -0.75, 1.5),
    ceramicMat
  );
  chestPlate.position.set(0, 0.62, 0.2);
  chestPlate.scale.set(1.05, 1.0, 0.85);
  bustGroup.add(chestPlate);

  const sternumCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), accentEmissiveMat);
  sternumCore.scale.set(0.8, 1.35, 0.35);
  sternumCore.position.set(0, 0.66, 0.69);
  bustGroup.add(sternumCore);

  // Neck piston & hydraulic rings
  const neckCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 32), titaniumMat);
  neckCollar.position.set(0, 1.18, 0);
  bustGroup.add(neckCollar);

  const neckCore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.42, 24), slateMat);
  neckCore.position.set(0, 1.34, 0);
  bustGroup.add(neckCore);

  const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.02, 10, 32), accentEmissiveMat);
  neckRing.rotation.x = Math.PI / 2;
  neckRing.position.set(0, 1.34, 0);
  bustGroup.add(neckRing);

  // Head pivot
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.98, 0.02);
  bustGroup.add(headGroup);

  // Outer sculpted cranial shell
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.62, 42, 36), ceramicMat);
  cranium.scale.set(0.92, 1.12, 0.98);
  cranium.castShadow = !isSoftwareGl;
  cranium.receiveShadow = true;
  headGroup.add(cranium);

  // Chin / jaw bezel (subtly drops on speech)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.34, 0.12);
  headGroup.add(jawGroup);

  const jawMesh = new THREE.Mesh(new THREE.SphereGeometry(0.38, 28, 20), ceramicMat);
  jawMesh.scale.set(0.95, 0.56, 0.92);
  jawMesh.position.set(0, -0.1, 0.05);
  jawGroup.add(jawMesh);

  // Curved obsidian face visor
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.585, 38, 32, -1.08, 2.16, 0.45, 2.05), visorMat);
  visor.scale.set(0.9, 1.07, 0.98);
  visor.position.set(0, -0.02, 0.05);
  headGroup.add(visor);

  // Expressive luminous eyes
  const eyeGeo = new THREE.CapsuleGeometry(0.058, 0.14, 10, 16);
  const leftEye = new THREE.Mesh(eyeGeo, accentEmissiveMat);
  leftEye.position.set(-0.21, 0.1, 0.56);
  leftEye.rotation.z = Math.PI / 2;
  leftEye.rotation.y = -0.32;
  headGroup.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, accentEmissiveMat);
  rightEye.position.set(0.21, 0.1, 0.56);
  rightEye.rotation.z = Math.PI / 2;
  rightEye.rotation.y = 0.32;
  headGroup.add(rightEye);

  // 9-bar articulated voice equalizer mouth array
  const mouthBars: THREE.Mesh[] = [];
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.22, 0.545);
  headGroup.add(mouthGroup);

  const barCount = 9;
  const barGeo = new THREE.BoxGeometry(0.032, 0.045, 0.028);
  for (let i = 0; i < barCount; i++) {
    const t = (i / (barCount - 1)) * 2 - 1;
    const bar = new THREE.Mesh(barGeo, accentEmissiveMat);
    bar.position.set(t * 0.22, 0, -Math.abs(t) * Math.abs(t) * 0.045);
    bar.rotation.y = t * 0.34;
    mouthGroup.add(bar);
    mouthBars.push(bar);
  }

  // Side acoustic ear transducer cups
  const earGroupGeo = new THREE.CylinderGeometry(0.23, 0.2, 0.12, 32);
  const earRingGeo = new THREE.TorusGeometry(0.18, 0.018, 10, 32);

  const leftEar = new THREE.Mesh(earGroupGeo, titaniumMat);
  leftEar.rotation.z = Math.PI / 2;
  leftEar.position.set(-0.57, 0.0, -0.02);
  headGroup.add(leftEar);

  const leftEarGlow = new THREE.Mesh(earRingGeo, secondaryEmissiveMat);
  leftEarGlow.rotation.y = Math.PI / 2;
  leftEarGlow.position.set(-0.635, 0.0, -0.02);
  headGroup.add(leftEarGlow);

  const rightEar = new THREE.Mesh(earGroupGeo, titaniumMat);
  rightEar.rotation.z = Math.PI / 2;
  rightEar.position.set(0.57, 0.0, -0.02);
  headGroup.add(rightEar);

  const rightEarGlow = new THREE.Mesh(earRingGeo, secondaryEmissiveMat);
  rightEarGlow.rotation.y = Math.PI / 2;
  rightEarGlow.position.set(0.635, 0.0, -0.02);
  headGroup.add(rightEarGlow);

  // Floating precision acoustic halo behind head
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 2.08, -0.52);
  bustGroup.add(haloGroup);

  const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.02, 12, 72), titaniumMat);
  haloGroup.add(outerHalo);

  const innerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.012, 10, 72), accentEmissiveMat);
  haloGroup.add(innerHalo);

  // State variables for smooth damping & natural blinking
  let blinkTimer = 2.8;
  let blinkPhase = 0;
  let smoothRms = 0;
  let smoothBass = 0;
  let smoothMid = 0;
  let smoothTreble = 0;

  return {
    id: "aurelia",
    group,
    update: (metrics, elapsed, delta, energyScale) => {
      const e = Math.min(1.4, Math.max(0.3, energyScale));
      const dt = Math.min(delta, 0.05);

      smoothRms = THREE.MathUtils.damp(smoothRms, metrics.rms * e, 14, dt);
      smoothBass = THREE.MathUtils.damp(smoothBass, metrics.bass * e, 12, dt);
      smoothMid = THREE.MathUtils.damp(smoothMid, metrics.mid * e, 16, dt);
      smoothTreble = THREE.MathUtils.damp(smoothTreble, metrics.treble * e, 18, dt);

      // Gentle breathing float on torso
      bustGroup.position.y = 0.14 + Math.sin(elapsed * 1.4) * 0.028 + smoothBass * 0.04;

      // Expressive head nod/sway when speaking
      const speakWeight = THREE.MathUtils.clamp(smoothRms * 2.2, 0, 1);
      headGroup.rotation.x = Math.sin(elapsed * 1.1) * 0.04 + smoothMid * 0.16 * Math.sin(elapsed * 7.5);
      headGroup.rotation.y = Math.sin(elapsed * 0.65) * 0.08 + speakWeight * Math.sin(elapsed * 2.2) * 0.07;
      headGroup.rotation.z = Math.cos(elapsed * 0.85) * 0.03 + smoothTreble * 0.05 * Math.sin(elapsed * 5.2);

      // Subtle jaw drop synced to speech amplitude
      jawGroup.position.y = -0.34 - smoothRms * 0.085;

      // Periodic natural eye blink
      blinkTimer -= dt;
      if (blinkTimer <= 0 && blinkPhase === 0) {
        blinkPhase = 0.16;
        blinkTimer = 2.6 + (Math.sin(elapsed * 1.7) * 0.5 + 0.5) * 2.8;
      }
      let eyeScaleY = 1.0 + smoothRms * 0.25;
      if (blinkPhase > 0) {
        blinkPhase = Math.max(0, blinkPhase - dt);
        const blinkCurve = Math.sin((blinkPhase / 0.16) * Math.PI);
        eyeScaleY = Math.max(0.12, 1 - blinkCurve * 0.92);
      }
      leftEye.scale.set(eyeScaleY, 1, 1);
      rightEye.scale.set(eyeScaleY, 1, 1);

      // Articulated 9-bar lip-sync equalizer
      for (let i = 0; i < barCount; i++) {
        const binIdx = Math.min(metrics.bins.length - 1, Math.floor((Math.abs(i - 4) / 4) * 18) + 2);
        const binVal = metrics.active ? metrics.bins[binIdx] * e : 0;
        const centerWeight = 1 - Math.abs(i - 4) * 0.15;
        const idleWave = 0.55 + Math.sin(elapsed * 2.8 + i * 0.55) * 0.22;
        const targetH = metrics.active
          ? 0.45 + (binVal * 4.4 + smoothRms * 2.6) * centerWeight
          : idleWave;
        mouthBars[i].scale.y = THREE.MathUtils.damp(mouthBars[i].scale.y, targetH, 22, dt);
      }

      // Emissive intensity & halo reactivity
      accentEmissiveMat.emissiveIntensity = 1.35 + smoothRms * 2.2;
      secondaryEmissiveMat.emissiveIntensity = 0.7 + smoothBass * 1.6;
      sternumCore.scale.setScalar(0.95 + smoothBass * 0.45);
      sternumCore.rotation.y = elapsed * 0.8;

      haloGroup.rotation.z = elapsed * 0.22 + smoothBass * 0.35;
      innerHalo.scale.setScalar(1.0 + smoothBass * 0.1 + Math.sin(elapsed * 1.5) * 0.012);
    },
    applyTheme: (theme, accentOverride) => {
      const accent = accentOverride || theme.accent;
      accentEmissiveMat.color.set(accent);
      accentEmissiveMat.emissive.set(accent);
      secondaryEmissiveMat.color.set(theme.secondary);
      secondaryEmissiveMat.emissive.set(theme.secondary);
      titaniumMat.color.set(theme.metalTint);
    },
    dispose: () => disposeGroup(group),
  };
}

/**
 * Character 2: Sonora — Broadcast Condenser Mic Bot
 * Lathe-turned brushed titanium chassis, brass/titanium gimbal yoke,
 * perforated wire-mesh grille capsule, luminous pulsing diaphragm core,
 * twin lens eyes, and curved VU frequency halo.
 */
function buildSonora(textures: ProceduralTextureSet, isSoftwareGl: boolean): CharacterRig {
  const group = new THREE.Group();
  group.name = "SonoraRig";

  const brushedBodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#2b3048"),
    roughness: 0.32,
    metalness: 0.86,
    clearcoat: 0.3,
  });

  const brassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#c8a873"),
    roughness: 0.22,
    metalness: 0.94,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#dce3f0"),
    roughness: 0.18,
    metalness: 0.96,
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#cfd6e4"),
    map: textures.micGrilleMap,
    bumpMap: textures.micGrilleBump,
    bumpScale: 0.035,
    roughness: 0.4,
    metalness: 0.85,
  });

  const coreGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#22d3ee"),
    emissive: new THREE.Color("#22d3ee"),
    emissiveIntensity: 1.75,
    roughness: 0.15,
    metalness: 0.1,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#111222"),
    roughness: 0.65,
    metalness: 0.35,
  });

  // Grounded weighted studio desk base (bottom at y = 0)
  const baseProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.95, 0.0),
    new THREE.Vector2(0.92, 0.12),
    new THREE.Vector2(0.68, 0.22),
    new THREE.Vector2(0.28, 0.28),
    new THREE.Vector2(0.22, 0.92),
    new THREE.Vector2(0.0, 0.92),
  ];
  const standBase = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 48), brushedBodyMat);
  standBase.castShadow = !isSoftwareGl;
  standBase.receiveShadow = true;
  group.add(standBase);

  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.024, 12, 64), brassMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.08;
  group.add(baseRing);

  // Gimbal yoke bracket
  const yokeGroup = new THREE.Group();
  yokeGroup.position.y = 0.96;
  group.add(yokeGroup);

  const yokeArch = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.055, 16, 48, Math.PI), chromeMat);
  yokeArch.rotation.z = Math.PI;
  yokeArch.position.y = 0.88;
  yokeArch.castShadow = !isSoftwareGl;
  yokeGroup.add(yokeArch);

  const sideKnobGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.14, 24);
  const leftKnob = new THREE.Mesh(sideKnobGeo, brassMat);
  leftKnob.rotation.z = Math.PI / 2;
  leftKnob.position.set(-0.92, 0.88, 0);
  yokeGroup.add(leftKnob);

  const rightKnob = new THREE.Mesh(sideKnobGeo, brassMat);
  rightKnob.rotation.z = Math.PI / 2;
  rightKnob.position.set(0.92, 0.88, 0);
  yokeGroup.add(rightKnob);

  // Microphone capsule pivot inside yoke
  const micHead = new THREE.Group();
  micHead.position.y = 0.88;
  yokeGroup.add(micHead);

  // Lower cylindrical mic chassis
  const lowerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.52, 0.98, 40), brushedBodyMat);
  lowerBody.position.y = -0.3;
  lowerBody.castShadow = !isSoftwareGl;
  micHead.add(lowerBody);

  // Center collar band
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.61, 0.61, 0.13, 40), brassMat);
  collar.position.y = 0.22;
  micHead.add(collar);

  // Perforated upper mesh dome grille
  const grilleDome = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.55, 0.58, 16, 36),
    grilleMat
  );
  grilleDome.position.y = 0.56;
  grilleDome.castShadow = !isSoftwareGl;
  micHead.add(grilleDome);

  // Luminous diaphragm rings wrapping the acoustic chamber
  const vuRings: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.585, 0.018, 10, 48), coreGlowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.34 + i * 0.22;
    micHead.add(ring);
    vuRings.push(ring);
  }

  // Front expressive twin optical lenses mounted on lower chassis
  const eyeBezelGeo = new THREE.CylinderGeometry(0.145, 0.155, 0.08, 28);
  const eyeLensGeo = new THREE.SphereGeometry(0.095, 22, 18);

  const leftBezel = new THREE.Mesh(eyeBezelGeo, darkTrimMat);
  leftBezel.rotation.x = Math.PI / 2;
  leftBezel.position.set(-0.2, -0.22, 0.53);
  micHead.add(leftBezel);

  const leftIris = new THREE.Mesh(eyeLensGeo, coreGlowMat);
  leftIris.scale.set(1, 1, 0.45);
  leftIris.position.set(-0.2, -0.22, 0.57);
  micHead.add(leftIris);

  const rightBezel = new THREE.Mesh(eyeBezelGeo, darkTrimMat);
  rightBezel.rotation.x = Math.PI / 2;
  rightBezel.position.set(0.2, -0.22, 0.53);
  micHead.add(rightBezel);

  const rightIris = new THREE.Mesh(eyeLensGeo, coreGlowMat);
  rightIris.scale.set(1, 1, 0.45);
  rightIris.position.set(0.2, -0.22, 0.57);
  micHead.add(rightIris);

  // Vertical voice meter bar on front belly
  const meterBars: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.055, 0.04), coreGlowMat);
    bar.position.set((i - 3) * 0.075, -0.5, 0.535);
    micHead.add(bar);
    meterBars.push(bar);
  }

  // Floating acoustic shock halo
  const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.016, 10, 64), coreGlowMat);
  orbitRing.rotation.x = Math.PI / 2;
  orbitRing.position.y = 0.52;
  micHead.add(orbitRing);

  let smoothRms = 0;
  let smoothBass = 0;

  return {
    id: "sonora",
    group,
    update: (metrics, elapsed, delta, energyScale) => {
      const dt = Math.min(delta, 0.05);
      const e = Math.min(1.4, Math.max(0.3, energyScale));

      smoothRms = THREE.MathUtils.damp(smoothRms, metrics.rms * e, 14, dt);
      smoothBass = THREE.MathUtils.damp(smoothBass, metrics.bass * e, 12, dt);

      micHead.rotation.x = Math.sin(elapsed * 1.2) * 0.06 - smoothBass * 0.14;
      yokeGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.12 + smoothRms * 0.1 * Math.sin(elapsed * 3.1);
      micHead.scale.setScalar(1 + smoothBass * 0.045);

      const pulse = 1 + smoothRms * 0.28;
      leftIris.scale.set(pulse, pulse, 0.45);
      rightIris.scale.set(pulse, pulse, 0.45);

      for (let i = 0; i < vuRings.length; i++) {
        const b = metrics.active ? metrics.bins[i * 5 + 2] * e : 0.12 + Math.sin(elapsed * 2 + i) * 0.05;
        vuRings[i].scale.setScalar(1 + b * 0.08);
      }

      for (let i = 0; i < meterBars.length; i++) {
        const b = metrics.active ? metrics.bins[i * 3 + 1] * e : 0.15 + Math.sin(elapsed * 3 + i * 0.7) * 0.08;
        meterBars[i].scale.y = THREE.MathUtils.damp(meterBars[i].scale.y, 0.45 + b * 3.6, 20, dt);
      }

      orbitRing.scale.setScalar(1 + smoothBass * 0.18 + Math.sin(elapsed * 1.8) * 0.02);
      orbitRing.rotation.z = elapsed * 0.4;
      coreGlowMat.emissiveIntensity = 1.3 + smoothRms * 2.5;
    },
    applyTheme: (theme, accentOverride) => {
      const accent = accentOverride || theme.accent;
      coreGlowMat.color.set(accent);
      coreGlowMat.emissive.set(accent);
      chromeMat.color.set(theme.metalTint);
    },
    dispose: () => disposeGroup(group),
  };
}

/**
 * Character 3: Monolith — Architectural Kinetic Totem
 * 12 rising beveled obsidian & brushed-titanium acoustic fins spiraling
 * around a suspended crystalline resonance core.
 */
function buildMonolith(isSoftwareGl: boolean): CharacterRig {
  const group = new THREE.Group();
  group.name = "MonolithRig";

  const obsidianMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#141529"),
    roughness: 0.24,
    metalness: 0.68,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
  });

  const trimMetalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#a8b4cb"),
    roughness: 0.22,
    metalness: 0.94,
  });

  const coreMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#22d3ee"),
    emissive: new THREE.Color("#22d3ee"),
    emissiveIntensity: 1.5,
    roughness: 0.12,
    metalness: 0.2,
    clearcoat: 1.0,
  });

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#7c3aed"),
    emissive: new THREE.Color("#7c3aed"),
    emissiveIntensity: 0.8,
    roughness: 0.3,
    metalness: 0.3,
  });

  // Grounded plinth socket (bottom y = 0)
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.2, 12), obsidianMat);
  plinth.position.y = 0.1;
  plinth.receiveShadow = true;
  plinth.castShadow = !isSoftwareGl;
  group.add(plinth);

  const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.022, 10, 48), trimMetalMat);
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = 0.2;
  group.add(plinthRing);

  // Spiral assembly of 12 beveled acoustic fins
  const finGroup = new THREE.Group();
  finGroup.position.y = 0.22;
  group.add(finGroup);

  const finShape = new THREE.Shape();
  finShape.moveTo(-0.34, -0.05);
  finShape.lineTo(0.34, -0.05);
  finShape.lineTo(0.24, 0.08);
  finShape.lineTo(-0.24, 0.08);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 1.15,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  finGeo.center();

  const fins: Array<{ pivot: THREE.Group; baseY: number; angle: number; idx: number }> = [];
  const finCount = 12;

  for (let i = 0; i < finCount; i++) {
    const ratio = i / (finCount - 1);
    const angle = ratio * Math.PI * 1.9;
    const radius = 0.56 + Math.sin(ratio * Math.PI) * 0.26;
    const baseY = 0.35 + ratio * 2.5;

    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    pivot.rotation.y = -angle + Math.PI / 2;

    const mesh = new THREE.Mesh(finGeo, obsidianMat);
    mesh.scale.set(1 - ratio * 0.22, 1.0, 0.65 + Math.sin(ratio * Math.PI) * 0.35);
    mesh.castShadow = !isSoftwareGl;
    pivot.add(mesh);

    const edgeBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.46 * (1 - ratio * 0.2), 0.025, 0.04),
      i % 2 === 0 ? coreMat : secondaryMat
    );
    edgeBar.position.set(0, 0.02, 0.48);
    pivot.add(edgeBar);

    finGroup.add(pivot);
    fins.push({ pivot, baseY, angle, idx: i });
  }

  // Central levitating faceted resonance core
  const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), coreMat);
  coreCrystal.scale.set(0.82, 1.85, 0.82);
  coreCrystal.position.y = 1.65;
  finGroup.add(coreCrystal);

  const spineRod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.0, 16), trimMetalMat);
  spineRod.position.y = 1.5;
  finGroup.add(spineRod);

  const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.024, 12, 64), trimMetalMat);
  crownHalo.rotation.x = Math.PI / 2;
  crownHalo.position.y = 3.22;
  finGroup.add(crownHalo);

  let smoothBass = 0;
  let smoothRms = 0;

  return {
    id: "monolith",
    group,
    update: (metrics, elapsed, delta, energyScale) => {
      const dt = Math.min(delta, 0.05);
      const e = Math.min(1.4, Math.max(0.3, energyScale));

      smoothBass = THREE.MathUtils.damp(smoothBass, metrics.bass * e, 11, dt);
      smoothRms = THREE.MathUtils.damp(smoothRms, metrics.rms * e, 14, dt);

      finGroup.rotation.y = elapsed * 0.28 + smoothBass * 0.35;

      for (const item of fins) {
        const binIdx = Math.min(metrics.bins.length - 1, item.idx * 3 + 2);
        const level = metrics.active ? metrics.bins[binIdx] * e : 0.14 + Math.sin(elapsed * 1.8 + item.idx * 0.5) * 0.08;
        const rExpand = 0.56 + Math.sin((item.idx / (finCount - 1)) * Math.PI) * 0.26 + level * 0.34;
        item.pivot.position.x = THREE.MathUtils.damp(
          item.pivot.position.x,
          Math.cos(item.angle) * rExpand,
          14,
          dt
        );
        item.pivot.position.z = THREE.MathUtils.damp(
          item.pivot.position.z,
          Math.sin(item.angle) * rExpand,
          14,
          dt
        );
        item.pivot.rotation.x = THREE.MathUtils.damp(item.pivot.rotation.x, level * 0.42, 16, dt);
      }

      coreCrystal.position.y = 1.65 + Math.sin(elapsed * 1.6) * 0.08 + smoothBass * 0.12;
      coreCrystal.rotation.y = -elapsed * 0.9;
      coreCrystal.scale.set(
        0.82 + smoothRms * 0.28,
        1.85 + smoothBass * 0.42,
        0.82 + smoothRms * 0.28
      );
      coreMat.emissiveIntensity = 1.2 + smoothRms * 2.4;

      crownHalo.position.y = 3.22 + smoothBass * 0.16;
      crownHalo.rotation.x = Math.PI / 2 + Math.sin(elapsed * 0.9) * 0.08;
    },
    applyTheme: (theme, accentOverride) => {
      const accent = accentOverride || theme.accent;
      coreMat.color.set(accent);
      coreMat.emissive.set(accent);
      secondaryMat.color.set(theme.secondary);
      secondaryMat.emissive.set(theme.secondary);
      trimMetalMat.color.set(theme.metalTint);
    },
    dispose: () => disposeGroup(group),
  };
}

/**
 * Character 4: Kinetix — Precision Acoustic Gyroscope Core
 * Multi-axis brushed-copper & anodized-slate gimbal rings orbiting an
 * iridescent harmonic sphere whose vertices displace live to voice audio.
 */
function buildKinetix(isSoftwareGl: boolean): CharacterRig {
  const group = new THREE.Group();
  group.name = "KinetixRig";

  const copperMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#c88b68"),
    roughness: 0.24,
    metalness: 0.94,
    clearcoat: 0.4,
  });

  const slateMetalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#252a42"),
    roughness: 0.36,
    metalness: 0.85,
  });

  const coreMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#22d3ee"),
    emissive: new THREE.Color("#164e63"),
    emissiveIntensity: 1.0,
    roughness: 0.12,
    metalness: 0.35,
    iridescence: 1.0,
    iridescenceIOR: 1.4,
    clearcoat: 1.0,
    flatShading: false,
  });

  const nodeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#22d3ee"),
    emissive: new THREE.Color("#22d3ee"),
    emissiveIntensity: 1.7,
    roughness: 0.2,
    metalness: 0.2,
  });

  // Grounded magnetic cradle base (bottom y = 0)
  const cradleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.08, 0.22, 48), slateMetalMat);
  cradleBase.position.y = 0.11;
  cradleBase.receiveShadow = true;
  cradleBase.castShadow = !isSoftwareGl;
  group.add(cradleBase);

  const cradleGlow = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.02, 10, 64), nodeMat);
  cradleGlow.rotation.x = Math.PI / 2;
  cradleGlow.position.y = 0.22;
  group.add(cradleGlow);

  // Floating gyroscope assembly
  const gyroRoot = new THREE.Group();
  gyroRoot.position.y = 1.92;
  group.add(gyroRoot);

  // Outer copper gimbal ring + 6 radial transducer pods
  const outerRing = new THREE.Group();
  gyroRoot.add(outerRing);

  const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.052, 16, 72), copperMat);
  outerTorus.castShadow = !isSoftwareGl;
  outerRing.add(outerTorus);

  const podGeo = new THREE.BoxGeometry(0.12, 0.12, 0.24);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pod = new THREE.Mesh(podGeo, slateMetalMat);
    pod.position.set(Math.cos(a) * 1.26, Math.sin(a) * 1.26, 0);
    pod.rotation.z = a;
    outerRing.add(pod);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), nodeMat);
    tip.position.set(Math.cos(a) * 1.26, Math.sin(a) * 1.26, 0.13);
    outerRing.add(tip);
  }

  // Mid anodized-slate gimbal ring
  const midRing = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.042, 14, 64), slateMetalMat);
  midRing.rotation.x = Math.PI / 3;
  gyroRoot.add(midRing);

  // Inner accent emitter ring
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.79, 0.022, 12, 64), nodeMat);
  innerRing.rotation.y = Math.PI / 2;
  gyroRoot.add(innerRing);

  // Central voice-reactive harmonic icosahedron sphere
  const sphereGeo = new THREE.IcosahedronGeometry(0.58, 3);
  const posAttr = sphereGeo.attributes.position as THREE.BufferAttribute;
  const basePositions = new Float32Array(posAttr.array.length);
  basePositions.set(posAttr.array as Float32Array);

  const coreSphere = new THREE.Mesh(sphereGeo, coreMat);
  coreSphere.castShadow = !isSoftwareGl;
  gyroRoot.add(coreSphere);

  let smoothRms = 0;
  let smoothBass = 0;
  let smoothMid = 0;

  return {
    id: "kinetix",
    group,
    update: (metrics, elapsed, delta, energyScale) => {
      const dt = Math.min(delta, 0.05);
      const e = Math.min(1.4, Math.max(0.3, energyScale));

      smoothRms = THREE.MathUtils.damp(smoothRms, metrics.rms * e, 14, dt);
      smoothBass = THREE.MathUtils.damp(smoothBass, metrics.bass * e, 12, dt);
      smoothMid = THREE.MathUtils.damp(smoothMid, metrics.mid * e, 16, dt);

      gyroRoot.position.y = 1.92 + Math.sin(elapsed * 1.35) * 0.06 + smoothBass * 0.08;

      outerRing.rotation.y += dt * (0.35 + smoothRms * 1.1);
      outerRing.rotation.x = Math.sin(elapsed * 0.5) * 0.25;

      midRing.rotation.x += dt * (0.55 + smoothMid * 1.4);
      midRing.rotation.z -= dt * 0.28;

      innerRing.rotation.y -= dt * (0.9 + smoothBass * 1.8);
      innerRing.rotation.x = Math.cos(elapsed * 0.8) * 0.45;

      // Deform sphere vertices smoothly with vocal harmonics (zero allocations)
      const amp = metrics.active ? 0.06 + smoothRms * 0.22 + smoothBass * 0.14 : 0.03;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const bx = basePositions[i];
        const by = basePositions[i + 1];
        const bz = basePositions[i + 2];
        const n =
          Math.sin(bx * 5.2 + elapsed * 3.8) *
          Math.cos(by * 5.2 - elapsed * 2.9) *
          Math.sin(bz * 5.2 + elapsed * 3.1);
        const disp = 1 + n * amp + smoothBass * 0.14;
        arr[i] = bx * disp;
        arr[i + 1] = by * disp;
        arr[i + 2] = bz * disp;
      }
      posAttr.needsUpdate = true;
      sphereGeo.computeVertexNormals();

      coreMat.emissiveIntensity = 0.85 + smoothRms * 1.8;
      nodeMat.emissiveIntensity = 1.35 + smoothRms * 2.4;
    },
    applyTheme: (theme, accentOverride) => {
      const accent = accentOverride || theme.accent;
      coreMat.color.set(accent);
      coreMat.emissive.set(theme.secondary);
      nodeMat.color.set(accent);
      nodeMat.emissive.set(accent);
      copperMat.color.set(theme.id === "indigo-cyan" ? "#c88b68" : theme.metalTint);
    },
    dispose: () => disposeGroup(group),
  };
}

export function createCharacterRig(
  id: CharacterId,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): CharacterRig {
  switch (id) {
    case "sonora":
      return buildSonora(textures, isSoftwareGl);
    case "monolith":
      return buildMonolith(isSoftwareGl);
    case "kinetix":
      return buildKinetix(isSoftwareGl);
    case "aurelia":
    default:
      return buildAurelia(isSoftwareGl);
  }
}
