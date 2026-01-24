/**
 * Talking Nebula - State-Aware Animated Cosmic Drum Effect
 *
 * Uses Three.js + React Three Fiber to create a pulsing energy orb
 * that reacts to the Animal's speaking state AND beats to the tempo.
 *
 * Animation states:
 * - Idle: Gentle swirling, slow rotation
 * - Speaking: Increased energy, faster movement, pulsing
 * - Playing: Multi-layered drum-like pulsing synced to BPM
 *   - Inner core: hits on beat 1 (kick)
 *   - Middle ring: hits on beats 2 & 4 (snare)
 *   - Outer shell: steady 8th notes (hi-hat)
 */

import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Points, PointMaterial } from '@react-three/drei';
import * as THREE from 'three';

// State color mapping - matches CSS design tokens
const STATE_COLORS: Record<string, { primary: string; glow: string; accent: string }> = {
  idleArmed: { primary: '#64748b', glow: '#475569', accent: '#94a3b8' },
  idleListening: { primary: '#06b6d4', glow: '#0891b2', accent: '#22d3ee' },
  speaking: { primary: '#f59e0b', glow: '#d97706', accent: '#fbbf24' },
  waitingForRequest: { primary: '#94a3b8', glow: '#64748b', accent: '#cbd5e1' },
  clarifying: { primary: '#fb923c', glow: '#ea580c', accent: '#fdba74' },
  lookingUpGrooves: { primary: '#3b82f6', glow: '#2563eb', accent: '#60a5fa' },
  announceAudition: { primary: '#8b5cf6', glow: '#7c3aed', accent: '#a78bfa' },
  auditioning: { primary: '#8b5cf6', glow: '#7c3aed', accent: '#a78bfa' },
  unsureSelection: { primary: '#7c3aed', glow: '#6d28d9', accent: '#a78bfa' },
  replayingOne: { primary: '#10b981', glow: '#059669', accent: '#34d399' },
  jamming: { primary: '#10b981', glow: '#059669', accent: '#34d399' },
  feedback: { primary: '#14b8a6', glow: '#0d9488', accent: '#2dd4bf' },
  error: { primary: '#f97316', glow: '#ea580c', accent: '#fb923c' },
};

const DEFAULT_COLORS = { primary: '#60a5fa', glow: '#3b82f6', accent: '#93c5fd' };

interface TalkingNebulaProps {
  isSpeaking: boolean;
  machineState?: string;
  tempoBpm?: number;
}

// Inner core - "Kick drum" - pulses hard on beat 1
function DrumCore({
  isSpeaking,
  colors,
  beatPhase,
  isPlaying,
}: {
  isSpeaking: boolean;
  colors: { primary: string; glow: string; accent: string };
  beatPhase: number;
  isPlaying: boolean;
}) {
  const coreRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (!coreRef.current || !glowRef.current) return;

    // Rotate slowly
    coreRef.current.rotation.y += delta * 0.3;
    coreRef.current.rotation.x += delta * 0.1;

    let scale = 1;
    let glowScale = 1.8;
    let opacity = 0.5;

    if (isSpeaking) {
      // Speaking pulse
      scale = 1 + Math.sin(state.clock.elapsedTime * 6) * 0.15;
      glowScale = 2 + Math.sin(state.clock.elapsedTime * 6) * 0.3;
      opacity = 0.7;
    } else if (isPlaying) {
      // Kick drum hit on beat 1 (beatPhase 0-0.25)
      const kickHit = beatPhase < 0.25 ? Math.pow(1 - beatPhase / 0.25, 2) : 0;
      scale = 1 + kickHit * 0.35;
      glowScale = 1.8 + kickHit * 0.8;
      opacity = 0.5 + kickHit * 0.3;
    } else {
      // Gentle breathing
      scale = 1 + Math.sin(state.clock.elapsedTime * 0.8) * 0.05;
      glowScale = 1.8 + Math.sin(state.clock.elapsedTime * 0.8) * 0.1;
    }

    coreRef.current.scale.setScalar(scale);
    glowRef.current.scale.setScalar(glowScale);
    (glowRef.current.material as THREE.MeshBasicMaterial).opacity = opacity * 0.4;
  });

  return (
    <group>
      {/* Core sphere */}
      <mesh ref={coreRef}>
        <sphereGeometry args={[0.6, 64, 64]} />
        <meshBasicMaterial
          color={isSpeaking ? '#ffffff' : colors.primary}
          transparent
          opacity={0.9}
        />
      </mesh>
      {/* Core glow */}
      <mesh ref={glowRef}>
        <sphereGeometry args={[0.65, 32, 32]} />
        <meshBasicMaterial
          color={colors.accent}
          transparent
          opacity={0.2}
          blending={THREE.AdditiveBlending}
          side={THREE.BackSide}
        />
      </mesh>
    </group>
  );
}

