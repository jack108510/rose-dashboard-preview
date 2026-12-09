# Rose Workground

Rose 2.0 with the animated motion orb is the current Rose standard. See `ROSE_2_PREVIEW_ROLLOUT.md`. The current main Workground rollout is opt-in per account/browser; Classic remains the default until a separately authorized expansion.

Preserve existing account IDs, credentials, billing/entitlements, customer ownership, access links, drafts, revision conflicts and explicit publication. The preview adapter must use the fixed existing authenticated account APIs. Do not create a second account or persisted preview agent, change installed widgets on preview selection, or send credentials to model/config-selected origins.

The canonical source is `jack108510/rose-dashboard-preview`. `jack108510/rose-workground-live` assembles it through its existing workflow; do not edit that repository's stale unused Workground copy. The owning local checkout can have unrelated unfinished changes; use isolated worktrees and compare the latest remote source before release.

Use Node 22 and `npm ci`, then `npm run build:rose2` and `npm run test:rose2`. Keep the generated bundle committed with its source, static audio worklets and licenses. Run relevant existing draft/account regression tests. Synthetic provider/browser checks do not prove live conversations work.
