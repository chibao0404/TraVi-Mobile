// Copied into the disposable simulator checkout only.
const { getDefaultConfig } = require("expo/metro-config");
const { appendFileSync } = require("node:fs");
const config = getDefaultConfig(__dirname);
const wrap = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const serve = wrap ? wrap(middleware, server) : middleware;
  return (req, res, next) => {
    if (req.url.split("?")[0].endsWith(".bundle")) {
      const agent = req.headers["user-agent"] || "";
      const source = req.headers["x-b05-runner"] === "1" ? "RUNNER"
        : /CFNetwork|Darwin|IE307Compatibility/i.test(agent) ? "APP" : "UNKNOWN";
      const mark = state => appendFileSync(process.env.RUNNER_TEMP + "/b05/ios.txt",
        [new Date().toISOString(), "metro", source + "_BUNDLE_" + state].join(" ") + "\n");
      mark("REQUEST_OBSERVED");
      res.once("finish", () => mark("HTTP_" + res.statusCode));
    }
    return serve(req, res, next);
  };
};
module.exports = config;
