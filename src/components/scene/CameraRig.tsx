import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, PerspectiveCamera } from 'three';
import { CAMERA_MOVES, EXPLORE, IDLE_SWAY, INTRO_PATH, TOUCH_LOOK } from '../../config/cameraPoses';
import { TIMINGS } from '../../config/timings';
import { useEntryDevice, type EntryDevice } from '../../hooks/useEntryDevice';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import {
  applyLook,
  boardFocusPose,
  createCameraState,
  monitorFocusPose,
  orbitPose,
  orbitState,
  phoneFocusPose,
  poseFor,
  setCameraState,
  type CameraState,
} from '../../lib/cameraMath';
import type { CameraPose } from '../../config/cameraPoses';
import {
  copyOrbit,
  copyOrbitVelocity,
  createOrbit,
  createOrbitVelocity,
  easeGlide,
  easeWindow,
  evaluateGlide,
  fromOrbit,
  introPath,
  orbitBy,
  orbitVelocity,
  screenGap,
  screenSpeed,
  stepOrbitSpring,
  swayAngles,
  toOrbit,
  zeroOrbitVelocity,
  type Glide,
  type GlideShape,
} from '../../lib/cameraMotion';
import { debugFlags } from '../../lib/debugFlags';
import { shelfFocusPose } from '../../lib/poemPaper';
import { clamp, lerp } from '../../lib/math';
import { springFromSmoothTime } from '../../lib/spring';
import { look, lookDriven, nearestStop, resetLook, stepLook, useLookStops, type LookStops } from '../../lib/touchLook';
import { cameraFrame, useCameraMotion } from '../../store/cameraMotion';
import { useExperience } from '../../store/experience';
import { useSceneLayout } from '../../store/sceneLayout';
import type { ExperiencePhase } from '../../types/experience';
import type { DeviceTier } from '../../types/scene';
import { frameStep } from './frameStep';
import { useIdleSway } from './useIdleSway';
import { usePointerParallax } from './usePointerParallax';
import { useTouchLook } from './useTouchLook';

/** Pan offsets that centre the PC, the phone, the monitor and the board, from the measured model. */
function lookStops(aspect: number): LookStops | null {
  const { pcCaseCenter, board, screen, phoneScreen } = useSceneLayout.getState();
  if (!pcCaseCenter || !board || !screen || !phoneScreen) return null;
  const [tx] = poseFor('presentation', aspect).target;
  return {
    pc: pcCaseCenter[0] - tx,
    phone: phoneScreen.center[0] - tx,
    monitor: screen.center[0] - tx,
    board: board.center[0] - tx,
  };
}

/** Where the camera ends up to hand over to the visitor's OS: in the monitor, or over the phone. */
function focusPose(entry: EntryDevice, aspect: number): CameraState | null {
  const { screen, phoneScreen } = useSceneLayout.getState();
  if (entry === 'phone') return phoneScreen ? phoneFocusPose(phoneScreen, aspect) : null;
  return screen ? monitorFocusPose(screen, aspect) : null;
}

/**
 * The board hangs higher than the desk and is wider than a portrait view, so
 * the camera rises and pulls back as it slides over to it. (The PC sits on
 * the desk and needs neither.) Returns how far up and how much further back.
 */
function boardFraming(aspect: number): { lift: number; zoom: number } {
  const { board } = useSceneLayout.getState();
  if (!board) return { lift: 0, zoom: 1 };
  const pose = poseFor('presentation', aspect);
  const [px, py, pz] = pose.position;
  const [tx, ty, tz] = pose.target;
  // The board is further back than the monitor, which counts towards the distance already.
  const distance = Math.hypot(px - tx, py - ty, pz - tz) + (tz - board.center[2]);
  const halfTan = Math.tan(MathUtils.degToRad(pose.fov) / 2);
  const fitWidth = (board.width * TOUCH_LOOK.boardFit[0]) / (2 * distance * halfTan * aspect);
  const fitHeight = (board.height * TOUCH_LOOK.boardFit[1]) / (2 * distance * halfTan);
  return { lift: board.center[1] - ty, zoom: Math.max(1, fitWidth, fitHeight) };
}

