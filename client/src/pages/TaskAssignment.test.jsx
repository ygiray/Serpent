import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen
} from '@testing-library/react';
import TaskAssignment from './TaskAssignment';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      name: 'Test Parent',
      role: 'parent'
    }
  })
}));

const children = [
  { id: 5, name: 'Alex' },
  { id: 8, name: 'Emma' }
];

function mockChildren(data = children) {
  const mockFetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => data
  });

  vi.stubGlobal('fetch', mockFetch);

  return mockFetch;
}

beforeEach(() => {
  localStorage.setItem('token', 'test-token');
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('TaskAssignment', () => {
  it('shows a loading message while fetching children', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {}))
    );

    render(<TaskAssignment />);

    expect(
      screen.getByText('Loading children...')
    ).toBeTruthy();
  });

  it('loads accessible children with authentication', async () => {
    const mockFetch = mockChildren();

    render(<TaskAssignment />);

    expect(await screen.findByRole('option', {
      name: 'Alex'
    })).toBeTruthy();

    expect(screen.getByRole('option', {
      name: 'Emma'
    })).toBeTruthy();

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/children',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer test-token'
        })
      })
    );
  });

  it('does not show the form before selecting a child', async () => {
    mockChildren();

    render(<TaskAssignment />);

    await screen.findByLabelText('Select Child');

    expect(
      screen.queryByLabelText('Task Title *')
    ).toBeNull();
  });

  it('shows the task form after selecting a child', async () => {
    mockChildren();

    render(<TaskAssignment />);

    fireEvent.change(
      await screen.findByLabelText('Select Child'),
      { target: { value: '5' } }
    );

    expect(
      screen.getByLabelText('Task Title *')
    ).toBeTruthy();

    expect(
      screen.getByLabelText('Development Area *')
    ).toBeTruthy();

    expect(
      screen.getByLabelText('Due Date *')
    ).toBeTruthy();
  });

  it('resets the form when switching children', async () => {
    mockChildren();

    render(<TaskAssignment />);

    const select = await screen.findByLabelText('Select Child');

    fireEvent.change(select, {
      target: { value: '5' }
    });

    fireEvent.change(
      screen.getByLabelText('Task Title *'),
      { target: { value: 'Read a book' } }
    );

    fireEvent.change(select, {
      target: { value: '8' }
    });

    expect(
      screen.getByLabelText('Task Title *').value
    ).toBe('');
  });

  it('assigns a task to the selected child', async () => {
    const mockFetch = mockChildren();

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => children
    });

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({
        id: 10,
        childId: 8,
        status: 'pending'
      })
    });

    render(<TaskAssignment />);

    fireEvent.change(
      await screen.findByLabelText('Select Child'),
      { target: { value: '8' } }
    );

    fireEvent.change(
      screen.getByLabelText('Task Title *'),
      { target: { value: 'Read a book' } }
    );

    fireEvent.change(
      screen.getByLabelText('Description'),
      { target: { value: 'Read for 15 minutes' } }
    );

    fireEvent.change(
      screen.getByLabelText('Development Area *'),
      { target: { value: 'language' } }
    );

    fireEvent.change(
      screen.getByLabelText('Due Date *'),
      { target: { value: '2027-12-01' } }
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Assign Task'
      })
    );

    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      'Task assigned successfully.'
    );

    expect(mockFetch).toHaveBeenCalledTimes(2);

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/children/8/tasks',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-token'
        }),
        body: JSON.stringify({
          title: 'Read a book',
          description: 'Read for 15 minutes',
          developmentArea: 'language',
          dueDate: '2027-12-01'
        })
      })
    );
  });

  it('shows a message when no children are accessible', async () => {
    mockChildren([]);

    render(<TaskAssignment />);

    expect(
      await screen.findByText('No accessible children found.')
    ).toBeTruthy();

    expect(
      screen.queryByLabelText('Task Title *')
    ).toBeNull();
  });

  it('shows an error when the children API fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({
        error: 'Could not load children.'
      })
    }));

    render(<TaskAssignment />);

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Could not load children.'
    );
  });

  it('rejects an invalid children response', async () => {
    mockChildren({ invalid: true });

    render(<TaskAssignment />);

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Invalid children response.'
    );
  });
});
