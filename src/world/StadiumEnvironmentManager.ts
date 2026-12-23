import * as THREE from 'three';
import { RaceDistance } from '../types/game';
import {
  FINISH_LINE_X,
  getLaneRadius,
  getTrackPose,
  TRACK_HALF_STRAIGHT,
  TRACK_INNER_RADIUS,
  TRACK_LANE_COUNT,
  TRACK_LANE_WIDTH,
} from './TrackGeometry';
import { WeatherManager, WeatherState } from './WeatherManager';

interface DustParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface FlagInstance {
  mesh: THREE.Mesh;
  basePositions: Float32Array;
  phase: number;
}

export class StadiumEnvironmentManager {
  private scene: THREE.Scene;
  private root = new THREE.Group();

  private startingBlocksGroup = new THREE.Group();
  private finishTapeMesh!: THREE.Mesh;
  private finishTapeBroken = false;

  private scoreboardCanvas!: HTMLCanvasElement;
  private scoreboardCtx!: CanvasRenderingContext2D;
  private scoreboardTex!: THREE.CanvasTexture;

  private ledCanvas!: HTMLCanvasElement;
  private ledCtx!: CanvasRenderingContext2D;
  private ledTex!: THREE.CanvasTexture;
  private ledScroll = 0;

  private flags: FlagInstance[] = [];
  private palmCrowns: THREE.Group[] = [];
  private starterArm!: THREE.Mesh;
  private dustPool: DustParticle[] = [];
  private elapsed = 0;

  constructor(scene: THREE.Scene, weatherManager: WeatherManager) {
    this.scene = scene;
    this.scene.add(this.root);

    this.buildGroundAndGrass();
    this.buildRunningTrack();
    this.buildMainGrandstand();
    this.buildBowlStands();
    this.buildFloodlightTowers(weatherManager);
    this.buildScoreboard();
    this.buildLedBoards();
    this.buildTracksideOfficialsAndProps();
    this.buildFlags();
    this.buildColomboBackdrop();
    this.buildDustPool();

    this.root.add(this.startingBlocksGroup);
    this.setupStartingBlocks(100);
    this.updateScoreboard({
      headline: 'SUGATHADASA STADIUM • COLOMBO',
      timerText: '00.00',
      subline: 'READY ON TRACK',
      speedText: '0.0 KM/H',
    });
  }

  private createRubberTrackTextures(): {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d')!;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d')!;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d')!;

    cCtx.fillStyle = '#a3392b';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#b8b8b8';
    rCtx.fillRect(0, 0, size, size);

    // Deterministic granular EPDM rubber particles
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 42000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.8 + rand() * 1.9;
      const tone = rand();

      cCtx.fillStyle =
        tone > 0.72
          ? 'rgba(194, 78, 56, 0.45)'
          : tone > 0.3
            ? 'rgba(130, 38, 28, 0.45)'
            : 'rgba(84, 24, 18, 0.35)';
      cCtx.fillRect(x, y, r, r);

