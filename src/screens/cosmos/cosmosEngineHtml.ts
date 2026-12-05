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

      function getCanvasRect() {
        var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
        if (rect && rect.width > 0 && rect.height > 0) {
          return rect;
        }
        return {
          left: 0,
          top: 0,
          width: window.innerWidth || 360,
          height: window.innerHeight || 640
        };
      }

      function getTouchCanvasPos(touch) {
        var rect = getCanvasRect();
        return {
          x: touch.clientX - rect.left,
          y: touch.clientY - rect.top
        };
      }

      function resizeCanvas() {
        var rect = getCanvasRect();
        width = rect.width || window.innerWidth || 360;
        height = rect.height || window.innerHeight || 640;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.floor(width * dpr));
        canvas.height = Math.max(1, Math.floor(height * dpr));
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        gl.viewport(0, 0, canvas.width, canvas.height);
        if (transition && typeof computeStageDefaultDist === 'function') {
          var prevBase = baseFitDist;
          baseFitDist = computeStageDefaultDist();
          updateZoomBounds();
          if (transition.mode === 'idle' && !selectedEntryId && Math.abs(cam.goalDist - prevBase) < 4) {
            cam.dist = baseFitDist;
            cam.goalDist = baseFitDist;
          }
          if (typeof syncCameraMatrices === 'function') {
            syncCameraMatrices();
          }
        }
      }
      resizeCanvas();
      window.addEventListener('resize', resizeCanvas);

      var ptRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64];
      var maxPointSize = Math.max(32, ptRange[1] || 64);

      // ── Palette Constants (Minimalist Monochrome + Sand-Obsidian) ──
      var PALETTE = {
        coreWhite: [0.918, 0.902, 0.875],   // #EAE6DF
        lunarSand: [0.788, 0.761, 0.722],   // #C9C2B8 (unset entry sandstone/lunar)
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

      var CLUSTER_STAR_TINTS = [
        [0.992, 0.953, 0.878], // warm ivory starlight
        [0.678, 0.835, 0.965], // pale sapphire star
        [0.953, 0.788, 0.541], // golden giant
        [0.745, 0.933, 0.886], // soft emerald star
        [0.831, 0.835, 0.969], // pale lavender star
        [0.941, 0.694, 0.737]  // warm rose star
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

      function hashIdToSeed(id) {
        if (!id || typeof id !== 'string') return 0.37;
        var h = 2166136261;
        for (var i = 0; i < id.length; i++) {
          h ^= id.charCodeAt(i);
          h = Math.imul ? Math.imul(h, 16777619) : ((h * 16777619) >>> 0);
        }
        return (h >>> 0) / 4294967296;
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
          return PALETTE.lunarSand;
        }
        if (node.depth === 1) {
          return GALAXY_ACCENTS[idx % GALAXY_ACCENTS.length];
        }
        if (node.depth === 2 && node.nodeType === 'folder') {
          return CLUSTER_STAR_TINTS[idx % CLUSTER_STAR_TINTS.length];
        }
        if (node.nodeType === 'folder') {
          return PALETTE.sandAmber;
        }
        return hexToRgb(node.color) || PALETTE.lunarSand;
      }

      // ── GLSL Shader Compilation Helpers ──────────────────────────
      var PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\\nprecision highp float;\\n#else\\nprecision mediump float;\\n#endif\\n';

      var STAR_FS =
        'precision mediump float;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vSpike;\\n' +
        'void main() {\\n' +
        '  vec2 p = gl_PointCoord * 2.0 - 1.0;\\n' +
        '  float r = length(p);\\n' +
        '  if (r > 1.0) discard;\\n' +
        '  float core = exp(-r * r * 22.0);\\n' +
        '  float halo = exp(-r * 4.2) * 0.55;\\n' +
        '  float spikeH = exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 3.4);\\n' +
        '  float spikeV = exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 3.4);\\n' +
        '  float spikes = (spikeH + spikeV) * 0.45 * vSpike * (1.0 - r);\\n' +
        '  float intensity = core + halo + spikes;\\n' +
        '  vec3 col = mix(vColor, vec3(1.0, 0.98, 0.94), clamp(core * 1.1, 0.0, 1.0));\\n' +
        '  float alpha = clamp(intensity * vAlpha, 0.0, 1.0);\\n' +
        '  if (alpha < 0.01) discard;\\n' +
        '  gl_FragColor = vec4(col, alpha);\\n' +
        '}';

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

      // ── Program 1: Deep 3D Starfield (Exact Star Fragment Shader, vSpike = 0.0) ─
      var starProg = createProgram(
        'attribute vec3 aPos;\\n' +
        'attribute float aSize;\\n' +
        'attribute float aAlpha;\\n' +
        'uniform mat4 uRotProj;\\n' +
        'uniform float uDpr;\\n' +
        'uniform float uMaxPt;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vSpike;\\n' +
        'void main() {\\n' +
        '  vColor = vec3(0.918, 0.902, 0.875);\\n' +
        '  vAlpha = aAlpha;\\n' +
        '  vSpike = 0.0;\\n' +
        '  gl_Position = uRotProj * vec4(aPos, 1.0);\\n' +
        '  gl_PointSize = min(uMaxPt, aSize * uDpr);\\n' +
        '}',
        STAR_FS
      );

      // ── Program 1b: Radiant Cluster Stars & Central Star (Exact Star Fragment Shader, vSpike = 1.0) ─
      var fgStarProg = createProgram(
        'attribute vec3 aPos;\\n' +
        'attribute vec3 aColor;\\n' +
        'attribute float aSize;\\n' +
        'attribute float aAlpha;\\n' +
        'attribute float aPhase;\\n' +
        'uniform mat4 uMvp;\\n' +
        'uniform float uProjScaleY;\\n' +
        'uniform float uViewportH;\\n' +
        'uniform float uDpr;\\n' +
        'uniform float uMaxPt;\\n' +
        'uniform float uSceneAlpha;\\n' +
        'uniform float uTime;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vSpike;\\n' +
        'void main() {\\n' +
        '  float twinkle = 0.86 + 0.14 * sin(uTime * 1.7 + aPhase * 6.2831);\\n' +
        '  vColor = aColor;\\n' +
        '  vAlpha = aAlpha * twinkle * uSceneAlpha;\\n' +
        '  vSpike = 1.0;\\n' +
        '  gl_Position = uMvp * vec4(aPos, 1.0);\\n' +
        '  float w = max(gl_Position.w, 1.0);\\n' +
        '  float cssDiam = (aSize * uProjScaleY / w) * (uViewportH * 0.5);\\n' +
        '  gl_PointSize = clamp(cssDiam * uDpr, 14.0 * uDpr, uMaxPt);\\n' +
        '}',
        STAR_FS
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
        '  float perspSize = aSize * (520.0 / w);\\n' +
        '  gl_PointSize = clamp(perspSize * uDpr, 1.6 * uDpr, uMaxPt);\\n' +
        '}',
        PREC +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'void main() {\\n' +
        '  vec2 p = gl_PointCoord * 2.0 - 1.0;\\n' +
        '  float d = length(p);\\n' +
        '  if (d > 1.0) discard;\\n' +
        '  float glow = smoothstep(1.0, 0.08, d);\\n' +
        '  gl_FragColor = vec4(vColor, glow * vAlpha);\\n' +
        '}'
      );

      // ── Program 4: Orbital Tracks (Stage 3+ only) ────────────────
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

      // ── Program 5: Procedural 3D Textured Planets (Exact FBM Planet Shader) ─
      var planetProg = createProgram(
        'attribute vec3 aPos;\\n' +
        'attribute vec3 aColor;\\n' +
        'attribute float aRadius;\\n' +
        'attribute float aAlpha;\\n' +
        'attribute float aSeed;\\n' +
        'attribute float aSelected;\\n' +
        'uniform mat4 uMvp;\\n' +
        'uniform mat4 uView;\\n' +
        'uniform float uProjScaleY;\\n' +
        'uniform float uViewportH;\\n' +
        'uniform float uDpr;\\n' +
        'uniform float uMaxPt;\\n' +
        'uniform float uSceneAlpha;\\n' +
        'varying vec3 vColor;\\n' +
        'varying vec3 vLightDir;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vSeed;\\n' +
        'varying float vSelected;\\n' +
        'void main() {\\n' +
        '  vec3 starViewPos = (uView * vec4(0.0, 0.0, 0.0, 1.0)).xyz;\\n' +
        '  vec3 planetViewPos = (uView * vec4(aPos, 1.0)).xyz;\\n' +
        '  vec3 toStar = starViewPos - planetViewPos;\\n' +
        '  vLightDir = length(toStar) > 0.0001 ? normalize(toStar) : vec3(0.0, 0.0, 1.0);\\n' +
        '  vColor = aColor;\\n' +
        '  vAlpha = aAlpha * uSceneAlpha;\\n' +
        '  vSeed = aSeed;\\n' +
        '  vSelected = aSelected;\\n' +
        '  gl_Position = uMvp * vec4(aPos, 1.0);\\n' +
        '  float w = max(gl_Position.w, 1.0);\\n' +
        '  float cssDiam = (2.0 * (aRadius / 0.78) * uProjScaleY / w) * (uViewportH * 0.5);\\n' +
        '  gl_PointSize = clamp(cssDiam * uDpr, 11.0 * uDpr, uMaxPt);\\n' +
        '}',
        'precision mediump float;\\n' +
        'varying vec3 vColor;\\n' +
        'varying vec3 vLightDir;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vSeed;\\n' +
        'varying float vSelected;\\n' +
        'uniform float uTime;\\n' +
        'float hash31(vec3 p) {\\n' +
        '  p = fract(p * 0.1031);\\n' +
        '  p += dot(p, p.yzx + 33.33);\\n' +
        '  return fract((p.x + p.y) * p.z);\\n' +
        '}\\n' +
        'float noise3(vec3 p) {\\n' +
        '  vec3 i = floor(p);\\n' +
        '  vec3 f = fract(p);\\n' +
        '  f = f * f * (3.0 - 2.0 * f);\\n' +
        '  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));\\n' +
        '  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));\\n' +
        '  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));\\n' +
        '  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));\\n' +
        '  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));\\n' +
        '  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));\\n' +
        '  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));\\n' +
        '  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));\\n' +
        '  float nx00 = mix(n000, n100, f.x);\\n' +
        '  float nx10 = mix(n010, n110, f.x);\\n' +
        '  float nx01 = mix(n001, n101, f.x);\\n' +
        '  float nx11 = mix(n011, n111, f.x);\\n' +
        '  float nxy0 = mix(nx00, nx10, f.y);\\n' +
        '  float nxy1 = mix(nx01, nx11, f.y);\\n' +
        '  return mix(nxy0, nxy1, f.z);\\n' +
        '}\\n' +
        'float fbm(vec3 p) {\\n' +
        '  float v = 0.0;\\n' +
        '  float a = 0.5;\\n' +
        '  for (int i = 0; i < 3; i++) {\\n' +
        '    v += a * noise3(p);\\n' +
        '    p = p * 2.05 + vec3(1.7, 9.2, 4.3);\\n' +
        '    a *= 0.5;\\n' +
        '  }\\n' +
        '  return v;\\n' +
        '}\\n' +
        'void main() {\\n' +
        '  vec2 p = gl_PointCoord * 2.0 - 1.0;\\n' +
        '  float r = length(p);\\n' +
        '  if (r > 1.0) discard;\\n' +
        '  float diskR = 0.78;\\n' +
        '  if (r > diskR) {\\n' +
        '    float atmo = exp(-(r - diskR) * 14.0) * (0.28 + 0.35 * vSelected);\\n' +
        '    gl_FragColor = vec4(mix(vColor, vec3(1.0, 0.96, 0.88), 0.35), atmo * vAlpha);\\n' +
        '    return;\\n' +
        '  }\\n' +
        '  vec2 sp = p / diskR;\\n' +
        '  float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));\\n' +
        '  vec3 n = vec3(sp.x, -sp.y, z);\\n' +
        '  float spin = uTime * 0.25 + vSeed * 6.2831;\\n' +
        '  float cs = cos(spin);\\n' +
        '  float sn = sin(spin);\\n' +
        '  vec3 rotN = vec3(n.x * cs - n.z * sn, n.y, n.x * sn + n.z * cs);\\n' +
        '  float n1 = fbm(rotN * 2.6 + vec3(vSeed * 11.0));\\n' +
        '  float bands = sin(rotN.y * 9.0 + n1 * 3.2) * 0.5 + 0.5;\\n' +
        '  float tex = mix(n1, bands, 0.45);\\n' +
        '  vec3 darkTone = vColor * 0.38;\\n' +
        '  vec3 brightTone = mix(vColor, vec3(0.98, 0.96, 0.92), 0.38);\\n' +
        '  vec3 albedo = mix(darkTone, brightTone, smoothstep(0.22, 0.82, tex));\\n' +
        '  vec3 L = normalize(vLightDir);\\n' +
        '  float diff = smoothstep(-0.18, 0.85, dot(n, L));\\n' +
        '  float lit = 0.14 + 0.86 * diff;\\n' +
        '  float fresnel = pow(1.0 - z, 3.2);\\n' +
        '  vec3 rimCol = mix(vColor, vec3(1.0, 0.97, 0.9), 0.45);\\n' +
        '  vec3 finalCol = albedo * lit + rimCol * fresnel * (0.38 + 0.35 * diff + 0.3 * vSelected);\\n' +
        '  float edge = 1.0 - smoothstep(diskR - 0.04, diskR, r);\\n' +
        '  gl_FragColor = vec4(finalCol, mix(0.35, 1.0, edge) * vAlpha);\\n' +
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

      var fgStarLoc = {
        aPos: gl.getAttribLocation(fgStarProg, 'aPos'),
        aColor: gl.getAttribLocation(fgStarProg, 'aColor'),
        aSize: gl.getAttribLocation(fgStarProg, 'aSize'),
        aAlpha: gl.getAttribLocation(fgStarProg, 'aAlpha'),
        aPhase: gl.getAttribLocation(fgStarProg, 'aPhase'),
        uMvp: gl.getUniformLocation(fgStarProg, 'uMvp'),
        uProjScaleY: gl.getUniformLocation(fgStarProg, 'uProjScaleY'),
        uViewportH: gl.getUniformLocation(fgStarProg, 'uViewportH'),
        uDpr: gl.getUniformLocation(fgStarProg, 'uDpr'),
        uMaxPt: gl.getUniformLocation(fgStarProg, 'uMaxPt'),
        uSceneAlpha: gl.getUniformLocation(fgStarProg, 'uSceneAlpha'),
        uTime: gl.getUniformLocation(fgStarProg, 'uTime')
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
        aSeed: gl.getAttribLocation(planetProg, 'aSeed'),
        aSelected: gl.getAttribLocation(planetProg, 'aSelected'),
        uMvp: gl.getUniformLocation(planetProg, 'uMvp'),
        uView: gl.getUniformLocation(planetProg, 'uView'),
        uProjScaleY: gl.getUniformLocation(planetProg, 'uProjScaleY'),
        uViewportH: gl.getUniformLocation(planetProg, 'uViewportH'),
        uDpr: gl.getUniformLocation(planetProg, 'uDpr'),
        uMaxPt: gl.getUniformLocation(planetProg, 'uMaxPt'),
        uSceneAlpha: gl.getUniformLocation(planetProg, 'uSceneAlpha'),
        uTime: gl.getUniformLocation(planetProg, 'uTime')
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

      function syncCameraMatrices() {
        var cp = Math.cos(cam.pitch);
        var sp = Math.sin(cam.pitch);
        var cy = Math.cos(cam.yaw);
        var sy = Math.sin(cam.yaw);
        var eyeX = cam.tx + cam.dist * cp * sy;
        var eyeY = cam.ty + cam.dist * sp;
        var eyeZ = cam.tz + cam.dist * cp * cy;
        var fovRad = (46 * Math.PI) / 180;
        var aspect = width / Math.max(1, height);
        return buildCameraMatrices(
          eyeX, eyeY, eyeZ,
          cam.tx, cam.ty, cam.tz,
          fovRad, aspect, 10, 4000
        );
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
        starData[sBase + 3] = 2.4 + rand() * 3.2;
        starData[sBase + 4] = 0.25 + rand() * 0.55;
      }
      var starBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
      gl.bufferData(gl.ARRAY_BUFFER, starData, gl.STATIC_DRAW);

      // ── Static Stage 0 Dotted Fibonacci Globe (850) + Inner Swirl (140) ─
      var GLOBE_DOTS = 850;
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
      var fgStarBuf = gl.createBuffer();
      var lineArray = new Float32Array(0);
      var planetArray = new Float32Array(0);
      var fgStarArray = new Float32Array(0);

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

      var activeAnchor = null; // Center sun (Stage 3+ only) or Core globe (Stage 0)
      var levelBodies = [];    // Interactive bodies on the active level
      var levelRings = [];     // Concentric tracks (Stage 3+ only)
      var selectedEntryId = null;

      var driftTime = 0;
      var totalTime = 0;
      var driftFactor = 1;
      var globeAngle = 0;
      var spinTime = 0;

      var baseFitDist = 300;
      var MIN_DIST = 60;
      var MAX_DIST = 1600;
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

      function getPortraitFactor() {
        return Math.max(1.0, (height / Math.max(width, 1)) * 0.62);
      }

      function updateZoomBounds() {
        MIN_DIST = Math.max(40, baseFitDist * 0.28);
        MAX_DIST = Math.max(1200, baseFitDist * 2.15);
      }

      function tiltedCirclePoint(radius, angle, tiltX, tiltZ) {
        var x0 = Math.cos(angle) * radius;
        var z0 = Math.sin(angle) * radius;
        var y1 = -z0 * Math.sin(tiltX);
        var z1 = z0 * Math.cos(tiltX);
        var x2 = x0 * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
        var y2 = x0 * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
        return [x2, y2, z1];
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
          return 8.4 + ((clamp(node.rating, 1, 10) - 1) / 9) * 4.4;
        }
        return 10.2;
      }

      function buildStage1GalaxyParticles() {
        var STARS_PER_GALAXY = 200;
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
          var scaleBoost = 0.90 + Math.min(galBody.data.descendantCount || 0, 16) * 0.015;

          for (var p = 0; p < STARS_PER_GALAXY; p++) {
            var isCore = p < 35;
            var lx, ly, lz, pSize, pAlpha, cr, cg, cb;

            if (isCore) {
              var crRad = Math.pow(gRand(), 1.8) * 5.2 * scaleBoost;
              var cAng = gRand() * Math.PI * 2;
              lx = Math.cos(cAng) * crRad;
              lz = Math.sin(cAng) * crRad;
              ly = (gRand() - 0.5) * 2.2;
              cr = lerp(rgb[0], coreTint[0], 0.72);
              cg = lerp(rgb[1], coreTint[1], 0.72);
              cb = lerp(rgb[2], coreTint[2], 0.72);
              pSize = 2.7 + (1 - crRad / 6.0) * 2.7;
              pAlpha = 0.85;
            } else {
              var armIdx = p % 2;
              var tArm = (p - 35) / (STARS_PER_GALAXY - 35);
              var armR = (3.0 * Math.exp(2.06 * tArm)) * scaleBoost;
              var armTheta = armIdx * Math.PI + tArm * 3.35 + (gRand() - 0.5) * (0.30 + tArm * 0.34);
              var scatter = (gRand() - 0.5) * (2.2 + tArm * 4.0);
              lx = Math.cos(armTheta) * armR + Math.cos(armTheta + 1.57) * scatter;
              lz = Math.sin(armTheta) * armR + Math.sin(armTheta + 1.57) * scatter;
              ly = (gRand() - 0.5) * (1.8 + (1 - tArm) * 1.8);
              cr = lerp(rgb[0], coreTint[0], (1 - tArm) * 0.16);
              cg = lerp(rgb[1], coreTint[1], (1 - tArm) * 0.16);
              cb = lerp(rgb[2], coreTint[2], (1 - tArm) * 0.16);
              pSize = 1.9 + (1 - tArm) * 1.6;
              pAlpha = 0.55 + (1 - tArm) * 0.25;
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

      function computeSpacedPortraitPositions(items, maxX, maxY, maxZ, minDist) {
        var count = items.length;
        var pts = [];
        for (var i = 0; i < count; i++) {
          var s1 = hashIdToSeed(items[i].id);
          var s2 = hashIdToSeed(items[i].id + '_y');
          var colSign = i % 2 === 0 ? -1 : 1;
          var ty = count === 1 ? 0 : -1 + (2 * i) / (count - 1);
          pts.push({
            x: count === 1 ? 0 : clamp(colSign * (maxX * 0.36 + s1 * maxX * 0.56), -maxX, maxX),
            y: clamp(ty * (maxY * 0.86) + (s2 - 0.5) * 18, -maxY, maxY),
            z: clamp(Math.sin(i * 2.15 + s1 * 3.14) * (maxZ * 0.82), -maxZ, maxZ)
          });
        }
        for (var pass = 0; pass < 45; pass++) {
          for (var a = 0; a < count; a++) {
            for (var b = a + 1; b < count; b++) {
              var dx = pts[b].x - pts[a].x;
              var dy = pts[b].y - pts[a].y;
              var dz = pts[b].z - pts[a].z;
              var d3 = Math.sqrt(dx * dx + dy * dy + dz * dz);
              if (d3 < minDist) {
                var push = (minDist - d3) * 0.55;
                var nx = d3 > 0.001 ? dx / d3 : (a % 2 === 0 ? 1 : -1);
                var ny = d3 > 0.001 ? dy / d3 : 0.45;
                var nz = d3 > 0.001 ? dz / d3 : 0.35;
                pts[a].x = clamp(pts[a].x - nx * push, -maxX, maxX);
                pts[a].y = clamp(pts[a].y - ny * push, -maxY, maxY);
                pts[a].z = clamp(pts[a].z - nz * push, -maxZ, maxZ);
                pts[b].x = clamp(pts[b].x + nx * push, -maxX, maxX);
                pts[b].y = clamp(pts[b].y + ny * push, -maxY, maxY);
                pts[b].z = clamp(pts[b].z + nz * push, -maxZ, maxZ);
              }
            }
          }
        }
        return pts;
      }

      function computeStageDefaultDist() {
        var portraitFactor = getPortraitFactor();
        if (activeStage === 'core') {
          return 225 * portraitFactor;
        }
        if (activeStage === 'galaxies') {
          return 500 * portraitFactor;
        }
        if (activeStage === 'system') {
          return 460 * portraitFactor;
        }
        var cCount = levelBodies.length;
        var maxRing = cCount > 0 ? 56 + (cCount - 1) * 32 : 80;
        var span = maxRing + 34;
        var raw = Math.max(250, span / 0.255);
        return raw * portraitFactor;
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
          baseFitDist = 225 * getPortraitFactor();
          updateZoomBounds();
          if (notifyRN) {
            postToRN({ type: 'LEVEL_CHANGED', stage: 'core', activeParentId: null });
          }
          return;
        }

        if (activeStage === 'core') {
          // Stage 0 ("Me" Core): ONLY the rotating Fibonacci dotted sphere, NO rings
          activeAnchor = {
            data: rootNode,
            wx: 0,
            wy: 0,
            wz: 0,
            radius: GLOBE_RADIUS,
            rgb: PALETTE.coreWhite,
            focusAlpha: 1
          };
        } else if (activeStage === 'galaxies') {
          // Stage 1 (Top-Level Galaxies): bright 200-particle spiral galaxies in portrait box
          var galaxies = childrenByParent[rootNode.id] || [];
          var gCount = galaxies.length;
          var gPts = computeSpacedPortraitPositions(galaxies, 78, 125, 60, 62);

          for (var gIdx = 0; gIdx < gCount; gIdx++) {
            var gal = galaxies[gIdx];
            var gPos = gPts[gIdx];

            levelBodies.push({
              data: gal,
              wx: gPos.x,
              wy: gPos.y,
              wz: gPos.z,
              radius: 22,
              hitRadius: 42,
              rgb: resolveRefinedRgb(gal, gIdx),
              focusAlpha: 1,
              isStar: false,
              starSize: 0,
              orbitR: 0,
              baseAngle: 0,
              driftSpeed: 0,
              tiltX: 0,
              tiltZ: 0,
              localTiltX: 0.44 + Math.sin(gIdx * 1.7) * 0.34,
              localTiltZ: Math.cos(gIdx * 2.1) * 0.38,
              seedVal: hashIdToSeed(gal.id)
            });
          }

          buildStage1GalaxyParticles();
        } else if (activeStage === 'system') {
          // Stage 2 (Inside a Galaxy): 3D Star Cluster ONLY (NO orbit rings, NO center sun)
          var clusterItems = childrenByParent[activeParentId] || [];
          var sCount = clusterItems.length;
          var sPts = computeSpacedPortraitPositions(clusterItems, 75, 115, 65, 55);

          for (var sIdx = 0; sIdx < sCount; sIdx++) {
            var starNode = clusterItems[sIdx];
            var sPos = sPts[sIdx];
            var massBoost = Math.min(starNode.descendantCount || 0, 12);
            var sSeed = hashIdToSeed(starNode.id);

            levelBodies.push({
              data: starNode,
              wx: sPos.x,
              wy: sPos.y,
              wz: sPos.z,
              radius: 12 + massBoost * 0.55,
              hitRadius: 38,
              rgb: resolveRefinedRgb(starNode, sIdx),
              focusAlpha: 1,
              isStar: true,
              starSize: 28 + massBoost * 1.65,
              orbitR: 0,
              baseAngle: 0,
              driftSpeed: 0,
              tiltX: 0,
              tiltZ: 0,
              seedVal: sSeed
            });
          }
        } else {
          // Stage 3+ ('cluster' — Inside a Solar System): radiant central star + orbiting procedural planets
          var parentNode = nodesById[activeParentId];
          if (parentNode) {
            activeAnchor = {
              data: parentNode,
              wx: 0,
              wy: 0,
              wz: 0,
              radius: 20,
              starSize: 48,
              rgb: [0.988, 0.906, 0.725],
              focusAlpha: 1,
              seedVal: hashIdToSeed(parentNode.id)
            };
          }

          var children = childrenByParent[activeParentId] || [];
          var cCount = children.length;

          for (var cIdx = 0; cIdx < cCount; cIdx++) {
            var child = children[cIdx];
            var cRingR = 56 + cIdx * 32;
            var cTiltX = Math.sin(cIdx * 1.6 + 0.5) * 0.16;
            var cTiltZ = Math.cos(cIdx * 2.0 + 0.3) * 0.14;
            var cStartAngle = -Math.PI * 0.5 + (cIdx * Math.PI * 2) / Math.max(1, cCount);
            var isFolder = child.nodeType === 'folder';
            var cRgb = resolveRefinedRgb(child, cIdx);
            var subMass = Math.min(child.descendantCount || 0, 12);
            var cRadius = isFolder ? 11 : computeEntryRadius(child);

            levelRings.push({
              cx: 0, cy: 0, cz: 0,
              r: cRingR,
              tiltX: cTiltX,
              tiltZ: cTiltZ,
              rgb: cRgb,
              baseAlpha: 0.14,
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
              isStar: isFolder,
              starSize: isFolder ? (24 + subMass * 1.15) : 0,
              orbitR: cRingR,
              baseAngle: cStartAngle,
              driftSpeed: 0.036 / (1 + cIdx * 0.14),
              tiltX: cTiltX,
              tiltZ: cTiltZ,
              seedVal: hashIdToSeed(child.id)
            });
          }
        }

        baseFitDist = computeStageDefaultDist();
        updateZoomBounds();
        updateActiveBodyPositions();
        syncCameraMatrices();

        if (notifyRN) {
          postToRN({
            type: 'LEVEL_CHANGED',
            stage: activeStage,
            activeParentId: activeParentId
          });
        }
      }

      function updateActiveBodyPositions() {
        if (activeStage === 'core' || activeStage === 'galaxies' || activeStage === 'system') return;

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

      var zoomCooldownUntil = 0;

      function markZoomCooldown() {
        zoomCooldownUntil = performance.now() + 750;
      }

      function startDiveTransition(targetParentId, focusX, focusY, focusZ) {
        if (transition.mode !== 'idle') return;
        selectedEntryId = null;
        markZoomCooldown();
        transition.mode = 'outro';
        transition.elapsed = 0;
        transition.duration = 0.20;
        transition.direction = 'in';
        transition.targetParentId = targetParentId;

        cam.goalTx = focusX;
        cam.goalTy = focusY;
        cam.goalTz = focusZ;
        cam.goalDist = Math.max(36, cam.dist * 0.28);
        cam.velYaw = 0;
        cam.velPitch = 0;
      }

      function startWarpOutTransition(targetParentId) {
        if (transition.mode !== 'idle') return;
        selectedEntryId = null;
        markZoomCooldown();
        transition.mode = 'outro';
        transition.elapsed = 0;
        transition.duration = 0.20;
        transition.direction = 'out';
        transition.targetParentId = targetParentId;

        cam.goalTx = 0;
        cam.goalTy = 0;
        cam.goalTz = 0;
        cam.goalDist = clamp(cam.dist * 1.65, MIN_DIST, MAX_DIST);
        cam.velYaw = 0;
        cam.velPitch = 0;
      }

      function findFolderNearestScreenCenter(allowFallback) {
        var cx = width * 0.5;
        var cy = height * 0.5;
        var bestWithin160 = null;
        var best160Dist = 160;
        var bestAny = null;
        var bestAnyDist = Infinity;

        for (var i = 0; i < levelBodies.length; i++) {
          var b = levelBodies[i];
          if (!b.data || b.data.nodeType !== 'folder') continue;
          var proj = projectWorldPoint(b.wx, b.wy, b.wz);
          if (!proj) {
            if (allowFallback && !bestAny) bestAny = b;
            continue;
          }
          var dCenter = Math.hypot(cx - proj.sx, cy - proj.sy);
          if (dCenter <= best160Dist) {
            best160Dist = dCenter;
            bestWithin160 = b;
          }
          if (dCenter < bestAnyDist) {
            bestAnyDist = dCenter;
            bestAny = b;
          }
        }
        return bestWithin160 || (allowFallback ? bestAny : null);
      }

      function checkZoomThresholds() {
        if (transition.mode !== 'idle') return;
        if (performance.now() < zoomCooldownUntil) return;

        var diveThreshold = baseFitDist * 0.56;
        var exitThreshold = baseFitDist * 1.48;

        // Auto-Exit on pinch-out or '-' button when deeper than Stage 0
        if (activeStage !== 'core' && cam.dist > exitThreshold) {
          var curParent = activeParentId ? nodesById[activeParentId] : null;
          var upParentId =
            activeStage === 'galaxies'
              ? null
              : (curParent && curParent.parentId ? curParent.parentId : (rootNode ? rootNode.id : null));
          if (selectedEntryId) {
            clearSelection(true);
          }
          startWarpOutTransition(upParentId);
          return;
        }

        // Auto-Dive on pinch-in or '+' button (strictly into Me or folder nodes)
        if (!selectedEntryId && cam.dist < diveThreshold) {
          if (activeStage === 'core') {
            if (rootNode) {
              startDiveTransition(rootNode.id, 0, 0, 0);
            }
            return;
          }

          var allowFallback = activeStage === 'galaxies' || activeStage === 'system';
          var targetFolder = findFolderNearestScreenCenter(allowFallback);
          if (targetFolder) {
            startDiveTransition(
              targetFolder.data.id,
              targetFolder.wx,
              targetFolder.wy,
              targetFolder.wz
            );
          }
        }
      }

      var hasInitialData = false;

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
        if (!hasInitialData && rawNodesList.length > 0 && activeStage === 'core') {
          hasInitialData = true;
          cam.dist = baseFitDist;
          cam.goalDist = baseFitDist;
          syncCameraMatrices();
        } else if (Math.abs(cam.goalDist - prevFit) < 2 || cam.dist === prevFit) {
          cam.dist = baseFitDist;
          cam.goalDist = baseFitDist;
          syncCameraMatrices();
        }
      }

      function focusEntry(entryBody) {
        selectedEntryId = entryBody.data.id;
        cam.goalTx = entryBody.wx;
        cam.goalTy = entryBody.wy;
        cam.goalTz = entryBody.wz;
        cam.goalDist = clamp(Math.min(cam.goalDist, baseFitDist * 0.68), MIN_DIST, MAX_DIST);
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
        maxOffset: 0,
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

      function isStage0CoreHit(sx, sy) {
        syncCameraMatrices();
        var pCore = projectWorldPoint(0, 0, 0);
        if (!pCore) return false;
        var fovRad = (46 * Math.PI) / 180;
        var projScaleY = 1.0 / Math.tan(fovRad * 0.5);
        var meScreenRadius = (GLOBE_RADIUS * projScaleY / Math.max(1, pCore.w)) * (height * 0.5);
        var hitRadius = Math.max(meScreenRadius * 1.25, 95);
        if (Math.hypot(sx - pCore.sx, sy - pCore.sy) <= hitRadius) {
          return true;
        }
        // Cover the "Me" label directly beneath the globe as well
        var labelCenterY = pCore.sy + meScreenRadius + 15;
        return Math.abs(sx - pCore.sx) <= 56 && Math.abs(sy - labelCenterY) <= 24;
      }

      function handleTapAt(sx, sy) {
        if (transition.mode !== 'idle') return;

        // Stage 0: tapping "Me" dives straight into Stage 1 (Galaxies)
        if (activeStage === 'core') {
          var targetRootId =
            (activeAnchor && activeAnchor.data && activeAnchor.data.id) ||
            (rootNode && rootNode.id) ||
            null;
          if (targetRootId && isStage0CoreHit(sx, sy)) {
            startDiveTransition(targetRootId, 0, 0, 0);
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
          var pos = getTouchCanvasPos(e.touches[0]);
          gesture.mode = 'orbit';
          gesture.startX = pos.x;
          gesture.startY = pos.y;
          gesture.lastX = pos.x;
          gesture.lastY = pos.y;
          gesture.startTime = performance.now();
          gesture.movedDist = 0;
          gesture.maxOffset = 0;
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
          var pos = getTouchCanvasPos(e.touches[0]);
          var dx = pos.x - gesture.lastX;
          var dy = pos.y - gesture.lastY;
          gesture.lastX = pos.x;
          gesture.lastY = pos.y;
          gesture.movedDist += Math.hypot(dx, dy);
          gesture.maxOffset = Math.max(
            gesture.maxOffset,
            Math.hypot(pos.x - gesture.startX, pos.y - gesture.startY)
          );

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
          var pinchDelta = nd - gesture.pinchDist;
          var ratio = gesture.pinchDist / nd;
          gesture.pinchDist = nd;

          if (transition.mode !== 'idle') {
            return;
          }

          var nextDist = clamp(cam.goalDist * ratio, MIN_DIST, MAX_DIST);
          cam.goalDist = nextDist;
          cam.dist = nextDist;

          // Pinch-focal steering toward nearest folder under pinch midpoint
          if (pinchDelta > 0 && (activeStage === 'galaxies' || activeStage === 'system')) {
            var mid0 = getTouchCanvasPos(e.touches[0]);
            var mid1 = getTouchCanvasPos(e.touches[1]);
            var midX = (mid0.x + mid1.x) * 0.5;
            var midY = (mid0.y + mid1.y) * 0.5;
            var steerTarget = null;
            var bestMidDist = 140;
            for (var bi = 0; bi < levelBodies.length; bi++) {
              var body = levelBodies[bi];
              if (!body.data || body.data.nodeType !== 'folder') continue;
              var bProj = projectWorldPoint(body.wx, body.wy, body.wz);
              if (!bProj) continue;
              var midD = Math.hypot(midX - bProj.sx, midY - bProj.sy);
              if (midD <= bestMidDist) {
                bestMidDist = midD;
                steerTarget = body;
              }
            }
            if (steerTarget) {
              cam.goalTx = lerp(cam.goalTx, steerTarget.wx, 0.08);
              cam.goalTy = lerp(cam.goalTy, steerTarget.wy, 0.08);
              cam.goalTz = lerp(cam.goalTz, steerTarget.wz, 0.08);
            }
          }
        }
      }, { passive: false });

      canvas.addEventListener('touchend', function (e) {
        e.preventDefault();
        if (e.touches.length === 1) {
          var remPos = getTouchCanvasPos(e.touches[0]);
          gesture.mode = 'orbit';
          gesture.lastX = remPos.x;
          gesture.lastY = remPos.y;
          gesture.hadMulti = true;
          cam.velYaw = 0;
          cam.velPitch = 0;
          return;
        }

        if (e.touches.length === 0) {
          isTouching = false;
          var elapsed = performance.now() - gesture.startTime;
          var isCoreStage = activeStage === 'core';
          var tapMove = isCoreStage ? gesture.maxOffset : gesture.movedDist;
          var maxTapMove = isCoreStage ? 14 : 10;
          var maxTapMs = isCoreStage ? 400 : 320;

          if (!gesture.hadMulti && tapMove < maxTapMove && elapsed < maxTapMs) {
            var now = performance.now();
            var tx = gesture.startX;
            var ty = gesture.startY;
            var dTapDist = Math.hypot(tx - lastTapX, ty - lastTapY);

            if (isCoreStage && isStage0CoreHit(tx, ty)) {
              if (pendingTapTimer) {
                clearTimeout(pendingTapTimer);
                pendingTapTimer = null;
              }
              lastTapTime = 0;
              handleTapAt(tx, ty);
            } else if (now - lastTapTime < 215 && dTapDist < 32) {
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
          if (transition.mode === 'idle') {
            cam.goalDist = clamp(cam.goalDist / 1.32, MIN_DIST, MAX_DIST);
          }
        } else if (msg.type === 'ZOOM_OUT') {
          if (transition.mode === 'idle') {
            cam.goalDist = clamp(cam.goalDist * 1.32, MIN_DIST, MAX_DIST);
          }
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
            markZoomCooldown();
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
                ? clamp(baseFitDist * 1.35, MIN_DIST, MAX_DIST)
                : clamp(baseFitDist * 0.68, MIN_DIST, MAX_DIST);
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
            markZoomCooldown();
          }
        }

        // 2. Smooth orbital drift (pauses cleanly when touching or inspecting an Entry)
        var targetDrift = (isTouching || selectedEntryId !== null) ? 0 : 1;
        driftFactor = lerp(driftFactor, targetDrift, 1 - Math.exp(-6 * dt));
        driftTime += dt * driftFactor;
        totalTime += dt;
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

        var projScaleY = syncCameraMatrices();

        checkZoomThresholds();

        gl.clearColor(0.016, 0.020, 0.039, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);

        var sceneAlpha = transition.sceneAlpha;

        // ── Draw Call 1: Deep 3D Starfield (Additive Exact Star Shader) ─
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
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

        // ── Draw Call 2: Stage 0 Dotted Fibonacci Globe ("Me", Zero Rings) ─
        if (activeStage === 'core') {
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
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

        // ── Draw Call 3: Stage 1 Batched Spiral Particle Galaxies (Additive) ─
        if (activeStage === 'galaxies' && galaxyPointCount > 0) {
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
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

        // ── Draw Call 4: Crisp Orbital Tracks (Stage 3+ Only) ─────
        if (activeStage === 'cluster' && levelRings.length > 0) {
          var totalRingSegs = 0;
          for (var lr = 0; lr < levelRings.length; lr++) {
            totalRingSegs += levelRings[lr].segs;
          }
          if (totalRingSegs > 0) {
            var neededFloats = totalRingSegs * 2 * 7;
            if (lineArray.length < neededFloats) {
              lineArray = new Float32Array(Math.max(neededFloats, 2048));
            }
            var lOff = 0;

            for (var rIdx = 0; rIdx < levelRings.length; rIdx++) {
              var ring = levelRings[rIdx];
              var rAlpha = selectedEntryId
                ? (ring.ownerId === selectedEntryId ? 0.42 : 0.05)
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

            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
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
            gl.drawArrays(gl.LINES, 0, totalRingSegs * 2);
            gl.disableVertexAttribArray(lineLoc.aPos);
            gl.disableVertexAttribArray(lineLoc.aColor);
            gl.disableVertexAttribArray(lineLoc.aAlpha);
          }
        }

        // ── Draw Call 5: Cluster Stars, Central Sun & Procedural Planets ─
        var planetQueue = [];
        var fgStarQueue = [];
        var labelTargets = [];
        var anchorW = Infinity;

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
        } else if (activeStage === 'system') {
          // Stage 2 Star Cluster ONLY (no central sun, no rings)
          for (var si = 0; si < levelBodies.length; si++) {
            var sb = levelBodies[si];
            var stTargetA = !selectedEntryId || selectedEntryId === sb.data.id ? 1.0 : 0.25;
            sb.focusAlpha = lerp(sb.focusAlpha, stTargetA, 1 - Math.exp(-10 * dt));
            var sProj = projectWorldPoint(sb.wx, sb.wy, sb.wz);
            if (!sProj) continue;
            labelTargets.push({ body: sb, proj: sProj });
            fgStarQueue.push({
              wx: sb.wx,
              wy: sb.wy,
              wz: sb.wz,
              rgb: sb.rgb,
              size: sb.starSize,
              alpha: sb.focusAlpha,
              phase: sb.seedVal,
              w: sProj.w
            });
          }
        } else {
          // Stage 3+ ('cluster'): Radiant Central Star + Orbiting Procedural 3D Planets
          if (activeAnchor) {
            var aProj = projectWorldPoint(0, 0, 0);
            if (aProj) {
              anchorW = aProj.w;
              fgStarQueue.push({
                wx: 0,
                wy: 0,
                wz: 0,
                rgb: activeAnchor.rgb,
                size: activeAnchor.starSize,
                alpha: selectedEntryId ? 0.55 : 1.0,
                phase: activeAnchor.seedVal || 0.25,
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

            if (cb.isStar) {
              fgStarQueue.push({
                wx: cb.wx,
                wy: cb.wy,
                wz: cb.wz,
                rgb: cb.rgb,
                size: cb.starSize,
                alpha: cb.focusAlpha,
                phase: cb.seedVal,
                w: cProj.w
              });
            } else {
              planetQueue.push({
                wx: cb.wx,
                wy: cb.wy,
                wz: cb.wz,
                rgb: cb.rgb,
                radius: cb.radius,
                alpha: cb.focusAlpha,
                seed: cb.seedVal,
                selected: selectedEntryId === cb.data.id ? 1.0 : 0.0,
                w: cProj.w
              });
            }
          }
        }

        function drawFgStars() {
          if (fgStarQueue.length === 0) return;
          // Stride: aPos(3) + aColor(3) + aSize(1) + aAlpha(1) + aPhase(1) = 9 floats
          var fFloats = fgStarQueue.length * 9;
          if (fgStarArray.length < fFloats) {
            fgStarArray = new Float32Array(Math.max(fFloats, 256));
          }
          var fOff = 0;
          for (var fs = 0; fs < fgStarQueue.length; fs++) {
            var st = fgStarQueue[fs];
            fgStarArray[fOff++] = st.wx;
            fgStarArray[fOff++] = st.wy;
            fgStarArray[fOff++] = st.wz;
            fgStarArray[fOff++] = st.rgb[0];
            fgStarArray[fOff++] = st.rgb[1];
            fgStarArray[fOff++] = st.rgb[2];
            fgStarArray[fOff++] = st.size;
            fgStarArray[fOff++] = st.alpha;
            fgStarArray[fOff++] = st.phase;
          }

          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          gl.useProgram(fgStarProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, fgStarBuf);
          gl.bufferData(gl.ARRAY_BUFFER, fgStarArray.subarray(0, fOff), gl.DYNAMIC_DRAW);
          gl.enableVertexAttribArray(fgStarLoc.aPos);
          gl.enableVertexAttribArray(fgStarLoc.aColor);
          gl.enableVertexAttribArray(fgStarLoc.aSize);
          gl.enableVertexAttribArray(fgStarLoc.aAlpha);
          gl.enableVertexAttribArray(fgStarLoc.aPhase);
          gl.vertexAttribPointer(fgStarLoc.aPos, 3, gl.FLOAT, false, 36, 0);
          gl.vertexAttribPointer(fgStarLoc.aColor, 3, gl.FLOAT, false, 36, 12);
          gl.vertexAttribPointer(fgStarLoc.aSize, 1, gl.FLOAT, false, 36, 24);
          gl.vertexAttribPointer(fgStarLoc.aAlpha, 1, gl.FLOAT, false, 36, 28);
          gl.vertexAttribPointer(fgStarLoc.aPhase, 1, gl.FLOAT, false, 36, 32);
          gl.uniformMatrix4fv(fgStarLoc.uMvp, false, matMvp);
          gl.uniform1f(fgStarLoc.uProjScaleY, projScaleY);
          gl.uniform1f(fgStarLoc.uViewportH, height);
          gl.uniform1f(fgStarLoc.uDpr, dpr);
          gl.uniform1f(fgStarLoc.uMaxPt, maxPointSize);
          gl.uniform1f(fgStarLoc.uSceneAlpha, sceneAlpha);
          gl.uniform1f(fgStarLoc.uTime, totalTime);
          gl.drawArrays(gl.POINTS, 0, fgStarQueue.length);
          gl.disableVertexAttribArray(fgStarLoc.aPos);
          gl.disableVertexAttribArray(fgStarLoc.aColor);
          gl.disableVertexAttribArray(fgStarLoc.aSize);
          gl.disableVertexAttribArray(fgStarLoc.aAlpha);
          gl.disableVertexAttribArray(fgStarLoc.aPhase);
        }

        if (planetQueue.length > 0) {
          planetQueue.sort(function (a, b) {
            return b.w - a.w;
          });

          // Stride: aPos(3) + aColor(3) + aRadius(1) + aAlpha(1) + aSeed(1) + aSelected(1) = 10 floats
          var pFloats = planetQueue.length * 10;
          if (planetArray.length < pFloats) {
            planetArray = new Float32Array(Math.max(pFloats, 512));
          }
          var pOff = 0;
          var behindSunCount = 0;
          for (var rq = 0; rq < planetQueue.length; rq++) {
            var item = planetQueue[rq];
            if (item.w > anchorW) behindSunCount++;
            planetArray[pOff++] = item.wx;
            planetArray[pOff++] = item.wy;
            planetArray[pOff++] = item.wz;
            planetArray[pOff++] = item.rgb[0];
            planetArray[pOff++] = item.rgb[1];
            planetArray[pOff++] = item.rgb[2];
            planetArray[pOff++] = item.radius;
            planetArray[pOff++] = item.alpha;
            planetArray[pOff++] = item.seed;
            planetArray[pOff++] = item.selected;
          }

          function bindAndDrawPlanets(startIdx, countIdx) {
            if (countIdx <= 0) return;
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.useProgram(planetProg);
            gl.bindBuffer(gl.ARRAY_BUFFER, planetBuf);
            gl.enableVertexAttribArray(planetLoc.aPos);
            gl.enableVertexAttribArray(planetLoc.aColor);
            gl.enableVertexAttribArray(planetLoc.aRadius);
            gl.enableVertexAttribArray(planetLoc.aAlpha);
            gl.enableVertexAttribArray(planetLoc.aSeed);
            gl.enableVertexAttribArray(planetLoc.aSelected);
            gl.vertexAttribPointer(planetLoc.aPos, 3, gl.FLOAT, false, 40, 0);
            gl.vertexAttribPointer(planetLoc.aColor, 3, gl.FLOAT, false, 40, 12);
            gl.vertexAttribPointer(planetLoc.aRadius, 1, gl.FLOAT, false, 40, 24);
            gl.vertexAttribPointer(planetLoc.aAlpha, 1, gl.FLOAT, false, 40, 28);
            gl.vertexAttribPointer(planetLoc.aSeed, 1, gl.FLOAT, false, 40, 32);
            gl.vertexAttribPointer(planetLoc.aSelected, 1, gl.FLOAT, false, 40, 36);
            gl.uniformMatrix4fv(planetLoc.uMvp, false, matMvp);
            gl.uniformMatrix4fv(planetLoc.uView, false, matView);
            gl.uniform1f(planetLoc.uProjScaleY, projScaleY);
            gl.uniform1f(planetLoc.uViewportH, height);
            gl.uniform1f(planetLoc.uDpr, dpr);
            gl.uniform1f(planetLoc.uMaxPt, maxPointSize);
            gl.uniform1f(planetLoc.uSceneAlpha, sceneAlpha);
            gl.uniform1f(planetLoc.uTime, totalTime);
            gl.drawArrays(gl.POINTS, startIdx, countIdx);
            gl.disableVertexAttribArray(planetLoc.aPos);
            gl.disableVertexAttribArray(planetLoc.aColor);
            gl.disableVertexAttribArray(planetLoc.aRadius);
            gl.disableVertexAttribArray(planetLoc.aAlpha);
            gl.disableVertexAttribArray(planetLoc.aSeed);
            gl.disableVertexAttribArray(planetLoc.aSelected);
          }

          gl.bindBuffer(gl.ARRAY_BUFFER, planetBuf);
          gl.bufferData(gl.ARRAY_BUFFER, planetArray.subarray(0, pOff), gl.DYNAMIC_DRAW);
          bindAndDrawPlanets(0, behindSunCount);
          drawFgStars();
          bindAndDrawPlanets(behindSunCount, planetQueue.length - behindSunCount);
        } else {
          drawFgStars();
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

          var visualR = activeStage === 'galaxies' ? 24 : activeStage === 'system' ? 14 : lBody.radius;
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

      syncCameraMatrices();
      startLoop();
      postToRN({ type: 'READY' });
    })();
  </script>
</body>
</html>`;
}