// Middle ring - "Snare" - pulses on beats 2 and 4
function DrumRing({
  isSpeaking,
  colors,
  beatPhase,
  isPlaying,
}: {
  isSpeaking: boolean;
  colors: { primary: string; glow: string; accent: string };
  beatPhase: number;
  isPlaying: boolean;
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  const timeRef = useRef(0);

  useFrame((state, delta) => {
    if (!ringRef.current) return;
    timeRef.current += delta;

    // Rotate opposite to core
    ringRef.current.rotation.z += delta * 0.15;
    ringRef.current.rotation.x = Math.sin(timeRef.current * 0.3) * 0.2;

    let scale = 1;
    let opacity = 0.25;

    if (isSpeaking) {
      scale = 1 + Math.sin(state.clock.elapsedTime * 5) * 0.12;
      opacity = 0.4;
    } else if (isPlaying) {
      // Snare hits on beats 2 and 4 (beatPhase 0.25-0.5 and 0.75-1.0)
      const beat2Hit = beatPhase >= 0.25 && beatPhase < 0.5
        ? Math.pow(1 - (beatPhase - 0.25) / 0.25, 2) : 0;
      const beat4Hit = beatPhase >= 0.75
        ? Math.pow(1 - (beatPhase - 0.75) / 0.25, 2) : 0;
      const snareHit = Math.max(beat2Hit, beat4Hit);

      scale = 1 + snareHit * 0.25;
      opacity = 0.25 + snareHit * 0.35;
    }

    ringRef.current.scale.setScalar(scale);
    (ringRef.current.material as THREE.MeshBasicMaterial).opacity = opacity;
  });

  return (
    <mesh ref={ringRef} scale={[2.2, 2.2, 0.1]}>
      <torusGeometry args={[1, 0.15, 16, 64]} />
      <meshBasicMaterial
        color={colors.primary}
        transparent
        opacity={0.25}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}

// Outer shell particles - "Hi-hat" - steady 8th note pulse
function DrumShell({
  isSpeaking,
  colors,
  beatPhase,
  isPlaying,
}: {
  isSpeaking: boolean;
  colors: { primary: string; glow: string; accent: string };
  beatPhase: number;
  isPlaying: boolean;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  const timeRef = useRef(0);

  const particleCount = isSpeaking ? 4000 : 2500;
  const positions = useMemo(() => {
    const positions = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      // Create shell distribution
      const radius = 2.5 + Math.random() * 1.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = radius * Math.cos(phi);
    }

    return positions;
  }, [particleCount]);

  useFrame((state, delta) => {
    if (!pointsRef.current) return;
    timeRef.current += delta;

    // Rotate shell
    pointsRef.current.rotation.y += delta * 0.08;
    pointsRef.current.rotation.x += delta * 0.03;

    let scale = 1;
    let size = 0.025;

    if (isSpeaking) {
      scale = 1 + Math.sin(state.clock.elapsedTime * 4) * 0.08;
      size = 0.04;
    } else if (isPlaying) {
      // Hi-hat on every 8th note (8 pulses per beat cycle)
      const eighthPhase = (beatPhase * 8) % 1;
      const hihatHit = eighthPhase < 0.3 ? Math.pow(1 - eighthPhase / 0.3, 3) : 0;

      scale = 1 + hihatHit * 0.08;
      size = 0.025 + hihatHit * 0.015;
    } else {
      // Gentle breathing
      scale = 1 + Math.sin(timeRef.current * 0.5) * 0.03;
    }

    pointsRef.current.scale.setScalar(scale);
    (pointsRef.current.material as THREE.PointsMaterial).size = size;
  });

  return (
    <Points ref={pointsRef} positions={positions} stride={3} frustumCulled={false}>
      <PointMaterial
        transparent
        color={colors.glow}
        size={0.025}
        sizeAttenuation={true}
        depthWrite={false}
        opacity={isPlaying ? 0.7 : isSpeaking ? 0.8 : 0.5}
        blending={THREE.AdditiveBlending}
      />
    </Points>
  );
}

// Accent particles - floating energy specs
function EnergySpecs({
  colors,
  isPlaying,
  beatPhase,
}: {
  colors: { primary: string; glow: string; accent: string };
  isPlaying: boolean;
  beatPhase: number;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  const timeRef = useRef(0);

  const positions = useMemo(() => {
    const count = 500;
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const radius = 1.5 + Math.random() * 2;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 3;

      positions[i * 3] = radius * Math.cos(theta);
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = radius * Math.sin(theta);
    }

    return positions;
  }, []);

  useFrame((_, delta) => {
    if (!pointsRef.current) return;
    timeRef.current += delta;

    // Rotate specs
    pointsRef.current.rotation.y += delta * 0.2;

    if (isPlaying) {
      // Pulse outward on the beat
      const expand = beatPhase < 0.15 ? 1 + (0.15 - beatPhase) * 2 : 1;
      pointsRef.current.scale.setScalar(expand);
    }
  });

  return (
    <Points ref={pointsRef} positions={positions} stride={3} frustumCulled={false}>
      <PointMaterial
        transparent
        color={colors.accent}
        size={0.06}
        sizeAttenuation={true}
        depthWrite={false}
        opacity={isPlaying ? 0.6 : 0.3}
        blending={THREE.AdditiveBlending}
      />
    </Points>
  );
}

// Outer glow aura
function GlowAura({
  colors,
  isPlaying,
  beatPhase,
  isSpeaking,
}: {
  colors: { primary: string; glow: string; accent: string };
  isPlaying: boolean;
  beatPhase: number;
  isSpeaking: boolean;
}) {
  const auraRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!auraRef.current) return;

    let scale = 4;
    let opacity = 0.08;

    if (isSpeaking) {
      scale = 4.5 + Math.sin(state.clock.elapsedTime * 3) * 0.5;
      opacity = 0.15;
    } else if (isPlaying) {
      // Expand on beat 1
      const kickHit = beatPhase < 0.2 ? Math.pow(1 - beatPhase / 0.2, 2) : 0;
      scale = 4 + kickHit * 1.5;
      opacity = 0.08 + kickHit * 0.12;
    }

    auraRef.current.scale.setScalar(scale);
    (auraRef.current.material as THREE.MeshBasicMaterial).opacity = opacity;
  });

  return (
    <mesh ref={auraRef}>
      <sphereGeometry args={[1, 32, 32]} />
      <meshBasicMaterial
        color={colors.glow}
        transparent
        opacity={0.08}
        blending={THREE.AdditiveBlending}
        side={THREE.BackSide}
      />
    </mesh>
  );
}

