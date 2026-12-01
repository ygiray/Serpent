import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import WeeklySchedule, { addDays, groupByDay, mondayOf, validateEvent } from './WeeklySchedule';

// The logged-in user; each test can change the role.
const auth = vi.hoisted(() => ({ user: { id: 1, name: 'Demo Parent', role: 'parent' } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }));

const thisWeek = mondayOf(new Date());

function jsonResponse(body, status = 200) {
  return Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });
}

// A fake backend: one child (id 1) and the given events for the current week.
function mockApi(events = [], { onPost } = {}) {
  const fetchMock = vi.fn((url, options = {}) => {
    if (url === '/api/children') return jsonResponse([{ id: 1, name: 'Can Demo' }]);
    if (url.startsWith('/api/children/1/events?week=')) {
      return jsonResponse(url.endsWith(thisWeek) ? events : []);
    }
    if (url === '/api/children/1/events' && options.method === 'POST') {
      return onPost ? onPost(JSON.parse(options.body)) : jsonResponse({}, 201);
    }
    return jsonResponse({ error: 'Not found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  auth.user = { id: 1, name: 'Demo Parent', role: 'parent' };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('date helpers', () => {
  it('finds the Monday of a week', () => {
    expect(mondayOf(new Date(2026, 10, 12))).toBe('2026-11-09'); // Thursday
    expect(mondayOf(new Date(2026, 10, 15))).toBe('2026-11-09'); // Sunday
    expect(mondayOf(new Date(2026, 10, 16))).toBe('2026-11-16'); // Monday
  });

  it('adds days across a month', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-11-09', -7)).toBe('2026-11-02');
  });

  it('groups events into seven days, ordered by start time', () => {
    const days = groupByDay(
      [
        { id: 1, title: 'Late', startsAt: '2026-11-10T15:00', endsAt: '2026-11-10T16:00' },
        { id: 2, title: 'Early', startsAt: '2026-11-10T09:00', endsAt: '2026-11-10T10:00' },
        { id: 3, title: 'Sunday', startsAt: '2026-11-15T09:00', endsAt: '2026-11-15T10:00' },
      ],
      '2026-11-09'
    );

    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({ name: 'Monday', date: '2026-11-09', events: [] });
    expect(days[1].events.map((e) => e.title)).toEqual(['Early', 'Late']);
    expect(days[6].events.map((e) => e.title)).toEqual(['Sunday']);
  });

  it('checks the form like the server does', () => {
    const ok = { title: 'Swim', date: '2026-11-10', startTime: '09:00', endTime: '10:00' };
    expect(validateEvent(ok)).toBe('');
    expect(validateEvent({ ...ok, title: '  ' })).toBe('Title is required.');
    expect(validateEvent({ ...ok, endTime: '' })).toBe('Date, start time and end time are required.');
    expect(validateEvent({ ...ok, endTime: '09:00' })).toBe('End time must be after start time.');
  });
});

describe('WeeklySchedule page', () => {
  it('shows the current week with each event under its day', async () => {
    mockApi([
      { id: 1, title: 'Music class', startsAt: `${thisWeek}T09:00`, endsAt: `${thisWeek}T10:00` },
      { id: 2, title: 'Swimming', startsAt: `${addDays(thisWeek, 2)}T17:00`, endsAt: `${addDays(thisWeek, 2)}T18:00` },
    ]);

    render(<WeeklySchedule />);

    const monday = await screen.findByRole('region', { name: 'Monday' });
    expect(within(monday).getByText('Music class')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Wednesday' })).getByText('Swimming')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Tuesday' })).getByText('No events')).toBeInTheDocument();
    expect(screen.getByTestId('week-label')).toHaveTextContent(thisWeek);
  });

  it('loads the next week when "Next week" is clicked', async () => {
    const fetchMock = mockApi();

    render(<WeeklySchedule />);
    fireEvent.click(await screen.findByRole('button', { name: 'Next week' }));

    const nextWeek = addDays(thisWeek, 7);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(`/api/children/1/events?week=${nextWeek}`, expect.anything())
    );
    expect(screen.getByTestId('week-label')).toHaveTextContent(nextWeek);
  });

  it('adds an event with POST and reloads the week', async () => {
    const date = addDays(thisWeek, 1);
    const fetchMock = mockApi([], {
      onPost: (body) => jsonResponse({ id: 9, childId: 1, ...body }, 201),
    });

    render(<WeeklySchedule />);
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Speech therapy' } });
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: date } });
    fireEvent.change(screen.getByLabelText('Start time'), { target: { value: '10:00' } });
    fireEvent.change(screen.getByLabelText('End time'), { target: { value: '11:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([, o]) => o && o.method === 'POST');
      expect(JSON.parse(post[1].body)).toEqual({
        title: 'Speech therapy',
        startsAt: `${date}T10:00`,
        endsAt: `${date}T11:00`,
      });
    });
    // the week is loaded again after saving
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([u]) => u.includes('events?week=')).length).toBe(2)
    );
  });

  it('does not send an event whose end is before its start', async () => {
    const fetchMock = mockApi();

    render(<WeeklySchedule />);
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Swim' } });
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: thisWeek } });
    fireEvent.change(screen.getByLabelText('Start time'), { target: { value: '11:00' } });
    fireEvent.change(screen.getByLabelText('End time'), { target: { value: '10:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('End time must be after start time.');
    expect(fetchMock.mock.calls.some(([, o]) => o && o.method === 'POST')).toBe(false);
  });

  it('shows the server error when saving fails', async () => {
    mockApi([], { onPost: () => jsonResponse({ error: 'No access to this child' }, 403) });

    render(<WeeklySchedule />);
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Swim' } });
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: thisWeek } });
    fireEvent.change(screen.getByLabelText('Start time'), { target: { value: '09:00' } });
    fireEvent.change(screen.getByLabelText('End time'), { target: { value: '10:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No access to this child');
  });

  it('shows the child their week without the form', async () => {
    auth.user = { id: 4, name: 'Can Demo', role: 'child' };
    mockApi([{ id: 1, title: 'Music class', startsAt: `${thisWeek}T09:00`, endsAt: `${thisWeek}T10:00` }]);

    render(<WeeklySchedule />);

    expect(await screen.findByText('Music class')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add event' })).not.toBeInTheDocument();
  });

  it('shows an error when no child profile is found', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse([])));

    render(<WeeklySchedule />);

    expect(await screen.findByRole('alert')).toHaveTextContent('No child profile found');
  });
});
