import * as THREE from 'three';

export type LightingMode = 'day' | 'sunset' | 'night';

export interface EnvironmentRig {
  skyDome: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fog: THREE.FogExp2;
  setLightingMode: (mode: LightingMode) => void;
  updateSunTarget: (x: number, z: number, dt?: number) => void;
  dispose: () => void;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDirection;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldDirection = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform float uNightFactor;
  uniform float uTime;
  varying vec3 vWorldDirection;

  float hash31(vec3 p) {
    p = fract(p * vec3(443.8975, 397.2973, 491.1871));
    p += dot(p, p.yxz + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise2(p);
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDirection);
    float h = dir.y;

    float upperMix = pow(clamp(h, 0.0, 1.0), 0.54);
    vec3 sky = mix(uHorizonColor, uZenithColor, upperMix);

    float lowerMix = smoothstep(0.0, -0.25, h);
    sky = mix(sky, uGroundColor, lowerMix);

    float sunDot = max(dot(dir, normalize(uSunDirection)), 0.0);
    float sunHalo = pow(sunDot, 10.0) * 0.26 + pow(sunDot, 220.0) * 0.85;
    sky += uSunColor * sunHalo;

    // Soft atmospheric high-altitude cloud wisps
    if (h > 0.03) {
      vec2 cloudUv = dir.xz / (h + 0.18) * 1.4 + vec2(uTime * 0.009, uTime * 0.004);
      float n = fbm(cloudUv);
      float cloudMask = smoothstep(0.54, 0.82, n) * smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.65, 0.96, h));
      vec3 cloudCol = mix(uHorizonColor * 1.06, uSunColor * 1.05, pow(sunDot, 3.0) * 0.65 + 0.2);
      float nightDim = mix(0.32, 0.08, uNightFactor);
      sky = mix(sky, cloudCol, cloudMask * nightDim);
    }

    if (uNightFactor > 0.05 && h > 0.04) {
      vec3 cell = floor(dir * 260.0);
      float rnd = hash31(cell);
      if (rnd > 0.992) {
        float starFade = smoothstep(0.04, 0.35, h) * uNightFactor;
        float brightness = (rnd - 0.992) / 0.008;
        sky += vec3(0.75, 0.85, 1.0) * (0.35 + brightness * 0.65) * starFade;
      }
    }

    gl_FragColor = vec4(sky, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const LIGHTING_PRESETS: Record<
  LightingMode,
  {
    zenith: string;
    horizon: string;
    ground: string;
    sunColor: string;
    sunLightColor: string;
    sunIntensity: number;
    sunDir: [number, number, number];
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    rimColor: string;
    rimIntensity: number;
    fogDensity: number;
    envIntensity: number;
    nightFactor: number;
  }
> = {
  day: {
    zenith: '#1e5aa8',
    horizon: '#c7dff2',
    ground: '#8ea4b8',
    sunColor: '#fff1d6',
    sunLightColor: '#fff3de',
    sunIntensity: 2.3,
    sunDir: [0.55, 0.72, 0.42],
    hemiSky: '#90c8ff',
    hemiGround: '#3b4252',
    hemiIntensity: 0.82,
    rimColor: '#7db8ff',
    rimIntensity: 0.58,
    fogDensity: 0.0044,
    envIntensity: 1.0,
    nightFactor: 0.0,
  },
  sunset: {
    zenith: '#251e59',
    horizon: '#fb923c',
    ground: '#4c1d95',
    sunColor: '#fed7aa',
    sunLightColor: '#fdba74',
    sunIntensity: 2.35,
    sunDir: [0.68, 0.34, -0.65],
    hemiSky: '#fda4af',
    hemiGround: '#312e81',
    hemiIntensity: 0.72,
    rimColor: '#a78bfa',
    rimIntensity: 0.72,
    fogDensity: 0.0046,
    envIntensity: 0.62,
    nightFactor: 0.0,
  },
  night: {
    zenith: '#0c1833',
    horizon: '#1e3561',
    ground: '#0f172a',
    sunColor: '#bae6fd',
    sunLightColor: '#7dd3fc',
    sunIntensity: 0.75,
    sunDir: [-0.45, 0.78, 0.42],
    hemiSky: '#3b82f6',
    hemiGround: '#090f1d',
    hemiIntensity: 0.4,
    rimColor: '#60a5fa',
    rimIntensity: 0.78,
    fogDensity: 0.0045,
    envIntensity: 0.25,
    nightFactor: 1.0,
  },
};

export function createAtmosphericEnvironment(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
): EnvironmentRig {
  const initial = LIGHTING_PRESETS.day;
  const horizonColor = new THREE.Color(initial.horizon);
  const zenithColor = new THREE.Color(initial.zenith);
  const groundFadeColor = new THREE.Color(initial.ground);
  const sunColor = new THREE.Color(initial.sunColor);
  const sunDirection = new THREE.Vector3(...initial.sunDir).normalize();
  const nightFactor = { value: initial.nightFactor };
  const skyTime = { value: 0 };

  const skyGeo = new THREE.SphereGeometry(420, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenithColor: { value: zenithColor },
      uHorizonColor: { value: horizonColor },
      uGroundColor: { value: groundFadeColor },
      uSunDirection: { value: sunDirection },
      uSunColor: { value: sunColor },
      uNightFactor: nightFactor,
      uTime: skyTime,
    },
  });

  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  const fog = new THREE.FogExp2(horizonColor.getHex(), initial.fogDensity);
  scene.fog = fog;
  scene.background = horizonColor.clone();
  scene.environmentIntensity = initial.envIntensity;

  const hemiLight = new THREE.HemisphereLight(
    initial.hemiSky,
    initial.hemiGround,
    initial.hemiIntensity,
  );
  hemiLight.position.set(0, 80, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(initial.sunLightColor, initial.sunIntensity);
  sunLight.position.copy(sunDirection).multiplyScalar(140);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.width = isSoftwareGl ? 512 : 1024;
  sunLight.shadow.mapSize.height = isSoftwareGl ? 512 : 1024;

  const shadowExtent = 64;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 280;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;

  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight(initial.rimColor, initial.rimIntensity);
  rimLight.position.set(-80, 45, -70);
  scene.add(rimLight);

  let lastTargetX = 34;
  let lastTargetZ = -35;

  const updateSunTarget = (x: number, z: number, dt = 0) => {
    skyTime.value += dt;
    lastTargetX = x;
    lastTargetZ = z;
    const snap = 2;
    const sx = Math.round(x / snap) * snap;
    const sz = Math.round(z / snap) * snap;
    sunLight.target.position.set(sx, 0, sz);
    sunLight.position.set(
      sx + sunDirection.x * 140,
      sunDirection.y * 140,
      sz + sunDirection.z * 140,
    );
    sunLight.target.updateMatrixWorld();
    skyDome.position.set(x, 0, z);
  };

  const setLightingMode = (mode: LightingMode) => {
    const p = LIGHTING_PRESETS[mode];
    zenithColor.set(p.zenith);
    horizonColor.set(p.horizon);
    groundFadeColor.set(p.ground);
    sunColor.set(p.sunColor);
    sunDirection.set(...p.sunDir).normalize();
    nightFactor.value = p.nightFactor;

    fog.color.copy(horizonColor);
    fog.density = p.fogDensity;
    scene.environmentIntensity = p.envIntensity;
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(horizonColor);
    }

    hemiLight.color.set(p.hemiSky);
    hemiLight.groundColor.set(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    sunLight.color.set(p.sunLightColor);
    sunLight.intensity = p.sunIntensity;

    rimLight.color.set(p.rimColor);
    rimLight.intensity = p.rimIntensity;

    updateSunTarget(lastTargetX, lastTargetZ);
  };

  const dispose = () => {
    skyGeo.dispose();
    skyMat.dispose();
    scene.remove(skyDome, hemiLight, sunLight, sunLight.target, rimLight);
  };

  return {
    skyDome,
    sunLight,
    rimLight,
    hemiLight,
    fog,
    setLightingMode,
    updateSunTarget,
    dispose,
  };
}
