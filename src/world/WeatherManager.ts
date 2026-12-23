import * as THREE from 'three';
import { GraphicsQuality, WeatherPreset } from '../types/game';

export interface WeatherState {
  preset: WeatherPreset;
  windDirection: THREE.Vector2;
  windSpeed: number; // m/s
  sunDirection: THREE.Vector3;
  isNight: boolean;
}

interface PresetConfig {
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  windBase: number;
  cloudOpacity: number;
  cloudColor: string;
  floodlightsOn: boolean;
  exposure: number;
}

const PRESETS: Record<WeatherPreset, PresetConfig> = {
  sunny_afternoon: {
    skyTop: '#1d6fd6',
    skyHorizon: '#9fd3f7',
    fogColor: '#b7dcf4',
    fogDensity: 0.0022,
    sunColor: '#fff5e0',
    sunIntensity: 2.85,
    hemiSky: '#87cefa',
    hemiGround: '#544637',
    hemiIntensity: 0.95,
    sunElevationDeg: 52,
    sunAzimuthDeg: 215,
    windBase: 3.4,
    cloudOpacity: 0.72,
    cloudColor: '#ffffff',
    floodlightsOn: false,
    exposure: 1.05,
  },
  warm_morning: {
    skyTop: '#3b82c4',
    skyHorizon: '#fbd3a3',
    fogColor: '#f3d7b8',
    fogDensity: 0.0031,
    sunColor: '#ffd296',
    sunIntensity: 2.35,
    hemiSky: '#fde68a',
    hemiGround: '#524034',
    hemiIntensity: 0.85,
    sunElevationDeg: 22,
    sunAzimuthDeg: 115,
    windBase: 2.2,
    cloudOpacity: 0.65,
    cloudColor: '#fff4e6',
    floodlightsOn: false,
    exposure: 1.02,
  },
  cloudy: {
    skyTop: '#64748b',
    skyHorizon: '#cbd5e1',
    fogColor: '#b8c4d0',
    fogDensity: 0.0038,
    sunColor: '#e2e8f0',
    sunIntensity: 1.35,
    hemiSky: '#cbd5e1',
    hemiGround: '#475569',
    hemiIntensity: 1.25,
    sunElevationDeg: 45,
    sunAzimuthDeg: 195,
    windBase: 5.4,
    cloudOpacity: 0.92,
    cloudColor: '#cbd5e1',
    floodlightsOn: false,
    exposure: 1.0,
  },
  evening_lights: {
    skyTop: '#070c1e',
    skyHorizon: '#1e294a',
    fogColor: '#131d36',
    fogDensity: 0.0032,
    sunColor: '#94a3b8',
    sunIntensity: 0.42,
    hemiSky: '#334155',
    hemiGround: '#1e293b',
    hemiIntensity: 0.55,
    sunElevationDeg: 12,
    sunAzimuthDeg: 250,
    windBase: 2.8,
    cloudOpacity: 0.35,
    cloudColor: '#334155',
    floodlightsOn: true,
    exposure: 1.18,
  },
};

export class WeatherManager {
  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private floodlights: THREE.SpotLight[] = [];
  private floodlightMat: THREE.MeshStandardMaterial | null = null;

  private skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private cloudGroup: THREE.Group;
  private cloudMat: THREE.MeshStandardMaterial;

  private currentPreset: WeatherPreset = 'sunny_afternoon';
  private windAngle = 0.45;
  private windSpeed = 3.2;
  private elapsed = 0;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene;
    this.renderer = renderer;

    this.hemiLight = new THREE.HemisphereLight('#87cefa', '#4b3f33', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff5e0', 2.8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 320;
    this.sunLight.shadow.camera.left = -95;
    this.sunLight.shadow.camera.right = 95;
    this.sunLight.shadow.camera.top = 75;
    this.sunLight.shadow.camera.bottom = -75;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // Subtle cool bounce fill light
    this.fillLight = new THREE.DirectionalLight('#b5d4ff', 0.45);
    this.fillLight.position.set(-60, 45, -70);
    this.scene.add(this.fillLight);

    // Gradient sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#1d6fd6') },
        bottomColor: { value: new THREE.Color('#9fd3f7') },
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
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t = pow(max(h, 0.0), 0.55);
          gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(520, 28, 18), this.skyMat);
    this.scene.add(this.skyMesh);

