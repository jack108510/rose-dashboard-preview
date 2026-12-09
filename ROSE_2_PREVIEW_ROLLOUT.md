# Rose 2.0 Workground preview rollout

Prepared December 8, 2026 (Halifax). Rose 2.0 with the animated orb is the current Rose standard. This first main-Workground stage is an account-scoped opt-in, preserving Classic as the default.

## Behavior

After existing account sign-in and draft hydration, choose **Rose 2.0** above the preview. Choose **Classic** to switch back. The browser remembers the selection for that account only. No account, password, subscription, saved-agent ID, client ownership, editing link or installation code is replaced.

Both views use the same Workground draft. Choosing a renderer sends no account-save or publish request. New conversations flush dirty edits through the existing revision-checked draft synchronizer, then call the existing authenticated chat or voice APIs with preview mode. No `/api/rose-preview` agent is created. Publishing and installed customer widgets remain governed by the existing separate Publish action.

Saved appearance/settings fields outside the current editor controls are preserved, including explicit portraits, orb options and voice settings. Switching back and forth retains unsent Rose 2.0 text. Active conversations must finish before a renderer switch. Token/account changes abort pending requests, stop microphone sessions and remove prior private conversation DOM; another account does not inherit the opt-in or conversation.

The new component reuses the deployed connector's approved Rose 2.0 shell/renderer, with a Workground-specific adapter. Audio worklets are served from `workground/rose2-worklets/`; the existing backend socket and server-side provider credentials remain unchanged. No microphone or provider session starts just by displaying the preview.

## Verification

Synthetic end-to-end browser tests cover default Classic behavior, no writes on opt-in/switching, retained unknown draft fields and portraits, dirty draft sync, unchanged published configuration, reload, per-account choice, cross-account conversation isolation, unpaid-access denial, in-flight reply cancellation, existing-call switch blocking and load-failure fallback.

Existing draft synchronizer, settings isolation, first-use, website-live switch and message-preview tests are included in the focused regression command. Two VM-only unit fixtures were updated to provide browser/window and installation context. An unrelated existing `test-builder-navigation.mjs` fixture fails with `activeShadePicker is not defined` on the unchanged baseline too; this rollout does not change the `showSection` implementation.

Real provider availability and existing signed-in owner-account voice acceptance are separate checks. Do not report successful live calls from these synthetic tests. The previously observed provider HTTP 502 is not repaired by this frontend rollout.

## Source, release and rollback

Canonical baseline: `d31bf27` in `jack108510/rose-dashboard-preview`. Work was prepared in a separate worktree to preserve the owning checkout's uncommitted changes.

The hosting repository is `jack108510/rose-workground-live`; its existing Actions workflow copies the canonical `workground/` directory. Source edits belong here. A source push does not by itself prove the public page has refreshed; compare delivered HTML, bundle, controller and worklet checksums after the hosting job.

For immediate user rollback, choose Classic. For release rollback, revert the focused preview commit and refresh the hosting workflow. No account-data rollback, billing change or customer reinstall is required. Broad default enablement remains a separate rollout decision.
