/**
 * Estilo Escenario 3D (§40 del playbook): una máquina u objeto en 3D, blanco sobre un escenario oscuro, bajo un solo foco.
 * Cada idea es un mecanismo que se mueve; el único color marca lo que importa. Todo se dibuja aquí: sin imágenes.
 *   <Escenario3D camara? color? foco?>…</Escenario3D>  el escenario, con las piezas dentro. camara { de, a?, mira, desde?, hasta? } en metros
 *                                                      (y hacia arriba, el piso en 0; de fábrica mira el centro); foco [x, z] = dónde cae la luz
 *   Todas las piezas: x? z? escala? giro? desde? (cae al escenario y se posa 10 cuadros después; sin `desde`, ya está)
 *     <Embudo pasan? marca? />          bolas que entran: `pasan` (0…1) bajan y el resto rebota fuera; marca = cuáles van en color: pasan | pierden
 *     <Banda lento? />                  la cinta: cajas grises entran a la máquina y salen en color, listas; lento = casi parada
 *     <Balanza de? a? cuando? muchos? />  la balanza: -1 cae el lado izquierdo (muchas bolas), 1 el derecho (un cubo de color); cambia en `cuando`
 *     <Palanca enciende? />             la palanca que baja en ese cuadro y enciende el foco de color
 *     <Engranajes traba? arranca? />    tres engranajes; se traban en `traba` y vuelven a girar en `arranca`
 *     <Domino cae? n? salva? />         la fila que cae desde ese cuadro; salva = la última ficha, de color, queda en pie
 *     <Celular3D mensajes? cada? numero? />  el celular de pie: los mensajes entran uno a uno (desde + 14, uno cada `cada` cuadros)
 *     <Monedas n? cada? />              la pila que crece moneda a moneda; la de arriba, en color
 *     <Reloj3D vueltas? />              el reloj, con `vueltas` del minutero por segundo
 *     <Pieza3D>…</Pieza3D>              cualquier otro objeto: mallas de three con <Yeso /> o <Acento /> de material
 *   <TituloEscena texto clave? desde? claveDesde? top? />  el título fino, con la palabra clave en cursiva dentro de una caja de selección
 *   <RotuloEscena texto x y desde? hasta? />               etiqueta en px del cuadro
 *   <Apagon desde />                                       el corte: el foco se apaga y vuelve. Dura 14 cuadros; la escena cambia en desde + 6
 */
import React, { createContext, useContext, useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont as cargaSans } from '@remotion/google-fonts/Inter';
import { loadFont as cargaSerif } from '@remotion/google-fonts/InstrumentSerif';

const SANS = cargaSans('normal', { weights: ['500', '700'], subsets: ['latin', 'latin-ext'] }).fontFamily;
const SERIF = cargaSerif('italic', { weights: ['400'], subsets: ['latin', 'latin-ext'] }).fontFamily;
const COLOR = '#ff5a1f';
const ColorCtx = createContext(COLOR);
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
type V3 = [number, number, number];
const hash = (n: number) => { const x = Math.sin(n * 78.233) * 43758.5453; return x - Math.floor(x); };

export const Yeso: React.FC<{ tono?: string }> = ({ tono = '#e4e2dd' }) => <meshStandardMaterial color={tono} roughness={0.62} metalness={0.05} />;
export const Acento: React.FC<{ brillo?: number }> = ({ brillo = 0.18 }) => { const c = useContext(ColorCtx); return <meshStandardMaterial color={c} emissive={c} emissiveIntensity={brillo} roughness={0.42} />; };
const OSCURO = '#2b2b2f';

