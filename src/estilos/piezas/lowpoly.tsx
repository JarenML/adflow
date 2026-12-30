/**
 * Estilo Low poly (§36 del playbook): un mundo 3D de polígonos planos como un juego de los 90, a media
 * resolución con píxeles duros. Robly en bloques recorre el mundo; los logros son objetos que giran.
 *   <Mundo camara w? h? pixel? cielo?>…</Mundo>  la escena 3D: cielo en degradado, niebla, luz de sol y la
 *                                                 cámara (camara: { de: [x,y,z], a?: [x,y,z], mira: [x,y,z] },
 *                                                 que va de «de» a «a» en la escena); los hijos son 3D
 *   <Terreno tam? alto? semilla? />                el suelo de colinas facetadas, plano al centro
 *   <Arbol x z alto? />  <Roca x z tam? />  <Nube x y z tam? />
 *   <Tienda x z letrero? color? luz? rot? />       el local con techo de pirámide, ventana que brilla y letrero
 *   <Robly x z desde? pose? a? hasta? rot? />      Robly en bloques: parado | camina | saluda | salta;
 *                                                 con a = [x, z] y hasta camina hasta ahí
 *   <Gira x y z tipo desde? />                     el coleccionable que flota y gira: moneda | estrella |
 *                                                 corazon | check; entra creciendo con un salto
 *   <Titulo90 texto y desde tam? />                el título cromado de época (HTML, encima del Mundo)
 */
import React, { useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/google-fonts/RussoOne';

export const NOVENTA = loadFont('normal', { weights: ['400'], subsets: ['latin', 'latin-ext'] }).fontFamily;
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const hash = (n: number) => { const x = Math.sin(n * 45.164) * 43758.5453; return x - Math.floor(x); };
type V3 = [number, number, number];
const plano = (color: string, extra: Partial<THREE.MeshLambertMaterialParameters> = {}) => <meshLambertMaterial color={color} flatShading {...extra} />;

const Camara: React.FC<{ de: V3; a?: V3; mira: V3 }> = ({ de, a, mira }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { camera } = useThree();
  const p = interpolate(f, [0, durationInFrames], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const fin = a ?? de;
  camera.position.set(de[0] + (fin[0] - de[0]) * p, de[1] + (fin[1] - de[1]) * p, de[2] + (fin[2] - de[2]) * p);
  camera.lookAt(...mira);
  return null;
};

export const Mundo: React.FC<{ camara: { de: V3; a?: V3; mira: V3 }; w?: number; h?: number; pixel?: number; cielo?: [string, string]; children: React.ReactNode }> = ({ camara, w = 720, h = 1280, pixel = 2, cielo = ['#4a9be8', '#d8eefc'], children }) => (
  <AbsoluteFill style={{ background: `linear-gradient(${cielo[0]}, ${cielo[1]} 70%)`, imageRendering: 'pixelated' }}>
    <div style={{ width: w / pixel, height: h / pixel, transform: `scale(${pixel})`, transformOrigin: '0 0' }}>
      <ThreeCanvas width={w / pixel} height={h / pixel} camera={{ fov: 50, near: 0.1, far: 200, position: camara.de }} gl={{ antialias: false, alpha: true }}>
        <fog attach="fog" args={[cielo[1], 18, 60]} />
        <hemisphereLight args={['#dff1ff', '#5c7a3a', 0.9]} />
        <directionalLight position={[6, 10, 4]} intensity={1.6} />
        <Camara {...camara} />
        {children}
      </ThreeCanvas>
    </div>
  </AbsoluteFill>
);

export const Terreno: React.FC<{ tam?: number; alto?: number; semilla?: number }> = ({ tam = 80, alto = 2.6, semilla = 3 }) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(tam, tam, 26, 26);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const d = Math.min(1, Math.max(0, (Math.hypot(x, z) - 6) / 14)); // flat in the middle, hills around
      pos.setY(i, (hash(i * 1.7 + semilla) * 0.5 + 0.5 * Math.sin(x * 0.35 + semilla) * Math.cos(z * 0.3)) * alto * d * 1.6);
    }
    const flat = g.toNonIndexed();
    const p = flat.attributes.position, colores: number[] = [];
    for (let t = 0; t < p.count; t += 3) {
      const y = (p.getY(t) + p.getY(t + 1) + p.getY(t + 2)) / 3;
      const c = new THREE.Color(y > alto * 1.1 ? '#8aa05a' : y > 0.4 ? '#5fa045' : hash(t) > 0.5 ? '#6db84c' : '#64ad46');
      for (let k = 0; k < 3; k++) colores.push(c.r, c.g, c.b);
    }
    flat.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3));
    flat.computeVertexNormals();
    return flat;
  }, [tam, alto, semilla]);
  return <mesh geometry={geo}><meshLambertMaterial vertexColors flatShading /></mesh>;
};

