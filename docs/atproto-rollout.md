---
summary: Rollout checks for scoped Cotidal sign-in and the public-content report option.
read_when: Enabling a staged AT Protocol feature after the Product Guidelines review.
---

# AT Protocol rollout checks

This patch leaves the existing sign-in permissions in place unless `ATPROTO_SCOPED_CONSENT` is exactly `true`. Keep it unset on production until the steps below pass. No database migration, permission-set publication, DNS or deployment change is part of the patch.

1. Publish `app.cotidal.authTaste` from the namespace's authoritative account; confirm that the permission set and its record definitions can be found from independent hosts. Check the [AT Protocol publication guide](https://atproto.com/guides/publishing-lexicons).
2. In a preview environment, test Bluesky and a non-Bluesky host, both supported DID methods, full handles absent from autocomplete, and a PDS without Spaces. Test declined and narrowed grants, follow discovery with no results, and linked-assistant access.
3. Confirm that ordinary sign-in can save/update a palate, create a pour, rate a drink from memory and save quiz answers without an unrelated write grant. Then test optional posting, venue/menu publishing, patron sharing and seeing existing shared ratings, and staff access. Switch between these actions, sign in again, and confirm that later uses still have only the grants intended. Existing broadly scoped sessions will need to reauthorize; do not assume a config change revokes them.
4. Confirm device sign-out clears the device without disconnecting assistants. Test the separate revoke action with two linked assistants and a PDS outage. It must not report success when the PDS refuses revocation. Cotidal records remain in the user's repo.
5. Test an edited and deleted palate, menu and pour, and an account move or deactivation. The application reads public origin records rather than copying a network index, and unauthenticated rendered maps may still be cached for 30 seconds.
6. Before setting `COTIDAL_PUBLIC_REPORT_EMAIL`, name the person responsible for triage and the contact that they will monitor. Verify abuse and impersonation reports end up there. The link opens a visitor's mail app with a public page URL only; a visitor sends the report, not Cotidal. No private Space content should appear in the report. Decide how the operator handles requests to hide material from Cotidal separately from removal at the original host.

Neither switch is set in the deployed configuration by this patch. If scope rollout breaks sign-in, unset `ATPROTO_SCOPED_CONSENT` and check whether members need to reauthorize. Do not change the public report destination without the operator's approval.
