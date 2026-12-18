'use strict';
// HTTPS downloads for the detached-script fallback, and the SHA-256 manifest
// they are verified against. Nothing here writes to disk.

const path = require('path');
const crypto = require('crypto');

// Strict host allowlist — enforced on the initial URL and on every redirect hop.
const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'raw.githubusercontent.com',
  'github.com',
]);

function assertDownloadUrl(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !ALLOWED_DOWNLOAD_HOSTS.has(u.hostname)) {
    throw new Error(`Refusing download from untrusted URL: ${url}`);
  }
  return url;
}

// Network fetch only; the caller decides where the bytes go (ctx.io.writeFile).
async function downloadBuffer(url, redirects = 3) {
  assertDownloadUrl(url);
  return fetchCapped(url, redirects);
}

// Fetch with the same limits the curl/https pair used to enforce separately:
// 512 KiB hard cap, 30s timeout, max 3 redirects. Redirects are followed
// MANUALLY so every hop re-enters downloadBuffer's host/protocol allowlist — a
// redirect cannot walk us off ALLOWED_DOWNLOAD_HOSTS.
async function fetchCapped(url, redirects = 3) {
  const MAX_BYTES = 512 * 1024; // hook files and manifests are tiny
  const res = await fetch(url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(30000),
  });

  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get('location');
    if (!loc || redirects <= 0) throw new Error(`Too many redirects for ${url}`);
    return fetchCapped(assertDownloadUrl(new URL(loc, url).href), redirects - 1);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);

  const chunks = [];
  let received = 0;
  for await (const chunk of res.body) {
    received += chunk.length;
    if (received > MAX_BYTES) throw new Error(`Download size limit exceeded for ${url}`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// ── Integrity verification for downloaded hooks ─────────────────────────────
function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

// Download + parse the integrity manifest published next to the files in
// `base`. Returns Map<basename, sha256hex>, or null when the manifest is
// unavailable — callers treat null as "cannot verify" and refuse to install.
// Parses the standard `sha256sum` text format: "<64-hex>  <path>" (two
// spaces, or " *<path>" binary marker).
async function loadRemoteChecksums(base) {
  try {
    const url = assertDownloadUrl(`${base}/checksums.sha256`);
    const txt = (await fetchCapped(url)).toString('utf8');
    const map = new Map();
    for (const line of txt.split('\n')) {
      const m = line.trim().match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
      if (m) map.set(path.basename(m[2].trim()), m[1].toLowerCase());
    }
    return map.size ? map : null;
  } catch (_) {
    return null;
  }
}

module.exports = { downloadBuffer, loadRemoteChecksums, sha256Hex };
