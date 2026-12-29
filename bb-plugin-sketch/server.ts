import type { BbPluginApi } from "@get-bb/plugin-sdk";

// Everything happens in the app: charts render from ```chart fences and the
// table styles are a stylesheet. Nothing to do on the server.
export default async function plugin(_bb: BbPluginApi) {}
