// Preload for the local Firebase Auth Emulator and its regression only.
const net = require("node:net");
const tls = require("node:tls");
const dgram = require("node:dgram");
const { syncBuiltinESMExports } = require("node:module");

const hosts = new Set(["127.0.0.1", "::1", "[::1]", "localhost"]);
const blocked = () => { throw new Error("SL00_EMULATOR_NON_LOOPBACK_BLOCKED"); };
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const normalized = Array.isArray(args[0]) ? args[0] : args;
  const first = normalized[0];
  const destination = typeof first === "object" && first !== null
    ? { port: first.port, host: first.host ?? "localhost" }
    : { port: first, host: typeof normalized[1] === "string" ? normalized[1] : "localhost" };
  if (!hosts.has(destination.host) || !/^\d+$/u.test(String(destination.port))) return blocked();
  return connect.apply(this, args);
};
tls.connect = dgram.Socket.prototype.send = dgram.Socket.prototype.connect = blocked;
const fetchOriginal = globalThis.fetch;
globalThis.fetch = (input, options) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.protocol !== "http:" || !hosts.has(url.hostname)) return blocked();
  return fetchOriginal(input, { ...options, redirect: "error" });
};
syncBuiltinESMExports();
