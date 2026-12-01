// Smoke test: App.jsx loads and an anonymous visitor lands on the login page.
// It catches a broken App.jsx (for example lines left over from a merge conflict),
// which a build alone does not.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import App from './App.jsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('App', () => {
  it('shows the login page to a visitor who is not logged in', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Giriş/ })).toBeInTheDocument();
  });

  it('sends a visitor who is not logged in from a parent page to the login page', async () => {
    window.history.pushState({}, '', '/children/1/links');
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Giriş/ })).toBeInTheDocument();
  });
});