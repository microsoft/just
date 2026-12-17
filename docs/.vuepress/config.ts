import { defineUserConfig } from 'vuepress';
import { viteBundler } from '@vuepress/bundler-vite';
import { classicTheme, type SidebarItemOptions } from '@vuepress/theme-classic';
import { searchPlugin } from '@vuepress/plugin-search';

export default defineUserConfig({
  bundler: viteBundler({
    viteOptions: {
      // Bundle the helper so Vite resolves its generated @temp sidebar import during SSR.
      ssr: { noExternal: ['@vuepress/theme-helper'] },
    },
  }),

  title: 'just ___',
  description: 'The task library that just works',
  base: '/just/',

  plugins: [searchPlugin()],

  theme: classicTheme({
    repo: 'microsoft/just',
    editLink: false,
    contributors: false,
    navbar: [
      { text: 'Home', link: '/' },
      { text: 'Guide', link: '/tasks/' },
    ],
    sidebarDepth: 2,
    // Use object entries with canonical links so the theme includes the current page's headings.
    sidebar: [
      {
        text: 'Tasks',
        link: '/tasks/',
        collapsible: false,
        children: [
          { text: 'Getting started', link: '/tasks/' },
          { link: '/tasks/composition.html' },
          { link: '/tasks/logging.html' },
          { link: '/tasks/args.html' },
          { text: 'Conditionals', link: '/tasks/condition.html' },
          { link: '/tasks/thunk.html' },
        ],
      },
      {
        text: 'Scripts',
        link: '/scripts/',
        collapsible: false,
        children: [
          { text: 'Introduction', link: '/scripts/' },
          { link: '/scripts/typescript.html' },
          { link: '/scripts/webpack.html' },
          { link: '/scripts/lint.html' },
          { link: '/scripts/jest.html' },
        ],
      },
      {
        text: 'Migration',
        link: '/migration/v3.html',
        collapsible: false,
        children: [{ text: 'Migrating to v3', link: '/migration/v3.html' }],
      },
    ] satisfies SidebarItemOptions[],
  }),
});
