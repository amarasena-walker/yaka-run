import * as THREE from 'three';
import { GraphicsQuality } from '../types/game';
import { TRACK_HALF_STRAIGHT, TRACK_INNER_RADIUS } from './TrackGeometry';

interface SpectatorSlot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
  speed: number;
  isStanding: boolean;
  hasFlag: boolean;
  torsoColor: THREE.Color;
  skinColor: THREE.Color;
}

const CLOTHING_PALETTE = [
  '#8d153a', '#f5b301', '#0284c7', '#10b981', '#e11d48',
  '#f8fafc', '#334155', '#f97316', '#7c3aed', '#0d9488',
];
const SKIN_PALETTE = ['#8c593b', '#a6734e', '#74462c', '#bd8b65', '#613922'];

export class CrowdManager {
  private group = new THREE.Group();
  private slots: SpectatorSlot[] = [];

  private torsoMesh!: THREE.InstancedMesh;
  private headMesh!: THREE.InstancedMesh;
  private armLMesh!: THREE.InstancedMesh;
  private armRMesh!: THREE.InstancedMesh;
  private flagMesh!: THREE.InstancedMesh;

  private flagIndices: number[] = [];
  private activeCount = 0;
  private maxCount = 0;
  private elapsed = 0;
  private excitement = 0.25; // 0..1

  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    this.generateSpectatorSlots();
    this.buildInstancedMeshes();
    scene.add(this.group);
  }

  private generateSpectatorSlots(): void {
    const pushSlot = (x: number, y: number, z: number, lookX: number, lookZ: number, idx: number) => {
      const yaw = Math.atan2(lookX - x, lookZ - z);
      const isStanding = idx % 4 === 0;
      const hasFlag = idx % 17 === 0;
      this.slots.push({
        x,
        y,
        z,
        yaw,
        phase: (idx * 1.37) % (Math.PI * 2),
        speed: 2.2 + (idx % 7) * 0.38,
        isStanding,
        hasFlag,
        torsoColor: new THREE.Color(CLOTHING_PALETTE[idx % CLOTHING_PALETTE.length]),
        skinColor: new THREE.Color(SKIN_PALETTE[idx % SKIN_PALETTE.length]),
      });
    };

    let idx = 0;
    const baseR = TRACK_INNER_RADIUS + 13.5;

    // 1. Main Grandstand (Home straight +Z side, 11 tiers high)
    for (let tier = 0; tier < 11; tier++) {
      const y = 1.9 + tier * 0.68;
      const z = baseR + 3.2 + tier * 1.15;
      for (let x = -54; x <= 54; x += 1.55) {
        if (Math.abs(x) % 24 < 1.8) continue; // Stair aisle gaps
        idx++;
        if (idx % 11 === 0) continue; // Natural spacing
        pushSlot(x + ((tier % 2) * 0.35), y, z, x, 0, idx);
      }
    }

    // 2. Opposite Back Stand (-Z side, 8 tiers)
    for (let tier = 0; tier < 8; tier++) {
      const y = 1.6 + tier * 0.65;
      const z = -(baseR + 2.5 + tier * 1.12);
      for (let x = -46; x <= 46; x += 1.75) {
        if (Math.abs(x) % 22 < 1.8) continue;
        idx++;
        if (idx % 9 === 0) continue;
        pushSlot(x + ((tier % 2) * 0.3), y, z, x, 0, idx);
      }
    }

    // 3. East and West Bowl Curves (6 tiers)
    for (const side of [-1, 1]) {
      const cx = side * TRACK_HALF_STRAIGHT;
      for (let tier = 0; tier < 6; tier++) {
        const y = 1.5 + tier * 0.64;
        const r = baseR + 2.5 + tier * 1.15;
        const steps = 42;
        for (let s = 2; s < steps - 1; s++) {
          const ang = -Math.PI / 2 + (s / steps) * Math.PI;
          const x = cx + side * Math.cos(ang) * r;
          const z = Math.sin(ang) * r;
          idx++;
          if (idx % 8 === 0) continue;
          pushSlot(x, y, z, cx, 0, idx);
        }
      }
    }

    this.maxCount = this.slots.length;
    this.activeCount = this.maxCount;
  }

  private buildInstancedMeshes(): void {
    const count = this.maxCount;
    const torsoGeo = new THREE.BoxGeometry(0.42, 0.52, 0.24);
    const headGeo = new THREE.SphereGeometry(0.145, 7, 6);
    const armGeo = new THREE.BoxGeometry(0.11, 0.38, 0.11);
    const flagGeo = new THREE.PlaneGeometry(0.56, 0.28);

    const torsoMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });
    const headMat = new THREE.MeshStandardMaterial({ roughness: 0.65 });
    const armMat = new THREE.MeshStandardMaterial({ roughness: 0.72 });
    const slFlagTex = new THREE.TextureLoader().load('./assets/sri-lanka-flag.png');
    slFlagTex.colorSpace = THREE.SRGBColorSpace;
    const flagMat = new THREE.MeshStandardMaterial({
      map: slFlagTex,
      color: '#ffffff',
      side: THREE.DoubleSide,
      roughness: 0.6,
    });

    this.torsoMesh = new THREE.InstancedMesh(torsoGeo, torsoMat, count);
    this.headMesh = new THREE.InstancedMesh(headGeo, headMat, count);
    this.armLMesh = new THREE.InstancedMesh(armGeo, armMat, count);
    this.armRMesh = new THREE.InstancedMesh(armGeo, armMat, count);

    this.flagIndices = [];
    this.slots.forEach((slot, i) => {
      this.torsoMesh.setColorAt(i, slot.torsoColor);
      this.armLMesh.setColorAt(i, slot.torsoColor);
      this.armRMesh.setColorAt(i, slot.torsoColor);
      this.headMesh.setColorAt(i, slot.skinColor);
      if (slot.hasFlag) this.flagIndices.push(i);
    });

    this.flagMesh = new THREE.InstancedMesh(flagGeo, flagMat, Math.max(1, this.flagIndices.length));

    [this.torsoMesh, this.headMesh, this.armLMesh, this.armRMesh, this.flagMesh].forEach((m) => {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      this.group.add(m);
    });

    this.updateMatrices(0);
  }

  applyQuality(quality: GraphicsQuality): void {
    const ratio = quality === 'ultra' ? 1.0 : quality === 'high' ? 0.85 : quality === 'medium' ? 0.6 : 0.35;
    this.activeCount = Math.max(80, Math.floor(this.maxCount * ratio));
    this.torsoMesh.count = this.activeCount;
    this.headMesh.count = this.activeCount;
    this.armLMesh.count = this.activeCount;
    this.armRMesh.count = this.activeCount;
    this.flagMesh.count = Math.floor(this.flagIndices.length * ratio);
  }

  setExcitement(target: number): void {
    this.excitement = THREE.MathUtils.clamp(target, 0.15, 1.0);
  }

  update(dt: number, windIntensity: number): void {
    this.elapsed += dt;
    this.updateMatrices(windIntensity);
  }

  private updateMatrices(windIntensity: number): void {
    const d = this.dummy;
    const exc = this.excitement;

    for (let i = 0; i < this.activeCount; i++) {
      const s = this.slots[i];
      const wave = Math.sin(this.elapsed * (s.speed + exc * 3.8) + s.phase);
      const jump = (s.isStanding || exc > 0.6) ? Math.max(0, wave) * (0.04 + exc * 0.16) : 0;
      const baseHeight = s.isStanding || exc > 0.72 ? s.y + 0.32 + jump : s.y + 0.08 + jump * 0.5;

      // Torso
      d.position.set(s.x, baseHeight, s.z);
      d.rotation.set(wave * 0.05 * exc, s.yaw, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.torsoMesh.setMatrixAt(i, d.matrix);

      // Head
      d.position.set(s.x, baseHeight + 0.4, s.z);
      d.rotation.set(0, s.yaw + wave * 0.12, 0);
      d.updateMatrix();
      this.headMesh.setMatrixAt(i, d.matrix);

      // Left & Right Cheering/Clapping Arms
      const armRaise = 0.25 + exc * 2.1 + Math.abs(wave) * (0.35 + exc * 0.9);
      const clap = Math.sin(this.elapsed * (6.0 + exc * 6.5) + s.phase) * 0.25;
      const cosY = Math.cos(s.yaw);
      const sinY = Math.sin(s.yaw);

      // Left arm
      d.position.set(s.x + cosY * 0.27, baseHeight + 0.18 + Math.min(0.28, armRaise * 0.1), s.z - sinY * 0.27);
      d.rotation.set(-armRaise, s.yaw, 0.25 + clap);
      d.updateMatrix();
      this.armLMesh.setMatrixAt(i, d.matrix);

      // Right arm
      d.position.set(s.x - cosY * 0.27, baseHeight + 0.18 + Math.min(0.28, armRaise * 0.1), s.z + sinY * 0.27);
      d.rotation.set(-armRaise, s.yaw, -0.25 - clap);
      d.updateMatrix();
      this.armRMesh.setMatrixAt(i, d.matrix);
    }

    // Update waving spectator flags
    const flagCount = this.flagMesh.count;
    for (let f = 0; f < flagCount; f++) {
      const s = this.slots[this.flagIndices[f]];
      const wave = Math.sin(this.elapsed * (4.5 + windIntensity) + s.phase);
      d.position.set(s.x, s.y + 1.05 + Math.max(0, wave) * 0.08, s.z);
      d.rotation.set(0.15 * wave, s.yaw + wave * 0.35, wave * 0.25);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.flagMesh.setMatrixAt(f, d.matrix);
    }

    this.torsoMesh.instanceMatrix.needsUpdate = true;
    this.headMesh.instanceMatrix.needsUpdate = true;
    this.armLMesh.instanceMatrix.needsUpdate = true;
    this.armRMesh.instanceMatrix.needsUpdate = true;
    this.flagMesh.instanceMatrix.needsUpdate = true;
  }
}
