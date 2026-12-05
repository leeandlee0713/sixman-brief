// Assemble index.html from src/shell.html + src/style.css + src/app.js (edit src, not index.html).
import fs from "node:fs";
const R = new URL("../", import.meta.url);
const read = f => fs.readFileSync(new URL(f, R), "utf8");
const html = read("src/shell.html").replace("/*CSS*/", () => read("src/style.css")).replace("/*JS*/", () => read("src/app.js"));
fs.writeFileSync(new URL("index.html", R), html);
console.log("index.html", html.length, "bytes");
