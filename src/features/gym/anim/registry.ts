/**
 * The exercise demonstration registry: one entry per built-in exercise, saying
 * what it works, what it needs, how to do it, and whether it has a verified 3D
 * demonstration.
 *
 * Only clips that have passed the checks in tests/gym-anim.test.ts and a visual
 * review are marked `verified`; nothing else is ever shown as a demonstration.
 * Everything else says plainly that its demonstration is still being made.
 */
import { BUILT_IN_EXERCISES } from '../logic';
import { guideFor, type Muscle } from '../guides';
import type { Exercise } from '../types';
import { backSquat } from './clips/backSquat';
import { frontSquat } from './clips/frontSquat';
import { powerClean } from './clips/powerClean';
import { bulgarianSplitSquat } from './clips/bulgarianSplitSquat';
import { barbellRow } from './clips/barbellRow';
import { benchPress, closeGripBench } from './clips/benchPress';
import { dumbbellBench, dumbbellFly, inclineDumbbellPress, seatedDumbbellPress } from './clips/lyingDumbbell';
import { skullCrusher } from './clips/skullCrusher';
import { inclineBench } from './clips/inclineBench';
import { preacherCurl } from './clips/preacherCurl';
import { deadlift } from './clips/deadlift';
import { dumbbellCurl, hammerCurl } from './clips/dumbbellCurl';
import { barbellCurl } from './clips/barbellCurl';
import { overheadTricepsExtension } from './clips/overheadTricepsExtension';
import { gobletSquat } from './clips/gobletSquat';
import { calfRaise } from './clips/calfRaise';
import { gluteBridge } from './clips/gluteBridge';
import { hipThrust } from './clips/hipThrust';
import { overheadPress } from './clips/overheadPress';
import { dumbbellRow } from './clips/dumbbellRow';
import { frontRaise, lateralRaise, rearDeltFly } from './clips/lateralRaise';
import { latPulldown } from './clips/latPulldown';
import { legPress } from './clips/legPress';
import { chinUp, pullUp } from './clips/pullUp';
import { hangingLegRaise } from './clips/hangingLegRaise';
import { dips } from './clips/dips';
import { plank } from './clips/plank';
import { crunch } from './clips/crunch';
import { pushdown } from './clips/pushdown';
import { facePull } from './clips/facePull';
import { cableCrunch } from './clips/cableCrunch';
import { seatedRow } from './clips/seatedRow';
import { cableFly } from './clips/cableFly';
import { legExtension } from './clips/legExtension';
import { legCurl } from './clips/legCurl';
import { abWheelRollout } from './clips/abWheel';
import { russianTwist } from './clips/russianTwist';
import { kettlebellSwing } from './clips/kettlebellSwing';
import { rowingMachine } from './clips/rowingMachine';
import { stationaryBike } from './clips/stationaryBike';
import { burpee } from './clips/burpee';
import { walkingLunge } from './clips/walkingLunge';
import { jumpRope } from './clips/jumpRope';
import { treadmillRun } from './clips/treadmillRun';
import { romanianDeadlift } from './clips/romanianDeadlift';
import { pushUp } from './clips/pushUp';
import { singleLegBoxSquat } from './clips/singleLegBoxSquat';
import type { CameraAngle, Clip, EquipmentKind } from './types';

/**
 * Where an exercise's demonstration stands after the December 2026 audit. Only `verified`
 * clips are ever shown; every other class says what is wrong or missing.
 */
export type AnimationStatus =
  | 'verified'
  | 'needsAnimationCorrection'
  | 'needsAnatomyCorrection'
  | 'needsEquipmentCorrection'
  | 'needsMuscleMappingCorrection'
  | 'missingAnimation';

export const STATUS_LABEL: Record<AnimationStatus, string> = {
  verified: 'Verified',
  needsAnimationCorrection: 'Needs animation correction',
  needsAnatomyCorrection: 'Needs anatomy correction',
  needsEquipmentCorrection: 'Needs equipment correction',
  needsMuscleMappingCorrection: 'Needs muscle mapping correction',
  missingAnimation: 'Missing animation',
};

