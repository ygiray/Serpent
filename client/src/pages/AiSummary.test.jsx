// M8 – AI weekly summary page (SCRUM-91)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AiSummary from './AiSummary';
import { mondayOf } from './WeeklySchedule';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, name: 'Ayşe Demo', role: 'parent' } }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const THIS_WEEK = mondayOf(new Date());

const SUMMARY = {
  id: 7,
  childId: 1,
  weekStart: THIS_WEEK,
  readerRole: 'parent',
  text: 'Can bu hafta iki görevi tamamladı [T5].',
  label: 'AI-generated',
  sources: [{ type: 'task', id: 5 }, { type: 'event', id: 2 }, { type: 'entry', id: 3 }],
  feedback: null,
  createdAt: '2026-12-05 18:00:00',
};

const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/children/1/summary']}>
      <Routes>
        <Route path="/children/:childId/summary" element={<AiSummary />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('AI summary page', () => {
  it('loads this week\'s summaries of the child', async () => {
    const mockFetch = vi.fn().mockResolvedValue(json([]));
    vi.stubGlobal('fetch', mockFetch);
    renderPage();

    expect(await screen.findByText('Bu hafta için henüz özet yok.')).toBeInTheDocument();
    expect(mockFetch.mock.calls[0][0]).toBe(`/api/children/1/summaries?week=${THIS_WEEK}`);
  });

  it('creates a summary for the chosen week and labels it AI-generated (FR-M8-04)', async () => {
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(json([]))
      .mockResolvedValueOnce(json(SUMMARY, 201));
    vi.stubGlobal('fetch', mockFetch);
    renderPage();
    await screen.findByText('Bu hafta için henüz özet yok.');

    fireEvent.click(screen.getByRole('button', { name: 'Bu haftanın özetini oluştur' }));

    const article = await screen.findByRole('article');
    expect(within(article).getByText('AI-generated')).toBeInTheDocument();
    expect(within(article).getByText(/iki görevi tamamladı/)).toBeInTheDocument();
    const [url, options] = mockFetch.mock.calls[1];
    expect(url).toBe('/api/children/1/summaries');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ weekStart: THIS_WEEK });
  });

  it('lists the source records, with links where the app shows them', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json([SUMMARY])));
    renderPage();

    const article = await screen.findByRole('article');
    expect(within(article).getByRole('link', { name: 'Görev #5' })).toHaveAttribute('href', '/tasks/assigned');
    expect(within(article).getByRole('link', { name: 'Etkinlik #2' })).toHaveAttribute('href', '/events');
    expect(within(article).getByText('Uzman notu #3')).toBeInTheDocument();
  });

  it('shows a clear message when the AI is not available (FR-M8-07)', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(json([]))
      .mockResolvedValueOnce(json({ error: 'AI service is not available right now' }, 503)));
    renderPage();
    await screen.findByText('Bu hafta için henüz özet yok.');

    fireEvent.click(screen.getByRole('button', { name: 'Bu haftanın özetini oluştur' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Yapay zekâ servisi şu an kullanılamıyor');
  });

  it('sends feedback and shows it (FR-M8-06)', async () => {
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(json([SUMMARY]))
      .mockResolvedValueOnce(json({ ...SUMMARY, feedback: 'incorrect' }));
    vi.stubGlobal('fetch', mockFetch);
    renderPage();
    await screen.findByRole('article');

    fireEvent.click(screen.getByRole('button', { name: 'Hatalı' }));

    expect(await screen.findByText('Geri bildiriminiz: Hatalı')).toBeInTheDocument();
    const [url, options] = mockFetch.mock.calls[1];
    expect(url).toBe('/api/children/1/summaries/7');
    expect(options.method).toBe('PATCH');
    expect(JSON.parse(options.body)).toEqual({ feedback: 'incorrect' });
  });

  it('moves to the previous week and loads its summaries', async () => {
    const mockFetch = vi.fn().mockResolvedValue(json([]));
    vi.stubGlobal('fetch', mockFetch);
    renderPage();
    await screen.findByText('Bu hafta için henüz özet yok.');

    fireEvent.click(screen.getByRole('button', { name: '← Önceki hafta' }));

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    expect(mockFetch.mock.calls[1][0]).not.toBe(mockFetch.mock.calls[0][0]);
  });
});
