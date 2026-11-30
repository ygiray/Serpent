// LocalStorage'dan token'ı okur
const getToken = () => localStorage.getItem('token');

// Normal fetch'in üzerine token ekleyen yardımcı fonksiyon
export async function fetchWithToken(endpoint, options = {}) {
  const token = getToken();
  
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(endpoint, {
    ...options,
    headers,
  });

  // Eğer token süresi dolmuşsa (401), kullanıcıyı dışarı atabiliriz
  if (response.status === 401 && endpoint !== '/api/auth/login') {
    localStorage.removeItem('token');
    window.location.href = '/login'; 
  }

  return response;
}