const Bloque: React.FC<{ t: V3; p?: V3; r?: V3; radio?: number; children: React.ReactNode }> = ({ t, p, r, radio = 0.05, children }) => {
  const [w, h, d] = t;
  const geo = useMemo(() => new RoundedBoxGeometry(w, h, d, 4, Math.min(radio, w / 2.01, h / 2.01, d / 2.01)), [w, h, d, radio]);
  return <mesh geometry={geo} position={p} rotation={r} castShadow receiveShadow>{children}</mesh>;
};
const Bola: React.FC<{ p: V3; r?: number; acento?: boolean }> = ({ p, r = 0.13, acento }) => <mesh position={p} castShadow><sphereGeometry args={[r, 24, 18]} />{acento ? <Acento /> : <Yeso />}</mesh>;

type Base = { x?: number; z?: number; escala?: number; giro?: number; desde?: number };
/** It drops into the light, lands 10 frames later and settles. */
export const Pieza3D: React.FC<Base & { children: React.ReactNode }> = ({ x = 0, z = 0, escala = 1, giro = 0, desde, children }) => {
  const f = useCurrentFrame();
  if (desde !== undefined && f < desde) return null;
  const y = desde === undefined ? 0 : interpolate(f, [desde, desde + 10, desde + 13, desde + 16], [6, 0, 0.09, 0], { ...clamp, easing: Easing.in(Easing.quad) });
  const pisa = desde === undefined ? 1 : interpolate(f, [desde + 9, desde + 11, desde + 16], [1, 0.93, 1], clamp);
  return <group position={[x, y, z]} rotation={[0, giro, 0]} scale={[escala * (2 - pisa), escala * pisa, escala * (2 - pisa)]}>{children}</group>;
};
const partir = <T extends Base>({ x, z, escala, giro, desde, ...resto }: T) => [{ x, z, escala, giro, desde }, resto] as const;

type PropsEmbudo = Base & { pasan?: number; marca?: 'pasan' | 'pierden' };
export const Embudo: React.FC<PropsEmbudo> = (props) => {
  const [base, { pasan = 0.3, marca = 'pasan' }] = partir(props);
  const f = useCurrentFrame() - (props.desde ?? -30);
  const { fps } = useVideoConfig();
  const perfil = useMemo(() => [[0.16, 0.95], [0.16, 1.45], [1.02, 2.35], [1.08, 2.35], [1.08, 2.29], [0.24, 1.4], [0.24, 0.95]].map(([a, b]) => new THREE.Vector2(a, b)), []);
  const n = 14;
  return (
    <Pieza3D {...base}>
      <mesh castShadow receiveShadow><latheGeometry args={[perfil, 48]} /><meshStandardMaterial color="#e4e2dd" roughness={0.55} side={THREE.DoubleSide} /></mesh>
      {[0, 1, 2].map((i) => { const g = (i / 3) * Math.PI * 2 + 0.5; return <mesh key={i} position={[Math.cos(g) * 0.66, 0.92, Math.sin(g) * 0.66]} rotation={[Math.sin(g) * 0.12, 0, -Math.cos(g) * 0.12]} castShadow><cylinderGeometry args={[0.035, 0.035, 1.86, 12]} /><Yeso tono="#8d8c8a" /></mesh>; })}
      <mesh position={[0, 0.04, 0]} castShadow receiveShadow><cylinderGeometry args={[0.46, 0.5, 0.08, 40]} /><Yeso tono={OSCURO} /></mesh>
      {Array.from({ length: n }, (_, i) => {
        const vuelta = f / (fps * 2.6) + i / n, t = vuelta % 1, k = i + Math.floor(vuelta) * n;
        if (f < 0) return null;
        const pasa = hash(k * 3.1 + 1) < pasan, g = hash(k) * Math.PI * 2, r0 = 0.3 + hash(k + 9) * 0.45;
        let p: V3;
        if (t < 0.4) { const q = t / 0.4; p = [Math.cos(g) * r0, 3.3 - 1.25 * q * q, Math.sin(g) * r0]; }
        else if (pasa) {
          const q = (t - 0.4) / 0.6, a = g + q * 7;
          if (q < 0.55) { const u = q / 0.55; const r = r0 * (1 - u) + 0.02; p = [Math.cos(a) * r, 2.05 - 0.55 * u, Math.sin(a) * r]; }
          else { const u = (q - 0.55) / 0.45; p = [0, Math.max(0.21, 1.5 - 2.4 * u * u), 0.02]; }
        } else { const u = (t - 0.4) / 0.6, r = r0 + u * 2.1; p = [Math.cos(g) * r, Math.max(0.13, 2.05 + 2.2 * u - 5.4 * u * u), Math.sin(g) * r]; }
        return <Bola key={i} p={p} r={0.13 * Math.min(1, t * 14, (1 - t) * 14) + 0.001} acento={marca === 'pasan' ? pasa : !pasa && t > 0.4} />;
      })}
    </Pieza3D>
  );
};

