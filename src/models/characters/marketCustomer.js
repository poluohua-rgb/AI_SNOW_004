import { AnimationMixer, Box3, MathUtils } from 'three';
import { GLTFLoader } from '../../../vendor/three/loaders/GLTFLoader.js';

const styles = ['clerk', 'noblewoman', 'red-haired-girl', 'red-uniform-youth', 'green-vest-elf'];
const templates = new Map();

async function loadTemplate(style) {
  const url = new URL('../../../assets/characters/customers/' + style + '.glb', import.meta.url);
  const { scene, animations } = await new GLTFLoader().loadAsync(url.href);
  const bounds = new Box3().setFromObject(scene);
  const materials = new Set();
  scene.traverse((part) => {
    if (!part.isMesh) return;
    part.castShadow = part.receiveShadow = true;
    materials.add(part.material);
  });
  for (const material of materials) {
    // Uniform white emission washed out the baked vertex colours in shaded areas.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += 0.32 * diffuseColor.rgb;'
      );
    };
  }
  return { scene, bounds, walk: animations.find((clip) => clip.name === 'Walk') };
}

export async function dressMarketCustomer(rig, queueIndex) {
  const style = styles[queueIndex % styles.length];
  if (!templates.has(style)) templates.set(style, loadTemplate(style));
  const { scene, bounds, walk } = await templates.get(style);
  const model = scene.clone(true);
  const scale = rig.height / (bounds.max.y - bounds.min.y);
  model.scale.setScalar(scale);
  model.position.y = -bounds.min.y * scale;
  model.name = 'market-customer:' + style;
  rig.root.getObjectByName('body').visible = false;
  rig.root.add(model);
  const mixer = new AnimationMixer(model);
  const action = mixer.clipAction(walk).play();
  action.time = (queueIndex * 0.19) % walk.duration;
  let lastTime;
  rig.update = (anim, t) => {
    const dt = MathUtils.clamp(t - (lastTime ?? t), 0, 0.1);
    lastTime = t;
    const moving = anim.mode === 'walk' || anim.mode === 'run';
    action.setEffectiveWeight(MathUtils.damp(action.weight, moving ? 1 : 0, 16, dt));
    action.timeScale = moving ? MathUtils.clamp(anim.speed, 0.7, 2) : 0;
    mixer.update(dt);
  };
}
