import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import prettier from 'prettier';

type LockedSkill = {
  directory: string;
  repository: string;
  revision: string;
  path: string;
  license: string;
  sourceUrl: string;
  filesVerified: number;
  skillSha256: string;
};

type SkillLock = {
  schema: number;
  destination: string;
  installedOn: string;
  updatedOn?: string;
  skills: LockedSkill[];
};

type SkillDocument = {
  path: string;
  sha256: string;
};

type SkillDocumentLock = {
  schema: number;
  updatedOn: string;
  documents: SkillDocument[];
};

const root = resolve(process.cwd());
const skillsRoot = join(root, '.agents', 'skills');
const lockPath = join(root, 'docs', 'agent-skills.lock.json');
const documentLockPath = join(root, 'docs', 'agent-skill-docs.lock.json');
const failures: string[] = [];
const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as SkillLock;
const documentLock = JSON.parse(readFileSync(documentLockPath, 'utf8')) as SkillDocumentLock;

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  const pending = [directory];
  while (pending.length) {
    const current = pending.pop()!;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) pending.push(path);
      else if (entry.isFile() && !/^UPSTREAM-(?:SOURCE|LICENSE)(?:\.txt)?$/i.test(entry.name)) {
        files.push(path);
      }
    }
  }
  return files;
}

function normalizedSha256(path: string): string {
  const content = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

function skillDocuments(): string[] {
  const documents: string[] = [];
  const pending = [skillsRoot];
  while (pending.length) {
    const current = pending.pop()!;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) pending.push(path);
      else if (entry.isFile() && entry.name === 'SKILL.md') {
        documents.push(path.slice(skillsRoot.length + 1).replaceAll('\\', '/'));
      }
    }
  }
  return documents.sort();
}

if (lock.schema !== 1 || lock.destination !== '.agents/skills') {
  failures.push('Unsupported skill lock schema or destination.');
}
if (documentLock.schema !== 1 || !/^\d{4}-\d{2}-\d{2}$/.test(documentLock.updatedOn)) {
  failures.push('Unsupported skill document lock schema or date.');
}
for (const [field, value] of Object.entries({ installedOn: lock.installedOn, updatedOn: lock.updatedOn })) {
  if (value !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    failures.push(`Invalid ${field} date: ${value}`);
  }
}

const directories = readdirSync(skillsRoot)
  .filter((name) => statSync(join(skillsRoot, name)).isDirectory())
  .sort();
const entries = new Map<string, LockedSkill>();
for (const entry of lock.skills) {
  if (entries.has(entry.directory)) failures.push(`Duplicate lock entry: ${entry.directory}`);
  entries.set(entry.directory, entry);
}

for (const name of directories) {
  const directory = join(skillsRoot, name);
  const skillPath = join(directory, 'SKILL.md');
  const entry = entries.get(name);
  if (!entry) {
    failures.push(`${name}: missing lock entry.`);
    continue;
  }
  if (!statSync(skillPath, { throwIfNoEntry: false })?.isFile()) {
    failures.push(`${name}: missing SKILL.md.`);
    continue;
  }

  const content = readFileSync(skillPath, 'utf8');
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    failures.push(`${name}: missing valid frontmatter boundaries.`);
    continue;
  }

  try {
    await prettier.format(match[1], { parser: 'yaml' });
  } catch (error) {
    failures.push(`${name}: invalid YAML frontmatter: ${String(error)}`);
  }

  const skillName = match[1].match(/^name:\s*([^\r\n#]+?)\s*$/m)?.[1]?.trim();
  if (!skillName || !/^[a-z0-9-]{1,64}$/.test(skillName)) {
    failures.push(`${name}: missing or invalid frontmatter name.`);
  }
  if (!/^description:\s*\S/m.test(match[1])) {
    failures.push(`${name}: missing frontmatter description.`);
  }
  if (!/^[a-f0-9]{40}$/.test(entry.revision) || !entry.sourceUrl.includes(entry.revision)) {
    failures.push(`${name}: source URL is not pinned to a full commit.`);
  }
  if (!entry.license.trim()) failures.push(`${name}: missing license record.`);

  const count = sourceFiles(directory).length;
  if (count !== entry.filesVerified) {
    failures.push(`${name}: lock expects ${entry.filesVerified} source files, found ${count}.`);
  }
  const hash = normalizedSha256(skillPath);
  if (hash !== entry.skillSha256) failures.push(`${name}: SKILL.md SHA-256 does not match the lock.`);
}

for (const name of entries.keys()) {
  if (!directories.includes(name)) failures.push(`${name}: lock entry has no skill directory.`);
}

const discoveredDocuments = skillDocuments();
const lockedDocuments = new Map<string, SkillDocument>();
for (const document of documentLock.documents) {
  if (lockedDocuments.has(document.path))
    failures.push(`Duplicate skill document lock entry: ${document.path}`);
  lockedDocuments.set(document.path, document);
}
for (const path of discoveredDocuments) {
  const locked = lockedDocuments.get(path);
  if (!locked) {
    failures.push(`${path}: missing skill document lock entry.`);
    continue;
  }
  if (!/^[a-f0-9]{64}$/.test(locked.sha256)) {
    failures.push(`${path}: invalid skill document SHA-256.`);
    continue;
  }
  if (normalizedSha256(join(skillsRoot, path)) !== locked.sha256) {
    failures.push(`${path}: SKILL.md SHA-256 does not match the document lock.`);
  }
}
for (const path of lockedDocuments.keys()) {
  if (!discoveredDocuments.includes(path)) failures.push(`${path}: document lock entry has no SKILL.md.`);
}

if (failures.length) {
  for (const failure of failures) console.error(`FAIL ${failure}`);
  process.exitCode = 1;
} else {
  console.log(
    `Validated ${directories.length} pinned skill bundles and ${discoveredDocuments.length} skill documents, including nested subskills.`,
  );
}