export const Banda: React.FC<Base & { lento?: boolean }> = (props) => {
  const [base, { lento }] = partir(props);
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const v = (f / fps) * (lento ? 0.12 : 0.85), L = 5.2, sep = 1.04;
  return (
    <Pieza3D {...base}>
      <Bloque t={[L, 0.16, 0.95]} p={[0, 0.72, 0]} radio={0.08}><Yeso tono={OSCURO} /></Bloque>
      {[-2.2, -0.75, 0.75, 2.2].map((x) => <Bloque key={x} t={[0.1, 0.68, 0.8]} p={[x, 0.34, 0]}><Yeso tono="#8d8c8a" /></Bloque>)}
      {Array.from({ length: 12 }, (_, i) => <mesh key={i} position={[-L / 2 + 0.24 + i * 0.43, 0.72, 0.49]} rotation={[Math.PI / 2, v * 4, 0]}><cylinderGeometry args={[0.055, 0.055, 0.04, 6]} /><Yeso tono="#b9b7b2" /></mesh>)}
      {Array.from({ length: 5 }, (_, i) => {
        const x = ((((i * sep + v) % L) + L) % L) - L / 2, lista = x > 0;
        // Ends of the belt: the box shrinks in and out instead of popping.
        const e = Math.min(1, (L / 2 - Math.abs(x)) / 0.3);
        return <group key={i} position={[x, 0.8, 0]} scale={Math.max(0.001, e)}>
          <Bloque t={[0.46, 0.46, 0.46]} p={[0, 0.23, 0]} r={[0, lista ? 0 : 0.35 * (hash(i) - 0.5), 0]}>{lista ? <Acento /> : <Yeso tono="#a3a19c" />}</Bloque>
          {lista && <><Bloque t={[0.09, 0.2, 0.03]} p={[-0.07, 0.2, 0.245]} r={[0, 0, 0.75]} radio={0.01}><Yeso tono="#ffffff" /></Bloque><Bloque t={[0.09, 0.32, 0.03]} p={[0.07, 0.25, 0.245]} r={[0, 0, -0.65]} radio={0.01}><Yeso tono="#ffffff" /></Bloque></>}
        </group>;
      })}
      <Bloque t={[1.25, 0.72, 1.3]} p={[0, 1.8, 0]} radio={0.14}><Yeso /></Bloque>
      {[-0.55, 0.55].map((z) => <Bloque key={z} t={[1.25, 1.5, 0.14]} p={[0, 0.98, z * 1.05]} radio={0.06}><Yeso /></Bloque>)}
      <mesh position={[0, 1.8, 0.67]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.2, 0.2, 0.06, 32]} /><Acento brillo={lento ? 0 : 0.5 + 0.5 * Math.abs(Math.sin(v * 5))} /></mesh>
    </Pieza3D>
  );
};

