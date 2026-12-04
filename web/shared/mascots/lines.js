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
  stick: { '': ['Thwop!'], ventosa: ['Thwop!', 'Got it.', 'Holding on.'] },
  hang: { '': ['Hanging around.'], ventosa: ['Hanging around.', 'Wheee, swing!', 'Nice view from here.', 'Thwop!'] },
  letGo: { '': ['Letting go!', 'Whoops.'] },
  jumpOff: { '': ['Hup!', 'Off I go.'] },
  bonk: { '': ['Bonk.', 'Ow, a wall.', 'Oops.'], micio: ['Mrrf.'], briciola: ['!'] },
  hopIn: { '': ['Going in.', 'What’s in here?'], briciola: ['!'] },
  flock: { '': ['Wait for me!'], briciola: ['!', '!!', '♪'] },
  carry: { '': ['I’ve got it!', 'Lifting!', 'Heave!'] },
  putDown: { '': ['There.', 'Down it goes.', 'Phew.'] },
  helpWrite: { '': ['I’ll hold the pencil.', 'Writing it down?', 'Take your time.'] },
  helpLook: { '': ['This one?', 'Let me see.', 'I’m here if you need me.'] },
  turnBack: { '': ['Oh, wait, I\'ll help!', 'Coming back!', 'One moment, I\'m here.'] },
  leap: { '': ['Coming!', 'Hup! Over everything!', 'On my way!'] },
  deliver: { '': ['Delivery!', 'Coming through!', 'Where does this go?'] },
  delivered: { '': ['Delivered!', 'All in.', 'Signed and stored.'] },
  perch: { '': ['Comfy.', 'I’ll sit here.'], micio: ['Prrr.'] },
  yay: { '': ['Yay!', 'Nice!', 'Done and done!'], molla: ['Boing! Yes!'] },
  uhOh: { '': ['Uh-oh. Look at this one.', 'Something isn’t right here.', 'Hmm, this needs a look.'] },
  // the lead (Passetto): its moods, the night, the pointer, being stubborn
  moodBusy: { '': ['Busy. Very busy.', 'I have things to do.', 'Right. Work.', 'Don’t mind me.'] },
  moodSocial: { '': ['Where is everybody?', 'Anyone fancy a chat?', 'Who’s up for a game?'] },
  moodYou: { '': ['Hey, you! What are we doing?', 'What are you up to?', 'I’m coming with you.'] },
  reading: { '': ['Hm. Interesting.', 'Who wrote this?', 'Reading…', 'Ooh, a plot twist.', 'Needs a comma.'] },
  inspect: { '': ['Hm. What does this do?', 'Looks important.', 'I’ve seen better.', 'Mine now.'] },
  knock: { '': ['Knock knock!', 'Anybody in there?', 'Solid. Very solid.'] },
  nosy: { '': ['Ooh, what’s that?', 'What did you find?', 'Let me see!', 'Me too, me too.'] },
  nosyWrite: { '': ['What are you writing?', 'Can I read it?', 'Spell it right.'] },
  leadChat: { '': ['Did you see what they did?', 'Busy day, huh?', 'Nice edge you’ve got.', 'Guess who’s in charge.', 'I have an idea.'] },
  chatBack: { '': ['Uh-huh.', 'Really?', 'If you say so.', 'Ha!', 'Tell me more.'], briciola: ['!', '!?'], micio: ['Mrrp.'], pisolo: ['…zz… what?'] },
  tag: { '': ['Tag! You’re it!', 'Got you!', 'Tag!'] },
  tagged: { '': ['Hey!', 'Eek!', 'No fair!'], briciola: ['!!'], micio: ['MRR!'] },
  tagBack: { '': ['Come back here!', 'My turn!'] },
  highFive: { '': ['High five!', 'Yes!', 'Team!'] },
  wakeUp: { '': ['Wake up! It’s daytime.', 'Rise and shine!', 'Psst. You’re snoring.'] },
  giveUp: { '': ['Hmph. Never mind.', 'Fine, be like that.'] },
  psst: { '': ['Psst! Over here!', 'Hello? Anybody?', 'Ahem.'] },
  hey: { '': ['Hey!', 'Hi there!', 'That’s me!', 'Oh, hi.'] },
  reach: { '': ['Hup!', 'Almost!', 'Can’t… reach…', 'Come down here!'] },
  careful: { '': ['Careful!', 'Whoa, slow down!', 'Watch the pointer!'] },
  stubbornNo: { '': ['No.', 'Not now.', 'I’m staying.', 'Make me.', 'Nope.'] },
  stubbornBack: { '': ['I was busy there!', 'Hey, I wasn’t done!', 'Back I go.', 'Rude.'] },
  backAgain: { '': ['There. Where was I?', 'Now, as I was saying…', 'Better.'] },
  bumpStubborn: { '': ['My edge.', 'I was here first.', 'Go round.'] },
  scaleStart: { '': ['Line by line.', 'Up we go, one line at a time.', 'Climbing the text!'] },
  scaleTop: { '': ['Made it!', 'Top of the page!', 'Ta-da!'] },
  scaleSlip: { '': ['Whoa! Slippery words.', 'Lost my grip!'] },
  sip: { '': ['Sluuurp.', 'Ahh. Coffee.', 'One more cup.', 'Still up. Still here.'] },
  yawn: { '': ['Yaaawn.', 'Is it morning yet?', 'Just resting my eyes.'] },
  nightOwl: { '': ['Everyone’s asleep. I’ll keep watch.', 'It’s late. I’ll stay up with you.', 'The night shift: me and my coffee.'] },
  // held, thrown, burst
  squish: { '': ['Hey, that’s solid!', 'Ow, ow, it doesn’t go in!', 'I don’t fit in there!'], briciola: ['!!'], micio: ['MRRF!'] },
  splatGasp: { '': ['!!!', 'Oh no!', 'They’ll be back… right?', 'Eek!'], briciola: ['!!!'], micio: ['MROW?!'] },
  splatLead: { '': ['That’s going to leave a mark.', 'Oh dear. Again?', 'Somebody clean that up.'] },
  ew: { '': ['Ew!', 'Ew, ew, ew.', 'It’s in my drawers!'], micio: ['Pfft!'] },
  reborn: { '': ['What happened?', 'I’m fine! I’m fine.', 'Back in one piece.', 'Let’s not do that again.'] },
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
