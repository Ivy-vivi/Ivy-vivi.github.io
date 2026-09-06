// Navigation is optional: the page and all links work without JavaScript.
const navigationLinks = [...document.querySelectorAll('.site-nav a')];
const sections = [...document.querySelectorAll('main section[id]')];
const header = document.querySelector('.masthead');
let queued = false;
function updateNavigation() {
  const boundary = header.getBoundingClientRect().height + 48;
  let active = sections[0];
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= boundary) active = section;
  }
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
    active = sections[sections.length - 1];
  }
  for (const link of navigationLinks) {
    if (link.hash === `#${active.id}`) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
  queued = false;
}
window.addEventListener('scroll', () => {
  if (!queued) { queued = true; window.requestAnimationFrame(updateNavigation); }
}, { passive: true });
window.addEventListener('resize', updateNavigation);
window.addEventListener('load', updateNavigation);
updateNavigation();
