import Editor, { type OnMount } from '@monaco-editor/react';
import { Spin, theme } from 'antd';
import { useEffect, useRef } from 'react';
import { usePortalTheme } from '../contexts/ThemeContext';
import { XXL_MONACO_DARK, XXL_MONACO_LIGHT, ensureMonacoConfigured } from './MonacoSetup';

ensureMonacoConfigured();

interface MonacoCodeEditorProps {
  value: string;
  language: string;
  height?: string | number;
  readOnly?: boolean;
  onChange?: (next: string) => void;
  onSave?: () => void;
}

export function MonacoCodeEditor({
  value,
  language,
  height = 'calc(100vh - 240px)',
  readOnly = false,
  onChange,
  onSave,
}: MonacoCodeEditorProps) {
  const { isDark } = usePortalTheme();
  const { token } = theme.useToken();
  const onSaveRef = useRef(onSave);

  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  const handleMount: OnMount = (editor, monacoInstance) => {
    editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyS, () => {
      onSaveRef.current?.();
    });
  };

  return (
    <div
      data-testid="monaco-code-editor"
      style={{
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: token.borderRadiusLG,
        overflow: 'hidden',
        background: isDark ? '#141414' : '#fafafa',
      }}
    >
      <Editor
        height={height}
        language={language}
        theme={isDark ? XXL_MONACO_DARK : XXL_MONACO_LIGHT}
        value={value}
        onChange={(v) => onChange?.(v ?? '')}
        onMount={handleMount}
        loading={
          <div className="flex items-center justify-center h-64">
            <Spin />
          </div>
        }
        options={{
          readOnly,
          fontSize: 13,
          lineHeight: 20,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 4,
          wordWrap: 'off',
          smoothScrolling: true,
          padding: { top: 12, bottom: 12 },
        }}
      />
    </div>
  );
}
