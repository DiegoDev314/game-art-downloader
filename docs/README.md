# Documentation

Developer documentation of Game Art Downloader. The [README](../README.md) at the root of the
repository explains what the application does and how to use it.

| Document                                  | Read it to…                                                                 |
|-------------------------------------------|-----------------------------------------------------------------------------|
| [Architecture](architecture.md)           | Understand the parts of the system, the layers, the domain model and the main flows. |
| [Providers](providers.md)                 | Learn how each site is read, how other regions and older art are searched, and how to add a site. |
| [Image analysis and export](image-analysis.md) | Learn how resolutions and copies are found, how images are sorted and grouped, and how files are named. |
| [CORS proxy](proxy.md)                    | Change or deploy the proxy, and know its security rules.                    |
| [Desktop application](desktop.md)         | Run, package and publish the Windows application, and know its security rules. |
| [User interface](interface.md)            | Change the interface: state, gallery, panels, preferences, languages, theme. |
| [Development](development.md)             | Set up the project, run the checks and tests, publish the site, solve common problems. |
| [Known issues](known-issues.md)           | Check the current problems and limits before you report or correct one.     |

The [contributing guide](../CONTRIBUTING.md) explains branches, commits and pull requests. The
[security policy](../SECURITY.md) explains how to report a vulnerability.

## Conventions of these documents

- They describe the code of `main`. Update them in the same branch as the code they describe.
- Names in `code` are real identifiers: search for them to find the implementation.
- Paths are relative to the root of the repository.
- Facts about the stores (addresses, limits, examples) carry the date when they were checked:
  the sites change without notice.
