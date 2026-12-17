/**
 * Bàn cờ 3D của CLB30 (three.js qua @react-three/fiber). Hình khối và chữ trên ô đều tự vẽ:
 * mặt ô là ảnh canvas vẽ tại chỗ, nhà / hotel / quân cờ là khối hình học đơn giản.
 */
import { cupMult, mapOf, rentOf, type GameState, type TileDef } from '@clb30/engine';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { gridPos, initial, tileName } from './Board';
import { money } from './format';

const TILE = 0.96;
const TEX = 256;

interface Props {
  game: GameState;
  pos: Record<string, number>;
  selectable: number[];
  onTile: (i: number) => void;
  center: ReactNode;
}

function tileXZ(i: number): [number, number] {
  const { row, col } = gridPos(i);
  return [col - 4, row - 4];
}

const CORNER_ICON: Record<string, string> = { start: '➜', jail: '☕', cup: '🏆', travel: '✈' };
const KIND_BG: Record<string, string> = {
  chance: '#ffe9a8',
  tax: '#f4d3d3',
  resort: '#cdeee6',
  start: '#0f3d3e',
  jail: '#0f3d3e',
  cup: '#0f3d3e',
  travel: '#0f3d3e',
};

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

/** Vẽ mặt ô lên canvas */
function drawTile(
  def: TileDef,
  opts: { group?: string; owner?: string; label: string; price: string; festival: boolean; cup: number | null; blackout: boolean },
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  const ctx = c.getContext('2d')!;
  const corner = def.side < 0;
  ctx.fillStyle = KIND_BG[def.kind] ?? '#fffaf0';
  ctx.fillRect(0, 0, TEX, TEX);
  if (opts.owner) {
    ctx.fillStyle = opts.owner;
    ctx.globalAlpha = 0.18;
    ctx.fillRect(0, 0, TEX, TEX);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 16;
    ctx.strokeStyle = opts.owner;
    ctx.strokeRect(8, 8, TEX - 16, TEX - 16);
  }
  if (opts.group) {
    ctx.fillStyle = opts.group;
    ctx.fillRect(0, 0, TEX, 56);
  }
  const fg = corner ? '#ffc857' : def.kind === 'chance' ? '#6b4b00' : def.kind === 'tax' ? '#6b1d1d' : '#1d2b2c';
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const font = '"Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  if (corner || def.kind === 'chance' || def.kind === 'resort') {
    ctx.font = `${corner ? 96 : 64}px ${font}`;
    const icon = corner ? CORNER_ICON[def.kind] : def.kind === 'chance' ? '?' : '⌂';
    ctx.fillText(icon ?? '', TEX / 2, corner ? 100 : 96);
  }
  ctx.font = `800 ${corner ? 36 : 42}px ${font}`;
  const lines = wrapText(ctx, opts.label, TEX - 30).slice(0, 2);
  const baseY = corner ? 186 : def.kind === 'city' ? 112 : 160;
  lines.forEach((l, k) => ctx.fillText(l, TEX / 2, baseY + k * 42 - (lines.length - 1) * 21));
  if (opts.price) {
    ctx.font = `700 38px ${font}`;
    ctx.fillStyle = opts.owner ? '#1d2b2c' : '#4f5b5c';
    ctx.fillText(opts.price, TEX / 2, def.kind === 'city' ? 200 : 214);
  }
  ctx.font = `44px ${font}`;
  if (opts.festival) ctx.fillText('🎉', 40, 88);
  if (opts.blackout) ctx.fillText('⚡', TEX - 40, 88);
  if (opts.cup) {
    ctx.fillStyle = '#ffc857';
    ctx.fillRect(TEX - 110, 66, 96, 46);
    ctx.fillStyle = '#3a2a00';
    ctx.font = `800 34px ${font}`;
    ctx.fillText(`×${opts.cup}`, TEX - 62, 90);
  }
  return c;
}

function TileMesh({
  game,
  def,
  selectable,
  dim,
  onTile,
}: {
  game: GameState;
  def: TileDef;
  selectable: boolean;
  dim: boolean;
  onTile: (i: number) => void;
}) {
  const t = game.tiles[def.index]!;
  const owner = game.players.find((p) => p.id === t.owner)?.color;
  const group = mapOf(game).groups.find((g) => g.id === def.group)?.color;
  const ownable = def.kind === 'city' || def.kind === 'resort';
  const price = ownable ? money(t.owner ? rentOf(game, def.index) : (def.price ?? 0)) : '';
  const cup = game.cup.tile === def.index ? cupMult(game) : null;
  const key = [owner, price, t.festival, cup, t.blackout > 0].join('|');
  const texture = useMemo(() => {
    const tex = new THREE.CanvasTexture(
      drawTile(def, {
        group,
        owner,
        label: tileName(def),
        price,
        festival: t.festival,
        cup,
        blackout: t.blackout > 0,
      }),
    );
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => texture.dispose(), [texture]);

  const glow = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (glow.current) {
      const m = glow.current.material as THREE.MeshBasicMaterial;
      m.opacity = 0.35 + 0.3 * Math.sin(clock.elapsedTime * 6);
    }
  });

  const [x, z] = tileXZ(def.index);
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onTile(def.index);
  };
  const isCorner = def.side < 0;
  const h = isCorner ? 0.22 : 0.16;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow onClick={click}>
        <boxGeometry args={[TILE, h, TILE]} />
        <meshStandardMaterial attach="material-0" color={isCorner ? '#0b2e2f' : '#e8dfcc'} />
        <meshStandardMaterial attach="material-1" color={isCorner ? '#0b2e2f' : '#e8dfcc'} />
        <meshStandardMaterial
          attach="material-2"
          map={texture}
          color={dim ? '#8a8a8a' : '#ffffff'}
          roughness={0.75}
        />
        <meshStandardMaterial attach="material-3" color="#cfc5b0" />
        <meshStandardMaterial attach="material-4" color={isCorner ? '#0b2e2f' : '#e8dfcc'} />
        <meshStandardMaterial attach="material-5" color={isCorner ? '#0b2e2f' : '#e8dfcc'} />
      </mesh>
      {selectable && (
        <mesh ref={glow} position={[0, h + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.36, 0.48, 4, 1, Math.PI / 4]} />
          <meshBasicMaterial color="#ffc857" transparent opacity={0.6} />
        </mesh>
      )}
      {t.owner && def.kind === 'city' && <Buildings3D level={t.level} color={owner!} y={h} />}
    </group>
  );
}

