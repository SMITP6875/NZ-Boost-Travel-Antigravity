/**
 * NZ Boost Travel — Shared Application JavaScript
 * Handles: Navigation, Auth State, Toasts, Utilities, Animations
 */

// ─── Mobile Navigation Toggle ──────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.getElementById('nav-toggle');
  const links = document.getElementById('nav-links');
  if (toggle && links) {
    toggle.addEventListener('click', () => links.classList.toggle('open'));
  }
  updateNavAuth();
  initScrollAnimations();
  initNavbarScroll();
  initCounterAnimations();
});

// ─── Auth Helpers ───────────────────────────────────────

function getToken() {
  return localStorage.getItem('nzb_token');
}

function getUser() {
  const raw = localStorage.getItem('nzb_user');
  return raw ? JSON.parse(raw) : null;
}

function isLoggedIn() {
  return !!getToken();
}

function saveAuth(token, user) {
  localStorage.setItem('nzb_token', token);
  localStorage.setItem('nzb_user', JSON.stringify(user));
  updateNavAuth();
}

function logout() {
  localStorage.removeItem('nzb_token');
  localStorage.removeItem('nzb_user');
  window.location.href = '/';
}

function authHeaders() {
  const token = getToken();
  return token ? { 'Authorization': `Bearer ${token}` } : {};
}

/**
 * Update navigation to show login/logout and user info
 */
function updateNavAuth() {
  const navLinks = document.getElementById('nav-links');
  if (!navLinks) return;

  const existing = navLinks.querySelector('.nav-auth');
  if (existing) existing.remove();

  const authEl = document.createElement('div');
  authEl.className = 'nav-auth';
  authEl.style.cssText = 'display:flex;align-items:center;gap:12px;';

  if (isLoggedIn()) {
    const user = getUser();
    authEl.innerHTML = `
      <a href="/my-bookings.html" style="font-size:14px;color:var(--text-secondary);font-weight:500;">My Bookings</a>
      ${user && user.role === 'admin' ? '<a href="/admin.html" style="font-size:14px;color:var(--primary);font-weight:600;">Admin</a>' : ''}
      <div style="display:flex;align-items:center;gap:8px;padding:6px 14px;background:var(--primary-bg);border-radius:9999px;cursor:pointer;" onclick="logout()">
        <span style="width:28px;height:28px;background:var(--primary);color:white;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;">${user ? user.name.charAt(0).toUpperCase() : 'U'}</span>
        <span style="font-size:13px;color:var(--text-secondary);font-weight:500;">Sign Out</span>
      </div>
    `;
  } else {
    authEl.innerHTML = `
      <a href="/auth.html" style="font-size:14px;color:var(--text-secondary);font-weight:500;">Sign In</a>
      <a href="/auth.html?mode=signup" style="padding:8px 18px;background:var(--dark);color:white;border-radius:9999px;font-size:13px;font-weight:600;">Sign Up</a>
    `;
  }

  navLinks.appendChild(authEl);
}

// ─── Toast Notifications ────────────────────────────────

function showToast(message, type = 'success', duration = 4000) {
  const icons = {
    success: '✓',
    error: '✕',
    info: 'ℹ',
  };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span style="font-size:18px;">${icons[type] || icons.info}</span> ${message}`;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'slideUp 0.3s ease reverse';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ─── Utility Functions ──────────────────────────────────

function formatCurrency(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

function formatDate(dateStr) {
  if (!dateStr) return 'TBC';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' });
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function getUrlParam(name) {
  const params = new URLSearchParams(window.location.search);
  return params.get(name);
}

function starsHtml(rating) {
  return '★'.repeat(rating) + '☆'.repeat(5 - rating);
}

// ─── Amenity Icon Helper ────────────────────────────────

function amenityIcon(name) {
  const icons = {
    'Free WiFi': '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M5 12.55a11 11 0 0114.08 0M1.42 9a16 16 0 0121.16 0M8.53 16.11a6 6 0 016.95 0M12 20h.01"/></svg>',
    'Pool': '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M2 20c.833-.833 1.667-1.667 3.333-1.667S8.333 20 9.167 20c.833 0 1.666-.833 3.333-1.667 1.666-.833 2.5 0 3.333.834.833.833 1.667.833 2.5.833S20.833 20 22 20M2 16c.833-.833 1.667-1.667 3.333-1.667S8.333 16 9.167 16c.833 0 1.666-.833 3.333-1.667 1.666-.833 2.5 0 3.333.834.833.833 1.667.833 2.5.833S20.833 16 22 16"/><path d="M15 4a3 3 0 00-6 0v8"/></svg>',
    'Spa': '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/></svg>',
    'Restaurant': '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 8h1a4 4 0 010 8h-1M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4V8zM6 1v3M10 1v3M14 1v3"/></svg>',
    'Bar': '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M8 22h8M12 11v11M2 2l10 10 10-10"/></svg>',
    'Gym': '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M6.5 2H2v6.5M22 2h-4.5M22 22h-4.5M2 22h4.5M2 15.5V22M22 15.5V22M6.5 22H2M22 6.5V2"/></svg>',
    'Room Service': '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M12 8a4 4 0 00-4 4h8a4 4 0 00-4-4zM4 12h16M6 16h12M2 20h20"/></svg>',
    'Free Parking': '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect width="20" height="20" x="2" y="2" rx="2"/><path d="M9 17V7h4a3 3 0 010 6H9"/></svg>',
    'Hot Pools': '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M2 20c2-2 4-2 6 0s4 2 6 0 4-2 6 0M8 4c0 1.5-1 2-1 3.5S8 10 8 11.5M12 4c0 1.5-1 2-1 3.5s1 2.5 1 4M16 4c0 1.5-1 2-1 3.5s1 2.5 1 4"/></svg>',
  };
  return icons[name] || '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/></svg>';
}

// ═══════════════════════════════════════════════════════════
// PREMIUM ANIMATIONS
// ═══════════════════════════════════════════════════════════

// ─── Scroll-Triggered Animations (Intersection Observer) ─
function initScrollAnimations() {
  const animatedEls = document.querySelectorAll('[data-animate], [data-animate-stagger]');
  if (!animatedEls.length) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('animated');
        observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.15,
    rootMargin: '0px 0px -40px 0px',
  });

  animatedEls.forEach(el => observer.observe(el));
}

// ─── Navbar Glassmorphism on Scroll ─────────────────────
function initNavbarScroll() {
  const navbar = document.getElementById('navbar');
  if (!navbar) return;

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (!ticking) {
      window.requestAnimationFrame(() => {
        if (window.scrollY > 60) {
          navbar.classList.add('scrolled');
        } else {
          navbar.classList.remove('scrolled');
        }
        ticking = false;
      });
      ticking = true;
    }
  });
}

// ─── Counter Animation for Stats Bar ────────────────────
function initCounterAnimations() {
  const counters = document.querySelectorAll('[data-count]');
  if (!counters.length) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        animateCounter(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });

  counters.forEach(counter => observer.observe(counter));
}

function animateCounter(el) {
  const target = parseInt(el.dataset.count, 10);
  const duration = 2000;
  const start = performance.now();
  const suffix = target >= 10000 ? '+' : target >= 100 ? '+' : '';

  function update(now) {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    // Ease out cubic
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(eased * target);

    if (target >= 10000) {
      el.textContent = (current / 1000).toFixed(current >= target ? 0 : 1) + 'K+';
    } else {
      el.textContent = current + suffix;
    }

    if (progress < 1) {
      requestAnimationFrame(update);
    }
  }

  requestAnimationFrame(update);
}