/** The one base character every demonstration uses. */
export const BASE_CHARACTER = {
  id: 'allward-base-m',
  description: 'Original muscular male figure, light-grey skin, black athletic shorts, minimal face',
  source: 'Built from MakeHuman CC0 assets by scripts/human/build_human.py',
  asset: 'src/features/gym/human/humanModel.ts',
  heightM: 1.78,
} as const;

/** How the demonstration is filmed: the default angle, and the range of directions searched for each angle. */
export interface CameraConfig {
  defaultAngle: CameraAngle;
  ranges: Clip['views'];
}

export interface ExerciseAsset {
  id: string;
  name: string;
  category: Exercise['muscle'];
  primary: Muscle[];
  secondary: Muscle[];
  /** Equipment as the guide names it. */
  equipment: string;
  /** The modelled equipment the clip places (verified clips only). */
  equipmentConfig: EquipmentKind[];
  /** Where and how the hands (and feet, where they are fixed) hold on. */
  gripConstraints: string;
  /** The set-up the repetition starts from. */
  startingPose: string;
  instructions: string[];
  /** Source file of the clip (authored in code), when there is one. */
  animationAsset: string | null;
  character: typeof BASE_CHARACTER.id;
  camera: CameraConfig | null;
  /** Seconds for one repetition at 1x (verified clips only). */
  durationSeconds: number | null;
  /** Thumbnails are drawn from the muscle map, so every exercise has one. */
  thumbnail: 'muscleMap';
  status: AnimationStatus;
  verifiedOn: string | null;
  /** What building or correcting the demonstration needs (equipment, rig support, or captured motion). */
  requirements: string[];
  /** The verified clip itself (only for verified entries). */
  clip: Clip | null;
}

interface ClipEntry { clip: Clip; asset: string; verifiedOn: string; grip: string; start: string }

/**
 * Verified clips. Add an entry only after the clip passes every check and its whole
 * repetition has been reviewed visually (start, middle, end and the frames between).
 * Re-checked on 20 Dec 2026 after the muscle-region, clothing and lighting changes.
 */
