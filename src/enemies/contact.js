import * as THREE from 'three';
// Soft dark patch under every body: grounds figures when sun and moon are low. One draw call, laid on the slope of the terrain.
const SIZE = { ogre: [2.5, 2.3, 0.62], ram: [2.6, 4.6, 0.70], catapult: [2.4, 3.9, 0.66], brute: [0.95, 0.9, 0.55], skeleton: [0.62, 0.6, 0.42], ladder: null }, MAN = [0.80, 0.74, 0.52], MAX = 260;
const _m = new THREE.Matrix4(), _n = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3();
export function createContact(game) {
  const g = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), a = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); g.setAttribute('aK', a);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'attribute float aK; varying vec2 vP; varying float vK; void main(){ vP=position.xz; vK=aK; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vP; varying float vK; void main(){ float r=clamp(1.-length(vP),0.,1.); r=r*r*(3.-2.*r); gl_FragColor=vec4(.012,.010,.008,r*vK); }' });
  const mesh = new THREE.InstancedMesh(g, mat, MAX); mesh.name = 'contactShadows'; mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = -5; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); a.setUsage(THREE.DynamicDrawUsage); game.scene.add(mesh);
  return {
    update(actors) {
      let n = 0; const M = mesh.instanceMatrix.array, w = game.world;
      for (let i = 0; i < actors.length && n < MAX; i++) {
        const A = actors[i]; if (A.mode === 'climb' || A.mode === 'rise') continue; const d = A.look.contact !== undefined ? A.look.contact : A.look.name in SIZE ? SIZE[A.look.name] : MAN; if (!d) continue; const y = w.heightAt(A.x, A.z), up = A.y - y; if (up > 1.4 || up < -1) continue;
        w.normalAt(A.x, A.z, _n); _z.set(Math.sin(A.yaw), 0, Math.cos(A.yaw)).addScaledVector(_n, -(Math.sin(A.yaw) * _n.x + Math.cos(A.yaw) * _n.z)).normalize(); _x.crossVectors(_n, _z); const lie = A.mode === 'fall' ? Math.min(1, A.t / (A.dur || 1)) : 0, sx = d[0] * (1 + lie * 0.25), sz = d[1] * (1 + lie * 0.9);
        _m.makeBasis(_x.multiplyScalar(sx), _n, _z.multiplyScalar(sz)); _m.elements[12] = A.x; _m.elements[13] = y + 0.045; _m.elements[14] = A.z; _m.toArray(M, n * 16); a.array[n++] = d[2] * (1 - (A.fade || 0)) * (1 - Math.max(0, up) / 1.4);
      }
      mesh.count = n; mesh.visible = n > 0; if (n) { mesh.instanceMatrix.needsUpdate = true; a.needsUpdate = true; }
    },
    reset() { mesh.count = 0; mesh.visible = false; },
  };
}
