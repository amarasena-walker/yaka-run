import * as THREE from 'three';
import { AthleteCustomization, AnimationState } from '../types/game';
import { AnimationController, AthleteRig } from './AnimationController';

function createBibTexture(bibNumber: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 28);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUGATHADASA', 128, 19);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 84px Inter, sans-serif';
  ctx.fillText(bibNumber || '04', 128, 125);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class AthleteEntity {
  public readonly group: THREE.Group;
  public readonly rig: AthleteRig;
  public readonly anim: AnimationController;
  public lane: number;
  public isPlayer: boolean;
  public name: string;

  private skinMat: THREE.MeshStandardMaterial;
  private primaryMat: THREE.MeshStandardMaterial;
  private secondaryMat: THREE.MeshStandardMaterial;
  private hairMat: THREE.MeshStandardMaterial;
  private shoeMat: THREE.MeshStandardMaterial;
  private shoeAccentMat: THREE.MeshStandardMaterial;
  private bibMat: THREE.MeshStandardMaterial;
  private hairMeshes: Record<string, THREE.Object3D> = {};

  constructor(
    customization: AthleteCustomization,
    lane: number,
    isPlayer: boolean,
    name: string,
    onFootstep?: (foot: 'left' | 'right', intensity: number, worldPos: THREE.Vector3) => void
  ) {
    this.lane = lane;
    this.isPlayer = isPlayer;
    this.name = name;

    this.skinMat = new THREE.MeshStandardMaterial({
      color: customization.skinTone,
      roughness: 0.56,
      metalness: 0.02,
    });
    this.primaryMat = new THREE.MeshStandardMaterial({
      color: customization.primaryColor,
      roughness: 0.62,
      metalness: 0.05,
    });
    this.secondaryMat = new THREE.MeshStandardMaterial({
      color: customization.secondaryColor,
      roughness: 0.45,
      metalness: 0.12,
    });
    this.hairMat = new THREE.MeshStandardMaterial({
      color: customization.hairColor,
      roughness: 0.85,
      metalness: 0.02,
    });
    this.shoeMat = new THREE.MeshStandardMaterial({
      color: customization.shoeColor,
      roughness: 0.42,
      metalness: 0.08,
    });
    this.shoeAccentMat = new THREE.MeshStandardMaterial({
      color: customization.shoeAccent,
      roughness: 0.35,
      metalness: 0.18,
    });
    this.bibMat = new THREE.MeshStandardMaterial({
      map: createBibTexture(customization.bibNumber, customization.primaryColor),
      roughness: 0.7,
    });

    this.rig = this.buildRig(customization);
    this.group = this.rig.root;
    this.applyCustomization(customization);

    this.anim = new AnimationController(this.rig, (foot, intensity) => {
      if (onFootstep) {
        const footObj = foot === 'left' ? this.rig.footL : this.rig.footR;
        const pos = new THREE.Vector3();
        footObj.getWorldPosition(pos);
        onFootstep(foot, intensity, pos);
      }
    });
  }

  private buildRig(c: AthleteCustomization): AthleteRig {
    const isFemale = c.bodyType === 'female';
    const shoulderW = isFemale ? 0.175 : 0.21;
    const hipW = isFemale ? 0.102 : 0.095;
    const waistScale = isFemale ? 0.86 : 1.0;

    const root = new THREE.Group();
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.94, 0);
    root.add(pelvis);

    // Pelvis / shorts base
    const pelvisMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.115, 0.08, 8, 14),
      this.primaryMat
    );
    pelvisMesh.rotation.z = Math.PI / 2;
    pelvisMesh.scale.set(1, 0.88, 1.05);
    pelvisMesh.castShadow = true;
    pelvis.add(pelvisMesh);

    // Waist trim stripe
    const beltMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.125, 0.035, 16),
      this.secondaryMat
    );
    beltMesh.position.y = 0.065;
    beltMesh.scale.set(1.05, 1, 0.78);
    pelvis.add(beltMesh);

    const spine = new THREE.Group();
    spine.position.set(0, 0.08, 0);
    pelvis.add(spine);

    // Lower torso
    const abdomen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135 * waistScale, 0.12, 0.18, 14),
      this.primaryMat
    );
    abdomen.position.y = 0.09;
    abdomen.scale.set(1.1, 1, 0.78);
    abdomen.castShadow = true;
    spine.add(abdomen);

    const chest = new THREE.Group();
    chest.position.set(0, 0.18, 0);
    spine.add(chest);

    // Athletic chest / singlet
    const torsoMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(shoulderW * 0.88, 0.135 * waistScale, 0.26, 16),
      this.primaryMat
    );
    torsoMesh.position.y = 0.13;
    torsoMesh.scale.set(1.04, 1, 0.74);
    torsoMesh.castShadow = true;
    chest.add(torsoMesh);

    // Chest racing stripe
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.25, 0.21),
      this.secondaryMat
    );
    stripe.position.set(0.08, 0.13, 0);
    chest.add(stripe);

    // Front racing bib
    const bib = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.11), this.bibMat);
    bib.position.set(0, 0.1, 0.118);
    chest.add(bib);

    // Neck & Head
    const neck = new THREE.Group();
    neck.position.set(0, 0.27, 0);
    chest.add(neck);

    const neckMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.056, 0.09, 12),
      this.skinMat
    );
    neckMesh.position.y = 0.04;
    neckMesh.castShadow = true;
    neck.add(neckMesh);

    const head = new THREE.Group();
    head.position.set(0, 0.08, 0.01);
    neck.add(head);

    const cranium = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 18, 16),
      this.skinMat
    );
    cranium.position.y = 0.1;
    cranium.scale.set(0.92, 1.08, 1.0);
    cranium.castShadow = true;
    head.add(cranium);

    // Detailed facial features
    const darkMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.35 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 });

    [-1, 1].forEach((side) => {
      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), whiteMat);
      eyeWhite.position.set(side * 0.036, 0.115, 0.092);
      head.add(eyeWhite);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), darkMat);
      pupil.position.set(side * 0.036, 0.115, 0.102);
      head.add(pupil);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.007, 0.01), this.hairMat);
      brow.position.set(side * 0.036, 0.136, 0.096);
      brow.rotation.z = side * -0.08;
      head.add(brow);

      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), this.skinMat);
      ear.scale.set(0.5, 1, 0.7);
      ear.position.set(side * 0.095, 0.1, 0);
      head.add(ear);
    });

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.035, 8), this.skinMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, 0.095, 0.108);
    head.add(nose);

    // Hairstyles container
    const hairGroup = new THREE.Group();
    hairGroup.position.set(0, 0.11, 0);
    head.add(hairGroup);

    // Style 1: short_fade
    const shortFade = new THREE.Group();
    const sfTop = new THREE.Mesh(new THREE.SphereGeometry(0.108, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), this.hairMat);
    sfTop.position.y = 0.005;
    sfTop.scale.set(0.95, 1.05, 1.02);
    shortFade.add(sfTop);
    hairGroup.add(shortFade);
    this.hairMeshes['short_fade'] = shortFade;

    // Style 2: afro_taper
    const afro = new THREE.Group();
    const afroCap = new THREE.Mesh(new THREE.SphereGeometry(0.128, 16, 14), this.hairMat);
    afroCap.position.set(0, 0.025, -0.015);
    afroCap.scale.set(1.0, 1.05, 1.05);
    afro.add(afroCap);
    hairGroup.add(afro);
    this.hairMeshes['afro_taper'] = afro;

    // Style 3: ponytail
    const ponytail = new THREE.Group();
    const ptCap = sfTop.clone();
    ponytail.add(ptCap);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.22, 10), this.hairMat);
    tail.position.set(0, -0.04, -0.14);
    tail.rotation.x = -Math.PI * 0.78;
    ponytail.add(tail);
    const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 8, 12), this.secondaryMat);
    hairTie.position.set(0, 0.015, -0.105);
    ponytail.add(hairTie);
    hairGroup.add(ponytail);
    this.hairMeshes['ponytail'] = ponytail;

    // Style 4: braids
    const braids = new THREE.Group();
    braids.add(sfTop.clone());
    for (let i = -2; i <= 2; i++) {
      const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.01, 0.18, 6), this.hairMat);
      strand.position.set(i * 0.032, -0.03, -0.095);
      strand.rotation.x = 0.22;
      braids.add(strand);
    }
    hairGroup.add(braids);
    this.hairMeshes['braids'] = braids;

    // Style 5: buzz
    const buzz = new THREE.Group();
    const buzzCap = new THREE.Mesh(new THREE.SphereGeometry(0.104, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), this.hairMat);
    buzzCap.scale.set(0.93, 1.04, 1.0);
    buzz.add(buzzCap);
    hairGroup.add(buzz);
    this.hairMeshes['buzz'] = buzz;

    // Arms helper
    const buildArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * shoulderW, 0.22, 0);
      chest.add(shoulder);

      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), this.skinMat);
      shoulder.add(deltoid);

      const upperArm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.038, 0.2, 6, 10),
        this.skinMat
      );
      upperArm.position.y = -0.13;
      upperArm.castShadow = true;
      shoulder.add(upperArm);

      const forearm = new THREE.Group();
      forearm.position.set(0, -0.26, 0);
      shoulder.add(forearm);

      const lowerArm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.031, 0.18, 6, 10),
        this.skinMat
      );
      lowerArm.position.y = -0.115;
      lowerArm.castShadow = true;
      forearm.add(lowerArm);

      const hand = new THREE.Group();
      hand.position.set(0, -0.23, 0);
      forearm.add(hand);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.075, 0.052), this.skinMat);
      palm.position.y = -0.03;
      hand.add(palm);

      return { shoulder, forearm, hand };
    };

    const leftArm = buildArm(1);
    const rightArm = buildArm(-1);

    // Legs helper
    const buildLeg = (side: -1 | 1) => {
      const thigh = new THREE.Group();
      thigh.position.set(side * hipW, -0.04, 0);
      pelvis.add(thigh);

      // Shorts leg cuff
      const shortCuff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.076, 0.07, 0.16, 12),
        this.primaryMat
      );
      shortCuff.position.y = -0.07;
      shortCuff.castShadow = true;
      thigh.add(shortCuff);

      const upperLeg = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.056, 0.28, 6, 12),
        this.skinMat
      );
      upperLeg.position.y = -0.21;
      upperLeg.castShadow = true;
      thigh.add(upperLeg);

      const shin = new THREE.Group();
      shin.position.set(0, -0.42, 0);
      thigh.add(shin);

      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), this.skinMat);
      shin.add(knee);

      const calf = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.043, 0.29, 6, 12),
        this.skinMat
      );
      calf.position.y = -0.2;
      calf.castShadow = true;
      shin.add(calf);

      // Sock cuff
      const sock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.032, 0.1, 10),
        this.shoeMat
      );
      sock.position.y = -0.37;
      shin.add(sock);

      const foot = new THREE.Group();
      foot.position.set(0, -0.43, 0);
      shin.add(foot);

      // Running shoe upper + sole + accent stripe
      const shoeUpper = new THREE.Mesh(
        new THREE.BoxGeometry(0.088, 0.058, 0.22),
        this.shoeMat
      );
      shoeUpper.position.set(0, -0.025, 0.05);
      shoeUpper.castShadow = true;
      foot.add(shoeUpper);

      const sole = new THREE.Mesh(
        new THREE.BoxGeometry(0.094, 0.024, 0.235),
        this.shoeAccentMat
      );
      sole.position.set(0, -0.056, 0.052);
      foot.add(sole);

      const toeCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.044, 10, 8),
        this.shoeMat
      );
      toeCap.scale.set(1.0, 0.62, 1.3);
      toeCap.position.set(0, -0.028, 0.145);
      foot.add(toeCap);

      return { thigh, shin, foot };
    };

    const leftLeg = buildLeg(1);
    const rightLeg = buildLeg(-1);

    return {
      root,
      pelvis,
      spine,
      chest,
      neck,
      head,
      hairGroup,
      shoulderL: leftArm.shoulder,
      shoulderR: rightArm.shoulder,
      forearmL: leftArm.forearm,
      forearmR: rightArm.forearm,
      handL: leftArm.hand,
      handR: rightArm.hand,
      thighL: leftLeg.thigh,
      thighR: rightLeg.thigh,
      shinL: leftLeg.shin,
      shinR: rightLeg.shin,
      footL: leftLeg.foot,
      footR: rightLeg.foot,
    };
  }

  applyCustomization(c: AthleteCustomization): void {
    this.skinMat.color.set(c.skinTone);
    this.primaryMat.color.set(c.primaryColor);
    this.secondaryMat.color.set(c.secondaryColor);
    this.hairMat.color.set(c.hairColor);
    this.shoeMat.color.set(c.shoeColor);
    this.shoeAccentMat.color.set(c.shoeAccent);

    const oldMap = this.bibMat.map;
    this.bibMat.map = createBibTexture(c.bibNumber, c.primaryColor);
    this.bibMat.needsUpdate = true;
    oldMap?.dispose();

    Object.entries(this.hairMeshes).forEach(([key, obj]) => {
      obj.visible = key === c.hairStyle;
    });
  }

  setAnimationState(state: AnimationState): void {
    this.anim.setState(state);
  }
}