export const Arbol: React.FC<{ x: number; z: number; alto?: number }> = ({ x, z, alto = 1 }) => {
  const f = useCurrentFrame();
  const m = Math.sin(f / 20 + x) * 0.03;
  return (
    <group position={[x, 0, z]} scale={alto} rotation={[m, 0, m]}>
      <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[0.15, 0.2, 1, 5]} />{plano('#7a5230')}</mesh>
      <mesh position={[0, 1.5, 0]}><coneGeometry args={[0.9, 1.6, 5]} />{plano('#2f8a3e')}</mesh>
      <mesh position={[0, 2.3, 0]}><coneGeometry args={[0.65, 1.3, 5]} />{plano('#3aa04a')}</mesh>
    </group>
  );
};

export const Roca: React.FC<{ x: number; z: number; tam?: number }> = ({ x, z, tam = 0.6 }) => (
  <mesh position={[x, tam * 0.3, z]} scale={[tam, tam * 0.7, tam]} rotation={[0, x, 0]}><icosahedronGeometry args={[1, 0]} />{plano('#9a9a8e')}</mesh>
);

export const Nube: React.FC<{ x: number; y: number; z: number; tam?: number }> = ({ x, y, z, tam = 1 }) => {
  const f = useCurrentFrame();
  return (
    <group position={[x + f * 0.01, y, z]} scale={tam}>
      {[[0, 0, 0, 1], [1, -0.1, 0.2, 0.75], [-1, -0.15, 0, 0.7], [0.4, 0.4, -0.2, 0.65]].map(([cx, cy, cz, r], i) => (
        <mesh key={i} position={[cx, cy, cz]} scale={r}><icosahedronGeometry args={[1, 0]} />{plano('#ffffff', { emissive: '#bfd9ee' })}</mesh>
      ))}
    </group>
  );
};

const textura = (texto: string, fondo: string, tinta: string) => {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 32; // low resolution on purpose: it reads 90s
  const g = cv.getContext('2d')!;
  g.fillStyle = fondo; g.fillRect(0, 0, 128, 32);
  g.fillStyle = tinta; g.font = 'bold 20px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(texto, 64, 17);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

export const Tienda: React.FC<{ x: number; z: number; letrero?: string; color?: string; luz?: number; rot?: number }> = ({ x, z, letrero = 'TIENDA', color = '#e8d9b0', luz = 1, rot = 0 }) => {
  const tex = useMemo(() => textura(letrero, '#c0392b', '#fff6d0'), [letrero]);
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, 1.1, 0]}><boxGeometry args={[3, 2.2, 2.4]} />{plano(color)}</mesh>
      <mesh position={[0, 2.85, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[2.4, 1.3, 4]} />{plano('#b5482f')}</mesh>
      <mesh position={[0.75, 0.75, 1.21]}><boxGeometry args={[0.8, 1.5, 0.05]} />{plano('#6b4a2e')}</mesh>
      <mesh position={[-0.65, 1.15, 1.21]}><boxGeometry args={[1.1, 0.8, 0.05]} /><meshLambertMaterial color="#ffd27a" emissive="#ffb84a" emissiveIntensity={0.3 + 0.7 * luz} /></mesh>
      <mesh position={[0, 2.05, 1.25]}><boxGeometry args={[2.2, 0.5, 0.08]} /><meshBasicMaterial map={tex} /></mesh>
    </group>
  );
};