export const Balanza: React.FC<Base & { de?: number; a?: number; cuando?: number; muchos?: number }> = (props) => {
  const [base, { de = -1, a = 1, cuando = 30, muchos = 7 }] = partir(props);
  const f = useCurrentFrame();
  const k = interpolate(f, [cuando, cuando + 12, cuando + 19, cuando + 25], [0, 1.14, 0.95, 1], { ...clamp, easing: Easing.inOut(Easing.quad) });
  const g = -(de + (a - de) * k) * 0.24 + Math.sin(f / 13) * 0.008, B = 1.08;
  const plato = (l: 1 | -1, hijos: React.ReactNode) => (
    <group position={[l * B * Math.cos(g), 2.5 + l * B * Math.sin(g), 0]}>
      {[-0.42, 0.42].map((x) => <mesh key={x} position={[x / 2, -0.5, 0]} rotation={[0, 0, Math.atan2(x, 1)]}><cylinderGeometry args={[0.012, 0.012, 1.09, 6]} /><Yeso tono="#b9b7b2" /></mesh>)}
      <mesh position={[0, -1.04, 0]} castShadow receiveShadow><cylinderGeometry args={[0.52, 0.4, 0.1, 44]} /><Yeso /></mesh>
      <group position={[0, -0.99, 0]}>{hijos}</group>
    </group>
  );
  return (
    <Pieza3D {...base}>
      <mesh position={[0, 0.07, 0]} castShadow receiveShadow><cylinderGeometry args={[0.6, 0.68, 0.14, 48]} /><Yeso tono={OSCURO} /></mesh>
      <mesh position={[0, 1.3, 0]} castShadow><cylinderGeometry args={[0.06, 0.09, 2.45, 20]} /><Yeso /></mesh>
      <mesh position={[0, 2.5, 0]} rotation={[0, 0, g]} castShadow><boxGeometry args={[B * 2, 0.08, 0.1]} /><Yeso /></mesh>
      <mesh position={[0, 2.5, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.14, 0.14, 0.18, 28]} /><Yeso tono={OSCURO} /></mesh>
      {plato(-1, Array.from({ length: muchos }, (_, i) => { const c = i < 5 ? [Math.cos(i * 1.257) * 0.28, 0.12, Math.sin(i * 1.257) * 0.28] : [Math.cos(i * 2.1) * 0.12, 0.33, Math.sin(i * 2.1) * 0.12]; return <Bola key={i} p={c as V3} r={0.14} />; }))}
      {plato(1, <Bloque t={[0.5, 0.5, 0.5]} p={[0, 0.25, 0]} r={[0, 0.5, 0]}><Acento /></Bloque>)}
    </Pieza3D>
  );
};

export const Palanca: React.FC<Base & { enciende?: number }> = (props) => {
  const [base, { enciende = 24 }] = partir(props);
  const f = useCurrentFrame();
  const color = useContext(ColorCtx);
  const g = interpolate(f, [enciende - 7, enciende, enciende + 4], [0.75, -0.8, -0.72], { ...clamp, easing: Easing.in(Easing.quad) });
  const luz = f < enciende ? 0 : [1, 0.25, 1, 0.6][Math.floor((f - enciende) / 2)] ?? 1;
  return (
    <Pieza3D {...base}>
      <Bloque t={[1.7, 0.42, 1]} p={[0, 0.21, 0]} radio={0.1}><Yeso /></Bloque>
      <Bloque t={[0.16, 0.05, 0.8]} p={[-0.42, 0.43, 0]} radio={0.02}><Yeso tono={OSCURO} /></Bloque>
      <group position={[-0.42, 0.4, 0]} rotation={[-g, 0, 0]}><mesh position={[0, 0.55, 0]} castShadow><cylinderGeometry args={[0.055, 0.055, 1.1, 16]} /><Yeso tono="#b9b7b2" /></mesh><Bola p={[0, 1.15, 0]} r={0.18} acento /></group>
      <mesh position={[0.42, 0.5, 0]} castShadow><cylinderGeometry args={[0.2, 0.24, 0.2, 28]} /><Yeso tono={OSCURO} /></mesh>
      <mesh position={[0.42, 0.98, 0]}><sphereGeometry args={[0.42, 36, 26]} /><meshStandardMaterial color={luz ? color : '#c9c7c2'} emissive={color} emissiveIntensity={luz * 1.5} roughness={0.25} /></mesh>
      <pointLight position={[0.42, 1.1, 0.9]} color={color} intensity={luz * 9} distance={7} />
    </Pieza3D>
  );
};

