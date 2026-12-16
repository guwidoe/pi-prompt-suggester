# AGENTS.md

## Repo rules

- On every version bump, update `CHANGELOG.md` in the same change so the release notes stay current.

## npm releases

- Bump `package.json` and `package-lock.json` together with the changelog. Wait for `publish.yml` to pass on `main` before tagging the tested commit.
- Pushing a matching `vX.Y.Z` tag publishes the tested tarball to npm as `latest`. Push only the intended release tag. Verify the workflow and `npm view @guwidoe/pi-prompt-suggester version` afterwards.
- Trusted Publishing uses the GitHub environment `npm` (version tags only) and `.github/workflows/publish.yml`. No npm token or local login is needed.
