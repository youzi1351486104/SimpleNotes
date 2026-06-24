import type { JianjiApi } from '../preload';

declare global {
  interface Window {
    jianji: JianjiApi;
  }
}

export const jianji = new Proxy({} as JianjiApi, {
  get(_target, prop: keyof JianjiApi) {
    return window.jianji[prop];
  }
});
