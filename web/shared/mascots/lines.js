/* What the mascots say. Short, in the suite's words, and never about one game or engine.
 * TIPS: what a module can do that is easy to miss, said when you click a mascot (Settings › Mascots can turn it off). */

export const TIPS = {
  '': ['Ctrl+1 to Ctrl+6 switch between the modules.', 'Ctrl+Z takes back the last change.', 'Ctrl+K finds a scene, a chart or a character.',
    'Ctrl+L writes to the agent.', 'Every change is saved as you make it.', 'Ctrl+, opens Settings. We live in there too.'],
  plastico: ['Double-click the ground to add a scene.', 'Drag a scene’s dot onto another to join them with a way.',
    'Key, at the bottom, says what the colours and marks mean.', 'The checks on the right list scenes the player can’t reach.'],
  puzzles: ['Double-click to add a step.', 'Drag a step’s dot onto another to link them.', 'Auto-arrange tidies the chart.'],
  characters: ['Relations shows who is what to whom.', 'A relation can change act by act.', 'Put a character in a scene from their sheet.'],
  assets: ['Drop files anywhere to add them.', 'Checks lists files nothing uses, and files that aren’t there.',
    'Production says what is still missing, act by act.'],
  production: ['Alt and the arrows move a card.', 'A card can link to scenes, characters, charts and assets.', 'A card past its due date turns red.'],
  story: ['Play walks through the game with its state.', 'The game state lists every flag, item and variable, and what uses them.'],
};

// [what happened]: lines; a kind's own lines (by kind) go first when it has some
export const SAY = {
  hello: { '': ['Hi!', 'Hello!', 'Here I am.', 'Morning!'], micio: ['Mrrp.'], molla: ['Boing!'], pisolo: ['…hm?'], briciola: ['!'],
    facchino: ['Coming through!'], lumaca: ['Hello… there.'], paracadute: ['Wheee!'] },
  poke: { '': ['Hey!', 'Yes?', 'That tickles.', 'Need something?', 'Hm?'], micio: ['Mrow?', 'Prrr.'], molla: ['Boing!', 'Again!'],
    briciola: ['!', '?!'], bruco: ['…', 'Easy.'], lumaca: ['No… rush.'], facchino: ['At your service.'] },
  angry: { '': ['Stop poking me!', 'Enough!', 'Grrr.', 'I mean it!', 'Hands off!'], micio: ['HSSS!', 'Pfft!'], pisolo: ['I WAS SLEEPING.'],
    briciola: ['!!!'], molla: ['Not funny!'] },
  bumpAngry: { '': ['Watch it!', 'Hey, my edge!', 'Move!', 'Ouch!'], micio: ['Hss.'] },
  greet: { '': ['Hi!', 'Oh, hello.', 'After you.', 'Hey you!'], briciola: ['!'], micio: ['Mrrp.'] },
  chat: { '': ['Seen the new scene?', 'Busy day.', 'Nice hat.', 'Same drawer, same dreams.', 'You again!'] },
  grumpyWake: { '': ['Five more minutes…', 'Mmh. What time is it?', 'I was dreaming of drawers.'], pisolo: ['Go away. Sleeping.'] },
  wake: { '': ['Oh! Hi.', 'I’m up, I’m up.', 'Was I asleep?'] },
  back: { '': ['Oh, you’re back!', 'Welcome back.', 'We kept an eye on things.'] },
  thrown: { '': ['Wheee!', 'Aaah!', 'Weee!'], micio: ['MROW!'], pisolo: ['Not again…'] },
  dizzy: { '': ['Ow.', 'The room is spinning.', 'Everything is drawers.'] },
  grabbed: { '': ['Whoa!', 'Up we go!', 'Put me down!'], micio: ['Mrr?!'], briciola: ['!'] },
  saved: { '': ['Saved.', 'All safe in the drawer.', 'Kept.'], molla: ['Saved! Boing!'] },
  notSaved: { '': ['Something didn’t save. The status at the top says what.'] },
  working: { '': ['The agent is on it…', 'Thinking with the agent…', 'Shh, the agent is working.'], lumaca: ['Slowly… with the agent.'] },
  done: { '': ['The agent is done. Have a look!', 'Done!', 'Finished.'] },
  late: { '': ['It’s late. The game will still be here tomorrow.', 'Bedtime? We’re going.', 'Yawn. It’s really late.'] },
  startle: { '': ['!', 'Oh!', 'Eek!'] },
  climb: { '': ['Up we go.', 'Holding on!'] },
  shakeOff: { '': ['Get off!', 'You’re heavy.'] },
  stacked: { '': ['Oof!', 'Hello up there.'] },
};

export function line(kind, what, rng = Math.random) {
  const t = SAY[what];
  if (!t) return '';
  const own = t[kind] || [], all = own.length && rng() < 0.6 ? own : t[''] || own;
  return all.length ? all[Math.floor(rng() * all.length)] : '';
}

export function tip(module, rng = Math.random) {
  const own = TIPS[module] || [], list = own.length && rng() < 0.75 ? own : TIPS[''];
  return list[Math.floor(rng() * list.length)];
}