const Engranaje: React.FC<{ p: V3; dientes: number; g: number; acento?: boolean }> = ({ p, dientes, g, acento }) => {
  const r = dientes * 0.062;
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    for (let i = 0; i < dientes; i++) for (const [d, k] of [[-0.3, -0.07], [-0.17, 0.07], [0.17, 0.07], [0.3, -0.07]]) {
      const a = ((i + d) / dientes) * Math.PI * 2, q = r + k;
      if (i === 0 && d === -0.3) s.moveTo(Math.cos(a) * q, Math.sin(a) * q); else s.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    s.closePath();
    const h = new THREE.Path(); h.absarc(0, 0, r * 0.32, 0, Math.PI * 2, true); s.holes.push(h);
    return new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 24 });
  }, [dientes, r]);
  return <mesh geometry={geo} position={p} rotation={[0, 0, g]} castShadow receiveShadow>{acento ? <Acento /> : <Yeso />}</mesh>;
};
export const Engranajes: React.FC<Base & { traba?: number; arranca?: number }> = (props) => {
  const [base, { traba = Infinity, arranca = Infinity }] = partir(props);
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const anda = Math.min(f, traba) + Math.max(0, f - arranca), trabado = f >= traba && f < arranca;
  // The teeth ratio (16:10:12) keeps them meshed.
  const g = (anda / fps) * 0.9 + (trabado ? Math.sin(f * 2.4) * 0.018 : 0);
  return (
    <Pieza3D {...base} x={(base.x ?? 0) - 0.18} escala={(base.escala ?? 1) * 0.88}>
      <Bloque t={[2.9, 0.16, 0.9]} p={[0, 0.08, 0]}><Yeso tono={OSCURO} /></Bloque>
      {[[-0.55, 1.28], [1.06, 1.28], [0.3, 2.6]].map(([x, y], i) => <mesh key={i} position={[x, y, -0.02]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.09, 0.09, 0.5, 18]} /><Yeso tono="#8d8c8a" /></mesh>)}
      <Bloque t={[2.6, 0.1, 0.1]} p={[0.25, 1.28, -0.22]}><Yeso tono="#8d8c8a" /></Bloque>
      {[-0.55, 1.06].map((x) => <Bloque key={x} t={[0.12, 1.25, 0.12]} p={[x, 0.7, -0.24]}><Yeso tono="#8d8c8a" /></Bloque>)}
      <Bloque t={[0.1, 1.4, 0.1]} p={[0.3, 1.95, -0.26]}><Yeso tono="#8d8c8a" /></Bloque>
      <Engranaje p={[-0.55, 1.28, 0]} dientes={16} g={g} /><Engranaje p={[1.06, 1.28, 0]} dientes={10} g={-g * 1.6 + Math.PI / 10} acento /><Engranaje p={[0.3, 2.6, 0]} dientes={9} g={-g * (16 / 9) + 0.16} />
    </Pieza3D>
  );
};

