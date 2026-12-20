/**
 * How-to guides for the built-in exercise library. Written for ALLWARD
 * (not copied from any other app or source). General guidance only — not a
 * substitute for a qualified coach or medical advice.
 */
import type { Exercise, MuscleGroup } from './types';

export type Muscle =
  | 'chest' | 'frontDelts' | 'sideDelts' | 'rearDelts' | 'traps' | 'lats' | 'upperBack' | 'lowerBack'
  | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'obliques' | 'hipFlexors'
  | 'glutes' | 'quads' | 'hamstrings' | 'adductors' | 'calves' | 'heart';

export const MUSCLE_NAMES: Record<Muscle, string> = {
  chest: 'Chest', frontDelts: 'Front shoulders', sideDelts: 'Side shoulders', rearDelts: 'Rear shoulders',
  traps: 'Traps', lats: 'Lats', upperBack: 'Upper back', lowerBack: 'Lower back', biceps: 'Biceps',
  triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', obliques: 'Obliques', hipFlexors: 'Hip flexors',
  glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', adductors: 'Inner thighs', calves: 'Calves',
  heart: 'Heart & lungs',
};

export interface ExerciseGuide {
  primary: Muscle[];
  secondary: Muscle[];
  equipment: string;
  steps: string[];
  tips: string[];
  mistakes: string[];
}

const g = (primary: Muscle[], secondary: Muscle[], equipment: string, steps: string[], tips: string[], mistakes: string[]): ExerciseGuide =>
  ({ primary, secondary, equipment, steps, tips, mistakes });

