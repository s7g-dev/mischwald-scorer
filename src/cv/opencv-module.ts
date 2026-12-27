// The package exports a Promise. Importing it directly with import() breaks in the production build: the bundler's
// namespace object inherits from Promise.prototype, so import() calls `then` on something that is no real Promise.
export { default } from '@techstark/opencv-js';
