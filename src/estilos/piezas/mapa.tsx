/**
 * Estilo Mapa 3D (§21 del playbook): la ciudad real en 3D (edificios de OpenStreetMap) y una ruta que se
 * dibuja con luz entre dos lugares reales.
 *   1) Antes de armar las escenas, baja los datos (una vez):
 *        node src/estilos/mapa-datos.mjs "Ángel de la Independencia, CDMX" "Palacio de Bellas Artes, CDMX"
 *      Deja public/mapa.json con los edificios, la ruta y la distancia real.
 *   2) <Mapa3D desde? dura? titulo? />   la cámara sigue la punta de la ruta y al final sube para mostrarla
 *      entera con el pin de salida (azul) y el de llegada (rojo). `titulo` va arriba con la distancia real.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AbsoluteFill, continueRender, delayRender, Easing, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT } from '../common';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const K = 1 / 10; // 1 unidad = 10 m
type Datos = { b: { h: number; p: [number, number][] }[]; ruta: [number, number][]; metros: number };

function useMapa(): Datos | null {
  const [d, setD] = useState<Datos | null>(null);
  const [h] = useState(() => delayRender('mapa.json'));
  useEffect(() => {
    fetch(staticFile('mapa.json'))
      .then((r) => r.json())
      .then((j) => { setD(j); continueRender(h); })
      .catch((e) => { console.error('Falta public/mapa.json: corre node src/estilos/mapa-datos.mjs', e); continueRender(h); });
  }, [h]);
  return d;
}

const Ciudad: React.FC<{ datos: Datos; desde: number; dura: number }> = ({ datos, desde, dura }) => {
  const f = useCurrentFrame() - desde;
  const { durationInFrames } = useVideoConfig();
  const { camera } = useThree();
  const ruta = useMemo(() => datos.ruta.map(([x, z]) => new THREE.Vector3(x * K, 0.6, z * K)), [datos]);
  const edificios = useMemo(() => {
    const geos = datos.b.map((b) => {
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(b.p.map(([x, y]) => new THREE.Vector2(x * K, -y * K))), { depth: b.h * K, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      return g.toNonIndexed();
    });
    return mergeGeometries(geos);
  }, [datos]);
  const curva = useMemo(() => new THREE.CatmullRomCurve3(ruta, false, 'centripetal'), [ruta]);
  const tubo = useMemo(() => new THREE.TubeGeometry(curva, 600, 0.9, 8, false), [curva]);
  const halo = useMemo(() => new THREE.TubeGeometry(curva, 600, 2.4, 8, false), [curva]);
  const p = interpolate(f, [0, dura], [0, 1], { ...clamp, easing: Easing.inOut(Easing.quad) });
  const n = Math.floor((tubo.index!.count * p) / 6) * 6;
  tubo.setDrawRange(0, n);
  halo.setDrawRange(0, n);
  const cab = curva.getPointAt(Math.max(0.001, p));
  const todo = interpolate(f, [dura, Math.max(dura + 10, durationInFrames - desde)], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const medio = curva.getPointAt(0.5);
  const centro = new THREE.Vector3().lerpVectors(cab, medio, todo);
  const dir = new THREE.Vector3().subVectors(ruta[ruta.length - 1], ruta[0]).setY(0).normalize();
  const largo = datos.metros * K;
  const atras = 110 + (largo * 0.6 + 30) * todo;
  camera.position.set(centro.x - dir.x * atras, 95 + largo * 0.55 * todo, centro.z - dir.z * atras);
  camera.lookAt(centro.x + dir.x * 30 * (1 - todo), 0, centro.z + dir.z * 30 * (1 - todo));
  const pin = (v: THREE.Vector3, color: string, s: number) => (
    <group position={[v.x, 0, v.z]} scale={s}>
      <mesh position={[0, 9, 0]}><sphereGeometry args={[3.4, 24, 16]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} /></mesh>
      <mesh position={[0, 4, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[2.6, 7, 24]} /><meshStandardMaterial color={color} /></mesh>
    </group>
  );
  const crece = 1 + (largo / 260) * todo;
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}><planeGeometry args={[4000, 4000]} /><meshStandardMaterial color="#e9eaec" /></mesh>
      <mesh geometry={edificios}><meshStandardMaterial color="#f5f6f8" roughness={0.9} /></mesh>
      <mesh geometry={halo}><meshBasicMaterial color="#38bdf8" transparent opacity={0.22} depthWrite={false} /></mesh>
      <mesh geometry={tubo}><meshBasicMaterial color="#4fc3ff" /></mesh>
      {pin(ruta[0], '#2563eb', crece)}
      {pin(ruta[ruta.length - 1], '#ef4444', spring({ frame: f - dura + 2, fps: 24, config: { damping: 10 } }) * crece)}
    </>
  );
};

export const Mapa3D: React.FC<{ desde?: number; dura?: number; titulo?: string }> = ({ desde = 0, dura = 110, titulo }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const datos = useMapa();
  return (
    <AbsoluteFill style={{ background: '#dfe3e8' }}>
      {datos && (
        <ThreeCanvas width={width} height={height} camera={{ fov: 40, near: 1, far: 5000, position: [0, 200, 200] }}>
          <fog attach="fog" args={['#dfe3e8', 250 + datos.metros * 0.06, 1200 + datos.metros * 0.16]} />
          <ambientLight intensity={0.9} />
          <hemisphereLight args={['#ffffff', '#b8c0cc', 0.7]} />
          <directionalLight position={[-120, 260, 160]} intensity={1.8} />
          <Ciudad datos={datos} desde={desde} dura={dura} />
        </ThreeCanvas>
      )}
      {titulo && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 130, textAlign: 'center', fontFamily: FONT, fontWeight: 700, fontSize: 30, color: '#1f2937', opacity: interpolate(f, [4, 14], [0, 1], clamp) }}>
          {titulo}
          {datos && <div style={{ fontSize: 22, fontWeight: 500, color: '#4b5563', marginTop: 4 }}>{(datos.metros / 1000).toFixed(1).replace('.', ',')} km</div>}
        </div>
      )}
    </AbsoluteFill>
  );
};
