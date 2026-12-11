// Loaded only by dev:local and its child processes, never by normal dev/build.
const net = require('node:net');
const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  let host;
  if (typeof first === 'object' && first !== null) {
    if (first.path) throw new Error('[local-preview] Non-TCP connections are disabled');
    host = first.host ?? first.hostname ?? 'localhost';
  } else if (typeof first === 'number') {
    host = typeof args[1] === 'string' ? args[1] : 'localhost';
  } else {
    throw new Error('[local-preview] Non-TCP connections are disabled');
  }
  if (!localHosts.has(String(host).toLowerCase())) {
    throw new Error('[local-preview] External connections are disabled');
  }
  return originalConnect.apply(this, args);
};
const originalFetch = globalThis.fetch;
globalThis.fetch = function (input, options) {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (!localHosts.has(url.hostname) || !['http:', 'https:'].includes(url.protocol)) {
    return Promise.reject(new Error('[local-preview] External requests are disabled'));
  }
  return originalFetch(input, options);
};
