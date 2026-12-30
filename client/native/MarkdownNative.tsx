import React, { useMemo } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  openExternalUrl,
  spacing,
  typography,
  useThemeColors,
} from "@liyanlabs/plugin-ui";
import {
  parseMarkdown,
  type MarkdownBlockNode,
  type MarkdownInlineNode,
} from "../shared/markdown";

interface NativeThemePalette {
  text: string;
  textSecondary: string;
  textTertiary: string;
  accent: string;
  surfaceRaised: string;
  surface: string;
  separator: string;
}

function renderInlines(
  nodes: readonly MarkdownInlineNode[],
  palette: NativeThemePalette,
  keyPrefix: string,
): React.ReactNode[] {
  const result: React.ReactNode[] = [];
  for (let idx = 0; idx < nodes.length; idx++) {
    const node = nodes[idx]!;
    const key = `${keyPrefix}-${idx}`;
    if (node.type === "text") {
      result.push(node.text);
    } else if (node.type === "code") {
      result.push(
        <Text
          key={key}
          style={[
            styles.inlineCode,
            {
              backgroundColor: palette.surfaceRaised,
              color: palette.text,
            },
          ]}
        >
          {` ${node.text} `}
        </Text>,
      );
    } else if (node.type === "strong") {
      result.push(
        <Text key={key} style={styles.strong}>
          {renderInlines(node.children, palette, key)}
        </Text>,
      );
    } else if (node.type === "em") {
      result.push(
        <Text key={key} style={styles.em}>
          {renderInlines(node.children, palette, key)}
        </Text>,
      );
    } else if (node.type === "strike") {
      result.push(
        <Text key={key} style={styles.strike}>
          {renderInlines(node.children, palette, key)}
        </Text>,
      );
    } else if (node.type === "link") {
      const href = node.href;
      result.push(
        <Text
          key={key}
          style={[styles.link, { color: palette.accent }]}
          onPress={() =>
            void openExternalUrl(href, {
              accent: palette.accent,
              surface: palette.surface,
            })
          }
        >
          {renderInlines(node.children, palette, key)}
        </Text>,
      );
    }
  }
  return result;
}

function renderJoinedLines(
  lines: readonly MarkdownInlineNode[][],
  palette: NativeThemePalette,
  keyPrefix: string,
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  for (let idx = 0; idx < lines.length; idx++) {
    if (idx > 0) out.push("\n");
    out.push(...renderInlines(lines[idx]!, palette, `${keyPrefix}-l-${idx}`));
  }
  return out;
}

export interface MarkdownNativeProps {
  text: string;
  compact?: boolean;
  textColor?: string;
}