/** The presentation pose, moved wherever the visitor has slid or zoomed it. */
function lookedAtPose(aspect: number) {
  const stops = lookStops(aspect);
  // Blend towards the board's framing as the pan approaches it.
  const towardsBoard =
    stops && stops.board > stops.monitor ? clamp((look.pan - stops.monitor) / (stops.board - stops.monitor), 0, 1) : 0;
  const atPhone = stops ? clamp(1 - Math.abs(look.pan - stops.phone) / TOUCH_LOOK.phoneStopReach, 0, 1) : 0;
  const board = boardFraming(aspect);
  return applyLook(
    poseFor('presentation', aspect),
    look.pan,
    look.zoom * lerp(1, board.zoom, towardsBoard) * lerp(1, TOUCH_LOOK.phoneStopZoom, atPhone),
    board.lift * towardsBoard,
  );
}

/** Where each phase keeps the camera once it has arrived (null: wherever it is). */
function restingPose(phase: ExperiencePhase, entry: EntryDevice, aspect: number): CameraPose | CameraState | null {
  const { board, bottomShelf } = useSceneLayout.getState();
  switch (phase) {
    case 'loading':
      return poseFor('introSide', aspect);
    case 'intro':
      // Where the room view rests, so a reduced-motion cut needs no settle after it.
      return lookedAtPose(aspect);
    case 'viewing-board':
      return board ? boardFocusPose(board, aspect) : null;
    case 'viewing-shelf':
    case 'viewing-poem':
      return bottomShelf ? shelfFocusPose(bottomShelf, aspect) : null;
    case 'entering-monitor':
    case 'desktop':
      return focusPose(entry, aspect);
    default:
      return null;
  }
}

type Driver =
  /** Keep the phase's resting pose. */
  | { kind: 'hold' }
  /** The opening glide. */
  | { kind: 'intro'; elapsed: number }
  /** A scripted move that inherits the camera's momentum and lands exactly on its goal. */
  | {
      kind: 'glide';
      glide: Glide;
      goal: (aspect: number) => CameraPose | CameraState | null;
      elapsed: number;
      onDone: () => void;
      then: 'hold' | 'spring';
    }
  /** Reduced motion: the camera has cut; report arrival after `delay`. */
  | { kind: 'wait'; elapsed: number; delay: number; onDone: () => void; then: 'hold' | 'spring' }
  /** The room view: a spring towards the pointer- and touch-driven goal. */
  | { kind: 'spring' };

const ROOM_SPRING = springFromSmoothTime(EXPLORE.smoothTime);
const TOUCH_SPRING = springFromSmoothTime(EXPLORE.dragSmoothTime);

/** Everything the rig keeps between frames. `base` is the camera before the idle sway. */
function createRig(aspect: number) {
  const base = createCameraState(poseFor('introSide', aspect));
  const orbit = toOrbit(base, createOrbit());
  return {
    base,
    orbit,
    previous: copyOrbit(orbit, createOrbit()),
    velocity: createOrbitVelocity(),
    goal: createCameraState(poseFor('introSide', aspect)),
    goalOrbit: createOrbit(),
    shown: createCameraState(poseFor('introSide', aspect)),
  };
}

/**
 * Owns the camera. Each experience phase maps to one behaviour:
 *   loading          hold the arrival view
 *   intro            one glide past the chair to the desk
 *   exploring        spring towards the presentation pose + pointer parallax / touch look
 *   viewing-board    glide to the writable whiteboard face
 *   viewing-shelf    glide down to the bottom shelf
 *   entering-monitor glide square-on to the centre screen (or down onto the phone)
 *   desktop          hold the screen-filling pose
 * Every move starts from the camera's current motion, so interrupting one never jerks.
 */
