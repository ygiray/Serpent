import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StatsWidget from './StatsWidget';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('StatsWidget', () => {
  it('renders total and per-area completion rates', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        weekStart: '2026-12-14',
        total: { tasks: 4, done: 3, rate: 75 },
        byArea: [
          { developmentArea: 'language', tasks: 2, done: 2, rate: 100 },
          { developmentArea: 'motor', tasks: 2, done: 1, rate: 50 },
        ],
      }),
    });

    render(<StatsWidget childId={1} />);

    expect(await screen.findByText('%75')).toBeInTheDocument();
    expect(screen.getByText(/Dil:/)).toBeInTheDocument();
    expect(screen.getByText('%100')).toBeInTheDocument();
  });

  it('shows empty message when there are no tasks in the week', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        weekStart: '2026-12-14',
        total: { tasks: 0, done: 0, rate: null },
        byArea: [],
      }),
    });

    render(<StatsWidget childId={1} />);

    expect(await screen.findByText('Bu hafta görev bulunmuyor.')).toBeInTheDocument();
  });

  it('fetches previous week when clicking Önceki button', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        weekStart: '2026-12-14',
        total: { tasks: 0, done: 0, rate: null },
        byArea: [],
      }),
    });

    render(<StatsWidget childId={1} />);
    await screen.findByText('Bu hafta görev bulunmuyor.');

    fireEvent.click(screen.getByRole('button', { name: /Önceki/ }));
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/children/1/stats?week=2026-12-07',
      expect.any(Object)
    );
  });
});