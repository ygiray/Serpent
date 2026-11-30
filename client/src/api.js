// LocalStorage'dan token'ı okur
const getToken = () => localStorage.getItem('token');

// Normal fetch'in üzerine token ekleyen yardımcı fonksiyon
export async function fetchWithToken(endpoint, options = {}) {
  const token = getToken();

  const headers = { ...options.headers };

  // Dosya yüklemede (FormData) Content-Type'ı tarayıcı kendisi koyar
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(endpoint, {
    ...options,
    headers,
  });

  // Token süresi dolmuşsa (401) kullanıcıyı giriş sayfasına at
  if (response.status === 401 && endpoint !== '/api/auth/login') {
    localStorage.removeItem('token');
    window.location.href = '/login';
  }

  return response;
}
