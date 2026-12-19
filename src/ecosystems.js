// An ecosystem decides which repos count and how they're grouped on the card.
// Shape: { id, label, tiers, rowsTitle?, classify(nameWithOwner) -> { name, maturity? } | null }
//   tiers: true when projects carry a maturity level (CNCF), which turns on the
//          maturity badges and legend.

import CNCF from './cncf-projects.json' with { type: 'json' };
import { CardError } from './errors.js';

export const ECOSYSTEM_IDS = ['github', 'cncf'];

export function cncfEcosystem(data = CNCF) {
  return {
    id: 'cncf',
    label: 'CNCF',
    tiers: true,
    classify(nameWithOwner) {
      const full = nameWithOwner.toLowerCase();
      const p = data.repos[full] ?? data.orgs[full.split('/')[0]];
      return p ? { name: p.name, maturity: p.maturity } : null;
    },
  };
}

/**
 * Regular GitHub stats: every public contribution, your own repos included,
 * one row per repository. Your own repos show by name, others as owner/repo.
 */
export function githubEcosystem(login) {
  const me = login.toLowerCase();
  return {
    id: 'github',
    label: 'GitHub',
    tiers: false,
    rowsTitle: 'TOP REPOSITORIES',
    classify(nameWithOwner) {
      const [owner, repo] = nameWithOwner.split('/');
      return { name: owner.toLowerCase() === me ? repo : nameWithOwner };
    },
  };
}

/** ?ecosystem=github (default) or ?ecosystem=cncf */
export function resolveEcosystem(params, login) {
  const id = (params.get('ecosystem') ?? 'github').toLowerCase();
  if (id === 'github') return githubEcosystem(login);
  if (id === 'cncf') return cncfEcosystem();
  throw new CardError(`Unknown ecosystem "${id.slice(0, 20)}". Use: ${ECOSYSTEM_IDS.join(' or ')}`, 400);
}
