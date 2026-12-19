import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ChildTasks from './ChildTasks';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 4, name: 'Can Demo', role: 'child' } })
}));

const pendingTask = {
  id: 10,
  childId: 1,
  title: 'Brush teeth',
  description: 'Two minutes',
  developmentArea: 'self_care',
  dueDate: '2026-12-01',
  status: 'pending',
  completedAt: null
};

const doneTask = {
  id: 11,
  childId: 1,
  title: 'Read a book',
  description: null,
  developmentArea: 'language',
  dueDate: '2026-11-30',
  status: 'done',
  completedAt: '2026-11-30 10:00:00'
};

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body)
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ChildTasks', () => {
  it('loads the child and lists pending and done tasks', async () => {
    const fetchMock = vi.fn((url) => {
      if (url === '/api/children') return jsonResponse([{ id: 1, name: 'Can Demo' }]);
      if (url === '/api/children/1/tasks') return jsonResponse([pendingTask, doneTask]);
      return jsonResponse({ error: 'Not found' }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<MemoryRouter><ChildTasks /></MemoryRouter>);

    expect(await screen.findByText('Brush teeth')).toBeInTheDocument();
    expect(screen.getByText('Read a book')).toBeInTheDocument();
    expect(screen.getByText('To do (1)')).toBeInTheDocument();
    expect(screen.getByText('Done (1)')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Mark as done' })).toHaveLength(1);
  });

  it('marks a task as done with PATCH and moves it to the done list', async () => {
    const fetchMock = vi.fn((url, options = {}) => {
      if (url === '/api/children') return jsonResponse([{ id: 1, name: 'Can Demo' }]);
      if (url === '/api/children/1/tasks') return jsonResponse([pendingTask]);
      if (url === '/api/children/1/tasks/10' && options.method === 'PATCH') {
        return jsonResponse({ ...pendingTask, status: 'done', completedAt: '2026-11-30 12:00:00' });
      }
      return jsonResponse({ error: 'Not found' }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<MemoryRouter><ChildTasks /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Mark as done' }));

    await waitFor(() => expect(screen.getByText('Done (1)')).toBeInTheDocument());
    expect(screen.getByText('To do (0)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark as done' })).not.toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(([, o]) => o && o.method === 'PATCH');
    expect(JSON.parse(patchCall[1].body)).toEqual({ status: 'done' });
  });

  it('shows the server error when marking as done fails', async () => {
    const fetchMock = vi.fn((url, options = {}) => {
      if (url === '/api/children') return jsonResponse([{ id: 1, name: 'Can Demo' }]);
      if (url === '/api/children/1/tasks') return jsonResponse([pendingTask]);
      if (options.method === 'PATCH') return jsonResponse({ error: 'Task not found' }, 404);
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<MemoryRouter><ChildTasks /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Mark as done' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Task not found');
    expect(screen.getByText('To do (1)')).toBeInTheDocument();
  });

  it('shows an error when no child profile is found', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse([])));

    render(<MemoryRouter><ChildTasks /></MemoryRouter>);

    expect(await screen.findByRole('alert')).toHaveTextContent('No child profile found');
  });

  it('shows a link to the weekly schedule and a log out button (FR-M1-07, FR-M3-05)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
    render(<MemoryRouter><ChildTasks /></MemoryRouter>);

    expect(screen.getByRole('link', { name: 'My weekly schedule' })).toHaveAttribute('href', '/events');
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
  });
});
