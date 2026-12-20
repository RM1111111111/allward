import React, { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { WebGLRenderer } from 'three';
import { humanModel } from '../human/humanData';
import type { Palette } from './bodyMaterial';
import { createClipScene, type ClipMuscles, type ClipScene } from './scene';
import type { ViewDirection } from './camera';
import type { CameraAngle, Clip } from './types';

let webSupport: boolean | undefined;

/** Whether 3D can be drawn here: phones always (expo-gl); a browser needs WebGL 2. Checked once. */
export function canRender3D(): boolean {
  if (Platform.OS !== 'web') return true;
  if (webSupport !== undefined) return webSupport;
  try {
    const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    webSupport = !!c?.getContext('webgl2');
  } catch {
    webSupport = false;
  }
  return webSupport;
}

interface Props {
  clip: Clip;
  muscles: ClipMuscles;
  /** Where in the loop to draw (0–1). */
  t: number;
  angle: CameraAngle;
  /** How far the viewer has turned the camera from the chosen angle (degrees). */
  turn: ViewDirection;
  showMuscles: boolean;
  palette: Palette;
  background: string;
  /** Called if 3D cannot start or draw here. */
  onFail: () => void;
}

/** A verified 3D exercise clip, drawn with expo-gl (phones) or WebGL 2 (web). */
export function ClipDemo({ clip, muscles, t, angle, turn, showMuscles, palette, background, onFail }: Props) {
  const scene = useRef<ClipScene | null>(null);
  const gl = useRef<ExpoWebGLRenderingContext | null>(null);
  const size = useRef({ w: 0, h: 0 });
  const now = useRef({ t, angle, turn, showMuscles });
  const failed = useRef(false);
  now.current = { t, angle, turn, showMuscles };

  const draw = () => {
    const s = scene.current, ctx = gl.current;
    if (!s || !ctx || failed.current) return;
    try {
      const w = ctx.drawingBufferWidth, h = ctx.drawingBufferHeight;
      if (w !== size.current.w || h !== size.current.h) {
        size.current = { w, h };
        s.resize(w, h);
      }
      s.setCamera(now.current.angle, now.current.turn);
      s.setMuscles(now.current.showMuscles);
      s.render(now.current.t);
      ctx.endFrameEXP();
    } catch {
      failed.current = true;
      onFail();
    }
  };

  const onContextCreate = (ctx: ExpoWebGLRenderingContext) => {
    try {
      // On the web the context has a real canvas; on a phone three.js gets a stand-in.
      const real = (ctx as unknown as { canvas?: HTMLCanvasElement }).canvas;
      const canvas = real && typeof real.addEventListener === 'function' ? real : {
        width: ctx.drawingBufferWidth, height: ctx.drawingBufferHeight, style: {},
        addEventListener: () => {}, removeEventListener: () => {},
        clientWidth: ctx.drawingBufferWidth, clientHeight: ctx.drawingBufferHeight,
      };
      const renderer = new WebGLRenderer({ canvas: canvas as HTMLCanvasElement, context: ctx as unknown as WebGL2RenderingContext, antialias: true });
      renderer.setPixelRatio(1);
      gl.current = ctx;
      scene.current = createClipScene(renderer, humanModel(), clip, muscles, palette, background, now.current.angle);
      draw();
    } catch {
      failed.current = true;
      onFail();
    }
  };

  useEffect(() => { draw(); });
  useEffect(() => () => {
    scene.current?.dispose();
    scene.current = null;
    gl.current = null;
  }, []);

  return (
    <View style={{ flex: 1 }} onLayout={() => requestAnimationFrame(draw)}>
      <GLView style={{ flex: 1 }} onContextCreate={onContextCreate} msaaSamples={4} />
    </View>
  );
}
