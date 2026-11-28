// Quest steps: which step an event ticks, and when a quest is complete. Pure (no scene, no toasts), so
// tests/quests.test.mjs runs it in Node; world.js shows the toasts, saves the state and lights the way.
// state: { active: quest id or null, ticks: { [id]: [step indexes, in the order done] }, done: [ids] }
// quests: [{ id, steps: [{ ev, … }] }]. Steps can be done in any order; doing one again counts once.

// the event `ev` ticks a step of the active quest: changes `state` in place and returns
// { quest, step, count (steps done so far), done (the quest just completed) }, or null if it ticked nothing
export function tickQuest(state, quests, ev) {
  const quest = quests.find((q) => q.id === state.active); if (!quest) return null;
  const ticks = state.ticks[quest.id] || (state.ticks[quest.id] = []), i = quest.steps.findIndex((s) => s.ev === ev);
  if (i < 0 || ticks.includes(i)) return null;
  ticks.push(i);
  const done = ticks.length === quest.steps.length;
  if (done) { if (!state.done.includes(quest.id)) state.done.push(quest.id); state.active = null; }
  return { quest, step: quest.steps[i], count: ticks.length, done };
}

// start (or restart) a quest: it becomes the active one, with nothing ticked yet
export function beginQuest(state, id) { state.active = id; state.ticks[id] = []; }

// the first step of quest `q` not done yet, or undefined when all are
export const nextStep = (state, q) => { const ticks = state.ticks[q.id] || []; return q.steps.find((s, i) => !ticks.includes(i)); };
