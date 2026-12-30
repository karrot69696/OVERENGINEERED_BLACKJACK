/// <reference types="vite/client" />
declare module 'virtual:scenes' {
  const scenes: import('./types.ts').Scenes;
  export default scenes;
}
declare module 'virtual:fixes' {
  const fixes: import('./types.ts').Fixes;
  export default fixes;
}