const VERIFIED: Record<string, ClipEntry> = {
  'ex-bench': {
    clip: benchPress, asset: 'src/features/gym/anim/clips/benchPress.ts', verifiedOn: '2026-12-20',
    grip: 'Both hands on the bar a little wider than the shoulders, full grip with the thumb wrapped; fixed to the bar (1 mm).',
    start: 'Lying on the bench, eyes under the bar, arms straight over the shoulders, feet flat.',
  },
  'ex-cgbp': {
    clip: closeGripBench, asset: 'src/features/gym/anim/clips/benchPress.ts', verifiedOn: '2026-12-21',
    grip: 'Both hands on the bar at shoulder width, full grip with the thumb wrapped; fixed to the bar (1 mm).',
    start: 'Lying on the bench, eyes under the bar, arms straight over the shoulders, elbows tucked, feet flat.',
  },
  'ex-db-bench': {
    clip: dumbbellBench, asset: 'src/features/gym/anim/clips/lyingDumbbell.ts', verifiedOn: '2026-12-21',
    grip: 'Palms towards the feet, each dumbbell centred in the hand; feet planted.',
    start: 'Lying on a flat bench, arms straight over the shoulders, the dumbbells close together.',
  },
  'ex-db-fly': {
    clip: dumbbellFly, asset: 'src/features/gym/anim/clips/lyingDumbbell.ts', verifiedOn: '2026-12-21',
    grip: 'Palms facing each other, each dumbbell centred in the hand; elbows softly bent; feet planted.',
    start: 'Lying on a flat bench, the dumbbells together over the chest.',
  },
  'ex-skull': {
    clip: skullCrusher, asset: 'src/features/gym/anim/clips/skullCrusher.ts', verifiedOn: '2026-12-21',
    grip: 'Overhand on the EZ bar\'s close (inner) grip, palms turned part way in; fixed to the bar; feet planted.',
    start: 'Lying on a flat bench, arms straight over the shoulders, upper arms tipped slightly back.',
  },
  'ex-incline-db': {
    clip: inclineDumbbellPress, asset: 'src/features/gym/anim/clips/lyingDumbbell.ts', verifiedOn: '2026-12-21',
    grip: 'Palms towards the feet, each dumbbell centred in the hand; feet planted.',
    start: 'Lying back on a bench set to 30°, arms straight over the shoulders.',
  },
  'ex-db-shoulder': {
    clip: seatedDumbbellPress, asset: 'src/features/gym/anim/clips/lyingDumbbell.ts', verifiedOn: '2026-12-21',
    grip: 'Palms forward, each dumbbell centred in the hand; back and head on the pad; feet planted.',
    start: 'Sitting tall on a bench set almost upright, arms straight overhead.',
  },
  'ex-incline-bench': {
    clip: inclineBench, asset: 'src/features/gym/anim/clips/inclineBench.ts', verifiedOn: '2026-12-21',
    grip: 'Both hands on the bar a little wider than the shoulders, full grip with the thumb wrapped; fixed to the bar (1 mm).',
    start: 'Lying back on a bench set to 30°, eyes under the racked bar, arms straight over the shoulders, feet flat.',
  },
  'ex-preacher': {
    clip: preacherCurl, asset: 'src/features/gym/anim/clips/preacherCurl.ts', verifiedOn: '2026-12-21',
    grip: 'Underhand on the EZ bar\'s wide (outer) angled grip, about shoulder-width; upper arms on the pad; feet planted.',
    start: 'Sitting at a preacher bench, armpits at the top of the pad, arms almost straight.',
  },
  'ex-glute-bridge': {
    clip: gluteBridge, asset: 'src/features/gym/anim/clips/gluteBridge.ts', verifiedOn: '2026-12-20',
    grip: 'Hands flat on the mat at the sides; feet flat, hip-width, fixed.',
    start: 'Lying on the mat, knees bent, upper back and head on the mat.',
  },
  'ex-deadlift': {
    clip: deadlift, asset: 'src/features/gym/anim/clips/deadlift.ts', verifiedOn: '2026-12-20',
    grip: 'Overhand, hands just outside the legs, fixed to the bar (3 mm); feet planted.',
    start: 'Bar on the floor over mid-foot, hips above the knees, shoulders just in front of the bar.',
  },
  'ex-db-curl': {
    clip: dumbbellCurl, asset: 'src/features/gym/anim/clips/dumbbellCurl.ts', verifiedOn: '2026-12-20',
    grip: 'Underhand, each dumbbell centred in the hand; elbows fixed by the sides.',
    start: 'Standing, arms hanging, palms forward.',
  },
  'ex-hammer': {
    clip: hammerCurl, asset: 'src/features/gym/anim/clips/dumbbellCurl.ts', verifiedOn: '2026-12-21',
    grip: 'Neutral (palms facing in, thumbs up), each dumbbell centred in the hand; elbows fixed by the sides.',
    start: 'Standing, arms hanging, palms facing the thighs.',
  },
  'ex-curl': {
    clip: barbellCurl, asset: 'src/features/gym/anim/clips/barbellCurl.ts', verifiedOn: '2026-12-21',
    grip: 'Underhand, hands shoulder-width on one rigid bar; elbows fixed just in front of the sides.',
    start: 'Standing tall, arms hanging, bar resting just in front of the thighs.',
  },
  'ex-front-raise': {
    clip: frontRaise, asset: 'src/features/gym/anim/clips/lateralRaise.ts', verifiedOn: '2026-12-21',
    grip: 'Overhand, each dumbbell centred in the hand, handles across; elbows softly bent and held.',
    start: 'Standing tall, dumbbells hanging in front of the thighs, palms facing the body.',
  },
  'ex-oh-tri-ext': {
    clip: overheadTricepsExtension, asset: 'src/features/gym/anim/clips/overheadTricepsExtension.ts', verifiedOn: '2026-12-21',
    grip: 'Both hands on one dumbbell: a fist either side of the handle, the top head resting on them; upper arms fixed beside the head.',
    start: 'Standing tall, the dumbbell held overhead on almost straight arms.',
  },
  'ex-goblet': {
    clip: gobletSquat, asset: 'src/features/gym/anim/clips/gobletSquat.ts', verifiedOn: '2026-12-21',
    grip: 'Both hands under the top head of one dumbbell (a fist either side of the handle), held against the chest; feet planted.',
    start: 'Standing tall, feet a little wider than the hips, toes turned out, the dumbbell upright at the chest.',
  },
  'ex-rear-delt': {
    clip: rearDeltFly, asset: 'src/features/gym/anim/clips/lateralRaise.ts', verifiedOn: '2026-12-21',
    grip: 'Neutral, each dumbbell centred in the hand; elbows softly bent and held; feet planted.',
    start: 'Hinged forward about 60°, back flat, knees soft, dumbbells hanging under the chest.',
  },
  'ex-calf': {
    clip: calfRaise, asset: 'src/features/gym/anim/clips/calfRaise.ts', verifiedOn: '2026-12-21',
    grip: 'Neutral, a dumbbell in each hand at the sides; the balls of the feet on the step, toes fixed flat.',
    start: 'Standing tall on a low step, heels hanging off its back edge and lowered for a stretch.',
  },
  'ex-squat': {
    clip: backSquat, asset: 'src/features/gym/anim/clips/backSquat.ts', verifiedOn: '2026-12-20',
    grip: 'Bar on the upper back; hands at the rings, elbows down, fixed to the bar (2 mm); feet planted.',
    start: 'Standing tall under the bar in front of squat stands, feet a little wider than the hips.',
  },
  'ex-front-squat': {
    clip: frontSquat, asset: 'src/features/gym/anim/clips/frontSquat.ts', verifiedOn: '2026-12-22',
    grip: 'Cross-arm hold: bar on the front of the shoulders; each hand flat on top of the bar over the opposite shoulder (2 mm), left forearm above the right, elbows high; feet planted.',
    start: 'Standing tall with the bar on the front of the shoulders, in front of squat stands, feet a little wider than the hips.',
  },
  'ex-clean': {
    clip: powerClean, asset: 'src/features/gym/anim/clips/powerClean.ts', verifiedOn: '2026-12-24',
    grip: 'Clean grip, hands a little wider than the shoulders, fixed to the bar (2 mm); hooked round it in the pull, letting it roll onto the fingers for a fingertip front rack, elbows forward; balls of the feet planted, heels up only in the jump.',
    start: 'Bar on the floor over the middle of the feet, hips above the knees, arms long, as for a deadlift.',
  },
  'ex-db-row': {
    clip: dumbbellRow, asset: 'src/features/gym/anim/clips/dumbbellRow.ts', verifiedOn: '2026-12-20',
    grip: 'Neutral grip, dumbbell centred in the left hand; right knee and palm fixed on the bench, left foot planted.',
    start: 'Back flat over the bench, working arm hanging straight.',
  },
  'ex-lateral': {
    clip: lateralRaise, asset: 'src/features/gym/anim/clips/lateralRaise.ts', verifiedOn: '2026-12-20',
    grip: 'Neutral grip, each dumbbell centred in the hand (2 mm); feet planted.',
    start: 'Standing, arms at the sides, knees soft.',
  },
  'ex-bss': {
    clip: bulgarianSplitSquat, asset: 'src/features/gym/anim/clips/bulgarianSplitSquat.ts', verifiedOn: '2026-12-20',
    grip: 'Neutral grip, dumbbells hanging; front foot flat, top of the back foot on the bench pad (3 mm).',
    start: 'Standing tall on the front (left) leg, back foot laces-down on the bench.',
  },
  'ex-pullup': {
    clip: pullUp, asset: 'src/features/gym/anim/clips/pullUp.ts', verifiedOn: '2026-12-20',
    grip: 'Overhand, a little wider than the shoulders, both hands fixed to the bar (2 mm).',
    start: 'Dead hang, arms straight, feet clear of the floor.',
  },
  'ex-chinup': {
    clip: chinUp, asset: 'src/features/gym/anim/clips/pullUp.ts', verifiedOn: '2026-12-21',
    grip: 'Underhand, about shoulder-width, both hands fixed to the bar (2 mm).',
    start: 'Dead hang, arms straight, feet clear of the floor.',
  },
  'ex-hlr': {
    clip: hangingLegRaise, asset: 'src/features/gym/anim/clips/hangingLegRaise.ts', verifiedOn: '2026-12-21',
    grip: 'Overhand, a little wider than the shoulders, both hands fixed to the bar (2 mm).',
    start: 'Still, straight-armed hang, legs together and feet clear of the floor.',
  },
  'ex-dips': {
    clip: dips, asset: 'src/features/gym/anim/clips/dips.ts', verifiedOn: '2026-12-21',
    grip: 'Palms facing in on parallel bars about shoulder-width apart, both hands fixed to the bars (2 mm).',
    start: 'Supported on straight arms, shoulders down, knees bent with the feet behind.',
  },
  'ex-plank': {
    clip: plank, asset: 'src/features/gym/anim/clips/plank.ts', verifiedOn: '2026-12-21',
    grip: 'Forearms flat on the mat, elbows under the shoulders, hands flat; toes tucked under.',
    start: 'Straight line from head to heels, held with one slow breath.',
  },
  'ex-crunch': {
    clip: crunch, asset: 'src/features/gym/anim/clips/crunch.ts', verifiedOn: '2026-12-21',
    grip: 'Fingertips resting lightly by the head behind the ears, elbows out; feet flat, knees bent.',
    start: 'Lying on the back on the mat, lower back and head resting on it.',
  },
  'ex-pushdown': {
    clip: pushdown, asset: 'src/features/gym/anim/clips/pushdown.ts', verifiedOn: '2026-12-21',
    grip: 'Rope on a high cable, palms facing each other, both hands fixed to its strands; feet planted.',
    start: 'Standing facing the column, leaning forward a little, elbows tucked at the sides and forearms about level.',
  },
  'ex-face-pull': {
    clip: facePull, asset: 'src/features/gym/anim/clips/facePull.ts', verifiedOn: '2026-12-21',
    grip: 'Rope on a cable at about head height, palms facing each other, both hands fixed to its strands; feet planted.',
    start: 'Standing tall facing the column, arms reaching straight out towards the pulley.',
  },
  'ex-cable-crunch': {
    clip: cableCrunch, asset: 'src/features/gym/anim/clips/cableCrunch.ts', verifiedOn: '2026-12-21',
    grip: 'Rope on a high cable, fists beside the jaw with palms in and elbows in front, both hands fixed to its strands; knees and the tops of the feet on the mat.',
    start: 'Kneeling facing the column, thighs upright under the hips, trunk leaning forward a little.',
  },
  'ex-seated-row': {
    clip: seatedRow, asset: 'src/features/gym/anim/clips/seatedRow.ts', verifiedOn: '2026-12-21',
    grip: 'Close-grip (V) handle, palms facing each other, both hands fixed to it; seated, feet on the footplate.',
    start: 'Sitting tall on the seat, knees a little bent, arms straight out to the handle with the shoulders reaching forward.',
  },
  'ex-cable-fly': {
    clip: cableFly, asset: 'src/features/gym/anim/clips/cableFly.ts', verifiedOn: '2026-12-21',
    grip: 'A single handle in each hand, thumbs up, both hands fixed to them; short split stance, feet planted, back heel up.',
    start: 'Standing between the columns, leaning forward a little, arms out wide at shoulder height with a slight bend in the elbows.',
  },
  'ex-leg-ext': {
    clip: legExtension, asset: 'src/features/gym/anim/clips/legExtension.ts', verifiedOn: '2026-12-21',
    grip: 'Hands on the grips beside the seat (fixed, 2 mm); back on the pad; the roller on the front of the lower shins.',
    start: 'Seated, knees at the seat’s front edge in line with the pivot, bent about a right angle.',
  },
  'ex-leg-curl': {
    clip: legCurl, asset: 'src/features/gym/anim/clips/legCurl.ts', verifiedOn: '2026-12-21',
    grip: 'Overhand on the handles in front, under the end of the pad (fixed, 2 mm); hips and chest on the pad; the roller on the backs of the lower legs.',
    start: 'Lying face down, knees just past the end of the pad in line with the pivot, legs almost straight.',
  },
  'ex-ab-wheel': {
    clip: abWheelRollout, asset: 'src/features/gym/anim/clips/abWheel.ts', verifiedOn: '2026-12-21',
    grip: 'Overhand on the wheel’s grips (fixed, 2 mm), arms straight; knees and the tops of the feet on a pad; the wheel rolls on the floor without slipping.',
    start: 'Kneeling, hips bent, the wheel on the floor just in front of the shoulders.',
  },
  'ex-russian': {
    clip: russianTwist, asset: 'src/features/gym/anim/clips/russianTwist.ts', verifiedOn: '2026-12-21',
    grip: 'Palms flat on the sides of a medicine ball (fixed, 2 mm); seat and feet on the mat; the ball beside each hip at the ends of the turn.',
    start: 'Sitting, knees bent and heels down, leaning back with a long back, the ball held over the lap.',
  },
  'ex-kb-swing': {
    clip: kettlebellSwing, asset: 'src/features/gym/anim/clips/kettlebellSwing.ts', verifiedOn: '2026-12-21',
    grip: 'Both hands overhand on the handle (fixed, 2 mm), arms straight; feet planted a little wider than the hips.',
    start: 'At the back of the swing: hips hinged with a flat back, the bell between the legs behind the knees.',
  },
  'ex-row-erg': {
    clip: rowingMachine, asset: 'src/features/gym/anim/clips/rowingMachine.ts', verifiedOn: '2026-12-21',
    grip: 'Both hands overhand on the handle (fixed, 2 mm), which runs level; seated on the sliding seat; the balls of the feet strapped to the plates.',
    start: 'At the catch: shins near vertical, trunk forward from the hips, arms straight, heels a little off the plates.',
  },
  'ex-bike': {
    clip: stationaryBike, asset: 'src/features/gym/anim/clips/stationaryBike.ts', verifiedOn: '2026-12-23',
    grip: 'Both hands on the handlebar grips (fixed, 2 mm), elbows bent; seated on the saddle, the seat shaped onto it; the balls of the feet on the pedals.',
    start: 'Left crank straight up: the left knee high, the right leg near straight at the bottom of its stroke.',
  },
  'ex-burpee': {
    clip: burpee, asset: 'src/features/gym/anim/clips/burpee.ts', verifiedOn: '2026-12-23',
    grip: 'Hands flat on the mat (fixed, 1 mm) from the squat through the plank and push-up and back; free in the air for the jump. Feet flat standing, on the toes in the plank.',
    start: 'Standing tall on the mat, feet about hip-width apart, arms by the sides.',
  },
  'ex-lunge': {
    clip: walkingLunge, asset: 'src/features/gym/anim/clips/walkingLunge.ts', verifiedOn: '2026-12-24',
    grip: 'A dumbbell in each hand at the sides (fixed, 2 mm). Each foot stays put against the floor while it is down (1 mm): flat, then up on its ball as the back foot.',
    start: 'At the bottom of a lunge, left foot in front and right knee just off the floor; the camera walks alongside.',
  },
  'ex-jump-rope': {
    clip: jumpRope, asset: 'src/features/gym/anim/clips/jumpRope.ts', verifiedOn: '2026-12-21',
    grip: 'A handle upright in each fist (fixed, 2 mm), elbows by the sides; the wrists turn the rope in small circles.',
    start: 'Landing on the balls of the feet, heels off the floor, the rope coming over the head.',
  },
  'ex-run': {
    clip: treadmillRun, asset: 'src/features/gym/anim/clips/treadmillRun.ts', verifiedOn: '2026-12-21',
    grip: 'No handrails: hands loosely closed, arms swinging; each foot goes back with the belt while it is on it.',
    start: 'The left foot landing under the body, the right leg folded behind.',
  },
  'ex-rdl': {
    clip: romanianDeadlift, asset: 'src/features/gym/anim/clips/romanianDeadlift.ts', verifiedOn: '2026-12-20',
    grip: 'Overhand, hands just outside the legs, fixed to the bar (3 mm); feet planted.',
    start: 'Standing tall with the bar at the hips, knees soft.',
  },
  'ex-ohp': {
    clip: overheadPress, asset: 'src/features/gym/anim/clips/overheadPress.ts', verifiedOn: '2026-12-20',
    grip: 'Overhand, hands just outside the shoulders, fixed to the bar; feet planted.',
    start: 'Standing, bar resting on the front of the shoulders, elbows a little in front.',
  },
  'ex-pushup': {
    clip: pushUp, asset: 'src/features/gym/anim/clips/pushUp.ts', verifiedOn: '2026-12-20',
    grip: 'Palms flat on the mat a little wider than the shoulders, fingers forward; toes tucked; all fixed.',
    start: 'High plank, arms almost straight, body in a straight line.',
  },
  'ex-row': {
    clip: barbellRow, asset: 'src/features/gym/anim/clips/barbellRow.ts', verifiedOn: '2026-12-20',
    grip: 'Overhand, a little wider than the shoulders, both hands fixed to the bar (3 mm); feet planted.',
    start: 'Hinged forward about 60° with a flat back and soft knees, the bar hanging at arm’s length under the shoulders.',
  },
  'ex-hip-thrust': {
    clip: hipThrust, asset: 'src/features/gym/anim/clips/hipThrust.ts', verifiedOn: '2026-12-20',
    grip: 'Overhand, hands just outside the bar pad and the hips, fixed to the bar (3 mm); upper back resting on the bench edge; feet flat and planted.',
    start: 'Upper back against the long edge of a bench, the padded bar in the hip crease, hips low and bent to about 100°.',
  },
  'ex-lat-pulldown': {
    clip: latPulldown, asset: 'src/features/gym/anim/clips/latPulldown.ts', verifiedOn: '2026-12-20',
    grip: 'Overhand on the lat bar, a little wider than the shoulders, both hands fixed to it (3 mm); thighs under the knee roller, feet flat and planted.',
    start: 'Seated facing the machine, leaning back about 10°, arms straight overhead holding the bar.',
  },
  'ex-leg-press': {
    clip: legPress, asset: 'src/features/gym/anim/clips/legPress.ts', verifiedOn: '2026-12-20',
    grip: 'Hands on the angled handles beside the seat (fixed to them, 3 mm); back, head and glutes on the pads; both feet flat on the footplate, hip-width, heels down.',
    start: 'Seated in a 45° leg press, legs pressed out with the knees just short of straight (about 12°).',
  },
  'ex-single-leg-box-squat': {
    clip: singleLegBoxSquat, asset: 'src/features/gym/anim/clips/singleLegBoxSquat.ts', verifiedOn: '2026-12-20',
    grip: 'No hold; the standing (left) foot is planted, the right leg held clear of the floor.',
    start: 'Standing on the left leg in front of a box, the right leg held out in front.',
  },
};