    // Moving tropical clouds
    this.cloudGroup = new THREE.Group();
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
    });
    this.buildClouds();
    this.scene.add(this.cloudGroup);

    this.applyPreset('sunny_afternoon');
  }

  private buildClouds(): void {
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    for (let i = 0; i < 24; i++) {
      const cluster = new THREE.Group();
      const angle = (i / 24) * Math.PI * 2;
      const dist = 160 + (i % 4) * 55;
      cluster.position.set(
        Math.cos(angle) * dist,
        92 + (i % 5) * 14,
        Math.sin(angle) * dist
      );
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const mesh = new THREE.Mesh(puffGeo, this.cloudMat);
        mesh.position.set((p - 1) * 9, (p % 2) * 3, (p - 1) * 3);
        mesh.scale.set(14 + (p % 2) * 6, 6 + (p % 3) * 2, 10 + (p % 2) * 5);
        cluster.add(mesh);
      }
      this.cloudGroup.add(cluster);
    }
  }

  registerFloodlights(lights: THREE.SpotLight[], bulbMat: THREE.MeshStandardMaterial): void {
    this.floodlights = lights;
    this.floodlightMat = bulbMat;
    this.applyPreset(this.currentPreset);
  }

  applyQuality(quality: GraphicsQuality): void {
    const shadowSize =
      quality === 'ultra' ? 2048 : quality === 'high' ? 1536 : quality === 'medium' ? 1024 : 512;
    this.sunLight.castShadow = quality !== 'low';
    if (this.sunLight.shadow.mapSize.width !== shadowSize) {
      this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.cloudGroup.visible = quality !== 'low';
  }

  applyPreset(preset: WeatherPreset): void {
    this.currentPreset = preset;
    const cfg = PRESETS[preset];

    this.skyMat.uniforms.topColor.value.set(cfg.skyTop);
    this.skyMat.uniforms.bottomColor.value.set(cfg.skyHorizon);
    this.scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);

    this.sunLight.color.set(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.hemiLight.color.set(cfg.hemiSky);
    this.hemiLight.groundColor.set(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;

    const elev = THREE.MathUtils.degToRad(cfg.sunElevationDeg);
    const azim = THREE.MathUtils.degToRad(cfg.sunAzimuthDeg);
    const sunDist = 145;
    this.sunLight.position.set(
      Math.cos(elev) * Math.cos(azim) * sunDist,
      Math.sin(elev) * sunDist,
      Math.cos(elev) * Math.sin(azim) * sunDist
    );

    this.cloudMat.color.set(cfg.cloudColor);
    this.cloudMat.opacity = cfg.cloudOpacity;
    this.renderer.toneMappingExposure = cfg.exposure;

    this.floodlights.forEach((light) => {
      light.intensity = cfg.floodlightsOn ? 180 : 0;
    });
    if (this.floodlightMat) {
      this.floodlightMat.emissive.set(cfg.floodlightsOn ? '#fff8dc' : '#1e293b');
      this.floodlightMat.emissiveIntensity = cfg.floodlightsOn ? 3.2 : 0.1;
    }
  }

  update(dt: number): WeatherState {
    this.elapsed += dt;
    const cfg = PRESETS[this.currentPreset];

    // Gentle organic wind gusts
    this.windAngle = 0.4 + Math.sin(this.elapsed * 0.14) * 0.25;
    this.windSpeed = cfg.windBase + Math.sin(this.elapsed * 0.55) * 0.9 + Math.cos(this.elapsed * 1.1) * 0.4;

    const dirX = Math.cos(this.windAngle);
    const dirZ = Math.sin(this.windAngle);

    // Move clouds smoothly with wind
    const driftSpeed = this.windSpeed * 0.45;
    for (const cluster of this.cloudGroup.children) {
      cluster.position.x += dirX * driftSpeed * dt;
      cluster.position.z += dirZ * driftSpeed * dt;
      if (cluster.position.x > 290) cluster.position.x = -290;
      if (cluster.position.x < -290) cluster.position.x = 290;
      if (cluster.position.z > 290) cluster.position.z = -290;
      if (cluster.position.z < -290) cluster.position.z = 290;
    }

    return {
      preset: this.currentPreset,
      windDirection: new THREE.Vector2(dirX, dirZ),
      windSpeed: this.windSpeed,
      sunDirection: this.sunLight.position.clone().normalize(),
      isNight: this.currentPreset === 'evening_lights',
    };
  }

  getPreset(): WeatherPreset {
    return this.currentPreset;
  }
}
