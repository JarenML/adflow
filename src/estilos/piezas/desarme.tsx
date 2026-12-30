/**
 * Estilo Desarme 3D (§20 del playbook): un objeto se abre en capas en diagonal y cada capa dice qué es.
 *   <Desarme3D capas={[{ nombre: 'Vidrio', color: '#a5d8ff', opaco: 0.25 }, …]} desde? ancho? alto? />
 * Las capas van de adelante hacia atrás; `chips` pone piezas pequeñas encima de una capa (una placa).
 * El objeto puede ser un producto (un celular, una caja) o una idea en capas (lo que hay «dentro» de un
 * servicio: WhatsApp → IA → agenda → base de datos). Fondo azul oscuro de la marca.
 */
import React, { useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export type Capa = { nombre: string; color: string; opaco?: number; grosor?: number; chips?: boolean; metal?: boolean };

function textoSprite(texto: string): THREE.SpriteMaterial {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const g = cv.getContext('2d')!;
  g.font = '600 52px Segoe UI, sans-serif';
  g.fillStyle = 'white';
  g.textBaseline = 'middle';
  g.fillText(texto, 10, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false });
}

const Capas: React.FC<{ capas: Capa[]; desde: number; ancho: number; alto: number }> = ({ capas, desde, ancho, alto }) => {
  const f = useCurrentFrame() - desde;
  const { durationInFrames } = useVideoConfig();
  const { camera } = useThree();
  const giro = interpolate(f, [0, durationInFrames], [0.85, 0.6]);
  camera.position.set(Math.sin(giro) * 7.4, 1.4, Math.cos(giro) * 7.4);
  camera.lookAt(0.1, 0.45, 0);
  const abre = interpolate(f, [20, 80], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const sprites = useMemo(() => capas.map((k) => textoSprite(k.nombre)), [capas]);
  const chips = useMemo(() => Array.from({ length: 7 }, (_, i) => [((i * 37) % 9) / 9 - 0.45, ((i * 53) % 13) / 13 - 0.5, 0.1 + ((i * 7) % 3) * 0.06] as const), []);
  const medio = (capas.length - 1) / 2;
  return (
    <group>
      {capas.map((k, i) => {
        const d = medio - i; // la primera capa adelante
        const etiq = interpolate(f, [60 + i * 5, 74 + i * 5], [0, 1], clamp);
        return (
          <group key={k.nombre} position={[-0.24 * d * abre + 0.3, 0.42 * d * abre - 0.1, d * 0.05 + d * 0.42 * abre]} scale={0.78}>
            <mesh>
              <boxGeometry args={[ancho, alto, k.grosor ?? 0.05]} />
              <meshStandardMaterial color={k.color} transparent={(k.opaco ?? 1) < 1} opacity={k.opaco ?? 1} metalness={k.metal ? 0.8 : 0.2} roughness={0.4} />
            </mesh>
            {k.chips && chips.map(([x, y, s], j) => (
              <mesh key={j} position={[x * ancho * 0.8, y * alto * 0.8, 0.04]}>
                <boxGeometry args={[s, s, 0.05]} />
                <meshStandardMaterial color={j % 3 ? '#111' : '#b8860b'} metalness={0.6} roughness={0.3} />
              </mesh>
            ))}
            <mesh position={[ancho / 2 + 0.2 * etiq, alto * 0.3, 0]} scale={[0.4 * etiq + 0.001, 1, 1]}>
              <boxGeometry args={[1, 0.012, 0.012]} />
              <meshBasicMaterial color="white" />
            </mesh>
            <sprite material={sprites[i]} position={[ancho / 2 + 1.0, alto * 0.3, 0]} scale={[1.2 * etiq + 0.001, 0.3 * etiq + 0.001, 1]} />
          </group>
        );
      })}
    </group>
  );
};

export const Desarme3D: React.FC<{ capas: Capa[]; desde?: number; ancho?: number; alto?: number }> = ({ capas, desde = 0, ancho = 1, alto = 2 }) => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 40%, #1d3461, #070d1c 75%)' }}>
      <ThreeCanvas width={width} height={height} camera={{ fov: 42, position: [0, 3, 7] }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 6, 4]} intensity={2.2} />
        <pointLight position={[-4, 2, -2]} intensity={20} color="#60a5fa" />
        <Capas capas={capas} desde={desde} ancho={ancho} alto={alto} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
