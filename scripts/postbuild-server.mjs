/** Marks the compiled server output as CommonJS inside the ESM package. */
import { writeFileSync, mkdirSync } from "node:fs";
mkdirSync("dist-server", { recursive: true });
writeFileSync("dist-server/package.json", JSON.stringify({ type: "commonjs" }, null, 2) + "\n", "utf8");
console.log("dist-server/package.json → commonjs");