export function TalkingNebula({
  isSpeaking,
  machineState = 'idleArmed',
  tempoBpm
}: TalkingNebulaProps) {
  const colors = STATE_COLORS[machineState] || DEFAULT_COLORS;
  const isPlayingState = ['auditioning', 'jamming', 'replayingOne', 'feedback'].includes(machineState);
  const effectiveTempo = isPlayingState && tempoBpm ? tempoBpm : undefined;

  // Track beat phase (0-1 representing position in a beat)
  const beatPhaseRef = useRef(0);
  const lastTimeRef = useRef(0);

  // Calculate beat phase in a component that has access to useFrame
  function BeatTracker() {
    useFrame((state) => {
      if (effectiveTempo) {
        const beatDuration = 60 / effectiveTempo;
        const elapsed = state.clock.elapsedTime - lastTimeRef.current;
        beatPhaseRef.current = (beatPhaseRef.current + elapsed / beatDuration) % 1;
        lastTimeRef.current = state.clock.elapsedTime;
      }
    });
    return null;
  }

  return (
    <div style={{
      width: '100%',
      height: '100%',
      background: 'radial-gradient(ellipse at center, rgba(15, 23, 42, 0.95) 0%, rgba(2, 6, 23, 1) 100%)',
      position: 'relative',
      overflow: 'hidden',
    }}>
      <Canvas camera={{ position: [0, 0, 5], fov: 55 }}>
        <BeatTracker />

        {/* Ambient lighting */}
        <ambientLight intensity={0.1} />
        <pointLight position={[0, 0, 3]} intensity={0.5} color={colors.primary} />

        {/* Glow aura */}
        <GlowAura
          colors={colors}
          isPlaying={!!effectiveTempo}
          beatPhase={beatPhaseRef.current}
          isSpeaking={isSpeaking}
        />

        {/* Energy specs */}
        <EnergySpecs
          colors={colors}
          isPlaying={!!effectiveTempo}
          beatPhase={beatPhaseRef.current}
        />

        {/* Outer shell - hi-hat */}
        <DrumShell
          isSpeaking={isSpeaking}
          colors={colors}
          beatPhase={beatPhaseRef.current}
          isPlaying={!!effectiveTempo}
        />

        {/* Middle ring - snare */}
        <DrumRing
          isSpeaking={isSpeaking}
          colors={colors}
          beatPhase={beatPhaseRef.current}
          isPlaying={!!effectiveTempo}
        />

        {/* Inner core - kick */}
        <DrumCore
          isSpeaking={isSpeaking}
          colors={colors}
          beatPhase={beatPhaseRef.current}
          isPlaying={!!effectiveTempo}
        />
      </Canvas>
    </div>
  );
}
