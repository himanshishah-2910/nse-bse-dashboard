"use client";
// Excel + PDF export for the news comparison (runs in the browser)

const short = (s = "", n = 260) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const fmtDate = (iso) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export function buildGrid(companies, data) {
  const dates = new Set();
  companies.forEach((c) => (data[c.symbol] || []).forEach((i) => dates.add(i.date)));
  return [...dates].sort().reverse().map((d) => ({
    date: d,
    cells: companies.map((c) => (data[c.symbol] || []).filter((i) => i.date === d)),
  }));
}

const cellText = (items, n) =>
  items.map((i) => `${i.time ? i.time + " · " : ""}${i.subject}${i.details ? " — " + (n ? short(i.details, n) : i.details) : ""}`).join("\n\n");

export async function exportExcel({ companies, data, from, to }) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const grid = buildGrid(companies, data);

  // 1. Side by side
  const head = ["Date", ...companies.map((c) => `${c.name || c.symbol} (${c.symbol})`)];
  const rows = grid.map((r) => [fmtDate(r.date), ...r.cells.map((items) => cellText(items))]);
  const ws1 = XLSX.utils.aoa_to_sheet([[`Announcements comparison: ${fmtDate(from)} to ${fmtDate(to)}`], [], head, ...rows]);
  ws1["!cols"] = [{ wch: 14 }, ...companies.map(() => ({ wch: 60 }))];
  XLSX.utils.book_append_sheet(wb, ws1, "Side by side");

  // 2. Every announcement as one row
  const flat = [["Date", "Time", "Symbol", "Company", "Source", "Subject", "Details", "Summary", "Document link"]];
  companies.forEach((c) =>
    (data[c.symbol] || []).forEach((i) =>
      flat.push([i.date, i.time, i.symbol, i.company, i.source, i.subject, i.details, i.summary, i.link])
    )
  );
  const ws2 = XLSX.utils.aoa_to_sheet(flat);
  ws2["!cols"] = [{ wch: 11 }, { wch: 6 }, { wch: 12 }, { wch: 30 }, { wch: 7 }, { wch: 28 }, { wch: 70 }, { wch: 70 }, { wch: 50 }];
  ws2["!autofilter"] = { ref: `A1:I${flat.length}` };
  XLSX.utils.book_append_sheet(wb, ws2, "All announcements");

  // 3. Summary counts
  const subjects = [...new Set(companies.flatMap((c) => (data[c.symbol] || []).map((i) => i.subject)))].sort();
  const sum = [["Subject", ...companies.map((c) => c.symbol)], ["TOTAL", ...companies.map((c) => (data[c.symbol] || []).length)]];
  subjects.forEach((s) => sum.push([s, ...companies.map((c) => (data[c.symbol] || []).filter((i) => i.subject === s).length)]));
  const ws3 = XLSX.utils.aoa_to_sheet(sum);
  ws3["!cols"] = [{ wch: 40 }, ...companies.map(() => ({ wch: 12 }))];
  XLSX.utils.book_append_sheet(wb, ws3, "Summary");

  XLSX.writeFile(wb, `News comparison ${companies.map((c) => c.symbol).join("-")} ${from} to ${to}.xlsx`);
}

export async function exportPDF({ companies, data, from, to }) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const grid = buildGrid(companies, data);

  doc.setFontSize(15);
  doc.text("NSE / BSE announcements comparison", 40, 40);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(`${fmtDate(from)} to ${fmtDate(to)}  ·  Generated ${new Date().toLocaleString("en-IN")}`, 40, 56);

  autoTable(doc, {
    startY: 70,
    head: [["", ...companies.map((c) => c.symbol)]],
    columnStyles: { 0: { cellWidth: 140 } },
    body: [["Total announcements", ...companies.map((c) => String((data[c.symbol] || []).length))]],
    theme: "grid",
    styles: { fontSize: 8 },
    headStyles: { fillColor: [37, 84, 232] },
  });

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 14,
    head: [["Date", ...companies.map((c) => `${c.name || c.symbol}`)]],
    body: grid.map((r) => [fmtDate(r.date), ...r.cells.map((items) => cellText(items, 220) || "-")]),
    theme: "grid",
    styles: { fontSize: 7, cellPadding: 4, valign: "top", overflow: "linebreak" },
    headStyles: { fillColor: [11, 21, 48], fontSize: 8 },
    columnStyles: {
      0: { cellWidth: 62, fontStyle: "bold" },
      ...Object.fromEntries(companies.map((_, i) => [i + 1, { cellWidth: (doc.internal.pageSize.getWidth() - 80 - 62) / companies.length }])),
    },
    didDrawPage: () => {
      doc.setFontSize(7);
      doc.setTextColor(140);
      doc.text("Source: NSE corporate announcements & BSE RSS. For information only.", 40, doc.internal.pageSize.getHeight() - 16);
    },
  });

  doc.save(`News comparison ${companies.map((c) => c.symbol).join("-")} ${from} to ${to}.pdf`);
}
