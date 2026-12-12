/** All experience timings, in seconds. */
export const TIMINGS = {
  /** Lift the discovered page off the shelf, or put it back. */
  poemMove: 0.9,
  /** Fade from black once the model is ready. */
  introFade: 1.1,
  /** Pause while the opening fade reveals the setup. */
  introHold: 0.6,
  /** One glide: approach, move the chair, and settle at the desk. */
  introMove: 4.6,
  /** Move into the board drawing view. */
  boardMove: 1.1,
  /** Move down to the bottom shelf. */
  shelfMove: 1.1,
  /** Back from the board, the shelf or a cancelled entry to the room view. */
  returnMove: 1.1,
  /** Presentation → screen-filling pose. */
  enterMonitor: 2.2,
  /** Screen-filling pose → the room, after leaving the desktop. */
  leaveMonitor: 1.6,
  /** Final crossfade from the 3D screen to the DOM desktop. */
  desktopCrossfade: 0.45,
  /** The 3D canvas stays visible this long after that crossfade ends, then hides. */
  worldHideMargin: 0.15,
  /** With prefers-reduced-motion the camera cuts; only a short fade remains. */
  reducedMotionFade: 0.3,
  /** Momentum a camera move inherits from the one it interrupted dies away within this. */
  carryFade: 0.6,
  /** Idle sway: wait after settling, then fade in. */
  swayDelay: 1.5,
  swayFadeIn: 2.5,
  /** No input for this long fades the sway out, so the scene can rest completely. */
  swayIdle: 20,
  swayFadeOut: 3,
  /** Fade when the room view is left mid-sway. */
  swayStop: 0.5,
  /** Redraw interval while only the sway moves the camera. */
  swayFrame: 1 / 30,
} as const;
