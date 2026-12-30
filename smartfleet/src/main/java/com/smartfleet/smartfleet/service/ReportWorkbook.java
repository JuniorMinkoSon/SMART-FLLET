package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.CostReportResponse;
import com.smartfleet.smartfleet.dto.CostReportResponse.CostLine;
import com.smartfleet.smartfleet.dto.CostReportResponse.MissionCost;
import com.smartfleet.smartfleet.dto.FleetReportResponse;
import org.dhatim.fastexcel.Workbook;
import org.dhatim.fastexcel.Worksheet;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;

/** Classeur Excel joint au mail : synthèse, engins, chantiers, missions. Mêmes chiffres que l'écran Rapports. */
final class ReportWorkbook {

    private ReportWorkbook() {
    }

    static byte[] build(String period, CostReportResponse costs, FleetReportResponse fleet) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (Workbook book = new Workbook(out, "SmartFleet", "1.0")) {
            CostLine t = costs.getTotals();
            sheet(book, "Synthèse", new int[] {38, 26}, List.of(
                new Object[] {"Indicateur", "Valeur"},
                new Object[] {"Période", period},
                new Object[] {"Carburant (FCFA)", t.getFuel()},
                new Object[] {"Dépenses (FCFA)", t.getExpenses()},
                new Object[] {"Atelier (FCFA)", t.getWorkshop()},
                new Object[] {"Coût d'exploitation (FCFA)", t.getTotal()},
                new Object[] {"Engins du parc, à ce jour", fleet.getFleet().getTotal()},
                new Object[] {"Engins disponibles, à ce jour", fleet.getFleet().getAvailable()},
                new Object[] {"Engins immobilisés, à ce jour", fleet.getFleet().getImmobilized()},
                new Object[] {"Missions en cours, à ce jour", fleet.getMissions().getActive()}));
            costSheet(book, "Par engin", "Engin", "Type", costs.getByVehicle());
            costSheet(book, "Par chantier", "Chantier", "Détail", costs.getBySite());

            List<Object[]> missions = new java.util.ArrayList<>();
            missions.add(new Object[] {"Mission", "Chantier", "Client", "Engin", "Budget (FCFA)",
                "Carburant (FCFA)", "Dépenses (FCFA)", "Coût réel (FCFA)", "% du budget"});
            for (MissionCost m : costs.getMissions()) {
                missions.add(new Object[] {m.getCode(), m.getSite(), m.getClient(), m.getVehicleCode(),
                    m.getBudget(), m.getFuel(), m.getExpenses(), m.getTotal(), m.getBudgetRatio()});
            }
            sheet(book, "Missions", new int[] {14, 30, 24, 14, 16, 18, 18, 18, 14}, missions);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return out.toByteArray();
    }

    private static void costSheet(Workbook book, String name, String key, String detail, List<CostLine> lines)
        throws IOException {
        List<Object[]> rows = new java.util.ArrayList<>();
        rows.add(new Object[] {key, detail, "Carburant (FCFA)", "Dépenses (FCFA)", "Atelier (FCFA)", "Total (FCFA)"});
        for (CostLine l : lines) {
            rows.add(new Object[] {l.getLabel(), l.getDetail(), l.getFuel(), l.getExpenses(), l.getWorkshop(),
                l.getTotal()});
        }
        sheet(book, name, new int[] {30, 26, 18, 18, 18, 18}, rows);
    }

    private static void sheet(Workbook book, String name, int[] widths, List<Object[]> rows) throws IOException {
        Worksheet sheet = book.newWorksheet(name);
        for (int c = 0; c < widths.length; c++) {
            sheet.width(c, widths[c]);
        }
        for (int r = 0; r < rows.size(); r++) {
            Object[] row = rows.get(r);
            for (int c = 0; c < row.length; c++) {
                if (row[c] instanceof Number n) {
                    sheet.value(r, c, n);
                    sheet.style(r, c).format("#,##0").set();
                } else if (row[c] != null) {
                    sheet.value(r, c, row[c].toString());
                }
            }
        }
        sheet.range(0, 0, 0, widths.length - 1).style().bold().fillColor("DDE3F0").set();
        sheet.freezePane(0, 1);
        sheet.finish();
    }
}
