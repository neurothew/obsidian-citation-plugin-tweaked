# Build And Release Guide

**Quick reminder:** In the source folder, run `npm run bump -- patch` for a fix
or `npm run bump -- minor` for a feature. Choose one, once per release.
Then follow the [release checklist](#release-checklist).

This guide is for maintaining this fork as someone who is new to JavaScript/npm development. The important idea is:

- `npm` builds the plugin from TypeScript source code into `main.js`.
- Obsidian reads `manifest.json` to know the plugin name, id, version, and minimum Obsidian version.
- GitHub Releases should contain the built files that users install.

## Files To Know

### `package.json`

This is the npm project file.

Important field:

```json
"version": "0.6.0"
```

This version is used by npm/build tooling. It should usually match the Obsidian plugin version in `manifest.json`.

### `package-lock.json`

This records the exact npm packages installed for the project.

You usually do not edit this by hand. It changes automatically when you run npm commands that update dependencies or the package version.

### `manifest.json`

This is the Obsidian plugin manifest. Obsidian reads this file directly.

Important fields:

```json
{
  "id": "obsidian-citation-plugin-tweaked",
  "name": "CitationsTweaked",
  "version": "0.6.0",
  "minAppVersion": "0.9.20"
}
```

For releases, `version` is the most important field here.

### `versions.json`

This tells Obsidian which plugin versions work with which minimum Obsidian app versions.

Example:

```json
{
  "0.6.0": "0.15.9"
}
```

This means plugin version `0.6.0` requires Obsidian `0.15.9` or newer.

The bump command adds the entry automatically.

## Version Number Basics

The version format is:

```text
major.minor.patch
```

Example:

```text
0.6.0
```

Use these rules:

- Patch release: small bug fix, for example `0.6.0` to `0.6.1`.
- Minor release: new feature, for example `0.6.0` to `0.7.0`.
- Major release: large breaking change, for example `1.0.0` to `2.0.0`.

For this plugin, most changes will probably be patch or minor releases.

## Before Building

Open PowerShell in this folder:

```powershell
cd C:\Users\Matthew\Documents\ObsidianPluginPlayground\obsidian-citation-plugin-source
```

If PowerShell cannot find `node` or `npm`, run:

```powershell
$env:Path='C:\Program Files\nodejs;' + $env:Path
```

Check that Node and npm work:

```powershell
node -v
npm -v
```

Install project dependencies:

```powershell
npm ci --ignore-scripts
```

Usually you only need to do this once, or after dependencies change.

## Normal Development Build

After changing code, run tests:

```powershell
npm test -- --runInBand
```

Build the plugin:

```powershell
npm run build
```

This creates or updates:

```text
main.js
```

For local testing in the development Obsidian vault, also run:

```powershell
powershell -ExecutionPolicy Bypass -File .\build-dev.ps1
```

That copies the built plugin files into the local development vault plugin folder.

## Release Checklist

Use this when you are ready to publish a new GitHub Release.

### 1. Update all four version files

Choose ONE command:

```powershell
npm run bump -- patch   # fix: 0.6.0 to 0.6.1
npm run bump -- minor   # feature: 0.6.0 to 0.7.0
npm run bump -- major   # major release: 0.6.0 to 1.0.0
```

npm updates both package files and runs sync-version.js to update both
Obsidian files. The first bump reconciles the old manifest minimum with
0.15.9. After that, change minAppVersion in manifest.json before bumping
only when the minimum supported Obsidian version changes.

Check the result with `git diff`. If tests fail, fix and retest without bumping again.

### 2. Run Tests

```powershell
npm test -- --runInBand
```

Do not release if tests fail.

### 3. Build

```powershell
npm run build
```

### 4. Check Git Status

```powershell
git status --short
```

You should expect changes like:

```text
M package.json
M package-lock.json
M manifest.json
M versions.json
```

Depending on `.gitignore`, `main.js` may or may not appear in Git status.

### 5. Commit

```powershell
git add package.json package-lock.json manifest.json versions.json
git commit -m "Release 0.6.1"
```

Change `0.6.1` to your actual version.

Commit your source changes separately before tagging.

### 6. Tag The Release

```powershell
git tag 0.6.1
```

The tag should match the plugin version.

### 7. Push To GitHub

```powershell
git push
git push origin 0.6.1
```

## GitHub Release Assets

Pushing a numeric tag like `0.6.1` (no `v` prefix) triggers **Publish CitationsTweaked**
in GitHub Actions. Make sure Actions is enabled on the fork and the tagged commit
includes `.github/workflows/release.yml`. A normal branch push does not publish.

GitHub checks the versions, tests and builds the plugin, then creates a release with:

```text
main.js
manifest.json
styles.css
```

Check the [Actions log](https://github.com/neurothew/obsidian-citation-plugin-tweaked/actions)
and download the files from [Releases](https://github.com/neurothew/obsidian-citation-plugin-tweaked/releases).

## Common Confusion

### Why are there three version places?

Because npm and Obsidian use different files.

```text
package.json   npm/build tooling
manifest.json  Obsidian plugin metadata
versions.json  Obsidian version compatibility table
```

For a release, keep all of them aligned.

### Does `npm version` update Git?

`npm run bump` disables automatic commits and tags. Review the changes before committing.

### Do Python environments matter here?

No. This plugin is built with Node/npm, not Python.

Your Python environments are unrelated unless you separately write Python scripts for your own workflow.

### Do I need Docker?

No. Since Node is installed directly on your computer, you can run `node` and `npm` normally in PowerShell.

Docker is only an alternative way to run Node inside a container.

