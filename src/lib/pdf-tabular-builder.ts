import { formatTanggalWaktu } from "@/lib/format";
import {
  MARGIN_X,
  CONTENT_WIDTH,
  TABLE_RIGHT_X,
  COLOR_NAVY,
  COLOR_SLATE_900,
  COLOR_SLATE_700,
  COLOR_SLATE_500,
  COLOR_WHITE,
  drawRect,
  drawLine,
  drawText,
  assemblePdf14Document,
  estimatePdfTextWidth,
  wrapColumnText,
} from "@/lib/pdf-canvas";

export * from "@/lib/pdf-canvas";

export interface PdfColumnDef {
  header: string;
  x: number;
  maxChars: number;
  font: "F1" | "F2" | "F3";
  fontSize: number;
  color: [number, number, number];
  align?: "left" | "right";
  width?: number;
  sublineFont?: "F1" | "F2" | "F3";
  sublineFontSize?: number;
  sublineColor?: [number, number, number];
}

export interface TabularReportConfig {
  subtitle: string;
  filterSummaryLine: string;
  exportedAt: Date;
  summaryCards: {
    title: string;
    value: string;
    accent: [number, number, number];
    highlightValue?: boolean;
  }[];
  columns: PdfColumnDef[];
  rows: string[][];
  emptyMessage: string;
  footerNote?: {
    title: string;
    body: string;
  };
}

interface StyledCellLine {
  text: string;
  font: "F1" | "F2" | "F3";
  fontSize: number;
  color: [number, number, number];
}

function buildStyledCellLines(rawCell: string, col: PdfColumnDef): StyledCellLine[] {
  const segments = rawCell.split("\n");
  const primaryLines = wrapColumnText(segments[0] ?? "", col.maxChars).map((line) => ({
    text: line,
    font: col.font,
    fontSize: col.fontSize,
    color: col.color,
  }));

  if (segments.length <= 1) return primaryLines;

  const subFont = col.sublineFont ?? "F3";
  const subSize = col.sublineFontSize ?? Math.max(6.8, col.fontSize - 0.8);
  const subColor = col.sublineColor ?? COLOR_SLATE_500;
  const subLines: StyledCellLine[] = [];

  for (let idx = 1; idx < segments.length; idx += 1) {
    const seg = segments[idx]?.trim();
    if (!seg) continue;
    for (const line of wrapColumnText(seg, col.maxChars)) {
      subLines.push({ text: line, font: subFont, fontSize: subSize, color: subColor });
    }
  }

  return [...primaryLines, ...subLines];
}

function resolveColumnTextX(
  col: PdfColumnDef,
  text: string,
  font: "F1" | "F2" | "F3",
  fontSize: number
): number {
  if (col.align !== "right" || !col.width) return col.x;
  const textWidth = estimatePdfTextWidth(text, font, fontSize);
  return Math.max(col.x, col.x + col.width - textWidth);
}