export const Domino: React.FC<Base & { cae?: number; n?: number; salva?: boolean }> = (props) => {
  const [base, { cae = 20, n = 8, salva }] = partir(props);
  const f = useCurrentFrame(), sep = 0.36;
  return (
    <Pieza3D {...base}>
      {Array.from({ length: n }, (_, i) => {
        const ult = i === n - 1, t = f - cae - i * 3, tope = salva ? [0, 0.19, 0.38, 0.57, 0.75, 0.91, 1.04][n - 1 - i] ?? 1.13 : ult ? 1.5 : 1.13; // each one rests on the next
        const g = ult && salva ? interpolate(t, [0, 3, 7, 12], [0, 0.07, -0.03, 0], clamp) : interpolate(t, [0, 7], [0, tope], { ...clamp, easing: Easing.in(Easing.quad) });
        return <group key={i} position={[(i - (n - 1) / 2) * sep + 0.07, 0, 0]} rotation={[0, 0, -g]}><Bloque t={[0.14, 1.15, 0.6]} p={[-0.07, 0.575, 0]}>{ult ? <Acento /> : <Yeso />}</Bloque></group>;
      })}
    </Pieza3D>
  );
};

const texto3D = (t: string, tinta: string) => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d')!; g.fillStyle = tinta; g.font = '700 78px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 64, 69, 104);
  const x = new THREE.CanvasTexture(cv); x.colorSpace = THREE.SRGBColorSpace; return x;
};
export const Celular3D: React.FC<Base & { mensajes?: number; cada?: number; numero?: number }> = (props) => {
  const [base, { mensajes = 4, cada = 8, numero }] = partir(props);
  const f = useCurrentFrame() - (props.desde ?? 0) - 14;
  const tex = useMemo(() => (numero === undefined ? null : texto3D(String(numero), '#ffffff')), [numero]);
  const pop = (d: number) => interpolate(f, [d, d + 4, d + 7], [0.001, 1.12, 1], clamp);
  return (
    <Pieza3D {...base}>
      <group position={[0, 1.5, 0]} rotation={[-0.06, 0, 0]}>
        <Bloque t={[1.45, 2.9, 0.18]} radio={0.09}><Yeso /></Bloque>
        <Bloque t={[1.27, 2.68, 0.02]} p={[0, 0, 0.09]} radio={0.01}><Yeso tono="#17171a" /></Bloque>
        {Array.from({ length: mensajes }, (_, i) => { const der = i % 2 === 1, w = 0.62 + hash(i + 4) * 0.26; return <group key={i} position={[(der ? 1 : -1) * (0.54 - w / 2), 0.95 - i * 0.5, 0.15]} scale={pop(i * cada)}><Bloque t={[w, 0.32, 0.12]} radio={0.06}>{der ? <Acento /> : <Yeso tono="#c9c7c2" />}</Bloque></group>; })}
        {tex && <group position={[0.68, 1.4, 0.2]} scale={pop(mensajes * cada)}><mesh castShadow rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.31, 0.31, 0.14, 36]} /><Acento brillo={0.4} /></mesh><mesh position={[0, 0, 0.075]}><planeGeometry args={[0.5, 0.5]} /><meshBasicMaterial map={tex} transparent /></mesh></group>}
      </group>
    </Pieza3D>
  );
};

export const Monedas: React.FC<Base & { n?: number; cada?: number }> = (props) => {
  const [base, { n = 9, cada = 4 }] = partir(props);
  const f = useCurrentFrame() - (props.desde ?? 0);
  return (
    <Pieza3D {...base} desde={undefined}>
      {Array.from({ length: n }, (_, i) => {
        const t = f - i * cada;
        if (t < 0) return null;
        const y = 0.09 + i * 0.17;
        return <group key={i} position={[(hash(i) - 0.5) * 0.1, interpolate(t, [0, 7, 9, 11], [y + 3.5, y, y + 0.05, y], { ...clamp, easing: Easing.in(Easing.quad) }), (hash(i + 5) - 0.5) * 0.1]}><mesh castShadow receiveShadow><cylinderGeometry args={[0.58, 0.58, 0.15, 48]} />{i === n - 1 ? <Acento /> : <Yeso />}</mesh><mesh position={[0, 0.076, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.44, 0.018, 8, 48]} />{i === n - 1 ? <Acento /> : <Yeso tono="#b9b7b2" />}</mesh></group>;
      })}
    </Pieza3D>
  );
};

