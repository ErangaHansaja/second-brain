import { Colors } from '@/theme/tokens';

/**
 * Payload sent from React Native to the offline 3D Cosmos WebGL WebView.
 */
export interface CosmosEngineNode {
  id: string;
  parentId: string | null;
  title: string;
  nodeType: 'folder' | 'entry';
  depth: number;
  color: string;
  rating: number | null;
  status: string | null;
  descendantCount: number;
}

export type CosmosStage = 'core' | 'galaxies' | 'system' | 'cluster';

/**
 * Generates a 100% offline, zero-dependency WebGL 1.0 GPU shader engine
 * supporting 1-level-at-a-time hierarchical dive-in exploration.
 */
export function buildCosmosHtml(): string {
  const voidHex = Colors.bg.void;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
      -webkit-tap-highlight-color: transparent;
      user-select: none;
      -webkit-user-select: none;
    }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background-color: ${voidHex};
      touch-action: none;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      background-color: ${voidHex};
      touch-action: none;
    }
    #labels {
      position: fixed;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
    }
    .cosmos-label {
      position: absolute;
      left: 0;
      top: 0;
      font-family: Menlo, ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 11px;
      line-height: 14px;
      letter-spacing: 0.25px;
      color: #D6D8E1;
      white-space: nowrap;
      text-shadow: 0 1px 4px #04050A, 0 0 10px #04050A;
      will-change: transform, opacity;
      pointer-events: none;
      display: none;
    }
    .cosmos-label.major {
      font-size: 11.5px;
      font-weight: 600;
      color: #EAE6DF;
    }
    .cosmos-label.selected {
      font-size: 12px;
      font-weight: 700;
      color: #E6B36A;
    }
  </style>
