// M3 – Weekly schedule and add-event form (SCRUM-40)
// Address: /events
// - parent and linked specialists see the child's week and can add events (FR-M3-01, FR-M3-02)
// - the child sees their own week, without the form (FR-M3-05)
// - events are grouped by day, Monday to Sunday, ordered by start time (FR-M3-03)
// - the current week is shown first; "Previous" / "Next" change the week (FR-M3-04)
import { useCallback, useEffect, useState } from 'react';
import { fetchWithToken } from '../api';
import { useAuth } from '../context/AuthContext';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const pad = (n) => String(n).padStart(2, '0');

// 'YYYY-MM-DD' in local time
export function toDateString(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// The Monday of the week that contains `date`, as 'YYYY-MM-DD'
export function mondayOf(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysSinceMonday = (d.getDay() + 6) % 7; // Sunday (0) -> 6
  d.setDate(d.getDate() - daysSinceMonday);
  return toDateString(d);
}

// addDays('2026-11-09', 7) -> '2026-11-16'
export function addDays(dateString, days) {
  const [y, m, d] = dateString.split('-').map(Number);
  return toDateString(new Date(y, m - 1, d + days));
}

// Seven days of the week, each with its events. startsAt looks like '2026-11-10T09:00'.
export function groupByDay(events, weekStart) {
  return DAY_NAMES.map((name, i) => {
    const date = addDays(weekStart, i);
    const dayEvents = events
      .filter((e) => e.startsAt.slice(0, 10) === date)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return { name, date, events: dayEvents };
  });
}

// The same rules as the server (FR-M3-02), checked before sending.
export function validateEvent({ title, date, startTime, endTime }) {
  if (!title.trim()) return 'Title is required.';
  if (!date || !startTime || !endTime) return 'Date, start time and end time are required.';
  if (endTime <= startTime) return 'End time must be after start time.';
  return '';
}

async function readError(res, fallback) {
  try {
    const data = await res.json();
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

const time = (dateTime) => dateTime.slice(11, 16);
const emptyForm = { title: '', date: '', startTime: '', endTime: '', description: '' };

export default function WeeklySchedule() {
  const { user } = useAuth();
  const canAdd = user && (user.role === 'parent' || user.role === 'specialist');

  const [children, setChildren] = useState([]);
  const [childId, setChildId] = useState(null);
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Children the user may see (SCRUM-50): the parent's own, a specialist's linked ones, or the child.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchWithToken('/api/children');
        if (!res.ok) throw new Error(await readError(res, 'Could not load children.'));
        const list = await res.json();
        if (cancelled) return;
        if (!Array.isArray(list) || list.length === 0) {
          setError('No child profile found for this account.');
          setLoading(false);
          return;
        }
        setChildren(list);
        setChildId(list[0].id);
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadEvents = useCallback(async () => {
    if (!childId) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetchWithToken(`/api/children/${childId}/events?week=${week}`);
      if (!res.ok) throw new Error(await readError(res, 'Could not load events.'));
      setEvents(await res.json());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [childId, week]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const change = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  async function addEvent(e) {
    e.preventDefault();
    const problem = validateEvent(form);
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      const res = await fetchWithToken(`/api/children/${childId}/events`, {
        method: 'POST',
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          startsAt: `${form.date}T${form.startTime}`,
          endsAt: `${form.date}T${form.endTime}`,
        }),
      });
      if (!res.ok) throw new Error(await readError(res, 'Could not add the event.'));
      setForm(emptyForm);
      // Show the week of the new event.
      const newWeek = mondayOf(new Date(`${form.date}T00:00`));
      if (newWeek === week) await loadEvents();
      else setWeek(newWeek);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const days = groupByDay(events, week);
  const box = { border: '1px solid #ccc', borderRadius: '6px', padding: '10px', marginBottom: '8px' };

  return (
    <div style={{ maxWidth: '760px', margin: '30px auto', padding: '0 16px' }}>
      <h2>Weekly Schedule</h2>

      {children.length > 1 && (
        <label>
          Child:{' '}
          <select value={childId ?? ''} onChange={(e) => setChildId(Number(e.target.value))}>
            {children.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '12px 0' }}>
        <button type="button" onClick={() => setWeek((w) => addDays(w, -7))}>
          Previous week
        </button>
        <strong data-testid="week-label">
          {week} – {addDays(week, 6)}
        </strong>
        <button type="button" onClick={() => setWeek((w) => addDays(w, 7))}>
          Next week
        </button>
      </div>

      {error && (
        <div role="alert" style={{ color: 'red', marginBottom: '10px' }}>
          {error}
        </div>
      )}

      {loading ? (
        <p>Loading...</p>
      ) : (
        days.map((day) => (
          <section key={day.date} aria-label={day.name} style={box}>
            <h3 style={{ margin: '0 0 6px' }}>
              {day.name} <small>{day.date}</small>
            </h3>
            {day.events.length === 0 ? (
              <small>No events</small>
            ) : (
              <ul style={{ margin: 0, paddingLeft: '18px' }}>
                {day.events.map((ev) => (
                  <li key={ev.id}>
                    {time(ev.startsAt)}–{time(ev.endsAt)} <strong>{ev.title}</strong>
                    {ev.description && <div><small>{ev.description}</small></div>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))
      )}

      {canAdd && childId && (
        <form onSubmit={addEvent} style={{ ...box, marginTop: '20px' }} noValidate>
          <h3 style={{ marginTop: 0 }}>Add event</h3>
          <div>
            <label>
              Title <input value={form.title} onChange={change('title')} />
            </label>
          </div>
          <div>
            <label>
              Date <input type="date" value={form.date} onChange={change('date')} />
            </label>
          </div>
          <div>
            <label>
              Start time <input type="time" value={form.startTime} onChange={change('startTime')} />
            </label>{' '}
            <label>
              End time <input type="time" value={form.endTime} onChange={change('endTime')} />
            </label>
          </div>
          <div>
            <label>
              Description <input value={form.description} onChange={change('description')} />
            </label>
          </div>
          {formError && (
            <div role="alert" style={{ color: 'red' }}>
              {formError}
            </div>
          )}
          <button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Add event'}
          </button>
        </form>
      )}
    </div>
  );
}