      const bv = Math.floor(85 + tone * 145);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, r, r);

      const rv = Math.floor(155 + tone * 75);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x, y, r, r);
    }

    const setupRepeat = (tex: THREE.CanvasTexture, isSrgb: boolean) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(32, 32);
      tex.anisotropy = 8;
      if (isSrgb) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    return {
      map: setupRepeat(new THREE.CanvasTexture(colorCanvas), true),
      bumpMap: setupRepeat(new THREE.CanvasTexture(bumpCanvas), false),
      roughnessMap: setupRepeat(new THREE.CanvasTexture(roughCanvas), false),
    };
  }

  private createGrassTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    // Mown pitch stripes
    const stripeCount = 16;
    const stripeW = 512 / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2b6e33' : '#35803d';
      ctx.fillRect(i * stripeW, 0, stripeW, 512);
    }

    // Subtle grass blades noise
    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 20000; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(180,235,140,0.08)' : 'rgba(15,45,15,0.1)';
      ctx.fillRect(x, y, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.anisotropy = 8;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createOvalShape(outerRadius: number): THREE.Shape {
    const shape = new THREE.Shape();
    const hs = TRACK_HALF_STRAIGHT;
    shape.moveTo(-hs, -outerRadius);
    shape.lineTo(hs, -outerRadius);
    shape.absarc(hs, 0, outerRadius, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(-hs, outerRadius);
    shape.absarc(-hs, 0, outerRadius, Math.PI / 2, (Math.PI * 3) / 2, false);
    return shape;
  }

  private buildGroundAndGrass(): void {
    // Exterior tropical stadium apron ground (warm Colombo grass & earth instead of cold grey)
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#2c5431',
      roughness: 0.92,
      metalness: 0.02,
    });
    const outerFloor = new THREE.Mesh(new THREE.CircleGeometry(380, 64), groundMat);
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.05;
    outerFloor.receiveShadow = true;
    this.root.add(outerFloor);

    // Central infield grass inside the 400m oval
    const grassShape = this.createOvalShape(TRACK_INNER_RADIUS - 0.15);
    const grassGeo = new THREE.ShapeGeometry(grassShape, 48);
    grassGeo.rotateX(-Math.PI / 2);
    const grassMat = new THREE.MeshStandardMaterial({
      map: this.createGrassTexture(),
      roughness: 0.88,
      metalness: 0.02,
    });
    const grassMesh = new THREE.Mesh(grassGeo, grassMat);
    grassMesh.position.y = 0.005;
    grassMesh.receiveShadow = true;
    this.root.add(grassMesh);

    // White central football/rugby pitch markings
    const lineMat = new THREE.MeshBasicMaterial({ color: '#f1f5f9' });
    const addPitchLine = (w: number, h: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.014, z);
      this.root.add(m);
    };
    const pitchHalfW = 46;
    const pitchHalfH = 29;
    addPitchLine(pitchHalfW * 2, 0.18, 0, pitchHalfH);
    addPitchLine(pitchHalfW * 2, 0.18, 0, -pitchHalfH);
    addPitchLine(0.18, pitchHalfH * 2, -pitchHalfW, 0);
    addPitchLine(0.18, pitchHalfH * 2, pitchHalfW, 0);
    addPitchLine(0.18, pitchHalfH * 2, 0, 0);

    const centerRing = new THREE.Mesh(new THREE.RingGeometry(8.9, 9.1, 48), lineMat);
    centerRing.rotation.x = -Math.PI / 2;
    centerRing.position.set(0, 0.015, 0);
    this.root.add(centerRing);
  }

  private buildRunningTrack(): void {
    const outerR = TRACK_INNER_RADIUS + TRACK_LANE_COUNT * TRACK_LANE_WIDTH + 1.1;
    const trackShape = this.createOvalShape(outerR);
    const innerHole = this.createOvalShape(TRACK_INNER_RADIUS - 0.1);
    trackShape.holes.push(innerHole);

    const trackTextures = this.createRubberTrackTextures();
    const trackMat = new THREE.MeshStandardMaterial({
      map: trackTextures.map,
      bumpMap: trackTextures.bumpMap,
      bumpScale: 0.025,
      roughnessMap: trackTextures.roughnessMap,
      roughness: 0.72,
      metalness: 0.04,
    });

    const ovalGeo = new THREE.ShapeGeometry(trackShape, 64);
    ovalGeo.rotateX(-Math.PI / 2);
    // Normalize UVs into world meters for crisp repeating rubber grain
    const pos = ovalGeo.attributes.position;
    const uvs = ovalGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uvs.setXY(i, pos.getX(i) * 0.04, pos.getZ(i) * 0.04);
    }
    const ovalMesh = new THREE.Mesh(ovalGeo, trackMat);
    ovalMesh.position.y = 0.01;
    ovalMesh.receiveShadow = true;
    this.root.add(ovalMesh);

    // 100m Home Straight Chute Extension (extending west past curve tangent to x = -68)
    const chuteWidth = TRACK_LANE_COUNT * TRACK_LANE_WIDTH + 2.2;
    const chuteLen = 30;
    const chuteGeo = new THREE.PlaneGeometry(chuteLen, chuteWidth);
    chuteGeo.rotateX(-Math.PI / 2);
    const chuteUvs = chuteGeo.attributes.uv;
    for (let i = 0; i < chuteUvs.count; i++) {
      chuteUvs.setXY(
        i,
        chuteGeo.attributes.position.getX(i) * 0.04,
        chuteGeo.attributes.position.getZ(i) * 0.04
      );
    }
    const chuteMesh = new THREE.Mesh(chuteGeo, trackMat);
    chuteMesh.position.set(
      -TRACK_HALF_STRAIGHT - chuteLen / 2 + 2,
      0.012,
      TRACK_INNER_RADIUS + (TRACK_LANE_COUNT * TRACK_LANE_WIDTH) / 2
    );
    chuteMesh.receiveShadow = true;
    this.root.add(chuteMesh);

    // White Lane Markings along full oval + 100m chute
    const lineMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    for (let laneIdx = 0; laneIdx <= TRACK_LANE_COUNT; laneIdx++) {
      const r = TRACK_INNER_RADIUS + laneIdx * TRACK_LANE_WIDTH;
      // Oval center loop ring segment
      const lineShape = new THREE.Shape();
      const hs = TRACK_HALF_STRAIGHT;
      const lw = 0.055;
      const ro = r + lw / 2;
      const ri = r - lw / 2;
      lineShape.moveTo(-hs, -ro);
      lineShape.lineTo(hs, -ro);
      lineShape.absarc(hs, 0, ro, -Math.PI / 2, Math.PI / 2, false);
      lineShape.lineTo(-hs, ro);
      lineShape.absarc(-hs, 0, ro, Math.PI / 2, (Math.PI * 3) / 2, false);

      const hole = new THREE.Path();
      hole.moveTo(-hs, -ri);
      hole.lineTo(hs, -ri);
      hole.absarc(hs, 0, ri, -Math.PI / 2, Math.PI / 2, false);
      hole.lineTo(-hs, ri);
      hole.absarc(-hs, 0, ri, Math.PI / 2, (Math.PI * 3) / 2, false);
      lineShape.holes.push(hole);

      const lg = new THREE.ShapeGeometry(lineShape, 64);
      lg.rotateX(-Math.PI / 2);
      const lm = new THREE.Mesh(lg, lineMat);
      lm.position.y = 0.018;
      this.root.add(lm);

      // Home straight 100m chute extension line
      const chuteLine = new THREE.Mesh(new THREE.PlaneGeometry(26, lw), lineMat);
      chuteLine.rotation.x = -Math.PI / 2;
      chuteLine.position.set(-TRACK_HALF_STRAIGHT - 13, 0.019, r);
      this.root.add(chuteLine);
    }

    // Inner track aluminum curb
    const curbMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4, metalness: 0.6 });
    const curbShape = new THREE.Shape();
    const hs = TRACK_HALF_STRAIGHT;
    const rcOut = TRACK_INNER_RADIUS;
    const rcIn = TRACK_INNER_RADIUS - 0.14;
    curbShape.moveTo(-hs, -rcOut);
    curbShape.lineTo(hs, -rcOut);
    curbShape.absarc(hs, 0, rcOut, -Math.PI / 2, Math.PI / 2, false);
    curbShape.lineTo(-hs, rcOut);
    curbShape.absarc(-hs, 0, rcOut, Math.PI / 2, (Math.PI * 3) / 2, false);
    const curbHole = new THREE.Path();
    curbHole.moveTo(-hs, -rcIn);
    curbHole.lineTo(hs, -rcIn);
    curbHole.absarc(hs, 0, rcIn, -Math.PI / 2, Math.PI / 2, false);
    curbHole.lineTo(-hs, rcIn);
    curbHole.absarc(-hs, 0, rcIn, Math.PI / 2, (Math.PI * 3) / 2, false);
    curbShape.holes.push(curbHole);
    const curbGeo = new THREE.ExtrudeGeometry(curbShape, { depth: 0.08, bevelEnabled: false, curveSegments: 48 });
    curbGeo.rotateX(-Math.PI / 2);
    const curbMesh = new THREE.Mesh(curbGeo, curbMat);
    curbMesh.position.y = 0.01;
    this.root.add(curbMesh);

    // 100m, 60m start lines & Checkered Finish Line
    const totalTrackW = TRACK_LANE_COUNT * TRACK_LANE_WIDTH;
    const midTrackZ = TRACK_INNER_RADIUS + totalTrackW / 2;

    const addCrossLine = (xPos: number, width = 0.12) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(width, totalTrackW), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(xPos, 0.02, midTrackZ);
      this.root.add(m);
    };
    addCrossLine(FINISH_LINE_X - 100, 0.1); // 100m Start
    addCrossLine(FINISH_LINE_X - 60, 0.1);  // 60m Start
    addCrossLine(FINISH_LINE_X, 0.16);      // Finish Line

    // Checkered Finish Line texture strip + Finish Tape
    const finCanvas = document.createElement('canvas');
    finCanvas.width = 64;
    finCanvas.height = 512;
    const fCtx = finCanvas.getContext('2d')!;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 4; x++) {
        fCtx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#0f172a';
        fCtx.fillRect(x * 16, y * 16, 16, 16);
      }
    }
    const finTex = new THREE.CanvasTexture(finCanvas);
    finTex.colorSpace = THREE.SRGBColorSpace;
    const finStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(0.45, totalTrackW),
      new THREE.MeshBasicMaterial({ map: finTex })
    );
    finStrip.rotation.x = -Math.PI / 2;
    finStrip.position.set(FINISH_LINE_X + 0.28, 0.021, midTrackZ);
    this.root.add(finStrip);

    // Finish Posts & Breakable Finish Tape
    const postMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.5 });
    const redAccent = new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.4 });
    [TRACK_INNER_RADIUS - 0.5, TRACK_INNER_RADIUS + totalTrackW + 0.5].forEach((zPos) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.2, 12), postMat);
      post.position.set(FINISH_LINE_X, 1.1, zPos);
      post.castShadow = true;
      this.root.add(post);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.25, 12), redAccent);
      cap.position.set(FINISH_LINE_X, 2.1, zPos);
      this.root.add(cap);
    });

    this.finishTapeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.07, totalTrackW + 0.8),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.25 })
    );
    this.finishTapeMesh.position.set(FINISH_LINE_X, 1.18, midTrackZ);
    this.root.add(this.finishTapeMesh);

    // Painted Lane Numbers 1..8 at 100m Start & Finish
    for (let lane = 1; lane <= TRACK_LANE_COUNT; lane++) {
      const numCanvas = document.createElement('canvas');
      numCanvas.width = 128;
      numCanvas.height = 128;
      const nCtx = numCanvas.getContext('2d')!;
      nCtx.fillStyle = '#ffffff';
      nCtx.font = '900 94px Inter, sans-serif';
      nCtx.textAlign = 'center';
      nCtx.textBaseline = 'middle';
      nCtx.fillText(String(lane), 64, 66);
      const nTex = new THREE.CanvasTexture(numCanvas);
      nTex.colorSpace = THREE.SRGBColorSpace;
      const nMat = new THREE.MeshBasicMaterial({ map: nTex, transparent: true });

      const r = getLaneRadius(lane);
      [FINISH_LINE_X - 98.4, FINISH_LINE_X - 1.5].forEach((xPos) => {
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), nMat);
        plane.rotation.x = -Math.PI / 2;
        plane.rotation.z = -Math.PI / 2;
        plane.position.set(xPos, 0.022, r);
        this.root.add(plane);
      });
    }
  }

  public setupStartingBlocks(distance: RaceDistance): void {
    while (this.startingBlocksGroup.children.length > 0) {
      this.startingBlocksGroup.remove(this.startingBlocksGroup.children[0]);
    }

    const railMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7, roughness: 0.35 });
    const padMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.75 });

    for (let lane = 1; lane <= TRACK_LANE_COUNT; lane++) {
      const pose = getTrackPose(0, distance, lane);
      const block = new THREE.Group();
      block.position.set(pose.x, 0.015, pose.z);
      block.rotation.y = pose.yaw;

      // Central spine bar (shifted slightly behind athlete's start line)
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.78), railMat);
      rail.position.set(0, 0.02, -0.35);
      block.add(rail);

      // Left & right angled foot pedals
      const pedalL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.08), padMat);
      pedalL.position.set(0.1, 0.08, -0.2);
      pedalL.rotation.x = 0.55;
      block.add(pedalL);

      const pedalR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.08), padMat);
      pedalR.position.set(-0.1, 0.08, -0.45);
      pedalR.rotation.x = 0.55;
      block.add(pedalR);

      this.startingBlocksGroup.add(block);
    }
  }

  public resetFinishTape(): void {
    this.finishTapeBroken = false;
    this.finishTapeMesh.visible = true;
    this.finishTapeMesh.scale.set(1, 1, 1);
  }

  public breakFinishTape(): void {
    if (!this.finishTapeBroken) {
      this.finishTapeBroken = true;
      this.finishTapeMesh.visible = false;
    }
  }

  private buildMainGrandstand(): void {
    // Covered Main Grandstand on the Home Straight (+Z) inspired by Sugathadasa Stadium
    const standGroup = new THREE.Group();
    const baseZ = TRACK_INNER_RADIUS + TRACK_LANE_COUNT * TRACK_LANE_WIDTH + 4.5;
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#ddd1be', roughness: 0.84 });
    const darkConcrete = new THREE.MeshStandardMaterial({ color: '#5c142a', roughness: 0.85 });
    const seatRed = new THREE.MeshStandardMaterial({ color: '#9e1840', roughness: 0.62 });
    const seatGold = new THREE.MeshStandardMaterial({ color: '#e5b847', roughness: 0.6 });
    const roofMetal = new THREE.MeshStandardMaterial({ color: '#efe6d6', roughness: 0.42, metalness: 0.35 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#3b1523', roughness: 0.45, metalness: 0.6 });

    // Lower podium wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(118, 1.8, 1.2), concreteMat);
    wall.position.set(0, 0.9, baseZ - 0.4);
    wall.castShadow = true;
    wall.receiveShadow = true;
    standGroup.add(wall);

    // 11 tiered concrete steps + seat benches
    for (let t = 0; t < 11; t++) {
      const y = 1.6 + t * 0.68;
      const z = baseZ + 1.2 + t * 1.15;
      const step = new THREE.Mesh(new THREE.BoxGeometry(116, 0.72, 1.25), concreteMat);
      step.position.set(0, y - 0.35, z);
      step.receiveShadow = true;
      standGroup.add(step);

      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(114, 0.14, 0.55),
        t % 4 === 2 ? seatGold : seatRed
      );
      bench.position.set(0, y + 0.08, z);
      standGroup.add(bench);
    }

    // Back structural wall & VIP media press box
    const backZ = baseZ + 14.5;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(118, 12.5, 1.4), darkConcrete);
    backWall.position.set(0, 6.25, backZ);
    backWall.castShadow = true;
    standGroup.add(backWall);

    const vipGlass = new THREE.Mesh(
      new THREE.BoxGeometry(38, 2.8, 1.8),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.15,
        metalness: 0.85,
      })
    );
    vipGlass.position.set(0, 10.2, backZ - 1.2);
    standGroup.add(vipGlass);

    // Cantilevered Steel Roof Canopy over Main Grandstand
    const roof = new THREE.Mesh(new THREE.BoxGeometry(122, 0.45, 20), roofMetal);
    roof.position.set(0, 14.5, baseZ + 6.5);
    roof.rotation.x = 0.08;
    roof.castShadow = true;
    standGroup.add(roof);

    // Roof Fascia Signboard: "SUGATHADASA STADIUM • COLOMBO" (EN + SI)
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 1024;
    signCanvas.height = 140;
    const sCtx = signCanvas.getContext('2d')!;
    sCtx.fillStyle = '#171719';
    sCtx.fillRect(0, 0, 1024, 140);
    sCtx.fillStyle = '#8e1538';
    sCtx.fillRect(0, 0, 1024, 16);
    sCtx.fillStyle = '#e5b847';
    sCtx.fillRect(0, 124, 1024, 16);
    sCtx.fillStyle = '#f7f3e8';
    sCtx.font = '800 44px "Space Grotesk", Inter, sans-serif';
    sCtx.textAlign = 'center';
    sCtx.textBaseline = 'middle';
    sCtx.fillText('YAKA RUN  •  SUGATHADASA STADIUM  •  COLOMBO', 512, 56);
    sCtx.fillStyle = '#e5b847';
    sCtx.font = '700 28px "Noto Sans Sinhala", "Iskoola Pota", sans-serif';
    sCtx.fillText('සුගතදාස ක්‍රීඩාංගණය  •  කොළඹ', 512, 100);

    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const fascia = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 2.4),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
    );
    fascia.position.set(0, 13.7, baseZ - 3.4);
    fascia.rotation.y = Math.PI;
    standGroup.add(fascia);

    // Cantilever steel trusses & back support columns
    for (let x = -54; x <= 54; x += 13.5) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.7, 14.5, 0.9), steelMat);
      col.position.set(x, 7.25, backZ - 0.5);
      col.castShadow = true;
      standGroup.add(col);

      const truss = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, 19.5), steelMat);
      truss.position.set(x, 14.0, baseZ + 6.5);
      truss.rotation.x = 0.08;
      standGroup.add(truss);
    }

    this.root.add(standGroup);
  }

  private buildBowlStands(): void {
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#d8cbb7', roughness: 0.86 });
    const seatBlue = new THREE.MeshStandardMaterial({ color: '#8e1538', roughness: 0.68 });
    const baseR = TRACK_INNER_RADIUS + TRACK_LANE_COUNT * TRACK_LANE_WIDTH + 4.2;

    // Back Straight Stand (-Z)
    for (let t = 0; t < 8; t++) {
      const y = 1.4 + t * 0.65;
      const z = -(baseR + 0.8 + t * 1.12);
      const step = new THREE.Mesh(new THREE.BoxGeometry(96, 0.68, 1.2), concreteMat);
      step.position.set(0, y - 0.35, z);
      step.receiveShadow = true;
      this.root.add(step);

      const seat = new THREE.Mesh(new THREE.BoxGeometry(94, 0.12, 0.5), seatBlue);
      seat.position.set(0, y + 0.05, z);
      this.root.add(seat);
    }
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(98, 7.5, 1.2), concreteMat);
    backWall.position.set(0, 3.75, -(baseR + 10.2));
    this.root.add(backWall);

    // East & West Curved Bowl Tiers
    for (const side of [-1, 1]) {
      const cx = side * TRACK_HALF_STRAIGHT;
      for (let t = 0; t < 6; t++) {
        const rIn = baseR + t * 1.15;
        const rOut = rIn + 1.15;
        const y = 1.2 + t * 0.64;

        const arcGeo = new THREE.RingGeometry(
          rIn,
          rOut,
          28,
          1,
          side === 1 ? -Math.PI / 2 : Math.PI / 2,
          Math.PI
        );
        arcGeo.rotateX(-Math.PI / 2);
        const arc = new THREE.Mesh(arcGeo, t % 2 === 0 ? concreteMat : seatBlue);
        arc.position.set(cx, y, 0);
        this.root.add(arc);
      }

      // Outer bowl retaining wall
      const wallGeo = new THREE.CylinderGeometry(
        baseR + 7.2,
        baseR + 7.2,
        5.8,
        28,
        1,
        true,
        side === 1 ? 0 : Math.PI,
        Math.PI
      );
      const bowlWall = new THREE.Mesh(
        wallGeo,
        new THREE.MeshStandardMaterial({ color: '#6b2236', side: THREE.DoubleSide, roughness: 0.88 })
      );
      bowlWall.position.set(cx, 2.9, 0);
      this.root.add(bowlWall);
    }
  }

  private buildFloodlightTowers(weatherManager: WeatherManager): void {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.72, roughness: 0.35 });
    const housingMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.6 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: '#1e293b',
      emissiveIntensity: 0.1,
      roughness: 0.2,
    });

    const towerPositions: Array<[number, number]> = [
      [-64, 58],
      [64, 58],
      [-64, -56],
      [64, -56],
    ];
    const lights: THREE.SpotLight[] = [];

    towerPositions.forEach(([tx, tz]) => {
      const tower = new THREE.Group();
      tower.position.set(tx, 0, tz);
      tower.lookAt(0, 0, 0);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.05, 36, 8), steelMat);
      mast.position.y = 18;
      mast.castShadow = true;
      tower.add(mast);

      const headRack = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.6, 0.9), housingMat);
      headRack.position.set(0, 36.2, 0);
      headRack.rotation.x = 0.42;
      tower.add(headRack);

      for (let row = -1; row <= 1; row++) {
        for (let col = -2; col <= 2; col++) {
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.7, 0.3), bulbMat);
          lamp.position.set(col * 1.25, 36.2 + row * 1.0, 0.5);
          lamp.rotation.x = 0.42;
          tower.add(lamp);
        }
      }

      const spot = new THREE.SpotLight('#fff6e3', 0, 210, Math.PI / 3.4, 0.45, 1.1);
      spot.position.set(tx, 35, tz);
      spot.target.position.set(tx * 0.15, 0, tz * 0.1);
      this.scene.add(spot);
      this.scene.add(spot.target);
      lights.push(spot);

      this.root.add(tower);
    });

    weatherManager.registerFloodlights(lights, bulbMat);
  }

  private buildScoreboard(): void {
    this.scoreboardCanvas = document.createElement('canvas');
    this.scoreboardCanvas.width = 1024;
    this.scoreboardCanvas.height = 512;
    this.scoreboardCtx = this.scoreboardCanvas.getContext('2d')!;
    this.scoreboardTex = new THREE.CanvasTexture(this.scoreboardCanvas);
    this.scoreboardTex.colorSpace = THREE.SRGBColorSpace;

    const frameGroup = new THREE.Group();
    frameGroup.position.set(92, 13.5, 0);
    frameGroup.rotation.y = -Math.PI / 2;

    const supportMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.4 });
    [-8, 8].forEach((px) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 14, 10), supportMat);
      leg.position.set(px, -6.5, 0);
      frameGroup.add(leg);
    });

    const housing = new THREE.Mesh(new THREE.BoxGeometry(22, 11.4, 1.2), supportMat);
    frameGroup.add(housing);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(20.6, 10.2),
      new THREE.MeshBasicMaterial({ map: this.scoreboardTex })
    );
    screen.position.z = 0.65;
    frameGroup.add(screen);

    this.root.add(frameGroup);
  }

  public updateScoreboard(data: {
    headline: string;
    timerText: string;
    subline: string;
    speedText: string;
  }): void {
    const ctx = this.scoreboardCtx;
    ctx.fillStyle = '#060c1a';
    ctx.fillRect(0, 0, 1024, 512);

    // Top Sri Lankan maroon & gold header bar
    ctx.fillStyle = '#8d153a';
    ctx.fillRect(0, 0, 1024, 78);
    ctx.fillStyle = '#f5b301';
    ctx.fillRect(0, 74, 1024, 6);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(data.headline, 512, 50);

    // Large LED Race Timer
    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 176px monospace';
    ctx.fillText(data.timerText, 512, 275);

    // Subline & Speed
    ctx.fillStyle = '#f5b301';
    ctx.font = '800 42px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(data.subline, 56, 445);

    ctx.fillStyle = '#34d399';
    ctx.textAlign = 'right';
    ctx.fillText(data.speedText, 968, 445);

    this.scoreboardTex.needsUpdate = true;
  }

  private buildLedBoards(): void {
    this.ledCanvas = document.createElement('canvas');
    this.ledCanvas.width = 1024;
    this.ledCanvas.height = 128;
    this.ledCtx = this.ledCanvas.getContext('2d')!;
    this.ledTex = new THREE.CanvasTexture(this.ledCanvas);
    this.ledTex.wrapS = THREE.RepeatWrapping;
    this.ledTex.colorSpace = THREE.SRGBColorSpace;

    const ledMat = new THREE.MeshBasicMaterial({ map: this.ledTex });
    this.drawLedBoardTexture();
    const baseZ = TRACK_INNER_RADIUS + TRACK_LANE_COUNT * TRACK_LANE_WIDTH + 2.4;

    const boardFront = new THREE.Mesh(new THREE.BoxGeometry(108, 1.05, 0.25), ledMat);
    boardFront.position.set(0, 0.55, baseZ);
    this.root.add(boardFront);

    const boardBack = new THREE.Mesh(new THREE.BoxGeometry(92, 1.05, 0.25), ledMat);
    boardBack.position.set(0, 0.55, -baseZ);
    this.root.add(boardBack);
  }

  private drawLedBoardTexture(): void {
    const ctx = this.ledCtx;
    ctx.fillStyle = '#171719';
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = '#8e1538';
    ctx.fillRect(0, 0, 1024, 10);
    ctx.fillStyle = '#e5b847';
    ctx.fillRect(0, 118, 1024, 10);
    ctx.fillStyle = '#f7f3e8';
    ctx.font = '800 44px "Space Grotesk", Inter, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'YAKA RUN  •  SUGATHADASA SPRINT  •  COLOMBO  •  YOUR HANDS. YOUR SPEED. YOUR VICTORY.  •  ',
      24,
      66
    );
    this.ledTex.needsUpdate = true;
  }

  private updateLedBoards(dt: number): void {
    this.ledScroll = (this.ledScroll + dt * 0.14) % 1;
    this.ledTex.offset.x = this.ledScroll;
  }

  private buildTracksideOfficialsAndProps(): void {
    const suitMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#8d5b3e', roughness: 0.6 });
    const blazerRed = new THREE.MeshStandardMaterial({ color: '#9f1239', roughness: 0.65 });

    const createOfficial = (x: number, z: number, yaw: number, withRaiseArm = false) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = yaw;
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.85, 8), suitMat);
      legs.position.y = 0.425;
      g.add(legs);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.52, 0.22), blazerRed);
      torso.position.y = 1.1;
      g.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), skinMat);
      head.position.y = 1.5;
      g.add(head);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.1), shirtMat);
      arm.position.set(0.26, 1.15, 0);
      if (withRaiseArm) {
        arm.geometry.translate(0, -0.2, 0);
        arm.position.set(0.26, 1.35, 0);
        this.starterArm = arm;
      }
      g.add(arm);
      this.root.add(g);
    };

    // Starter official near 100m start & finish judges
    createOfficial(FINISH_LINE_X - 101.5, TRACK_INNER_RADIUS - 1.8, 0.3, true);
    createOfficial(FINISH_LINE_X + 0.8, TRACK_INNER_RADIUS - 2.0, 0.0, false);
    createOfficial(FINISH_LINE_X + 0.8, TRACK_INNER_RADIUS + 11.2, Math.PI, false);

    // Distance markers (20m, 40m, 60m, 80m) along inner curb
    [20, 40, 60, 80].forEach((m) => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 128, 64);
      ctx.fillStyle = '#fbbf24';
      ctx.font = '900 38px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${m}M`, 64, 34);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.42, 0.35),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      cube.position.set(FINISH_LINE_X - 100 + m, 0.22, TRACK_INNER_RADIUS - 0.85);
      this.root.add(cube);
    });

    // Stacked trackside hurdles near infield edge
    const hurdleMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4 });
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.08), hurdleMat);
      bar.position.set(-28 + i * 1.4, 0.85, TRACK_INNER_RADIUS - 3.6);
      this.root.add(bar);
    }
  }

  public setStarterSignal(raised: boolean): void {
    if (this.starterArm) {
      this.starterArm.rotation.z = raised ? 2.65 : 0.1;
    }
  }

  private buildFlags(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.3 });
    const texLoader = new THREE.TextureLoader();
    const slFlagTex = texLoader.load('./assets/sri-lanka-flag.png');
    slFlagTex.colorSpace = THREE.SRGBColorSpace;
    slFlagTex.anisotropy = 8;

    const slFlagMat = new THREE.MeshStandardMaterial({
      map: slFlagTex,
      side: THREE.DoubleSide,
      roughness: 0.58,
    });
    const bannerColors = ['#8e1538', '#e5b847', '#286b46'];

    const addFlagMast = (x: number, baseY: number, z: number, height: number, useNationalFlag: boolean, phase: number) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, height, 8), poleMat);
      pole.position.set(x, baseY + height / 2, z);
      this.root.add(pole);

      // Authentic 2:1 aspect ratio for Sri Lanka National Flag
      const flagGeo = new THREE.PlaneGeometry(2.6, 1.3, 12, 4);
      flagGeo.translate(1.3, 0, 0);
      const mat = useNationalFlag
        ? slFlagMat
        : new THREE.MeshStandardMaterial({
            color: bannerColors[Math.floor(phase) % bannerColors.length],
            side: THREE.DoubleSide,
            roughness: 0.65,
          });
      const flagMesh = new THREE.Mesh(flagGeo, mat);
      flagMesh.position.set(x, baseY + height - 0.75, z);
      this.root.add(flagMesh);

      this.flags.push({
        mesh: flagMesh,
        basePositions: Float32Array.from(flagGeo.attributes.position.array),
        phase,
      });
    };

    // Upper Back Stand Flag Row (alternating accurate Sri Lankan Lion Flags & heritage banners)
    for (let i = 0; i < 10; i++) {
      const x = -48 + i * 10.6;
      const z = -(TRACK_INNER_RADIUS + TRACK_LANE_COUNT * TRACK_LANE_WIDTH + 14.8);
      addFlagMast(x, 6.8, z, 7.2, i % 2 === 0, i * 0.75);
    }

    // Main Grandstand Roof Sri Lankan Flags (prominently visible from track & cameras)
    [-26, 0, 26].forEach((x, idx) => {
      const roofZ = TRACK_INNER_RADIUS + TRACK_LANE_COUNT * TRACK_LANE_WIDTH + 8.5;
      addFlagMast(x, 14.6, roofZ, 6.4, true, idx * 1.1);
    });

    // Ceremonial Sri Lankan National Flags flanking the 100m Start & Finish Line
    addFlagMast(FINISH_LINE_X - 99.5, 0, TRACK_INNER_RADIUS - 3.0, 8.2, true, 0.2);
    addFlagMast(FINISH_LINE_X + 3.5, 0, TRACK_INNER_RADIUS - 3.2, 8.8, true, 0.8);
    addFlagMast(FINISH_LINE_X + 3.5, 0, TRACK_INNER_RADIUS + TRACK_LANE_COUNT * TRACK_LANE_WIDTH + 2.6, 8.8, true, 1.6);
  }

  private buildColomboBackdrop(): void {
    // Tropical Coconut Palms & Rain Trees around stadium perimeter
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4f3a', roughness: 0.9 });
    const frondMat = new THREE.MeshStandardMaterial({ color: '#1e6b34', roughness: 0.75, side: THREE.DoubleSide });

    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * Math.PI * 2;
      const dist = 104 + (i % 3) * 14;
      const px = Math.cos(ang) * (dist + 18);
      const pz = Math.sin(ang) * dist;

      const palm = new THREE.Group();
      palm.position.set(px, 0, pz);
      const h = 11 + (i % 4) * 2.5;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, h, 7), trunkMat);
      trunk.position.y = h / 2;
      trunk.rotation.z = ((i % 2 === 0 ? 1 : -1) * 0.08);
      palm.add(trunk);

      const crown = new THREE.Group();
      crown.position.set(((i % 2 === 0 ? -1 : 1) * h * 0.08), h, 0);
      for (let f = 0; f < 7; f++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.65, 4.2, 4), frondMat);
        frond.rotation.z = Math.PI * 0.36;
        frond.rotation.y = (f / 7) * Math.PI * 2;
        frond.position.y = 0.2;
        crown.add(frond);
      }
      palm.add(crown);
      this.palmCrowns.push(crown);
      this.root.add(palm);
    }

    // Subtle distant Colombo city skyline blocks (warm sandstone & terracotta tones)
    const bldgMat = new THREE.MeshStandardMaterial({ color: '#9c8b78', roughness: 0.78 });
    for (let i = 0; i < 22; i++) {
      const ang = (i / 22) * Math.PI * 2;
      const r = 215 + (i % 4) * 30;
      const bh = 18 + (i % 7) * 9;
      const bw = 12 + (i % 3) * 6;
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw), bldgMat);
      b.position.set(Math.cos(ang) * r, bh / 2 - 1, Math.sin(ang) * r);
      this.root.add(b);
    }
  }

  private buildDustPool(): void {
    const geo = new THREE.SphereGeometry(0.08, 6, 5);
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#c96f5b',
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.dustPool.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.45,
      });
    }
  }

  public spawnFootstepDust(pos: THREE.Vector3, intensity: number): void {
    if (intensity < 0.45) return;
    const p = this.dustPool.find((d) => !d.mesh.visible);
    if (!p) return;
    p.mesh.position.set(pos.x, 0.07, pos.z);
    p.mesh.scale.setScalar(0.6 + intensity * 0.9);
    p.mesh.visible = true;
    p.life = 0;
    p.maxLife = 0.35 + Math.random() * 0.2;
    p.vel.set((Math.random() - 0.5) * 0.9, 0.55 + intensity * 0.65, (Math.random() - 0.5) * 0.9);
  }

  public update(dt: number, weather: WeatherState): void {
    this.elapsed += dt;
    this.updateLedBoards(dt);

    // Animate waving flags
    const windStr = 0.35 + weather.windSpeed * 0.14;
    for (const flag of this.flags) {
      const pos = flag.mesh.geometry.attributes.position;
      const base = flag.basePositions;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const flex = Math.max(0, bx / 2.2);
        const wave = Math.sin(this.elapsed * (4.5 + weather.windSpeed) - bx * 2.2 + flag.phase) * 0.28 * flex * windStr;
        const flutter = Math.cos(this.elapsed * 7.2 - by * 1.5 + flag.phase) * 0.08 * flex;
        pos.setZ(i, wave + flutter);
      }
      pos.needsUpdate = true;
    }

    // Sway palm crowns gently
    this.palmCrowns.forEach((crown, idx) => {
      crown.rotation.z = Math.sin(this.elapsed * 1.6 + idx) * 0.04 * (1 + weather.windSpeed * 0.2);
    });

    // Update dust particles
    for (const p of this.dustPool) {
      if (!p.mesh.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.position.x += weather.windDirection.x * weather.windSpeed * 0.15 * dt;
      p.mesh.position.z += weather.windDirection.y * weather.windSpeed * 0.15 * dt;
      p.mesh.scale.addScalar(dt * 1.4);
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - p.life / p.maxLife) * 0.42;
    }
  }
}