export const Robly: React.FC<{ x: number; z: number; desde?: number; pose?: 'parado' | 'camina' | 'saluda' | 'salta'; a?: [number, number]; hasta?: number; rot?: number }> = ({ x, z, desde = 0, pose = 'parado', a, hasta, rot }) => {
  const f = useCurrentFrame();
  const t = Math.max(0, f - desde);
  const anda = a !== undefined && hasta !== undefined && f >= desde && f < hasta;
  const k = a !== undefined && hasta !== undefined ? interpolate(f, [desde, hasta], [0, 1], clamp) : 0;
  const px = a ? x + (a[0] - x) * k : x, pz = a ? z + (a[1] - z) * k : z;
  const modo = anda ? 'camina' : pose;
  const s = Math.sin(t / 3.2);
  const bob = modo === 'camina' ? Math.abs(s) * 0.08 : Math.sin(t / 10) * 0.03;
  const salto = modo === 'salta' ? Math.abs(Math.sin(t / 5)) * 0.8 : 0;
  const giro = rot ?? (a ? Math.atan2(a[0] - x, a[1] - z) : 0);
  // Per arm (l = -1 left, 1 right): swing forward (x axis) and raise to the side (z axis).
  const sube = (l: number) => (modo === 'salta' ? 2.7 : modo === 'saluda' && l > 0 ? 2.5 + Math.sin(t / 3) * 0.3 : 0.12);
  const balanceo = (l: number) => (modo === 'camina' ? -s * l * 0.6 : 0);
  return (
    <group position={[px, bob + salto, pz]} rotation={[0, giro, 0]}>
      {[-1, 1].map((l) => (
        <group key={l} position={[l * 0.22, 0.7, 0]} rotation={[modo === 'camina' ? s * l * 0.6 : 0, 0, 0]}>
          <mesh position={[0, -0.35, 0]}><boxGeometry args={[0.24, 0.7, 0.26]} />{plano('#dfe6f2')}</mesh>
          <mesh position={[0, -0.68, 0.06]}><boxGeometry args={[0.3, 0.14, 0.4]} />{plano('#2b3a67')}</mesh>
        </group>
      ))}
      <mesh position={[0, 1.15, 0]}><cylinderGeometry args={[0.42, 0.48, 0.9, 6]} />{plano('#f2f5fb')}</mesh>
      <mesh position={[0, 1.2, 0.45]}><boxGeometry args={[0.32, 0.32, 0.04]} />{plano('#5b4bdb')}</mesh>
      {[-1, 1].map((l) => (
        <group key={l} position={[l * 0.58, 1.5, 0]} rotation={[balanceo(l), 0, l * sube(l)]}>
          <mesh position={[0, -0.32, 0]}><boxGeometry args={[0.2, 0.64, 0.22]} />{plano('#dfe6f2')}</mesh>
          <mesh position={[0, -0.7, 0]}><icosahedronGeometry args={[0.15, 0]} />{plano('#5b6b9a')}</mesh>
        </group>
      ))}
      <group position={[0, 2.15, 0]} rotation={[0, Math.sin(t / 25) * 0.15, 0]}>
        <mesh><boxGeometry args={[1.1, 0.85, 0.9]} />{plano('#f7f9fd')}</mesh>
        <mesh position={[0, 0, 0.46]}><boxGeometry args={[0.86, 0.5, 0.04]} />{plano('#16203a')}</mesh>
        {[-0.2, 0.2].map((ex) => <mesh key={ex} position={[ex, 0.02, 0.49]}><boxGeometry args={[0.14, modo === 'saluda' || modo === 'salta' ? 0.06 : 0.14, 0.02]} /><meshBasicMaterial color="#3ff0ff" /></mesh>)}
        {[-1, 1].map((l) => <mesh key={l} position={[l * 0.6, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.2, 0.2, 0.1, 6]} />{plano('#3d7bff')}</mesh>)}
        <mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.03, 0.03, 0.35, 4]} />{plano('#8892b0')}</mesh>
        <mesh position={[0, 0.82, 0]}><icosahedronGeometry args={[0.1, 0]} /><meshBasicMaterial color="#3ff0ff" /></mesh>
      </group>
    </group>
  );
};

