import test from "node:test";
import assert from "node:assert/strict";
import { applySections, parseProjects, renderTable } from "./sync.mjs";

const fixture = {
  name: "Henry Chea",
  url: "https://henrychea.com",
  projects: [
    {
      kind: "Product",
      title: "NoLink",
      description: "Built solo, no site yet",
      stack: ["Hono.js", "PostgreSQL"],
    },
    {
      kind: "Freelance",
      title: "Pipes",
      url: "https://example.com",
      description: "Timeline scrubber | subtitle generator",
      stack: ["Electron", "Solid.js"],
    },
    {
      kind: "Open Source",
      title: "Tool",
      url: "https://github.com/henrychea/tool",
      description: "Small open source helper",
      stack: ["Rust", "GPUI"],
    },
  ],
};

const readme = [
  "# Henry",
  "",
  "## Open Source",
  "",
  "<!-- SYNC:open-source:start -->",
  "<!-- SYNC:open-source:end -->",
  "",
  "## Selected Projects",
  "",
  "<!-- SYNC:selected-projects:start -->",
  "<!-- SYNC:selected-projects:end -->",
  "",
  "Trailing text stays put.",
  "",
].join("\n");

function countPipes(line) {
  let count = 0;
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === "|" && line[i - 1] !== "\\") count += 1;
  }
  return count;
}

test("project without url renders as plain bold title", () => {
  const table = renderTable(parseProjects(fixture));
  assert.match(table, /^\| \*\*NoLink\*\* \| Hono\.js, PostgreSQL \| Built solo, no site yet \|$/m);
  assert.doesNotMatch(table, /\[NoLink\]/);
  assert.match(table, /^\| \[\*\*Pipes\*\*\]\(https:\/\/example\.com\) \| Electron, Solid\.js \|/m);
});

test("pipes in a cell are escaped so every row keeps four columns", () => {
  const table = renderTable(parseProjects(fixture));
  assert.match(table, /Timeline scrubber \\\| subtitle generator/);
  for (const line of table.split("\n")) {
    assert.equal(countPipes(line), 4, `wrong pipe count in: ${line}`);
  }
});

test("sections are filled from kind, not order", () => {
  const out = applySections(readme, parseProjects(fixture));
  const openSource = out.slice(out.indexOf("<!-- SYNC:open-source:start -->"), out.indexOf("<!-- SYNC:open-source:end -->"));
  const selected = out.slice(out.indexOf("<!-- SYNC:selected-projects:start -->"), out.indexOf("<!-- SYNC:selected-projects:end -->"));
  assert.match(openSource, /\*\*Tool\*\*/);
  assert.doesNotMatch(openSource, /NoLink|\*\*Pipes\*\*/);
  assert.match(selected, /\*\*NoLink\*\*/);
  assert.match(selected, /\*\*Pipes\*\*/);
  assert.doesNotMatch(selected, /\*\*Tool\*\*/);
  assert.match(out, /Trailing text stays put\./);
});

test("replacing twice is idempotent", () => {
  const once = applySections(readme, parseProjects(fixture));
  const twice = applySections(once, parseProjects(fixture));
  assert.equal(twice, once);
});

test("a missing marker pair throws", () => {
  assert.throws(
    () => applySections(readme.replace("<!-- SYNC:open-source:end -->", ""), parseProjects(fixture)),
    /missing the "<!-- SYNC:open-source:start -->" \/ "<!-- SYNC:open-source:end -->" marker pair/,
  );
});

test("bad shape is rejected with the offending path", () => {
  assert.throws(() => parseProjects({ projects: [{ title: "x", kind: "Side Hustle", description: "", stack: [] }] }), /projects\[0\]\.kind/);
  assert.throws(() => parseProjects({ projects: [{ title: "x", kind: "Product", description: "", stack: "Rust" }] }), /projects\[0\]\.stack/);
  assert.throws(() => parseProjects({ projects: {} }), /profile\.projects must be an array/);
  assert.throws(() => parseProjects([]), /profile must be a JSON object/);
});
