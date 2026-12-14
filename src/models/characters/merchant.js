import { Box3, MathUtils, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from '../../../vendor/three/loaders/GLTFLoader.js';

export async function dressMerchant(rig) {
  const url = new URL('../../../assets/characters/merchant.glb', import.meta.url);
  const { scene, animations } = await new GLTFLoader().loadAsync(url.href);
  const bounds = new Box3().setFromObject(scene);
  scene.scale.setScalar(rig.height / (bounds.max.y - bounds.min.y));
  const materials = new Set();
  scene.traverse((part) => {
    if (!part.isMesh) return;
    part.castShadow = part.receiveShadow = true;
    materials.add(part.material);
  });
  for (const material of materials) {
    material.emissiveMap = material.map;
    material.emissive.setRGB(1, 1, 1);
    material.emissiveIntensity = 0.52;
    material.needsUpdate = true;
  }

  const body = rig.root.getObjectByName('body');
  for (const child of body.children) {
    if (child === rig.handAnchor) continue;
    child.traverse((part) => { if (part.isMesh) part.visible = false; });
  }
  rig.root.add(scene);
  const walk = animations.find((clip) => clip.name === 'Walk');
  const limbs = walk.tracks.map((track) => ({
    joint: scene.getObjectByName(track.name.split('.')[0]),
    sample: track.createInterpolant(),
    runSwing: track.name.startsWith('Arm') ? 1.9 : 1.55,
  }));
  const arms = [scene.getObjectByName('ArmR'), scene.getObjectByName('ArmL')];
  // Palm centres relative to the merchant's own shoulder pivots, in model units.
  const palms = [new Vector3(0.167, -0.44, 0.04), new Vector3(-0.167, -0.44, 0.04)];
  const target = new Vector3();
  const sampled = new Quaternion();
  let phase = 0;
  let weight = 0;
  let runBlend = 0;
  let lastTime;
  const updateTool = rig.update.bind(rig);
  rig.update = (anim, t) => {
    updateTool(anim, t);
    const dt = MathUtils.clamp(t - (lastTime ?? t), 0, 0.1);
    lastTime = t;
    const speed = anim.mode === 'idle' ? 0 : Math.max(0, anim.speed || 0);
    phase = (phase + dt * speed / 1.05) % 1;
    weight = MathUtils.damp(weight, Math.min(1, speed / 0.55), 18, dt);
    const tool = rig.currentTool;
    const holding = Boolean(tool?.root.visible);
    const running = !holding && anim.mode === 'run';
    runBlend = holding ? 0 : MathUtils.damp(runBlend, running ? Math.min(1, speed / 1.6) : 0, 15, dt);
    scene.rotation.x = holding ? 0.14 : weight * (0.045 + 0.075 * runBlend);
    scene.position.z = holding ? 0.055 : 0;
    const swing = Math.abs(Math.sin(phase * Math.PI * 2));
    scene.position.y = weight * MathUtils.lerp(swing * 0.012, (1 - swing * swing) * 0.033, runBlend);
    for (const { joint, sample, runSwing } of limbs) {
      sampled.fromArray(sample.evaluate(phase * walk.duration));
      joint.quaternion.identity().slerp(sampled, weight * MathUtils.lerp(1, runSwing, runBlend));
    }
    if (!holding) {
      for (const arm of arms) arm.scale.y = 1;
      return;
    }
    for (const [i, arm] of arms.entries()) {
      target.copy(tool.grips[i]);
      tool.root.localToWorld(target);
      arm.parent.worldToLocal(target);
      target.sub(arm.position);
      // Stretch along the arm's length while retaining its sleeve width.
      arm.scale.y = MathUtils.clamp(Math.sqrt(Math.max(0, target.lengthSq() - palms[i].x ** 2 - palms[i].z ** 2)) / Math.abs(palms[i].y), 0.8, 1.22);
      const rest = arm.userData.palmDirection ??= new Vector3();
      rest.copy(palms[i]).multiply(arm.scale).normalize();
      arm.quaternion.setFromUnitVectors(rest, target.normalize());
    }
  };
}
