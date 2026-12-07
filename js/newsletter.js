(function () {
  'use strict';

  // TODO Set the HTTPS form action from the newsletter provider's embed.
  // Match the two input names to that embed when connecting the provider.
  const NEWSLETTER_FORM_ACTION = '';
  if (!NEWSLETTER_FORM_ACTION.trim()) return;

  let endpoint;
  try {
    endpoint = new URL(NEWSLETTER_FORM_ACTION);
  } catch (_) {
    return;
  }
  if (endpoint.protocol !== 'https:') return;

  const main = document.getElementById('main-content');
  if (!main) return;

  const section = document.createElement('section');
  section.id = 'newsletter';
  section.className = 'newsletter';
  section.setAttribute('aria-labelledby', 'newsletter-heading');
  section.setAttribute('data-cursor-theme', 'dark');
  section.innerHTML = `
    <div class="container newsletter-grid">
      <div class="newsletter-copy">
        <div class="newsletter-art" aria-hidden="true">
          <svg class="newsletter-circles" viewBox="0 0 420 230" focusable="false">
            <circle cx="33" cy="220" r="72"></circle>
            <circle cx="33" cy="220" r="57"></circle>
            <path d="M158 225a64 64 0 0 1 128 0Z"></path>
            <path d="M420 12v87a87 87 0 0 1-87-87Z"></path>
          </svg>
          <span class="newsletter-lion"></span>
        </div>
        <h2 id="newsletter-heading">Newsletter heading (TODO)</h2>
        <p>Newsletter helper text (TODO)</p>
      </div>

      <form class="newsletter-form" method="post" autocomplete="off" data-cursor-theme="light">
        <div class="newsletter-field">
          <label for="newsletter-email">Email</label>
          <input id="newsletter-email" name="email" type="email" required>
        </div>
        <div class="newsletter-field">
          <label for="newsletter-first-name">First name <span>(optional)</span></label>
          <input id="newsletter-first-name" name="first_name" type="text">
        </div>
        <button class="btn newsletter-submit" type="submit">Subscribe</button>
        <p class="newsletter-privacy">Read our <a href="privacy.html">privacy policy</a>.</p>
      </form>
    </div>
  `;

  section.querySelector('form').action = endpoint.href;
  main.appendChild(section);
})();
