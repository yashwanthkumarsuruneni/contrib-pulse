#!/usr/bin/env node
// Builds src/cncf-projects.json from the CNCF landscape.
//
//   node scripts/sync-cncf.mjs                 # download latest landscape.yml
//   node scripts/sync-cncf.mjs ./landscape.yml # use a local copy
//
// Output shape:
//   { generated, orgs:  { "<org>":      { name, maturity } },
//                repos: { "<org>/<repo>": { name, maturity } } }
// Every org that hosts an active CNCF project counts as CNCF (sub-projects like
// kubernetes/kops or cilium/tetragon live there too), unless it is a shared or
// company org in SHARED_ORGS, where only the listed repos count.

import { readFile, writeFile } from 'node:fs/promises';

const SOURCE = 'https://raw.githubusercontent.com/cncf/landscape/master/landscape.yml';
const OUT = new URL('../src/cncf-projects.json', import.meta.url);
const ACTIVE = new Set(['graduated', 'incubating', 'sandbox']);

// Orgs that host lots of non-CNCF code even if the landscape doesn't show it.
const SHARED_ORGS = new Set(
  ['google', 'googlecloudplatform', 'microsoft', 'azure', 'aws', 'awslabs', 'amazon', 'ibm', 'redhat',
   'redhat-developer', 'openshift', 'vmware', 'vmware-tanzu', 'vmware-labs', 'intel', 'alibaba',
   'huawei', 'huaweicloud', 'tencent', 'bytedance', 'cloudflare', 'hashicorp', 'apache', 'linuxfoundation',
   'github', 'docker', 'containers', 'oracle', 'sap', 'cisco', 'nginx', 'netflix', 'uber', 'lyft', 'spotify',
   'digitalocean', 'kubesphere', 'rancher', 'suse', 'canonical', 'datadog', 'grafana', 'elastic']
    .map((s) => s.toLowerCase()),
);

// CNCF community orgs that aren't a single landscape entry.
const EXTRA_ORGS = {
  cncf: { name: 'CNCF', maturity: 'community' },
  'kubernetes-sigs': { name: 'Kubernetes', maturity: 'graduated' },
  'kubernetes-client': { name: 'Kubernetes', maturity: 'graduated' },
  'kubernetes-csi': { name: 'Kubernetes', maturity: 'graduated' },
};

function parseItems(yaml) {
  const items = [];
  let cur = null;
  let itemIndent = -1;
  for (const line of yaml.split('\n')) {
    const indent = line.search(/\S/);
    if (indent === -1) continue;
    if (/^\s*- item:\s*$/.test(line)) {
      cur = { name: null, project: null, repos: [] };
      items.push(cur);
      itemIndent = indent;
      continue;
    }
    if (!cur) continue;
    if (indent <= itemIndent) { cur = null; continue; }
    const key = line.trim();
    const val = (k) => key.slice(k.length).trim().replace(/^['"]|['"]$/g, '');
    if (!cur.name && key.startsWith('name:')) cur.name = val('name:');
    else if (key.startsWith('project:')) cur.project = val('project:');
    const m = key.match(/repo_url:\s*['"]?https:\/\/github\.com\/([^/\s'"]+)\/([^/\s'"#?]+)/i);
    if (m) cur.repos.push({ org: m[1].toLowerCase(), repo: m[2].toLowerCase().replace(/\.git$/, '') });
  }
  return items;
}

const arg = process.argv[2];
const yaml = arg ? await readFile(arg, 'utf8') : await (await fetch(SOURCE)).text();
const items = parseItems(yaml);

const orgs = {};
const repos = {};
for (const it of items) {
  if (!ACTIVE.has(it.project)) continue;
  const info = { name: it.name, maturity: it.project };
  for (const { org, repo } of it.repos) {
    repos[`${org}/${repo}`] = info;
    if (SHARED_ORGS.has(org)) continue;
    // Several projects in one org (spiffe: SPIFFE + SPIRE): prefer the one whose
    // repo is named after the org; exact repo matches still win at lookup time.
    if (!orgs[org] || repo === org) orgs[org] = info;
  }
}
for (const [org, info] of Object.entries(EXTRA_ORGS)) orgs[org] = info; // umbrella orgs win

const counts = Object.values(repos).reduce((acc, p) => ((acc[p.maturity] = (acc[p.maturity] ?? 0) + 1), acc), {});
await writeFile(OUT, JSON.stringify({ generated: new Date().toISOString().slice(0, 10), orgs, repos }) + '\n');
console.log(`orgs: ${Object.keys(orgs).length}, repos: ${Object.keys(repos).length}`, counts);