export const MarkdownNative = React.memo(function MarkdownNative({
  text,
  compact,
  textColor,
}: MarkdownNativeProps) {
  const { colors } = useThemeColors();
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  if (blocks.length === 0) return null;

  const baseColor = textColor ?? colors.text;
  const palette: NativeThemePalette = {
    text: baseColor,
    textSecondary: colors.textSecondary,
    textTertiary: colors.textTertiary,
    accent: colors.accent,
    surfaceRaised: colors.surfaceRaised,
    surface: colors.surface,
    separator: colors.separator,
  };
  const bodyTypo = compact ? typography.caption : typography.body;

  return (
    <View style={compact ? styles.containerCompact : styles.container}>
      {blocks.map((block: MarkdownBlockNode, idx: number) => {
        const key = `nb-${idx}`;
        if (block.type === "heading") {
          const sizeStyle =
            block.level <= 2 ? styles.headingLg : styles.headingSm;
          return (
            <Text
              key={key}
              selectable
              style={[bodyTypo, styles.heading, sizeStyle, { color: baseColor }]}
            >
              {renderInlines(block.inlines, palette, key)}
            </Text>
          );
        }
        if (block.type === "paragraph") {
          return (
            <Text
              key={key}
              selectable
              style={[bodyTypo, styles.paragraph, { color: baseColor }]}
            >
              {renderJoinedLines(block.lines, palette, key)}
            </Text>
          );
        }
        if (block.type === "code") {
          return (
            <View
              key={key}
              style={[
                styles.codeCard,
                {
                  backgroundColor: colors.surfaceRaised,
                  borderColor: colors.separator,
                },
              ]}
            >
              {block.language ? (
                <Text
                  style={[
                    styles.codeLang,
                    {
                      color: colors.textTertiary,
                      borderBottomColor: colors.separator,
                    },
                  ]}
                >
                  {block.language}
                </Text>
              ) : null}
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <Text
                  selectable
                  style={[styles.codeText, { color: colors.textSecondary }]}
                >
                  {block.code}
                </Text>
              </ScrollView>
            </View>
          );
        }
        if (block.type === "blockquote") {
          return (
            <View
              key={key}
              style={[styles.quote, { borderLeftColor: colors.accent }]}
            >
              <Text
                selectable
                style={[bodyTypo, { color: colors.textSecondary }]}
              >
                {renderJoinedLines(block.lines, palette, key)}
              </Text>
            </View>
          );
        }
        if (block.type === "list") {
          return (
            <View key={key} style={styles.list}>
              {block.items.map((item, itemIdx) => (
                <View key={`${key}-i-${itemIdx}`} style={styles.listRow}>
                  <Text
                    style={[
                      bodyTypo,
                      styles.listMarker,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {item.marker}
                  </Text>
                  <Text
                    selectable
                    style={[bodyTypo, styles.listText, { color: baseColor }]}
                  >
                    {renderInlines(item.inlines, palette, `${key}-i-${itemIdx}`)}
                  </Text>
                </View>
              ))}
            </View>
          );
        }
        if (block.type === "table") {
          return (
            <ScrollView
              key={key}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[
                styles.tableWrap,
                { borderColor: colors.separator },
              ]}
            >
              <View>
                <View
                  style={[
                    styles.tableRow,
                    {
                      backgroundColor: colors.surfaceRaised,
                      borderBottomColor: colors.separator,
                    },
                  ]}
                >
                  {block.headers.map((header, colIdx) => (
                    <Text
                      key={`${key}-h-${colIdx}`}
                      selectable
                      style={[
                        typography.caption,
                        styles.tableCell,
                        styles.strong,
                        { color: baseColor },
                      ]}
                    >
                      {renderInlines(header, palette, `${key}-h-${colIdx}`)}
                    </Text>
                  ))}
                </View>
                {block.rows.map((row, rowIdx) => (
                  <View
                    key={`${key}-r-${rowIdx}`}
                    style={[
                      styles.tableRow,
                      rowIdx < block.rows.length - 1
                        ? { borderBottomColor: colors.separator }
                        : styles.tableLastRow,
                    ]}
                  >
                    {row.map((cell, colIdx) => (
                      <Text
                        key={`${key}-r-${rowIdx}-c-${colIdx}`}
                        selectable
                        style={[
                          typography.caption,
                          styles.tableCell,
                          { color: baseColor },
                        ]}
                      >
                        {renderInlines(
                          cell,
                          palette,
                          `${key}-r-${rowIdx}-c-${colIdx}`,
                        )}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          );
        }
        return (
          <View
            key={key}
            style={[styles.hr, { backgroundColor: colors.separator }]}
          />
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { gap: spacing.xs + 2 },
  containerCompact: { gap: spacing.xs },
  paragraph: { lineHeight: 22 },
  heading: { fontWeight: "700", marginTop: 2 },
  headingLg: { fontSize: 16, lineHeight: 22 },
  headingSm: { fontSize: 14, lineHeight: 20 },
  strong: { fontWeight: "700" },
  em: { fontStyle: "italic" },
  strike: { textDecorationLine: "line-through" },
  link: { textDecorationLine: "underline" },
  inlineCode: {
    fontFamily: "monospace",
    fontSize: 12,
    borderRadius: 4,
  },
  codeCard: {
    borderWidth: 1,
    borderRadius: 8,
    overflow: "hidden",
  },
  codeLang: {
    fontFamily: "monospace",
    fontSize: 11,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderBottomWidth: 1,
  },
  codeText: {
    fontFamily: "monospace",
    fontSize: 12,
    lineHeight: 18,
    padding: spacing.sm,
  },
  quote: {
    borderLeftWidth: 3,
    paddingLeft: spacing.sm,
    paddingVertical: 2,
  },
  list: { gap: 4 },
  listRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  listMarker: { minWidth: 16 },
  listText: { flex: 1, lineHeight: 21 },
  tableWrap: {
    borderWidth: 1,
    borderRadius: 8,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
  },
  tableLastRow: {
    borderBottomWidth: 0,
  },
  tableCell: {
    minWidth: 96,
    maxWidth: 220,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  hr: {
    height: 1,
    marginVertical: 4,
  },
});