export const EXERCISE_GUIDES: Record<string, ExerciseGuide> = {
  // ── Chest ────────────────────────────────────────────────
  'ex-bench': g(['chest'], ['frontDelts', 'triceps'], 'Barbell, flat bench, rack', [
    'Lie on the bench with your eyes under the bar and feet flat on the floor.',
    'Grip the bar a little wider than shoulder-width. Squeeze your shoulder blades together and down.',
    'Unrack the bar and hold it over your shoulders with straight arms.',
    'Lower it under control to your mid-chest, elbows about 45–70° from your body.',
    'Press back up to straight arms, keeping your back and feet in place.',
  ], ['Keep a slight arch and your glutes on the bench.', 'Use a spotter or safety arms when going heavy.'], [
    'Bouncing the bar off your chest.', 'Flaring the elbows straight out to the sides.', 'Lifting your hips off the bench.',
  ]),
  'ex-incline-db': g(['chest'], ['frontDelts', 'triceps'], 'Dumbbells, incline bench (30–45°)', [
    'Set the bench to a low incline and sit with a dumbbell on each thigh.',
    'Lie back and bring the dumbbells to the sides of your upper chest.',
    'Press up until your arms are straight and the dumbbells are over your shoulders.',
    'Lower slowly until you feel a stretch across your upper chest.',
  ], ['A lower incline keeps more of the work on the chest.', 'Keep your wrists stacked over your elbows.'], [
    'Setting the bench too steep, which turns it into a shoulder press.', 'Clanging the dumbbells together at the top.',
  ]),
  'ex-db-fly': g(['chest'], ['frontDelts'], 'Dumbbells, flat bench', [
    'Lie on a flat bench holding dumbbells above your chest, palms facing each other.',
    'With a soft bend in your elbows, open your arms out wide in an arc.',
    'Stop when you feel a good stretch in your chest, with elbows level with the bench.',
    'Squeeze your chest to bring the dumbbells back up along the same arc.',
  ], ['Think “hugging a tree”.', 'Use lighter weights than for pressing.'], [
    'Bending the elbows so much it becomes a press.', 'Dropping the weights too low and straining the shoulders.',
  ]),
  'ex-pushup': g(['chest'], ['triceps', 'frontDelts', 'abs'], 'None', [
    'Start in a high plank with hands slightly wider than your shoulders.',
    'Brace your stomach and glutes so your body is a straight line from head to heels.',
    'Bend your elbows to lower your chest towards the floor.',
    'Push the floor away to return to the start.',
  ], ['Elbows angle back at about 45°, not straight out.', 'Too hard? Put your hands on a bench or do them from your knees.'], [
    'Letting the hips sag or pike up.', 'Only going halfway down.',
  ]),
  'ex-dips': g(['chest', 'triceps'], ['frontDelts'], 'Parallel bars or dip station', [
    'Support yourself on the bars with straight arms and shoulders pressed down.',
    'Lean slightly forward and bend your elbows to lower your body.',
    'Go down until your upper arms are about parallel to the floor, or as far as is comfortable.',
    'Press back up to straight arms.',
  ], ['More forward lean = more chest; more upright = more triceps.', 'Use an assisted machine or band if you can’t do full reps yet.'], [
    'Dropping too deep and straining the front of the shoulder.', 'Shrugging the shoulders up to the ears.',
  ]),
  'ex-cable-fly': g(['chest'], ['frontDelts'], 'Cable machine with two pulleys', [
    'Set both pulleys around shoulder height and hold a handle in each hand.',
    'Step forward into a split stance with a slight bend in your elbows.',
    'Bring your hands together in front of your chest in a wide arc.',
    'Pause and squeeze, then let your arms open back out under control.',
  ], ['Keep the elbow bend the same throughout.', 'Try high or low pulley positions to work different parts of the chest.'], [
    'Using momentum by rocking the body.', 'Turning it into a press by bending the elbows more.',
  ]),
  // ── Back ─────────────────────────────────────────────────
  'ex-deadlift': g(['hamstrings', 'glutes', 'lowerBack'], ['upperBack', 'traps', 'forearms', 'quads'], 'Barbell, plates', [
    'Stand with the bar over your mid-foot, feet about hip-width apart.',
    'Hinge at the hips and bend your knees to grip the bar just outside your legs.',
    'Flatten your back, lift your chest and pull the slack out of the bar.',
    'Push the floor away and stand up, keeping the bar close to your legs.',
    'Lock out with hips and knees straight, then lower the bar the same way.',
  ], ['Brace your stomach before every rep.', 'The bar should travel in a straight vertical line.'], [
    'Rounding the lower back.', 'Jerking the bar off the floor.', 'Leaning back excessively at the top.',
  ]),
  'ex-row': g(['upperBack', 'lats'], ['rearDelts', 'biceps', 'lowerBack'], 'Barbell', [
    'Hold the bar with an overhand grip slightly wider than your shoulders.',
    'Hinge forward until your torso is about 45° or lower, back flat, knees soft.',
    'Pull the bar to your lower ribs, driving your elbows back.',
    'Lower it under control until your arms are straight.',
  ], ['Keep your torso angle fixed — no standing up as you pull.', 'Squeeze your shoulder blades together at the top.'], [
    'Using the legs and hips to swing the weight.', 'Rounding the back.',
  ]),
  'ex-db-row': g(['lats', 'upperBack'], ['rearDelts', 'biceps'], 'Dumbbell, flat bench', [
    'Put one knee and the same-side hand on a bench, back flat.',
    'Hold a dumbbell in the other hand with your arm hanging straight.',
    'Pull the dumbbell towards your hip, keeping your elbow close.',
    'Lower it slowly to a full stretch and repeat, then switch sides.',
  ], ['Think about pulling with your elbow, not your hand.', 'Keep your shoulders level.'], [
    'Twisting the torso to lift the weight.', 'Shrugging the shoulder up instead of pulling back.',
  ]),
  'ex-pullup': g(['lats'], ['biceps', 'upperBack', 'forearms'], 'Pull-up bar', [
    'Hang from the bar with an overhand grip a little wider than your shoulders.',
    'Pull your shoulders down and back, then pull yourself up.',
    'Keep going until your chin clears the bar.',
    'Lower yourself under control to a full hang.',
  ], ['Use a band or assisted machine to build up to full reps.', 'Keep your legs still to avoid swinging.'], [
    'Kipping or swinging to get up.', 'Doing half reps without a full hang.',
  ]),
  'ex-chinup': g(['lats', 'biceps'], ['upperBack', 'forearms'], 'Pull-up bar', [
    'Hang with an underhand grip, hands about shoulder-width apart.',
    'Brace your stomach and pull your chest towards the bar.',
    'Get your chin over the bar, squeezing your back and biceps.',
    'Lower slowly to straight arms.',
  ], ['Often a little easier than pull-ups — a good place to start.'], [
    'Craning the neck to get the chin over.', 'Dropping quickly on the way down.',
  ]),
  'ex-lat-pulldown': g(['lats'], ['biceps', 'upperBack'], 'Lat pulldown machine', [
    'Adjust the thigh pad so your legs are locked in.',
    'Grip the bar a little wider than your shoulders.',
    'Lean back slightly and pull the bar to your upper chest.',
    'Let it rise slowly until your arms are straight.',
  ], ['Lead with your elbows driving down towards your hips.', 'Keep your chest up.'], [
    'Pulling the bar behind the neck.', 'Leaning way back and using body weight.',
  ]),
  'ex-seated-row': g(['upperBack', 'lats'], ['rearDelts', 'biceps'], 'Cable row machine', [
    'Sit with your feet on the platform and knees slightly bent.',
    'Hold the handle with straight arms and a tall back.',
    'Pull the handle to your stomach, squeezing your shoulder blades together.',
    'Return slowly until your arms are straight, letting your shoulders reach forward slightly.',
  ], ['Keep your torso mostly still.', 'Pause for a second at the squeeze.'], [
    'Rocking back and forth to move the weight.', 'Rounding the lower back.',
  ]),
  // ── Shoulders ────────────────────────────────────────────
  'ex-ohp': g(['frontDelts', 'sideDelts'], ['triceps', 'upperBack', 'abs'], 'Barbell, rack', [
    'Stand with the bar on your front shoulders, hands just outside shoulder-width.',
    'Squeeze your glutes and brace your stomach.',
    'Press the bar straight up, moving your head back slightly to let it pass.',
    'Finish with the bar over the middle of your head and arms locked, then lower to your shoulders.',
  ], ['Push your head “through the window” once the bar passes your face.', 'Keep your ribs down.'], [
    'Leaning back and turning it into an incline press.', 'Pressing the bar forward instead of straight up.',
  ]),
  'ex-db-shoulder': g(['frontDelts', 'sideDelts'], ['triceps'], 'Dumbbells, bench with back support', [
    'Sit upright with dumbbells at shoulder height, palms facing forward.',
    'Press the dumbbells up until your arms are straight.',
    'Lower them back to shoulder height under control.',
  ], ['Keep your back against the pad.', 'Don’t let the dumbbells drift too far forward.'], [
    'Arching the lower back off the bench.', 'Cutting the range short at the bottom.',
  ]),
  'ex-lateral': g(['sideDelts'], ['traps'], 'Dumbbells', [
    'Stand tall with a dumbbell in each hand at your sides.',
    'With a slight bend in your elbows, raise your arms out to the sides.',
    'Stop at shoulder height, leading with your elbows.',
    'Lower slowly back down.',
  ], ['Light weight and strict form work best.', 'Imagine pushing the dumbbells out to the walls.'], [
    'Swinging the body to lift heavier weights.', 'Shrugging the shoulders up.',
  ]),
  'ex-face-pull': g(['rearDelts', 'upperBack'], ['traps'], 'Cable machine with rope', [
    'Set a cable at about face height with a rope attachment.',
    'Hold the rope with thumbs pointing back and step back until your arms are straight.',
    'Pull the rope towards your face, splitting it apart and driving your elbows high.',
    'Pause, then return slowly.',
  ], ['Finish like a “double biceps” pose.', 'Great for shoulder health — use it often.'], [
    'Going too heavy and leaning back.', 'Letting the elbows drop below the hands.',
  ]),
  'ex-rear-delt': g(['rearDelts'], ['upperBack'], 'Dumbbells or reverse fly machine', [
    'Hinge forward with a flat back, dumbbells hanging under your chest.',
    'With soft elbows, raise your arms out to the sides.',
    'Squeeze the backs of your shoulders at the top.',
    'Lower slowly.',
  ], ['Keep your neck in line with your spine.', 'Small weights are normal here.'], [
    'Pulling with the back by squeezing the shoulder blades hard.', 'Using momentum.',
  ]),
  // ── Arms ─────────────────────────────────────────────────
  'ex-curl': g(['biceps'], ['forearms'], 'Barbell or EZ bar', [
    'Stand holding the bar with an underhand grip, arms straight.',
    'Keep your elbows by your sides and curl the bar up.',
    'Squeeze your biceps at the top.',
    'Lower slowly to straight arms.',
  ], ['An EZ bar can be easier on the wrists.'], [
    'Swinging the hips to lift the bar.', 'Letting the elbows move forward.',
  ]),
  'ex-db-curl': g(['biceps'], ['forearms'], 'Dumbbells', [
    'Stand or sit with dumbbells at your sides, palms forward.',
    'Curl one or both dumbbells up, keeping your elbows still.',
    'Squeeze at the top, then lower under control.',
  ], ['Turn your little finger up slightly at the top for a stronger squeeze.'], [
    'Dropping the weight quickly.', 'Leaning back to finish the rep.',
  ]),
  'ex-hammer': g(['biceps', 'forearms'], [], 'Dumbbells', [
    'Hold dumbbells at your sides with palms facing your body.',
    'Curl them up without turning your wrists.',
    'Lower slowly back to the start.',
  ], ['Works the forearms and the outer part of the arm.'], ['Swinging the weights.', 'Moving the elbows forward.']),
  'ex-pushdown': g(['triceps'], [], 'Cable machine with bar or rope', [
    'Stand facing a high cable, holding the attachment with elbows by your sides.',
    'Push down until your arms are straight.',
    'Squeeze the backs of your arms, then let the attachment rise until your forearms are about parallel to the floor.',
  ], ['Keep your upper arms still — only the forearms move.'], [
    'Leaning over the weight to push it with your body.', 'Letting the elbows flare out.',
  ]),
  'ex-skull': g(['triceps'], [], 'EZ bar or dumbbells, flat bench', [
    'Lie on a bench holding the bar above your chest with arms straight.',
    'Bend only your elbows to lower the bar towards your forehead or just behind your head.',
    'Extend your elbows to raise it back up.',
  ], ['Lowering slightly behind the head gives a bigger stretch.', 'Go light at first.'], [
    'Letting the elbows drift out wide.', 'Moving the upper arms so it becomes a press.',
  ]),
  'ex-cgbp': g(['triceps'], ['chest', 'frontDelts'], 'Barbell, flat bench, rack', [
    'Set up like a bench press but grip the bar about shoulder-width apart.',
    'Lower the bar to your lower chest, keeping your elbows tucked close.',
    'Press back up to straight arms.',
  ], ['Shoulder-width is enough — a very narrow grip strains the wrists.'], [
    'Gripping too narrowly.', 'Flaring the elbows.',
  ]),
  // ── Legs ─────────────────────────────────────────────────
  'ex-squat': g(['quads', 'glutes'], ['adductors', 'hamstrings', 'lowerBack', 'abs'], 'Barbell, squat rack', [
    'Set the bar on your upper back, not your neck, and step back from the rack.',
    'Stand with feet about shoulder-width apart, toes turned out slightly.',
    'Brace your stomach, then sit down and back, pushing your knees out over your toes.',
    'Go as low as you can while keeping your back flat — ideally thighs at least parallel.',
    'Drive up through your whole foot to stand tall.',
  ], ['Keep your chest up and your heels down.', 'Set the safety bars just below your lowest point.'], [
    'Knees caving inwards.', 'Heels lifting off the floor.', 'Rounding the lower back at the bottom.',
  ]),
  'ex-front-squat': g(['quads'], ['glutes', 'upperBack', 'abs'], 'Barbell, squat rack', [
    'Rest the bar on the front of your shoulders, elbows high.',
    'Stand with feet about shoulder-width apart.',
    'Squat down, keeping your torso upright and elbows up.',
    'Drive back up to standing.',
  ], ['If your wrists are tight, cross your arms over the bar instead.'], [
    'Letting the elbows drop so the bar rolls forward.', 'Leaning the torso forward.',
  ]),
  'ex-leg-press': g(['quads', 'glutes'], ['hamstrings', 'adductors'], 'Leg press machine', [
    'Sit with your back flat against the pad and feet shoulder-width on the platform.',
    'Release the safeties and lower the platform by bending your knees.',
    'Go down until your knees are near your chest without your lower back lifting.',
    'Press back up without locking your knees hard.',
  ], ['Feet higher = more glutes and hamstrings; lower = more quads.'], [
    'Letting the lower back peel off the pad.', 'Snapping the knees straight at the top.',
  ]),
  'ex-rdl': g(['hamstrings', 'glutes'], ['lowerBack', 'forearms'], 'Barbell or dumbbells', [
    'Stand tall holding the bar at your hips, knees slightly bent.',
    'Push your hips back and slide the bar down your thighs, back flat.',
    'Go down until you feel a strong stretch in your hamstrings — usually just below the knees.',
    'Squeeze your glutes to bring your hips forward and stand up.',
  ], ['It’s a hip hinge, not a squat — the knee bend stays the same.', 'Keep the bar touching your legs.'], [
    'Rounding the back to reach lower.', 'Bending the knees more as you go down.',
  ]),
  'ex-lunge': g(['quads', 'glutes'], ['hamstrings', 'adductors', 'calves'], 'Bodyweight or dumbbells', [
    'Stand tall, holding dumbbells at your sides if using them.',
    'Take a long step forward and lower your back knee towards the floor.',
    'Push through your front foot to bring the back leg through into the next step.',
    'Keep alternating legs as you walk.',
  ], ['Keep your front knee in line with your toes.', 'Stay upright.'], [
    'Steps so short the front knee goes far past the toes.', 'Letting the front knee cave in.',
  ]),
  'ex-single-leg-box-squat': g(['quads', 'glutes'], ['hamstrings', 'adductors', 'calves'], 'Plyo box or bench about knee height', [
    'Stand just in front of a box about knee height. Shift onto one leg and lift the other foot just off the floor in front of you.',
    'Reach your arms forward, then sit your hips back and down, bending the standing knee in line with your toes.',
    'Lower under control until your glutes lightly touch the box. Do not sit down or rock back.',
    'Drive through your whole standing foot to stand tall again. Finish your reps, then switch legs.',
  ], ['Use a higher box to make it easier, and a lower one as you get stronger.', 'Keep your weight over the middle of the standing foot.'], [
    'Dropping onto the box instead of touching it.', 'The standing knee caving inwards.', 'Swinging the free leg or arms for momentum.',
  ]),
  'ex-bss': g(['quads', 'glutes'], ['adductors', 'hamstrings'], 'Bench, dumbbells optional', [
    'Stand a long step in front of a bench and rest the top of your back foot on it.',
    'Lower your back knee towards the floor by bending your front leg.',
    'Go down until your front thigh is about parallel to the floor.',
    'Drive through the front foot to stand back up. Finish your reps, then switch legs.',
  ], ['Lean forward slightly for more glutes; stay upright for more quads.'], [
    'Standing too close to the bench.', 'Pushing off with the back leg.',
  ]),
  'ex-leg-ext': g(['quads'], [], 'Leg extension machine', [
    'Sit with the pad on your lower shins and your knees in line with the machine’s pivot.',
    'Straighten your legs to lift the weight.',
    'Squeeze your thighs at the top, then lower slowly.',
  ], ['Control the lowering — don’t let the stack crash.'], ['Kicking the weight up with momentum.', 'Lifting your hips off the seat.']),
  'ex-leg-curl': g(['hamstrings'], ['calves'], 'Leg curl machine', [
    'Set up with the pad just above your heels and knees in line with the pivot.',
    'Curl your heels towards your glutes.',
    'Squeeze, then lower slowly to almost straight legs.',
  ], ['Keep your hips pressed into the pad.'], ['Lifting the hips to cheat the weight up.', 'Cutting the range short.']),
  'ex-calf': g(['calves'], [], 'Calf raise machine, step or dumbbells', [
    'Stand with the balls of your feet on a step and heels hanging off.',
    'Lower your heels to get a stretch in your calves.',
    'Push up onto your toes as high as you can.',
    'Pause at the top, then lower slowly.',
  ], ['Pause in the stretch at the bottom for a second.', 'High reps work well for calves.'], [
    'Bouncing quickly through short reps.', 'Bending the knees to help.',
  ]),
  // ── Glutes ───────────────────────────────────────────────
  'ex-hip-thrust': g(['glutes'], ['hamstrings', 'quads'], 'Barbell, bench, bar pad', [
    'Sit on the floor with your upper back against a bench and the padded bar over your hips.',
    'Plant your feet flat, about hip-width apart, knees bent.',
    'Drive through your heels to lift your hips until your body is straight from shoulders to knees.',
    'Squeeze your glutes hard at the top, then lower under control.',
  ], ['Tuck your chin and keep your ribs down at the top.', 'Shins should be vertical at the top.'], [
    'Arching the lower back instead of using the glutes.', 'Feet too close or too far away.',
  ]),
  'ex-glute-bridge': g(['glutes'], ['hamstrings'], 'None (add a weight on your hips to progress)', [
    'Lie on your back with knees bent and feet flat on the floor.',
    'Press through your heels to lift your hips.',
    'Squeeze your glutes at the top so your body forms a straight line from shoulders to knees.',
    'Lower slowly.',
  ], ['Hold the top for two seconds to make it harder.'], ['Pushing through the toes.', 'Over-arching the back.']),
  // ── Core ─────────────────────────────────────────────────
  'ex-plank': g(['abs'], ['obliques', 'frontDelts', 'glutes'], 'None', [
    'Place your forearms on the floor with your elbows under your shoulders.',
    'Step your feet back so your body is in a straight line.',
    'Squeeze your glutes and brace your stomach as if about to be poked.',
    'Hold, breathing steadily.',
  ], ['Quality beats time — stop when your form slips.'], ['Hips sagging towards the floor.', 'Hips piked up high.']),
  'ex-crunch': g(['abs'], [], 'None', [
    'Lie on your back with knees bent and feet flat.',
    'Place your hands lightly by your head or across your chest.',
    'Curl your shoulders off the floor by tightening your stomach.',
    'Lower slowly.',
  ], ['Think about bringing your ribs towards your hips.'], ['Pulling on your neck with your hands.', 'Using momentum to sit all the way up.']),
  'ex-hlr': g(['abs', 'hipFlexors'], ['forearms', 'obliques'], 'Pull-up bar', [
    'Hang from a bar with straight arms.',
    'Without swinging, lift your legs in front of you — knees bent to start, straight when stronger.',
    'Curl your pelvis up at the top.',
    'Lower slowly to a still hang.',
  ], ['Start with bent-knee raises.'], ['Swinging back and forth.', 'Only lifting with the hip flexors without curling the pelvis.']),
  'ex-russian': g(['obliques'], ['abs'], 'None or a light weight', [
    'Sit with knees bent and lean back slightly with a straight back.',
    'Lift your feet off the floor if you can, or keep them down to make it easier.',
    'Rotate your torso to bring your hands to one side, then the other.',
  ], ['Turn from your ribs, not just your arms.'], ['Rounding the back.', 'Moving only the arms.']),
  'ex-ab-wheel': g(['abs'], ['lats', 'obliques', 'frontDelts'], 'Ab wheel', [
    'Kneel holding the wheel under your shoulders.',
    'Brace your stomach and slowly roll the wheel forward.',
    'Go as far as you can without your lower back sagging.',
    'Pull back to the start using your abs.',
  ], ['Start with short rollouts and build up the distance.'], ['Letting the lower back arch.', 'Pushing the hips back instead of rolling out.']),
  // ── Full body ────────────────────────────────────────────
  'ex-clean': g(['glutes', 'hamstrings', 'traps'], ['quads', 'upperBack', 'calves', 'frontDelts'], 'Barbell, bumper plates', [
    'Set up like a deadlift with the bar over mid-foot and a flat back.',
    'Lift the bar to above your knees, keeping it close.',
    'Explode by driving your hips forward and shrugging, extending onto your toes.',
    'Pull yourself under the bar and catch it on your front shoulders, elbows high, in a quarter squat.',
    'Stand up, then lower the bar safely.',
  ], ['This is a technical lift — learning it from a qualified coach is strongly recommended.', 'Start with an empty bar.'], [
    'Pulling with the arms too early.', 'Catching the bar with low elbows.',
  ]),
  'ex-kb-swing': g(['glutes', 'hamstrings'], ['lowerBack', 'abs', 'frontDelts', 'forearms'], 'Kettlebell', [
    'Stand with feet a bit wider than your hips, the kettlebell slightly in front of you.',
    'Hinge at your hips, grab the handle and hike it back between your legs.',
    'Snap your hips forward to swing the bell up to about chest height.',
    'Let it fall back between your legs while hinging, and repeat.',
  ], ['The power comes from your hips — your arms just guide the bell.'], ['Squatting instead of hinging.', 'Lifting the bell with the arms.']),
  'ex-burpee': g(['quads', 'chest'], ['glutes', 'triceps', 'abs', 'heart'], 'None', [
    'From standing, squat down and put your hands on the floor.',
    'Jump or step your feet back into a plank.',
    'Do a push-up (optional), then jump or step your feet back to your hands.',
    'Jump up with your arms overhead.',
  ], ['Step instead of jumping to make it lower-impact.'], ['Letting the hips sag in the plank.', 'Landing heavily on stiff legs.']),
  // ── Cardio ───────────────────────────────────────────────
  'ex-run': g(['heart', 'quads'], ['calves', 'hamstrings', 'glutes'], 'Treadmill', [
    'Start walking to warm up for a few minutes.',
    'Increase the speed to a pace you can keep while breathing hard but steadily.',
    'Land softly under your hips with short, quick steps.',
    'Cool down with a few minutes of walking.',
  ], ['A 1% incline feels more like running outdoors.', 'Log the time; add distance in the notes.'], [
    'Holding onto the handrails.', 'Overstriding and landing hard on the heels.',
  ]),
  'ex-bike': g(['heart', 'quads'], ['glutes', 'hamstrings', 'calves'], 'Stationary bike', [
    'Set the seat so your knee is slightly bent at the bottom of the pedal stroke.',
    'Warm up with easy pedalling.',
    'Raise the resistance or speed for your main effort.',
    'Finish with easy pedalling to cool down.',
  ], ['Low impact — a good choice on rest or recovery days.'], ['Seat too low, which strains the knees.', 'Bouncing in the saddle at high speed.']),
  'ex-row-erg': g(['heart', 'upperBack', 'quads'], ['lats', 'glutes', 'hamstrings', 'biceps'], 'Rowing machine', [
    'Strap your feet in and hold the handle with straight arms.',
    'Push with your legs first, then lean back slightly, then pull the handle to your lower ribs.',
    'Return in reverse: arms, then body, then bend your knees.',
  ], ['Legs, body, arms — then arms, body, legs.', 'Most of the power comes from the legs.'], [
    'Pulling with the arms before the legs have pushed.', 'Rounding the back at the front of the stroke.',
  ]),
  'ex-jump-rope': g(['heart', 'calves'], ['quads', 'forearms', 'frontDelts'], 'Skipping rope', [
    'Hold the handles with elbows close to your sides.',
    'Turn the rope with your wrists, not your arms.',
    'Make small jumps on the balls of your feet, just high enough to clear the rope.',
  ], ['Start with short rounds, e.g. 30 seconds on and 30 off.'], ['Jumping too high.', 'Swinging the whole arm.']),
  // ── Added December 2026 (exercise library review) ─────────
  'ex-incline-bench': g(['chest'], ['frontDelts', 'triceps'], 'Barbell, incline bench (30–45°) with a rack', [
    'Set the bench to about 30–45° and lie back with your eyes under the racked bar.',
    'Grip the bar a little wider than shoulder-width and set your shoulder blades back and down.',
    'Unrack and hold the bar over your shoulders with straight arms.',
    'Lower it under control to your upper chest, just below the collarbones.',
    'Press back up over your shoulders.',
  ], ['A lower incline keeps more of the work on the chest.', 'Keep your feet flat and your glutes on the seat.'], [
    'Setting the bench so steep that it becomes a shoulder press.', 'Bouncing the bar off your chest.', 'Letting the elbows flare straight out.',
  ]),
  'ex-db-bench': g(['chest'], ['frontDelts', 'triceps'], 'Dumbbells, flat bench', [
    'Sit on the end of a flat bench with a dumbbell on each thigh, then lie back and bring them to your chest.',
    'Hold them beside your chest, palms facing your feet, elbows about 45–70° from your body.',
    'Press up until your arms are straight and the dumbbells are over your shoulders.',
    'Lower slowly until the dumbbells are level with your chest.',
  ], ['The dumbbells can travel slightly together at the top.', 'Keep your shoulder blades pinned to the bench.'], [
    'Clanging the dumbbells together at the top.', 'Dropping the elbows far below the bench.', 'Arching the lower back off the bench.',
  ]),
  'ex-front-raise': g(['frontDelts'], ['sideDelts', 'chest'], 'Dumbbells', [
    'Stand tall with a dumbbell in each hand in front of your thighs, palms facing you.',
    'With a slight bend in your elbows, raise the dumbbells forward and up.',
    'Stop at shoulder height.',
    'Lower slowly back down.',
  ], ['Light weight and strict form work best.', 'You can raise one arm at a time.'], [
    'Leaning back or swinging to lift the weight.', 'Raising the dumbbells above head height.', 'Shrugging the shoulders.',
  ]),
  'ex-preacher': g(['biceps'], ['forearms'], 'EZ bar or dumbbell, preacher bench', [
    'Sit at a preacher bench with the backs of your upper arms flat on the pad.',
    'Hold the bar with an underhand grip, arms almost straight.',
    'Curl the bar up until your forearms are close to vertical.',
    'Lower slowly until your arms are almost straight again.',
  ], ['Keep your upper arms on the pad the whole time.', 'Control the bottom of the movement; that is where the biceps work hardest.'], [
    'Lifting the elbows off the pad.', 'Dropping the bar fast to a fully locked elbow.', 'Rocking the body to swing the weight.',
  ]),
  'ex-oh-tri-ext': g(['triceps'], [], 'Dumbbell or cable with rope', [
    'Stand or sit tall and hold one dumbbell overhead with both hands under the top plate.',
    'Keeping your upper arms close to your head, bend your elbows to lower the dumbbell behind your head.',
    'Stop when you feel a stretch in the back of your arms.',
    'Straighten your elbows to lift it back up.',
  ], ['Keep your ribs down and your back straight.', 'Only your forearms should move.'], [
    'Letting the elbows flare wide.', 'Arching the lower back.', 'Using a weight that is too heavy to control behind the head.',
  ]),
  'ex-goblet': g(['quads', 'glutes'], ['adductors', 'abs', 'upperBack'], 'Dumbbell or kettlebell', [
    'Hold a dumbbell upright against your chest with both hands under the top end.',
    'Stand with your feet a little wider than your hips, toes turned out slightly.',
    'Squat down between your legs, keeping your chest up and elbows inside your knees.',
    'Go as deep as you can with a flat back, then stand back up.',
  ], ['The weight in front makes it easier to stay upright.', 'Push your knees out over your toes.'], [
    'Letting the weight pull you forward.', 'Knees caving inward.', 'Lifting your heels.',
  ]),
  'ex-cable-crunch': g(['abs'], ['obliques'], 'Cable machine with rope', [
    'Kneel facing a high cable, holding the rope at the sides of your head.',
    'Keep your hips still and above your knees.',
    'Curl your trunk down, bringing your elbows towards your thighs.',
    'Return slowly until your trunk is upright again.',
  ], ['Think of rounding your spine, not bending at the hips.', 'Keep your hands by your head the whole time.'], [
    'Sitting back on your heels to pull with your body weight.', 'Pulling with the arms.', 'Moving too fast.',
  ]),
};

