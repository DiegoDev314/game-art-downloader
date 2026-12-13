/** Repository whose releases update the application: in CI, the one that builds it. */
export const RELEASES_REPOSITORY = process.env.GITHUB_REPOSITORY ?? 'DiegoDev314/game-art-downloader';
