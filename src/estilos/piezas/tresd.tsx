/**
 * Estilo visual 3D (AdFlow lo copia desde el playbook en cada render; no lo edites en el proyecto).
 *
 * Piezas:
 *   <Escena3D camino="acercar|orbitar|recorrer|fijo"> … </Escena3D>  lienzo 3D a pantalla completa, con luces y
 *        cámara que se mueve sola durante la escena (todo sale de useCurrentFrame: nunca useFrame de R3F).
 *   <Panel3D src="escenas/06.png" />   una imagen como panel con grosor que flota (x, y, z, giro, ancho, entra).
 *   <Logo3D />                         el isotipo oficial como bloque 3D que gira y brilla.
 *   <Tarjetas3D imagenes={[...]} />    varias imágenes en profundidad; con camino="recorrer" la cámara pasa entre ellas.
 * Dentro de <Escena3D> un <Sequence> lleva layout="none".
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { continueRender, delayRender, Easing, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';

const ease = Easing.bezier(0.45, 0, 0.25, 1);

/**
 * Carga una textura una vez y detiene el render hasta tenerla dibujada (si falla, sigue sin ella).
 * Solo dentro de <Escena3D>.
 * El aviso a Remotion va después de que React la pone en la escena, no al cargarla: si no, el cuadro
 * sale con el panel en blanco.
 */
export function useTextura(src: string): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const [handle] = useState(() => delayRender(`Textura ${src}`));
  const [falla, setFalla] = useState(false);
  const { advance } = useThree(); // el lienzo de Remotion solo dibuja al cambiar el cuadro: se le pide uno más
  useEffect(() => {
    new THREE.TextureLoader().load(
      src,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        setTex(t);
      },
      undefined,
      (err) => {
        console.error('No se pudo cargar la textura', src, err);
        setFalla(true);
      },
    );
  }, [src]);
  useEffect(() => {
    if (!tex && !falla) return;
    // un cuadro de React y otro del lienzo 3D antes de soltar el render
    advance(performance.now());
    const id = requestAnimationFrame(() => {
      advance(performance.now());
      continueRender(handle);
    });
    return () => cancelAnimationFrame(id);
  }, [tex, falla, handle, advance]);
  return tex;
}

type Camino = 'acercar' | 'orbitar' | 'recorrer' | 'fijo';

/** La cámara, puesta en cada cuadro según el avance de la escena. */
const Camara: React.FC<{ camino: Camino; profundidad: number }> = ({ camino, profundidad }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { camera } = useThree();
  const p = ease(Math.min(1, frame / Math.max(1, durationInFrames - 1)));
  let pos: [number, number, number] = [0, 0, 8];
  let mira: [number, number, number] = [0, 0, 0];
  if (camino === 'acercar') pos = [0.6 * (1 - p), 0.25, interpolate(p, [0, 1], [9, 6.2])];
  if (camino === 'orbitar') {
    const a = interpolate(p, [0, 1], [-0.45, 0.45]);
    pos = [8 * Math.sin(a), 0.6, 8 * Math.cos(a)];
  }
  if (camino === 'recorrer') {
    pos = [0.35 * Math.sin(p * Math.PI), 0.15, interpolate(p, [0, 1], [8, 8 - profundidad])];
    mira = [0, 0, pos[2] - 6];
  }
  camera.position.set(...pos);
  camera.lookAt(...mira);
  return null;
};

/** Lienzo 3D a pantalla completa con luces suaves de la marca. `fondo` vacío = transparente (se ve lo de atrás). */
export const Escena3D: React.FC<{ children: React.ReactNode; camino?: Camino; profundidad?: number; fondo?: string }> = ({
  children,
  camino = 'acercar',
  profundidad = 10,
  fondo,
}) => {
  const { width, height } = useVideoConfig();
  return (
    <ThreeCanvas width={width} height={height} camera={{ fov: 40, position: [0, 0, 8] }} style={{ background: fondo ?? 'transparent' }}>
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#c7d2fe', '#0b1530', 0.6]} />
      <directionalLight position={[4, 6, 8]} intensity={1.6} />
      <pointLight position={[-5, -2, 4]} intensity={18} color="#8b5cf6" />
      <Camara camino={camino} profundidad={profundidad} />
      {children}
    </ThreeCanvas>
  );
};