export interface RivalProfile {
  name: string;
  lane: number;
  baseTopSpeedMs: number;
  reactionTimeSec: number;
  accelFactor: number;
  customization: AthleteCustomization;
}

export const RIVAL_PRESETS: RivalProfile[] = [
  {
    name: 'K. Perera',
    lane: 2,
    baseTopSpeedMs: 10.65,
    reactionTimeSec: 0.19,
    accelFactor: 1.0,
    customization: {
      avatarId: 'male_sprinter',
      bodyType: 'male',
      skinTone: '#8b5a3c',
      hairStyle: 'buzz',
      hairColor: '#171717',
      primaryColor: '#0284c7',
      secondaryColor: '#f8fafc',
      shoeColor: '#0f172a',
      shoeAccent: '#38bdf8',
      bibNumber: '02',
    },
  },
  {
    name: 'N. Silva',
    lane: 3,
    baseTopSpeedMs: 11.15,
    reactionTimeSec: 0.16,
    accelFactor: 1.05,
    customization: {
      avatarId: 'female_sprinter',
      bodyType: 'female',
      skinTone: '#a6734e',
      hairStyle: 'ponytail',
      hairColor: '#1f1713',
      primaryColor: '#059669',
      secondaryColor: '#fde047',
      shoeColor: '#ffffff',
      shoeAccent: '#10b981',
      bibNumber: '03',
    },
  },
  {
    name: 'D. Fernando',
    lane: 5,
    baseTopSpeedMs: 11.35,
    reactionTimeSec: 0.15,
    accelFactor: 1.07,
    customization: {
      avatarId: 'male_sprinter',
      bodyType: 'male',
      skinTone: '#7a4b30',
      hairStyle: 'afro_taper',
      hairColor: '#111111',
      primaryColor: '#d97706',
      secondaryColor: '#1e293b',
      shoeColor: '#f43f5e',
      shoeAccent: '#fbbf24',
      bibNumber: '05',
    },
  },
  {
    name: 'S. Jayawardena',
    lane: 6,
    baseTopSpeedMs: 10.35,
    reactionTimeSec: 0.22,
    accelFactor: 0.96,
    customization: {
      avatarId: 'female_sprinter',
      bodyType: 'female',
      skinTone: '#b07b56',
      hairStyle: 'braids',
      hairColor: '#181412',
      primaryColor: '#7c3aed',
      secondaryColor: '#e2e8f0',
      shoeColor: '#e2e8f0',
      shoeAccent: '#a855f7',
      bibNumber: '06',
    },
  },
];
