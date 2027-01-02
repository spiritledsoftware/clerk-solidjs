# Publishing packages

_Note: Only maintainers can trigger the actions described below._

## Publishing stable package versions (`@latest`)

We are using [changesets](https://github.com/changesets/changesets), so our CICD is using [`changesets/action`](https://github.com/changesets/action) to automate the release process when releasing stable package versions targeting the `@latest` tag.

On every push to `master` that touches `.changeset/**` or `.github/workflows/release.yml` (or on a manual `workflow_dispatch`), the changesets action parses all changesets found in `.changeset` and updates the "Version Packages" PR with the new package versions and the changelog for the next stable release.

To release a new stable version of `clerk-solidjs`, find the "Version Packages" PR, verify the changes, and merge it.

## Other release channels

Canary (`@canary`), snapshot (`@snapshot`), and preview releases are not automated in this repository. `.github/workflows/release.yml` is the only release workflow, and it publishes stable versions via the Changesets release PR.
