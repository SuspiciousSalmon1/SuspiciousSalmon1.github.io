// SPDX-License-Identifier: MIT

import { track, skeletons, el, announce } from './skeleton.js';

export const address = ({ user, domain }) => [user, domain].join(String.fromCharCode(64));

const icon = name => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
};

export function mailLink(parts, text) {
  const addr = address(parts);
  return el('a', { href: 'mailto:' + addr, text: text || addr });
}

function copyButton(label, parts) {
  const b = el('button', { type: 'button', class: 'copy', 'aria-label': `Copy ${label} address`, title: 'Copy address' }, icon('copy'));
  b.addEventListener('click', async () => {
    const addr = address(parts);
    try {
      await navigator.clipboard.writeText(addr);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(b.previousElementSibling);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      announce('Address selected. Press Ctrl+C or Cmd+C to copy.');
      return;
    }
    b.replaceChildren(icon('check'));
    announce(`${label} address copied`);
    setTimeout(() => b.replaceChildren(icon('copy')), 1600);
  });
  return b;
}

export function initContact(configPromise) {
  track(document.getElementById('contact'), {
    skeleton: skeletons.contact,
    load: () => configPromise,
    errorText: 'Contact details could not be loaded.',
    render: (config, fresh) => {
      const rows = [['General', 'general'], ['Academic', 'academic']].map(([label, key]) =>
        el('div', { class: 'contact-row' + (fresh ? ' fresh' : '') }, el('span', { class: 'k', text: label + ':' }), mailLink(config.contact[key]), copyButton(label, config.contact[key])));
      document.getElementById('contact').replaceChildren(...rows);
    }
  });

  const dialog = document.getElementById('privacy');
  let opener = null;
  configPromise.then(config => {
    document.getElementById('privacy-email').replaceChildren(mailLink(config.contact.general));
  }, () => {});
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-privacy]');
    if (!t) return;
    opener = t;
    dialog.showModal();
    document.getElementById('privacy-close').focus();
  });
  document.getElementById('privacy-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { if (opener) opener.focus(); });
}
