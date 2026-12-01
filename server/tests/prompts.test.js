// M8 – role-based prompts (SCRUM-89)
const { buildPrompt, getSystemPrompt, buildUserPrompt, SAFETY_RULES } = require('../src/ai/prompts');

const records = {
  weekStart: '2026-11-09',
  events: [
    { id: 2, childId: 1, createdBy: 7, title: 'Speech therapy', startsAt: '2026-11-10T10:00', endsAt: '2026-11-10T11:00' },
  ],
  tasks: [
    {
      id: 5, childId: 1, assignedBy: 7, title: 'Read for 20 minutes',
      developmentArea: 'language', dueDate: '2026-11-12', status: 'done',
      // account data that must never reach the AI
      assignerName: 'Ayse Teacher', assignerEmail: 'ayse@school.test',
    },
  ],
  entries: [
    { id: 3, childId: 1, specialistId: 7, entryDate: '2026-11-11', developmentArea: 'motor', text: 'Climbed stairs alone.' },
  ],
};

describe('system prompt', () => {
  it('is different for parents and specialists', () => {
    const parent = getSystemPrompt('parent');
    const specialist = getSystemPrompt('specialist');

    expect(parent).not.toBe(specialist);
    expect(parent).toContain('plain');
    expect(specialist).toContain('professional');
  });

  it('contains every safety rule for both roles', () => {
    for (const role of ['parent', 'specialist']) {
      const prompt = getSystemPrompt(role);
      for (const rule of SAFETY_RULES) expect(prompt).toContain(rule);
    }
  });

  it('forbids diagnosis and treatment and asks to say when information is missing', () => {
    const prompt = getSystemPrompt('parent');

    expect(prompt).toContain('Do not suggest any diagnosis');
    expect(prompt).toContain('treatment');
    expect(prompt).toContain('information is missing');
  });

  it('has no prompt for a child or an unknown role', () => {
    expect(() => getSystemPrompt('child')).toThrow('No AI summary prompt');
    expect(() => getSystemPrompt('admin')).toThrow('No AI summary prompt');
  });
});

describe('user prompt', () => {
  it('lists every record with its id so the summary can link to sources', () => {
    const prompt = buildUserPrompt(records);

    expect(prompt).toContain('Week starting 2026-11-09');
    expect(prompt).toContain('[E2] 2026-11-10T10:00 to 2026-11-10T11:00: Speech therapy');
    expect(prompt).toContain('[T5] Read for 20 minutes (area: language, due: 2026-11-12, status: done)');
    expect(prompt).toContain('[N3] 2026-11-11 (area: motor): Climbed stairs alone.');
  });

  it('sends no names, emails or user ids', () => {
    const prompt = buildUserPrompt(records);

    expect(prompt).not.toContain('Ayse');
    expect(prompt).not.toContain('@');
    expect(prompt).not.toContain('createdBy');
    expect(prompt).not.toContain('assignedBy');
  });

  it('says so when the week has no records', () => {
    expect(buildUserPrompt({ weekStart: '2026-11-09' })).toContain('There are no records for this week.');
  });

  it('marks an empty group as none', () => {
    const prompt = buildUserPrompt({ weekStart: '2026-11-09', tasks: records.tasks });

    expect(prompt).toContain('Events:\nnone');
    expect(prompt).toContain('Specialist entries:\nnone');
  });
});

it('buildPrompt returns the system and user prompt for ai.generate()', () => {
  const { system, prompt } = buildPrompt('specialist', records);

  expect(system).toBe(getSystemPrompt('specialist'));
  expect(prompt).toBe(buildUserPrompt(records));
});
