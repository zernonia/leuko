declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

declare module '*.mp3?inline' {
  const dataUri: string;
  export default dataUri;
}
