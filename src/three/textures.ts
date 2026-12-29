import * as THREE from "three";

export interface ProceduralTextureSet {
  daisAlbedo: THREE.CanvasTexture;
  daisRoughness: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  micGrilleMap: THREE.CanvasTexture;
  micGrilleBump: THREE.CanvasTexture;
  particleSprite: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const anisotropy = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Brushed concentric studio dais albedo
  const daisCanvas = document.createElement("canvas");
  daisCanvas.width = 512;
  daisCanvas.height = 512;
  const dctx = daisCanvas.getContext("2d")!;
  const cx = 256;
  const cy = 256;

  const baseGrad = dctx.createRadialGradient(cx, cy, 12, cx, cy, 256);
  baseGrad.addColorStop(0, "#1c1a38");
  baseGrad.addColorStop(0.55, "#121127");
  baseGrad.addColorStop(0.85, "#0d0c1c");
  baseGrad.addColorStop(1, "#090814");
  dctx.fillStyle = baseGrad;
  dctx.fillRect(0, 0, 512, 512);

  // Subtle concentric lathe-turned grooves
  for (let r = 20; r < 254; r += 3) {
    const alpha = r % 24 === 0 ? 0.11 : r % 9 === 0 ? 0.05 : 0.025;
    dctx.strokeStyle = r % 48 === 0 ? `rgba(180, 210, 255, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
    dctx.lineWidth = r % 48 === 0 ? 1.2 : 0.8;
    dctx.beginPath();
    dctx.arc(cx, cy, r, 0, Math.PI * 2);
    dctx.stroke();
  }

  // Subtle radial azimuth ticks around outer rim
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2;
    const inner = i % 8 === 0 ? 196 : 210;
    const outer = 228;
    dctx.strokeStyle = i % 8 === 0 ? "rgba(180, 220, 255, 0.2)" : "rgba(255, 255, 255, 0.07)";
    dctx.lineWidth = i % 8 === 0 ? 1.5 : 0.8;
    dctx.beginPath();
    dctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    dctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
    dctx.stroke();
  }

  const daisAlbedo = new THREE.CanvasTexture(daisCanvas);
  daisAlbedo.colorSpace = THREE.SRGBColorSpace;
  daisAlbedo.anisotropy = anisotropy;
  daisAlbedo.needsUpdate = true;

  // 2. Concentric linear roughness map
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext("2d")!;
  rctx.fillStyle = "rgb(110, 110, 110)";
  rctx.fillRect(0, 0, 512, 512);
  for (let r = 8; r < 256; r += 4) {
    const val = Math.round(70 + Math.sin(r * 0.17) * 28 + Math.cos(r * 0.43) * 18);
    rctx.strokeStyle = `rgb(${val}, ${val}, ${val})`;
    rctx.lineWidth = 2.5;
    rctx.beginPath();
    rctx.arc(256, 256, r, 0, Math.PI * 2);
    rctx.stroke();
  }
  const daisRoughness = new THREE.CanvasTexture(roughCanvas);
  daisRoughness.colorSpace = THREE.NoColorSpace;
  daisRoughness.anisotropy = anisotropy;
  daisRoughness.needsUpdate = true;

  // 3. Soft radial contact shadow plane
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sctx = shadowCanvas.getContext("2d")!;
  const sgrad = sctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  sgrad.addColorStop(0, "rgba(2, 2, 10, 0.72)");
  sgrad.addColorStop(0.5, "rgba(2, 2, 10, 0.34)");
  sgrad.addColorStop(1, "rgba(2, 2, 10, 0.0)");
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 256, 256);

  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  // 4. Perforated condenser microphone wire-mesh grille (albedo + bump)
  const gCanvas = document.createElement("canvas");
  gCanvas.width = 256;
  gCanvas.height = 256;
  const gctx = gCanvas.getContext("2d")!;
  gctx.fillStyle = "#181926";
  gctx.fillRect(0, 0, 256, 256);
  gctx.strokeStyle = "#cfd6e4";
  gctx.lineWidth = 4;
  for (let i = -256; i < 512; i += 16) {
    gctx.beginPath();
    gctx.moveTo(i, 0);
    gctx.lineTo(i + 256, 256);
    gctx.stroke();

    gctx.beginPath();
    gctx.moveTo(i + 256, 0);
    gctx.lineTo(i, 256);
    gctx.stroke();
  }
  const micGrilleMap = new THREE.CanvasTexture(gCanvas);
  micGrilleMap.colorSpace = THREE.SRGBColorSpace;
  micGrilleMap.wrapS = THREE.RepeatWrapping;
  micGrilleMap.wrapT = THREE.RepeatWrapping;
  micGrilleMap.repeat.set(3, 2);
  micGrilleMap.anisotropy = anisotropy;
  micGrilleMap.needsUpdate = true;

  const gbCanvas = document.createElement("canvas");
  gbCanvas.width = 256;
  gbCanvas.height = 256;
  const gbctx = gbCanvas.getContext("2d")!;
  gbctx.fillStyle = "#080808";
  gbctx.fillRect(0, 0, 256, 256);
  gbctx.strokeStyle = "#ffffff";
  gbctx.lineWidth = 5;
  for (let i = -256; i < 512; i += 16) {
    gbctx.beginPath();
    gbctx.moveTo(i, 0);
    gbctx.lineTo(i + 256, 256);
    gbctx.stroke();

    gbctx.beginPath();
    gbctx.moveTo(i + 256, 0);
    gbctx.lineTo(i, 256);
    gbctx.stroke();
  }
  const micGrilleBump = new THREE.CanvasTexture(gbCanvas);
  micGrilleBump.colorSpace = THREE.NoColorSpace;
  micGrilleBump.wrapS = THREE.RepeatWrapping;
  micGrilleBump.wrapT = THREE.RepeatWrapping;
  micGrilleBump.repeat.set(3, 2);
  micGrilleBump.anisotropy = anisotropy;
  micGrilleBump.needsUpdate = true;

  // 5. Soft glowing dust particle sprite
  const pCanvas = document.createElement("canvas");
  pCanvas.width = 64;
  pCanvas.height = 64;
  const pctx = pCanvas.getContext("2d")!;
  const pgrad = pctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pgrad.addColorStop(0, "rgba(255, 255, 255, 1)");
  pgrad.addColorStop(0.35, "rgba(220, 245, 255, 0.55)");
  pgrad.addColorStop(1, "rgba(220, 245, 255, 0)");
  pctx.fillStyle = pgrad;
  pctx.fillRect(0, 0, 64, 64);

  const particleSprite = new THREE.CanvasTexture(pCanvas);
  particleSprite.colorSpace = THREE.SRGBColorSpace;
  particleSprite.needsUpdate = true;

  return {
    daisAlbedo,
    daisRoughness,
    contactShadow,
    micGrilleMap,
    micGrilleBump,
    particleSprite,
    dispose: () => {
      daisAlbedo.dispose();
      daisRoughness.dispose();
      contactShadow.dispose();
      micGrilleMap.dispose();
      micGrilleBump.dispose();
      particleSprite.dispose();
    },
  };
}
