// Smooth scroll for nav links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function (e) {
    e.preventDefault();
    const target = document.querySelector(this.getAttribute('href'));
    if (target) {
      target.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }
  });
});

// Early access form handler
const form = document.getElementById('early-access-form');
const formMessage = document.getElementById('form-message');

form.addEventListener('submit', function (e) {
  e.preventDefault();

  const name = document.getElementById('name').value.trim();
  const email = document.getElementById('email').value.trim();

  // For now, just log to console (no backend)
  console.log('Early access signup:', { name, email });

  // Show success message
  formMessage.textContent = `Thanks ${name}! We'll be in touch.`;
  formMessage.style.color = 'var(--color-primary)';

  // Clear form
  form.reset();

  // Clear message after 5 seconds
  setTimeout(() => {
    formMessage.textContent = '';
  }, 5000);
});
