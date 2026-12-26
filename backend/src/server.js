import { createAppServer } from "./app.js";
import { getEnvConfig } from "./config/env.js";

const cfg = getEnvConfig();
const server = createAppServer();

server.listen(cfg.port, cfg.host, () => {
  console.log(`HEE SUN server running at http://${cfg.host}:${cfg.port} (${cfg.nodeEnv})`);
});

