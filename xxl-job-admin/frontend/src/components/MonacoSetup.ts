import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';

let initialized = false;

export const XXL_MONACO_LIGHT = 'xxl-antd-light';
export const XXL_MONACO_DARK = 'xxl-antd-dark';

export function ensureMonacoConfigured(): void {
  if (initialized) return;
  initialized = true;

  const globalSelf = self as typeof globalThis & {
    MonacoEnvironment?: {
      getWorker: (_moduleId: string, label: string) => Worker;
    };
  };

  globalSelf.MonacoEnvironment = {
    getWorker: () => new editorWorker(),
  };

  loader.config({ monaco });

  monaco.editor.defineTheme(XXL_MONACO_LIGHT, {
    base: 'vs',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#fafafa',
      'editorGutter.background': '#f5f5f5',
      'editorLineNumber.foreground': '#8c8c8c',
      'editor.lineHighlightBackground': '#f0f0f0',
      'editor.selectionBackground': '#bae0ff',
    },
  });

  monaco.editor.defineTheme(XXL_MONACO_DARK, {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#141414',
      'editorGutter.background': '#141414',
      'editorLineNumber.foreground': '#6e6e6e',
      'editor.lineHighlightBackground': '#1f1f1f',
      'editor.selectionBackground': '#164c7e',
    },
  });
}