export function CameraRig({ tier }: { tier: DeviceTier }) {
  const camera = useThree((s) => s.camera);
  const getThree = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const phase = useExperience((s) => s.phase);
  const reducedMotion = useReducedMotion();
  const finePointer = useMediaQuery('(pointer: fine)');
  const exploring = phase === 'exploring';
  const pointer = usePointerParallax((exploring || phase === 'intro') && !reducedMotion, invalidate);
  const sway = useIdleSway(exploring && !reducedMotion && finePointer && tier === 'high', invalidate);
  useEffect(() => useLookStops.subscribe(() => invalidate()), [invalidate]);
  useTouchLook(exploring);
  // Phones fly onto the phone on the desk; everything else into the monitor.
  const entry = useEntryDevice();
  const entryRef = useRef(entry);
  useLayoutEffect(() => {
    entryRef.current = entry;
  }, [entry]);

  const aspectNow = (): number => {
    const { width, height } = getThree().size;
    return height > 0 ? width / height : 16 / 9;
  };

  const [rig] = useState(() => createRig(aspectNow()));
  const driver = useRef<Driver>({ kind: 'hold' });
  const heldPose = useRef(debugFlags.heldPose());
  const previousPhase = useRef(phase);
  const cameraMoving = useRef(false);

  const roomGoal = (aspect: number): CameraState => {
    const { x, y } = pointer.current;
    return orbitPose(lookedAtPose(aspect), x * EXPLORE.yawRange, y * EXPLORE.pitchRange + look.pitch, rig.goal);
  };

  useEffect(() => {
    const from = previousPhase.current;
    previousPhase.current = phase;
    const { finishIntro, arriveAtMonitor, boardArrived, shelfArrived, setIntroProgress } = useExperience.getState();

    const land = (pose: CameraPose | CameraState | null): void => {
      if (pose) setCameraState(rig.base, pose);
      toOrbit(rig.base, rig.orbit);
      copyOrbit(rig.orbit, rig.previous);
      zeroOrbitVelocity(rig.velocity);
    };
    const glide = (
      goal: (aspect: number) => CameraPose | CameraState | null,
      duration: number,
      shape: GlideShape,
      onDone: () => void,
      then: 'hold' | 'spring',
    ): void => {
      if (reducedMotion) {
        land(goal(aspectNow()));
        driver.current = { kind: 'wait', elapsed: 0, delay: 0, onDone, then };
        return;
      }
      driver.current = {
        kind: 'glide',
        glide: {
          from: copyOrbit(rig.orbit, createOrbit()),
          velocity: copyOrbitVelocity(rig.velocity, createOrbitVelocity()),
          duration,
          shape,
          carryTime: TIMINGS.carryFade,
        },
        goal,
        elapsed: 0,
        onDone,
        then,
      };
    };
    const layout = () => useSceneLayout.getState();

    switch (phase) {
      case 'loading':
        resetLook();
        land(poseFor('introSide', aspectNow()));
        driver.current = { kind: 'hold' };
        break;

      case 'intro':
        resetLook();
        if (reducedMotion) {
          land(lookedAtPose(aspectNow()));
          setIntroProgress(1);
          driver.current = {
            kind: 'wait',
            elapsed: 0,
            delay: TIMINGS.reducedMotionFade,
            onDone: finishIntro,
            then: 'hold',
          };
        } else {
          setIntroProgress(0);
          driver.current = { kind: 'intro', elapsed: 0 };
        }
        break;

      case 'viewing-board':
        glide(
          (aspect) => {
            const board = layout().board;
            return board ? boardFocusPose(board, aspect) : null;
          },
          TIMINGS.boardMove,
          CAMERA_MOVES.board,
          boardArrived,
          'hold',
        );
        break;

      case 'viewing-shelf':
        look.velocity = 0;
        look.settle = null;
        glide(
          (aspect) => {
            const shelf = layout().bottomShelf;
            return shelf ? shelfFocusPose(shelf, aspect) : null;
          },
          // Back from reading, the camera is already there: wait for the page to go down.
          from === 'viewing-poem' ? TIMINGS.poemMove : TIMINGS.shelfMove,
          CAMERA_MOVES.shelf,
          shelfArrived,
          'hold',
        );
        break;

      case 'viewing-poem':
        // The paper comes to the visitor; hold the shelf camera still.
        driver.current = { kind: 'hold' };
        break;

      case 'exploring':
        // A finished intro is already on the room view; a skipped one glides there from wherever it was.
        if ((from === 'intro' && !useExperience.getState().introSkipped) || from === 'exploring') {
          driver.current = { kind: 'spring' };
        } else {
          const leaving = from === 'desktop';
          glide(
            roomGoal,
            leaving ? TIMINGS.leaveMonitor : TIMINGS.returnMove,
            leaving ? CAMERA_MOVES.leave : CAMERA_MOVES.back,
            () => undefined,
            'spring',
          );
        }
        break;

      case 'entering-monitor': {
        const { screen, phoneScreen } = useSceneLayout.getState();
        cameraFrame.approach = 0;
        cameraFrame.focus = entryRef.current === 'phone' ? phoneScreen : screen;
        glide(
          (aspect) => focusPose(entryRef.current, aspect),
          TIMINGS.enterMonitor,
          CAMERA_MOVES.enter,
          arriveAtMonitor,
          'hold',
        );
        break;
      }

      default:
        // desktop / fallback
        driver.current = { kind: 'hold' };
    }
    invalidate();
  }, [phase, reducedMotion]); // eslint-disable-line react-hooks/exhaustive-deps -- aspectNow and roomGoal read live state

  useFrame((three, frameDelta) => {
    const delta = frameStep(frameDelta, three.frameloop, !cameraMoving.current);
    const { width, height } = three.size;
    const aspect = height > 0 ? width / height : 16 / 9;
    const currentPhase = useExperience.getState().phase;
    const active = driver.current;
    let moving = false;
    /** The spring tracks its own velocity; every other driver's is measured from frame to frame. */
    let springing = false;
    let gliding = false;

    const held = heldPose.current;
    if (held) {
      const { screen, phoneScreen } = useSceneLayout.getState();
      if (held === 'monitorFocus' && screen) setCameraState(rig.base, monitorFocusPose(screen, aspect));
      else if (held === 'phoneFocus' && phoneScreen) setCameraState(rig.base, phoneFocusPose(phoneScreen, aspect));
      else if (held === 'introSide' || held === 'presentation') setCameraState(rig.base, poseFor(held, aspect));
    } else if (active.kind === 'intro') {
      active.elapsed += delta;
      const progress = clamp((active.elapsed - TIMINGS.introHold) / TIMINGS.introMove, 0, 1);
      // Ends on the room view itself, parallax included, so the hand-over is seamless.
      const path = introPath(aspect, lookedAtPose(aspect));
      const u = path.paramAt(easeGlide(progress, INTRO_PATH.ease));
      path.evaluate(u, rig.base);
      const blend = easeWindow(progress, INTRO_PATH.parallax[0], INTRO_PATH.parallax[1], INTRO_PATH.ease);
      if (blend > 0) {
        const { x, y } = pointer.current;
        orbitState(rig.base, x * EXPLORE.yawRange * blend, (y * EXPLORE.pitchRange + look.pitch) * blend);
      }
      cameraFrame.introKnots = path.knots;
      useExperience.getState().setIntroProgress(u);
      moving = progress < 1;
      if (progress >= 1) useExperience.getState().finishIntro();
    } else if (active.kind === 'glide') {
      active.elapsed += delta;
      const goal = active.goal(aspect);
      if (goal) {
        setCameraState(rig.goal, goal);
        toOrbit(rig.goal, rig.goalOrbit);
      } else {
        copyOrbit(rig.orbit, rig.goalOrbit);
      }
      evaluateGlide(active.glide, rig.goalOrbit, active.elapsed, rig.orbit);
      fromOrbit(rig.orbit, rig.base);
      gliding = true;
      const t = clamp(active.elapsed / active.glide.duration, 0, 1);
      if (currentPhase === 'entering-monitor') {
        cameraFrame.approach = t;
      }
      moving = t < 1;
      if (t >= 1) {
        driver.current = active.then === 'spring' ? { kind: 'spring' } : { kind: 'hold' };
        active.onDone();
      }
    } else if (active.kind === 'wait') {
      active.elapsed += delta;
      const pose = restingPose(currentPhase, entryRef.current, aspect);
      if (pose) setCameraState(rig.base, pose);
      moving = active.elapsed < active.delay;
      if (!moving) {
        driver.current = active.then === 'spring' ? { kind: 'spring' } : { kind: 'hold' };
        active.onDone();
      }
    } else if (active.kind === 'spring' && currentPhase === 'exploring') {
      const stops = lookStops(aspect);
      const lookUi = useLookStops.getState();
      if (
        stops &&
        (!lookUi.stops || Math.abs(lookUi.stops.pc - stops.pc) + Math.abs(lookUi.stops.board - stops.board) > 1e-3)
      ) {
        lookUi.setStops(stops);
      }
      const lookMoving = stepLook(stops, delta);
      if (stops) lookUi.setNearest(nearestStop(stops, look.pan));

      toOrbit(roomGoal(aspect), rig.goalOrbit);
      // A finger drag (and the flick or settle after it) tracks closely; mouse parallax glides.
      stepOrbitSpring(lookDriven() ? TOUCH_SPRING : ROOM_SPRING, rig.orbit, rig.velocity, rig.goalOrbit, delta);
      springing = true;
      const resting =
        !lookMoving &&
        screenGap(rig.orbit, rig.goalOrbit, height) < EXPLORE.restPixels &&
        screenSpeed(rig.orbit, rig.velocity, height) < EXPLORE.restSpeed;
      if (resting) {
        // Land exactly on the goal before the frames stop, rather than freezing a hair short.
        copyOrbit(rig.goalOrbit, rig.orbit);
        zeroOrbitVelocity(rig.velocity);
      }
      moving = !resting;
      fromOrbit(rig.orbit, rig.base);
    } else {
      const pose = restingPose(currentPhase, entryRef.current, aspect);
      if (pose) setCameraState(rig.base, pose);
    }

    if (!springing) {
      if (!gliding) toOrbit(rig.base, rig.orbit);
      if (delta > 0) orbitVelocity(rig.previous, rig.orbit, delta, rig.velocity);
    }
    copyOrbit(rig.orbit, rig.previous);

    // The idle drift sits on top, so the motion underneath still comes to rest.
    setCameraState(rig.shown, rig.base);
    const now = performance.now() / 1000;
    const level = held ? 0 : sway.level(now);
    if (level > 0) {
      const { yaw, pitch } = swayAngles(now, IDLE_SWAY);
      orbitBy(rig.shown, yaw * level, pitch * level);
    }

    camera.position.copy(rig.shown.position);
    camera.up.copy(rig.shown.up);
    camera.lookAt(rig.shown.target);
    if (camera instanceof PerspectiveCamera && Math.abs(camera.fov - rig.shown.fov) > 1e-4) {
      camera.fov = rig.shown.fov;
      camera.updateProjectionMatrix();
    }

    cameraMoving.current = moving;
    if (moving) three.invalidate();
    if (useCameraMotion.getState().moving !== moving) useCameraMotion.setState({ moving });
  });

  return null;
}
