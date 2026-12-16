/**
 * トースト通知
 */

const showNotification = (message, type = 'info') => {
  const container = document.getElementById('notification-area');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type === 'error' ? 'error' : 'info'} is-enter`;
  toast.textContent = message;
  toast.addEventListener('click', () => toast.remove());
  container.appendChild(toast);

  requestAnimationFrame(() => toast.classList.remove('is-enter'));
  setTimeout(() => {
    toast.classList.add('is-enter');
    setTimeout(() => toast.remove(), 300);
  }, 4000);
};

export { showNotification };
