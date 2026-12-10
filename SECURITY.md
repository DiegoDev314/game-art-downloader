# Security policy

## Supported versions

Only the latest version of `main` receives security corrections.

## Report a vulnerability

Do not open a public issue for a security problem. Use the private report of GitHub instead:
**Security → Report a vulnerability** in this repository.

Give the affected file or URL, the steps to repeat the problem and its effect. You receive an
answer as soon as a maintainer reads it. The correction is published with credit to you, unless
you prefer otherwise.

## Scope

These problems are the most important ones:

- The proxy (`proxy/`) fetches a host that is not in the list of allowed hosts, follows a
  redirect out of it, or can be used to reach a private network.
- A store page or an image runs script in the application (cross-site scripting).
- The application sends personal data or cookies to a store or to the proxy.

See [CORS proxy](docs/TECHNICAL.md#10-cors-proxy) for the rules that the proxy must follow.
