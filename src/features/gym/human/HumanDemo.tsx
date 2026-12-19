import React, { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { WebGLRenderer } from 'three';
import type { Demo } from '../demoRig';
import type { DemoMuscles } from '../demoArt';
import { humanModel } from './humanData';
import { createDemoScene, type DemoScene, type Palette } from './humanScene';

let webSupport: boolean | undefined;

/**
 * Whether the realistic 3D figure can be drawn here. Phones always have
 * OpenGL ES through expo-gl; a browser needs WebGL 2. Checked quietly, once.
 */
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
  demo: Demo;
  muscles: DemoMuscles;
  /** Where in the loop to draw (0–1). */
  t: number;
  palette: Palette;
  background: string;
  /** Called if the 3D view cannot start, so the caller can fall back to the drawn figure. */
  onFail: () => void;
}

/** The exercise demonstration drawn with the real 3D human figure. */
export function HumanDemo({ demo, muscles, t, palette, background, onFail }: Props) {
  const scene = useRef<DemoScene | null>(null);
  const gl = useRef<ExpoWebGLRenderingContext | null>(null);
  const size = useRef({ w: 0, h: 0 });
  const tNow = useRef(t);
  const failed = useRef(false);

  const draw = () => {
    const s = scene.current, ctx = gl.current;
    if (!s || !ctx || failed.current) return;
    try {
      const w = ctx.drawingBufferWidth, h = ctx.drawingBufferHeight;
      if (w !== size.current.w || h !== size.current.h) {
        size.current = { w, h };
        s.resize(w, h);
      }
      s.render(tNow.current);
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
      scene.current = createDemoScene(renderer, humanModel(), demo, muscles, palette, background);
      draw();
    } catch {
      failed.current = true;
      onFail();
    }
  };

  // Redraw whenever the time moves.
  useEffect(() => {
    tNow.current = t;
    draw();
  });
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
