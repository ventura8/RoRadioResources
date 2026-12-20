'use strict';

const statusText = document.getElementById('status');
const station = document.getElementById('station');
const button = document.getElementById('open');
const initialText = statusText.textContent;
const guid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const unsafe = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\uFFFD]/u;

// Match StationShareLink. Never put the decoded stream in a navigation target.
function decodePart(part) {
  const value = decodeURIComponent(part);
  const encoded = encodeURIComponent(value).replace(/[!'()*]/g, c =>
    '%' + c.charCodeAt(0).toString(16).toUpperCase());
  if (encoded !== part) {
    throw new TypeError();
  }
  return value;
}

function decodePersonal(titlePart, addressPart) {
  const title = decodePart(titlePart);
  const visible = title.replace(/[\u200c\u200d]/g, '');
  const address = decodePart(addressPart);
  const stream = new URL(address);
  if (!visible.trim() || title.length > 53 || unsafe.test(visible) ||
      !/^https?:\/\/[^/@?#]+(?:[/?]|$)/i.test(address) || /[\s\\#]/u.test(address) ||
      unsafe.test(decodeURIComponent(address)) || !stream.hostname || stream.username || stream.password) {
    throw new TypeError();
  }
  return title;
}

function render() {
  // A second link can change just the fragment in the current tab.
  button.hidden = true;
  button.removeAttribute('href');
  station.hidden = true;
  station.textContent = '';
  statusText.textContent = initialText;
  const { href, hash, search } = window.location;
  try {
    if (href.length > 1000 || search || !hash.startsWith('#v1/')) {
      throw new TypeError();
    }
    const parts = hash.split('/');
    if (parts.length === 4 && parts[1] === 'custom') {
      station.textContent = decodePersonal(parts[2], parts[3]);
      station.hidden = false;
      statusText.textContent = 'This link contains a personal station’s stream address. Review it in RoRadio before adding it.';
    } else if (parts.length !== 3 || parts[1] !== 'id' || !guid.test(parts[2]) ||
               parts[2] === '00000000-0000-0000-0000-000000000000') {
      throw new TypeError();
    }
    button.href = 'roradio://station/' + hash;
    button.hidden = false;
  } catch {
    statusText.textContent = 'This station link is invalid or incomplete. Ask the sender for a new link.';
  }
}

window.addEventListener('hashchange', render);
render();