/**
 * What each missing demonstration needs before it can be built to the same standard, beyond
 * its own clip. Where a movement is fast, airborne or a whole-body skill, captured motion
 * (a professionally recorded animation) is recommended instead of an authored substitute.
 */
const REQUIREMENTS: Record<string, string[]> = {
};

/** The next demonstrations to build, in order (the founder's priority list, Dec 2026). */
export const NEXT_CLIPS: readonly string[] = [];

export const EXERCISE_ASSETS: Record<string, ExerciseAsset> = Object.fromEntries(
  BUILT_IN_EXERCISES.map((e) => {
    const g = guideFor(e.id);
    const v = VERIFIED[e.id];
    const asset: ExerciseAsset = {
      id: e.id,
      name: e.name,
      category: e.muscle,
      primary: g?.primary ?? [],
      secondary: g?.secondary ?? [],
      equipment: g?.equipment ?? '',
      equipmentConfig: v ? [...v.clip.equipment] : [],
      gripConstraints: v?.grip ?? '',
      startingPose: v?.start ?? g?.steps[0] ?? '',
      instructions: g?.steps ?? [],
      animationAsset: v?.asset ?? null,
      character: BASE_CHARACTER.id,
      camera: v ? { defaultAngle: 'threeQuarter', ranges: v.clip.views } : null,
      durationSeconds: v?.clip.seconds ?? null,
      thumbnail: 'muscleMap',
      status: v ? 'verified' : 'missingAnimation',
      verifiedOn: v?.verifiedOn ?? null,
      requirements: v ? [] : REQUIREMENTS[e.id] ?? [],
      clip: v?.clip ?? null,
    };
    return [e.id, asset];
  }),
);

/** How many exercises are in each audit class. */
export function auditSummary(): Record<AnimationStatus, number> {
  const out = Object.fromEntries(Object.keys(STATUS_LABEL).map((k) => [k, 0])) as Record<AnimationStatus, number>;
  for (const a of Object.values(EXERCISE_ASSETS)) out[a.status]++;
  return out;
}

/** The verified clip for an exercise, or null if its demonstration is not ready. */
export function verifiedClip(exerciseId: string): Clip | null {
  const a = EXERCISE_ASSETS[exerciseId];
  return a?.status === 'verified' ? a.clip : null;
}
