import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Documents, { formatSize, validateFile } from './Documents';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const DOCS = [
  { id: 2, fileName: 'çizim.png', mimeType: 'image/png', sizeBytes: 2048, uploadedAt: '2026-11-30 10:00:00', uploadedBy: 3, uploaderName: 'Mehmet Teacher' },
  { id: 1, fileName: 'rapor.pdf', mimeType: 'application/pdf', sizeBytes: 500, uploadedAt: '2026-11-29 09:00:00', uploadedBy: 1, uploaderName: 'Ayşe Demo' },
];

const jsonResponse = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

function renderPage(childId = 7) {
  render(
    <MemoryRouter initialEntries={[`/children/${childId}/documents`]}>
      <Routes>
        <Route path="/children/:childId/documents" element={<Documents />} />
      </Routes>
    </MemoryRouter>
  );
}

const pickFile = (file) =>
  fireEvent.change(screen.getByLabelText(/Dosya seç/), { target: { files: [file] } });

describe('validateFile', () => {
  it('accepts PDF, JPEG and PNG up to 10 MB', () => {
    expect(validateFile({ name: 'a.pdf', type: 'application/pdf', size: 100 })).toBe('');
    expect(validateFile({ name: 'b.JPG', type: 'image/jpeg', size: 10 * 1024 * 1024 })).toBe('');
    expect(validateFile({ name: 'c.png', type: 'image/png', size: 1 })).toBe('');
    expect(validateFile({ name: 'd.pdf', type: '', size: 1 })).toBe(''); // browser gave no type
  });

  it('rejects other types, big files and no file (FR-M6-02)', () => {
    expect(validateFile({ name: 'a.txt', type: 'text/plain', size: 10 })).toMatch(/PDF, JPEG ve PNG/);
    expect(validateFile({ name: 'a.exe', type: '', size: 10 })).toMatch(/PDF, JPEG ve PNG/);
    expect(validateFile({ name: 'a.pdf', type: 'application/pdf', size: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/);
    expect(validateFile(null)).toMatch(/dosya seçin/);
  });
});

describe('formatSize', () => {
  it('shows bytes, KB and MB', () => {
    expect(formatSize(500)).toBe('500 B');
    expect(formatSize(2048)).toBe('2.0 KB');
    expect(formatSize(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});

describe('Documents page', () => {
  it('lists the child\'s documents with name, type, uploader and date (FR-M6-03)', async () => {
    const mockFetch = vi.fn().mockResolvedValue(jsonResponse(DOCS));
    vi.stubGlobal('fetch', mockFetch);

    renderPage(7);

    expect(await screen.findByText('çizim.png')).toBeTruthy();
    expect(screen.getByText('rapor.pdf')).toBeTruthy();
    expect(screen.getByText('PNG')).toBeTruthy();
    expect(screen.getByText('PDF')).toBeTruthy();
    expect(screen.getByText('Mehmet Teacher')).toBeTruthy();
    expect(mockFetch).toHaveBeenCalledWith('/api/children/7/documents', expect.anything());
  });

  it('shows a message when there are no documents', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([])));
    renderPage();
    expect(await screen.findByText('Henüz belge yok.')).toBeTruthy();
  });

  it('shows the server error when the list cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'No access to this child' }, 403)));
    renderPage();
    expect(await screen.findByText('No access to this child')).toBeTruthy();
  });

  it('shows an error and does not upload a wrong file type (FR-M6-02)', async () => {
    const mockFetch = vi.fn().mockResolvedValue(jsonResponse([]));
    vi.stubGlobal('fetch', mockFetch);
    renderPage();
    await screen.findByText('Henüz belge yok.');

    pickFile(new File(['hello'], 'notes.txt', { type: 'text/plain' }));

    expect(screen.getByRole('alert').textContent).toMatch(/PDF, JPEG ve PNG/);
    expect(screen.getByRole('button', { name: 'Yükle' }).disabled).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1); // only the list request
  });

  it('uploads a PDF as FormData and reloads the list (FR-M6-01)', async () => {
    const uploaded = { ...DOCS[1], id: 3, fileName: 'yeni.pdf' };
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse(uploaded, 201))
      .mockResolvedValueOnce(jsonResponse([uploaded]));
    vi.stubGlobal('fetch', mockFetch);
    renderPage(7);
    await screen.findByText('Henüz belge yok.');

    pickFile(new File(['%PDF-1.4'], 'yeni.pdf', { type: 'application/pdf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }));

    expect(await screen.findByText('"yeni.pdf" yüklendi.')).toBeTruthy();
    expect(await screen.findByText('yeni.pdf')).toBeTruthy();

    const [url, options] = mockFetch.mock.calls[1];
    expect(url).toBe('/api/children/7/documents');
    expect(options.method).toBe('POST');
    expect(options.body).toBeInstanceOf(FormData);
    expect(options.body.get('file').name).toBe('yeni.pdf');
    expect(options.headers['Content-Type']).toBeUndefined();
  });

  it('shows the server error when the upload is rejected', async () => {
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ error: 'File is larger than 10 MB' }, 413));
    vi.stubGlobal('fetch', mockFetch);
    renderPage();
    await screen.findByText('Henüz belge yok.');

    pickFile(new File(['%PDF'], 'big.pdf', { type: 'application/pdf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }));

    expect(await screen.findByText('File is larger than 10 MB')).toBeTruthy();
  });

  it('downloads a file with the token (FR-M6-04)', async () => {
    const blob = new Blob(['%PDF']);
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse(DOCS))
      .mockResolvedValueOnce({ ok: true, status: 200, blob: async () => blob });
    vi.stubGlobal('fetch', mockFetch);
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    renderPage(7);
    await screen.findByText('rapor.pdf');
    fireEvent.click(screen.getAllByRole('button', { name: 'İndir' })[1]);

    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(mockFetch.mock.calls[1][0]).toBe('/api/children/7/documents/1/file?download=1');
  });

  it('opens a file for viewing in a new tab (FR-M6-04)', async () => {
    const tab = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(tab);
    const mockFetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse(DOCS))
      .mockResolvedValueOnce({ ok: true, status: 200, blob: async () => new Blob(['x']) });
    vi.stubGlobal('fetch', mockFetch);
    URL.createObjectURL = vi.fn(() => 'blob:view');
    URL.revokeObjectURL = vi.fn();

    renderPage(7);
    await screen.findByText('çizim.png');
    fireEvent.click(screen.getAllByRole('button', { name: 'Görüntüle' })[0]);

    await waitFor(() => expect(tab.location.href).toBe('blob:view'));
    expect(mockFetch.mock.calls[1][0]).toBe('/api/children/7/documents/2/file');
  });
});
