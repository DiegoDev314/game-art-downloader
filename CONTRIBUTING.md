# Contributing to Game Art Downloader

Thank you for your help. Anyone can contribute: you do not need permission to start, and small
changes are welcome. This guide explains how to propose a change so that it can be reviewed and
merged quickly.

## Contents

1. [Ways to help](#1-ways-to-help)
2. [Set up the project](#2-set-up-the-project)
3. [Branches](#3-branches)
4. [Commits](#4-commits)
5. [Checks](#5-checks)
6. [Pull requests](#6-pull-requests)
7. [Project rules](#7-project-rules)
8. [License](#8-license)

---

## 1. Ways to help

| You want to…                       | Do this                                                                   |
|------------------------------------|---------------------------------------------------------------------------|
| Report art that is missing or wrong | Open a **Bug report** issue with the link of the game page.               |
| Ask for a new site                 | Open a **New site** issue with an example link.                           |
| Propose an idea                    | Open a **Feature request** issue before you write code.                   |
| Correct a problem                  | Look at the [known issues](docs/known-issues.md) and the open issues.     |
| Translate the interface            | Follow [Add a language](docs/interface.md#8-add-a-language).              |
| Support a new store                | Follow [Add a provider](docs/providers.md#8-add-a-provider).              |

For a large change (a new site, a new panel, a change of the proxy), open an issue first and
describe your plan. It prevents work that cannot be merged.

## 2. Set up the project

You need [Node.js](https://nodejs.org) 20.19 or later and Git.

1. Fork the repository on GitHub and clone your fork.
2. Install the dependencies and start the development server:

   ```bash
   npm install
   npm run dev
   ```

3. Open <http://localhost:5173>.

The [documentation](docs/README.md) explains the design. Read
[Code organization](docs/architecture.md#2-code-organization) before you change the structure of
`src/`, and [Development](docs/development.md) for the checks and the tests.

## 3. Branches

`main` always works: every commit on it builds and passes the checks. Nobody commits on `main`
directly. Each change is made on its own branch and enters `main` through a pull request.

1. Update your `main` and create a branch from it:

   ```bash
   git switch main
   git pull upstream main
   git switch -c feat/epic-games-provider
   ```

2. Name the branch `<type>/<short-description>`, in lowercase, with hyphens. Git tools show the
   type as a folder.

   | Type        | Use                                                        | Example                        |
   |-------------|------------------------------------------------------------|--------------------------------|
   | `feat/`     | A new function for the user.                               | `feat/theme-toggle`            |
   | `fix/`      | The correction of a problem.                               | `fix/archive-compressed-pages` |
   | `docs/`     | Documentation only.                                        | `docs/readme-refresh`          |
   | `refactor/` | A change of the code that does not change its behaviour.   | `refactor/svg-icons`           |
   | `style/`    | Formatting only.                                           | `style/ide-code-style`         |
   | `test/`     | Tests only.                                                | `test/steam-fixtures`          |
   | `chore/`    | Tools, dependencies, CI and configuration.                 | `chore/update-vite`            |

3. Keep the branch short: one subject, a few days at most. Two subjects are two branches.
4. If `main` changes while you work, rebase your branch on it: `git rebase upstream/main`.

## 4. Commits

- Write the first line in English, in the imperative, without a final full stop and in less
  than 100 characters: `Add the Epic Games provider`, `Decode compressed archived pages`.
- In the body, explain **why** the change is needed and what it costs (for example, extra
  requests to a store). The diff already shows what changed.
- Make each commit one logical step that builds and passes the tests.
- Update the documentation in the same commit or branch as the code.

## 5. Checks

Run these before you open a pull request. The CI runs the same ones on every pull request.

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

When you change the interface, run the end-to-end tests too (the CI runs them as well). The
first time, install their browser with `npx playwright install chromium`:

```bash
npm run test:e2e
```

The tests do not use the network: the unit tests read fixtures, and the end-to-end tests answer
the requests of the application with a fake of the stores. Test a provider with a fixture of a
real page (see [Tests](docs/development.md#5-tests)).

## 6. Pull requests

1. Push your branch to your fork and open a pull request against `main`.
2. Fill in the template: what changes, why, and how you checked it. Add screenshots for changes
   of the interface.
3. Wait for the CI. A pull request with a failed check is not reviewed.
4. Answer the review with new commits on the same branch. Do not open a new pull request.
5. A maintainer merges the pull request with a merge commit, so `main` keeps each branch as one
   group of commits. Then the branch is deleted.

## 7. Project rules

- **Proxy.** Each host in `pageHosts` or `assetHosts` becomes reachable through the proxy. Add
  only the hosts that the site needs, and explain them in the pull request.
- **Store requests.** Prefer work that runs in the browser. If a change adds requests to a store
  or to the proxy, say how many in the pull request, and keep extra requests opt-in.
- **No personal data.** Do not commit tokens, cookies, API keys, account data or local paths,
  also not in tests, fixtures or example URLs.
- **No art in the repository.** Do not add images from the stores. Use the URL of the image, or
  a small synthetic picture in the tests.
- **Dependencies.** Add a dependency only when it saves real work, and explain the choice.

## 8. License

The project is under the [GNU General Public License v3.0 or later](LICENSE). By opening a pull
request, you agree that your contribution is published under the same license.

To report a security problem, read the [security policy](SECURITY.md) instead of opening a
public issue.