/** Una imagen como panel con grosor; entra desde atrás en `entra` (cuadros desde el inicio de la escena) y flota. */
export const Panel3D: React.FC<{
  src: string;
  ancho?: number;
  x?: number;
  y?: number;
  z?: number;
  giro?: number;
  entra?: number;
}> = ({ src, ancho = 2.4, x = 0, y = 0, z = 0, giro = 0, entra = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tex = useTextura(src.startsWith('http') || src.startsWith('/') ? src : staticFile(src));
  const img = tex?.image as { width?: number; height?: number } | undefined;
  const alto = img?.width && img?.height ? (ancho * img.height) / img.width : ancho * 1.6;
  const llega = interpolate(frame - entra, [0, 0.7 * fps], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease });
  const flota = Math.sin((frame / fps) * 1.3 + x) * 0.06;
  const caras = useMemo(() => {
    const borde = new THREE.MeshStandardMaterial({ color: '#e8ecff', roughness: 0.4, metalness: 0.1 });
    const frente = new THREE.MeshStandardMaterial({ map: tex ?? undefined, roughness: 0.55 });
    return [borde, borde, borde, borde, frente, borde];
  }, [tex]);
  return (
    <mesh key={tex ? 'con' : 'sin'} position={[x, y + flota, z - 3 * (1 - llega)]} rotation={[0, giro + 0.25 * (1 - llega), 0]} scale={0.85 + 0.15 * llega} material={caras}>
      <boxGeometry args={[ancho, alto, 0.08]} />
    </mesh>
  );
};

/** Cuadrado redondeado (la forma del isotipo), para extruirlo. */
function cuadradoRedondeado(lado: number, radio: number): THREE.Shape {
  const s = new THREE.Shape();
  const h = lado / 2;
  s.moveTo(-h + radio, -h);
  s.lineTo(h - radio, -h);
  s.quadraticCurveTo(h, -h, h, -h + radio);
  s.lineTo(h, h - radio);
  s.quadraticCurveTo(h, h, h - radio, h);
  s.lineTo(-h + radio, h);
  s.quadraticCurveTo(-h, h, -h, h - radio);
  s.lineTo(-h, -h + radio);
  s.quadraticCurveTo(-h, -h, -h + radio, -h);
  return s;
}

/** El isotipo oficial (plantilla-final/isotipo-robles-ai.png) como bloque 3D: gira hasta quedar de frente. */
export const Logo3D: React.FC<{ tamano?: number; x?: number; y?: number; z?: number; vueltas?: number }> = ({ tamano = 1.8, x = 0, y = 0, z = 0, vueltas = 1 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tex = useTextura(staticFile('plantilla-final/isotipo-robles-ai.png'));
  const forma = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(cuadradoRedondeado(tamano, tamano * 0.2), { depth: tamano * 0.16, bevelEnabled: true, bevelSize: tamano * 0.02, bevelThickness: tamano * 0.02, bevelSegments: 4 });
    g.center();
    return g;
  }, [tamano]);
  const p = interpolate(frame, [0, 1.6 * fps], [0, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const giro = (1 - p) * Math.PI * 2 * vueltas;
  const flota = Math.sin((frame / fps) * 1.5) * 0.05;
  return (
    <group position={[x, y + flota, z]} rotation={[0.12 * (1 - p), giro, 0]} scale={0.6 + 0.4 * p}>
      <mesh geometry={forma}>
        <meshStandardMaterial color="#5b5bd6" roughness={0.3} metalness={0.35} />
      </mesh>
      <mesh position={[0, 0, tamano * 0.1 + 0.002]}>
        <planeGeometry args={[tamano * 1.02, tamano * 1.02]} />
        <meshStandardMaterial key={tex ? 'con' : 'sin'} map={tex ?? undefined} transparent roughness={0.35} />
      </mesh>
    </group>
  );
};

/**
 * Varias imágenes como un pasillo: a los lados, giradas hacia el centro. Con camino="recorrer" y
 * profundidad = (imágenes - 1) × separación, la cámara pasa entre ellas y termina frente a la última.
 */
export const Tarjetas3D: React.FC<{ imagenes: string[]; separacion?: number }> = ({ imagenes, separacion = 3.2 }) => (
  <>
    {imagenes.map((src, i) => {
      const ultima = i === imagenes.length - 1;
      return <Panel3D key={src + i} src={src} ancho={ultima ? 2.3 : 1.8} x={ultima ? 0 : i % 2 ? 1.35 : -1.35} y={0} z={-i * separacion} giro={ultima ? 0 : i % 2 ? -0.55 : 0.55} entra={i * 6} />;
    })}
  </>
);
