import { DiffEditor, type DiffOnMount } from '@monaco-editor/react';
import { Button, Space, Spin, Switch, Typography, theme } from 'antd';
import type * as monaco from 'monaco-editor';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePortalTheme } from '../contexts/ThemeContext';
import { XXL_MONACO_DARK, XXL_MONACO_LIGHT, ensureMonacoConfigured } from './MonacoSetup';

ensureMonacoConfigured();

interface MonacoDiffViewerProps {
  original: string;
  modified: string;
  language: string;
  originalLabel?: string;
  modifiedLabel?: string;
  height?: string | number;
}

export function MonacoDiffViewer({
  original,
  modified,
  language,
  originalLabel,
  modifiedLabel,
  height = 480,
}: MonacoDiffViewerProps) {
  const { t } = useTranslation();
  const { isDark } = usePortalTheme();
  const { token } = theme.useToken();
  const [sideBySide, setSideBySide] = useState(true);
  const [wrapLines, setWrapLines] = useState(false);
  const diffEditorRef = useRef<monaco.editor.IStandaloneDiffEditor | null>(null);

  const applyWrapOption = useCallback((wrap: boolean) => {
    const editor = diffEditorRef.current;
    if (!editor) return;
    const mode = wrap ? 'on' : 'off';
    editor.getOriginalEditor().updateOptions({ wordWrap: mode });
    editor.getModifiedEditor().updateOptions({ wordWrap: mode });
  }, []);

  useEffect(() => {
    applyWrapOption(wrapLines);
  }, [wrapLines, applyWrapOption]);

  // Leak-free unmount: detach model from DiffEditor BEFORE disposing original & modified models
  useEffect(() => {
    return () => {
      const editor = diffEditorRef.current;
      if (!editor) return;
      const model = editor.getModel();
      try {
        editor.setModel(null);
      } catch {
        // already disposed
      }
      if (model) {
        try {
          model.original?.dispose();
        } catch {
          // ignore
        }
        try {
          model.modified?.dispose();
        } catch {
          // ignore
        }
      }
      diffEditorRef.current = null;
    };
  }, []);

  const handleMount: DiffOnMount = (editor) => {
    diffEditorRef.current = editor;
    applyWrapOption(wrapLines);
  };

  return (
    <div data-testid="monaco-diff-viewer" className="flex flex-col gap-3">
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
        style={{
          background: token.colorFillQuaternary,
          border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: token.borderRadius,
        }}
      >
        <div className="flex items-center gap-3 text-xs">
          {originalLabel && (
            <Typography.Text type="secondary">
              {t('jobCode.diffOriginal')}: <strong>{originalLabel}</strong>
            </Typography.Text>
          )}
          {modifiedLabel && (
            <Typography.Text type="secondary">
              {t('jobCode.diffModified')}: <strong>{modifiedLabel}</strong>
            </Typography.Text>
          )}
        </div>
        <Space size="middle">
          <Space.Compact size="small">
            <Button
              type={sideBySide ? 'primary' : 'default'}
              onClick={() => setSideBySide(true)}
              data-testid="diff-mode-split"
            >
              {t('jobCode.splitView')}
            </Button>
            <Button
              type={!sideBySide ? 'primary' : 'default'}
              onClick={() => setSideBySide(false)}
              data-testid="diff-mode-inline"
            >
              {t('jobCode.inlineView')}
            </Button>
          </Space.Compact>
          <Space size={6}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t('jobCode.wrapLines')}
            </Typography.Text>
            <Switch
              size="small"
              checked={wrapLines}
              onChange={setWrapLines}
              data-testid="diff-wrap-toggle"
            />
          </Space>
        </Space>
      </div>

      <div
        style={{
          border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: token.borderRadiusLG,
          overflow: 'hidden',
          background: isDark ? '#141414' : '#fafafa',
        }}
      >
        <DiffEditor
          height={height}
          language={language}
          theme={isDark ? XXL_MONACO_DARK : XXL_MONACO_LIGHT}
          original={original}
          modified={modified}
          keepCurrentOriginalModel={true}
          keepCurrentModifiedModel={true}
          onMount={handleMount}
          loading={
            <div className="flex items-center justify-center h-64">
              <Spin />
            </div>
          }
          options={{
            readOnly: true,
            renderSideBySide: sideBySide,
            fontSize: 13,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            wordWrap: wrapLines ? 'on' : 'off',
            diffWordWrap: wrapLines ? 'on' : 'off',
          }}
        />
      </div>
    </div>
  );
}