export const Reloj3D: React.FC<Base & { vueltas?: number }> = (props) => {
  const [base, { vueltas = 0.4 }] = partir(props);
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const g = -(f / fps) * vueltas * Math.PI * 2;
  const aguja = (r: number, a: number, acento: boolean, z: number) => <group rotation={[0, 0, a]} position={[0, 0, z]}><Bloque t={[acento ? 0.08 : 0.12, r, 0.05]} p={[0, r / 2 - 0.08, 0]} radio={0.02}>{acento ? <Acento /> : <Yeso tono={OSCURO} />}</Bloque></group>;
  return (
    <Pieza3D {...base}>
      <Bloque t={[1.1, 0.16, 0.7]} p={[0, 0.08, 0]}><Yeso tono={OSCURO} /></Bloque>
      <group position={[0, 1.42, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow><cylinderGeometry args={[1.28, 1.28, 0.3, 64]} /><Yeso /></mesh>
        <mesh position={[0, 0, 0.15]}><torusGeometry args={[1.2, 0.08, 14, 64]} /><Yeso /></mesh>
        {Array.from({ length: 12 }, (_, i) => <group key={i} rotation={[0, 0, (i / 12) * Math.PI * 2]}><Bloque t={[i % 3 ? 0.035 : 0.07, i % 3 ? 0.12 : 0.2, 0.03]} p={[0, 0.98, 0.165]} radio={0.01}><Yeso tono={OSCURO} /></Bloque></group>)}
        {aguja(0.66, g / 12 - 1, false, 0.2)}{aguja(1, g, true, 0.25)}
      </group>
    </Pieza3D>
  );
};

type Camara = { de: V3; a?: V3; mira: V3; desde?: number; hasta?: number };
const Ojo: React.FC<Camara> = ({ de, a = de, mira, desde = 0, hasta }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { camera } = useThree();
  const k = interpolate(f, [desde, hasta ?? durationInFrames], [0, 1], { ...clamp, easing: Easing.inOut(Easing.sin) });
  camera.position.set(...(de.map((v, i) => v + (a[i] - v) * k) as V3));
  camera.lookAt(...mira);
  return null;
};
/** One hard spotlight from above, its beam in the dust (drawn over the canvas) and a faint rim so the back edge never disappears. */
const Luces: React.FC<{ foco: [number, number] }> = ({ foco }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [x, z] = foco;
  const blanco = useMemo(() => { const o = new THREE.Object3D(); o.position.set(x, 0, z); return o; }, [x, z]);
  return (
    <>
      <ambientLight intensity={0.16} /><primitive object={blanco} />
      <spotLight position={[x - 1.6, 9, z + 3.6]} target={blanco} angle={0.36} penumbra={0.55} intensity={330} decay={2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-radius={5} />
      <directionalLight position={[4, 3.5, -5]} intensity={0.9} color="#cfd8ff" /><directionalLight position={[-5, 2, 4]} intensity={0.28} />
      {Array.from({ length: 34 }, (_, i) => <mesh key={i} position={[x + (hash(i) - 0.5) * 3.6, (hash(i + 50) * 5 + (f / fps) * 0.07 * (1 + hash(i + 7))) % 5, z + (hash(i + 90) - 0.5) * 3]}><sphereGeometry args={[0.009, 5, 4]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.4} /></mesh>)}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[60, 60]} /><meshStandardMaterial color="#3a3a3f" roughness={0.9} /></mesh>
    </>
  );
};
export const Escenario3D: React.FC<{ camara?: Camara; color?: string; foco?: [number, number]; children: React.ReactNode }> = ({ camara = { de: [0.9, 2.5, 8.4], a: [-0.5, 2.2, 7.7], mira: [0, 1.75, 0] }, color = COLOR, foco = [0, 0], children }) => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: '#08080a' }}>
      <ThreeCanvas width={width} height={height} shadows camera={{ fov: 46, near: 0.1, far: 80, position: camara.de }}>
        <color attach="background" args={['#08080a']} /><fog attach="fog" args={['#08080a', 9, 19]} />
        <Ojo {...camara} /><Luces foco={foco} />
        <ColorCtx.Provider value={color}>{children}</ColorCtx.Provider>
      </ThreeCanvas>
      <AbsoluteFill style={{ filter: 'blur(26px)', mixBlendMode: 'screen' }}><AbsoluteFill style={{ background: 'linear-gradient(rgba(255,255,255,0.2), rgba(255,255,255,0.05) 45%, transparent 72%)', clipPath: `polygon(${30 + foco[0] * 6}% -5%, ${42 + foco[0] * 6}% -5%, ${92 + foco[0] * 14}% 74%, ${10 + foco[0] * 14}% 74%)` }} /></AbsoluteFill>
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 55%, transparent 45%, rgba(0,0,0,0.6) 100%)' }} />
    </AbsoluteFill>
  );
};