const forma = (tipo: 'estrella' | 'corazon' | 'check') => {
  const s = new THREE.Shape();
  if (tipo === 'estrella') {
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 1, a = (i / 10) * Math.PI * 2 + Math.PI / 2; (i ? s.lineTo : s.moveTo).call(s, Math.cos(a) * r, Math.sin(a) * r); }
  } else if (tipo === 'corazon') {
    s.moveTo(0, -0.9); s.lineTo(-0.9, 0.1); s.lineTo(-0.6, 0.7); s.lineTo(0, 0.4); s.lineTo(0.6, 0.7); s.lineTo(0.9, 0.1);
  } else {
    s.moveTo(-0.9, 0.1); s.lineTo(-0.3, -0.6); s.lineTo(0.95, 0.65); s.lineTo(0.7, 0.9); s.lineTo(-0.3, -0.1); s.lineTo(-0.65, 0.35);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false });
};

export const Gira: React.FC<{ x: number; y: number; z: number; tipo: 'moneda' | 'estrella' | 'corazon' | 'check'; desde?: number; tam?: number }> = ({ x, y, z, tipo, desde = 0, tam = 0.6 }) => {
  const f = useCurrentFrame();
  const geo = useMemo(() => (tipo === 'moneda' ? null : forma(tipo)), [tipo]);
  if (f < desde) return null;
  const t = f - desde;
  const e = interpolate(t, [0, 8], [0, 1], { ...clamp, easing: Easing.out(Easing.back(2.5)) });
  const color = { moneda: '#ffcc33', estrella: '#ffd84a', corazon: '#ff4d6d', check: '#3ddc6a' }[tipo];
  return (
    <group position={[x, y + Math.sin(t / 8) * 0.15 + (1 - e) * -1, z]} rotation={[0, t * 0.12, 0]} scale={tam * e}>
      {geo ? <mesh geometry={geo} position={[0, 0, -0.15]}>{plano(color, { emissive: color, emissiveIntensity: 0.25 })}</mesh>
        : <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.8, 0.8, 0.18, 10]} />{plano(color, { emissive: color, emissiveIntensity: 0.25 })}</mesh>}
    </group>
  );
};

export const Titulo90: React.FC<{ texto: string; y: number; desde: number; tam?: number; hasta?: number }> = ({ texto, y, desde, tam = 76, hasta }) => {
  const f = useCurrentFrame();
  if (f < desde || (hasta !== undefined && f >= hasta)) return null;
  const e = interpolate(f, [desde, desde + 10], [0, 1], { ...clamp, easing: Easing.out(Easing.back(1.6)) });
  const sale = hasta === undefined ? 1 : interpolate(f, [hasta - 6, hasta], [1, 0], clamp);
  const brillo = ((f - desde) * 3) % 160 - 30;
  return (
    <div style={{ position: 'absolute', left: 30, right: 30, top: y, textAlign: 'center', perspective: 600, opacity: sale }}>
      <div style={{ display: 'inline-block', fontFamily: NOVENTA, fontSize: tam, lineHeight: 1.05, transform: `rotateX(18deg) scale(${e})`, background: `linear-gradient(180deg, #fffbe0 0%, #ffd23f 38%, #ff7a1a 52%, #fff3b0 ${Math.max(53, brillo)}%, #e85d04 100%)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextStroke: '3px #3a1c71', filter: 'drop-shadow(0 6px 0 #3a1c71) drop-shadow(0 10px 12px rgba(0,0,0,0.35))' }}>{texto}</div>
    </div>
  );
};
