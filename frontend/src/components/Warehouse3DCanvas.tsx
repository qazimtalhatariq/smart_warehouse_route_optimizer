"use client";

import React, { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Line, Html } from "@react-three/drei";
import * as THREE from "three";
import { WarehouseLayout, Product } from "@/types/warehouse";

/** Inputs from the warehouse API and selected route in the dashboard. */
interface Props {
  warehouse: WarehouseLayout;
  products: Product[];
  selectedSkus: string[];
  trajectory: number[][]; // [[floor, row, col], ...]
  routeColor?: string;
}

const FLOOR_HEIGHT = 3.2;

/**
 * Convert discrete (floor, row, column) coordinates to centered Three.js space.
 * Each coordinate calculation takes O(1) time and space.
 */
function toWorldPos(
  floor: number,
  row: number,
  col: number,
  rows: number,
  cols: number,
  yOffset = 0
): [number, number, number] {
  const x = col - cols / 2 + 0.5;
  const y = floor * FLOOR_HEIGHT + yOffset;
  const z = row - rows / 2 + 0.5;
  return [x, y, z];
}

/**
 * Move the picker marker continuously along the returned route points.
 * Route setup is O(T) in the parent; each animation frame is O(1).
 */
function AnimatedPicker({
  points,
  color,
}: {
  points: [number, number, number][];
  color: string;
}) {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!meshRef.current || points.length < 2) return;
    const speed = 2.5;
    const totalSegments = points.length - 1;
    const progress = (clock.getElapsedTime() * speed) % totalSegments;
    const segIdx = Math.floor(progress);
    const alpha = progress - segIdx;

    const p1 = new THREE.Vector3(...points[segIdx]);
    const p2 = new THREE.Vector3(...points[segIdx + 1]);
    meshRef.current.position.lerpVectors(p1, p2, alpha);
  });

  if (points.length === 0) return null;

  return (
    <mesh ref={meshRef} position={points[0]}>
      <sphereGeometry args={[0.24, 20, 20]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.5} />
    </mesh>
  );
}