export function buildTabularReportPdfBytes(config: TabularReportConfig): Uint8Array {
  const formattedDate = formatTanggalWaktu(config.exportedAt);
  const printedLabel = `Dicetak: ${formattedDate}`;
  const printedX = Math.max(
    360,
    TABLE_RIGHT_X - estimatePdfTextWidth(printedLabel, "F1", 8)
  );

  const pagesCommands: string[][] = [];
  let currentCommands: string[] = [];

  const summaryFilterLines = wrapColumnText(config.filterSummaryLine, 128);
  const extraHeaderHeight = Math.max(0, summaryFilterLines.length - 1) * 9.5;
  const headerDividerY = 86 + extraHeaderHeight;

  const renderPageHeader = (cmds: string[]) => {
    cmds.push("0.098 0.216 0.427 rg");
    cmds.push(drawRect(MARGIN_X, 34, 28, 28, "f"));
    cmds.push(drawText("A", MARGIN_X + 9.2, 53, "F2", 14, COLOR_WHITE));

    cmds.push(
      drawText("ARAYA BUSINESS HUB", MARGIN_X + 36, 46, "F2", 12.5, COLOR_SLATE_900)
    );
    cmds.push(
      drawText(config.subtitle, MARGIN_X + 36, 59, "F1", 8.2, COLOR_SLATE_500)
    );
    cmds.push(
      drawText(printedLabel, printedX, 46, "F1", 8, COLOR_SLATE_700)
    );

    cmds.push("0.93 0.95 0.97 RG");
    cmds.push("0.6 w");
    cmds.push(drawLine(MARGIN_X, 68, TABLE_RIGHT_X, 68));

    summaryFilterLines.forEach((line, idx) => {
      cmds.push(
        drawText(line, MARGIN_X, 78 + idx * 9.5, "F1", 7.5, COLOR_SLATE_700)
      );
    });

    const [nr, ng, nb] = COLOR_NAVY;
    cmds.push(`${nr.toFixed(3)} ${ng.toFixed(3)} ${nb.toFixed(3)} RG`);
    cmds.push("1.4 w");
    cmds.push(drawLine(MARGIN_X, headerDividerY, TABLE_RIGHT_X, headerDividerY));
  };

  const startNewPage = () => {
    currentCommands = [];
    pagesCommands.push(currentCommands);
    renderPageHeader(currentCommands);
  };

  startNewPage();

  const cardCount = Math.max(1, config.summaryCards.length);
  const cardGap = 10;
  const cardWidth = (CONTENT_WIDTH - cardGap * (cardCount - 1)) / cardCount;
  const cardY = headerDividerY + 12;
  const cardH = 46;

  config.summaryCards.forEach((card, idx) => {
    const cardX = MARGIN_X + idx * (cardWidth + cardGap);
    currentCommands.push("0.973 0.980 0.988 rg");
    currentCommands.push(drawRect(cardX, cardY, cardWidth, cardH, "f"));
    currentCommands.push("0.886 0.910 0.941 RG");
    currentCommands.push("0.8 w");
    currentCommands.push(drawRect(cardX, cardY, cardWidth, cardH, "S"));

    // Garis aksen atas selaras dengan ExportPdfPreviewModal
    const [ar, ag, ab] = card.accent;
    currentCommands.push(`${ar.toFixed(3)} ${ag.toFixed(3)} ${ab.toFixed(3)} rg`);
    currentCommands.push(drawRect(cardX, cardY, cardWidth, 2.5, "f"));

    currentCommands.push(
      drawText(card.title.toUpperCase(), cardX + 10, cardY + 17, "F2", 6.5, COLOR_SLATE_500)
    );
    currentCommands.push(
      drawText(
        card.value,
        cardX + 10,
        cardY + 35,
        "F2",
        10.8,
        card.highlightValue ? COLOR_NAVY : COLOR_SLATE_900
      )
    );
  });

  let cursorY = cardY + cardH + 14;
  const renderTableHeader = (cmds: string[], topY: number) => {
    const [nr, ng, nb] = COLOR_NAVY;
    cmds.push(`${nr.toFixed(3)} ${ng.toFixed(3)} ${nb.toFixed(3)} rg`);
    cmds.push(drawRect(MARGIN_X, topY, CONTENT_WIDTH, 23, "f"));

    config.columns.forEach((col) => {
      cmds.push(
        drawText(
          col.header,
          resolveColumnTextX(col, col.header, "F2", 7.6),
          topY + 14.5,
          "F2",
          7.6,
          COLOR_WHITE
        )
      );
    });
  };

  renderTableHeader(currentCommands, cursorY);
  cursorY += 23;

  if (config.rows.length === 0) {
    currentCommands.push("0.98 0.98 0.99 rg");
    currentCommands.push(drawRect(MARGIN_X, cursorY, CONTENT_WIDTH, 50, "f"));
    currentCommands.push("0.88 0.90 0.93 RG");
    currentCommands.push("0.8 w");
    currentCommands.push(drawRect(MARGIN_X, cursorY, CONTENT_WIDTH, 50, "S"));
    currentCommands.push(
      drawText(
        config.emptyMessage,
        MARGIN_X + 140,
        cursorY + 28,
        "F1",
        8.5,
        COLOR_SLATE_500
      )
    );
    cursorY += 50;
  } else {
    config.rows.forEach((row, rowIdx) => {
      const cellLines = row.map((val, cIdx) =>
        buildStyledCellLines(val, config.columns[cIdx])
      );
      const maxLinesInRow = Math.max(...cellLines.map((l) => l.length), 1);
      const rowHeight = Math.max(21, maxLinesInRow * 10.5 + 8);

      if (cursorY + rowHeight > 778) {
        startNewPage();
        cursorY = headerDividerY + 14;
        renderTableHeader(currentCommands, cursorY);
        cursorY += 23;
      }

      if (rowIdx % 2 === 1) {
        currentCommands.push("0.976 0.984 0.992 rg");
        currentCommands.push(drawRect(MARGIN_X, cursorY, CONTENT_WIDTH, rowHeight, "f"));
      }

      currentCommands.push("0.886 0.910 0.941 RG");
      currentCommands.push("0.5 w");
      currentCommands.push(
        drawLine(
          MARGIN_X,
          cursorY + rowHeight,
          TABLE_RIGHT_X,
          cursorY + rowHeight
        )
      );

      config.columns.forEach((col, cIdx) => {
        const lines = cellLines[cIdx];
        lines.forEach((styledLine, lIdx) => {
          currentCommands.push(
            drawText(
              styledLine.text,
              resolveColumnTextX(col, styledLine.text, styledLine.font, styledLine.fontSize),
              cursorY + 12.5 + lIdx * 10.2,
              styledLine.font,
              styledLine.fontSize,
              styledLine.color
            )
          );
        });
      });

      cursorY += rowHeight;
    });
  }

  if (config.footerNote && config.footerNote.body.trim()) {
    const noteLines = wrapColumnText(config.footerNote.body, 112);
    const boxHeight = Math.max(36, 22 + noteLines.length * 11);
    if (cursorY + boxHeight + 14 > 785) {
      startNewPage();
      cursorY = headerDividerY + 16;
    } else {
      cursorY += 12;
    }
    currentCommands.push("0.97 0.98 0.99 rg");
    currentCommands.push("0.86 0.90 0.95 RG");
    currentCommands.push("0.7 w");
    currentCommands.push(drawRect(MARGIN_X, cursorY, CONTENT_WIDTH, boxHeight, "B"));
    currentCommands.push(
      drawText(config.footerNote.title, MARGIN_X + 10, cursorY + 13, "F2", 8.5, COLOR_SLATE_900)
    );
    noteLines.forEach((line, idx) => {
      currentCommands.push(
        drawText(line, MARGIN_X + 10, cursorY + 25 + idx * 11, "F1", 8, COLOR_SLATE_700)
      );
    });
  }

  const totalPages = pagesCommands.length;
  pagesCommands.forEach((cmds, pageIdx) => {
    cmds.push("0.88 0.90 0.93 RG");
    cmds.push("0.8 w");
    cmds.push(drawLine(MARGIN_X, 800, TABLE_RIGHT_X, 800));

    cmds.push(
      drawText(
        "Araya Business Hub Platform - Dokumen resmi dihasilkan otomatis oleh sistem.",
        MARGIN_X,
        812,
        "F1",
        7.5,
        COLOR_SLATE_500
      )
    );
    const pageLabel = `Halaman ${pageIdx + 1} dari ${totalPages}`;
    const pageLabelX = Math.max(
      450,
      TABLE_RIGHT_X - estimatePdfTextWidth(pageLabel, "F2", 7.5)
    );
    cmds.push(
      drawText(pageLabel, pageLabelX, 812, "F2", 7.5, COLOR_SLATE_700)
    );
  });

  return assemblePdf14Document(pagesCommands);
}
