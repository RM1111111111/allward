/**
 * Feature smoke test: starts as an onboarded user with every feature enabled,
 * then creates real records in each feature through the UI and checks the
 * results appear. Reports PASS/FAIL per check and any console errors.
 *
 * Usage: node tests/e2e/features.js [screenshotDir]   (server must be running; see run.sh)
 */
const { chromium } = require('playwright');
const OUT = process.argv[2] || require('path').join(__dirname, 'screenshots', 'features');
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_BASE || 'http://localhost:8081';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const ALL = ['habits', 'goals', 'calendar', 'study', 'education', 'focus', 'journal', 'gym', 'nutrition', 'sports', 'recovery', 'sleep', 'finances', 'business', 'challenges', 'customTrackers', 'templates', 'analytics'];
const results = [];
const errors = [];
const check = (name, cond, detail = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await ctx.addInitScript((all) => {
    if (localStorage.getItem('allward.preferences')) return;
    localStorage.setItem('allward.preferences', JSON.stringify({ version: 1, state: {
      profile: { name: 'Alex', accountType: 'device', email: null, createdAt: new Date().toISOString() },
      onboardingComplete: true, enabledFeatures: all,
    } }));
  }, ALL);
  const v = (loc) => loc.filter({ visible: true }).first();
  const go = async (p) => { await page.goto(BASE + p); await page.waitForLoadState('networkidle'); await page.waitForTimeout(700); };
  const text = async () => page.evaluate(() => document.body.innerText);
  const has = async (s) => (await text()).toLowerCase().includes(s.toLowerCase());
  const btn = (name) => v(page.getByRole('button', { name, exact: typeof name === 'string' }));
  const field = (label) => v(page.getByLabel(label, { exact: true }));
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const run = async (key, fn) => {
    if (ONLY && !ONLY.includes(key)) return;
    try { await fn(); } catch (e) { check(`${key}: flow completed`, false, String(e).split('\n')[0]); await shot(`${key}-error`); }
  };

  await run('study', async () => {
    await go('/study');
    check('study: empty state', await has('Set up your subjects'));
    await btn('Add a subject').click();
    await field('Name').fill('Chemistry');
    await btn('Add subject').click(); await page.waitForTimeout(500);
    check('study: subject added', await has('Chemistry'));
    await btn('Log study time').click();
    await btn('Increase Duration').click();
    await btn('Save session').click(); await page.waitForTimeout(500);
    check('study: session logged (35m today)', await has('35m'));
    await go('/study/assessment');
    await field('Title').fill('Organic chem exam');
    await v(page.getByRole('checkbox', { name: 'Exam' })).click();
    await v(page.getByRole('checkbox', { name: 'Chemistry' })).click();
    await btn('Add').click(); await page.waitForTimeout(500);
    await go('/study');
    check('study: exam countdown shown', await has('Organic chem exam') && await has('In 7 days'));
    await btn('New deck').click();
    await field('Deck name').fill('Elements');
    await btn('Create deck').click(); await page.waitForTimeout(800);
    await field('Front (question)').fill('Symbol for sodium?');
    await field('Back (answer)').fill('Na');
    await btn('Add card').click(); await page.waitForTimeout(300);
    check('study: card added', await has('Symbol for sodium?'));
    await btn('Review 1 card').click(); await page.waitForTimeout(500);
    await btn('Show answer').click();
    await v(page.getByRole('button', { name: /^Good/ })).click(); await page.waitForTimeout(300);
    check('study: review session completes', await has('Session complete'));
    await go('/study/timer');
    await btn('Start').click(); await page.waitForTimeout(1500);
    check('study: timer runs', await has('Studying') || await has('Chemistry'));
    await btn('Discard').click(); await v(page.getByRole('button', { name: 'Discard', exact: true })).last().click().catch(() => {});
    await shot('study');
  });

  await run('focus', async () => {
    await go('/focus');
    await v(page.getByRole('checkbox', { name: '50 / 10' })).click();
    check('focus: preset applied', await has('50:00'));
    check('focus: phone lock explained honestly on the web', await has('In the ALLWARD phone app you can lock your phone'));
    await field('What are you working on? (optional)').fill('Essay');
    await btn('Start focus').click(); await page.waitForTimeout(1200);
    check('focus: countdown running', await has('49:5') && await has('Essay'));
    await btn('Pause').click();
    check('focus: pause works', await has('Paused'));
    await btn('End session early').click();
    await v(page.getByRole('button', { name: 'End session', exact: true })).click(); await page.waitForTimeout(400);
    check('focus: back to ready', await has('Start focus'));
    await shot('focus');
  });

  await run('journal', async () => {
    await go('/journal');
    await btn('Write today’s entry').click(); await page.waitForTimeout(400);
    await v(page.getByRole('radio', { name: 'Mood 4 of 5' })).click();
    await field('Entry').fill('Finished my chemistry revision.');
    await field('Gratitude 1').fill('Coffee');
    await btn('Save entry').click(); await page.waitForTimeout(500);
    check('journal: entry listed', await has('Finished my chemistry revision.') && await has('Good'));
    await v(page.getByLabel('Search journal')).fill('zzz');
    check('journal: search filters', await has('No entries match'));
    await shot('journal');
  });


  await run('gym', async () => {
    await go('/gym');
    check('gym: empty state', await has('No workouts yet'));
    await btn('Start empty workout').click(); await page.waitForTimeout(600);
    await btn('Add exercise').click(); await page.waitForTimeout(400);
    await v(page.getByLabel('Search exercises')).fill('bench press');
    await btn('Bench press').click(); await page.waitForTimeout(400);
    await field('Set 1 weight in kg').fill('60');
    await field('Set 1 reps').fill('8');
    await v(page.getByRole('checkbox', { name: 'Complete set 1 of Bench press' })).click();
    check('gym: rest timer starts', await has('Rest 01:'));
    await btn('Add set').click();
    await v(page.getByRole('checkbox', { name: 'Complete set 2 of Bench press' })).click();
    await btn('Finish workout').click(); await page.waitForTimeout(700);
    check('gym: summary volume 960 kg', await has('960') && await has('Repeat this workout'));
    await btn('Repeat this workout').click(); await page.waitForTimeout(700);
    await field('Set 1 weight in kg').fill('70');
    await v(page.getByRole('checkbox', { name: 'Complete set 1 of Bench press' })).click();
    await v(page.getByRole('checkbox', { name: 'Complete set 2 of Bench press' })).click();
    await btn('Finish workout').click(); await page.waitForTimeout(700);
    check('gym: new PR detected', await has('New personal record'));
    await go('/gym/exercise?id=ex-bench');
    check('gym: exercise records', await has('Heaviest') && await has('70'));
    await go('/gym');
    check('gym: history lists 2 workouts', (await page.getByText(/2 sets/).count()) >= 2);
    await shot('gym');
  });

  await run('sleep', async () => {
    await go('/sleep');
    await btn('Log last night').click(); await page.waitForTimeout(400);
    await field('Went to bed').fill('23:00');
    await field('Woke up').fill('07:15');
    check('sleep: live duration', await has('8h 15m'));
    await v(page.getByRole('radio', { name: 'How well did you sleep? 4 of 5' })).click();
    await btn('Save').click(); await page.waitForTimeout(500);
    check('sleep: last night shown', await has('Last night') && await has('8h 15m'));
    await shot('sleep');
  });

  await run('recovery', async () => {
    await go('/recovery');
    check('recovery: no-diagnosis notice', await has('doesn’t diagnose'));
    await btn('Check in for today').click(); await page.waitForTimeout(400);
    await v(page.getByRole('radio', { name: 'Muscle soreness 2 of 5' })).click();
    await v(page.getByRole('radio', { name: 'Fatigue 2 of 5' })).click();
    await v(page.getByRole('radio', { name: 'Energy 4 of 5' })).click();
    await btn('Save check-in').click(); await page.waitForTimeout(500);
    check('recovery: readiness shown', await has('Feeling ready'));
    await go('/recovery/injury-edit');
    await field('What happened?').fill('Rolled left ankle');
    await v(page.getByRole('checkbox', { name: 'Ankles/feet' })).click();
    await btn('Save').click(); await page.waitForTimeout(500);
    check('recovery: injury listed', await has('Rolled left ankle'));
    await shot('recovery');
  });

  await run('sports', async () => {
    await go('/sports');
    await btn('Add a sport').click(); await page.waitForTimeout(300);
    await field('Sport').fill('Basketball');
    await btn('Add sport').click(); await page.waitForTimeout(500);
    await btn('Log training or a match').click(); await page.waitForTimeout(400);
    await v(page.getByRole('radio', { name: 'How hard was it? (RPE) 7 of 10' })).click();
    await btn('Save').click(); await page.waitForTimeout(500);
    check('sports: load 420 AU', await has('420'));
    await go('/sports/fixture');
    await field('Opponent').fill('Eagles');
    await field('Start time (optional)').fill('18:00');
    await v(page.getByLabel('Add to my planner')).click();
    await btn('Save').click(); await page.waitForTimeout(500);
    check('sports: fixture listed', await has('vs Eagles'));
    await go('/planner');
    check('sports: fixture added to planner', await has('Basketball: vs Eagles'));
    await go('/sports');
    await shot('sports');
  });

  await run('nutrition', async () => {
    await go('/nutrition/food?meal=breakfast');
    await field('Food').fill('Oats');
    await field('Calories').fill('300');
    await field('Protein (optional)').fill('10');
    await v(page.getByLabel('Save to my foods')).click();
    await btn('Add food').click(); await page.waitForTimeout(500);
    check('nutrition: meal logged', await has('Oats') && await has('300 kcal'));
    await btn('+250 ml').click(); await btn('+250 ml').click();
    check('nutrition: water counted', await has('0.5 L'));
    await go('/nutrition/food?meal=snack');
    await v(page.getByRole('checkbox', { name: 'Oats' })).click();
    await btn('Add food').click(); await page.waitForTimeout(500);
    check('nutrition: quick add from saved food (600 kcal)', await has('600'));
    await shot('nutrition');
  });

  await run('finances', async () => {
    await go('/finances');
    check('finances: empty state', await has('Track your money'));
    await btn('Add your first transaction').click(); await page.waitForTimeout(400);
    await field('Amount').fill('49.99');
    await field('What was it? (optional)').fill('Woolworths');
    await v(page.getByRole('checkbox', { name: 'Groceries' })).click();
    await btn('Save').click(); await page.waitForTimeout(500);
    await go('/finances/transaction?kind=income');
    await field('Amount').fill('500');
    await btn('Save').click(); await page.waitForTimeout(500);
    check('finances: totals in/out/left', await has('$500') && await has('$49.99') && await has('$450.01'));
    await go('/finances/budget');
    await v(page.getByRole('checkbox', { name: 'Groceries' })).click();
    await field('Amount per month').fill('40');
    await btn('Save budget').click(); await page.waitForTimeout(500);
    check('finances: over-budget shown', await has('$9.99 over $40'));
    await go('/finances/goal-edit');
    await field('Saving for').fill('First car');
    await field('Target amount').fill('5000');
    await btn('Save').click(); await page.waitForTimeout(500);
    await btn('Open First car').click(); await page.waitForTimeout(400);
    await field('Amount').fill('250');
    await btn('Add to savings').click(); await page.waitForTimeout(300);
    check('finances: savings progress 5%', await has('5%') && await has('$250'));
    await go('/finances/recurring-edit');
    await field('Name').fill('Spotify');
    await field('Amount each time').fill('13.99');
    await v(page.getByLabel('Subscription')).click();
    await btn('Save').click(); await page.waitForTimeout(500);
    await go('/finances');
    check('finances: recurring due prompt', await has('Spotify is due'));
    await btn('Log it').click(); await page.waitForTimeout(400);
    check('finances: recurring logged as transaction', !(await has('Spotify is due')) && await has('$63.98'));
    await go('/finances/transactions');
    await v(page.getByLabel('Search transactions')).fill('wool');
    check('finances: search', await has('Woolworths') && !(await has('Spotify')));
    await go('/finances');
    await shot('finances');
  });

  await run('business', async () => {
    await go('/business');
    await btn('Add a project').click(); await page.waitForTimeout(300);
    await field('Project name').fill('Sneaker reselling');
    await btn('Save').click(); await page.waitForTimeout(500);
    await btn('Sneaker reselling').click(); await page.waitForTimeout(500);
    await btn('Revenue').click(); await page.waitForTimeout(300);
    await field('Amount').fill('300');
    await btn('Save').click(); await page.waitForTimeout(400);
    await btn('Expense').click(); await page.waitForTimeout(300);
    await field('Amount').fill('120');
    await btn('Save').click(); await page.waitForTimeout(400);
    check('business: profit and margin', await has('$180') && await has('60% margin'));
    await btn('Log time').click(); await page.waitForTimeout(300);
    await btn('Save').click(); await page.waitForTimeout(400);
    check('business: profit per hour', await has('$180 profit per hour'));
    await field('New milestone').fill('First 10 sales');
    await btn('Add milestone').click(); await page.waitForTimeout(300);
    await v(page.getByRole('checkbox', { name: 'First 10 sales' })).click(); await page.waitForTimeout(300);
    check('business: milestone completes', await has('1/1'));
    await btn('Start timer').click(); await page.waitForTimeout(1200);
    check('business: timer runs', await has('Working'));
    await go('/business');
    check('business: overview shows running timer & month profit', await has('Working now') && await has('$180'));
    await shot('business');
  });

  await run('gymExtras', async () => {
    await go('/gym/exercise?id=ex-clean');
    check('guides: how-to for an exercise', await has('How to do it') && await has('Common mistakes') && await has('Quads'));
    check('guides: muscle map drawn', (await page.getByRole('img', { name: /Muscles worked/ }).count()) > 0);
    // Every built-in exercise now has a verified demonstration (the power clean was the last).
    check('demos: power clean demonstration shown, none left in production', (await page.getByRole('img', { name: /Animated demonstration of power clean/ }).count()) === 1 && !(await has('3D demonstration in production')));
    await go('/gym/exercise?id=ex-bench&tab=how');
    const demo = page.getByRole('img', { name: /Animated demonstration of bench press/ });
    check('demos: verified bench press demonstration shown', (await demo.count()) === 1);
    check('demos: drawn in 3D', (await demo.locator('canvas').count()) === 1);
    const frame = async () => (await demo.screenshot()).toString('base64');
    const f1 = await frame(); await page.waitForTimeout(450);
    check('demos: the figure moves', (await frame()) !== f1);
    await shot('exercise-demo');
    await btn('Pause demonstration').click(); await page.waitForTimeout(150);
    const p1 = await frame(); await page.waitForTimeout(500);
    check('demos: pause stops it', (await frame()) === p1 && (await page.getByRole('button', { name: 'Play demonstration' }).count()) === 1);
    await btn('Restart demonstration').click(); await page.waitForTimeout(450);
    check('demos: restart plays from the start', (await frame()) !== p1 && (await page.getByRole('button', { name: 'Pause demonstration' }).count()) === 1);
    // Speed: progress gained over the same wall time at 0.5× and 1.5×.
    const bar = page.getByRole('progressbar', { name: 'Repetition progress' });
    const pct = async () => Number(await bar.getAttribute('aria-valuenow'));
    const gain = async (ms) => { const a = await pct(); await page.waitForTimeout(ms); const b = await pct(); return (b - a + 100) % 100; };
    await page.getByRole('radio', { name: '0.5×' }).click(); await page.waitForTimeout(150);
    const slowGain = await gain(700);
    await page.getByRole('radio', { name: '1.5×' }).click(); await page.waitForTimeout(150);
    const fastGain = await gain(700);
    check('demos: speed control (0.5× vs 1.5×)', (await page.getByRole('radio', { name: '1.5×' }).getAttribute('aria-checked')) === 'true' && fastGain > slowGain * 1.8 && slowGain > 0);
    await page.getByRole('radio', { name: '1×' }).click();
    await btn('Pause demonstration').click(); await page.waitForTimeout(150);
    // Progress bar: shows the phase, and clicking it jumps there.
    const box = await bar.boundingBox();
    await page.mouse.click(box.x + box.width * 0.3, box.y + box.height / 2); await page.waitForTimeout(250);
    const at30 = await pct();
    check('demos: progress bar shows the phase and seeks', at30 >= 27 && at30 <= 33 && /Lowering/.test(await bar.getAttribute('aria-valuetext') || '') && await has('Lowering'));
    // Drag across the figure to turn the camera; reset puts it back.
    const r1 = await frame();
    const db = await demo.boundingBox();
    await page.mouse.move(db.x + db.width * 0.6, db.y + db.height * 0.5);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(db.x + db.width * (0.6 - i * 0.03), db.y + db.height * 0.5);
    await page.mouse.up(); await page.waitForTimeout(250);
    const reset = page.getByRole('button', { name: 'Reset camera view' });
    check('demos: dragging turns the camera', (await frame()) !== r1 && (await reset.count()) === 1);
    await reset.click(); await page.waitForTimeout(250);
    check('demos: reset view returns to the chosen angle', (await frame()) === r1 && (await reset.count()) === 0);
    const m1 = await frame();
    const muscles = page.getByRole('switch', { name: 'Show muscles' });
    await muscles.click(); await page.waitForTimeout(250);
    check('demos: muscle highlights switch off', (await muscles.getAttribute('aria-checked')) === 'false' && (await frame()) !== m1 && await has('Muscle highlights are off'));
    await muscles.click(); await page.waitForTimeout(250);
    const a1 = await frame();
    await page.getByRole('radio', { name: 'Side' }).click(); await page.waitForTimeout(250);
    check('demos: camera angle changes the view', (await frame()) !== a1);
    await page.getByRole('radio', { name: '3/4 view' }).click(); await page.waitForTimeout(150);
    const loop = page.getByRole('switch', { name: 'Loop' });
    check('demos: loops by default', (await loop.getAttribute('aria-checked')) === 'true');
    await btn('Full screen').click(); await page.waitForTimeout(500);
    check('demos: full screen opens', (await page.getByRole('button', { name: 'Close full screen' }).count()) === 1 && (await page.getByRole('img', { name: /Animated demonstration of bench press/ }).locator('canvas').count()) === 1);
    await shot('exercise-demo-full');
    await btn('Close full screen').click(); await page.waitForTimeout(400);
    check('demos: full screen closes back to the page', (await page.getByRole('button', { name: 'Full screen' }).count()) === 1);
    // Every other verified demonstration shows in 3D and moves too.
    for (const [id, name] of [['ex-glute-bridge', 'glute bridge'], ['ex-single-leg-box-squat', 'single-leg box squat'], ['ex-db-curl', 'dumbbell curl'], ['ex-squat', 'back squat'], ['ex-pushup', 'push-up'], ['ex-deadlift', 'deadlift'], ['ex-ohp', 'overhead press'], ['ex-db-row', 'dumbbell row'], ['ex-lateral', 'lateral raise'], ['ex-rdl', 'romanian deadlift'], ['ex-bss', 'bulgarian split squat'], ['ex-pullup', 'pull-up'], ['ex-row', 'barbell row'], ['ex-hip-thrust', 'hip thrust'], ['ex-lat-pulldown', 'lat pulldown'], ['ex-leg-press', 'leg press']]) {
      await go(`/gym/exercise?id=${id}&tab=how`);
      const d = page.getByRole('img', { name: new RegExp(`Animated demonstration of ${name}\\.`) });
      const shown = (await d.count()) === 1 && (await d.locator('canvas').count()) === 1;
      let moves = false;
      if (shown) { const a = (await d.screenshot()).toString('base64'); await page.waitForTimeout(500); moves = (await d.screenshot()).toString('base64') !== a; }
      check(`demos: ${name} shown in 3D and moving`, shown && moves);
      await shot(`exercise-demo-${id.slice(3)}`);
    }
    // The 33 demonstrations verified in the full build-out: each draws in 3D and moves.
    for (const [id, name] of [['ex-incline-db', 'incline dumbbell press'], ['ex-db-fly', 'dumbbell fly'], ['ex-dips', 'dips'], ['ex-cable-fly', 'cable crossover'], ['ex-chinup', 'chin-up'], ['ex-seated-row', 'seated cable row'], ['ex-db-shoulder', 'dumbbell shoulder press'], ['ex-face-pull', 'face pull'], ['ex-rear-delt', 'rear delt fly'], ['ex-curl', 'barbell curl'], ['ex-hammer', 'hammer curl'], ['ex-pushdown', 'triceps pushdown'], ['ex-skull', 'skull crusher'], ['ex-cgbp', 'close-grip bench press'], ['ex-leg-ext', 'leg extension'], ['ex-leg-curl', 'leg curl'], ['ex-calf', 'calf raise'], ['ex-plank', 'plank'], ['ex-crunch', 'crunch'], ['ex-hlr', 'hanging leg raise'], ['ex-russian', 'russian twist'], ['ex-ab-wheel', 'ab wheel rollout'], ['ex-kb-swing', 'kettlebell swing'], ['ex-run', 'treadmill run'], ['ex-row-erg', 'rowing machine'], ['ex-jump-rope', 'jump rope'], ['ex-incline-bench', 'incline bench press'], ['ex-db-bench', 'dumbbell bench press'], ['ex-front-raise', 'front raise'], ['ex-preacher', 'preacher curl'], ['ex-oh-tri-ext', 'overhead triceps extension'], ['ex-goblet', 'goblet squat'], ['ex-cable-crunch', 'cable crunch'], ['ex-front-squat', 'front squat'], ['ex-bike', 'stationary bike'], ['ex-burpee', 'burpee'], ['ex-lunge', 'walking lunge']]) {
      await go(`/gym/exercise?id=${id}&tab=how`);
      const d = page.getByRole('img', { name: new RegExp(`Animated demonstration of ${name}\\.`) });
      const shown = (await d.count()) === 1 && (await d.locator('canvas').count()) === 1;
      let moves = false;
      if (shown) { const a = (await d.screenshot()).toString('base64'); await page.waitForTimeout(500); moves = (await d.screenshot()).toString('base64') !== a; }
      check(`demos: ${name} shown in 3D and moving`, shown && moves);
    }
    // The front squat says which hold it shows.
    await go('/gym/exercise?id=ex-front-squat&tab=how');
    check('demos: front squat names the cross-arm hold it shows', await has('Shown with the cross-arm hold'));
    await go('/gym/exercise?id=ex-pullup&tab=how');
    await shot('exercise-guide');
    await go('/gym');
    await btn('Start empty workout').click(); await page.waitForTimeout(600);
    await btn('Add exercise').click(); await page.waitForTimeout(400);
    await v(page.getByLabel('Search exercises')).fill('back squat');
    await btn('Back squat').click(); await page.waitForTimeout(400);
    await btn('How to do Back squat').click(); await page.waitForTimeout(500);
    check('guides: opens from the workout', await has('Drive up through your whole foot'));
    await page.getByRole('button', { name: 'Close' }).last().click(); await page.waitForTimeout(400);
    await btn('Discard workout').click(); await page.waitForTimeout(300);
    await v(page.getByRole('button', { name: 'Discard', exact: true })).click(); await page.waitForTimeout(500);

    await go('/gym/photos');
    check('photos: private notice + empty state', await has('Private by default') && await has('No progress photos yet'));
    const addPhoto = async (kg) => {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), btn('Add a photo').click()]);
      await chooser.setFiles(require('path').join(__dirname, 'fixtures-progress.png'));
      await page.waitForTimeout(800);
      await field('Body weight (optional, kg)').fill(String(kg));
      await btn('Save photo').click(); await page.waitForTimeout(1500);
    };
    await addPhoto(80);
    check('photos: saved to gallery', (await page.getByRole('button', { name: /^Front photo/ }).count()) === 1);
    await addPhoto(78);
    await shot('photos');
    await go('/gym/compare');
    check('photos: compare shows days and weight change', await has('0 days apart') && await has('−2 kg'));
    await shot('photos-compare');
    await go('/gym/photos');
    await v(page.getByRole('button', { name: /^Front photo/ })).click(); await page.waitForTimeout(500);
    await btn('Delete photo').click(); await page.waitForTimeout(300);
    await v(page.getByRole('button', { name: 'Delete', exact: true })).click(); await page.waitForTimeout(600);
    await go('/gym/photos');
    check('photos: delete works and persists after reload', (await page.getByRole('button', { name: /^Front photo/ }).count()) === 1);
  });

  await run('customTrackers', async () => {
    await go('/trackers');
    check('trackers: empty state', await has('Track anything'));
    await btn('Create a tracker').click(); await page.waitForTimeout(400);
    await field('Name').fill('Pages read');
    await field('Unit (optional)').fill('pages');
    await v(page.getByLabel('Set a goal', { exact: true })).click(); await page.waitForTimeout(200);
    await field('Target').fill('20');
    await btn('Save').click(); await page.waitForTimeout(500);
    check('trackers: tracker with goal', await has('Pages read') && await has('At least 20 pages a day'));
    await btn('Log Pages read').click(); await page.waitForTimeout(400);
    await field('Amount (pages)').fill('12');
    await btn('Save').click(); await page.waitForTimeout(400);
    await btn('Log Pages read').click(); await page.waitForTimeout(400);
    await field('Amount (pages)').fill('10');
    await btn('Save').click(); await page.waitForTimeout(400);
    check('trackers: entries add up and meet goal', await has('22 pages') && await has('✓'));
    await go('/trackers/edit');
    await field('Name').fill('Meditate');
    await v(page.getByRole('checkbox', { name: 'Yes / no' })).click();
    await btn('Save').click(); await page.waitForTimeout(500);
    await go('/trackers');
    await v(page.getByRole('checkbox', { name: 'Meditate done today' })).click(); await page.waitForTimeout(300);
    check('trackers: yes/no ticks today', await has('Today: Done'));
    await btn('Open Pages read').click(); await page.waitForTimeout(500);
    check('trackers: detail stats and history', await has('Goal streak') && await has('Days logged') && await has('Last 14 days') && await has('12 pages'));
    await shot('trackers');
  });

  await run('challenges', async () => {
    await go('/challenges');
    check('challenges: empty state + presets', await has('No challenge running') && await has('75-day discipline'));
    await btn('Start 30-day study streak').click(); await page.waitForTimeout(400);
    check('challenges: preset prefilled', (await field('Rule 2').inputValue()) === 'Review your flashcards');
    await btn('Start challenge').click(); await page.waitForTimeout(500);
    check('challenges: running', await has('Day 1 of 30') && await has('today 0/2 done'));
    await btn('Open 30-day study streak').click(); await page.waitForTimeout(500);
    await v(page.getByRole('checkbox', { name: 'Study for at least 60 minutes' })).click(); await page.waitForTimeout(200);
    await v(page.getByRole('checkbox', { name: 'Review your flashcards' })).click(); await page.waitForTimeout(300);
    check('challenges: day completes', await has('Day complete') && await has('1/30'));
    await btn('Save as a template').click(); await page.waitForTimeout(300);
    check('challenges: saved as template', await has('Saved to your templates'));
    await shot('challenge');
    await go('/challenges');
    check('challenges: overview shows today done', await has('today 2/2 done'));
  });

  await run('templates', async () => {
    await go('/templates');
    check('templates: gallery', await has('Push / Pull / Legs') && await has('Student budget split'));
    await btn('Use template Morning routine').click(); await page.waitForTimeout(500);
    check('templates: preview sheet', await has('This will add') && await has('Drink a glass of water'));
    await btn('Use this template').click(); await page.waitForTimeout(500);
    check('templates: habits created', await has('“Morning routine” added') && await has('4 items created'));
    await btn('Use template Morning routine').click(); await page.waitForTimeout(500);
    await btn('Use this template').click(); await page.waitForTimeout(500);
    check('templates: re-apply skips duplicates', await has('4 skipped'));
    await go('/habits');
    check('templates: habits visible in Habits', await has('Stretch for 5 minutes'));
    await go('/templates?kind=budgets');
    await btn('Use template Student budget split').click(); await page.waitForTimeout(500);
    await btn('Use this template').click(); await page.waitForTimeout(300);
    check('templates: budget needs a total', await has('Enter your monthly budget first'));
    await field('Your monthly budget').fill('1000');
    await btn('Use this template').click(); await page.waitForTimeout(500);
    check('templates: budgets created', await has('“Student budget split” added'));
    if (!ONLY || ONLY.includes('challenges')) {
      await go('/templates');
      check('templates: saved challenge listed', await has('Your templates') && await has('30-day study streak'));
    }
    if (!ONLY || ONLY.includes('customTrackers')) {
      await go('/templates/save');
      await v(page.getByRole('checkbox', { name: 'Trackers' })).click(); await page.waitForTimeout(300);
      await v(page.getByLabel('Include Pages read', { exact: true })).click();
      await field('Template name').fill('My reading setup');
      await btn('Save template').click(); await page.waitForTimeout(500);
      check('templates: own template saved', await has('My reading setup'));
    }
    await shot('templates');
  });

  await run('analytics', async () => {
    await go('/analytics');
    check('analytics: report + metrics', await has('Weekly life report') && await has('not AI') && await has('Your numbers'));
    if (!ONLY || ONLY.includes('study')) check('analytics: study metric', await has('Study time'));
    await v(page.getByRole('radio', { name: 'Month' })).click(); await page.waitForTimeout(300);
    check('analytics: month view', await has('Monthly life report'));
    await shot('analytics');
  });

  await run('dashboard', async () => {
    await go('/home');
    check('dashboard: feature widgets', await has('2 workouts') && await has('8h 15m'));
    if (!ONLY || ONLY.includes('challenges')) check('dashboard: challenge widget', await has('30-day study streak · day 1 of 30'));
    await shot('dashboard');
  });

  await run('track', async () => {
    await go('/track');
    check('track: live summaries', (await has('35m today') || await has('Written today')) && (!ONLY || ONLY.includes('gym') ? await has('2 this week') : true));
  });

  for (const r of results) console.log(r);
  const noise = errors.filter((e) => !/favicon/.test(e));
  console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} checks passed; ${noise.length} console errors`);
  for (const e of noise.slice(0, 10)) console.log('  ' + e);
  await browser.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) || noise.length ? 1 : 0);
})();
