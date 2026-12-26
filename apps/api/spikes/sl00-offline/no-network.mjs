import http from "node:http";
import https from "node:https";
import net from "node:net";
import tls from "node:tls";
import dgram from "node:dgram";
import { syncBuiltinESMExports } from "node:module";

let attempts = 0;
const deny = () => {
  attempts++;
  throw new Error("SL00_OFFLINE_NETWORK_BLOCKED");
};
globalThis.fetch = deny;
http.request = http.get = https.request = https.get = tls.connect = net.connect = net.createConnection = deny;
net.Socket.prototype.connect = deny;
dgram.Socket.prototype.send = dgram.Socket.prototype.connect = deny;
syncBuiltinESMExports();

export const networkAttempts = () => attempts;
