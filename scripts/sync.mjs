import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_PROFILE_URL = "https://henrychea.com/profile.json";
const README = fileURLToPath(new URL("../README.md", import.meta.url));
const KINDS = ["Product", "Freelance", "Founder", "Personal", "Open Source"];

const SECTIONS = [
  { name: "selected-projects", include: (project) => project.kind !== "Open Source" },
  { name: "open-source", include: (project) => project.kind === "Open Source" },
];

function escapeCell(value) {
  return String(value).replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
}

export function parseProjects(data) {
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("profile must be a JSON object");
  }
  if (!Array.isArray(data.projects)) {
    throw new Error("profile.projects must be an array");
  }
  return data.projects.map((project, index) => {
    const at = `projects[${index}]`;
    if (project === null || typeof project !== "object" || Array.isArray(project)) {
      throw new Error(`${at} must be an object`);
    }
    if (typeof project.title !== "string" || project.title.trim() === "") {
      throw new Error(`${at}.title must be a non-empty string`);
    }
    if (!KINDS.includes(project.kind)) {
      throw new Error(`${at}.kind must be one of ${KINDS.join(", ")}, got ${JSON.stringify(project.kind)}`);
    }
    if (typeof project.description !== "string") {
      throw new Error(`${at}.description must be a string`);
    }
    if (!Array.isArray(project.stack) || project.stack.some((item) => typeof item !== "string")) {
      throw new Error(`${at}.stack must be an array of strings`);
    }
    if (project.url !== undefined && (typeof project.url !== "string" || project.url.trim() === "")) {
      throw new Error(`${at}.url must be a non-empty string when present`);
    }
    return {
      title: project.title.trim(),
      kind: project.kind,
      description: project.description,
      stack: project.stack,
      url: project.url,
    };
  });
}

export function renderTable(projects) {
  const rows = projects.map((project) => {
    const title = `**${escapeCell(project.title)}**`;
    const name = project.url ? `[${title}](${project.url})` : title;
    return `| ${name} | ${escapeCell(project.stack.join(", "))} | ${escapeCell(project.description)} |`;
  });
  return ["| Project | Stack | What it is |", "|---------|-------|------------|", ...rows].join("\n");
}

export function applySections(readme, projects) {
  let out = readme;
  for (const section of SECTIONS) {
    const start = `<!-- SYNC:${section.name}:start -->`;
    const end = `<!-- SYNC:${section.name}:end -->`;
    const from = out.indexOf(start);
    const to = out.indexOf(end);
    if (from === -1 || to === -1) {
      throw new Error(`README is missing the "${start}" / "${end}" marker pair`);
    }
    if (to < from) {
      throw new Error(`README has "${end}" before "${start}"`);
    }
    const table = renderTable(projects.filter(section.include));
    out = `${out.slice(0, from + start.length)}\n\n${table}\n\n${out.slice(to)}`;
  }
  return out;
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`${url} returned HTTP ${response.status}`);
  }
  const body = await response.text();
  try {
    return JSON.parse(body);
  } catch {
    throw new Error(`${url} did not return valid JSON`);
  }
}

function parseArgs(argv) {
  const options = { file: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--file") {
      const value = argv[i + 1];
      if (!value) throw new Error("--file needs a path");
      options.file = value;
      i += 1;
    } else {
      throw new Error(`unknown argument "${arg}"`);
    }
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  let data;
  if (options.file) {
    try {
      data = JSON.parse(readFileSync(options.file, "utf8"));
    } catch (error) {
      throw new Error(`${options.file}: ${error.message}`);
    }
  } else {
    data = await fetchJson(process.env.PROFILE_URL || DEFAULT_PROFILE_URL);
  }
  const projects = parseProjects(data);
  const before = readFileSync(README, "utf8");
  const after = applySections(before, projects);
  if (after === before) {
    console.log("unchanged");
    return;
  }
  writeFileSync(README, after);
  console.log("changed");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main();
  } catch (error) {
    console.error(`sync: ${error.message}`);
    process.exit(1);
  }
}
