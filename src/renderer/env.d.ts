import type { GptManagerApi } from '../shared/types';

declare global {
  interface Window {
    gptManager: GptManagerApi;
  }
}

export {};