export default function Warehouse3DCanvas({
  warehouse,
  products,
  selectedSkus,
  trajectory,
  routeColor = "#10b981",
}: Props) {
  /**
   * Compose floor grids, storage, elevators, station, route, and picker.
   * Time: O(F + R + E + P*S + T); F=floors, R=racks, E=elevators,
   * P=products, S=selected SKUs, and T=route points.
   */
  const { floors, rows, cols, racks, elevators, packing_station } = warehouse;

  const selectedCoordSet = useMemo(() => {
    // Use a set so each rack's selected state can be checked in O(1) average time.
    const s = new Set<string>();
    products.forEach((p) => {
      if (selectedSkus.includes(p.sku)) {
        s.add(`${p.location.floor}-${p.location.row}-${p.location.col}`);
      }
    });
    return s;
  }, [products, selectedSkus]);

  const routeWorldPoints = useMemo(() => {
    // Convert once per trajectory change instead of recalculating during every frame.
    return trajectory.map(([f, r, c]) =>
      toWorldPos(f, r, c, rows, cols, 0.25)
    );
  }, [trajectory, rows, cols]);

  return (
    <div className="relative h-[460px] w-full rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 shadow-2xl">
      {/* Legend Overlay */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap gap-2 bg-slate-900/85 backdrop-blur-md px-3 py-2 rounded-xl border border-slate-700/70 text-xs text-slate-200">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> Packing
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> Target Pick
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-500 inline-block" /> Rack
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 inline-block" /> Elevator
        </span>
      </div>

      <div className="absolute bottom-3 right-3 z-10 text-[11px] text-slate-400 bg-slate-900/80 px-2.5 py-1 rounded-lg border border-slate-800">
        Left-click: Rotate • Right-click: Pan • Scroll: Zoom
      </div>

      <Canvas camera={{ position: [8, 8.5, 9.5], fov: 45 }}>
        <color attach="background" args={["#020617"]} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[10, 15, 10]} intensity={1.2} />
        <pointLight position={[-6, 8, -6]} intensity={0.6} color="#38bdf8" />

        {/* Create one grid plate and floor label for every configured warehouse level. */}
        {Array.from({ length: floors }).map((_, f) => (
          <group key={`floor-${f}`} position={[0, f * FLOOR_HEIGHT, 0]}>
            <mesh receiveShadow position={[0, -0.05, 0]}>
              <boxGeometry args={[cols, 0.1, rows]} />
              <meshStandardMaterial
                color={f === 0 ? "#1e293b" : "#0f172a"}
                transparent
                opacity={f === 0 ? 0.95 : 0.45}
              />
            </mesh>
            <gridHelper
              args={[Math.max(rows, cols), Math.max(rows, cols), "#334155", "#1e293b"]}
              position={[0, 0.01, 0]}
              scale={[cols / Math.max(rows, cols), 1, rows / Math.max(rows, cols)]}
            />
            <Html position={[-cols / 2 - 0.7, 0.2, 0]} center>
              <span className="px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase rounded bg-slate-800/90 text-cyan-300 border border-cyan-500/30 whitespace-nowrap">
                Floor {f}
              </span>
            </Html>
          </group>
        ))}

        {/* Highlight racks whose products are in the current selection. */}
        {racks.map((rack, idx) => {
          const isTarget = selectedCoordSet.has(`${rack.floor}-${rack.row}-${rack.col}`);
          const pos = toWorldPos(rack.floor, rack.row, rack.col, rows, cols, 0.45);
          return (
            <mesh key={`rack-${idx}`} position={pos}>
              <boxGeometry args={[0.78, 0.9, 0.78]} />
              <meshStandardMaterial
                color={isTarget ? "#f59e0b" : "#475569"}
                emissive={isTarget ? "#d97706" : "#000000"}
                emissiveIntensity={isTarget ? 0.6 : 0}
              />
            </mesh>
          );
        })}

        {/* Draw elevator stops and the transparent shaft between floors. */}
        {elevators.map((el, idx) => {
          const pos = toWorldPos(el.floor, el.row, el.col, rows, cols, 0.05);
          return (
            <mesh key={`el-${idx}`} position={pos}>
              <boxGeometry args={[0.88, 0.12, 0.88]} />
              <meshStandardMaterial color="#06b6d4" emissive="#0891b2" emissiveIntensity={0.8} />
            </mesh>
          );
        })}
        {elevators.length >= 2 && (
          <mesh
            position={toWorldPos(
              0,
              elevators[0].row,
              elevators[0].col,
              rows,
              cols,
              ((floors - 1) * FLOOR_HEIGHT) / 2
            )}
          >
            <boxGeometry args={[0.75, (floors - 1) * FLOOR_HEIGHT, 0.75]} />
            <meshStandardMaterial color="#22d3ee" transparent opacity={0.18} />
          </mesh>
        )}

        {/* The picker starts and ends its route at this packing station. */}
        <mesh
          position={toWorldPos(
            packing_station.floor,
            packing_station.row,
            packing_station.col,
            rows,
            cols,
            0.15
          )}
        >
          <cylinderGeometry args={[0.38, 0.42, 0.3, 24]} />
          <meshStandardMaterial color="#10b981" emissive="#059669" emissiveIntensity={0.9} />
        </mesh>

        {/* Plot the backend's ordered grid path after converting it to world space. */}
        {routeWorldPoints.length >= 2 && (
          <Line
            points={routeWorldPoints}
            color={routeColor}
            lineWidth={4}
            dashed={false}
          />
        )}

        {/* Animated Picker Sphere */}
        <AnimatedPicker points={routeWorldPoints} color={routeColor} />

        <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
      </Canvas>
    </div>
  );
}