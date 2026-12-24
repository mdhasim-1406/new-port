import * as THREE from 'three';

/**
 * The "camera": one pass after the scene with soft focus away from the subject, halation around bright
 * things, a filmic curve, warm grade, vignette and grain. Blur and glow come from mipmaps, so it is cheap.
 */
export function createLens(renderer: THREE.WebGLRenderer, small: boolean, weak: boolean) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: weak ? 0 : small ? 2 : 4,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const uniforms = {
    src: { value: target.texture },
    time: { value: 0 },
    speed: { value: 0 },
    focus: { value: 0.5 },
    soft: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      uniform sampler2D src; uniform float time, speed, focus, soft; varying vec2 vUv;
      vec3 around(float lod, float radius){
        vec2 px = radius / vec2(textureSize(src, 0));
        return (textureLod(src, vUv + px, lod).rgb + textureLod(src, vUv - px, lod).rgb
          + textureLod(src, vUv + vec2(px.x, -px.y), lod).rgb + textureLod(src, vUv - vec2(px.x, -px.y), lod).rgb) * 0.25;
      }
      void main(){
        vec2 d = vUv - 0.5;
        float blur = smoothstep(0.26, 0.56, abs(vUv.y - focus)) * 1.5 * soft;
        float fringe = 0.0006 + speed * 0.0035;
        vec3 col = vec3(
          textureLod(src, vUv + d * fringe, blur).r,
          textureLod(src, vUv, blur).g,
          textureLod(src, vUv - d * fringe, blur).b);
        vec3 glow = max(around(3.0, 6.0) - 0.9, 0.0) * 0.45 + max(around(5.0, 24.0) - 0.75, 0.0) * 0.55;
        col += glow * vec3(1.0, 0.78, 0.52);
        col *= 0.86;
        col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col *= mix(vec3(0.95, 0.98, 1.04), vec3(1.05, 1.0, 0.92), smoothstep(0.05, 0.75, luma));
        col = mix(vec3(luma), col, 1.05);
        col *= 1.0 - smoothstep(0.18, 0.75, dot(d, d)) * 0.42;
        col = pow(col, vec3(1.0 / 2.2));
        float grain = fract(sin(dot(gl_FragCoord.xy + fract(time) * 91.0, vec2(12.9898, 78.233))) * 43758.5453);
        col += (grain - 0.5) * 0.022;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const flat = new THREE.Scene();
  flat.add(quad);
  const ortho = new THREE.OrthographicCamera();
  const size = new THREE.Vector2();

  return {
    target,
    uniforms,
    resize() {
      renderer.getDrawingBufferSize(size);
      target.setSize(size.x, size.y);
    },
    render(scene: THREE.Scene, camera: THREE.Camera) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(flat, ortho);
    },
    dispose() {
      target.dispose();
      material.dispose();
      quad.geometry.dispose();
    },
  };
}
