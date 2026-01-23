/**
 * Talking Nebula - Animated cosmic cloud effect
 *
 * Uses Three.js + React Three Fiber to create a swirling nebula
 * that reacts to the Animal's speaking state.
 *
 * Animation states:
 * - Idle: Gentle swirling, slow rotation
 * - Speaking: Increased particle emission, faster movement, pulsing
 */

import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Points, PointMaterial } from '@react-three/drei';
import * as THREE from 'three';

interface TalkingNebulaProps {
  isSpeaking: boolean;
}

function NebulaParticles({ isSpeaking }: { isSpeaking: boolean }) {
  const pointsRef = useRef<THREE.Points>(null);
  const timeRef = useRef(0);

  // Generate particle positions
  const particleCount = isSpeaking ? 5000 : 3000;
  const positions = useMemo(() => {
    const positions = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      // Create a swirling, nebula-like distribution
      const radius = Math.random() * 4 + 0.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      // Convert spherical to cartesian with some noise
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = radius * Math.cos(phi);
    }

    return positions;
  }, [particleCount]);

  // Animate particles
  useFrame((_state, delta) => {
    if (!pointsRef.current) return;

    timeRef.current += delta;

    // Rotation speed based on speaking state
    const rotationSpeed = isSpeaking ? 0.3 : 0.1;
    pointsRef.current.rotation.y += delta * rotationSpeed;
    pointsRef.current.rotation.x += delta * rotationSpeed * 0.5;

    // Pulsing scale when speaking
    if (isSpeaking) {
      const pulse = 1 + Math.sin(timeRef.current * 3) * 0.1;
      pointsRef.current.scale.setScalar(pulse);
    } else {
      // Gentle breathing
      const breathe = 1 + Math.sin(timeRef.current * 0.5) * 0.05;
      pointsRef.current.scale.setScalar(breathe);
    }
  });

  return (
    <Points ref={pointsRef} positions={positions} stride={3} frustumCulled={false}>
      <PointMaterial
        transparent
        color={isSpeaking ? '#88ccff' : '#6699cc'}
        size={isSpeaking ? 0.05 : 0.03}
        sizeAttenuation={true}
        depthWrite={false}
        opacity={0.8}
        blending={THREE.AdditiveBlending}
      />
    </Points>
  );
}

function NebulaCore({ isSpeaking }: { isSpeaking: boolean }) {
  const sphereRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (!sphereRef.current) return;

    // Rotate core
    sphereRef.current.rotation.y += delta * 0.2;

    // Pulse intensity when speaking
    if (isSpeaking) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 4) * 0.2;
      sphereRef.current.scale.setScalar(pulse);
    }
  });

  return (
    <mesh ref={sphereRef}>
      <sphereGeometry args={[0.5, 32, 32]} />
      <meshBasicMaterial
        color={isSpeaking ? '#ffffff' : '#4488cc'}
        transparent
        opacity={isSpeaking ? 0.6 : 0.3}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}

function NebulaGlow({ isSpeaking }: { isSpeaking: boolean }) {
  const glowRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!glowRef.current) return;

    // Pulsing glow
    const pulse = isSpeaking
      ? 2.5 + Math.sin(state.clock.elapsedTime * 3) * 0.5
      : 2 + Math.sin(state.clock.elapsedTime * 0.8) * 0.3;
    glowRef.current.scale.setScalar(pulse);
  });

  return (
    <mesh ref={glowRef}>
      <sphereGeometry args={[1, 32, 32]} />
      <meshBasicMaterial
        color={isSpeaking ? '#5599ff' : '#3366aa'}
        transparent
        opacity={isSpeaking ? 0.15 : 0.08}
        blending={THREE.AdditiveBlending}
        side={THREE.BackSide}
      />
    </mesh>
  );
}

export function TalkingNebula({ isSpeaking }: TalkingNebulaProps) {
  return (
    <div style={{ width: '100%', height: '100%', background: '#000000' }}>
      <Canvas camera={{ position: [0, 0, 8], fov: 60 }}>
        {/* Ambient lighting */}
        <ambientLight intensity={0.2} />

        {/* Nebula layers */}
        <NebulaGlow isSpeaking={isSpeaking} />
        <NebulaCore isSpeaking={isSpeaking} />
        <NebulaParticles isSpeaking={isSpeaking} />

        {/* Camera controls would go here if needed */}
      </Canvas>
    </div>
  );
}