</head>
<body>
  <canvas id="gl"></canvas>
  <div id="labels"></div>
  <script>
    (function () {
      'use strict';

      var canvas = document.getElementById('gl');
      var labelsRoot = document.getElementById('labels');
      var gl = canvas.getContext('webgl', {
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      });

      function postToRN(payload) {
        try {
          if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
            window.ReactNativeWebView.postMessage(JSON.stringify(payload));
          }
        } catch (e) {
          // Ignore outside RN container
        }
      }

      if (!gl) {
        postToRN({ type: 'READY' });
        return;
      }

      // ── Viewport & DPR (strictly capped <= 2) ─────────────────────
      var width = window.innerWidth || 360;
      var height = window.innerHeight || 640;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);

      function resizeCanvas() {
        width = window.innerWidth || 360;
        height = window.innerHeight || 640;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.floor(width * dpr));
        canvas.height = Math.max(1, Math.floor(height * dpr));
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
      resizeCanvas();
      window.addEventListener('resize', resizeCanvas);

      var ptRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64];
      var maxPointSize = Math.max(32, ptRange[1] || 64);

      // ── Palette Constants (Minimalist Monochrome + Sand-Obsidian) ──
      var PALETTE = {
        coreWhite: [0.918, 0.902, 0.875],   // #EAE6DF
        sandAmber: [0.902, 0.702, 0.416],   // #E6B36A
        mutedSky:  [0.408, 0.710, 0.910],   // #68B5E8
        softMint:  [0.322, 0.780, 0.690],   // #52C7B0
        mutedRose: [0.851, 0.408, 0.478],   // #D9687A
        softViolet:[0.584, 0.612, 0.922]    // #959CEB
      };

      var GALAXY_ACCENTS = [
        PALETTE.softViolet,
        PALETTE.mutedSky,
        PALETTE.sandAmber,
        PALETTE.softMint,
        PALETTE.coreWhite,
        PALETTE.mutedRose
      ];

      function clamp(v, min, max) {
        return v < min ? min : v > max ? max : v;
      }

      function lerp(a, b, t) {
        return a + (b - a) * t;
      }

      function easeInCubic(t) {
        return t * t * t;
      }

      function easeOutCubic(t) {
        var inv = 1 - t;
        return 1 - inv * inv * inv;
      }

      function hexToRgb(hex) {
        if (!hex || typeof hex !== 'string') return null;
        var clean = hex.replace('#', '');
        if (clean.length === 3) {
          clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
        }
        var num = parseInt(clean, 16);
        if (isNaN(num)) return null;
        return [
          ((num >> 16) & 255) / 255,
          ((num >> 8) & 255) / 255,
          (num & 255) / 255
        ];
      }

      function resolveRefinedRgb(node, idx) {
        if (node.depth === 0) return PALETTE.coreWhite;
        if (node.nodeType === 'entry') {
          if (node.status === 'planned') return PALETTE.mutedSky;
          if (node.status === 'in_progress') return PALETTE.sandAmber;
          if (node.status === 'completed') return PALETTE.softMint;
          if (node.status === 'dropped') return PALETTE.mutedRose;
          return PALETTE.coreWhite;
        }
        if (node.depth === 1) {
          return GALAXY_ACCENTS[idx % GALAXY_ACCENTS.length];
        }
        if (node.nodeType === 'folder') {
          return PALETTE.sandAmber;
        }
        return hexToRgb(node.color) || PALETTE.mutedSky;
      }

      // ── GLSL Shader Compilation Helpers ──────────────────────────
      var PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\\nprecision highp float;\\n#else\\nprecision mediump float;\\n#endif\\n';

      function compileShader(type, src) {
        var shader = gl.createShader(type);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        return shader;
      }

      function createProgram(vsSrc, fsSrc) {
        var prog = gl.createProgram();
        gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, vsSrc));
        gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, fsSrc));
        gl.linkProgram(prog);
        return prog;
      }

      // ── Program 1: Deep 3D Starfield ─────────────────────────────
      var starProg = createProgram(
        'attribute vec3 aPos;\\n' +
        'attribute float aSize;\\n' +
        'attribute float aAlpha;\\n' +
        'uniform mat4 uRotProj;\\n' +
        'uniform float uDpr;\\n' +
        'uniform float uMaxPt;\\n' +
        'varying float vAlpha;\\n' +
        'void main() {\\n' +
        '  vAlpha = aAlpha;\\n' +
        '  gl_Position = uRotProj * vec4(aPos, 1.0);\\n' +
        '  gl_PointSize = min(uMaxPt, aSize * uDpr);\\n' +
        '}',
        PREC +
        'varying float vAlpha;\\n' +
        'void main() {\\n' +
        '  vec2 p = gl_PointCoord * 2.0 - 1.0;\\n' +
        '  float d = length(p);\\n' +
        '  if (d > 1.0) discard;\\n' +
        '  float a = smoothstep(1.0, 0.15, d) * vAlpha;\\n' +
        '  gl_FragColor = vec4(0.918, 0.902, 0.875, a);\\n' +
        '}'
      );

      // ── Program 2: Stage 0 Dotted Fibonacci Globe & Inner Swirl ──
      var globeProg = createProgram(
        'attribute vec3 aPos;\\n' +
        'attribute vec3 aColor;\\n' +
        'attribute float aSize;\\n' +
        'attribute float aIsSwirl;\\n' +
        'uniform mat4 uMvp;\\n' +
        'uniform mat4 uView;\\n' +
        'uniform float uGlobeAngle;\\n' +
        'uniform float uDpr;\\n' +
        'uniform float uMaxPt;\\n' +
        'uniform float uSceneAlpha;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'void main() {\\n' +
        '  float speed = aIsSwirl > 0.5 ? 2.1 : 1.0;\\n' +
        '  float ang = uGlobeAngle * speed;\\n' +
        '  float ca = cos(ang);\\n' +
        '  float sa = sin(ang);\\n' +
        '  vec3 rotPos = vec3(aPos.x * ca - aPos.z * sa, aPos.y, aPos.x * sa + aPos.z * ca);\\n' +
        '  vec4 viewPos = uView * vec4(rotPos, 1.0);\\n' +
        '  vec3 viewCenter = (uView * vec4(0.0, 0.0, 0.0, 1.0)).xyz;\\n' +
        '  float radius = max(length(rotPos), 1.0);\\n' +
        '  float facing = clamp(((viewPos.z - viewCenter.z) / radius) * 0.5 + 0.5, 0.0, 1.0);\\n' +
        '  float baseAlpha = aIsSwirl > 0.5 ? mix(0.28, 0.85, facing) : mix(0.14, 0.96, pow(facing, 1.35));\\n' +
        '  vColor = aColor;\\n' +
        '  vAlpha = baseAlpha * uSceneAlpha;\\n' +
        '  gl_Position = uMvp * vec4(rotPos, 1.0);\\n' +
        '  float sizeFactor = aSize * mix(0.75, 1.15, facing);\\n' +
        '  gl_PointSize = min(uMaxPt, sizeFactor * uDpr);\\n' +
        '}',
        PREC +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'void main() {\\n' +
        '  vec2 p = gl_PointCoord * 2.0 - 1.0;\\n' +
        '  float d = length(p);\\n' +
        '  if (d > 1.0) discard;\\n' +
        '  float edge = 1.0 - smoothstep(0.50, 1.0, d);\\n' +
        '  gl_FragColor = vec4(vColor, edge * vAlpha);\\n' +
        '}'
      );

      // ── Program 3: Batched Spiral Particle Galaxies (Stage 1) ────
      var galaxyProg = createProgram(
        'attribute vec3 aCenter;\\n' +
        'attribute vec3 aLocal;\\n' +
        'attribute vec2 aTilt;\\n' +
        'attribute vec3 aColor;\\n' +
        'attribute float aSize;\\n' +
        'attribute float aAlpha;\\n' +
        'uniform mat4 uMvp;\\n' +
        'uniform float uSpinTime;\\n' +
        'uniform float uDpr;\\n' +
        'uniform float uMaxPt;\\n' +
        'uniform float uSceneAlpha;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'void main() {\\n' +
        '  float ca = cos(uSpinTime);\\n' +
        '  float sa = sin(uSpinTime);\\n' +
        '  vec3 p = vec3(aLocal.x * ca - aLocal.z * sa, aLocal.y, aLocal.x * sa + aLocal.z * ca);\\n' +
        '  float cx = cos(aTilt.x); float sx = sin(aTilt.x);\\n' +
        '  vec3 rx = vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);\\n' +
        '  float cz = cos(aTilt.y); float sz = sin(aTilt.y);\\n' +
        '  vec3 tilted = vec3(rx.x * cz - rx.y * sz, rx.x * sz + rx.y * cz, rx.z);\\n' +
        '  vColor = aColor;\\n' +
        '  vAlpha = aAlpha * uSceneAlpha;\\n' +
        '  gl_Position = uMvp * vec4(aCenter + tilted, 1.0);\\n' +
        '  float w = max(gl_Position.w, 1.0);\\n' +
        '  float perspSize = aSize * (420.0 / w);\\n' +
        '  gl_PointSize = clamp(perspSize * uDpr, 1.4 * uDpr, uMaxPt);\\n' +
        '}',
        PREC +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'void main() {\\n' +
        '  vec2 p = gl_PointCoord * 2.0 - 1.0;\\n' +
        '  float d = length(p);\\n' +
        '  if (d > 1.0) discard;\\n' +
        '  float glow = smoothstep(1.0, 0.10, d);\\n' +
        '  gl_FragColor = vec4(vColor, glow * vAlpha);\\n' +
        '}'
      );

      // ── Program 4: Concentric Orbit Rings & Astrolabe Tracks ─────
      var lineProg = createProgram(
        'attribute vec3 aPos;\\n' +
        'attribute vec3 aColor;\\n' +
        'attribute float aAlpha;\\n' +
        'uniform mat4 uMvp;\\n' +
        'uniform float uSceneAlpha;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'void main() {\\n' +
        '  vColor = aColor;\\n' +
        '  vAlpha = aAlpha * uSceneAlpha;\\n' +
        '  gl_Position = uMvp * vec4(aPos, 1.0);\\n' +
        '}',
        PREC +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'void main() {\\n' +
        '  gl_FragColor = vec4(vColor, vAlpha);\\n' +
        '}'
      );

      // ── Program 5: Matte-Celestial 3D Planets, Stars & Specks ────
      var planetProg = createProgram(
        'attribute vec3 aPos;\\n' +
        'attribute vec3 aColor;\\n' +
        'attribute float aRadius;\\n' +
        'attribute float aAlpha;\\n' +
        'attribute float aSelected;\\n' +
        'attribute float aMode;\\n' +
        'uniform mat4 uMvp;\\n' +
        'uniform mat3 uViewRot;\\n' +
        'uniform float uProjScaleY;\\n' +
        'uniform float uViewportH;\\n' +
        'uniform float uDpr;\\n' +
        'uniform float uMaxPt;\\n' +
        'uniform float uSceneAlpha;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vSelected;\\n' +
        'varying float vMode;\\n' +
        'varying vec3 vLightDir;\\n' +
        'void main() {\\n' +
        '  vColor = aColor;\\n' +
        '  vAlpha = aAlpha * uSceneAlpha;\\n' +
        '  vSelected = aSelected;\\n' +
        '  vMode = aMode;\\n' +
        '  vec3 toCore = length(aPos) > 0.001 ? normalize(-aPos) : vec3(0.0, 0.35, 0.93);\\n' +
        '  vLightDir = normalize(uViewRot * toCore * 0.78 + vec3(-0.28, 0.42, 0.48));\\n' +
        '  gl_Position = uMvp * vec4(aPos, 1.0);\\n' +
        '  float w = max(gl_Position.w, 1.0);\\n' +
        '  float cssDiam = (2.0 * (aRadius / 0.58) * uProjScaleY / w) * (uViewportH * 0.5);\\n' +
        '  float minPx = aMode > 1.5 ? 2.2 : 7.0;\\n' +
        '  gl_PointSize = clamp(cssDiam * uDpr, minPx * uDpr, uMaxPt);\\n' +
        '}',
        PREC +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vSelected;\\n' +
        'varying float vMode;\\n' +
        'varying vec3 vLightDir;\\n' +
        'void main() {\\n' +
        '  vec2 p = gl_PointCoord * 2.0 - 1.0;\\n' +
        '  float r = length(p);\\n' +
        '  if (r > 1.0) discard;\\n' +
        '  // Mode 2.0 = tiny orbiting satellite speck\\n' +
        '  if (vMode > 1.5) {\\n' +
        '    float dotA = smoothstep(1.0, 0.25, r) * vAlpha;\\n' +
        '    gl_FragColor = vec4(vColor, dotA);\\n' +
        '    return;\\n' +
        '  }\\n' +
        '  // Mode 1.0 = luminous glowing folder star\\n' +
        '  if (vMode > 0.5) {\\n' +
        '    float core = exp(-r * r * 9.5);\\n' +
        '    float corona = pow(max(0.0, 1.0 - r), 2.4) * 0.65;\\n' +
        '    vec3 starCol = mix(vColor, vec3(0.95, 0.93, 0.89), core * 0.72);\\n' +
        '    gl_FragColor = vec4(starCol, clamp(core + corona, 0.0, 1.0) * vAlpha);\\n' +
        '    return;\\n' +
        '  }\\n' +
        '  // Mode 0.0 = refined matte-celestial 3D planet (no plastic specular hotspot)\\n' +
        '  float sphereR = 0.58;\\n' +
        '  vec3 rimTone = mix(vColor, vec3(0.918, 0.902, 0.875), 0.36 + vSelected * 0.44);\\n' +
        '  if (r <= sphereR) {\\n' +
        '    vec2 sp = p / sphereR;\\n' +
        '    float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));\\n' +
        '    vec3 n = vec3(sp.x, -sp.y, z);\\n' +
        '    vec3 l = normalize(vLightDir);\\n' +
        '    float ndl = dot(n, l);\\n' +
        '    float diff = smoothstep(-0.35, 0.95, ndl);\\n' +
        '    float terminator = max(0.0, 1.0 - abs(ndl)) * 0.10;\\n' +
        '    float fresnel = pow(1.0 - max(n.z, 0.0), 3.1);\\n' +
        '    vec3 darkSide = vColor * 0.16;\\n' +
        '    vec3 litSide = vColor * 0.96;\\n' +
        '    vec3 shaded = mix(darkSide, litSide, diff) + rimTone * (terminator + fresnel * (0.28 + vSelected * 0.52));\\n' +
        '    float aa = 1.0 - smoothstep(sphereR - 0.045, sphereR, r);\\n' +
        '    float haloT = 1.0 - smoothstep(sphereR - 0.02, 1.0, r);\\n' +
        '    float haloA = haloT * haloT * (0.14 + vSelected * 0.30);\\n' +
        '    vec3 col = mix(rimTone, shaded, aa);\\n' +
        '    gl_FragColor = vec4(col, max(aa, haloA) * vAlpha);\\n' +
        '  } else {\\n' +
        '    float t = 1.0 - smoothstep(sphereR, 1.0, r);\\n' +
        '    float haloA = t * t * (0.14 + vSelected * 0.30) * vAlpha;\\n' +
        '    gl_FragColor = vec4(rimTone, haloA);\\n' +
        '  }\\n' +
        '}'
      );

      // ── Cache Shader Attribute & Uniform Locations ───────────────
      var starLoc = {
        aPos: gl.getAttribLocation(starProg, 'aPos'),
        aSize: gl.getAttribLocation(starProg, 'aSize'),
        aAlpha: gl.getAttribLocation(starProg, 'aAlpha'),
        uRotProj: gl.getUniformLocation(starProg, 'uRotProj'),
        uDpr: gl.getUniformLocation(starProg, 'uDpr'),
        uMaxPt: gl.getUniformLocation(starProg, 'uMaxPt')
      };

      var globeLoc = {
        aPos: gl.getAttribLocation(globeProg, 'aPos'),
        aColor: gl.getAttribLocation(globeProg, 'aColor'),
        aSize: gl.getAttribLocation(globeProg, 'aSize'),
        aIsSwirl: gl.getAttribLocation(globeProg, 'aIsSwirl'),
        uMvp: gl.getUniformLocation(globeProg, 'uMvp'),
        uView: gl.getUniformLocation(globeProg, 'uView'),
        uGlobeAngle: gl.getUniformLocation(globeProg, 'uGlobeAngle'),
        uDpr: gl.getUniformLocation(globeProg, 'uDpr'),
        uMaxPt: gl.getUniformLocation(globeProg, 'uMaxPt'),
        uSceneAlpha: gl.getUniformLocation(globeProg, 'uSceneAlpha')
      };

      var galaxyLoc = {
        aCenter: gl.getAttribLocation(galaxyProg, 'aCenter'),
        aLocal: gl.getAttribLocation(galaxyProg, 'aLocal'),
        aTilt: gl.getAttribLocation(galaxyProg, 'aTilt'),
        aColor: gl.getAttribLocation(galaxyProg, 'aColor'),
        aSize: gl.getAttribLocation(galaxyProg, 'aSize'),
        aAlpha: gl.getAttribLocation(galaxyProg, 'aAlpha'),
        uMvp: gl.getUniformLocation(galaxyProg, 'uMvp'),
        uSpinTime: gl.getUniformLocation(galaxyProg, 'uSpinTime'),
        uDpr: gl.getUniformLocation(galaxyProg, 'uDpr'),
        uMaxPt: gl.getUniformLocation(galaxyProg, 'uMaxPt'),
        uSceneAlpha: gl.getUniformLocation(galaxyProg, 'uSceneAlpha')
      };

      var lineLoc = {
        aPos: gl.getAttribLocation(lineProg, 'aPos'),
        aColor: gl.getAttribLocation(lineProg, 'aColor'),
        aAlpha: gl.getAttribLocation(lineProg, 'aAlpha'),
        uMvp: gl.getUniformLocation(lineProg, 'uMvp'),
        uSceneAlpha: gl.getUniformLocation(lineProg, 'uSceneAlpha')
      };

      var planetLoc = {
        aPos: gl.getAttribLocation(planetProg, 'aPos'),
        aColor: gl.getAttribLocation(planetProg, 'aColor'),
        aRadius: gl.getAttribLocation(planetProg, 'aRadius'),
        aAlpha: gl.getAttribLocation(planetProg, 'aAlpha'),
        aSelected: gl.getAttribLocation(planetProg, 'aSelected'),
        aMode: gl.getAttribLocation(planetProg, 'aMode'),
        uMvp: gl.getUniformLocation(planetProg, 'uMvp'),
        uViewRot: gl.getUniformLocation(planetProg, 'uViewRot'),
        uProjScaleY: gl.getUniformLocation(planetProg, 'uProjScaleY'),
        uViewportH: gl.getUniformLocation(planetProg, 'uViewportH'),
        uDpr: gl.getUniformLocation(planetProg, 'uDpr'),
        uMaxPt: gl.getUniformLocation(planetProg, 'uMaxPt'),
        uSceneAlpha: gl.getUniformLocation(planetProg, 'uSceneAlpha')
      };

      // ── Column-major 4x4 Matrix Math ─────────────────────────────
      var matView = new Float32Array(16);
      var matProj = new Float32Array(16);
      var matMvp = new Float32Array(16);
      var matRotOnlyView = new Float32Array(16);
      var matRotProj = new Float32Array(16);
      var matViewRot3 = new Float32Array(9);

      function multiplyMat4(out, a, b) {
        for (var c = 0; c < 4; c++) {
          var b0 = b[c * 4];
          var b1 = b[c * 4 + 1];
          var b2 = b[c * 4 + 2];
          var b3 = b[c * 4 + 3];
          out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
          out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
          out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
          out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
        }
      }

      function buildCameraMatrices(eyeX, eyeY, eyeZ, tx, ty, tz, fovRad, aspect, near, far) {
        var zx = eyeX - tx;
        var zy = eyeY - ty;
        var zz = eyeZ - tz;
        var zLen = Math.sqrt(zx * zx + zy * zy + zz * zz) || 1;
        zx /= zLen; zy /= zLen; zz /= zLen;

        var xx = zz;
        var xy = 0;
        var xz = -zx;
        var xLen = Math.sqrt(xx * xx + xz * xz) || 1;
        xx /= xLen; xz /= xLen;

        var yx = zy * xz - zz * xy;
        var yy = zz * xx - zx * xz;
        var yz = zx * xy - zy * xx;

        matView[0] = xx; matView[4] = xy; matView[8]  = xz; matView[12] = -(xx * eyeX + xy * eyeY + xz * eyeZ);
        matView[1] = yx; matView[5] = yy; matView[9]  = yz; matView[13] = -(yx * eyeX + yy * eyeY + yz * eyeZ);
        matView[2] = zx; matView[6] = zy; matView[10] = zz; matView[14] = -(zx * eyeX + zy * eyeY + zz * eyeZ);
        matView[3] = 0;  matView[7] = 0;  matView[11] = 0;  matView[15] = 1;

        matViewRot3[0] = xx; matViewRot3[3] = xy; matViewRot3[6] = xz;
        matViewRot3[1] = yx; matViewRot3[4] = yy; matViewRot3[7] = yz;
        matViewRot3[2] = zx; matViewRot3[5] = zy; matViewRot3[8] = zz;

        for (var r = 0; r < 16; r++) matRotOnlyView[r] = matView[r];
        matRotOnlyView[12] = 0;
        matRotOnlyView[13] = 0;
        matRotOnlyView[14] = 0;

        var f = 1.0 / Math.tan(fovRad * 0.5);
        var nf = 1.0 / (near - far);
        matProj.fill(0);
        matProj[0] = f / Math.max(0.2, aspect);
        matProj[5] = f;
        matProj[10] = (far + near) * nf;
        matProj[11] = -1;
        matProj[14] = 2 * far * near * nf;

        multiplyMat4(matMvp, matProj, matView);
        multiplyMat4(matRotProj, matProj, matRotOnlyView);
        return f;
      }

      function projectWorldPoint(wx, wy, wz) {
        var cx = matMvp[0] * wx + matMvp[4] * wy + matMvp[8]  * wz + matMvp[12];
        var cy = matMvp[1] * wx + matMvp[5] * wy + matMvp[9]  * wz + matMvp[13];
        var cz = matMvp[2] * wx + matMvp[6] * wy + matMvp[10] * wz + matMvp[14];
        var cw = matMvp[3] * wx + matMvp[7] * wy + matMvp[11] * wz + matMvp[15];
        if (cw <= 1.0) return null;
        var ndcX = cx / cw;
        var ndcY = cy / cw;
        return {
          sx: (ndcX * 0.5 + 0.5) * width,
          sy: (0.5 - ndcY * 0.5) * height,
          ndcZ: cz / cw,
          w: cw
        };
      }

      // ── Seeded PRNG ──────────────────────────────────────────────
      var seed = 0x5ec0bd1;
      function rand() {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      }

      // ── Static Starfield (380 stars) ─────────────────────────────
      var STAR_COUNT = 380;
      var starData = new Float32Array(STAR_COUNT * 5);
      for (var s = 0; s < STAR_COUNT; s++) {
        var u = rand() * 2 - 1;
        var th = rand() * Math.PI * 2;
        var sr = 900 + rand() * 600;
        var sphi = Math.sqrt(Math.max(0, 1 - u * u));
        var sBase = s * 5;
        starData[sBase]     = sr * sphi * Math.cos(th);
        starData[sBase + 1] = sr * u;
        starData[sBase + 2] = sr * sphi * Math.sin(th);
        starData[sBase + 3] = 1.2 + rand() * 2.0;
        starData[sBase + 4] = 0.20 + rand() * 0.52;
      }
      var starBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
      gl.bufferData(gl.ARRAY_BUFFER, starData, gl.STATIC_DRAW);

      // ── Static Stage 0 Dotted Fibonacci Globe (~800) + Inner Swirl (~140) ─
      var GLOBE_DOTS = 800;
      var SWIRL_DOTS = 140;
      var GLOBE_TOTAL = GLOBE_DOTS + SWIRL_DOTS;
      var GLOBE_RADIUS = 46;
      // Stride: aPos(3) + aColor(3) + aSize(1) + aIsSwirl(1) = 8 floats
      var globeData = new Float32Array(GLOBE_TOTAL * 8);
      var goldenAngle = Math.PI * (3 - Math.sqrt(5));
      var gOff = 0;

      for (var g = 0; g < GLOBE_DOTS; g++) {
        var gy = 1 - (g / (GLOBE_DOTS - 1)) * 2;
        var gr = Math.sqrt(Math.max(0, 1 - gy * gy));
        var gtheta = goldenAngle * g;
        globeData[gOff++] = Math.cos(gtheta) * gr * GLOBE_RADIUS;
        globeData[gOff++] = gy * GLOBE_RADIUS;
        globeData[gOff++] = Math.sin(gtheta) * gr * GLOBE_RADIUS;
        globeData[gOff++] = PALETTE.coreWhite[0];
        globeData[gOff++] = PALETTE.coreWhite[1];
        globeData[gOff++] = PALETTE.coreWhite[2];
        globeData[gOff++] = 2.15;
        globeData[gOff++] = 0.0;
      }

      for (var sw = 0; sw < SWIRL_DOTS; sw++) {
        var tSw = sw / (SWIRL_DOTS - 1);
        var arm = sw % 2;
        var swR = 10 + tSw * 29;
        var swAng = arm * Math.PI + tSw * 4.4 + (rand() - 0.5) * 0.38;
        var swCol = tSw < 0.45 ? PALETTE.sandAmber : PALETTE.coreWhite;
        globeData[gOff++] = Math.cos(swAng) * swR;
        globeData[gOff++] = (rand() - 0.5) * 4.2 + Math.sin(swAng) * swR * 0.16;
        globeData[gOff++] = Math.sin(swAng) * swR;
        globeData[gOff++] = swCol[0];
        globeData[gOff++] = swCol[1];
        globeData[gOff++] = swCol[2];
        globeData[gOff++] = 1.7 + (1 - tSw) * 0.8;
        globeData[gOff++] = 1.0;
      }

      var globeBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, globeBuf);
      gl.bufferData(gl.ARRAY_BUFFER, globeData, gl.STATIC_DRAW);

      // Dynamic buffers
      var galaxyBuf = gl.createBuffer();
      var galaxyPointCount = 0;
      var lineBuf = gl.createBuffer();
      var planetBuf = gl.createBuffer();
      var lineArray = new Float32Array(0);
      var planetArray = new Float32Array(0);

      // ── Pooled HTML Labels ───────────────────────────────────────
      var MAX_LABELS = 36;
      var labelPool = [];
      for (var lp = 0; lp < MAX_LABELS; lp++) {
        var div = document.createElement('div');
        div.className = 'cosmos-label';
        labelsRoot.appendChild(div);
        labelPool.push({
          el: div,
          visible: false,
          text: '',
          cls: 'cosmos-label',
          x: -9999,
          y: -9999,
          opacity: '1'
        });
      }

      // ── Hierarchical Universe Store & Stage Builder ──────────────
      var rawNodesList = [];
      var nodesById = {};
      var childrenByParent = {};
      var rootNode = null;

      var activeStage = 'core'; // 'core' | 'galaxies' | 'system' | 'cluster'
      var activeParentId = null;

      var activeAnchor = null; // Center star (Stages 2 & 3+) or Core globe (Stage 0)
      var levelBodies = [];    // Interactive bodies on the active level
      var levelRings = [];     // Concentric tracks or equatorial rings
      var selectedEntryId = null;

      var driftTime = 0;
      var driftFactor = 1;
      var globeAngle = 0;
      var spinTime = 0;

      var baseFitDist = 300;
      var MIN_DIST = 95;
      var MAX_DIST = 1150;
      var DEFAULT_YAW = 0.28;
      var DEFAULT_PITCH = 0.42;

      var cam = {
        yaw: DEFAULT_YAW,
        pitch: DEFAULT_PITCH,
        dist: 240,
        tx: 0,
        ty: 0,
        tz: 0,
        goalYaw: DEFAULT_YAW,
        goalPitch: DEFAULT_PITCH,
        goalDist: 240,
        goalTx: 0,
        goalTy: 0,
        goalTz: 0,
        velYaw: 0,
        velPitch: 0
      };

      var transition = {
        mode: 'idle', // 'idle' | 'outro' | 'intro'
        elapsed: 0,
        duration: 0.20,
        direction: 'in',
        targetParentId: null,
        sceneAlpha: 1
      };

      function tiltedCirclePoint(radius, angle, tiltX, tiltZ) {
        var x0 = Math.cos(angle) * radius;
        var z0 = Math.sin(angle) * radius;
        var y1 = -z0 * Math.sin(tiltX);
        var z1 = z0 * Math.cos(tiltX);
        var x2 = x0 * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
        var y2 = x0 * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
        return [x2, y2, z1];
      }

      function computeFitDist(maxRadius) {
        var span = Math.max(90, maxRadius + 32);
        var minAspect = Math.min(1.0, (width / Math.max(1, height)) * 1.48);
        return clamp((span * 2.18) / Math.max(0.55, minAspect), 195, 720);
      }

      function resolveStageForParent(parentId) {
        if (!parentId) return 'core';
        var p = nodesById[parentId];
        if (!p || p.depth === 0) return 'galaxies';
        if (p.depth === 1) return 'system';
        return 'cluster';
      }

      function computeEntryRadius(node) {
        if (typeof node.rating === 'number' && isFinite(node.rating)) {
          return 5.4 + ((clamp(node.rating, 1, 10) - 1) / 9) * 3.4;
        }
        return 6.6;
      }

      function buildStage1GalaxyParticles() {
        var STARS_PER_GALAXY = 116;
        var gCount = levelBodies.length;
        galaxyPointCount = gCount * STARS_PER_GALAXY;
        if (galaxyPointCount === 0) return;

        // Stride: aCenter(3) + aLocal(3) + aTilt(2) + aColor(3) + aSize(1) + aAlpha(1) = 13 floats
        var gArr = new Float32Array(galaxyPointCount * 13);
        var offset = 0;

        for (var i = 0; i < gCount; i++) {
          var galBody = levelBodies[i];
          var rgb = galBody.rgb;
          var coreTint = PALETTE.coreWhite;

          // Deterministic local PRNG per galaxy so particle patterns never flicker across rebuilds
          var gSeed = (i + 1) * 2654435761;
          function gRand() {
            gSeed = (gSeed * 1664525 + 1013904223) >>> 0;
            return gSeed / 4294967296;
          }

          var tiltX = galBody.localTiltX;
          var tiltZ = galBody.localTiltZ;
          var scaleBoost = 0.88 + Math.min(galBody.data.descendantCount || 0, 16) * 0.018;

          for (var p = 0; p < STARS_PER_GALAXY; p++) {
            var isCore = p < 24;
            var lx, ly, lz, pSize, pAlpha, cr, cg, cb;

            if (isCore) {
              var crRad = Math.pow(gRand(), 1.6) * 7.2 * scaleBoost;
              var cAng = gRand() * Math.PI * 2;
              lx = Math.cos(cAng) * crRad;
              lz = Math.sin(cAng) * crRad;
              ly = (gRand() - 0.5) * 2.6;
              cr = lerp(rgb[0], coreTint[0], 0.55);
              cg = lerp(rgb[1], coreTint[1], 0.55);
              cb = lerp(rgb[2], coreTint[2], 0.55);
              pSize = 2.0 + (1 - crRad / 8) * 2.2;
              pAlpha = 0.62 + (1 - crRad / 8) * 0.34;
            } else {
              var armIdx = p % 2;
              var tArm = Math.pow((p - 24) / (STARS_PER_GALAXY - 24), 0.85);
              var armR = (4.5 + tArm * 23.0) * scaleBoost;
              var armTheta = armIdx * Math.PI + tArm * 3.05 + (gRand() - 0.5) * (0.35 + tArm * 0.32);
              var scatter = (gRand() - 0.5) * (2.5 + tArm * 3.5);
              lx = Math.cos(armTheta) * armR + Math.cos(armTheta + 1.57) * scatter;
              lz = Math.sin(armTheta) * armR + Math.sin(armTheta + 1.57) * scatter;
              ly = (gRand() - 0.5) * (1.8 + (1 - tArm) * 2.0);
              cr = lerp(rgb[0], coreTint[0], (1 - tArm) * 0.25);
              cg = lerp(rgb[1], coreTint[1], (1 - tArm) * 0.25);
              cb = lerp(rgb[2], coreTint[2], (1 - tArm) * 0.25);
              pSize = 1.65 + (1 - tArm) * 1.45;
              pAlpha = (0.35 + (1 - tArm) * 0.50) * (0.75 + gRand() * 0.25);
            }

            gArr[offset++] = galBody.wx;
            gArr[offset++] = galBody.wy;
            gArr[offset++] = galBody.wz;
            gArr[offset++] = lx;
            gArr[offset++] = ly;
            gArr[offset++] = lz;
            gArr[offset++] = tiltX;
            gArr[offset++] = tiltZ;
            gArr[offset++] = cr;
            gArr[offset++] = cg;
            gArr[offset++] = cb;
            gArr[offset++] = pSize;
            gArr[offset++] = pAlpha;
          }
        }

        gl.bindBuffer(gl.ARRAY_BUFFER, galaxyBuf);
        gl.bufferData(gl.ARRAY_BUFFER, gArr, gl.STATIC_DRAW);
      }

      function applyActiveLevel(targetParentId, notifyRN) {
        activeParentId = targetParentId;
        activeStage = resolveStageForParent(targetParentId);
        selectedEntryId = null;
        activeAnchor = null;
        levelBodies = [];
        levelRings = [];
        galaxyPointCount = 0;

        if (!rootNode) {
          if (notifyRN) {
            postToRN({ type: 'LEVEL_CHANGED', stage: 'core', activeParentId: null });
          }
          return;
        }

        if (activeStage === 'core') {
          activeAnchor = {
            data: rootNode,
            wx: 0,
            wy: 0,
            wz: 0,
            radius: GLOBE_RADIUS,
            rgb: PALETTE.coreWhite,
            focusAlpha: 1
          };
          levelRings.push({
            cx: 0, cy: 0, cz: 0,
            r: 68,
            tiltX: 0.22,
            tiltZ: -0.14,
            rgb: PALETTE.sandAmber,
            baseAlpha: 0.20,
            segs: 96,
            ownerId: rootNode.id
          });
          baseFitDist = computeFitDist(82);
        } else if (activeStage === 'galaxies') {
          var galaxies = childrenByParent[rootNode.id] || [];
          var gCount = galaxies.length;
          var baseRingR = gCount <= 5 ? 118 : 118 + (gCount - 5) * 18;

          for (var gIdx = 0; gIdx < gCount; gIdx++) {
            var gal = galaxies[gIdx];
            var ang = -Math.PI * 0.5 + (gIdx * Math.PI * 2) / gCount;
            var radialWave = gCount >= 4 ? (gIdx % 2 === 0 ? -16 : 16) : 0;
            var gRad = baseRingR + radialWave;
            var gx = Math.cos(ang) * gRad;
            var gz = Math.sin(ang) * gRad;
            var gy = Math.sin(ang * 1.5 + gIdx * 1.1) * 26;

            levelBodies.push({
              data: gal,
              wx: gx,
              wy: gy,
              wz: gz,
              radius: 20,
              hitRadius: 42,
              rgb: resolveRefinedRgb(gal, gIdx),
              focusAlpha: 1,
              mode: 0,
              orbitR: 0,
              baseAngle: ang,
              driftSpeed: 0,
              tiltX: 0,
              tiltZ: 0,
              localTiltX: 0.42 + Math.sin(gIdx * 1.7) * 0.34,
              localTiltZ: Math.cos(gIdx * 2.1) * 0.38,
              specCount: 0
            });
          }

          buildStage1GalaxyParticles();
          baseFitDist = computeFitDist(Math.max(115, baseRingR + 46));
        } else {
          // Stage 2 ('system') or Stage 3+ ('cluster')
          var parentNode = nodesById[activeParentId];
          if (parentNode) {
            activeAnchor = {
              data: parentNode,
              wx: 0,
              wy: 0,
              wz: 0,
              radius: activeStage === 'system' ? 12 : 9.5,
              rgb: activeStage === 'system' ? PALETTE.sandAmber : PALETTE.coreWhite,
              focusAlpha: 0.72
            };
          }

          var children = childrenByParent[activeParentId] || [];
          var cCount = children.length;
          var ringStart = activeStage === 'system' ? 62 : 54;
          var ringStep = activeStage === 'system' ? 34 : 29;
          var maxRing = ringStart + Math.max(0, cCount - 1) * ringStep;

          for (var cIdx = 0; cIdx < cCount; cIdx++) {
            var child = children[cIdx];
            var cRingR = ringStart + cIdx * ringStep;
            var cTiltX = Math.sin(cIdx * 1.8 + 0.6) * 0.24;
            var cTiltZ = Math.cos(cIdx * 2.2 + 0.3) * 0.20;
            var cStartAngle = -Math.PI * 0.5 + (cIdx * 2.399); // golden-angle offset prevents clustering!
            var isFolder = child.nodeType === 'folder';
            var cRgb = resolveRefinedRgb(child, cIdx);
            var cRadius = isFolder ? 8.5 : computeEntryRadius(child);

            levelRings.push({
              cx: 0, cy: 0, cz: 0,
              r: cRingR,
              tiltX: cTiltX,
              tiltZ: cTiltZ,
              rgb: cRgb,
              baseAlpha: 0.16,
              segs: 96,
              ownerId: child.id
            });

            levelBodies.push({
              data: child,
              wx: 0,
              wy: 0,
              wz: 0,
              radius: cRadius,
              hitRadius: 36,
              rgb: cRgb,
              focusAlpha: 1,
              mode: isFolder ? 1 : 0, // 1 = glowing folder star, 0 = matte planet
              orbitR: cRingR,
              baseAngle: cStartAngle,
              driftSpeed: 0.036 / (1 + cIdx * 0.14),
              tiltX: cTiltX,
              tiltZ: cTiltZ,
              miniRingR: isFolder ? 14.5 : 0,
              miniTiltX: cTiltX + 0.36,
              miniTiltZ: cTiltZ - 0.28,
              specCount: isFolder ? Math.min(child.descendantCount || 0, 8) : 0
            });
          }

          baseFitDist = computeFitDist(cCount > 0 ? maxRing + 26 : 95);
        }

        updateActiveBodyPositions();

        if (notifyRN) {
          postToRN({
            type: 'LEVEL_CHANGED',
            stage: activeStage,
            activeParentId: activeParentId
          });
        }
      }

      function updateActiveBodyPositions() {
        if (activeStage === 'core' || activeStage === 'galaxies') return;

        for (var i = 0; i < levelBodies.length; i++) {
          var b = levelBodies[i];
          var p = tiltedCirclePoint(
            b.orbitR,
            b.baseAngle + driftTime * b.driftSpeed,
            b.tiltX,
            b.tiltZ
          );
          b.wx = p[0];
          b.wy = p[1];
          b.wz = p[2];
        }
      }

      function startDiveTransition(targetParentId, focusX, focusY, focusZ) {
        if (transition.mode !== 'idle') return;
        selectedEntryId = null;
        transition.mode = 'outro';
        transition.elapsed = 0;
        transition.duration = 0.20;
        transition.direction = 'in';
        transition.targetParentId = targetParentId;

        cam.goalTx = focusX;
        cam.goalTy = focusY;
        cam.goalTz = focusZ;
        cam.goalDist = Math.max(40, cam.dist * 0.28);
        cam.velYaw = 0;
        cam.velPitch = 0;
      }

      function startWarpOutTransition(targetParentId) {
        if (transition.mode !== 'idle') return;
        selectedEntryId = null;
        transition.mode = 'outro';
        transition.elapsed = 0;
        transition.duration = 0.20;
        transition.direction = 'out';
        transition.targetParentId = targetParentId;

        cam.goalTx = 0;
        cam.goalTy = 0;
        cam.goalTz = 0;
        cam.goalDist = clamp(cam.dist * 1.75, MIN_DIST, MAX_DIST);
        cam.velYaw = 0;
        cam.velPitch = 0;
      }

      function setUniverseNodes(rawNodes) {
        nodesById = {};
        childrenByParent = {};
        rootNode = null;
        rawNodesList = Array.isArray(rawNodes) ? rawNodes : [];

        for (var i = 0; i < rawNodesList.length; i++) {
          var n = rawNodesList[i];
          nodesById[n.id] = n;
          if (n.depth === 0 || !n.parentId) {
            if (!rootNode) rootNode = n;
          } else {
            if (!childrenByParent[n.parentId]) childrenByParent[n.parentId] = [];
            childrenByParent[n.parentId].push(n);
          }
        }
        if (!rootNode && rawNodesList.length > 0) {
          rootNode = rawNodesList[0];
        }

        // Preserve current parent level if still valid; otherwise return to 'core'
        if (activeParentId && !nodesById[activeParentId]) {
          activeParentId = null;
        }

        var prevFit = baseFitDist;
        applyActiveLevel(activeParentId, true);
        if (Math.abs(cam.goalDist - prevFit) < 2 || cam.dist === prevFit) {
          cam.dist = baseFitDist;
          cam.goalDist = baseFitDist;
        }
      }

      function focusEntry(entryBody) {
        selectedEntryId = entryBody.data.id;
        cam.goalTx = entryBody.wx;
        cam.goalTy = entryBody.wy;
        cam.goalTz = entryBody.wz;
        cam.goalDist = clamp(Math.min(cam.goalDist, baseFitDist * 0.56), MIN_DIST, MAX_DIST);
        cam.velYaw = 0;
        cam.velPitch = 0;
        postToRN({ type: 'SELECT_ENTRY', nodeId: entryBody.data.id });
      }

      function clearSelection(notifyRN) {
        selectedEntryId = null;
        cam.goalTx = 0;
        cam.goalTy = 0;
        cam.goalTz = 0;
        if (notifyRN) {
          postToRN({ type: 'CLEAR_SELECTION' });
        }
      }

      function resetCamera(clearSel) {
        cam.goalYaw = DEFAULT_YAW;
        cam.goalPitch = DEFAULT_PITCH;
        cam.goalDist = baseFitDist;
        cam.goalTx = 0;
        cam.goalTy = 0;
        cam.goalTz = 0;
        cam.velYaw = 0;
        cam.velPitch = 0;
        if (clearSel) {
          selectedEntryId = null;
        }
      }

      // ── Touch Gestures ───────────────────────────────────────────
      var gesture = {
        mode: 'none',
        startX: 0,
        startY: 0,
        lastX: 0,
        lastY: 0,
        startTime: 0,
        movedDist: 0,
        hadMulti: false,
        pinchDist: 0
      };
      var isTouching = false;
      var pendingTapTimer = null;
      var lastTapTime = 0;
      var lastTapX = 0;
      var lastTapY = 0;

      function touchDistance(t1, t2) {
        var dx = t2.clientX - t1.clientX;
        var dy = t2.clientY - t1.clientY;
        return Math.sqrt(dx * dx + dy * dy);
      }

      function handleTapAt(sx, sy) {
        if (transition.mode !== 'idle') return;

        // Stage 0: tapping "Me" dives straight into Stage 1 (Galaxies)
        if (activeStage === 'core') {
          if (activeAnchor) {
            var pCore = projectWorldPoint(0, 0, 0);
            if (pCore && Math.hypot(sx - pCore.sx, sy - pCore.sy) <= 68) {
              startDiveTransition(activeAnchor.data.id, 0, 0, 0);
            }
          }
          return;
        }

        // Stages 1, 2, 3+: pick closest body in active level
        var bestBody = null;
        var bestScore = Infinity;

        for (var i = 0; i < levelBodies.length; i++) {
          var b = levelBodies[i];
          var proj = projectWorldPoint(b.wx, b.wy, b.wz);
          if (!proj) continue;
          var dist2D = Math.hypot(sx - proj.sx, sy - proj.sy);
          var maxHit = b.hitRadius || 36;
          if (dist2D <= maxHit) {
            var score = dist2D + proj.ndcZ * 4;
            if (score < bestScore) {
              bestScore = score;
              bestBody = b;
            }
          }
        }

        if (bestBody) {
          if (bestBody.data.nodeType === 'folder') {
            startDiveTransition(bestBody.data.id, bestBody.wx, bestBody.wy, bestBody.wz);
          } else {
            focusEntry(bestBody);
          }
        } else if (selectedEntryId) {
          clearSelection(true);
        } else {
          postToRN({ type: 'CLEAR_SELECTION' });
        }
      }

      canvas.addEventListener('touchstart', function (e) {
        e.preventDefault();
        isTouching = true;

        if (e.touches.length === 1) {
          var t = e.touches[0];
          gesture.mode = 'orbit';
          gesture.startX = t.clientX;
          gesture.startY = t.clientY;
          gesture.lastX = t.clientX;
          gesture.lastY = t.clientY;
          gesture.startTime = performance.now();
          gesture.movedDist = 0;
          gesture.hadMulti = false;
          cam.velYaw = 0;
          cam.velPitch = 0;
        } else if (e.touches.length >= 2) {
          gesture.mode = 'pinch';
          gesture.hadMulti = true;
          gesture.pinchDist = Math.max(10, touchDistance(e.touches[0], e.touches[1]));
          cam.velYaw = 0;
          cam.velPitch = 0;
        }
      }, { passive: false });

      canvas.addEventListener('touchmove', function (e) {
        e.preventDefault();
        if (e.touches.length === 1 && gesture.mode === 'orbit') {
          var t = e.touches[0];
          var dx = t.clientX - gesture.lastX;
          var dy = t.clientY - gesture.lastY;
          gesture.lastX = t.clientX;
          gesture.lastY = t.clientY;
          gesture.movedDist += Math.hypot(dx, dy);

          var dYaw = -dx * 0.0062;
          var dPitch = dy * 0.0056;
          cam.goalYaw += dYaw;
          cam.yaw = cam.goalYaw;
          cam.goalPitch = clamp(cam.goalPitch + dPitch, -1.28, 1.28);
          cam.pitch = cam.goalPitch;
          cam.velYaw = dYaw;
          cam.velPitch = dPitch;
        } else if (e.touches.length >= 2) {
          gesture.mode = 'pinch';
          gesture.hadMulti = true;
          var nd = Math.max(10, touchDistance(e.touches[0], e.touches[1]));
          var ratio = gesture.pinchDist / nd;
          var nextDist = clamp(cam.goalDist * ratio, MIN_DIST, MAX_DIST);
          cam.goalDist = nextDist;
          cam.dist = nextDist;
          gesture.pinchDist = nd;
        }
      }, { passive: false });

      canvas.addEventListener('touchend', function (e) {
        e.preventDefault();
        if (e.touches.length === 1) {
          var rem = e.touches[0];
          gesture.mode = 'orbit';
          gesture.lastX = rem.clientX;
          gesture.lastY = rem.clientY;
          gesture.hadMulti = true;
          cam.velYaw = 0;
          cam.velPitch = 0;
          return;
        }

        if (e.touches.length === 0) {
          isTouching = false;
          var elapsed = performance.now() - gesture.startTime;

          if (!gesture.hadMulti && gesture.movedDist < 10 && elapsed < 320) {
            var now = performance.now();
            var tx = gesture.startX;
            var ty = gesture.startY;
            var dTapDist = Math.hypot(tx - lastTapX, ty - lastTapY);

            if (now - lastTapTime < 215 && dTapDist < 32) {
              if (pendingTapTimer) {
                clearTimeout(pendingTapTimer);
                pendingTapTimer = null;
              }
              lastTapTime = 0;
              resetCamera(true);
              postToRN({ type: 'CLEAR_SELECTION' });
            } else {
              lastTapTime = now;
              lastTapX = tx;
              lastTapY = ty;
              if (pendingTapTimer) clearTimeout(pendingTapTimer);
              pendingTapTimer = setTimeout(function () {
                pendingTapTimer = null;
                handleTapAt(tx, ty);
              }, 180);
            }
          }
          gesture.mode = 'none';
        }
      }, { passive: false });

      canvas.addEventListener('touchcancel', function () {
        isTouching = false;
        gesture.mode = 'none';
        cam.velYaw = 0;
        cam.velPitch = 0;
      });

      // ── Pause/Resume & Bridge Message Handling ───────────────────
      var isActive = true;
      var rafId = null;
      var lastFrameTime = performance.now();

      function startLoop() {
        if (rafId !== null) return;
        lastFrameTime = performance.now();
        rafId = requestAnimationFrame(render);
      }

      function stopLoop() {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      }

      function handleMessage(event) {
        var raw = event && event.data;
        if (!raw || typeof raw !== 'string') return;
        var msg;
        try {
          msg = JSON.parse(raw);
        } catch (err) {
          return;
        }
        if (!msg || !msg.type) return;

        if (msg.type === 'SET_DATA') {
          setUniverseNodes(msg.nodes || []);
        } else if (msg.type === 'ZOOM_IN') {
          cam.goalDist = clamp(cam.goalDist / 1.32, MIN_DIST, MAX_DIST);
        } else if (msg.type === 'ZOOM_OUT') {
          cam.goalDist = clamp(cam.goalDist * 1.32, MIN_DIST, MAX_DIST);
        } else if (msg.type === 'RESET_CAMERA') {
          resetCamera(true);
        } else if (msg.type === 'CLEAR_SELECTION') {
          clearSelection(false);
        } else if (msg.type === 'NAVIGATE_TO_LEVEL') {
          var targetId = msg.parentId || null;
          if (targetId === activeParentId && transition.mode === 'idle') return;
          var targetStage = resolveStageForParent(targetId);
          var curDepth = activeStage === 'core' ? 0 : activeStage === 'galaxies' ? 1 : activeStage === 'system' ? 2 : 3;
          var nextDepth = targetStage === 'core' ? 0 : targetStage === 'galaxies' ? 1 : targetStage === 'system' ? 2 : 3;
          if (transition.mode !== 'idle') {
            transition.mode = 'idle';
            transition.sceneAlpha = 1;
            applyActiveLevel(targetId, true);
            resetCamera(true);
          } else if (nextDepth < curDepth) {
            startWarpOutTransition(targetId);
          } else {
            startDiveTransition(targetId, 0, 0, 0);
          }
        } else if (msg.type === 'SET_ACTIVE') {
          var nextActive = Boolean(msg.active);
          if (nextActive && !isActive) {
            isActive = true;
            startLoop();
          } else if (!nextActive && isActive) {
            isActive = false;
            stopLoop();
          }
        }
      }

      window.addEventListener('message', handleMessage);
      document.addEventListener('message', handleMessage);

      // ── Render Frame ─────────────────────────────────────────────
      function render(now) {
        if (!isActive) {
          rafId = null;
          return;
        }
        rafId = requestAnimationFrame(render);

        var dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
        lastFrameTime = now;

        // 1. Warp Transition Choreography (~420ms total)
        if (transition.mode === 'outro') {
          transition.elapsed += dt;
          var tOut = clamp(transition.elapsed / transition.duration, 0, 1);
          transition.sceneAlpha = 1 - easeInCubic(tOut);

          if (tOut >= 1) {
            applyActiveLevel(transition.targetParentId, true);
            cam.tx = 0;
            cam.ty = 0;
            cam.tz = 0;
            cam.goalTx = 0;
            cam.goalTy = 0;
            cam.goalTz = 0;
            cam.yaw = DEFAULT_YAW;
            cam.goalYaw = DEFAULT_YAW;
            cam.pitch = DEFAULT_PITCH;
            cam.goalPitch = DEFAULT_PITCH;
            cam.dist =
              transition.direction === 'in'
                ? clamp(baseFitDist * 1.48, MIN_DIST, MAX_DIST)
                : clamp(baseFitDist * 0.62, MIN_DIST, MAX_DIST);
            cam.goalDist = baseFitDist;

            transition.mode = 'intro';
            transition.elapsed = 0;
            transition.duration = 0.22;
            transition.sceneAlpha = 0;
          }
        } else if (transition.mode === 'intro') {
          transition.elapsed += dt;
          var tIn = clamp(transition.elapsed / transition.duration, 0, 1);
          transition.sceneAlpha = easeOutCubic(tIn);
          if (tIn >= 1) {
            transition.mode = 'idle';
            transition.sceneAlpha = 1;
          }
        }

        // 2. Smooth orbital drift (pauses cleanly when touching or inspecting an Entry)
        var targetDrift = (isTouching || selectedEntryId !== null) ? 0 : 1;
        driftFactor = lerp(driftFactor, targetDrift, 1 - Math.exp(-6 * dt));
        driftTime += dt * driftFactor;
        globeAngle += dt * 0.13;
        spinTime += dt * 0.16 * driftFactor;

        // 3. Drag inertia
        if (!isTouching && gesture.mode !== 'orbit' && transition.mode === 'idle') {
          if (Math.abs(cam.velYaw) > 0.0001 || Math.abs(cam.velPitch) > 0.0001) {
            cam.goalYaw += cam.velYaw;
            cam.goalPitch = clamp(cam.goalPitch + cam.velPitch, -1.28, 1.28);
            cam.velYaw *= 0.91;
            cam.velPitch *= 0.91;
          }
        }

        // 4. Camera interpolation
        var camSpeed = transition.mode !== 'idle' ? 12 : 9;
        var ease = 1 - Math.exp(-camSpeed * dt);
        cam.yaw = lerp(cam.yaw, cam.goalYaw, ease);
        cam.pitch = lerp(cam.pitch, cam.goalPitch, ease);
        cam.dist = lerp(cam.dist, cam.goalDist, ease);
        cam.tx = lerp(cam.tx, cam.goalTx, ease);
        cam.ty = lerp(cam.ty, cam.goalTy, ease);
        cam.tz = lerp(cam.tz, cam.goalTz, ease);

        updateActiveBodyPositions();

        // Keep focused Entry tracked smoothly
        if (selectedEntryId && transition.mode === 'idle') {
          for (var sIdx = 0; sIdx < levelBodies.length; sIdx++) {
            if (levelBodies[sIdx].data.id === selectedEntryId) {
              cam.goalTx = levelBodies[sIdx].wx;
              cam.goalTy = levelBodies[sIdx].wy;
              cam.goalTz = levelBodies[sIdx].wz;
              break;
            }
          }
        }

        var cp = Math.cos(cam.pitch);
        var sp = Math.sin(cam.pitch);
        var cy = Math.cos(cam.yaw);
        var sy = Math.sin(cam.yaw);
        var eyeX = cam.tx + cam.dist * cp * sy;
        var eyeY = cam.ty + cam.dist * sp;
        var eyeZ = cam.tz + cam.dist * cp * cy;

        var fovRad = (46 * Math.PI) / 180;
        var aspect = width / Math.max(1, height);
        var projScaleY = buildCameraMatrices(
          eyeX, eyeY, eyeZ,
          cam.tx, cam.ty, cam.tz,
          fovRad, aspect, 10, 4000
        );

        gl.clearColor(0.016, 0.020, 0.039, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        var sceneAlpha = transition.sceneAlpha;

        // ── Draw Call 1: Deep 3D Starfield ────────────────────────
        gl.useProgram(starProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
        gl.enableVertexAttribArray(starLoc.aPos);
        gl.enableVertexAttribArray(starLoc.aSize);
        gl.enableVertexAttribArray(starLoc.aAlpha);
        gl.vertexAttribPointer(starLoc.aPos, 3, gl.FLOAT, false, 20, 0);
        gl.vertexAttribPointer(starLoc.aSize, 1, gl.FLOAT, false, 20, 12);
        gl.vertexAttribPointer(starLoc.aAlpha, 1, gl.FLOAT, false, 20, 16);
        gl.uniformMatrix4fv(starLoc.uRotProj, false, matRotProj);
        gl.uniform1f(starLoc.uDpr, dpr);
        gl.uniform1f(starLoc.uMaxPt, maxPointSize);
        gl.drawArrays(gl.POINTS, 0, STAR_COUNT);
        gl.disableVertexAttribArray(starLoc.aPos);
        gl.disableVertexAttribArray(starLoc.aSize);
        gl.disableVertexAttribArray(starLoc.aAlpha);

        // ── Draw Call 2: Stage 0 Dotted Fibonacci Globe ("Me") ───
        if (activeStage === 'core') {
          gl.useProgram(globeProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, globeBuf);
          gl.enableVertexAttribArray(globeLoc.aPos);
          gl.enableVertexAttribArray(globeLoc.aColor);
          gl.enableVertexAttribArray(globeLoc.aSize);
          gl.enableVertexAttribArray(globeLoc.aIsSwirl);
          gl.vertexAttribPointer(globeLoc.aPos, 3, gl.FLOAT, false, 32, 0);
          gl.vertexAttribPointer(globeLoc.aColor, 3, gl.FLOAT, false, 32, 12);
          gl.vertexAttribPointer(globeLoc.aSize, 1, gl.FLOAT, false, 32, 24);
          gl.vertexAttribPointer(globeLoc.aIsSwirl, 1, gl.FLOAT, false, 32, 28);
          gl.uniformMatrix4fv(globeLoc.uMvp, false, matMvp);
          gl.uniformMatrix4fv(globeLoc.uView, false, matView);
          gl.uniform1f(globeLoc.uGlobeAngle, globeAngle);
          gl.uniform1f(globeLoc.uDpr, dpr);
          gl.uniform1f(globeLoc.uMaxPt, maxPointSize);
          gl.uniform1f(globeLoc.uSceneAlpha, sceneAlpha);
          gl.drawArrays(gl.POINTS, 0, GLOBE_TOTAL);
          gl.disableVertexAttribArray(globeLoc.aPos);
          gl.disableVertexAttribArray(globeLoc.aColor);
          gl.disableVertexAttribArray(globeLoc.aSize);
          gl.disableVertexAttribArray(globeLoc.aIsSwirl);
        }

        // ── Draw Call 3: Stage 1 Batched Spiral Particle Galaxies ─
        if (activeStage === 'galaxies' && galaxyPointCount > 0) {
          gl.useProgram(galaxyProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, galaxyBuf);
          gl.enableVertexAttribArray(galaxyLoc.aCenter);
          gl.enableVertexAttribArray(galaxyLoc.aLocal);
          gl.enableVertexAttribArray(galaxyLoc.aTilt);
          gl.enableVertexAttribArray(galaxyLoc.aColor);
          gl.enableVertexAttribArray(galaxyLoc.aSize);
          gl.enableVertexAttribArray(galaxyLoc.aAlpha);
          gl.vertexAttribPointer(galaxyLoc.aCenter, 3, gl.FLOAT, false, 52, 0);
          gl.vertexAttribPointer(galaxyLoc.aLocal, 3, gl.FLOAT, false, 52, 12);
          gl.vertexAttribPointer(galaxyLoc.aTilt, 2, gl.FLOAT, false, 52, 24);
          gl.vertexAttribPointer(galaxyLoc.aColor, 3, gl.FLOAT, false, 52, 32);
          gl.vertexAttribPointer(galaxyLoc.aSize, 1, gl.FLOAT, false, 52, 44);
          gl.vertexAttribPointer(galaxyLoc.aAlpha, 1, gl.FLOAT, false, 52, 48);
          gl.uniformMatrix4fv(galaxyLoc.uMvp, false, matMvp);
          gl.uniform1f(galaxyLoc.uSpinTime, spinTime);
          gl.uniform1f(galaxyLoc.uDpr, dpr);
          gl.uniform1f(galaxyLoc.uMaxPt, maxPointSize);
          gl.uniform1f(galaxyLoc.uSceneAlpha, sceneAlpha);
          gl.drawArrays(gl.POINTS, 0, galaxyPointCount);
          gl.disableVertexAttribArray(galaxyLoc.aCenter);
          gl.disableVertexAttribArray(galaxyLoc.aLocal);
          gl.disableVertexAttribArray(galaxyLoc.aTilt);
          gl.disableVertexAttribArray(galaxyLoc.aColor);
          gl.disableVertexAttribArray(galaxyLoc.aSize);
          gl.disableVertexAttribArray(galaxyLoc.aAlpha);
        }

        // ── Draw Call 4: Astrolabe Rings & Sub-Folder Mini Rings ─
        var miniFolderSegs = 0;
        if (activeStage === 'system' || activeStage === 'cluster') {
          for (var mf = 0; mf < levelBodies.length; mf++) {
            if (levelBodies[mf].miniRingR > 0) miniFolderSegs += 40;
          }
        }
        var totalRingSegs = 0;
        for (var lr = 0; lr < levelRings.length; lr++) {
          totalRingSegs += levelRings[lr].segs;
        }
        var totalLineSegs = totalRingSegs + miniFolderSegs;

        if (totalLineSegs > 0) {
          var neededFloats = totalLineSegs * 2 * 7;
          if (lineArray.length < neededFloats) {
            lineArray = new Float32Array(Math.max(neededFloats, 2048));
          }
          var lOff = 0;

          for (var rIdx = 0; rIdx < levelRings.length; rIdx++) {
            var ring = levelRings[rIdx];
            var rAlpha = selectedEntryId
              ? (ring.ownerId === selectedEntryId ? 0.52 : 0.06)
              : ring.baseAlpha;

            for (var seg = 0; seg < ring.segs; seg++) {
              var a0 = (seg / ring.segs) * Math.PI * 2;
              var a1 = ((seg + 1) / ring.segs) * Math.PI * 2;
              var p0 = tiltedCirclePoint(ring.r, a0, ring.tiltX, ring.tiltZ);
              var p1 = tiltedCirclePoint(ring.r, a1, ring.tiltX, ring.tiltZ);

              lineArray[lOff++] = ring.cx + p0[0];
              lineArray[lOff++] = ring.cy + p0[1];
              lineArray[lOff++] = ring.cz + p0[2];
              lineArray[lOff++] = ring.rgb[0];
              lineArray[lOff++] = ring.rgb[1];
              lineArray[lOff++] = ring.rgb[2];
              lineArray[lOff++] = rAlpha;

              lineArray[lOff++] = ring.cx + p1[0];
              lineArray[lOff++] = ring.cy + p1[1];
              lineArray[lOff++] = ring.cz + p1[2];
              lineArray[lOff++] = ring.rgb[0];
              lineArray[lOff++] = ring.rgb[1];
              lineArray[lOff++] = ring.rgb[2];
              lineArray[lOff++] = rAlpha;
            }
          }

          if (activeStage === 'system' || activeStage === 'cluster') {
            for (var fb = 0; fb < levelBodies.length; fb++) {
              var folderB = levelBodies[fb];
              if (!folderB.miniRingR) continue;
              var mAlpha = selectedEntryId ? 0.08 : 0.28;
              var mSegs = 40;
              for (var ms = 0; ms < mSegs; ms++) {
                var ma0 = (ms / mSegs) * Math.PI * 2;
                var ma1 = ((ms + 1) / mSegs) * Math.PI * 2;
                var mp0 = tiltedCirclePoint(folderB.miniRingR, ma0, folderB.miniTiltX, folderB.miniTiltZ);
                var mp1 = tiltedCirclePoint(folderB.miniRingR, ma1, folderB.miniTiltX, folderB.miniTiltZ);

                lineArray[lOff++] = folderB.wx + mp0[0];
                lineArray[lOff++] = folderB.wy + mp0[1];
                lineArray[lOff++] = folderB.wz + mp0[2];
                lineArray[lOff++] = folderB.rgb[0];
                lineArray[lOff++] = folderB.rgb[1];
                lineArray[lOff++] = folderB.rgb[2];
                lineArray[lOff++] = mAlpha;

                lineArray[lOff++] = folderB.wx + mp1[0];
                lineArray[lOff++] = folderB.wy + mp1[1];
                lineArray[lOff++] = folderB.wz + mp1[2];
                lineArray[lOff++] = folderB.rgb[0];
                lineArray[lOff++] = folderB.rgb[1];
                lineArray[lOff++] = folderB.rgb[2];
                lineArray[lOff++] = mAlpha;
              }
            }
          }

          gl.useProgram(lineProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
          gl.bufferData(gl.ARRAY_BUFFER, lineArray.subarray(0, lOff), gl.DYNAMIC_DRAW);
          gl.enableVertexAttribArray(lineLoc.aPos);
          gl.enableVertexAttribArray(lineLoc.aColor);
          gl.enableVertexAttribArray(lineLoc.aAlpha);
          gl.vertexAttribPointer(lineLoc.aPos, 3, gl.FLOAT, false, 28, 0);
          gl.vertexAttribPointer(lineLoc.aColor, 3, gl.FLOAT, false, 28, 12);
          gl.vertexAttribPointer(lineLoc.aAlpha, 1, gl.FLOAT, false, 28, 24);
          gl.uniformMatrix4fv(lineLoc.uMvp, false, matMvp);
          gl.uniform1f(lineLoc.uSceneAlpha, sceneAlpha);
          gl.drawArrays(gl.LINES, 0, totalLineSegs * 2);
          gl.disableVertexAttribArray(lineLoc.aPos);
          gl.disableVertexAttribArray(lineLoc.aColor);
          gl.disableVertexAttribArray(lineLoc.aAlpha);
        }

        // ── Draw Call 5: Matte Planets, Stars & Satellite Specks ──
        var renderQueue = [];
        var labelTargets = [];

        if (activeStage === 'core' && activeAnchor) {
          var coreP = projectWorldPoint(0, 0, 0);
          if (coreP) {
            labelTargets.push({ body: activeAnchor, proj: coreP });
          }
        } else if (activeStage === 'galaxies') {
          for (var gi = 0; gi < levelBodies.length; gi++) {
            var gb = levelBodies[gi];
            var gProj = projectWorldPoint(gb.wx, gb.wy, gb.wz);
            if (gProj) {
              labelTargets.push({ body: gb, proj: gProj });
            }
          }
        } else {
          // Stage 2 ('system') & Stage 3+ ('cluster')
          if (activeAnchor) {
            var aProj = projectWorldPoint(0, 0, 0);
            if (aProj) {
              renderQueue.push({
                wx: 0, wy: 0, wz: 0,
                rgb: activeAnchor.rgb,
                radius: activeAnchor.radius,
                alpha: selectedEntryId ? 0.30 : activeAnchor.focusAlpha,
                selected: 0,
                mode: 1.0,
                w: aProj.w
              });
            }
          }

          for (var ci = 0; ci < levelBodies.length; ci++) {
            var cb = levelBodies[ci];
            var targetAlpha = !selectedEntryId || selectedEntryId === cb.data.id ? 1.0 : 0.25;
            cb.focusAlpha = lerp(cb.focusAlpha, targetAlpha, 1 - Math.exp(-10 * dt));

            var cProj = projectWorldPoint(cb.wx, cb.wy, cb.wz);
            if (!cProj) continue;
            labelTargets.push({ body: cb, proj: cProj });

            renderQueue.push({
              wx: cb.wx,
              wy: cb.wy,
              wz: cb.wz,
              rgb: cb.rgb,
              radius: cb.radius,
              alpha: cb.focusAlpha,
              selected: selectedEntryId === cb.data.id ? 1.0 : 0.0,
              mode: cb.mode, // 1.0 = folder star, 0.0 = matte planet
              w: cProj.w
            });

            // Tiny orbiting satellite specks proportional to folder descendantCount
            if (cb.specCount > 0) {
              for (var sp = 0; sp < cb.specCount; sp++) {
                var sAng = (sp / cb.specCount) * Math.PI * 2 + driftTime * 0.42;
                var sPos = tiltedCirclePoint(cb.miniRingR, sAng, cb.miniTiltX, cb.miniTiltZ);
                var swx = cb.wx + sPos[0];
                var swy = cb.wy + sPos[1];
                var swz = cb.wz + sPos[2];
                var sProj = projectWorldPoint(swx, swy, swz);
                if (!sProj) continue;
                renderQueue.push({
                  wx: swx,
                  wy: swy,
                  wz: swz,
                  rgb: PALETTE.coreWhite,
                  radius: 1.5,
                  alpha: cb.focusAlpha * 0.78,
                  selected: 0,
                  mode: 2.0,
                  w: sProj.w
                });
              }
            }
          }
        }

        if (renderQueue.length > 0) {
          renderQueue.sort(function (a, b) {
            return b.w - a.w;
          });

          // Stride: aPos(3) + aColor(3) + aRadius(1) + aAlpha(1) + aSelected(1) + aMode(1) = 10 floats
          var pFloats = renderQueue.length * 10;
          if (planetArray.length < pFloats) {
            planetArray = new Float32Array(Math.max(pFloats, 512));
          }
          var pOff = 0;
          for (var rq = 0; rq < renderQueue.length; rq++) {
            var item = renderQueue[rq];
            planetArray[pOff++] = item.wx;
            planetArray[pOff++] = item.wy;
            planetArray[pOff++] = item.wz;
            planetArray[pOff++] = item.rgb[0];
            planetArray[pOff++] = item.rgb[1];
            planetArray[pOff++] = item.rgb[2];
            planetArray[pOff++] = item.radius;
            planetArray[pOff++] = item.alpha;
            planetArray[pOff++] = item.selected;
            planetArray[pOff++] = item.mode;
          }

          gl.useProgram(planetProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, planetBuf);
          gl.bufferData(gl.ARRAY_BUFFER, planetArray.subarray(0, pOff), gl.DYNAMIC_DRAW);
          gl.enableVertexAttribArray(planetLoc.aPos);
          gl.enableVertexAttribArray(planetLoc.aColor);
          gl.enableVertexAttribArray(planetLoc.aRadius);
          gl.enableVertexAttribArray(planetLoc.aAlpha);
          gl.enableVertexAttribArray(planetLoc.aSelected);
          gl.enableVertexAttribArray(planetLoc.aMode);
          gl.vertexAttribPointer(planetLoc.aPos, 3, gl.FLOAT, false, 40, 0);
          gl.vertexAttribPointer(planetLoc.aColor, 3, gl.FLOAT, false, 40, 12);
          gl.vertexAttribPointer(planetLoc.aRadius, 1, gl.FLOAT, false, 40, 24);
          gl.vertexAttribPointer(planetLoc.aAlpha, 1, gl.FLOAT, false, 40, 28);
          gl.vertexAttribPointer(planetLoc.aSelected, 1, gl.FLOAT, false, 40, 32);
          gl.vertexAttribPointer(planetLoc.aMode, 1, gl.FLOAT, false, 40, 36);
          gl.uniformMatrix4fv(planetLoc.uMvp, false, matMvp);
          gl.uniformMatrix3fv(planetLoc.uViewRot, false, matViewRot3);
          gl.uniform1f(planetLoc.uProjScaleY, projScaleY);
          gl.uniform1f(planetLoc.uViewportH, height);
          gl.uniform1f(planetLoc.uDpr, dpr);
          gl.uniform1f(planetLoc.uMaxPt, maxPointSize);
          gl.uniform1f(planetLoc.uSceneAlpha, sceneAlpha);
          gl.drawArrays(gl.POINTS, 0, renderQueue.length);
          gl.disableVertexAttribArray(planetLoc.aPos);
          gl.disableVertexAttribArray(planetLoc.aColor);
          gl.disableVertexAttribArray(planetLoc.aRadius);
          gl.disableVertexAttribArray(planetLoc.aAlpha);
          gl.disableVertexAttribArray(planetLoc.aSelected);
          gl.disableVertexAttribArray(planetLoc.aMode);
        }

        // ── Pooled GPU-Composited Labels (1-Level Active Bodies) ──
        labelTargets.sort(function (a, b) {
          var aSel = a.body.data.id === selectedEntryId ? 1000 : 0;
          var bSel = b.body.data.id === selectedEntryId ? 1000 : 0;
          return (bSel - b.proj.ndcZ * 40) - (aSel - a.proj.ndcZ * 40);
        });

        var placedBoxes = [];
        var usedPool = 0;

        for (var ltIdx = 0; ltIdx < labelTargets.length && usedPool < MAX_LABELS; ltIdx++) {
          var lt = labelTargets[ltIdx];
          var lBody = lt.body;
          var lData = lBody.data;
          var lProj = lt.proj;
          var isSel = lData.id === selectedEntryId;

          if (lProj.sx < -40 || lProj.sx > width + 40 || lProj.sy < 46 || lProj.sy > height - 24) {
            continue;
          }

          var titleText = lData.title || '';
          if (titleText.length > 22) {
            titleText = titleText.slice(0, 21) + '…';
          }

          var visualR = activeStage === 'galaxies' ? 24 : lBody.radius;
          var cssRadius = (visualR * projScaleY / Math.max(1, lProj.w)) * (height * 0.5);
          var approxW = titleText.length * 6.8 + 14;
          var lx = clamp(lProj.sx, approxW * 0.5 + 10, width - approxW * 0.5 - 10);
          var ly = lProj.sy + cssRadius + 8;
          if (ly + 16 > height - 14) continue;

          var box = {
            left: lx - approxW * 0.5 - 4,
            right: lx + approxW * 0.5 + 4,
            top: ly - 3,
            bottom: ly + 17
          };

          var overlaps = false;
          for (var pb = 0; pb < placedBoxes.length; pb++) {
            var ob = placedBoxes[pb];
            if (
              box.left < ob.right &&
              box.right > ob.left &&
              box.top < ob.bottom &&
              box.bottom > ob.top
            ) {
              overlaps = true;
              break;
            }
          }
          if (overlaps && !isSel) continue;

          placedBoxes.push(box);

          var slot = labelPool[usedPool++];
          var targetCls = isSel
            ? 'cosmos-label selected'
            : activeStage === 'core' || activeStage === 'galaxies' || lData.nodeType === 'folder'
              ? 'cosmos-label major'
              : 'cosmos-label';
          var rx = Math.round(lx);
          var ry = Math.round(ly);
          var opStr = clamp(lBody.focusAlpha * sceneAlpha, 0, 1).toFixed(2);

          if (!slot.visible) {
            slot.el.style.display = 'block';
            slot.visible = true;
          }
          if (slot.cls !== targetCls) {
            slot.el.className = targetCls;
            slot.cls = targetCls;
          }
          if (slot.text !== titleText) {
            slot.el.textContent = titleText;
            slot.text = titleText;
          }
          if (slot.x !== rx || slot.y !== ry) {
            slot.el.style.transform =
              'translate3d(' + rx + 'px,' + ry + 'px,0) translateX(-50%)';
            slot.x = rx;
            slot.y = ry;
          }
          if (slot.opacity !== opStr) {
            slot.el.style.opacity = opStr;
            slot.opacity = opStr;
          }
        }

        for (var rem = usedPool; rem < MAX_LABELS; rem++) {
          var unused = labelPool[rem];
          if (unused.visible) {
            unused.el.style.display = 'none';
            unused.visible = false;
          }
        }
      }

      startLoop();
      postToRN({ type: 'READY' });
    })();
  </script>
</body>
</html>`;
}
