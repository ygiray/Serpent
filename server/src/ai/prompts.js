// M8 – Role-based prompts (SCRUM-89)
// Builds what the AI client (ai/index.js) sends: a system prompt chosen by the reader's role,
// and a user prompt that lists the week's records.
//
// Rules (FR-M8-03, FR-M8-05, NFR-03):
// - separate prompts: plain everyday language for parents, short professional language for specialists
// - the AI uses only the given records and says when information is missing
// - the AI never makes decisions and never suggests a diagnosis or treatment
// - only record fields are sent: no names, emails or other account data (FR-M8-02)
// - every record has an id like [T5], so the summary can point to its sources (FR-M8-04)
// - children never get a summary (FR-M8-08)

const SAFETY_RULES = [
  'Use only the records given below. Do not add facts that are not in them.',
  'If information is missing or the records are too few, say so clearly.',
  'Do not make decisions for the reader. Do not suggest any diagnosis, disorder, medication or treatment.',
  'Refer to the records you use by their id in square brackets, for example [T5] or [E2].',
  'Write at most 150 words.',
];

const ROLE_STYLE = {
  parent:
    'You summarise one week of a child’s development records for the child’s parent. ' +
    'Write in plain, warm, everyday language without technical terms.',
  specialist:
    'You summarise one week of a child’s development records for a specialist working with the child. ' +
    'Write in concise, professional language, grouped by development area.',
};

function getSystemPrompt(role) {
  const style = ROLE_STYLE[role];
  if (!style) {
    // A child, or any unknown role, never gets a summary.
    throw new Error(`No AI summary prompt for role "${role}"`);
  }
  return [style, '', 'Rules:', ...SAFETY_RULES.map((rule) => `- ${rule}`)].join('\n');
}

// Only these fields of each record are sent to the AI.
function eventLine(e) {
  const desc = e.description ? ` – ${e.description}` : '';
  return `[E${e.id}] ${e.startsAt} to ${e.endsAt}: ${e.title}${desc}`;
}

function taskLine(t) {
  return `[T${t.id}] ${t.title} (area: ${t.developmentArea}, due: ${t.dueDate}, status: ${t.status})`;
}

function entryLine(n) {
  const area = n.developmentArea ? ` (area: ${n.developmentArea})` : '';
  return `[N${n.id}] ${n.entryDate}${area}: ${n.text}`;
}

function section(title, items, toLine) {
  return [`${title}:`, ...(items.length ? items.map(toLine) : ['none'])].join('\n');
}

function buildUserPrompt({ weekStart, events = [], tasks = [], entries = [] }) {
  const header = `Week starting ${weekStart} (Monday).`;
  if (!events.length && !tasks.length && !entries.length) {
    return `${header}\nThere are no records for this week.`;
  }
  return [
    header,
    section('Events', events, eventLine),
    section('Tasks', tasks, taskLine),
    section('Specialist entries', entries, entryLine),
  ].join('\n\n');
}

// What SCRUM-90 passes to ai.generate(): { system, prompt }
function buildPrompt(role, records) {
  return { system: getSystemPrompt(role), prompt: buildUserPrompt(records) };
}

module.exports = { buildPrompt, getSystemPrompt, buildUserPrompt, SAFETY_RULES };