export function guideFor(exerciseId: string): ExerciseGuide | undefined {
  return EXERCISE_GUIDES[exerciseId];
}

/** Muscles for each library group, used for your own exercises (which have no guide). */
const GROUP_MUSCLES: Record<MuscleGroup, { primary: Muscle[]; secondary: Muscle[] }> = {
  chest: { primary: ['chest'], secondary: ['frontDelts', 'triceps'] },
  back: { primary: ['lats', 'upperBack'], secondary: ['biceps', 'rearDelts'] },
  shoulders: { primary: ['frontDelts', 'sideDelts'], secondary: ['triceps', 'traps'] },
  arms: { primary: ['biceps', 'triceps'], secondary: ['forearms'] },
  legs: { primary: ['quads', 'hamstrings'], secondary: ['glutes', 'calves'] },
  glutes: { primary: ['glutes'], secondary: ['hamstrings'] },
  core: { primary: ['abs', 'obliques'], secondary: [] },
  fullBody: { primary: ['quads', 'glutes', 'chest'], secondary: ['lats', 'frontDelts'] },
  cardio: { primary: ['heart'], secondary: [] },
};

/** Main and also-worked muscles for any exercise: from its guide, or its muscle group for your own. */
export function exerciseMuscles(e: Pick<Exercise, 'id' | 'muscle'>): { primary: Muscle[]; secondary: Muscle[] } {
  const g = guideFor(e.id);
  return g ? { primary: g.primary, secondary: g.secondary } : GROUP_MUSCLES[e.muscle];
}
