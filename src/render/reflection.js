import * as T from 'three';

// The road is a plane at sea-front street level (y = 0). Reflect the whole
// camera basis, including roll, so a lamp and its reflection stay aligned
// while steering. Only opaque shadow casters go through this cheap pass.
export function wetMirror(U) {
  const target = new T.WebGLRenderTarget(448, 252);
  const eye = new T.PerspectiveCamera();
  eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
  const flip = new T.Matrix4().makeScale(1, -1, 1);
  const paint = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      night: U.uNight,
      atlas: U.uAtlas,
      ad: U.uAd,
      replacement: U.uReplace,
      onAir: U.uAir,
    },
    vertexShader: `
    uniform float night, onAir;
    uniform vec4 ad;
    uniform vec2 replacement;
    attribute vec4 paint;
    varying vec4 tint;
    varying vec2 label;
    varying vec3 world;
    void main() {
      vec4 p=vec4(position,1.);
      vec3 c=paint.rgb;
      float k=paint.a;
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
        #ifdef USE_INSTANCING_COLOR
          if(k==15.||k==16.||k==61.)c*=instanceColor;
        #endif
      #endif
      world=(modelMatrix*p).xyz;
      if(k>=20.&&k<60.)k=mod(k,20.);
      float signLight=float(k==9.||k==10.||k==13.);
      float bright=max(signLight,float(k==2.||k==3.||k==62.||k==63.));
      tint=vec4(c*mix(.74-.52*night,1.16+.41*night,bright),signLight);
      if(k==1.||k==12.)tint.rgb+=night*vec3(.36,.23,.16)*step(.72,fract(world.x*.37+world.y*.76+world.z*.53));
      label=uv;
      if(k==9.&&onAir>.5&&all(greaterThanEqual(uv,ad.xy))&&all(lessThanEqual(uv,ad.zw)))label+=replacement;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    fragmentShader: `
    uniform sampler2D atlas;
    uniform float night;
    varying vec4 tint; varying vec2 label; varying vec3 world;
    void main() {
      if(world.y<.065)discard;
      vec3 c=tint.rgb;
      if(tint.a>.5) {
        vec4 t=texture2D(atlas,label);
        if(t.a<.45)discard;
        c*=t.rgb;
      }
      float farFade=smoothstep(40.,121.,length(world-cameraPosition));
      gl_FragColor=vec4(mix(c, mix(vec3(.68,.49,.56),vec3(.065,.085,.18),night),farFade),1.);
    }`,
  });
  const dusk = new T.Color(),
    sky = new T.Color(),
    clear = new T.Color();
  let warm = false;
  return {
    texture: target.texture,
    render(renderer, scene, camera) {
      if (warm && U.uWet.value <= 0.025) return;
      warm = true;
      eye.matrixWorld.multiplyMatrices(flip, camera.matrixWorld);
      eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
      eye.fov = camera.fov;
      eye.aspect = camera.aspect;
      eye.far = 124;
      eye.updateProjectionMatrix();
      scene.overrideMaterial = paint;
      renderer.setRenderTarget(target);
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      renderer.setClearColor(
        sky.setRGB(0.69, 0.54, 0.59).lerp(dusk.setRGB(0.08, 0.12, 0.24), U.uNight.value),
      );
      renderer.render(scene, eye);
      renderer.setClearColor(clear, alpha);
    },
    dispose() {
      target.dispose();
      paint.dispose();
    },
  };
}