export const TituloEscena: React.FC<{ texto: string; clave?: string; desde?: number; claveDesde?: number; top?: number; color?: string }> = ({ texto, clave, desde = 0, claveDesde, top = 160, color = COLOR }) => {
  const f = useCurrentFrame(), d = claveDesde ?? desde + 8;
  const e = (q: number) => interpolate(f, [q, q + 9], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const caja = interpolate(f, [d + 3, d + 10], [0, 1], clamp);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, color: '#fff', zIndex: 20 }}>
      <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: Math.min(48, 1150 / Math.max(1, texto.length)), letterSpacing: -1, opacity: e(desde), transform: `translateY(${(1 - e(desde)) * 18}px)`, whiteSpace: 'nowrap' }}>{texto}</div>
      {clave && f >= d && (
        <div style={{ position: 'relative', fontFamily: SERIF, fontStyle: 'italic', fontSize: Math.min(118, 1350 / Math.max(1, clave.length)), lineHeight: 1, padding: '0 22px 12px', opacity: e(d), transform: `scale(${0.94 + 0.06 * e(d)})`, whiteSpace: 'nowrap' }}>
          {clave}
          <div style={{ position: 'absolute', inset: 0, border: `3px solid ${color}`, opacity: caja }} />
          {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => <div key={`${x}${y}`} style={{ position: 'absolute', left: `${x * 100}%`, top: `${y * 100}%`, width: 13, height: 13, margin: -7, background: '#fff', border: `3px solid ${color}`, boxSizing: 'border-box', transform: `scale(${caja})` }} />)}
        </div>
      )}
    </div>
  );
};
export const RotuloEscena: React.FC<{ texto: string; x: number; y: number; desde?: number; hasta?: number }> = ({ texto, x, y, desde = 0, hasta = Infinity }) => {
  const f = useCurrentFrame();
  if (f < desde || f >= hasta) return null;
  const e = interpolate(f, [desde, desde + 7], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  return <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, ${-50 + (1 - e) * 30}%)`, opacity: e, fontFamily: SANS, fontWeight: 700, fontSize: 27, color: '#fff', background: 'rgba(16,16,19,0.82)', border: '1.5px solid rgba(255,255,255,0.35)', borderRadius: 10, padding: '8px 16px', whiteSpace: 'nowrap', zIndex: 18 }}>{texto}</div>;
};
export const Apagon: React.FC<{ desde: number }> = ({ desde }) => {
  const t = useCurrentFrame() - desde;
  if (t < 0 || t >= 14) return null;
  return <AbsoluteFill style={{ zIndex: 40, background: '#050506', opacity: [0.55, 0.2, 0.85, 0.7, 1, 1, 1, 1, 0.45, 0.8, 0.3, 0.45, 0.18, 0.08][t] }} />;
};