function Buildings3D({ level, color, y }: { level: number; color: string; y: number }) {
  if (level >= 4) {
    return (
      <group position={[0, y, 0.22]}>
        <mesh position={[0, 0.14, 0]} castShadow>
          <boxGeometry args={[0.5, 0.28, 0.2]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.3, 0]} castShadow>
          <boxGeometry args={[0.54, 0.05, 0.24]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>
    );
  }
  const xs = level === 1 ? [0] : level === 2 ? [-0.14, 0.14] : [-0.25, 0, 0.25];
  return (
    <group position={[0, y, 0.24]}>
      {xs.map((dx) => (
        <group key={dx} position={[dx, 0, 0]}>
          <mesh position={[0, 0.06, 0]} castShadow>
            <boxGeometry args={[0.16, 0.12, 0.14]} />
            <meshStandardMaterial color={color} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.15, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[0.13, 0.08, 4]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function labelTexture(text: string, color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Pawn3D({
  color,
  name,
  target,
  slot,
  active,
}: {
  color: string;
  name: string;
  target: number;
  slot: number;
  active: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const label = useMemo(() => labelTexture(initial(name), color), [name, color]);
  const off = useMemo<[number, number]>(() => [((slot % 2) * 2 - 1) * 0.18, (slot < 2 ? -1 : 1) * 0.16], [slot]);
  const [tx, tz] = tileXZ(target);
  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = 1 - Math.exp(-dt * 14);
    const gx = tx + off[0];
    const gz = tz + off[1];
    const dist = Math.hypot(gx - g.position.x, gz - g.position.z);
    g.position.x += (gx - g.position.x) * k;
    g.position.z += (gz - g.position.z) * k;
    // Nhảy lên khi đang đi, nhún nhẹ khi tới lượt
    const hop = Math.min(dist, 0.6) * 0.9;
    const bob = active ? Math.abs(Math.sin(clock.elapsedTime * 3)) * 0.06 : 0;
    g.position.y = 0.16 + hop + bob;
  });
  return (
    <group ref={ref} position={[tx + off[0], 0.16, tz + off[1]]}>
      <mesh position={[0, 0.04, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.17, 0.08, 24]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.12, 0.3, 24]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <sphereGeometry args={[0.1, 24, 16]} />
        <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
      </mesh>
      <sprite position={[0, 0.68, 0]} scale={[0.26, 0.26, 0.26]}>
        <spriteMaterial map={label} depthTest={false} />
      </sprite>
    </group>
  );
}

function CenterLogo() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(256, 256, 40, 256, 256, 360);
    g.addColorStop(0, '#1e6b5c');
    g.addColorStop(1, '#0f3d3e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(255,200,87,0.25)';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, 464, 464);
    return new THREE.CanvasTexture(c);
  }, []);
  return (
    <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[7 - 0.08, 7 - 0.08]} />
      <meshStandardMaterial map={tex} />
    </mesh>
  );
}

function Scene({ game, pos, selectable, onTile }: Omit<Props, 'center'>) {
  const map = mapOf(game);
  const cur = game.players[game.current]?.id;
  return (
    <>
      <ambientLight intensity={1.4} />
      <directionalLight
        position={[-4, 10, 6]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      {/* Đế bàn */}
      <mesh position={[0, -0.15, 0]} receiveShadow>
        <boxGeometry args={[9.4, 0.3, 9.4]} />
        <meshStandardMaterial color="#0b2e2f" roughness={0.8} />
      </mesh>
      <CenterLogo />
      {map.tiles.map((def) => (
        <TileMesh
          key={def.index}
          game={game}
          def={def}
          selectable={selectable.includes(def.index)}
          dim={selectable.length > 0 && !selectable.includes(def.index)}
          onTile={onTile}
        />
      ))}
      {game.players
        .filter((p) => !p.bankrupt)
        .map((p, k) => (
          <Pawn3D
            key={p.id}
            color={p.color}
            name={p.name}
            target={pos[p.id] ?? p.pos}
            slot={k}
            active={p.id === cur}
          />
        ))}
    </>
  );
}

export function Board3D({ game, pos, selectable, onTile, center }: Props) {
  return (
    <div className="board3d">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 13.2, 8.4], fov: 44 }}
        onCreated={({ camera }) => camera.lookAt(0, 0, 0.35)}
      >
        <Scene game={game} pos={pos} selectable={selectable} onTile={onTile} />
      </Canvas>
      <div className="center3d">{center}</div>
    </div>
  );
}
