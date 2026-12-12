/**
 * Everything tunable about the 3D world. Scene components read from here;
 * they should not contain their own magic numbers.
 *
 * Coordinates are in "desk space": metres, Y up, the origin at the centre of
 * the desk top, the visitor's chair towards +Z. SetupModel computes the offset
 * from the model's own bounding box at load time, so a re-export from Blender
 * that moves things around still lands in the same place.
 */

export const MODEL_URL = '/models/pc-setup.glb';

/** Node names exported from Blender that the site depends on (checked by `npm run model:check`). */
export const MODEL_NODES = {
  desk: 'Desk',
  pcCase: 'PC_Case',
  monitorLeft: 'Monitor_Left',
  monitorCenter: 'Monitor_Center',
  centerScreen: 'Monitor_Center_Screen',
  monitorRight: 'Monitor_Right',
  keyboard: 'Keyboard',
  mouse: 'Mouse',
  chair: 'Chair',
  board: 'Whiteboard',
  boardSurface: 'Whiteboard_Surface',
  boardTray: 'Whiteboard_Tray',
  phone: 'Phone',
  phoneScreen: 'Phone_Screen',
  shelfSlabs: 'Shelves_Structure_Furniture_Cream_Shelves',
} as const;

export const POEM_PAPER = {
  width: 0.18,
  height: 0.254,
  surfaceOffset: 0.002,
  color: '#f4ebd7',
  ink: '#38322d',
  fontFamily: 'Caveat',
  textureWidth: 1536,
  readDistance: 0.65,
  /** The lift to the reader and back: shares of the move spent speeding up and slowing down. */
  ease: { accel: 0.35, decel: 0.5 },
} as const;

/**
 * The PC and keyboard's red LED materials. They skip tone mapping so ACES doesn't shift
 * them towards orange; they are light sources, so clamping to pure red is the look we want.
 */
export const LED_MATERIALS =
  /^(PC3_LED_Red|PC3_Fan_Diffuser|PC3_TopFan_Blades|PC5_Pump_Ring_\d+|PC7_ROG_Outline|Keychron30_Switch_LED)$/;

export const MODEL_PLACEMENT = {
  /** The Blender export is already in metres. */
  scale: 1,
  /** This node's top-centre becomes the desk-space origin. */
  anchorNode: MODEL_NODES.desk,
} as const;

/**
 * Where the phone lies on the desk: the desk-space x of its centre, in the gap
 * between the keyboard and the mouse. Overrides the Blender export, which puts
 * it left of the keyboard where the chair hides it; drop this once it's moved there.
 */
export const PHONE_PLACEMENT = { centerX: 0.448 } as const;

export const RENDER = {
  /** Device-pixel-ratio clamps. Nobody needs a 3× render of a dark desk. */
  dpr: {
    high: [1, 1.75] as [number, number],
    low: [1, 1.25] as [number, number],
  },
  /** Matches --world-bg. */
  background: '#050506',
  toneMappingExposure: 1.05,
  /**
   * Opacity of the PC's glass. It is drawn as plain transparency rather than
   * glTF transmission: three.js samples the transmission pass through a
   * smoothing filter, which blurs everything inside the case.
   */
  glassOpacity: 0.04,
  near: 0.05,
  far: 40,
} as const;

/**
 * Watches the frame rate while the camera moves (idle frames on demand would
 * read as a slow GPU) and steps the effects, then the resolution, down when
 * frames drop. Changes are applied once the camera stops.
 */
export const RENDER_BUDGET = {
  /** Seconds of continuous motion per sample. */
  window: 0.5,
  /** A longer frame than this is a gap after a rest, not slowness. */
  gap: 0.1,
  /** A sample this slow (frames per second) counts against; this fast, for. [60 Hz display, faster display]. */
  slowBelow: [42, 60] as const,
  fastAbove: [57, 100] as const,
  /** Displays faster than this use the second value of each pair. */
  highRefresh: 100,
  /** Slow samples in a row before stepping down; fast ones before stepping back up. */
  declineAfter: 2,
  inclineAfter: 6,
  /** Stops adjusting after this many steps, so it can't flip-flop. */
  maxChanges: 3,
} as const;

export const LIGHTING = {
  hemisphere: { sky: '#c9d4ff', ground: '#16110f', intensity: 0.35 },
  key: { position: [2.2, 3.2, 2.6] as const, intensity: 1.9, color: '#ffffff' },
  rim: { position: [-2.6, 1.6, -2.2] as const, intensity: 1.1, color: '#9fb4ff' },
  /** The PC's red lighting spilling onto the desk. Placed relative to the case. */
  pcGlow: { offset: [0.15, -0.18, 0.32] as const, intensity: 1.4, distance: 1.3, color: '#ff2b2b' },
  /** Soft glow from the centre screen onto the keyboard area. */
  screenGlow: { intensity: 0.5, distance: 1.1, color: '#7fa7e6' },
  environmentIntensity: 0.6,
  contactShadows: { opacity: 0.55, blur: 2.4, far: 0.6, resolution: 512 },
} as const;

export const SCREEN = {
  /**
   * Width bounds of the in-scene desktop preview texture. It is sized to the
   * panel's on-screen pixels at the end of the camera move, so the hand-off to
   * the DOM desktop is sharp.
   */
  texture: { minWidth: 1280, maxWidth: { high: 4096, low: 2560 } },
  /** How far in front of the physical panel the preview plane floats. */
  surfaceOffset: 0.0012,
  /** Shrinks the plane slightly so it never pokes through the bezel. */
  inset: 0.002,
  brightness: { idle: 0.78, hover: 1 },
  /** Seconds the brightness takes to settle on hover. */
  brightnessSmoothTime: 0.18,
  /** Label shown above the monitor on hover, and its height above the monitor's top (m). */
  hoverLabel: 'Enter System',
  /** The same cue on touch screens, where it stays visible. */
  tapLabel: 'Tap the screen to enter',
  /** Phones enter through the phone on the desk instead. */
  phoneTapLabel: 'Tap the phone to enter',
  /** On screens that enter through the monitor, the phone opens the phone version instead. */
  phoneHoverLabel: 'Try the phone version',
  /** The whiteboard's cue, in place of a "Draw" button. */
  boardHoverLabel: 'Want to draw?',
  boardTapLabel: 'Tap the board to draw',
  labelLift: 0.012,
} as const;

/**
 * High-tier polish layered over the normal render (SceneEffects.tsx). Each part
 * is gone by the time the camera reaches a screen, so the frame the desktop
 * crossfades from is the plain render. Off for low tier, touch, reduced motion
 * and, in development, `?fx=off`.
 */
export const EFFECTS = {
  enabled: true,
  /** Darkened corners (a CSS layer over the canvas), gone by this share of the flight into a screen. */
  vignette: { opacity: 0.7, fadeBy: 0.5 },
  /** A soft glow around the red LEDs. */
  bloom: {
    strength: 0.5,
    /** Red level, and red above the other channels, that count as LED light (smoothstep edges). */
    level: [0.78, 0.97],
    purity: [0.6, 0.85],
    /** The glow is blurred at this fraction of the canvas resolution. */
    scale: 0.25,
    fadeBy: 0.4,
  },
  /**
   * Focus on the screen being flown into: the rest softens, up to `radius` (a
   * fraction of the canvas height) at `falloff` beyond the screen's edge, and
   * is sharp again by `endBy` of the flight.
   */
  focus: { radius: 0.004, falloff: 0.2, endBy: 0.85 },
  /** Glow and vignette come back over this smooth time (s) after leaving a screen. */
  returnTime: 0.45,
} as const;
