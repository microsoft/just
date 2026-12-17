# Just doc site

This site is built with Vuepress v2. It uses a separate yarn installation--this was originally done to get rid of very outdated deps while keeping just v2 on Node 14, but even with just updated, it's still somewhat helpful to separate the installations to easily see which deps and security alerts are doc-only.

VuePress and its `@vuepress/*` packages are pinned because prereleases can include breaking changes. Renovate groups updates from the `next` tag every other month, following Beachball's update policy. When updating, check for migrations and run `yarn build` from this directory.
