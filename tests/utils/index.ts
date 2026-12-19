/* One import for everything the specs share. The modules behind it are small
   and plain on purpose: locator helpers and report fixtures, no page object
   hierarchy. This suite is white box - most of it asserts computed CSS,
   geometry and document overflow against one static site - so a page object
   layer would add indirection without removing any duplication. */
export * from './selectors';
export * from './nav';
export * from './forms';
export * from './allureReport';
