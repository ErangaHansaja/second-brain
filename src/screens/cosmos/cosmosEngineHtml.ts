import { Colors } from '@/theme/tokens';
import type { NodePillar } from '@/types';

/**
 * Payload sent from React Native to the offline 3D Cosmos WebGL WebView.
 */
export interface CosmosEngineNode {
  id: string;
  parentId: string | null;
  pillar: NodePillar;
  title: string;
  nodeType: 'folder' | 'entry';
  depth: number;
  color: string;
  rating: number | null;
  status: string | null;
  descendantCount: number;
  metadata?: Record<string, unknown>;
}

export type CosmosStage = 'me' | 'triad' | 'galaxies' | 'system' | 'cluster';
export type CosmosSpotlightFilter = 'all' | 'active' | 'top';

/**
 * Generates a 100% offline, zero-dependency WebGL 1.0 + 2D overlay engine:
 * - Stage 0 (me): pure golden rotating Fibonacci "Me" sphere
 * - Stage 1 (triad): 650ms cubic-out split into Brain (gold), Soul (ice-violet), Gear (silver)
 * - Stage 2+ (galaxies / system / cluster): unified 3D warp-in dives for all 3 pillars,
 *   pillar-themed 3D clusters, and 360° quaternion planetarium Observatory skies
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
      touch-action: none;
    }
    #gl {
      background-color: ${voidHex};
    }
    #overlay {
      position: fixed;
      inset: 0;
      pointer-events: none;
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
    .cosmos-label.companion {
      font-size: 11px;
      font-weight: 500;
      color: #D8DCE8;
    }
    .cosmos-label.selected {
      font-size: 12px;
      font-weight: 700;
      color: #E6B36A;
    }
    .cosmos-label.sky-star {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 11px;
      font-weight: 500;
      line-height: 14px;
      letter-spacing: 0.2px;
      color: rgba(236, 241, 250, 0.94);
      text-shadow: 0 1px 4px #04050A, 0 0 8px #04050A;
    }
    .cosmos-label.sky-star-selected {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 11px;
      font-weight: 600;
      line-height: 14px;
      letter-spacing: 0.2px;
      color: #FDE68A;
      text-shadow: 0 1px 4px #04050A, 0 0 8px #04050A;
    }
    .cosmos-label.sky-folder {
      font-family: Menlo, ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 10.5px;
      font-weight: 500;
      line-height: 14px;
      letter-spacing: 0.3px;
      color: rgba(204, 218, 246, 0.88);
      text-shadow: 0 1px 4px #04050A, 0 0 8px #04050A;
    }
  </style>
</head>
<body>
  <canvas id="gl"></canvas>
  <canvas id="overlay"></canvas>
  <div id="labels"></div>
  <script>
    (function () {
      'use strict';

      var canvas = document.getElementById('gl');
      var overlayCanvas = document.getElementById('overlay');
      var overlayCtx = overlayCanvas ? overlayCanvas.getContext('2d') : null;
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

      // ── Viewport & DPR (capped <= 2 for 60fps fillrate, scaled properly in shaders) ─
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
        var pxW = Math.max(1, Math.floor(width * dpr));
        var pxH = Math.max(1, Math.floor(height * dpr));
        canvas.width = pxW;
        canvas.height = pxH;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        if (overlayCanvas) {
          overlayCanvas.width = pxW;
          overlayCanvas.height = pxH;
          overlayCanvas.style.width = width + 'px';
          overlayCanvas.style.height = height + 'px';
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
        if (transition && typeof computeStageDefaultDist === 'function') {
          var prevBase = baseFitDist;
          baseFitDist = computeStageDefaultDist();
          updateZoomBounds();
          if (activeStage !== 'cluster' && transition.mode === 'idle' && !selectedEntryId && Math.abs(cam.goalDist - prevBase) < 4) {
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

      var ptRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 128];
      var maxPointSize = Math.max(64, ptRange[1] || 128);

      // ── Palette Constants ─────────────────────────────────────────
      var PALETTE = {
        coreWhite: [0.918, 0.902, 0.875],   // #EAE6DF
        lunarSand: [0.788, 0.761, 0.722],   // #C9C2B8
        sandAmber: [0.902, 0.702, 0.416],   // #E6B36A
        mutedSky:  [0.408, 0.710, 0.910],   // #68B5E8
        softMint:  [0.322, 0.780, 0.690],   // #52C7B0
        mutedRose: [0.851, 0.408, 0.478],   // #D9687A
        softViolet:[0.584, 0.612, 0.922]    // #959CEB
      };

      // Restrained natural starlight temperatures for Observatory Sky
      var SKY_COLORS = {
        inProgress: [0.490, 0.827, 0.988],  // #7DD3FC (blue-white giant)
        completedTop: [1.000, 0.886, 0.600],// #FFE299 (warm gold-white)
        completed: [0.902, 0.933, 0.973],   // #E6EEF8 (crisp silver-white)
        planned: [0.780, 0.722, 1.000],     // #C7B8FF (cool soft violet-white)
        dropped: [0.639, 0.435, 0.471],     // #A36F78 (muted warm-rose ember)
        nebulaFolder: [0.647, 0.718, 0.988] // #A5B7FC (compact nebula cluster marker)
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
        [0.992, 0.953, 0.878],
        [0.678, 0.835, 0.965],
        [0.953, 0.788, 0.541],
        [0.745, 0.933, 0.886],
        [0.831, 0.835, 0.969],
        [0.941, 0.694, 0.737]
      ];

      var SOUL_CLUSTER_TINTS = [
        [0.647, 0.706, 0.988], // #A5B4FC luminous ice-violet
        [0.780, 0.824, 0.996], // #C7D2FE pale periwinkle
        [0.576, 0.659, 0.980], // #93A8FA deep starlight violet
        [0.867, 0.839, 0.996]  // #DDD6FE cool lavender mist
      ];

      var GEAR_CLUSTER_TINTS = [
        [0.796, 0.835, 0.882], // #CBD5E1 brushed silver
        [0.886, 0.910, 0.941], // #E2E8F0 crisp platinum
        [0.945, 0.961, 0.976], // #F1F5F9 machined highlight
        [0.690, 0.745, 0.816]  // #B0BED0 cool alloy
      ];

      var SOUL_SKY_TINTS = [
        [0.647, 0.706, 0.988],
        [0.780, 0.824, 0.996],
        [0.902, 0.922, 0.996]
      ];

      var GEAR_SKY_SILVER = [0.855, 0.890, 0.933]; // #DAE3EE crisp silver-white
      var GEAR_SKY_AMBER = [0.953, 0.839, 0.620];  // #F3D69E subtle warm amber pinpoint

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
        if (node.pillar === 'soul') {
          return SOUL_CLUSTER_TINTS[idx % SOUL_CLUSTER_TINTS.length];
        }
        if (node.pillar === 'gear') {
          return GEAR_CLUSTER_TINTS[idx % GEAR_CLUSTER_TINTS.length];
        }
        if (node.depth === 1) {
          return GALAXY_ACCENTS[idx % GALAXY_ACCENTS.length];
        }
        if (node.depth === 2 && node.nodeType === 'folder') {
          return CLUSTER_STAR_TINTS[idx % CLUSTER_STAR_TINTS.length];
        }
        if (node.nodeType === 'folder') {
          return SKY_COLORS.nebulaFolder;
        }
        return hexToRgb(node.color) || PALETTE.lunarSand;
      }

      function countNonEmptyMetadataKeys(meta) {
        if (!meta || typeof meta !== 'object') return 0;
        var keys = Object.keys(meta);
        var count = 0;
        for (var i = 0; i < keys.length; i++) {
          var v = meta[keys[i]];
          if (v !== null && v !== undefined && String(v).trim().length > 0) {
            count += 1;
          }
        }
        return count;
      }

      function resolveObservatoryStarStyle(node) {
        var pillar = node.pillar || 'core';
        if (node.nodeType === 'folder') {
          return {
            rgb: pillar === 'soul'
              ? SOUL_CLUSTER_TINTS[0]
              : pillar === 'gear'
                ? GEAR_CLUSTER_TINTS[0]
                : SKY_COLORS.nebulaFolder,
            size: 30.0,
            spike: 0.0,
            baseAlpha: 0.92,
            twinkle: 0.0,
            corona: 0.0
          };
        }

        if (pillar === 'soul') {
          var sSeed = hashIdToSeed(node.id);
          var hasKind = Boolean(
            node.metadata &&
            typeof node.metadata === 'object' &&
            (node.metadata.Kind || node.metadata.kind)
          );
          var tintIdx = Math.floor(sSeed * SOUL_SKY_TINTS.length) % SOUL_SKY_TINTS.length;
          return {
            rgb: SOUL_SKY_TINTS[tintIdx],
            size: hasKind ? 24.5 + sSeed * 5.5 : 19.5 + sSeed * 5.0,
            spike: hasKind ? 0.24 : 0.08,
            baseAlpha: 0.94,
            twinkle: 0.09,
            corona: 0.0
          };
        }

        if (pillar === 'gear') {
          var gSeed = hashIdToSeed(node.id);
          var specCount = countNonEmptyMetadataKeys(node.metadata);
          var isRichSpec = specCount >= 2;
          return {
            rgb: isRichSpec && gSeed > 0.55 ? GEAR_SKY_AMBER : GEAR_SKY_SILVER,
            size: isRichSpec ? 23.0 + gSeed * 5.0 : 18.5 + gSeed * 4.5,
            spike: isRichSpec ? 0.22 : 0.08,
            baseAlpha: 0.94,
            twinkle: 0.055,
            corona: 0.0
          };
        }

        var rating = typeof node.rating === 'number' && isFinite(node.rating)
          ? clamp(node.rating, 1, 10)
          : null;
        var status = node.status || null;

        // Generous CSS sprite canvas sizes so flares & diffraction spikes never clip
        var size = 18.0;
        var spike = 0.0;
        var baseAlpha = 0.90;
        var corona = 0.0;

        if (rating !== null && rating >= 10) {
          size = 52.0;
          spike = 1.0;
          baseAlpha = 1.0;
          corona = 1.0;
        } else if (rating !== null && rating >= 9) {
          size = 40.0;
          spike = 0.72;
          baseAlpha = 0.98;
          corona = 0.75;
        } else if (rating !== null && rating >= 7) {
          size = 22.5 + (rating - 7) * 3.8; // 22.5 (7*) -> 26.3 (8*)
          spike = 0.16;
          baseAlpha = 0.94;
          corona = 0.0;
        } else if (rating !== null) {
          size = 16.5 + (rating - 1) * 0.6; // 16.5..19.5
          spike = 0.0;
          baseAlpha = 0.89;
        }

        var rgb = SKY_COLORS.completed;
        var twinkle = 0.065; // Subtle organic scintillation (±6.5%) for all real stars

        if (status === 'in_progress') {
          rgb = SKY_COLORS.inProgress;
          twinkle = 0.12; // Smooth breathing shimmer (±12%)
          corona = 0.0;
        } else if (status === 'completed') {
          rgb = rating !== null && rating >= 9
            ? SKY_COLORS.completedTop
            : SKY_COLORS.completed;
        } else if (status === 'planned') {
          rgb = SKY_COLORS.planned;
          corona = 0.0;
        } else if (status === 'dropped') {
          rgb = SKY_COLORS.dropped;
          baseAlpha = 0.68;
          twinkle = 0.05;
          corona = 0.0;
        } else if (rating !== null && rating >= 9) {
          rgb = SKY_COLORS.completedTop;
        }

        return {
          rgb: rgb,
          size: size,
          spike: spike,
          baseAlpha: baseAlpha,
          twinkle: twinkle,
          corona: corona
        };
      }

      // ── GLSL Shader Compilation Helpers ──────────────────────────
      var PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\\nprecision highp float;\\n#else\\nprecision mediump float;\\n#endif\\n';

      // Stage 2 cluster star shader
      var STAR_FS =
        'precision mediump float;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vSpike;\\n' +
        'void main() {\\n' +
        '  vec2 p = gl_PointCoord * 2.0 - 1.0;\\n' +
        '  float r = length(p);\\n' +
        '  if (r > 1.0) discard;\\n' +
        '  float coreExp = 18.0 + vSpike * 16.0;\\n' +
        '  float core = exp(-r * r * coreExp);\\n' +
        '  float halo = exp(-r * 4.6) * (0.44 + 0.14 * vSpike);\\n' +
        '  float spikeH = exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 3.2);\\n' +
        '  float spikeV = exp(-abs(p.x) * 28.0) * exp(-abs(p.y) * 3.2);\\n' +
        '  float spikes = (spikeH + spikeV) * 0.48 * vSpike * (1.0 - r);\\n' +
        '  float intensity = core + halo + spikes;\\n' +
        '  vec3 col = mix(vColor, vec3(1.0, 0.985, 0.95), clamp(core * 1.15, 0.0, 1.0));\\n' +
        '  float alpha = clamp(intensity * vAlpha, 0.0, 1.0);\\n' +
        '  if (alpha < 0.01) discard;\\n' +
        '  gl_FragColor = vec4(col, alpha);\\n' +
        '}';

      // Stage 3+ Observatory optical point-sprite shader (pinpoint core, corona, 4-pt spikes + 10* 45deg glints)
      var SKY_STAR_FS =
        'precision mediump float;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vSpike;\\n' +
        'varying float vCorona;\\n' +
        'void main() {\\n' +
        '  vec2 p = gl_PointCoord * 2.0 - 1.0;\\n' +
        '  float r = length(p);\\n' +
        '  if (r > 1.0) discard;\\n' +
        '  float edgeFade = smoothstep(1.0, 0.62, r);\\n' +
        '  float coreExp = 22.0 + vSpike * 72.0;\\n' +
        '  float core = exp(-r * r * coreExp);\\n' +
        '  float innerHalo = exp(-r * r * (10.0 + vCorona * 5.0)) * (0.38 + 0.24 * vCorona);\\n' +
        '  float outerHalo = exp(-r * 4.6) * (0.28 + 0.14 * vSpike) * edgeFade;\\n' +
        '  float spikeSharp = 26.0 + vSpike * 22.0;\\n' +
        '  float spikeH = exp(-abs(p.y) * spikeSharp) * exp(-abs(p.x) * 3.0);\\n' +
        '  float spikeV = exp(-abs(p.x) * spikeSharp) * exp(-abs(p.y) * 3.0);\\n' +
        '  float primarySpikes = (spikeH + spikeV) * 0.65 * vSpike * edgeFade;\\n' +
        '  vec2 p45 = vec2(p.x + p.y, p.x - p.y) * 0.70710678;\\n' +
        '  float g45a = exp(-abs(p45.y) * 52.0) * exp(-abs(p45.x) * 8.5);\\n' +
        '  float g45b = exp(-abs(p45.x) * 52.0) * exp(-abs(p45.y) * 8.5);\\n' +
        '  float glintMask = smoothstep(0.76, 1.0, vSpike) * smoothstep(0.66, 0.08, r);\\n' +
        '  float secGlints = (g45a + g45b) * 0.36 * glintMask;\\n' +
        '  float intensity = core + innerHalo + outerHalo + primarySpikes + secGlints;\\n' +
        '  vec3 goldCorona = vec3(1.0, 0.839, 0.478);\\n' +
        '  vec3 haloTint = mix(vColor, goldCorona, vCorona * 0.55 * exp(-r * 3.2));\\n' +
        '  float whiteMix = clamp(core * 1.45 + primarySpikes * 0.45, 0.0, 1.0);\\n' +
        '  vec3 col = mix(haloTint, vec3(1.0, 0.992, 0.968), whiteMix);\\n' +
        '  float alpha = clamp(intensity * vAlpha, 0.0, 1.0);\\n' +
        '  if (alpha < 0.008) discard;\\n' +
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

      // ── Program 1: Deep 3D Starfield + Faint Milky Way Band ───────
      var starProg = createProgram(
        'attribute vec3 aPos;\\n' +
        'attribute vec3 aColor;\\n' +
        'attribute float aSize;\\n' +
        'attribute float aAlpha;\\n' +
        'attribute float aDust;\\n' +
        'uniform mat4 uRotProj;\\n' +
        'uniform float uDpr;\\n' +
        'uniform float uMaxPt;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vDust;\\n' +
        'void main() {\\n' +
        '  vColor = aColor;\\n' +
        '  vAlpha = aAlpha;\\n' +
        '  vDust = aDust;\\n' +
        '  gl_Position = uRotProj * vec4(aPos, 1.0);\\n' +
        '  gl_PointSize = min(uMaxPt, aSize * uDpr);\\n' +
        '}',
        'precision mediump float;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vDust;\\n' +
        'void main() {\\n' +
        '  vec2 p = gl_PointCoord * 2.0 - 1.0;\\n' +
        '  float r = length(p);\\n' +
        '  if (r > 1.0) discard;\\n' +
        '  float edgeFade = smoothstep(1.0, 0.58, r);\\n' +
        '  float intensity = vDust > 0.5 ? exp(-r * r * 2.8) * edgeFade : (exp(-r * r * 20.0) + exp(-r * 4.5) * 0.42 * edgeFade);\\n' +
        '  float alpha = clamp(intensity * vAlpha, 0.0, 1.0);\\n' +
        '  if (alpha < 0.004) discard;\\n' +
        '  gl_FragColor = vec4(vColor, alpha);\\n' +
        '}'
      );

      // ── Program 1b: Stage 2 Sub-folder Cluster Stars ──────────────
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

      // ── Program 1c: Stage 3+ Observatory Sky Optical Stars ────────
      var skyStarProg = createProgram(
        'attribute vec3 aPos;\\n' +
        'attribute vec3 aColor;\\n' +
        'attribute float aSize;\\n' +
        'attribute float aAlpha;\\n' +
        'attribute float aSpike;\\n' +
        'attribute float aPhase;\\n' +
        'attribute float aTwinkle;\\n' +
        'attribute float aCorona;\\n' +
        'uniform mat4 uMvp;\\n' +
        'uniform float uDpr;\\n' +
        'uniform float uMaxPt;\\n' +
        'uniform float uSceneAlpha;\\n' +
        'uniform float uTime;\\n' +
        'uniform float uZoomBoost;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vSpike;\\n' +
        'varying float vCorona;\\n' +
        'void main() {\\n' +
        '  float speed = aTwinkle > 0.09 ? 1.5 : 2.2;\\n' +
        '  float pulse = 1.0 + aTwinkle * sin(uTime * speed + aPhase * 6.2831);\\n' +
        '  vColor = aColor;\\n' +
        '  vAlpha = aAlpha * pulse * uSceneAlpha;\\n' +
        '  vSpike = aSpike;\\n' +
        '  vCorona = aCorona;\\n' +
        '  gl_Position = uMvp * vec4(aPos, 1.0);\\n' +
        '  gl_PointSize = clamp(aSize * uZoomBoost * uDpr, 6.0 * uDpr, uMaxPt);\\n' +
        '}',
        SKY_STAR_FS
      );

      // ── Program 2: Stage 0/1 Dotted Fibonacci Globe ("Me" -> "Brain") ──
      var globeProg = createProgram(
        'attribute vec3 aPos;\\n' +
        'attribute vec3 aColor;\\n' +
        'attribute float aSize;\\n' +
        'attribute float aIsSwirl;\\n' +
        'uniform mat4 uMvp;\\n' +
        'uniform mat4 uView;\\n' +
        'uniform vec3 uOffset;\\n' +
        'uniform float uScale;\\n' +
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
        '  vec3 scaledPos = rotPos * uScale;\\n' +
        '  vec3 worldPos = uOffset + scaledPos;\\n' +
        '  vec4 viewPos = uView * vec4(worldPos, 1.0);\\n' +
        '  vec3 viewCenter = (uView * vec4(uOffset, 1.0)).xyz;\\n' +
        '  float radius = max(length(scaledPos), 1.0);\\n' +
        '  float facing = clamp(((viewPos.z - viewCenter.z) / radius) * 0.5 + 0.5, 0.0, 1.0);\\n' +
        '  float baseAlpha = aIsSwirl > 0.5 ? mix(0.28, 0.85, facing) : mix(0.14, 0.96, pow(facing, 1.35));\\n' +
        '  vColor = aColor;\\n' +
        '  vAlpha = baseAlpha * uSceneAlpha;\\n' +
        '  gl_Position = uMvp * vec4(worldPos, 1.0);\\n' +
        '  float sizeFactor = aSize * mix(0.75, 1.15, facing) * mix(0.86, 1.0, uScale);\\n' +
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

      // ── Program 2b: Stage 1 Triad Particles (Soul Aura & Gear Core/Verts) ─
      var companionPtProg = createProgram(
        'attribute float aBodyId;\\n' + // 0 = Soul, 1 = Gear
        'attribute vec3 aLocal;\\n' +
        'attribute vec3 aColor;\\n' +
        'attribute float aSize;\\n' +
        'attribute float aAlpha;\\n' +
        'attribute float aPhase;\\n' +
        'attribute float aMode;\\n' + // 0 = static/breathe, 1 = spinY, 2 = wisp-breathe, 3 = ring-spin
        'uniform mat4 uMvp;\\n' +
        'uniform vec3 uSoulPos;\\n' +
        'uniform vec3 uGearPos;\\n' +
        'uniform float uBodyScale;\\n' +
        'uniform float uTime;\\n' +
        'uniform float uDpr;\\n' +
        'uniform float uMaxPt;\\n' +
        'uniform float uSceneAlpha;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vGlow;\\n' +
        'void main() {\\n' +
        '  vec3 p = aLocal;\\n' +
        '  if (aMode > 0.5 && aMode < 1.5) {\\n' +
        '    float ang = uTime * 0.24;\\n' +
        '    float ca = cos(ang); float sa = sin(ang);\\n' +
        '    vec3 r1 = vec3(p.x * ca - p.z * sa, p.y, p.x * sa + p.z * ca);\\n' +
        '    float tilt = 0.36;\\n' +
        '    float ct = cos(tilt); float st = sin(tilt);\\n' +
        '    p = vec3(r1.x, r1.y * ct - r1.z * st, r1.y * st + r1.z * ct);\\n' +
        '  } else if (aMode >= 1.5 && aMode < 2.5) {\\n' +
        '    float ang2 = uTime * 0.16;\\n' +
        '    float ca2 = cos(ang2); float sa2 = sin(ang2);\\n' +
        '    p = vec3(p.x * ca2 - p.z * sa2, p.y, p.x * sa2 + p.z * ca2);\\n' +
        '    float breathe = 1.0 + 0.08 * sin(uTime * 1.35 + aPhase * 6.2831);\\n' +
        '    p *= breathe;\\n' +
        '    p.y += sin(uTime * 1.1 + aPhase * 6.2831) * 0.55;\\n' +
        '  } else if (aMode >= 2.5) {\\n' +
        '    float ang3 = uTime * 0.16;\\n' +
        '    float ca3 = cos(ang3); float sa3 = sin(ang3);\\n' +
        '    p = vec3(p.x * ca3 - p.z * sa3, p.y, p.x * sa3 + p.z * ca3);\\n' +
        '  }\\n' +
        '  vec3 anchor = aBodyId < 0.5 ? uSoulPos : uGearPos;\\n' +
        '  float pulse = 0.86 + 0.14 * sin(uTime * 1.45 + aPhase * 6.2831);\\n' +
        '  vColor = aColor;\\n' +
        '  vAlpha = aAlpha * pulse * uSceneAlpha;\\n' +
        '  vGlow = (aMode >= 1.5 && aMode < 2.5) ? 1.0 : 0.4;\\n' +
        '  gl_Position = uMvp * vec4(anchor + p * uBodyScale, 1.0);\\n' +
        '  float w = max(gl_Position.w, 1.0);\\n' +
        '  float perspSize = aSize * mix(0.45, 1.0, uBodyScale) * (310.0 / w);\\n' +
        '  gl_PointSize = clamp(perspSize * uDpr, 1.4 * uDpr, uMaxPt);\\n' +
        '}',
        PREC +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'varying float vGlow;\\n' +
        'void main() {\\n' +
        '  vec2 p = gl_PointCoord * 2.0 - 1.0;\\n' +
        '  float r = length(p);\\n' +
        '  if (r > 1.0) discard;\\n' +
        '  float core = exp(-r * r * mix(16.0, 7.5, vGlow));\\n' +
        '  float halo = exp(-r * 3.8) * 0.45 * vGlow;\\n' +
        '  float alpha = clamp((core + halo) * vAlpha, 0.0, 1.0);\\n' +
        '  if (alpha < 0.01) discard;\\n' +
        '  vec3 col = mix(vColor, vec3(0.96, 0.97, 1.0), clamp(core * 0.45, 0.0, 1.0));\\n' +
        '  gl_FragColor = vec4(col, alpha);\\n' +
        '}'
      );

      // ── Program 2c: Stage 1 Triad 3D Wireframes (Soul Prism & Gear Octahedron) ─
      var wireProg = createProgram(
        'attribute float aBodyId;\\n' +
        'attribute vec3 aLocal;\\n' +
        'attribute vec3 aColor;\\n' +
        'attribute float aAlpha;\\n' +
        'attribute float aSpeed;\\n' +
        'uniform mat4 uMvp;\\n' +
        'uniform vec3 uSoulPos;\\n' +
        'uniform vec3 uGearPos;\\n' +
        'uniform float uBodyScale;\\n' +
        'uniform float uTime;\\n' +
        'uniform float uSceneAlpha;\\n' +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'void main() {\\n' +
        '  float ang = uTime * aSpeed;\\n' +
        '  float ca = cos(ang); float sa = sin(ang);\\n' +
        '  vec3 r1 = vec3(aLocal.x * ca - aLocal.z * sa, aLocal.y, aLocal.x * sa + aLocal.z * ca);\\n' +
        '  float tilt = 0.36;\\n' +
        '  float ct = cos(tilt); float st = sin(tilt);\\n' +
        '  vec3 r2 = vec3(r1.x, r1.y * ct - r1.z * st, r1.y * st + r1.z * ct);\\n' +
        '  vec3 anchor = aBodyId < 0.5 ? uSoulPos : uGearPos;\\n' +
        '  vColor = aColor;\\n' +
        '  vAlpha = aAlpha * uSceneAlpha;\\n' +
        '  gl_Position = uMvp * vec4(anchor + r2 * uBodyScale, 1.0);\\n' +
        '}',
        PREC +
        'varying vec3 vColor;\\n' +
        'varying float vAlpha;\\n' +
        'void main() {\\n' +
        '  gl_FragColor = vec4(vColor, vAlpha);\\n' +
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

      // ── Cache Shader Attribute & Uniform Locations ───────────────
      var starLoc = {
        aPos: gl.getAttribLocation(starProg, 'aPos'),
        aColor: gl.getAttribLocation(starProg, 'aColor'),
        aSize: gl.getAttribLocation(starProg, 'aSize'),
        aAlpha: gl.getAttribLocation(starProg, 'aAlpha'),
        aDust: gl.getAttribLocation(starProg, 'aDust'),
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

      var skyStarLoc = {
        aPos: gl.getAttribLocation(skyStarProg, 'aPos'),
        aColor: gl.getAttribLocation(skyStarProg, 'aColor'),
        aSize: gl.getAttribLocation(skyStarProg, 'aSize'),
        aAlpha: gl.getAttribLocation(skyStarProg, 'aAlpha'),
        aSpike: gl.getAttribLocation(skyStarProg, 'aSpike'),
        aPhase: gl.getAttribLocation(skyStarProg, 'aPhase'),
        aTwinkle: gl.getAttribLocation(skyStarProg, 'aTwinkle'),
        aCorona: gl.getAttribLocation(skyStarProg, 'aCorona'),
        uMvp: gl.getUniformLocation(skyStarProg, 'uMvp'),
        uDpr: gl.getUniformLocation(skyStarProg, 'uDpr'),
        uMaxPt: gl.getUniformLocation(skyStarProg, 'uMaxPt'),
        uSceneAlpha: gl.getUniformLocation(skyStarProg, 'uSceneAlpha'),
        uTime: gl.getUniformLocation(skyStarProg, 'uTime'),
        uZoomBoost: gl.getUniformLocation(skyStarProg, 'uZoomBoost')
      };

      var globeLoc = {
        aPos: gl.getAttribLocation(globeProg, 'aPos'),
        aColor: gl.getAttribLocation(globeProg, 'aColor'),
        aSize: gl.getAttribLocation(globeProg, 'aSize'),
        aIsSwirl: gl.getAttribLocation(globeProg, 'aIsSwirl'),
        uMvp: gl.getUniformLocation(globeProg, 'uMvp'),
        uView: gl.getUniformLocation(globeProg, 'uView'),
        uOffset: gl.getUniformLocation(globeProg, 'uOffset'),
        uScale: gl.getUniformLocation(globeProg, 'uScale'),
        uGlobeAngle: gl.getUniformLocation(globeProg, 'uGlobeAngle'),
        uDpr: gl.getUniformLocation(globeProg, 'uDpr'),
        uMaxPt: gl.getUniformLocation(globeProg, 'uMaxPt'),
        uSceneAlpha: gl.getUniformLocation(globeProg, 'uSceneAlpha')
      };

      var companionPtLoc = {
        aBodyId: gl.getAttribLocation(companionPtProg, 'aBodyId'),
        aLocal: gl.getAttribLocation(companionPtProg, 'aLocal'),
        aColor: gl.getAttribLocation(companionPtProg, 'aColor'),
        aSize: gl.getAttribLocation(companionPtProg, 'aSize'),
        aAlpha: gl.getAttribLocation(companionPtProg, 'aAlpha'),
        aPhase: gl.getAttribLocation(companionPtProg, 'aPhase'),
        aMode: gl.getAttribLocation(companionPtProg, 'aMode'),
        uMvp: gl.getUniformLocation(companionPtProg, 'uMvp'),
        uSoulPos: gl.getUniformLocation(companionPtProg, 'uSoulPos'),
        uGearPos: gl.getUniformLocation(companionPtProg, 'uGearPos'),
        uBodyScale: gl.getUniformLocation(companionPtProg, 'uBodyScale'),
        uTime: gl.getUniformLocation(companionPtProg, 'uTime'),
        uDpr: gl.getUniformLocation(companionPtProg, 'uDpr'),
        uMaxPt: gl.getUniformLocation(companionPtProg, 'uMaxPt'),
        uSceneAlpha: gl.getUniformLocation(companionPtProg, 'uSceneAlpha')
      };

      var wireLoc = {
        aBodyId: gl.getAttribLocation(wireProg, 'aBodyId'),
        aLocal: gl.getAttribLocation(wireProg, 'aLocal'),
        aColor: gl.getAttribLocation(wireProg, 'aColor'),
        aAlpha: gl.getAttribLocation(wireProg, 'aAlpha'),
        aSpeed: gl.getAttribLocation(wireProg, 'aSpeed'),
        uMvp: gl.getUniformLocation(wireProg, 'uMvp'),
        uSoulPos: gl.getUniformLocation(wireProg, 'uSoulPos'),
        uGearPos: gl.getUniformLocation(wireProg, 'uGearPos'),
        uBodyScale: gl.getUniformLocation(wireProg, 'uBodyScale'),
        uTime: gl.getUniformLocation(wireProg, 'uTime'),
        uSceneAlpha: gl.getUniformLocation(wireProg, 'uSceneAlpha')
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

      // ── Quaternion & Vector Math (Observatory 360° Dome) ─────────
      function vecNormalize(x, y, z) {
        var len = Math.sqrt(x * x + y * y + z * z) || 1;
        return [x / len, y / len, z / len];
      }

      function vecCross(ax, ay, az, bx, by, bz) {
        return [
          ay * bz - az * by,
          az * bx - ax * bz,
          ax * by - ay * bx
        ];
      }

      function quatNormalize(q) {
        var len = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1;
        return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
      }

      function quatMul(a, b) {
        return [
          a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
          a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
          a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
          a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
        ];
      }

      function quatFromAxisAngle(ax, ay, az, angle) {
        var n = vecNormalize(ax, ay, az);
        var half = angle * 0.5;
        var s = Math.sin(half);
        return [n[0] * s, n[1] * s, n[2] * s, Math.cos(half)];
      }

      function quatRotateVec(q, vx, vy, vz) {
        var qx = q[0], qy = q[1], qz = q[2], qw = q[3];
        var tx = 2 * (qy * vz - qz * vy);
        var ty = 2 * (qz * vx - qx * vz);
        var tz = 2 * (qx * vy - qy * vx);
        return [
          vx + qw * tx + (qy * tz - qz * ty),
          vy + qw * ty + (qz * tx - qx * tz),
          vz + qw * tz + (qx * ty - qy * tx)
        ];
      }

      function quatSlerp(a, b, t) {
        var bx = b[0], by = b[1], bz = b[2], bw = b[3];
        var dot = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
        if (dot < 0) {
          dot = -dot;
          bx = -bx; by = -by; bz = -bz; bw = -bw;
        }
        if (dot > 0.9995) {
          return quatNormalize([
            lerp(a[0], bx, t),
            lerp(a[1], by, t),
            lerp(a[2], bz, t),
            lerp(a[3], bw, t)
          ]);
        }
        var theta0 = Math.acos(clamp(dot, -1, 1));
        var theta = theta0 * t;
        var sinTheta = Math.sin(theta);
        var sinTheta0 = Math.sin(theta0) || 1;
        var s0 = Math.cos(theta) - dot * sinTheta / sinTheta0;
        var s1 = sinTheta / sinTheta0;
        return quatNormalize([
          a[0] * s0 + bx * s1,
          a[1] * s0 + by * s1,
          a[2] * s0 + bz * s1,
          a[3] * s0 + bw * s1
        ]);
      }

      function quatLookAtDir(dx, dy, dz) {
        var fwd = vecNormalize(dx, dy, dz);
        var back = [-fwd[0], -fwd[1], -fwd[2]];
        var upRef = Math.abs(fwd[1]) > 0.94 ? [0, 0, -1] : [0, 1, 0];
        var rRaw = vecCross(upRef[0], upRef[1], upRef[2], back[0], back[1], back[2]);
        var right = vecNormalize(rRaw[0], rRaw[1], rRaw[2]);
        var up = vecCross(back[0], back[1], back[2], right[0], right[1], right[2]);

        var m00 = right[0], m01 = up[0], m02 = back[0];
        var m10 = right[1], m11 = up[1], m12 = back[1];
        var m20 = right[2], m21 = up[2], m22 = back[2];

        var trace = m00 + m11 + m22;
        var qx, qy, qz, qw, s;
        if (trace > 0) {
          s = Math.sqrt(trace + 1.0) * 2;
          qw = 0.25 * s;
          qx = (m21 - m12) / s;
          qy = (m02 - m20) / s;
          qz = (m10 - m01) / s;
        } else if (m00 > m11 && m00 > m22) {
          s = Math.sqrt(1.0 + m00 - m11 - m22) * 2;
          qw = (m21 - m12) / s;
          qx = 0.25 * s;
          qy = (m01 + m10) / s;
          qz = (m02 + m20) / s;
        } else if (m11 > m22) {
          s = Math.sqrt(1.0 + m11 - m00 - m22) * 2;
          qw = (m02 - m20) / s;
          qx = (m01 + m10) / s;
          qy = 0.25 * s;
          qz = (m12 + m21) / s;
        } else {
          s = Math.sqrt(1.0 + m22 - m00 - m11) * 2;
          qw = (m10 - m01) / s;
          qx = (m02 + m20) / s;
          qy = (m12 + m21) / s;
          qz = 0.25 * s;
        }
        return quatNormalize([qx, qy, qz, qw]);
      }

      function quatAlignForward(curQ, tx, ty, tz) {
        var fwd = quatRotateVec(curQ, 0, 0, -1);
        var tgt = vecNormalize(tx, ty, tz);
        var dot = clamp(fwd[0] * tgt[0] + fwd[1] * tgt[1] + fwd[2] * tgt[2], -1, 1);
        if (dot > 0.99999) return curQ;
        if (dot < -0.99999) {
          var camUp = quatRotateVec(curQ, 0, 1, 0);
          var flip = quatFromAxisAngle(camUp[0], camUp[1], camUp[2], Math.PI);
          return quatNormalize(quatMul(flip, curQ));
        }
        var ax = vecCross(fwd[0], fwd[1], fwd[2], tgt[0], tgt[1], tgt[2]);
        var angle = Math.acos(dot);
        var qAlign = quatFromAxisAngle(ax[0], ax[1], ax[2], angle);
        return quatNormalize(quatMul(qAlign, curQ));
      }

      function buildTangentBasis(nx, ny, nz) {
        var ref = Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        var tRaw = vecCross(ref[0], ref[1], ref[2], nx, ny, nz);
        var T = vecNormalize(tRaw[0], tRaw[1], tRaw[2]);
        var B = vecCross(nx, ny, nz, T[0], T[1], T[2]);
        return { T: T, B: B };
      }

      // ── Column-major 4x4 Matrix Math ─────────────────────────────
      var matView = new Float32Array(16);
      var matProj = new Float32Array(16);
      var matMvp = new Float32Array(16);
      var matRotOnlyView = new Float32Array(16);
      var matRotProj = new Float32Array(16);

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

      function setPerspectiveProj(fovRad, aspect, near, far) {
        var f = 1.0 / Math.tan(fovRad * 0.5);
        var nf = 1.0 / (near - far);
        matProj.fill(0);
        matProj[0] = f / Math.max(0.2, aspect);
        matProj[5] = f;
        matProj[10] = (far + near) * nf;
        matProj[11] = -1;
        matProj[14] = 2 * far * near * nf;
        return f;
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

        for (var r = 0; r < 16; r++) matRotOnlyView[r] = matView[r];
        matRotOnlyView[12] = 0;
        matRotOnlyView[13] = 0;
        matRotOnlyView[14] = 0;

        var f = setPerspectiveProj(fovRad, aspect, near, far);
        multiplyMat4(matMvp, matProj, matView);
        multiplyMat4(matRotProj, matProj, matRotOnlyView);
        return f;
      }

      function buildSkyCameraMatrices() {
        var x = skyQuat[0], y = skyQuat[1], z = skyQuat[2], w = skyQuat[3];
        var xx = x * x, yy = y * y, zz = z * z;
        var xy = x * y, xz = x * z, yz = y * z;
        var wx = w * x, wy = w * y, wz = w * z;

        matView[0] = 1 - 2 * (yy + zz); matView[4] = 2 * (xy + wz);     matView[8]  = 2 * (xz - wy);     matView[12] = 0;
        matView[1] = 2 * (xy - wz);     matView[5] = 1 - 2 * (xx + zz); matView[9]  = 2 * (yz + wx);     matView[13] = 0;
        matView[2] = 2 * (xz + wy);     matView[6] = 2 * (yz - wx);     matView[10] = 1 - 2 * (xx + yy); matView[14] = 0;
        matView[3] = 0;                 matView[7] = 0;                 matView[11] = 0;                 matView[15] = 1;

        for (var r = 0; r < 16; r++) matRotOnlyView[r] = matView[r];

        var fovRad = (skyFov * Math.PI) / 180;
        var aspect = width / Math.max(1, height);
        var f = setPerspectiveProj(fovRad, aspect, 10, 4000);
        multiplyMat4(matMvp, matProj, matView);
        multiplyMat4(matRotProj, matProj, matRotOnlyView);
        return f;
      }

      function syncCameraMatrices() {
        if (activeStage === 'cluster') {
          return buildSkyCameraMatrices();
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

      // ── Ambient Deep Sky (320 micro-stars + 240 Milky Way dust clouds) ─
      var BG_STAR_COUNT = 320;
      var MILKY_WAY_COUNT = 240;
      var TOTAL_BG_COUNT = BG_STAR_COUNT + MILKY_WAY_COUNT;
      // Stride: aPos(3) + aColor(3) + aSize(1) + aAlpha(1) + aDust(1) = 9 floats
      var starData = new Float32Array(TOTAL_BG_COUNT * 9);
      var sOff = 0;

      for (var s = 0; s < BG_STAR_COUNT; s++) {
        var u = rand() * 2 - 1;
        var th = rand() * Math.PI * 2;
        var sr = 1000 + rand() * 480;
        var sphi = Math.sqrt(Math.max(0, 1 - u * u));
        var temp = rand();
        var sCol = temp < 0.35
          ? [0.835, 0.886, 0.992]
          : temp < 0.72
            ? [0.925, 0.933, 0.960]
            : [0.992, 0.941, 0.855];
        starData[sOff++] = sr * sphi * Math.cos(th);
        starData[sOff++] = sr * u;
        starData[sOff++] = sr * sphi * Math.sin(th);
        starData[sOff++] = sCol[0];
        starData[sOff++] = sCol[1];
        starData[sOff++] = sCol[2];
        starData[sOff++] = 1.5 + rand() * 1.5;   // 1.5–3.0 CSS px
        starData[sOff++] = 0.12 + rand() * 0.16; // 0.12–0.28 alpha
        starData[sOff++] = 0.0;
      }

      var mwTiltX = 0.56;
      var mwTiltZ = -0.38;
      var cMwX = Math.cos(mwTiltX), sMwX = Math.sin(mwTiltX);
      var cMwZ = Math.cos(mwTiltZ), sMwZ = Math.sin(mwTiltZ);

      for (var mw = 0; mw < MILKY_WAY_COUNT; mw++) {
        var mwAng = rand() * Math.PI * 2;
        var mwLat = (rand() + rand() + rand() - 1.5) * 0.26;
        var mwR = 1220 + rand() * 260;
        var cl = Math.cos(mwLat);
        var x0 = mwR * cl * Math.cos(mwAng);
        var y0 = mwR * Math.sin(mwLat);
        var z0 = mwR * cl * Math.sin(mwAng);

        var y1 = y0 * cMwX - z0 * sMwX;
        var z1 = y0 * sMwX + z0 * cMwX;
        var x2 = x0 * cMwZ - y1 * sMwZ;
        var y2 = x0 * sMwZ + y1 * cMwZ;

        var dTone = rand();
        starData[sOff++] = x2;
        starData[sOff++] = y2;
        starData[sOff++] = z1;
        starData[sOff++] = lerp(0.46, 0.62, dTone); // Subtle indigo/slate Milky Way glow
        starData[sOff++] = lerp(0.55, 0.68, dTone);
        starData[sOff++] = lerp(0.78, 0.84, dTone);
        starData[sOff++] = 7.0 + rand() * 8.5;
        starData[sOff++] = 0.05 + rand() * 0.06; // 0.05–0.11 alpha
        starData[sOff++] = 1.0;
      }

      var starBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
      gl.bufferData(gl.ARRAY_BUFFER, starData, gl.STATIC_DRAW);

      // ── Static Stage 0 Dotted Fibonacci Globe (850) + Inner Swirl (140) ─
      var GLOBE_DOTS = 850;
      var SWIRL_DOTS = 140;
      var GLOBE_TOTAL = GLOBE_DOTS + SWIRL_DOTS;
      var GLOBE_RADIUS = 46;
      var globeData = new Float32Array(GLOBE_TOTAL * 8);
      var goldenAngle = Math.PI * (3 - Math.sqrt(5));
      var gOff = 0;

      var CORE_AMBER = [0.961, 0.651, 0.137]; // #F5A623
      var SOUL_VIOLET = [0.647, 0.706, 0.988]; // #A5B4FC
      var GEAR_SILVER = [0.796, 0.835, 0.882]; // #CBD5E1

      // Portrait-balanced elevated Triad triangle (clears top HUD & bottom-right controls)
      var TRIAD_BRAIN_POS = [0, 56, 4];
      var TRIAD_SOUL_POS = [-40, -20, 8];
      var TRIAD_GEAR_POS = [40, -20, -6];
      var TRIAD_BRAIN_SCALE = 0.43; // ~19.8 world radius
      var TRIAD_SOUL_RADIUS = 16.0;
      var TRIAD_GEAR_RADIUS = 14.2;

      for (var g = 0; g < GLOBE_DOTS; g++) {
        var gy = 1 - (g / (GLOBE_DOTS - 1)) * 2;
        var gr = Math.sqrt(Math.max(0, 1 - gy * gy));
        var gtheta = goldenAngle * g;
        var gWarm = 0.52 + 0.36 * (0.5 + 0.5 * Math.sin(g * 0.73));
        globeData[gOff++] = Math.cos(gtheta) * gr * GLOBE_RADIUS;
        globeData[gOff++] = gy * GLOBE_RADIUS;
        globeData[gOff++] = Math.sin(gtheta) * gr * GLOBE_RADIUS;
        globeData[gOff++] = lerp(PALETTE.coreWhite[0], CORE_AMBER[0], gWarm);
        globeData[gOff++] = lerp(PALETTE.coreWhite[1], CORE_AMBER[1], gWarm);
        globeData[gOff++] = lerp(PALETTE.coreWhite[2], CORE_AMBER[2], gWarm);
        globeData[gOff++] = 2.15;
        globeData[gOff++] = 0.0;
      }

      for (var sw = 0; sw < SWIRL_DOTS; sw++) {
        var tSw = sw / (SWIRL_DOTS - 1);
        var arm = sw % 2;
        var swR = 10 + tSw * 29;
        var swAng = arm * Math.PI + tSw * 4.4 + (rand() - 0.5) * 0.38;
        var swCol = tSw < 0.6 ? CORE_AMBER : PALETTE.sandAmber;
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

      // ── Static Triad Geometry (Soul Wisp/Prism & Gear Octahedron) ────
      // Stride: aBodyId(1) + aLocal(3) + aColor(3) + aSize(1) + aAlpha(1) + aPhase(1) + aMode(1) = 11 floats
      var SOUL_WISP_COUNT = 54;
      var SOUL_RING_COUNT = 64;
      var COMPANION_PT_COUNT = 1 + SOUL_WISP_COUNT + SOUL_RING_COUNT + 1 + 6;
      var companionPtData = new Float32Array(COMPANION_PT_COUNT * 11);
      var cpOff = 0;

      function pushCompanionPt(bodyId, lx, ly, lz, col, size, alpha, phase, mode) {
        companionPtData[cpOff++] = bodyId;
        companionPtData[cpOff++] = lx;
        companionPtData[cpOff++] = ly;
        companionPtData[cpOff++] = lz;
        companionPtData[cpOff++] = col[0];
        companionPtData[cpOff++] = col[1];
        companionPtData[cpOff++] = col[2];
        companionPtData[cpOff++] = size;
        companionPtData[cpOff++] = alpha;
        companionPtData[cpOff++] = phase;
        companionPtData[cpOff++] = mode;
      }

      // Soul (bodyId = 0.0): luminous core glow
      pushCompanionPt(0.0, 0, 0, 0, SOUL_VIOLET, 16.5, 0.86, 0.15, 2.0);

      // Soul floating particle wisp cloud
      for (var wi = 0; wi < SOUL_WISP_COUNT; wi++) {
        var wy = 1 - (wi / (SOUL_WISP_COUNT - 1)) * 2;
        var wrPlane = Math.sqrt(Math.max(0, 1 - wy * wy));
        var wTheta = goldenAngle * wi;
        var wRad = 4.0 + rand() * 7.6;
        pushCompanionPt(
          0.0,
          Math.cos(wTheta) * wrPlane * wRad,
          wy * wRad * 1.15,
          Math.sin(wTheta) * wrPlane * wRad,
          SOUL_VIOLET,
          1.8 + rand() * 1.5,
          0.38 + rand() * 0.44,
          rand(),
          2.0
        );
      }

      // Soul soft concentric orbital ring
      var ringTiltX = 0.48;
      var ringTiltZ = -0.32;
      var cRX = Math.cos(ringTiltX), sRX = Math.sin(ringTiltX);
      var cRZ = Math.cos(ringTiltZ), sRZ = Math.sin(ringTiltZ);
      for (var ri = 0; ri < SOUL_RING_COUNT; ri++) {
        var rAng = (ri / SOUL_RING_COUNT) * Math.PI * 2;
        var rx0 = Math.cos(rAng) * 15.6;
        var rz0 = Math.sin(rAng) * 15.6;
        var ry1 = -rz0 * sRX;
        var rz1 = rz0 * cRX;
        var rx2 = rx0 * cRZ - ry1 * sRZ;
        var ry2 = rx0 * sRZ + ry1 * cRZ;
        pushCompanionPt(0.0, rx2, ry2, rz1, SOUL_VIOLET, 1.55, 0.36, ri / SOUL_RING_COUNT, 3.0);
      }

      // Gear (bodyId = 1.0): pinpoint core + 6 machined octahedron vertices
      var OCT_R = 13.0;
      pushCompanionPt(1.0, 0, 0, 0, [0.94, 0.96, 0.99], 7.4, 0.96, 0.4, 0.0);
      var octRawVerts = [
        [OCT_R, 0, 0],
        [-OCT_R, 0, 0],
        [0, OCT_R, 0],
        [0, -OCT_R, 0],
        [0, 0, OCT_R],
        [0, 0, -OCT_R]
      ];
      for (var ov = 0; ov < octRawVerts.length; ov++) {
        var v = octRawVerts[ov];
        pushCompanionPt(1.0, v[0], v[1], v[2], GEAR_SILVER, 2.8, 0.84, ov * 0.17, 1.0);
      }

      var companionPtBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, companionPtBuf);
      gl.bufferData(gl.ARRAY_BUFFER, companionPtData, gl.STATIC_DRAW);

      // Triad Wireframes: Soul inner diamond prism (12 edges = 24 verts) + Gear octahedron (12 edges = 24 verts) = 48 verts
      // Stride: aBodyId(1) + aLocal(3) + aColor(3) + aAlpha(1) + aSpeed(1) = 9 floats
      var WIRE_VERT_COUNT = 48;
      var wireData = new Float32Array(WIRE_VERT_COUNT * 9);
      var wOff = 0;

      function pushWireEdge(bodyId, a, b, col, alpha, speed) {
        var pts = [a, b];
        for (var k = 0; k < 2; k++) {
          wireData[wOff++] = bodyId;
          wireData[wOff++] = pts[k][0];
          wireData[wOff++] = pts[k][1];
          wireData[wOff++] = pts[k][2];
          wireData[wOff++] = col[0];
          wireData[wOff++] = col[1];
          wireData[wOff++] = col[2];
          wireData[wOff++] = alpha;
          wireData[wOff++] = speed;
        }
      }

      var PRISM_W = 6.8;
      var PRISM_H = 9.8;
      var prismVerts = [
        [PRISM_W, 0, 0],
        [-PRISM_W, 0, 0],
        [0, PRISM_H, 0],
        [0, -PRISM_H, 0],
        [0, 0, PRISM_W],
        [0, 0, -PRISM_W]
      ];
      var octEdgePairs = [
        [2, 0], [2, 1], [2, 4], [2, 5],
        [3, 0], [3, 1], [3, 4], [3, 5],
        [0, 4], [4, 1], [1, 5], [5, 0]
      ];
      for (var ep = 0; ep < octEdgePairs.length; ep++) {
        var pair = octEdgePairs[ep];
        pushWireEdge(
          0.0,
          prismVerts[pair[0]],
          prismVerts[pair[1]],
          SOUL_VIOLET,
          0.42,
          0.16
        );
        pushWireEdge(
          1.0,
          octRawVerts[pair[0]],
          octRawVerts[pair[1]],
          GEAR_SILVER,
          0.78,
          0.24
        );
      }

      var wireBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, wireBuf);
      gl.bufferData(gl.ARRAY_BUFFER, wireData, gl.STATIC_DRAW);

      // Dynamic buffers
      var galaxyBuf = gl.createBuffer();
      var galaxyPointCount = 0;
      var fgStarBuf = gl.createBuffer();
      var skyStarBuf = gl.createBuffer();
      var fgStarArray = new Float32Array(256);
      var skyStarArray = new Float32Array(2048);

      // ── Pooled HTML Labels ───────────────────────────────────────
      var MAX_LABELS = 36;
      var MAX_SKY_LABELS = 6;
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
      var pillarRoots = { core: null, soul: null, gear: null };
      var rootNode = null;

      var activeStage = 'me'; // 'me' | 'triad' | 'galaxies' | 'system' | 'cluster'
      var activeParentId = null;
      var activePillar = null; // 'core' | 'soul' | 'gear' | null

      var triadSplit = 0; // 0 = pure "Me", 1 = full 3-piece Triad
      var triadAnim = {
        active: false,
        from: 0,
        to: 0,
        elapsed: 0,
        duration: 0.65
      };

      var activeAnchor = null;
      var levelBodies = [];
      var skyConstellations = []; // [{ a: body, b: body, stem: string }]
      var selectedEntryId = null;
      var skyFilter = 'all'; // 'all' | 'active' | 'top'

      var SKY_RADIUS = 500;
      var SKY_FOV_WIDE = 72;
      var SKY_FOV_MIN = 18;
      var skyQuat = [0, 0, 0, 1];
      var skyGoalQuat = [0, 0, 0, 1];
      var skyHasGoal = false;
      var skyFov = SKY_FOV_WIDE;
      var skyGoalFov = SKY_FOV_WIDE;
      var skyVelX = 0;
      var skyVelY = 0;
      var skyOverPull = 1.0;
      var skyPinchStartedWide = false;
      var skyLastZoomedIn = false;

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
      var TRIAD_YAW = 0.08;
      var TRIAD_PITCH = 0.14;

      var cam = {
        yaw: TRIAD_YAW,
        pitch: TRIAD_PITCH,
        dist: 248,
        tx: 0,
        ty: 0,
        tz: 0,
        goalYaw: TRIAD_YAW,
        goalPitch: TRIAD_PITCH,
        goalDist: 248,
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
        targetStage: null,
        sceneAlpha: 1
      };

      function getStageDefaultAngles(stage) {
        if (stage === 'me' || stage === 'triad') {
          return { yaw: TRIAD_YAW, pitch: TRIAD_PITCH };
        }
        return { yaw: DEFAULT_YAW, pitch: DEFAULT_PITCH };
      }

      function getTriadPositions() {
        var s = clamp(triadSplit, 0, 1);
        var floatScale = s * s;
        var bFx = Math.sin(totalTime * 0.55) * 1.8 * floatScale;
        var bFy = Math.cos(totalTime * 0.72) * 2.2 * floatScale;
        var bFz = Math.sin(totalTime * 0.45) * 1.6 * floatScale;

        var sFx = Math.cos(totalTime * 0.50 + 2.1) * 2.0 * floatScale;
        var sFy = Math.sin(totalTime * 0.68 + 1.0) * 2.4 * floatScale;
        var sFz = Math.cos(totalTime * 0.48) * 1.8 * floatScale;

        var gFx = Math.sin(totalTime * 0.52 + 4.2) * 1.8 * floatScale;
        var gFy = Math.cos(totalTime * 0.64 + 2.3) * 2.0 * floatScale;
        var gFz = Math.sin(totalTime * 0.46 + 1.5) * 1.6 * floatScale;

        return {
          brain: [
            TRIAD_BRAIN_POS[0] * s + bFx,
            TRIAD_BRAIN_POS[1] * s + bFy,
            TRIAD_BRAIN_POS[2] * s + bFz
          ],
          soul: [
            TRIAD_SOUL_POS[0] * s + sFx,
            TRIAD_SOUL_POS[1] * s + sFy,
            TRIAD_SOUL_POS[2] * s + sFz
          ],
          gear: [
            TRIAD_GEAR_POS[0] * s + gFx,
            TRIAD_GEAR_POS[1] * s + gFy,
            TRIAD_GEAR_POS[2] * s + gFz
          ]
        };
      }

      function getPortraitFactor() {
        return Math.max(1.0, (height / Math.max(width, 1)) * 0.62);
      }

      function updateZoomBounds() {
        MIN_DIST = Math.max(40, baseFitDist * 0.28);
        MAX_DIST = Math.max(1200, baseFitDist * 2.15);
      }

      function resolveStageForParent(parentId, explicitStage) {
        if (!parentId) {
          return explicitStage === 'triad' ? 'triad' : 'me';
        }
        var p = nodesById[parentId];
        if (!p) {
          return explicitStage === 'triad' ? 'triad' : 'me';
        }
        var pillar = p.pillar || 'core';
        var ch = childrenByParent[parentId] || [];
        var hasSubfolders = false;
        for (var i = 0; i < ch.length; i++) {
          if (ch[i].nodeType === 'folder') {
            hasSubfolders = true;
            break;
          }
        }

        if (pillar === 'soul' || pillar === 'gear') {
          if (p.depth === 0) {
            if (ch.length > 0 && !hasSubfolders) {
              return 'cluster';
            }
            return 'system';
          }
          return 'cluster';
        }

        if (p.depth === 0) return 'galaxies';
        if (p.depth === 1) {
          if (ch.length > 0 && !hasSubfolders) {
            return 'cluster';
          }
          return 'system';
        }
        return 'cluster';
      }

      function deriveFranchiseStem(rawTitle) {
        if (!rawTitle || typeof rawTitle !== 'string') return '';
        var s = rawTitle.toLowerCase().trim();
        if (!s) return '';

        // Strip suffix after ':' only when prefix is >= 4 chars (keeps "Re:Zero" intact)
        var searchFrom = 0;
        while (true) {
          var colonIdx = s.indexOf(':', searchFrom);
          if (colonIdx === -1) break;
          var prefix = s.slice(0, colonIdx).trim();
          if (prefix.length >= 4) {
            s = prefix;
            break;
          }
          searchFrom = colonIdx + 1;
        }

        var prev = '';
        while (s !== prev) {
          prev = s;
          s = s.replace(/\\s*[\\(\\[]\\s*(?:tv|ova|ona|movie|specials?|season\\s*\\d+|part\\s*\\d+|\\d{4})\\s*[\\)\\]]\\s*$/i, '');
          s = s.replace(/[\\s:\\-–—]+$/g, '');
          s = s.replace(/\\b\\d+(?:st|nd|rd|th)\\s+season$/i, '');
          s = s.replace(/\\bseason\\s+\\d+$/i, '');
          s = s.replace(/\\bpart\\s+(?:\\d+|i|ii|iii|iv|v)$/i, '');
          s = s.replace(/\\bmovie\\s*\\d*$/i, '');
          s = s.replace(/\\b(?:ovas?|onas?|specials?)$/i, '');
          s = s.replace(/\\s+(?:ii|iii|iv|v)$/i, '');

          var numMatch = s.match(/^(.*\\S)\\s+\\d+$/);
          if (numMatch) {
            var strippedCandidate = numMatch[1]
              .replace(/[!"#$%&'()*+,\\-./:;<=>?@[\\\\\\]^_\`{|}~]/g, ' ')
              .replace(/\\s+/g, ' ')
              .trim();
            if (strippedCandidate.length >= 4) {
              s = numMatch[1];
            }
          }
          s = s.replace(/[\\s:\\-–—.,!/?]+$/g, '');
        }

        s = s
          .replace(/[!"#$%&'()*+,\\-./:;<=>?@[\\\\\\]^_\`{|}~]/g, ' ')
          .replace(/\\s+/g, ' ')
          .trim();
        return s;
      }

      function compareNaturalTitles(a, b) {
        var ta = (a && a.title) || '';
        var tb = (b && b.title) || '';
        try {
          return ta.localeCompare(tb, undefined, { numeric: true, sensitivity: 'base' });
        } catch (e) {
          return ta < tb ? -1 : ta > tb ? 1 : 0;
        }
      }

      function doesNodeMatchFilter(node, filter) {
        if (filter === 'all') return true;
        if (!node || node.nodeType !== 'entry') return false;
        if (filter === 'active') return node.status === 'in_progress';
        if (filter === 'top') {
          return typeof node.rating === 'number' && isFinite(node.rating) && node.rating >= 9;
        }
        return true;
      }

      function getTargetFilterAlpha(body) {
        if (skyFilter === 'all') return 1.0;
        if (body.data.nodeType === 'folder') return 0.34;
        return doesNodeMatchFilter(body.data, skyFilter) ? 1.0 : 0.14;
      }

      function buildStage1GalaxyParticles() {
        var STARS_PER_GALAXY = 200;
        var gCount = levelBodies.length;
        galaxyPointCount = gCount * STARS_PER_GALAXY;
        if (galaxyPointCount === 0) return;

        var gArr = new Float32Array(galaxyPointCount * 13);
        var offset = 0;

        for (var i = 0; i < gCount; i++) {
          var galBody = levelBodies[i];
          var rgb = galBody.rgb;
          var coreTint = PALETTE.coreWhite;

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
        if (activeStage === 'me') {
          return 248 * portraitFactor;
        }
        if (activeStage === 'triad') {
          return 298 * portraitFactor;
        }
        if (activeStage === 'galaxies') {
          return 500 * portraitFactor;
        }
        if (activeStage === 'system') {
          return 460 * portraitFactor;
        }
        return 300;
      }

      function computeSmallArcOffsets(count) {
        var pts = [];
        if (count === 1) {
          pts.push({ ux: 0, uy: 0 });
          return pts;
        }
        if (count === 2) {
          pts.push({ ux: -0.62, uy: -0.24 });
          pts.push({ ux: 0.62, uy: 0.24 });
          return pts;
        }
        if (count === 3) {
          // Scenic asymmetric triangle constellation
          pts.push({ ux: -0.10, uy: 0.68 });
          pts.push({ ux: -0.72, uy: -0.44 });
          pts.push({ ux: 0.72, uy: -0.24 });
          return pts;
        }
        for (var i = 0; i < count; i++) {
          var r = Math.sqrt((i + 0.45) / (count + 0.2));
          var th = goldenAngle * i + 0.4;
          pts.push({
            ux: clamp(r * Math.cos(th), -0.95, 0.95),
            uy: clamp(r * Math.sin(th), -0.95, 0.95)
          });
        }
        // Lightweight repulsion so small-folder anchors never crowd one another
        var minSep = 0.36;
        for (var pass = 0; pass < 24; pass++) {
          for (var a = 0; a < count; a++) {
            for (var b = a + 1; b < count; b++) {
              var dx = pts[b].ux - pts[a].ux;
              var dy = pts[b].uy - pts[a].uy;
              var d = Math.hypot(dx, dy);
              if (d < minSep) {
                var push = (minSep - d) * 0.45;
                var nx = d > 0.001 ? dx / d : (a % 2 === 0 ? 1 : -1);
                var ny = d > 0.001 ? dy / d : 0.5;
                pts[a].ux = clamp(pts[a].ux - nx * push, -0.96, 0.96);
                pts[a].uy = clamp(pts[a].uy - ny * push, -0.96, 0.96);
                pts[b].ux = clamp(pts[b].ux + nx * push, -0.96, 0.96);
                pts[b].uy = clamp(pts[b].uy + ny * push, -0.96, 0.96);
              }
            }
          }
        }
        return pts;
      }

      function buildObservatorySky(children, preserveCamera) {
        skyConstellations = [];
        var childFolders = [];
        var childEntries = [];

        for (var i = 0; i < children.length; i++) {
          if (children[i].nodeType === 'folder') {
            childFolders.push(children[i]);
          } else {
            childEntries.push(children[i]);
          }
        }

        // Group entries by franchise stem (>= 2 members and stem length >= 4)
        var stemBuckets = {};
        var ungroupedEntries = [];

        for (var ei = 0; ei < childEntries.length; ei++) {
          var ent = childEntries[ei];
          var stem = deriveFranchiseStem(ent.title);
          if (stem.length >= 4) {
            if (!stemBuckets[stem]) stemBuckets[stem] = [];
            stemBuckets[stem].push(ent);
          } else {
            ungroupedEntries.push(ent);
          }
        }

        var anchors = [];
        var stemKeys = Object.keys(stemBuckets);
        for (var sk = 0; sk < stemKeys.length; sk++) {
          var key = stemKeys[sk];
          var bucket = stemBuckets[key];
          if (bucket.length >= 2) {
            bucket.sort(compareNaturalTitles);
            anchors.push({
              kind: 'group',
              anchorKey: 'grp:' + key,
              stem: key,
              members: bucket
            });
          } else {
            ungroupedEntries.push(bucket[0]);
          }
        }

        for (var ui = 0; ui < ungroupedEntries.length; ui++) {
          var uEnt = ungroupedEntries[ui];
          anchors.push({
            kind: 'single',
            anchorKey: 'ent:' + uEnt.id,
            node: uEnt
          });
        }

        for (var fi = 0; fi < childFolders.length; fi++) {
          var cFld = childFolders[fi];
          anchors.push({
            kind: 'folder',
            anchorKey: 'fld:' + cFld.id,
            node: cFld
          });
        }

        anchors.sort(function (a, b) {
          var ha = hashIdToSeed(a.anchorKey);
          var hb = hashIdToSeed(b.anchorKey);
          if (ha !== hb) return ha - hb;
          return a.anchorKey < b.anchorKey ? -1 : a.anchorKey > b.anchorKey ? 1 : 0;
        });

        var totalItems = children.length;
        var totalAnchors = anchors.length;
        var isSmallFolder = totalItems > 0 && totalItems <= 24;

        // Forward scenic direction aligned with the tilted Milky Way sky
        var forwardCenter = vecNormalize(0.20, 0.24, -0.95);
        var forwardRightRaw = vecCross(forwardCenter[0], forwardCenter[1], forwardCenter[2], 0, 1, 0);
        var forwardRight = vecNormalize(forwardRightRaw[0], forwardRightRaw[1], forwardRightRaw[2]);
        var forwardUp = vecCross(forwardRight[0], forwardRight[1], forwardRight[2], forwardCenter[0], forwardCenter[1], forwardCenter[2]);

        var smallOffsets = isSmallFolder ? computeSmallArcOffsets(totalAnchors) : null;
        var tSmall = clamp((totalItems - 3) / 21, 0, 1);
        var smallSpanDeg = totalItems <= 1 ? 0 : totalItems === 2 ? 18 : lerp(24, 58, tSmall);
        var halfVertRad = (smallSpanDeg * 0.5 * Math.PI) / 180;
        var aspectApprox = clamp(width / Math.max(1, height), 0.40, 1.2);
        var halfHorizFovRad = Math.atan(Math.tan((SKY_FOV_WIDE * 0.5 * Math.PI) / 180) * aspectApprox);
        var halfHorizRad = Math.min(halfVertRad * 0.85, halfHorizFovRad * 0.72);

        for (var ai = 0; ai < totalAnchors; ai++) {
          var anchor = anchors[ai];
          var ax, ay, az;

          if (isSmallFolder && smallOffsets) {
            var off = smallOffsets[ai];
            var jitterX = (hashIdToSeed(anchor.anchorKey + '_jx') - 0.5) * 0.08;
            var jitterY = (hashIdToSeed(anchor.anchorKey + '_jy') - 0.5) * 0.08;
            var txOff = (off.ux + jitterX) * halfHorizRad;
            var tyOff = (off.uy + jitterY) * halfVertRad;
            var smallDir = vecNormalize(
              forwardCenter[0] + forwardRight[0] * txOff + forwardUp[0] * tyOff,
              forwardCenter[1] + forwardRight[1] * txOff + forwardUp[1] * tyOff,
              forwardCenter[2] + forwardRight[2] * txOff + forwardUp[2] * tyOff
            );
            ax = smallDir[0];
            ay = smallDir[1];
            az = smallDir[2];
          } else {
            var fibY = totalAnchors === 1 ? 0 : 1 - ((ai + 0.5) / totalAnchors) * 2;
            var fibR = Math.sqrt(Math.max(0, 1 - fibY * fibY));
            var fibPhi = goldenAngle * ai;
            ax = Math.cos(fibPhi) * fibR;
            ay = fibY;
            az = Math.sin(fibPhi) * fibR;
          }

          if (anchor.kind === 'group') {
            var members = anchor.members;
            var mLen = members.length;
            var basis = buildTangentBasis(ax, ay, az);
            var rotAngle = hashIdToSeed(anchor.stem) * Math.PI * 2;
            var cosR = Math.cos(rotAngle);
            var sinR = Math.sin(rotAngle);
            var curveSign = hashIdToSeed(anchor.stem + '_c') > 0.5 ? 1 : -1;

            // Keep consecutive star spacing compact and clear inside the sky arc
            var stepDeg = isSmallFolder
              ? clamp(5.2 - mLen * 0.2, 3.4, 5.2)
              : (mLen === 2 ? 5.8 : clamp(6.6 - mLen * 0.22, 3.8, 7.2));
            var stepRad = (stepDeg * Math.PI) / 180;
            var prevBody = null;

            for (var mi = 0; mi < mLen; mi++) {
              var mNode = members[mi];
              var uParam = mi - (mLen - 1) * 0.5;
              var angAlong = uParam * stepRad;
              var angPerp = mLen === 2
                ? 0
                : curveSign * Math.sin(mi * 1.45) * stepRad * 0.48;

              var tCoeff = angAlong * cosR - angPerp * sinR;
              var bCoeff = angAlong * sinR + angPerp * cosR;
              var dir = vecNormalize(
                ax + basis.T[0] * tCoeff + basis.B[0] * bCoeff,
                ay + basis.T[1] * tCoeff + basis.B[1] * bCoeff,
                az + basis.T[2] * tCoeff + basis.B[2] * bCoeff
              );

              var mStyle = resolveObservatoryStarStyle(mNode);
              var mBody = {
                data: mNode,
                wx: dir[0] * SKY_RADIUS,
                wy: dir[1] * SKY_RADIUS,
                wz: dir[2] * SKY_RADIUS,
                nx: dir[0],
                ny: dir[1],
                nz: dir[2],
                rgb: mStyle.rgb,
                starSize: mStyle.size,
                spike: mStyle.spike,
                baseAlpha: mStyle.baseAlpha,
                twinkle: mStyle.twinkle,
                corona: mStyle.corona,
                filterAlpha: 1.0,
                seedVal: hashIdToSeed(mNode.id),
                isFolder: false,
                franchiseStem: anchor.stem
              };
              levelBodies.push(mBody);
              if (prevBody) {
                skyConstellations.push({ a: prevBody, b: mBody, stem: anchor.stem });
              }
              prevBody = mBody;
            }
          } else {
            var sNode = anchor.node;
            var sStyle = resolveObservatoryStarStyle(sNode);
            levelBodies.push({
              data: sNode,
              wx: ax * SKY_RADIUS,
              wy: ay * SKY_RADIUS,
              wz: az * SKY_RADIUS,
              nx: ax,
              ny: ay,
              nz: az,
              rgb: sStyle.rgb,
              starSize: sStyle.size,
              spike: sStyle.spike,
              baseAlpha: sStyle.baseAlpha,
              twinkle: sStyle.twinkle,
              corona: sStyle.corona,
              filterAlpha: 1.0,
              seedVal: hashIdToSeed(sNode.id),
              isFolder: sNode.nodeType === 'folder',
              franchiseStem: null
            });
          }
        }

        // Orient initial sky view cleanly
        if (!preserveCamera) {
          skyFov = SKY_FOV_WIDE;
          skyGoalFov = SKY_FOV_WIDE;
          skyVelX = 0;
          skyVelY = 0;
          skyHasGoal = false;
          skyOverPull = 1.0;

          if (isSmallFolder) {
            skyQuat = quatLookAtDir(forwardCenter[0], forwardCenter[1], forwardCenter[2]);
            skyGoalQuat = skyQuat.slice();
          } else if (levelBodies.length > 0) {
            var hero = levelBodies[0];
            var bestScore = -1;
            for (var hi = 0; hi < levelBodies.length; hi++) {
              var hb = levelBodies[hi];
              var rScore = hb.isFolder
                ? 4
                : (typeof hb.data.rating === 'number' ? hb.data.rating : 0) +
                  (hb.data.status === 'in_progress' ? 1.5 : 0);
              if (rScore > bestScore) {
                bestScore = rScore;
                hero = hb;
              }
            }
            skyQuat = quatLookAtDir(hero.nx, hero.ny, hero.nz);
            skyGoalQuat = skyQuat.slice();
          } else {
            skyQuat = [0, 0, 0, 1];
            skyGoalQuat = [0, 0, 0, 1];
          }
        }
      }

      function emitZoomStateIfNeeded(force) {
        var zoomedIn = activeStage === 'cluster' && (SKY_FOV_WIDE / Math.max(1, skyFov)) >= 1.35;
        if (force || zoomedIn !== skyLastZoomedIn) {
          skyLastZoomedIn = zoomedIn;
          postToRN({ type: 'ZOOM_STATE', zoomedIn: zoomedIn });
        }
      }

      function applyActiveLevel(targetParentId, notifyRN, isDataRefresh, explicitStage) {
        var nextStage = resolveStageForParent(targetParentId, explicitStage);
        var sameObservatoryLevel = Boolean(
          isDataRefresh &&
          targetParentId !== null &&
          targetParentId === activeParentId &&
          nextStage === 'cluster' &&
          activeStage === 'cluster'
        );

        activeParentId = targetParentId;
        activeStage = nextStage;
        var activeNode = targetParentId ? nodesById[targetParentId] : null;
        activePillar = activeNode ? (activeNode.pillar || 'core') : null;

        if (!isDataRefresh) {
          if (activeStage === 'me') {
            triadSplit = 0;
            triadAnim.active = false;
          } else if (activeStage === 'triad') {
            triadSplit = 1;
            triadAnim.active = false;
          }
        }

        if (!sameObservatoryLevel) {
          selectedEntryId = null;
          skyFilter = 'all';
        } else if (selectedEntryId && !nodesById[selectedEntryId]) {
          selectedEntryId = null;
        }
        activeAnchor = null;
        levelBodies = [];
        skyConstellations = [];
        galaxyPointCount = 0;

        if (activeStage === 'galaxies' && overlayCtx) {
          overlayCtx.clearRect(0, 0, width, height);
        }

        if (!rootNode) {
          baseFitDist = 248 * getPortraitFactor();
          updateZoomBounds();
          emitZoomStateIfNeeded(true);
          if (notifyRN) {
            postToRN({
              type: 'LEVEL_CHANGED',
              stage: activeStage === 'triad' ? 'triad' : 'me',
              activeParentId: null,
              activePillar: null
            });
          }
          return;
        }

        if (activeStage === 'me' || activeStage === 'triad') {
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
          var galaxies = childrenByParent[activeParentId || rootNode.id] || [];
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
              localTiltX: 0.44 + Math.sin(gIdx * 1.7) * 0.34,
              localTiltZ: Math.cos(gIdx * 2.1) * 0.38,
              seedVal: hashIdToSeed(gal.id)
            });
          }

          buildStage1GalaxyParticles();
        } else if (activeStage === 'system') {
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
              hitRadius: 42,
              rgb: resolveRefinedRgb(starNode, sIdx),
              focusAlpha: 1,
              isStar: true,
              starSize: 28 + massBoost * 1.65,
              seedVal: sSeed
            });
          }
        } else {
          var children = childrenByParent[activeParentId] || [];
          buildObservatorySky(children, sameObservatoryLevel);
        }

        baseFitDist = computeStageDefaultDist();
        updateZoomBounds();
        syncCameraMatrices();
        emitZoomStateIfNeeded(true);

        if (notifyRN) {
          postToRN({
            type: 'LEVEL_CHANGED',
            stage: activeStage,
            activeParentId: activeParentId,
            activePillar: activePillar
          });
        }
      }

      var zoomCooldownUntil = 0;
      var pinchTransitionLocked = false;

      function markZoomCooldown() {
        zoomCooldownUntil = performance.now() + 750;
      }

      function startTriadSplit(fromPinch) {
        if (transition.mode !== 'idle') return;
        if (activeStage === 'triad' && !triadAnim.active) return;
        if (fromPinch) pinchTransitionLocked = true;
        selectedEntryId = null;
        markZoomCooldown();
        activeStage = 'triad';
        activeParentId = null;
        activePillar = null;
        triadAnim.active = true;
        triadAnim.from = triadSplit;
        triadAnim.to = 1;
        triadAnim.elapsed = 0;
        triadAnim.duration = 0.65;

        baseFitDist = computeStageDefaultDist();
        updateZoomBounds();
        var ang = getStageDefaultAngles('triad');
        cam.goalYaw = ang.yaw;
        cam.goalPitch = ang.pitch;
        cam.goalDist = baseFitDist;
        cam.goalTx = 0;
        cam.goalTy = 0;
        cam.goalTz = 0;
        cam.velYaw = 0;
        cam.velPitch = 0;

        postToRN({
          type: 'LEVEL_CHANGED',
          stage: 'triad',
          activeParentId: null,
          activePillar: null
        });
      }

      function startTriadMerge(fromPinch) {
        if (transition.mode !== 'idle') return;
        if (activeStage === 'me' && !triadAnim.active) return;
        if (fromPinch) pinchTransitionLocked = true;
        selectedEntryId = null;
        markZoomCooldown();
        activeStage = 'me';
        activeParentId = null;
        activePillar = null;
        triadAnim.active = true;
        triadAnim.from = triadSplit;
        triadAnim.to = 0;
        triadAnim.elapsed = 0;
        triadAnim.duration = 0.65;

        baseFitDist = computeStageDefaultDist();
        updateZoomBounds();
        var ang = getStageDefaultAngles('me');
        cam.goalYaw = ang.yaw;
        cam.goalPitch = ang.pitch;
        cam.goalDist = baseFitDist;
        cam.goalTx = 0;
        cam.goalTy = 0;
        cam.goalTz = 0;
        cam.velYaw = 0;
        cam.velPitch = 0;

        postToRN({
          type: 'LEVEL_CHANGED',
          stage: 'me',
          activeParentId: null,
          activePillar: null
        });
      }

      function startDiveTransition(targetParentId, focusX, focusY, focusZ, fromPinch) {
        if (transition.mode !== 'idle' || triadAnim.active) return;
        if (fromPinch) pinchTransitionLocked = true;
        selectedEntryId = null;
        markZoomCooldown();
        transition.mode = 'outro';
        transition.elapsed = 0;
        transition.duration = 0.20;
        transition.direction = 'in';
        transition.targetParentId = targetParentId;
        transition.targetStage = null;

        if (activeStage !== 'cluster') {
          cam.goalTx = focusX;
          cam.goalTy = focusY;
          cam.goalTz = focusZ;
          cam.goalDist = Math.max(36, cam.dist * 0.28);
          cam.velYaw = 0;
          cam.velPitch = 0;
        } else {
          skyGoalFov = Math.max(SKY_FOV_MIN, skyFov * 0.65);
          skyVelX = 0;
          skyVelY = 0;
        }
      }

      function startWarpOutTransition(targetParentId, targetStage, fromPinch) {
        if (transition.mode !== 'idle' || triadAnim.active) return;
        if (fromPinch) pinchTransitionLocked = true;
        selectedEntryId = null;
        markZoomCooldown();
        transition.mode = 'outro';
        transition.elapsed = 0;
        transition.duration = 0.20;
        transition.direction = 'out';
        transition.targetParentId = targetParentId;
        transition.targetStage = targetStage || null;

        if (activeStage !== 'cluster') {
          cam.goalTx = 0;
          cam.goalTy = 0;
          cam.goalTz = 0;
          cam.goalDist = clamp(cam.dist * 1.65, MIN_DIST, MAX_DIST);
          cam.velYaw = 0;
          cam.velPitch = 0;
        } else {
          skyGoalFov = 84;
          skyVelX = 0;
          skyVelY = 0;
        }
      }

      function getParentUpTarget() {
        if (activeStage === 'me') return null;
        if (activeStage === 'triad') return { stage: 'me', parentId: null };
        var curParent = activeParentId ? nodesById[activeParentId] : null;
        if (!curParent || curParent.depth === 0 || !curParent.parentId) {
          return { stage: 'triad', parentId: null };
        }
        return { stage: null, parentId: curParent.parentId };
      }

      function findTriadPillarNearestPoint(refX, refY, maxDist) {
        var pos = getTriadPositions();
        var items = [
          { pillar: 'core', pos: pos.brain },
          { pillar: 'soul', pos: pos.soul },
          { pillar: 'gear', pos: pos.gear }
        ];
        var best = null;
        var bestDist = maxDist !== undefined ? maxDist : Infinity;
        for (var i = 0; i < items.length; i++) {
          var it = items[i];
          var root = pillarRoots[it.pillar];
          if (!root) continue;
          var proj = projectWorldPoint(it.pos[0], it.pos[1], it.pos[2]);
          if (!proj) continue;
          var d = Math.hypot(refX - proj.sx, refY - proj.sy);
          if (d < bestDist) {
            bestDist = d;
            best = { pillar: it.pillar, root: root, pos: it.pos, proj: proj };
          }
        }
        return best;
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
        if (transition.mode !== 'idle' || triadAnim.active || pinchTransitionLocked) return;
        if (performance.now() < zoomCooldownUntil) return;
        if (activeStage === 'cluster') return;

        var isPinching = gesture.mode === 'pinch';

        if (activeStage === 'me') {
          if (cam.dist < baseFitDist * 0.80) {
            startTriadSplit(isPinching);
          }
          return;
        }

        if (activeStage === 'triad') {
          if (cam.dist > baseFitDist * 1.28) {
            startTriadMerge(isPinching);
            return;
          }
          if (cam.dist < baseFitDist * 0.68) {
            var nearestTriad = findTriadPillarNearestPoint(width * 0.5, height * 0.5);
            if (nearestTriad) {
              startDiveTransition(
                nearestTriad.root.id,
                nearestTriad.pos[0],
                nearestTriad.pos[1],
                nearestTriad.pos[2],
                isPinching
              );
            }
          }
          return;
        }

        var diveThreshold = baseFitDist * 0.56;
        var exitThreshold = baseFitDist * 1.48;

        if (cam.dist > exitThreshold) {
          if (selectedEntryId) {
            clearSelection(true);
          }
          var up = getParentUpTarget();
          if (up) {
            startWarpOutTransition(up.parentId, up.stage, isPinching);
          }
          return;
        }

        if (!selectedEntryId && cam.dist < diveThreshold) {
          var allowFallback = activeStage === 'galaxies' || activeStage === 'system';
          var targetFolder = findFolderNearestScreenCenter(allowFallback);
          if (targetFolder) {
            startDiveTransition(
              targetFolder.data.id,
              targetFolder.wx,
              targetFolder.wy,
              targetFolder.wz,
              isPinching
            );
          }
        }
      }

      var hasInitialData = false;

      function setUniverseNodes(rawNodes) {
        nodesById = {};
        childrenByParent = {};
        pillarRoots = { core: null, soul: null, gear: null };
        rootNode = null;
        rawNodesList = Array.isArray(rawNodes) ? rawNodes : [];

        for (var i = 0; i < rawNodesList.length; i++) {
          var n = rawNodesList[i];
          var pKey = n.pillar === 'soul' || n.pillar === 'gear' ? n.pillar : 'core';
          n.pillar = pKey;
          nodesById[n.id] = n;
          if (n.depth === 0 || !n.parentId) {
            if (!pillarRoots[pKey]) pillarRoots[pKey] = n;
          } else {
            if (!childrenByParent[n.parentId]) childrenByParent[n.parentId] = [];
            childrenByParent[n.parentId].push(n);
          }
        }
        rootNode = pillarRoots.core || pillarRoots.soul || pillarRoots.gear || rawNodesList[0] || null;

        if (activeParentId && !nodesById[activeParentId]) {
          activeParentId = null;
          if (activeStage !== 'me') {
            activeStage = 'triad';
            triadSplit = 1;
            triadAnim.active = false;
          }
        }

        var prevFit = baseFitDist;
        var keepExplicitStage = activeParentId === null ? activeStage : null;
        applyActiveLevel(activeParentId, true, true, keepExplicitStage);
        if (!hasInitialData && rawNodesList.length > 0 && (activeStage === 'me' || activeStage === 'triad')) {
          hasInitialData = true;
          cam.dist = baseFitDist;
          cam.goalDist = baseFitDist;
          syncCameraMatrices();
        } else if (activeStage !== 'cluster' && !triadAnim.active && (Math.abs(cam.goalDist - prevFit) < 2 || cam.dist === prevFit)) {
          cam.dist = baseFitDist;
          cam.goalDist = baseFitDist;
          syncCameraMatrices();
        }
      }

      function focusStar(body) {
        selectedEntryId = body.data.id;
        skyGoalQuat = quatAlignForward(skyQuat, body.wx, body.wy, body.wz);
        skyHasGoal = true;
        skyVelX = 0;
        skyVelY = 0;
        postToRN({ type: 'SELECT_STAR', nodeId: body.data.id });
      }

      function focusEntry(entryBody) {
        selectedEntryId = entryBody.data.id;
        cam.goalTx = entryBody.wx;
        cam.goalTy = entryBody.wy;
        cam.goalTz = entryBody.wz;
        cam.goalDist = clamp(Math.min(cam.goalDist, baseFitDist * 0.68), MIN_DIST, MAX_DIST);
        cam.velYaw = 0;
        cam.velPitch = 0;
        postToRN({ type: 'SELECT_STAR', nodeId: entryBody.data.id });
      }

      function clearSelection(notifyRN) {
        selectedEntryId = null;
        if (activeStage !== 'cluster') {
          cam.goalTx = 0;
          cam.goalTy = 0;
          cam.goalTz = 0;
        }
        if (notifyRN) {
          postToRN({ type: 'CLEAR_SELECTION' });
        }
      }

      function resetCamera(clearSel) {
        if (activeStage === 'cluster') {
          skyGoalFov = SKY_FOV_WIDE;
          skyOverPull = 1.0;
          skyHasGoal = false;
          if (clearSel) {
            selectedEntryId = null;
          }
          return;
        }
        var ang = getStageDefaultAngles(activeStage);
        cam.goalYaw = ang.yaw;
        cam.goalPitch = ang.pitch;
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
        var pCore = projectWorldPoint(0, 0, 0);
        if (!pCore) return false;
        var fovRad = (46 * Math.PI) / 180;
        var projScaleY = 1.0 / Math.tan(fovRad * 0.5);
        var meScreenRadius = (GLOBE_RADIUS * projScaleY / Math.max(1, pCore.w)) * (height * 0.5);
        var hitRadius = Math.max(meScreenRadius * 1.25, 95);
        if (Math.hypot(sx - pCore.sx, sy - pCore.sy) <= hitRadius) {
          return true;
        }
        var labelCenterY = pCore.sy + meScreenRadius + 15;
        return Math.abs(sx - pCore.sx) <= 60 && Math.abs(sy - labelCenterY) <= 26;
      }

      function getTriadTapTarget(sx, sy) {
        syncCameraMatrices();
        var pos = getTriadPositions();
        var fovRad = (46 * Math.PI) / 180;
        var projScaleY = 1.0 / Math.tan(fovRad * 0.5);
        var candidates = [
          { pillar: 'core', pos: pos.brain, worldR: GLOBE_RADIUS * TRIAD_BRAIN_SCALE },
          { pillar: 'soul', pos: pos.soul, worldR: TRIAD_SOUL_RADIUS },
          { pillar: 'gear', pos: pos.gear, worldR: TRIAD_GEAR_RADIUS }
        ];
        var best = null;
        var bestScore = Infinity;

        for (var i = 0; i < candidates.length; i++) {
          var c = candidates[i];
          var p = projectWorldPoint(c.pos[0], c.pos[1], c.pos[2]);
          if (!p) continue;
          var screenR = (c.worldR * projScaleY / Math.max(1, p.w)) * (height * 0.5);
          var hitR = Math.max(screenR * 1.35, 52);
          var dBody = Math.hypot(sx - p.sx, sy - p.sy);
          var labelCenterY = p.sy + screenR + 15;
          var hitsLabel = Math.abs(sx - p.sx) <= 56 && Math.abs(sy - labelCenterY) <= 24;
          if (dBody <= hitR || hitsLabel) {
            var score = (dBody <= hitR ? dBody : Math.hypot(sx - p.sx, sy - labelCenterY)) + p.ndcZ * 4;
            if (score < bestScore) {
              bestScore = score;
              best = { pillar: c.pillar, pos: c.pos };
            }
          }
        }
        return best;
      }

      function handleTapAt(sx, sy) {
        if (transition.mode !== 'idle' || triadAnim.active) return;

        if (activeStage === 'me') {
          syncCameraMatrices();
          if (isStage0CoreHit(sx, sy)) {
            startTriadSplit(false);
          }
          return;
        }

        if (activeStage === 'triad') {
          var hit = getTriadTapTarget(sx, sy);
          if (hit) {
            var targetRoot = pillarRoots[hit.pillar];
            if (targetRoot) {
              startDiveTransition(
                targetRoot.id,
                hit.pos[0],
                hit.pos[1],
                hit.pos[2],
                false
              );
            }
          }
          return;
        }

        if (activeStage === 'cluster') {
          syncCameraMatrices();
          var bestStar = null;
          var bestStarScore = Infinity;
          var PICK_RADIUS = 32;

          for (var si = 0; si < levelBodies.length; si++) {
            var sb = levelBodies[si];
            var sProj = projectWorldPoint(sb.wx, sb.wy, sb.wz);
            if (!sProj) continue;
            if (sProj.sx < -24 || sProj.sx > width + 24 || sProj.sy < -24 || sProj.sy > height + 24) {
              continue;
            }
            var dist2D = Math.hypot(sx - sProj.sx, sy - sProj.sy);
            if (dist2D <= PICK_RADIUS) {
              var matchBoost = (skyFilter === 'all' || doesNodeMatchFilter(sb.data, skyFilter) || sb.isFolder) ? 0 : 12;
              var score = dist2D + matchBoost;
              if (score < bestStarScore) {
                bestStarScore = score;
                bestStar = sb;
              }
            }
          }

          if (bestStar) {
            if (bestStar.data.nodeType === 'folder') {
              startDiveTransition(bestStar.data.id, bestStar.wx, bestStar.wy, bestStar.wz, false);
            } else {
              focusStar(bestStar);
            }
          } else if (selectedEntryId) {
            clearSelection(true);
          } else {
            postToRN({ type: 'CLEAR_SELECTION' });
          }
          return;
        }

        // Stages 2 & 3 (galaxies / system)
        var bestBody = null;
        var bestScore = Infinity;

        for (var i = 0; i < levelBodies.length; i++) {
          var b = levelBodies[i];
          var proj = projectWorldPoint(b.wx, b.wy, b.wz);
          if (!proj) continue;
          var d2 = Math.hypot(sx - proj.sx, sy - proj.sy);
          var maxHit = b.hitRadius || 36;
          if (d2 <= maxHit) {
            var sc = d2 + proj.ndcZ * 4;
            if (sc < bestScore) {
              bestScore = sc;
              bestBody = b;
            }
          }
        }

        if (bestBody) {
          if (bestBody.data.nodeType === 'folder') {
            startDiveTransition(bestBody.data.id, bestBody.wx, bestBody.wy, bestBody.wz, false);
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
          skyVelX = 0;
          skyVelY = 0;
          skyHasGoal = false;
        } else if (e.touches.length >= 2) {
          gesture.mode = 'pinch';
          gesture.hadMulti = true;
          gesture.pinchDist = Math.max(10, touchDistance(e.touches[0], e.touches[1]));
          cam.velYaw = 0;
          cam.velPitch = 0;
          skyVelX = 0;
          skyVelY = 0;
          skyHasGoal = false;
          skyOverPull = 1.0;
          skyPinchStartedWide = skyGoalFov >= SKY_FOV_WIDE - 0.5;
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

          if (activeStage === 'cluster') {
            var fovRad = (skyFov * Math.PI) / 180;
            var angPerPx = (2.3 * Math.tan(fovRad * 0.5)) / Math.max(height, 300);
            var dAngX = dy * angPerPx;
            var dAngY = dx * angPerPx;
            var totalAng = Math.hypot(dAngX, dAngY);
            if (totalAng > 0.00001) {
              var qStep = quatFromAxisAngle(dAngX, dAngY, 0, totalAng);
              skyQuat = quatNormalize(quatMul(skyQuat, qStep));
              skyVelX = clamp(dAngX, -0.14, 0.14);
              skyVelY = clamp(dAngY, -0.14, 0.14);
            }
          } else {
            var dYaw = -dx * 0.0062;
            var dPitch = dy * 0.0056;
            cam.goalYaw += dYaw;
            cam.yaw = cam.goalYaw;
            cam.goalPitch = clamp(cam.goalPitch + dPitch, -1.28, 1.28);
            cam.pitch = cam.goalPitch;
            cam.velYaw = dYaw;
            cam.velPitch = dPitch;
          }
        } else if (e.touches.length >= 2) {
          gesture.mode = 'pinch';
          gesture.hadMulti = true;
          var nd = Math.max(10, touchDistance(e.touches[0], e.touches[1]));
          var pinchDelta = nd - gesture.pinchDist;
          var ratio = gesture.pinchDist / nd;
          gesture.pinchDist = nd;

          // Pinch-overshoot guard: block pinch zoom/transitions until animation completes & fingers lift
          if (transition.mode !== 'idle' || triadAnim.active || pinchTransitionLocked) {
            return;
          }

          if (activeStage === 'cluster') {
            if (ratio < 1) {
              skyOverPull = 1.0;
              skyPinchStartedWide = false;
              skyGoalFov = clamp(skyGoalFov * ratio, SKY_FOV_MIN, SKY_FOV_WIDE);
              skyFov = skyGoalFov;
            } else if (ratio > 1) {
              if (skyGoalFov < SKY_FOV_WIDE - 0.5) {
                skyGoalFov = clamp(skyGoalFov * ratio, SKY_FOV_MIN, SKY_FOV_WIDE);
                skyFov = skyGoalFov;
              } else if (skyPinchStartedWide && performance.now() >= zoomCooldownUntil) {
                skyOverPull = clamp(skyOverPull * ratio, 1.0, 1.8);
                skyGoalFov = clamp(SKY_FOV_WIDE + (skyOverPull - 1.0) * 18, SKY_FOV_WIDE, 80);
                skyFov = skyGoalFov;
                if (skyOverPull >= 1.38) {
                  if (selectedEntryId) {
                    clearSelection(true);
                  }
                  var upSky = getParentUpTarget();
                  if (upSky) {
                    startWarpOutTransition(upSky.parentId, upSky.stage, true);
                  }
                }
              }
            }
            return;
          }

          var nextDist = clamp(cam.goalDist * ratio, MIN_DIST, MAX_DIST);
          cam.goalDist = nextDist;
          cam.dist = nextDist;

          if (pinchDelta > 0 && activeStage === 'triad') {
            var tMid0 = getTouchCanvasPos(e.touches[0]);
            var tMid1 = getTouchCanvasPos(e.touches[1]);
            var tMidX = (tMid0.x + tMid1.x) * 0.5;
            var tMidY = (tMid0.y + tMid1.y) * 0.5;
            var steerPillar = findTriadPillarNearestPoint(tMidX, tMidY, 175);
            if (steerPillar) {
              cam.goalTx = lerp(cam.goalTx, steerPillar.pos[0], 0.08);
              cam.goalTy = lerp(cam.goalTy, steerPillar.pos[1], 0.08);
              cam.goalTz = lerp(cam.goalTz, steerPillar.pos[2], 0.08);
            }
          } else if (pinchDelta > 0 && (activeStage === 'galaxies' || activeStage === 'system')) {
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
        if (e.touches.length < 2) {
          pinchTransitionLocked = false;
        }
        if (e.touches.length === 1) {
          var remPos = getTouchCanvasPos(e.touches[0]);
          gesture.mode = 'orbit';
          gesture.lastX = remPos.x;
          gesture.lastY = remPos.y;
          gesture.hadMulti = true;
          cam.velYaw = 0;
          cam.velPitch = 0;
          skyVelX = 0;
          skyVelY = 0;
          skyOverPull = 1.0;
          if (activeStage === 'cluster' && skyGoalFov > SKY_FOV_WIDE) {
            skyGoalFov = SKY_FOV_WIDE;
          }
          return;
        }

        if (e.touches.length === 0) {
          isTouching = false;
          skyOverPull = 1.0;
          if (activeStage === 'cluster' && transition.mode === 'idle' && skyGoalFov > SKY_FOV_WIDE) {
            skyGoalFov = SKY_FOV_WIDE;
          }

          var elapsed = performance.now() - gesture.startTime;
          var isEntryStage = activeStage === 'me' || activeStage === 'triad';
          var tapMove = isEntryStage ? gesture.maxOffset : gesture.movedDist;
          var maxTapMove = isEntryStage ? 14 : 10;
          var maxTapMs = isEntryStage ? 400 : 320;

          if (!gesture.hadMulti && tapMove < maxTapMove && elapsed < maxTapMs) {
            var now = performance.now();
            var tx = gesture.startX;
            var ty = gesture.startY;
            var dTapDist = Math.hypot(tx - lastTapX, ty - lastTapY);

            var immediateHit =
              (activeStage === 'me' && (syncCameraMatrices(), isStage0CoreHit(tx, ty))) ||
              (activeStage === 'triad' && getTriadTapTarget(tx, ty) !== null);

            if (immediateHit || activeStage === 'cluster') {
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
        pinchTransitionLocked = false;
        gesture.mode = 'none';
        cam.velYaw = 0;
        cam.velPitch = 0;
        skyVelX = 0;
        skyVelY = 0;
        skyOverPull = 1.0;
        if (activeStage === 'cluster' && transition.mode === 'idle' && skyGoalFov > SKY_FOV_WIDE) {
          skyGoalFov = SKY_FOV_WIDE;
        }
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
        } else if (msg.type === 'SET_FILTER') {
          var nextFilter = msg.filter === 'active' || msg.filter === 'top' ? msg.filter : 'all';
          skyFilter = nextFilter;
          if (selectedEntryId && activeStage === 'cluster' && nextFilter !== 'all') {
            var selNode = nodesById[selectedEntryId];
            if (!doesNodeMatchFilter(selNode, nextFilter)) {
              clearSelection(true);
            }
          }
        } else if (msg.type === 'ZOOM_IN') {
          if (transition.mode === 'idle' && !triadAnim.active) {
            if (activeStage === 'cluster') {
              skyGoalFov = clamp(skyGoalFov / 1.32, SKY_FOV_MIN, SKY_FOV_WIDE);
            } else {
              cam.goalDist = clamp(cam.goalDist / 1.32, MIN_DIST, MAX_DIST);
            }
          }
        } else if (msg.type === 'ZOOM_OUT') {
          if (transition.mode === 'idle' && !triadAnim.active) {
            if (activeStage === 'cluster') {
              if (skyGoalFov >= SKY_FOV_WIDE - 0.5) {
                if (selectedEntryId) {
                  clearSelection(true);
                }
                var upBtn = getParentUpTarget();
                if (upBtn) {
                  startWarpOutTransition(upBtn.parentId, upBtn.stage, false);
                }
              } else {
                skyGoalFov = clamp(skyGoalFov * 1.32, SKY_FOV_MIN, SKY_FOV_WIDE);
              }
            } else {
              cam.goalDist = clamp(cam.goalDist * 1.32, MIN_DIST, MAX_DIST);
            }
          }
        } else if (msg.type === 'RESET_CAMERA') {
          resetCamera(true);
        } else if (msg.type === 'CLEAR_SELECTION') {
          clearSelection(false);
        } else if (msg.type === 'NAVIGATE_TO_LEVEL') {
          var targetId = msg.parentId || null;
          var explicitStage = msg.stage === 'triad' ? 'triad' : msg.stage === 'me' ? 'me' : null;
          var targetStage = resolveStageForParent(targetId, explicitStage);
          if (
            targetId === activeParentId &&
            targetStage === activeStage &&
            transition.mode === 'idle' &&
            !triadAnim.active
          ) {
            return;
          }

          if (transition.mode === 'idle') {
            if (activeStage === 'me' && targetStage === 'triad' && !targetId) {
              startTriadSplit(false);
              return;
            }
            if (activeStage === 'triad' && targetStage === 'me' && !targetId) {
              startTriadMerge(false);
              return;
            }
          }

          var stageRank = { me: 0, triad: 1, galaxies: 2, system: 3, cluster: 4 };
          var curRank = stageRank[activeStage] !== undefined ? stageRank[activeStage] : 0;
          var nextRank = stageRank[targetStage] !== undefined ? stageRank[targetStage] : 0;
          if (transition.mode !== 'idle' || triadAnim.active) {
            transition.mode = 'idle';
            transition.sceneAlpha = 1;
            triadAnim.active = false;
            markZoomCooldown();
            applyActiveLevel(targetId, true, false, explicitStage);
            resetCamera(true);
          } else if (nextRank < curRank) {
            startWarpOutTransition(targetId, explicitStage, false);
          } else {
            startDiveTransition(targetId, 0, 0, 0, false);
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

        // 1. Warp Transition & Triad Split/Merge Choreography
        if (triadAnim.active) {
          triadAnim.elapsed += dt;
          var tSp = clamp(triadAnim.elapsed / triadAnim.duration, 0, 1);
          triadSplit = lerp(triadAnim.from, triadAnim.to, easeOutCubic(tSp));
          if (tSp >= 1) {
            triadSplit = triadAnim.to;
            triadAnim.active = false;
            markZoomCooldown();
          }
        }

        if (transition.mode === 'outro') {
          transition.elapsed += dt;
          var tOut = clamp(transition.elapsed / transition.duration, 0, 1);
          transition.sceneAlpha = 1 - easeInCubic(tOut);

          if (tOut >= 1) {
            applyActiveLevel(transition.targetParentId, true, false, transition.targetStage);
            if (activeStage !== 'cluster') {
              var nextAngles = getStageDefaultAngles(activeStage);
              cam.tx = 0;
              cam.ty = 0;
              cam.tz = 0;
              cam.goalTx = 0;
              cam.goalTy = 0;
              cam.goalTz = 0;
              cam.yaw = nextAngles.yaw;
              cam.goalYaw = nextAngles.yaw;
              cam.pitch = nextAngles.pitch;
              cam.goalPitch = nextAngles.pitch;
              cam.dist =
                transition.direction === 'in'
                  ? clamp(baseFitDist * 1.35, MIN_DIST, MAX_DIST)
                  : clamp(baseFitDist * 0.68, MIN_DIST, MAX_DIST);
              cam.goalDist = baseFitDist;
            } else {
              skyFov = transition.direction === 'in' ? 84 : 52;
              skyGoalFov = SKY_FOV_WIDE;
            }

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

        // 2. Smooth drift / time
        var targetDrift = (isTouching || selectedEntryId !== null) ? 0 : 1;
        driftFactor = lerp(driftFactor, targetDrift, 1 - Math.exp(-6 * dt));
        driftTime += dt * driftFactor;
        totalTime += dt;
        globeAngle += dt * 0.13;
        spinTime += dt * 0.16 * driftFactor;

        // 3. Camera updates & inertia
        var camSpeed = transition.mode !== 'idle' ? 12 : 9;
        var ease = 1 - Math.exp(-camSpeed * dt);

        if (activeStage === 'cluster') {
          if (!isTouching && gesture.mode !== 'orbit' && transition.mode === 'idle') {
            var frameScale = dt * 60;
            var damp = Math.pow(0.92, frameScale);
            if (Math.abs(skyVelX) > 0.00008 || Math.abs(skyVelY) > 0.00008) {
              var iAngX = skyVelX * frameScale;
              var iAngY = skyVelY * frameScale;
              var iTotal = Math.hypot(iAngX, iAngY);
              if (iTotal > 0.00001) {
                var qInertia = quatFromAxisAngle(iAngX, iAngY, 0, iTotal);
                skyQuat = quatNormalize(quatMul(skyQuat, qInertia));
              }
              skyVelX *= damp;
              skyVelY *= damp;
            } else {
              skyVelX = 0;
              skyVelY = 0;
            }
          }

          if (skyHasGoal && !isTouching && transition.mode === 'idle') {
            var slerpT = 1 - Math.exp(-7.5 * dt);
            skyQuat = quatSlerp(skyQuat, skyGoalQuat, slerpT);
            var qDot = Math.abs(
              skyQuat[0] * skyGoalQuat[0] +
              skyQuat[1] * skyGoalQuat[1] +
              skyQuat[2] * skyGoalQuat[2] +
              skyQuat[3] * skyGoalQuat[3]
            );
            if (qDot > 0.99992) {
              skyQuat = skyGoalQuat.slice();
              skyHasGoal = false;
            }
          }

          if (gesture.mode !== 'pinch') {
            skyFov = lerp(skyFov, skyGoalFov, ease);
          }
          emitZoomStateIfNeeded(false);
        } else {
          if (!isTouching && gesture.mode !== 'orbit' && transition.mode === 'idle') {
            if (Math.abs(cam.velYaw) > 0.0001 || Math.abs(cam.velPitch) > 0.0001) {
              cam.goalYaw += cam.velYaw;
              cam.goalPitch = clamp(cam.goalPitch + cam.velPitch, -1.28, 1.28);
              cam.velYaw *= 0.91;
              cam.velPitch *= 0.91;
            }
          }

          cam.yaw = lerp(cam.yaw, cam.goalYaw, ease);
          cam.pitch = lerp(cam.pitch, cam.goalPitch, ease);
          cam.dist = lerp(cam.dist, cam.goalDist, ease);
          cam.tx = lerp(cam.tx, cam.goalTx, ease);
          cam.ty = lerp(cam.ty, cam.goalTy, ease);
          cam.tz = lerp(cam.tz, cam.goalTz, ease);
        }

        var projScaleY = syncCameraMatrices();
        checkZoomThresholds();

        gl.clearColor(0.016, 0.020, 0.039, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);

        var sceneAlpha = transition.sceneAlpha;

        // ── Draw Call 1: Ambient Deep Sky & Milky Way Dust Band ──────
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.useProgram(starProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
        gl.enableVertexAttribArray(starLoc.aPos);
        gl.enableVertexAttribArray(starLoc.aColor);
        gl.enableVertexAttribArray(starLoc.aSize);
        gl.enableVertexAttribArray(starLoc.aAlpha);
        gl.enableVertexAttribArray(starLoc.aDust);
        gl.vertexAttribPointer(starLoc.aPos, 3, gl.FLOAT, false, 36, 0);
        gl.vertexAttribPointer(starLoc.aColor, 3, gl.FLOAT, false, 36, 12);
        gl.vertexAttribPointer(starLoc.aSize, 1, gl.FLOAT, false, 36, 24);
        gl.vertexAttribPointer(starLoc.aAlpha, 1, gl.FLOAT, false, 36, 28);
        gl.vertexAttribPointer(starLoc.aDust, 1, gl.FLOAT, false, 36, 32);
        gl.uniformMatrix4fv(starLoc.uRotProj, false, matRotProj);
        gl.uniform1f(starLoc.uDpr, dpr);
        gl.uniform1f(starLoc.uMaxPt, maxPointSize);
        gl.drawArrays(gl.POINTS, 0, TOTAL_BG_COUNT);
        gl.disableVertexAttribArray(starLoc.aPos);
        gl.disableVertexAttribArray(starLoc.aColor);
        gl.disableVertexAttribArray(starLoc.aSize);
        gl.disableVertexAttribArray(starLoc.aAlpha);
        gl.disableVertexAttribArray(starLoc.aDust);

        // ── Draw Call 2: Stage 0 ("Me") & Stage 1 (Triad: Brain · Soul · Gear) ─
        var isEntryOrTriad = activeStage === 'me' || activeStage === 'triad';
        var triadPositions = isEntryOrTriad ? getTriadPositions() : null;

        if (isEntryOrTriad && triadPositions) {
          var sSplit = clamp(triadSplit, 0, 1);
          var brainScale = lerp(1.0, TRIAD_BRAIN_SCALE, sSplit);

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
          gl.uniform3f(
            globeLoc.uOffset,
            triadPositions.brain[0],
            triadPositions.brain[1],
            triadPositions.brain[2]
          );
          gl.uniform1f(globeLoc.uScale, brainScale);
          gl.uniform1f(globeLoc.uGlobeAngle, globeAngle);
          gl.uniform1f(globeLoc.uDpr, dpr);
          gl.uniform1f(globeLoc.uMaxPt, maxPointSize);
          gl.uniform1f(globeLoc.uSceneAlpha, sceneAlpha);
          gl.drawArrays(gl.POINTS, 0, GLOBE_TOTAL);
          gl.disableVertexAttribArray(globeLoc.aPos);
          gl.disableVertexAttribArray(globeLoc.aColor);
          gl.disableVertexAttribArray(globeLoc.aSize);
          gl.disableVertexAttribArray(globeLoc.aIsSwirl);

          if (sSplit > 0.005) {
            var pieceAlpha = clamp((sSplit - 0.06) / 0.48, 0, 1) * sceneAlpha;
            var pieceScale = lerp(0.18, 1.0, sSplit);

            if (pieceAlpha > 0.005) {
              // Triad 3D Wireframes (Soul inner prism + Gear octahedron)
              gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
              gl.useProgram(wireProg);
              gl.bindBuffer(gl.ARRAY_BUFFER, wireBuf);
              gl.enableVertexAttribArray(wireLoc.aBodyId);
              gl.enableVertexAttribArray(wireLoc.aLocal);
              gl.enableVertexAttribArray(wireLoc.aColor);
              gl.enableVertexAttribArray(wireLoc.aAlpha);
              gl.enableVertexAttribArray(wireLoc.aSpeed);
              gl.vertexAttribPointer(wireLoc.aBodyId, 1, gl.FLOAT, false, 36, 0);
              gl.vertexAttribPointer(wireLoc.aLocal, 3, gl.FLOAT, false, 36, 4);
              gl.vertexAttribPointer(wireLoc.aColor, 3, gl.FLOAT, false, 36, 16);
              gl.vertexAttribPointer(wireLoc.aAlpha, 1, gl.FLOAT, false, 36, 28);
              gl.vertexAttribPointer(wireLoc.aSpeed, 1, gl.FLOAT, false, 36, 32);
              gl.uniformMatrix4fv(wireLoc.uMvp, false, matMvp);
              gl.uniform3f(
                wireLoc.uSoulPos,
                triadPositions.soul[0],
                triadPositions.soul[1],
                triadPositions.soul[2]
              );
              gl.uniform3f(
                wireLoc.uGearPos,
                triadPositions.gear[0],
                triadPositions.gear[1],
                triadPositions.gear[2]
              );
              gl.uniform1f(wireLoc.uBodyScale, pieceScale);
              gl.uniform1f(wireLoc.uTime, totalTime);
              gl.uniform1f(wireLoc.uSceneAlpha, pieceAlpha);
              gl.drawArrays(gl.LINES, 0, WIRE_VERT_COUNT);
              gl.disableVertexAttribArray(wireLoc.aBodyId);
              gl.disableVertexAttribArray(wireLoc.aLocal);
              gl.disableVertexAttribArray(wireLoc.aColor);
              gl.disableVertexAttribArray(wireLoc.aAlpha);
              gl.disableVertexAttribArray(wireLoc.aSpeed);

              // Triad Particles (Soul wisp + ring + Gear core/vertices)
              gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
              gl.useProgram(companionPtProg);
              gl.bindBuffer(gl.ARRAY_BUFFER, companionPtBuf);
              gl.enableVertexAttribArray(companionPtLoc.aBodyId);
              gl.enableVertexAttribArray(companionPtLoc.aLocal);
              gl.enableVertexAttribArray(companionPtLoc.aColor);
              gl.enableVertexAttribArray(companionPtLoc.aSize);
              gl.enableVertexAttribArray(companionPtLoc.aAlpha);
              gl.enableVertexAttribArray(companionPtLoc.aPhase);
              gl.enableVertexAttribArray(companionPtLoc.aMode);
              gl.vertexAttribPointer(companionPtLoc.aBodyId, 1, gl.FLOAT, false, 44, 0);
              gl.vertexAttribPointer(companionPtLoc.aLocal, 3, gl.FLOAT, false, 44, 4);
              gl.vertexAttribPointer(companionPtLoc.aColor, 3, gl.FLOAT, false, 44, 16);
              gl.vertexAttribPointer(companionPtLoc.aSize, 1, gl.FLOAT, false, 44, 28);
              gl.vertexAttribPointer(companionPtLoc.aAlpha, 1, gl.FLOAT, false, 44, 32);
              gl.vertexAttribPointer(companionPtLoc.aPhase, 1, gl.FLOAT, false, 44, 36);
              gl.vertexAttribPointer(companionPtLoc.aMode, 1, gl.FLOAT, false, 44, 40);
              gl.uniformMatrix4fv(companionPtLoc.uMvp, false, matMvp);
              gl.uniform3f(
                companionPtLoc.uSoulPos,
                triadPositions.soul[0],
                triadPositions.soul[1],
                triadPositions.soul[2]
              );
              gl.uniform3f(
                companionPtLoc.uGearPos,
                triadPositions.gear[0],
                triadPositions.gear[1],
                triadPositions.gear[2]
              );
              gl.uniform1f(companionPtLoc.uBodyScale, pieceScale);
              gl.uniform1f(companionPtLoc.uTime, totalTime);
              gl.uniform1f(companionPtLoc.uDpr, dpr);
              gl.uniform1f(companionPtLoc.uMaxPt, maxPointSize);
              gl.uniform1f(companionPtLoc.uSceneAlpha, pieceAlpha);
              gl.drawArrays(gl.POINTS, 0, COMPANION_PT_COUNT);
              gl.disableVertexAttribArray(companionPtLoc.aBodyId);
              gl.disableVertexAttribArray(companionPtLoc.aLocal);
              gl.disableVertexAttribArray(companionPtLoc.aColor);
              gl.disableVertexAttribArray(companionPtLoc.aSize);
              gl.disableVertexAttribArray(companionPtLoc.aAlpha);
              gl.disableVertexAttribArray(companionPtLoc.aPhase);
              gl.disableVertexAttribArray(companionPtLoc.aMode);
            }
          }
        }

        // ── Draw Call 3: Stage 1 Batched Spiral Particle Galaxies ────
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

        // ── Stage 3+ Observatory Geometry & Label Prep ───────────────
        var labelTargets = [];

        if (isEntryOrTriad && triadPositions) {
          var splitVal = clamp(triadSplit, 0, 1);
          var brainP = projectWorldPoint(
            triadPositions.brain[0],
            triadPositions.brain[1],
            triadPositions.brain[2]
          );
          var soulP = projectWorldPoint(
            triadPositions.soul[0],
            triadPositions.soul[1],
            triadPositions.soul[2]
          );
          var gearP = projectWorldPoint(
            triadPositions.gear[0],
            triadPositions.gear[1],
            triadPositions.gear[2]
          );

          // Stage 0 pure "Me" label fades out as split begins
          var meLabelAlpha = clamp(1 - splitVal / 0.35, 0, 1);
          if (meLabelAlpha > 0.02 && brainP && activeAnchor) {
            labelTargets.push({
              body: {
                data: { id: '__stage0_me__', title: 'Me', nodeType: 'folder' },
                radius: GLOBE_RADIUS * lerp(1.0, TRIAD_BRAIN_SCALE, splitVal),
                focusAlpha: meLabelAlpha
              },
              proj: brainP
            });
          }

          // Stage 1 Triad labels ("Brain", "Soul", "Gear") fade in as split completes
          var triadLabelAlpha = clamp((splitVal - 0.35) / 0.50, 0, 1);
          if (triadLabelAlpha > 0.02) {
            if (brainP) {
              labelTargets.push({
                body: {
                  data: { id: '__pillar_brain__', title: 'Brain', nodeType: 'folder' },
                  radius: GLOBE_RADIUS * TRIAD_BRAIN_SCALE,
                  focusAlpha: triadLabelAlpha
                },
                proj: brainP
              });
            }
            if (soulP) {
              labelTargets.push({
                body: {
                  data: { id: '__pillar_soul__', title: 'Soul', nodeType: 'folder' },
                  radius: TRIAD_SOUL_RADIUS,
                  focusAlpha: triadLabelAlpha,
                  isCompanion: true
                },
                proj: soulP
              });
            }
            if (gearP) {
              labelTargets.push({
                body: {
                  data: { id: '__pillar_gear__', title: 'Gear', nodeType: 'folder' },
                  radius: TRIAD_GEAR_RADIUS,
                  focusAlpha: triadLabelAlpha,
                  isCompanion: true
                },
                proj: gearP
              });
            }
          }

          // Razor-thin 1px triangular constellation hairlines (ONLY in Triad, clipped outside halos)
          if (overlayCtx) {
            overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            overlayCtx.clearRect(0, 0, width, height);
            var lineAlpha = clamp((splitVal - 0.18) / 0.62, 0, 1) * sceneAlpha;
            if (lineAlpha > 0.01 && brainP && soulP && gearP) {
              var brainScreenR =
                (GLOBE_RADIUS * TRIAD_BRAIN_SCALE * projScaleY / Math.max(1, brainP.w)) *
                (height * 0.5);
              var soulScreenR =
                (TRIAD_SOUL_RADIUS * projScaleY / Math.max(1, soulP.w)) * (height * 0.5);
              var gearScreenR =
                (TRIAD_GEAR_RADIUS * projScaleY / Math.max(1, gearP.w)) * (height * 0.5);

              var triEdges = [
                { a: brainP, b: soulP, rA: brainScreenR + 10, rB: soulScreenR + 10 },
                { a: soulP, b: gearP, rA: soulScreenR + 10, rB: gearScreenR + 10 },
                { a: gearP, b: brainP, rA: gearScreenR + 10, rB: brainScreenR + 10 }
              ];

              overlayCtx.save();
              overlayCtx.globalAlpha = lineAlpha;
              overlayCtx.lineWidth = 1;
              overlayCtx.lineCap = 'round';
              overlayCtx.strokeStyle = 'rgba(255, 255, 255, 0.08)';

              for (var te = 0; te < triEdges.length; te++) {
                var edge = triEdges[te];
                var edx = edge.b.sx - edge.a.sx;
                var edy = edge.b.sy - edge.a.sy;
                var eDist = Math.hypot(edx, edy);
                if (eDist <= edge.rA + edge.rB + 6) continue;
                var eux = edx / eDist;
                var euy = edy / eDist;
                overlayCtx.beginPath();
                overlayCtx.moveTo(edge.a.sx + eux * edge.rA, edge.a.sy + euy * edge.rA);
                overlayCtx.lineTo(edge.b.sx - eux * edge.rB, edge.b.sy - euy * edge.rB);
                overlayCtx.stroke();
              }
              overlayCtx.restore();
            }
          }
        } else if (activeStage === 'galaxies') {
          if (overlayCtx) {
            overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            overlayCtx.clearRect(0, 0, width, height);
          }
          for (var gi = 0; gi < levelBodies.length; gi++) {
            var gb = levelBodies[gi];
            var gProj = projectWorldPoint(gb.wx, gb.wy, gb.wz);
            if (gProj) {
              labelTargets.push({ body: gb, proj: gProj });
            }
          }
        } else if (activeStage === 'system') {
          if (overlayCtx) {
            overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            overlayCtx.clearRect(0, 0, width, height);
          }
          var fgStarQueue = [];
          var gearClusterFrames = [];
          for (var si = 0; si < levelBodies.length; si++) {
            var sb = levelBodies[si];
            var stTargetA = !selectedEntryId || selectedEntryId === sb.data.id ? 1.0 : 0.25;
            sb.focusAlpha = lerp(sb.focusAlpha, stTargetA, 1 - Math.exp(-10 * dt));
            var sProj = projectWorldPoint(sb.wx, sb.wy, sb.wz);
            if (!sProj) continue;
            labelTargets.push({ body: sb, proj: sProj });
            if (activePillar === 'gear') {
              gearClusterFrames.push({ proj: sProj, alpha: sb.focusAlpha });
            }
            fgStarQueue.push({
              wx: sb.wx,
              wy: sb.wy,
              wz: sb.wz,
              rgb: sb.rgb,
              size: sb.starSize,
              alpha: sb.focusAlpha,
              phase: sb.seedVal
            });
          }

          if (fgStarQueue.length > 0) {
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

          // Subtle machined silver diamond frames for Gear cluster folders
          if (overlayCtx && gearClusterFrames.length > 0 && sceneAlpha > 0.01) {
            overlayCtx.save();
            overlayCtx.lineWidth = 1;
            for (var gcf = 0; gcf < gearClusterFrames.length; gcf++) {
              var gf = gearClusterFrames[gcf];
              var gp = gf.proj;
              var diaR = clamp((15 * projScaleY / Math.max(1, gp.w)) * (height * 0.5), 11, 22);
              overlayCtx.strokeStyle =
                'rgba(203, 213, 225, ' + (0.34 * gf.alpha * sceneAlpha).toFixed(3) + ')';
              overlayCtx.beginPath();
              overlayCtx.moveTo(gp.sx, gp.sy - diaR);
              overlayCtx.lineTo(gp.sx + diaR, gp.sy);
              overlayCtx.lineTo(gp.sx, gp.sy + diaR);
              overlayCtx.lineTo(gp.sx - diaR, gp.sy);
              overlayCtx.closePath();
              overlayCtx.stroke();
            }
            overlayCtx.restore();
          }
        } else {
          // Stage 3+: 360° Celestial Observatory
          var skyZoomNow = SKY_FOV_WIDE / Math.max(1, skyFov);
          var zoomT = clamp((SKY_FOV_WIDE - skyFov) / (SKY_FOV_WIDE - SKY_FOV_MIN), 0, 1);
          var zoomBoost = lerp(1.0, 1.25, zoomT);

          var filterEase = 1 - Math.exp(-10 * dt);
          var folderBodies = [];
          var selectedBody = null;
          var selectedProj = null;

          var starFloats = levelBodies.length * 12;
          if (skyStarArray.length < starFloats) {
            skyStarArray = new Float32Array(Math.max(starFloats, 2048));
          }
          var ssOff = 0;

          for (var bi = 0; bi < levelBodies.length; bi++) {
            var bdy = levelBodies[bi];
            var targetFA = getTargetFilterAlpha(bdy);
            bdy.filterAlpha = lerp(bdy.filterAlpha, targetFA, filterEase);

            var bProj = projectWorldPoint(bdy.wx, bdy.wy, bdy.wz);
            bdy._proj = bProj;

            if (bdy.isFolder && bProj) {
              folderBodies.push({ body: bdy, proj: bProj });
            }
            if (selectedEntryId && bdy.data.id === selectedEntryId) {
              selectedBody = bdy;
              selectedProj = bProj;
            }
            if (bProj) {
              labelTargets.push({ body: bdy, proj: bProj });
            }

            skyStarArray[ssOff++] = bdy.wx;
            skyStarArray[ssOff++] = bdy.wy;
            skyStarArray[ssOff++] = bdy.wz;
            skyStarArray[ssOff++] = bdy.rgb[0];
            skyStarArray[ssOff++] = bdy.rgb[1];
            skyStarArray[ssOff++] = bdy.rgb[2];
            skyStarArray[ssOff++] = bdy.starSize;
            skyStarArray[ssOff++] = bdy.baseAlpha * bdy.filterAlpha;
            skyStarArray[ssOff++] = bdy.spike;
            skyStarArray[ssOff++] = bdy.seedVal;
            skyStarArray[ssOff++] = bdy.twinkle;
            skyStarArray[ssOff++] = bdy.corona;
          }

          // Batched Observatory Stars WebGL Draw Call
          if (levelBodies.length > 0) {
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
            gl.useProgram(skyStarProg);
            gl.bindBuffer(gl.ARRAY_BUFFER, skyStarBuf);
            gl.bufferData(gl.ARRAY_BUFFER, skyStarArray.subarray(0, ssOff), gl.DYNAMIC_DRAW);
            gl.enableVertexAttribArray(skyStarLoc.aPos);
            gl.enableVertexAttribArray(skyStarLoc.aColor);
            gl.enableVertexAttribArray(skyStarLoc.aSize);
            gl.enableVertexAttribArray(skyStarLoc.aAlpha);
            gl.enableVertexAttribArray(skyStarLoc.aSpike);
            gl.enableVertexAttribArray(skyStarLoc.aPhase);
            gl.enableVertexAttribArray(skyStarLoc.aTwinkle);
            gl.enableVertexAttribArray(skyStarLoc.aCorona);
            gl.vertexAttribPointer(skyStarLoc.aPos, 3, gl.FLOAT, false, 48, 0);
            gl.vertexAttribPointer(skyStarLoc.aColor, 3, gl.FLOAT, false, 48, 12);
            gl.vertexAttribPointer(skyStarLoc.aSize, 1, gl.FLOAT, false, 48, 24);
            gl.vertexAttribPointer(skyStarLoc.aAlpha, 1, gl.FLOAT, false, 48, 28);
            gl.vertexAttribPointer(skyStarLoc.aSpike, 1, gl.FLOAT, false, 48, 32);
            gl.vertexAttribPointer(skyStarLoc.aPhase, 1, gl.FLOAT, false, 48, 36);
            gl.vertexAttribPointer(skyStarLoc.aTwinkle, 1, gl.FLOAT, false, 48, 40);
            gl.vertexAttribPointer(skyStarLoc.aCorona, 1, gl.FLOAT, false, 48, 44);
            gl.uniformMatrix4fv(skyStarLoc.uMvp, false, matMvp);
            gl.uniform1f(skyStarLoc.uDpr, dpr);
            gl.uniform1f(skyStarLoc.uMaxPt, maxPointSize);
            gl.uniform1f(skyStarLoc.uSceneAlpha, sceneAlpha);
            gl.uniform1f(skyStarLoc.uTime, totalTime);
            gl.uniform1f(skyStarLoc.uZoomBoost, zoomBoost);
            gl.drawArrays(gl.POINTS, 0, levelBodies.length);
            gl.disableVertexAttribArray(skyStarLoc.aPos);
            gl.disableVertexAttribArray(skyStarLoc.aColor);
            gl.disableVertexAttribArray(skyStarLoc.aSize);
            gl.disableVertexAttribArray(skyStarLoc.aAlpha);
            gl.disableVertexAttribArray(skyStarLoc.aSpike);
            gl.disableVertexAttribArray(skyStarLoc.aPhase);
            gl.disableVertexAttribArray(skyStarLoc.aTwinkle);
            gl.disableVertexAttribArray(skyStarLoc.aCorona);
          }

          // Crisp 2D Overlay Pass: Constellation Threads, Folder Crosshairs & Reticle
          if (overlayCtx) {
            overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            overlayCtx.clearRect(0, 0, width, height);
            overlayCtx.globalAlpha = sceneAlpha;
            overlayCtx.lineCap = 'round';

            var selectedStem = selectedBody && selectedBody.franchiseStem
              ? selectedBody.franchiseStem
              : null;
            var threadZoomT = clamp((skyZoomNow - 1.0) / (1.35 - 1.0), 0, 1);
            var baseThreadAlpha = lerp(0.24, 0.36, threadZoomT);
            var baseR = Math.round(lerp(186, 196, threadZoomT));
            var baseG = Math.round(lerp(214, 222, threadZoomT));

            function isNearViewport(p) {
              return p.sx >= -120 && p.sx <= width + 120 && p.sy >= -120 && p.sy <= height + 120;
            }

            // 1. Trimmed franchise constellation threads
            for (var ci = 0; ci < skyConstellations.length; ci++) {
              var seg = skyConstellations[ci];
              var pA = seg.a._proj;
              var pB = seg.b._proj;
              if (!pA || !pB) continue;
              if (!isNearViewport(pA) && !isNearViewport(pB)) continue;

              var dx = pB.sx - pA.sx;
              var dy = pB.sy - pA.sy;
              var segDist = Math.hypot(dx, dy);
              if (segDist < 26) continue;

              var trimA = clamp(seg.a.starSize * 0.28, 10, 14);
              var trimB = clamp(seg.b.starSize * 0.28, 10, 14);
              if (trimA + trimB >= segDist - 4) {
                trimA = 10;
                trimB = 10;
              }
              var ux = dx / segDist;
              var uy = dy / segDist;
              var x0 = pA.sx + ux * trimA;
              var y0 = pA.sy + uy * trimA;
              var x1 = pB.sx - ux * trimB;
              var y1 = pB.sy - uy * trimB;

              var aMatch = skyFilter === 'all' || doesNodeMatchFilter(seg.a.data, skyFilter);
              var bMatch = skyFilter === 'all' || doesNodeMatchFilter(seg.b.data, skyFilter);
              var isDimmed = skyFilter !== 'all' && (!aMatch || !bMatch);
              var isHighlighted = Boolean(selectedStem && seg.stem === selectedStem);

              if (isDimmed) {
                overlayCtx.strokeStyle = 'rgba(186, 214, 255, 0.05)';
                overlayCtx.lineWidth = 1.1;
              } else if (isHighlighted) {
                overlayCtx.strokeStyle = 'rgba(253, 224, 150, 0.65)';
                overlayCtx.lineWidth = 1.35;
              } else {
                overlayCtx.strokeStyle =
                  'rgba(' + baseR + ',' + baseG + ',255,' + baseThreadAlpha.toFixed(3) + ')';
                overlayCtx.lineWidth = 1.1;
              }

              overlayCtx.beginPath();
              overlayCtx.moveTo(x0, y0);
              overlayCtx.lineTo(x1, y1);
              overlayCtx.stroke();
            }

            // 2. Mixed child-folder diamond crosshairs
            for (var fi2 = 0; fi2 < folderBodies.length; fi2++) {
              var fbItem = folderBodies[fi2];
              var fp = fbItem.proj;
              if (!isNearViewport(fp)) continue;
              var dia = 9.5;
              overlayCtx.strokeStyle =
                'rgba(198, 214, 246, ' + (0.58 * fbItem.body.filterAlpha).toFixed(3) + ')';
              overlayCtx.lineWidth = 1.05;
              overlayCtx.beginPath();
              overlayCtx.moveTo(fp.sx, fp.sy - dia);
              overlayCtx.lineTo(fp.sx + dia, fp.sy);
              overlayCtx.lineTo(fp.sx, fp.sy + dia);
              overlayCtx.lineTo(fp.sx - dia, fp.sy);
              overlayCtx.closePath();
              overlayCtx.stroke();
            }

            // 3. Razor-thin concentric target reticle around selected star
            if (selectedProj && isNearViewport(selectedProj)) {
              overlayCtx.strokeStyle = 'rgba(244, 240, 232, 0.80)';
              overlayCtx.lineWidth = 1.0;
              overlayCtx.beginPath();
              overlayCtx.arc(selectedProj.sx, selectedProj.sy, 15, 0, Math.PI * 2);
              overlayCtx.stroke();

              overlayCtx.strokeStyle = 'rgba(216, 224, 242, 0.26)';
              overlayCtx.lineWidth = 1.0;
              overlayCtx.beginPath();
              overlayCtx.arc(selectedProj.sx, selectedProj.sy, 22, 0, Math.PI * 2);
              overlayCtx.stroke();
            }
          }
        }

        // ── Pooled GPU-Composited Labels ─────────────────────────────
        var usedPool = 0;

        if (activeStage === 'cluster') {
          var skyZoom = SKY_FOV_WIDE / Math.max(1, skyFov);
          var skyZoomFade = clamp((skyZoom - 1.35) / (1.75 - 1.35), 0, 1);
          var cx = width * 0.5;
          var cy = height * 0.5;

          // Wide sky (< 1.35x): ZERO entry labels; only show mixed child-folder markers if present
          var filteredTargets = [];
          for (var ft = 0; ft < labelTargets.length; ft++) {
            var ltItem = labelTargets[ft];
            var isFolderMarker = ltItem.body.isFolder;
            if (!isFolderMarker && skyZoom < 1.35) {
              continue;
            }
            var lpProj = ltItem.proj;
            if (lpProj.sx < 22 || lpProj.sx > width - 22 || lpProj.sy < 68 || lpProj.sy > height - 76) {
              continue;
            }
            var isSelSky = ltItem.body.data.id === selectedEntryId;
            var matchesSpotlight = skyFilter === 'all' || doesNodeMatchFilter(ltItem.body.data, skyFilter);
            if (!isFolderMarker && !matchesSpotlight && !isSelSky) {
              continue;
            }

            var distCenter = Math.hypot(lpProj.sx - cx, lpProj.sy - cy);
            var ratingScore = typeof ltItem.body.data.rating === 'number' ? ltItem.body.data.rating * 12 : 0;
            var priority =
              (isSelSky ? 10000 : 0) +
              (isFolderMarker ? 3000 : 0) +
              (matchesSpotlight && skyFilter !== 'all' ? 2000 : 0) +
              ratingScore -
              distCenter * 1.5;

            filteredTargets.push({
              body: ltItem.body,
              proj: lpProj,
              priority: priority,
              isSel: isSelSky,
              isFolder: isFolderMarker
            });
          }

          filteredTargets.sort(function (a, b) {
            return b.priority - a.priority;
          });

          var skyPlaced = [];
          var skyZoomBoost = lerp(1.0, 1.25, clamp((SKY_FOV_WIDE - skyFov) / (SKY_FOV_WIDE - SKY_FOV_MIN), 0, 1));

          for (var siIdx = 0; siIdx < filteredTargets.length && usedPool < MAX_SKY_LABELS; siIdx++) {
            var cand = filteredTargets[siIdx];
            var cBody = cand.body;
            var cData = cBody.data;
            var cProj = cand.proj;

            var sTitle = cData.title || '';
            if (sTitle.length > 24) {
              sTitle = sTitle.slice(0, 23) + '…';
            }

            var approxW = sTitle.length * 6.5 + 14;
            var sxClamped = clamp(cProj.sx, approxW * 0.5 + 14, width - approxW * 0.5 - 14);
            var visualCoreR = Math.min((cBody.starSize * skyZoomBoost) * 0.34, 15);
            var syPos = cProj.sy + Math.max(visualCoreR, 7) + 6;
            if (syPos + 18 > height - 68) continue;

            var sBox = {
              left: sxClamped - approxW * 0.5 - 6,
              right: sxClamped + approxW * 0.5 + 6,
              top: syPos - 4,
              bottom: syPos + 18
            };

            var collides = false;
            for (var sbIdx = 0; sbIdx < skyPlaced.length; sbIdx++) {
              var ob = skyPlaced[sbIdx];
              if (
                sBox.left < ob.right &&
                sBox.right > ob.left &&
                sBox.top < ob.bottom &&
                sBox.bottom > ob.top
              ) {
                collides = true;
                break;
              }
            }
            if (collides) continue;

            skyPlaced.push(sBox);

            var edgeX = clamp(Math.min(cProj.sx - 18, width - 18 - cProj.sx) / 36, 0, 1);
            var edgeY = clamp(Math.min(cProj.sy - 64, height - 72 - cProj.sy) / 38, 0, 1);
            var fadeAlpha = cand.isFolder
              ? 0.88 * edgeX * edgeY * sceneAlpha
              : skyZoomFade * edgeX * edgeY * cBody.filterAlpha * sceneAlpha;

            if (fadeAlpha <= 0.02) continue;

            var sSlot = labelPool[usedPool++];
            var sCls = cand.isSel
              ? 'cosmos-label sky-star-selected'
              : cand.isFolder
                ? 'cosmos-label sky-folder'
                : 'cosmos-label sky-star';
            var srx = Math.round(sxClamped);
            var sry = Math.round(syPos);
            var sOpStr = clamp(fadeAlpha, 0, 1).toFixed(2);

            if (!sSlot.visible) {
              sSlot.el.style.display = 'block';
              sSlot.visible = true;
            }
            if (sSlot.cls !== sCls) {
              sSlot.el.className = sCls;
              sSlot.cls = sCls;
            }
            if (sSlot.text !== sTitle) {
              sSlot.el.textContent = sTitle;
              sSlot.text = sTitle;
            }
            if (sSlot.x !== srx || sSlot.y !== sry) {
              sSlot.el.style.transform =
                'translate3d(' + srx + 'px,' + sry + 'px,0) translateX(-50%)';
              sSlot.x = srx;
              sSlot.y = sry;
            }
            if (sSlot.opacity !== sOpStr) {
              sSlot.el.style.opacity = sOpStr;
              sSlot.opacity = sOpStr;
            }
          }
        } else {
          labelTargets.sort(function (a, b) {
            var aSel = a.body.data.id === selectedEntryId ? 1000 : 0;
            var bSel = b.body.data.id === selectedEntryId ? 1000 : 0;
            return (bSel - b.proj.ndcZ * 40) - (aSel - a.proj.ndcZ * 40);
          });

          var placedBoxes = [];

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
            var approxW2 = titleText.length * 6.8 + 14;
            var lx = clamp(lProj.sx, approxW2 * 0.5 + 10, width - approxW2 * 0.5 - 10);
            var ly = lProj.sy + cssRadius + 8;
            if (ly + 16 > height - 14) continue;

            var box = {
              left: lx - approxW2 * 0.5 - 4,
              right: lx + approxW2 * 0.5 + 4,
              top: ly - 3,
              bottom: ly + 17
            };

            var overlaps = false;
            for (var pb = 0; pb < placedBoxes.length; pb++) {
              var ob2 = placedBoxes[pb];
              if (
                box.left < ob2.right &&
                box.right > ob2.left &&
                box.top < ob2.bottom &&
                box.bottom > ob2.top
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
              : lBody.isCompanion
                ? 'cosmos-label companion'
                : activeStage === 'me' || activeStage === 'triad' || activeStage === 'galaxies' || lData.nodeType === 'folder'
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
