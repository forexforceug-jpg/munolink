// src/features/feed/components/ai/RichText.tsx

import React, { useCallback } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { AI_COLORS } from './theme';

type RichTextProps = {
  text: string;
  variant?: 'assistant' | 'user';
};

type InlineStyleSet = {
  normal: object;
  bold: object;
  code: object;
  link: object;
};

function renderInline(
  text: string,
  keyPrefix: string,
  stylesSet: InlineStyleSet
): React.ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(pattern);
  return parts.map((part, index) => {
    if (!part) return null;
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <Text key={key} style={stylesSet.bold}>
          {part.slice(2, -2)}
        </Text>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <Text key={key} style={stylesSet.code}>
          {part.slice(1, -1)}
        </Text>
      );
    }
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      return (
        <Text
          key={key}
          style={stylesSet.link}
          onPress={() => {
            Linking.openURL(link[2]).catch(() => {});
          }}
        >
          {link[1]}
        </Text>
      );
    }
    return (
      <Text key={key} style={stylesSet.normal}>
        {part}
      </Text>
    );
  });
}

function isSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

export const RichText: React.FC<RichTextProps> = ({ text, variant = 'assistant' }) => {
  const isUser = variant === 'user';

  const inlineStyles = {
    normal: isUser ? styles.userText : styles.text,
    bold: isUser ? styles.userBold : styles.bold,
    code: isUser ? styles.userCode : styles.code,
    link: isUser ? styles.userLink : styles.link,
  };

  const renderTable = useCallback(
    (rows: string[], key: string) => {
      const parsed = rows.map((row) =>
        row
          .slice(1, -1)
          .split('|')
          .map((cell) => cell.trim())
      );
      const header = parsed[0] ?? [];
      const body = parsed.slice(1).filter((cells) => !isSeparatorRow(cells));
      return (
        <View key={key} style={styles.table}>
          <View style={[styles.tableRow, styles.tableHeaderRow]}>
            {header.map((cell, index) => (
              <Text key={`h-${index}`} style={styles.tableHeaderCell} numberOfLines={2}>
                {cell}
              </Text>
            ))}
          </View>
          {body.map((cells, rowIndex) => (
            <View
              key={`r-${rowIndex}`}
              style={[styles.tableRow, rowIndex % 2 === 1 ? styles.tableRowAlt : null]}
            >
              {cells.map((cell, cellIndex) => (
                <Text
                  key={`c-${cellIndex}`}
                  style={[
                    styles.tableCell,
                    cellIndex === 0 ? styles.tableCellStrong : null,
                  ]}
                  numberOfLines={3}
                >
                  {cell}
                </Text>
              ))}
            </View>
          ))}
        </View>
      );
    },
    []
  );

  const blocks: React.ReactNode[] = [];
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let tableRows: string[] = [];

  const flushTable = () => {
    if (tableRows.length > 0) {
      blocks.push(renderTable(tableRows, `table-${blocks.length}`));
      tableRows = [];
    }
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      tableRows.push(trimmed);
      return;
    }
    flushTable();

    if (!trimmed) {
      blocks.push(<View key={`spacer-${index}`} style={styles.spacer} />);
      return;
    }

    const heading = trimmed.match(/^#{1,4}\s+(.*)$/);
    if (heading) {
      blocks.push(
        <Text key={`h-${index}`} style={styles.heading}>
          {renderInline(heading[1], `h-${index}`, inlineStyles)}
        </Text>
      );
      return;
    }

    const bullet = trimmed.match(/^[-*]\s+(.*)$/);
    if (bullet) {
      blocks.push(
        <View key={`b-${index}`} style={styles.bulletRow}>
          <View style={styles.bulletDot} />
          <Text style={styles.bulletText}>
            {renderInline(bullet[1], `b-${index}`, inlineStyles)}
          </Text>
        </View>
      );
      return;
    }

    const numbered = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
    if (numbered) {
      blocks.push(
        <View key={`n-${index}`} style={styles.bulletRow}>
          <Text style={styles.numberBadge}>{numbered[1]}</Text>
          <Text style={styles.bulletText}>
            {renderInline(numbered[2], `n-${index}`, inlineStyles)}
          </Text>
        </View>
      );
      return;
    }

    blocks.push(
      <Text key={`p-${index}`} style={isUser ? styles.userText : styles.text}>
        {renderInline(trimmed, `p-${index}`, inlineStyles)}
      </Text>
    );
  });

  flushTable();

  return <View style={styles.container}>{blocks}</View>;
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  text: {
    color: AI_COLORS.text,
    fontSize: 14.5,
    lineHeight: 21,
  },
  userText: {
    color: AI_COLORS.white,
    fontSize: 14.5,
    lineHeight: 21,
  },
  bold: {
    color: AI_COLORS.text,
    fontWeight: '700',
  },
  userBold: {
    color: AI_COLORS.white,
    fontWeight: '700',
  },
  code: {
    color: '#A9C1FF',
    fontFamily: 'monospace',
    fontSize: 13,
  },
  userCode: {
    color: '#DCE6FF',
    fontFamily: 'monospace',
    fontSize: 13,
  },
  link: {
    color: '#8FB0FF',
    textDecorationLine: 'underline',
  },
  userLink: {
    color: '#CFE0FF',
    textDecorationLine: 'underline',
  },
  spacer: {
    height: 6,
  },
  heading: {
    color: AI_COLORS.text,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
    marginBottom: 2,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginVertical: 2,
    paddingRight: 4,
  },
  bulletDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: AI_COLORS.accent,
    marginTop: 8,
    marginRight: 9,
  },
  bulletText: {
    flex: 1,
    color: AI_COLORS.text,
    fontSize: 14.5,
    lineHeight: 21,
  },
  numberBadge: {
    minWidth: 18,
    color: AI_COLORS.accent,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 4,
    marginRight: 6,
  },
  table: {
    borderWidth: 1,
    borderColor: AI_COLORS.border,
    borderRadius: 10,
    overflow: 'hidden',
    marginVertical: 8,
    backgroundColor: AI_COLORS.surface,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AI_COLORS.border,
  },
  tableRowAlt: {
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  tableHeaderRow: {
    backgroundColor: 'rgba(79,124,255,0.16)',
  },
  tableHeaderCell: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 7,
    color: AI_COLORS.text,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.2,
  },
  tableCell: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 7,
    color: AI_COLORS.textMuted,
    fontSize: 11.5,
    lineHeight: 15,
  },
  tableCellStrong: {
    color: AI_COLORS.text,
    fontWeight: '600',
  },
});
