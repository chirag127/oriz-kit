# Changesets

Run `pnpm changeset` to record a change to one or more packages. Commit the file it writes.

On `main`, the release workflow opens a "Version Packages" pull request from these files. Merging that
pull request publishes the new versions to npm with trusted publishing. See the root `README.md` for the
one-time setup.
