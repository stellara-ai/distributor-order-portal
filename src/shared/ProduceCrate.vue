<template>
  <!--
    The artwork alone (owner, 2026-12-12): a crate with a croissant, an apple and a carrot, one rounded line in the
    color around it. Its frame, size and colors are ProductPlaceholder's, so other artwork (a category's) can take its
    place without touching them.
  -->
  <svg viewBox="5 10 56 52" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <!-- The croissant: its crescent, and the two folds that split it into three. -->
    <path d="M8 35C6.8 28 10.6 22.6 15.5 22.6S24.2 28 23 35c-3.6-3.9-11.4-3.9-15 0Z" />
    <path d="M12.4 31.6c-1-2.4-.8-5.4.4-8M18.6 31.6c1-2.4.8-5.4-.4-8" />
    <!-- The apple, its stem and leaf. -->
    <path d="M32 22.5c-2.5-2-7.5-1.5-8.5 3-1 4.5 1.5 9 3.5 10.5M32 22.5c2.5-2 7.5-1.5 8.5 3 1 4.5-1.5 9-3.5 10.5M32 22.5c-.2-2-1-3.5-2-4.5" />
    <path d="M33 19.6c1-3 3.5-4 6-3.7-.4 2.6-2.7 4.2-6 3.7Z" />
    <!-- The carrot, two lines across it, and its greens. -->
    <path d="M44.5 36 48 22.5c.8-2.7 4.8-2.9 5.8-.2.6 1.5.2 2.7-.6 3.9L47.5 36" />
    <path d="M49 25.8l2.2.9M47.9 29.6l1.8.7" />
    <path d="M50.6 19.8c-1-2.3-2-3.8-1-5.3M51.6 19.6c.5-2.6 2-4.6 4-4.8M52.4 20.4c1.5-1.5 3.5-1.9 4.7-1" />
    <!-- The crate: three slats and their nails. -->
    <rect x="10" y="36" width="44" height="7" rx="2.5" />
    <rect x="12" y="45" width="40" height="4" rx="1.5" />
    <rect x="10" y="51" width="44" height="7" rx="2.5" />
    <g fill="currentColor" stroke="none">
      <circle cx="15" cy="39.5" r="1.2" />
      <circle cx="49" cy="39.5" r="1.2" />
      <circle cx="15" cy="54.5" r="1.2" />
      <circle cx="49" cy="54.5" r="1.2" />
    </g>
  </svg>
</template>
