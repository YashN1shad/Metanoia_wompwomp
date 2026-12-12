"use client";

import React, { useRef, useState, useEffect, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { Minus, Plus, RotateCcw, Maximize2, Minimize2, Zap } from "lucide-react";
import type { RackTelemetry } from "@/lib/carbonScheduler";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

interface DataCenterCanvasProps {
  racks: RackTelemetry[];
  selectedRackId: string;
  onSelectRack: (rackId: string) => void;
  cameraMode: "overview" | "aisle";
  isOptimized: boolean;
  isOptimizing: boolean;
  onRunCarbonShift: () => void;
}

type ViewOverlayMode = "carbon" | "power" | "thermal";
type CameraPreset = "overview" | "aisle" | "top";

const DEFAULT_CAMERA_POS = new THREE.Vector3(7.6, 5.8, 8.2);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.85, 0.2);

const AISLE_CAMERA_POS = new THREE.Vector3(-4.8, 2.35, 0.05);
const AISLE_TARGET = new THREE.Vector3(1.8, 1.05, 0.0);

const TOP_CAMERA_POS = new THREE.Vector3(0, 10.5, 0.4);
const TOP_TARGET = new THREE.Vector3(0, 0.5, 0);

function CameraRig({
  cameraMode,
  zoomFactor,
  resetSignal,
  selectedRack,
}: {
  cameraMode: CameraPreset;
  zoomFactor: number;
  resetSignal: number;
  selectedRack?: RackTelemetry;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const desiredPos = useRef(DEFAULT_CAMERA_POS.clone());
  const desiredTarget = useRef(DEFAULT_TARGET.clone());
  const isAnimating = useRef(false);

  useEffect(() => {
    if (cameraMode === "aisle") {
      desiredPos.current.copy(AISLE_CAMERA_POS);
      desiredTarget.current.copy(AISLE_TARGET);
    } else if (cameraMode === "top") {
      desiredPos.current.copy(TOP_CAMERA_POS);
      desiredTarget.current.copy(TOP_TARGET);
    } else {
      const base = DEFAULT_CAMERA_POS.clone();
      const target = DEFAULT_TARGET.clone();
      const dir = base.clone().sub(target).multiplyScalar(1 / zoomFactor);
      desiredPos.current.copy(target).add(dir);
      desiredTarget.current.copy(target);
    }
    isAnimating.current = true;
  }, [cameraMode, zoomFactor, resetSignal]);

  useEffect(() => {
    if (selectedRack && cameraMode === "overview") {
      // Subtle focus nudge toward selected rack without breaking isometric composition
      const [rx, , rz] = selectedRack.gridPosition;
      desiredTarget.current.set(rx * 0.22, 0.85, rz * 0.22);
      isAnimating.current = true;
    }
  }, [selectedRack, cameraMode]);

  useFrame((_, delta) => {
    if (!isAnimating.current || !controlsRef.current) return;
    const step = Math.min(1, delta * 4.5);
    camera.position.lerp(desiredPos.current, step);
    controlsRef.current.target.lerp(desiredTarget.current, step);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(desiredPos.current) < 0.03 &&
      controlsRef.current.target.distanceTo(desiredTarget.current) < 0.03
    ) {
      isAnimating.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={3.2}
      maxDistance={16}
      maxPolarAngle={Math.PI / 2.15}
      minPolarAngle={0.25}
      onStart={() => {
        isAnimating.current = false;
      }}
    />
  );
}

function ServerRack({
  rack,
  isSelected,
  isOptimized,
  overlayMode,
  onSelect,
}: {
  rack: RackTelemetry;
  isSelected: boolean;
  isOptimized: boolean;
  overlayMode: ViewOverlayMode;
  onSelect: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const glowRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const ledGroupRef = useRef<THREE.Group | null>(null);

  const [x, , z] = rack.gridPosition;
  const isRowA = rack.row === "A";
  // Face toward the center aisle
  const facingRotY = isRowA ? 0 : Math.PI;

  const statusColor = useMemo(() => {
    if (overlayMode === "power") {
      const ratio = rack.powerDrawKw / Math.max(1, rack.capacityKw);
      return ratio > 0.75 ? "#F43F5E" : ratio > 0.45 ? "#F59E0B" : "#10B981";
    }
    if (overlayMode === "thermal") {
      return rack.cpuLoadPct > 75 ? "#F43F5E" : rack.cpuLoadPct > 50 ? "#F59E0B" : "#06B6D4";
    }
    if (isSelected) return "#3B82F6";
    if (rack.isGreenWindow) return "#10B981";
    return "#F59E0B";
  }, [isSelected, rack.isGreenWindow, rack.powerDrawKw, rack.capacityKw, rack.cpuLoadPct, overlayMode]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (glowRef.current) {
      glowRef.current.opacity = isSelected
        ? 0.55 + Math.sin(t * 3.2) * 0.2
        : hovered
        ? 0.35
        : 0.0;
    }
  });

  const bladeCount = 10;

  return (
    <group
      position={[x, 0, z]}
      rotation={[0, facingRotY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "auto";
      }}
    >
      {/* Rack Plinth */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.08, 0.1, 1.18]} />
        <meshStandardMaterial color="#141820" metalness={0.6} roughness={0.5} />
      </mesh>

      {/* Main Metallic Cabinet */}
      <RoundedBox
        args={[1.02, 2.15, 1.12]}
        radius={0.03}
        smoothness={4}
        position={[0, 1.15, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={isSelected ? "#2c4063" : "#2d3748"}
          metalness={0.55}
          roughness={0.34}
        />
      </RoundedBox>

      {/* Front Recessed Mesh Door */}
      <mesh position={[0, 1.15, 0.565]}>
        <planeGeometry args={[0.88, 1.98]} />
        <meshStandardMaterial
          color="#18202c"
          metalness={0.4}
          roughness={0.6}
        />
      </mesh>

      {/* Top Front Status Bar */}
      <mesh position={[0, 2.18, 0.568]}>
        <boxGeometry args={[0.86, 0.04, 0.02]} />
        <meshBasicMaterial color={statusColor} />
      </mesh>

      {/* Server Blades & Activity LEDs */}
      <group ref={ledGroupRef} position={[0, 0.34, 0.572]}>
        {Array.from({ length: bladeCount }).map((_, idx) => {
          const y = idx * 0.18;
          const isActiveBlade = idx < Math.round((rack.cpuLoadPct / 100) * bladeCount);
          const ledColor = !isActiveBlade
            ? "#2A313D"
            : rack.isGreenWindow
            ? idx % 3 === 0
              ? "#06B6D4"
              : "#10B981"
            : "#F59E0B";

          return (
            <group key={idx} position={[0, y, 0]}>
              <mesh>
                <boxGeometry args={[0.82, 0.11, 0.015]} />
                <meshStandardMaterial
                  color="#283344"
                  metalness={0.5}
                  roughness={0.38}
                />
              </mesh>
              {/* Status LED strip */}
              <mesh position={[-0.33, 0, 0.01]}>
                <boxGeometry args={[0.08, 0.025, 0.01]} />
                <meshBasicMaterial color={ledColor} />
              </mesh>
              {/* Secondary telemetry LED */}
              <mesh position={[0.31, 0, 0.01]}>
                <boxGeometry args={[0.04, 0.025, 0.01]} />
                <meshBasicMaterial
                  color={isSelected ? "#60A5FA" : isOptimized ? "#10B981" : "#3B82F6"}
                />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Top Roof Cooling Unit */}
      <mesh position={[0, 2.245, 0]}>
        <boxGeometry args={[0.86, 0.05, 0.92]} />
        <meshStandardMaterial color="#242A36" metalness={0.8} roughness={0.3} />
      </mesh>

      {/* Glowing Edge Highlight Frame (Selected / Hovered) */}
      {(isSelected || hovered) && (
        <group position={[0, 1.15, 0]}>
          {/* Vertical glowing corner pillars */}
          {[
            [-0.525, 0.575],
            [0.525, 0.575],
            [-0.525, -0.575],
            [0.525, -0.575],
          ].map(([cx, cz], i) => (
            <mesh key={i} position={[cx, 0, cz]}>
              <boxGeometry args={[0.028, 2.2, 0.028]} />
              <meshBasicMaterial
                color={isSelected ? "#3B82F6" : statusColor}
                transparent
                opacity={isSelected ? 0.95 : 0.6}
              />
            </mesh>
          ))}
          {/* Top & Bottom Front Edge Glow */}
          <mesh position={[0, 1.09, 0.575]}>
            <boxGeometry args={[1.07, 0.028, 0.028]} />
            <meshBasicMaterial color={isSelected ? "#60A5FA" : statusColor} />
          </mesh>
          <mesh position={[0, -1.09, 0.575]}>
            <boxGeometry args={[1.07, 0.028, 0.028]} />
            <meshBasicMaterial color={isSelected ? "#60A5FA" : statusColor} />
          </mesh>
          {/* Subtle floor halo */}
          <mesh position={[0, -1.13, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.68, 0.88, 32]} />
            <meshBasicMaterial
              ref={glowRef}
              color={isSelected ? "#3B82F6" : statusColor}
              transparent
              opacity={0.45}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      )}

      {/* Top Status Beacon */}
      <mesh position={[0.38, 2.28, 0.42]}>
        <sphereGeometry args={[0.035, 12, 12]} />
        <meshBasicMaterial color={rack.isGreenWindow ? "#10B981" : "#F59E0B"} />
      </mesh>

      {/* Hover Tooltip */}
      {hovered && (
        <Html
          position={[0, 2.65, 0]}
          center
          distanceFactor={9}
          style={{ pointerEvents: "none" }}
        >
          <div className="w-48 rounded-lg border border-white/15 bg-[#111317]/95 px-3 py-2 text-xs shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">{rack.label}</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                  rack.isGreenWindow
                    ? "bg-emerald-500/15 text-emerald-400"
                    : "bg-amber-500/15 text-amber-400"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    rack.isGreenWindow ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {rack.isGreenWindow ? "Green" : "Peak"}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>Carbon Intensity</span>
              <span className="font-mono font-semibold text-emerald-400">
                {rack.gridIntensity} gCO₂
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>Scheduled Jobs</span>
              <span className="font-mono font-semibold text-sky-400">
                {rack.jobs.length} batch jobs
              </span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

function CoolingUnitAndTrays({ isOptimized }: { isOptimized: boolean }) {
  return (
    <group>
      {/* Overhead Cable Trays Row A & Row B */}
      {[-1.6, 1.6].map((zPos, idx) => (
        <group key={idx} position={[0, 2.58, zPos]}>
          <mesh>
            <boxGeometry args={[7.8, 0.06, 0.55]} />
            <meshStandardMaterial color="#1E2430" metalness={0.8} roughness={0.35} />
          </mesh>
          {/* Glowing fiber conduit */}
          <mesh position={[0, 0.04, 0]}>
            <boxGeometry args={[7.7, 0.02, 0.08]} />
            <meshBasicMaterial color={isOptimized ? "#06B6D4" : "#3B82F6"} />
          </mesh>
          {/* Vertical support struts */}
          {[-3.4, 0, 3.4].map((sx, sIdx) => (
            <mesh key={sIdx} position={[sx, -0.18, 0]}>
              <boxGeometry args={[0.05, 0.36, 0.05]} />
              <meshStandardMaterial color="#283040" metalness={0.7} roughness={0.4} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Cross-aisle cable bridge */}
      <mesh position={[0, 2.6, 0]}>
        <boxGeometry args={[0.55, 0.06, 3.2]} />
        <meshStandardMaterial color="#1E2430" metalness={0.8} roughness={0.35} />
      </mesh>

      {/* Auxiliary Foreground Cooling / PDU Unit */}
      <group position={[4.85, 0, 0.1]}>
        <RoundedBox
          args={[1.15, 1.65, 1.4]}
          radius={0.04}
          smoothness={4}
          position={[0, 0.85, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#191E28" metalness={0.65} roughness={0.4} />
        </RoundedBox>
        {/* Coolant status strip */}
        <mesh position={[-0.58, 1.1, 0]}>
          <boxGeometry args={[0.02, 0.75, 0.14]} />
          <meshBasicMaterial color={isOptimized ? "#10B981" : "#3B82F6"} />
        </mesh>
        {/* Top condenser fan housing */}
        <mesh position={[0, 1.7, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.18, 0.36, 24]} />
          <meshStandardMaterial color="#273042" metalness={0.7} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
}

function FloorGrid() {
  return (
    <group>
      {/* Subtle dark architectural floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} receiveShadow>
        <planeGeometry args={[28, 28]} />
        <meshStandardMaterial color="#13161B" roughness={0.9} metalness={0.1} />
      </mesh>
      {/* Crisp architectural grid */}
      <gridHelper args={[24, 24, "#242C3A", "#1A202B"]} position={[0, 0.002, 0]} />
      {/* Center aisle cold-containment floor strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
        <planeGeometry args={[8.4, 1.7]} />
        <meshBasicMaterial color="#1B263B" transparent opacity={0.45} />
      </mesh>
    </group>
  );
}

export default function DataCenterCanvas({
  racks,
  selectedRackId,
  onSelectRack,
  cameraMode,
  isOptimized,
  isOptimizing,
  onRunCarbonShift,
}: DataCenterCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoomFactor, setZoomFactor] = useState(1.0);
  const [resetSignal, setResetSignal] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [overlayMode, setOverlayMode] = useState<ViewOverlayMode>("carbon");
  const [localCameraMode, setLocalCameraMode] = useState<CameraPreset>(cameraMode);

  const selectedRack = useMemo(
    () => racks.find((r) => r.id === selectedRackId),
    [racks, selectedRackId]
  );

  const handleZoomChange = (delta: number) => {
    setZoomFactor((prev) => Math.min(1.65, Math.max(0.65, Number((prev + delta).toFixed(2)))));
  };

  const handleReset = () => {
    setZoomFactor(1.0);
    setResetSignal((s) => s + 1);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/[0.06] bg-[#13161B]"
    >
      {/* Top-left subtle 3D scene status pill */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex items-center gap-2">
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#181B20]/85 px-3 py-1.5 text-xs backdrop-blur-md">
          <span
            className={`h-2 w-2 rounded-full ${
              isOptimized
                ? "bg-emerald-400 shadow-[0_0_8px_#10B981]"
                : "bg-amber-400 shadow-[0_0_8px_#F59E0B]"
            }`}
          />
          <span className="font-medium text-slate-200">
            Digital Twin • {localCameraMode === "aisle" ? "Aisle View" : localCameraMode === "top" ? "Top-Down" : "Isometric Hall"}
          </span>
        </div>
      </div>

      {/* Top-right 3D View Mode Switcher */}
      <div className="absolute right-4 top-4 z-10 flex items-center gap-1 rounded-full border border-white/10 bg-[#181B20]/90 p-1 text-[11px] backdrop-blur-md">
        {(
          [
            { id: "carbon", label: "Carbon" },
            { id: "power", label: "Power" },
            { id: "thermal", label: "Thermal" },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setOverlayMode(m.id)}
            className={`rounded-full px-2.5 py-1 font-medium transition ${
              overlayMode === m.id
                ? "bg-emerald-500/25 text-emerald-300"
                : "text-slate-400 hover:text-white"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* 3D Canvas */}
      <div className="h-full w-full flex-1">
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [7.6, 5.8, 8.2], fov: 32, near: 0.1, far: 100 }}
          gl={{
            antialias: true,
            powerPreference: "high-performance",
            toneMappingExposure: 1.28,
          }}
        >
          <color attach="background" args={["#141923"]} />
          <fog attach="fog" args={["#141923", 16, 32]} />

          <hemisphereLight args={["#dbeafe", "#1e293b", 1.15]} />
          <ambientLight intensity={0.9} />
          <directionalLight
            position={[8, 12, 8]}
            intensity={2.1}
            color="#f8fafc"
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
          />
          <directionalLight
            position={[-6, 7, 10]}
            intensity={1.25}
            color="#bae6fd"
          />
          <pointLight position={[-4, 4.5, -2]} intensity={1.5} color="#38bdf8" />
          <pointLight position={[3, 4.0, 3]} intensity={1.3} color="#10B981" />

          <FloorGrid />
          <CoolingUnitAndTrays isOptimized={isOptimized} />

          {racks.map((rack) => (
            <ServerRack
              key={rack.id}
              rack={rack}
              isSelected={rack.id === selectedRackId}
              isOptimized={isOptimized}
              overlayMode={overlayMode}
              onSelect={() => onSelectRack(rack.id)}
            />
          ))}

          <CameraRig
            cameraMode={localCameraMode}
            zoomFactor={zoomFactor}
            resetSignal={resetSignal}
            selectedRack={selectedRack}
          />
        </Canvas>
      </div>

      {/* Floating Bottom Canvas Toolbar */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2.5">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/10 bg-[#181B20]/90 px-3 py-1.5 shadow-xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => handleZoomChange(-0.15)}
            aria-label="Zoom out"
            className="rounded-full p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <input
            type="range"
            min={0.65}
            max={1.65}
            step={0.05}
            value={zoomFactor}
            onChange={(e) => setZoomFactor(parseFloat(e.target.value))}
            aria-label="Zoom slider"
            className="h-1 w-20 cursor-pointer accent-blue-500"
          />
          <button
            type="button"
            onClick={() => handleZoomChange(0.15)}
            aria-label="Zoom in"
            className="rounded-full p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-4 w-px bg-white/10" />

          {(["overview", "top", "aisle"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setLocalCameraMode(preset)}
              className={`rounded-full px-2 py-1 text-[10px] font-semibold capitalize transition ${
                localCameraMode === preset
                  ? "bg-blue-500/25 text-blue-300"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {preset === "overview" ? "Iso" : preset}
            </button>
          ))}

          <div className="mx-1 h-4 w-px bg-white/10" />

          <button
            type="button"
            onClick={handleReset}
            title="Reset orbit"
            className="rounded-full p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Toggle fullscreen"
            className="rounded-full p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onRunCarbonShift}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold shadow-lg transition-all ${
            isOptimizing
              ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-300"
              : "border-emerald-400/40 bg-gradient-to-r from-emerald-500/25 via-cyan-500/20 to-blue-500/25 text-emerald-300 hover:border-emerald-400/70 hover:shadow-[0_0_20px_rgba(16,185,129,0.3)]"
          }`}
        >
          <Zap className={`h-3.5 w-3.5 ${isOptimizing ? "animate-spin" : "text-emerald-400"}`} />
          <span>{isOptimizing ? "Shifting Load..." : "Run Carbon Shift"}</span>
        </button>
      </div>
    </div>
  );
}
