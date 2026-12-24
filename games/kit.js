// Viyat · designed and built by Keshav Laddha (github.com/keshav-const). MIT licence: keep this notice in copies.
//
// Pieces the games share: a player figure, and a few short synthesised sounds.
import * as THREE from 'three';

// a figure: a white suit and a helmet in the team's colour, standing
export function figure(col, suitCol = 0xf2efe6) {
  const g = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: suitCol, roughness: 0.8 }), cap = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.9, 4, 10), suit); body.position.y = 0.95; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), cap); head.position.y = 1.72; g.add(head);
  for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.5, 3, 8), suit); leg.position.set(s * 0.11, 0.35, 0); g.add(leg); }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}


// short sounds on their own small audio context (made on first use, which is always after a key or a click)
export function makeSound() {
  let ac = null;
  return (kind) => {
    try {
      ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime;
      const noise = (dur, f, q, gain, attack = 0.002) => { const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const s = ac.createBufferSource(); s.buffer = b; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = ac.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(bp).connect(g).connect(ac.destination); s.start(t); };
      const tone = (f, dur, gain) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02); };
      if (kind === 'hit') { noise(0.12, 1800, 1.2, 0.6); tone(920, 0.09, 0.35); }
      if (kind === 'kick') { noise(0.1, 700, 1, 0.7); tone(140, 0.12, 0.5); }
      if (kind === 'bowl') noise(0.25, 300, 0.8, 0.12, 0.05);
      if (kind === 'wicket') { noise(0.3, 2600, 3, 0.4); noise(1.4, 500, 0.5, 0.18, 0.2); }
      if (kind === 'post') { tone(1250, 0.5, 0.25); tone(1870, 0.35, 0.12); }
      if (kind === 'groan') noise(1.2, 380, 0.6, 0.18, 0.15);
      if (kind === 'cheer') noise(2.2, 900, 0.4, 0.22, 0.35);
      if (kind === 'right') { tone(660, 0.15, 0.2); setTimeout(() => tone(990, 0.2, 0.2), 0); }
      if (kind === 'wrong') tone(180, 0.3, 0.25);
    } catch {}
  };
}
