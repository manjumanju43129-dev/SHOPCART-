// ShopHub Sign-In (username + password) — wired to /api/login backend
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('signinForm');
  const msg = document.getElementById('msg');

  // If already logged in, redirect
  const loggedIn = localStorage.getItem('shopHubLoggedIn');
  if (loggedIn) {
    window.location.href = 'index.html';
    return;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = '';
    msg.style.color = '#d32f2f';

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    if (!username || !password) {
      msg.textContent = 'Please enter both username and password.';
      return;
    }

    msg.style.color = '#1976d2';
    msg.textContent = 'Signing in...';

    try {
      const resp = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await resp.json();

      if (resp.ok && data.success) {
        // Store user session in localStorage
        localStorage.setItem('shopHubLoggedIn', JSON.stringify({
          id: data.user.id,
          phone: data.user.phone,
          username: data.user.username || null,
          email: data.user.email || null,
          role: data.user.role,
          loginTime: new Date().toLocaleString()
        }));

        msg.style.color = '#388e3c';
        msg.textContent = 'Login successful! Redirecting...';
        setTimeout(() => {
          window.location.href = 'index.html';
        }, 1000);
      } else {
        msg.style.color = '#d32f2f';
        msg.textContent = data.error || 'Invalid username or password.';
      }
    } catch (err) {
      msg.style.color = '#d32f2f';
      msg.textContent = 'Network error. Please check your connection.';
    }
  });
});
