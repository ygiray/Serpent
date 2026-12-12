// M7 – Weekly statistics: the calculation (SCRUM-43)
// Kept apart from the route so it can be unit tested on its own (SCRUM-45).

const AREAS = ['language', 'motor', 'cognitive', 'social_emotional', 'self_care'];

// Completion rate in percent, rounded to a whole number; null when there are no tasks (FR-M7-04).
function rate(done, tasks) {
  return tasks === 0 ? null : Math.round((done / tasks) * 100);
}

// rows: one row per development area of the week, { developmentArea, tasks, done }.
// Returns the total and the areas that have at least one task, in the usual area order (FR-M7-02, FR-M7-03).
function completionStats(rows) {
  const byArea = AREAS
    .map((area) => rows.find((r) => r.developmentArea === area))
    .filter((r) => r && r.tasks > 0)
    .map((r) => ({ developmentArea: r.developmentArea, tasks: r.tasks, done: r.done, rate: rate(r.done, r.tasks) }));

  const tasks = byArea.reduce((sum, a) => sum + a.tasks, 0);
  const done = byArea.reduce((sum, a) => sum + a.done, 0);

  return { total: { tasks, done, rate: rate(done, tasks) }, byArea };
}

// The Monday of the week that contains `date`, as YYYY-MM-DD (UTC).
function mondayOf(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const shift = (d.getUTCDay() + 6) % 7; // Monday = 0 … Sunday = 6
  d.setUTCDate(d.getUTCDate() - shift);
  return d.toISOString().slice(0, 10);
}

// Checks a week given as its Monday. Returns { start, end } (end is the next Monday) or an error message.
function weekRange(week) {
  if (typeof week !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return { error: 'Invalid week' };
  const start = new Date(`${week}T00:00:00Z`);
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== week) {
    return { error: 'Invalid week' };
  }
  if (start.getUTCDay() !== 1) return { error: 'Week must start on Monday' };
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 7);
  return { start: week, end: end.toISOString().slice(0, 10) };
}

module.exports = { AREAS, rate, completionStats, mondayOf, weekRange };