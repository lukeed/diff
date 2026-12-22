import pkg from "../../package.json" with { type: "json" };

export default {
  version: pkg.version,
  released: pkg.version !== "0.0.0",
};
