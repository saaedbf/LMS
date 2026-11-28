import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Font,
} from "@react-pdf/renderer";

// ⬇⬇ فونت در سطح ماژول (مثل بقیه PDFها)
Font.register({
  family: "IRANSans",
  fonts: [
    {
      src: "/fonts/iransans-fanum/ttf/IRANSansWeb(FaNum).ttf",
      fontWeight: "normal",
    },
    {
      src: "/fonts/iransans-fanum/ttf/IRANSansWeb(FaNum)_Bold.ttf",
      fontWeight: "bold",
    },
  ],
});

const COLORS = {
  green: "#15803d",
  red: "#be123c",
  dark: "#0f172a",
  muted: "#475569",
  border: "#000",
};

type Row = {
  nationalCode: string;
  fullName: string;
  payeTitle: string;
  klassTitle: string;
  type: "DEBTOR" | "CREDITOR";
  amount: number;
  description: string;
};

type Props = {
  rows: Row[];
  schoolTitle: string;
  academicYearTitle: string;
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 14,
    paddingBottom: 14,
    paddingLeft: 18,
    paddingRight: 18,
    fontFamily: "IRANSans",
    fontSize: 9,
    direction: "rtl",
  },

  headerBox: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    marginBottom: 6,
  },
  headerRow: { flexDirection: "row-reverse" },
  headerCell: {
    flex: 1,
    padding: 4,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
    textAlign: "center",
    fontSize: 8,
    lineHeight: 1.5,
    fontWeight: "bold",
  },
  headerCellLast: {
    flex: 1,
    padding: 4,
    textAlign: "center",
    fontSize: 8,
    lineHeight: 1.5,
    fontWeight: "bold",
  },
  titleBar: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 3,
    backgroundColor: "#f0f0f0",
  },
  titleText: { fontSize: 11, fontWeight: "bold", textAlign: "center" },

  table: {
    width: "100%",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tableHeader: {
    flexDirection: "row-reverse",
    backgroundColor: "#f0f0f0",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  tableRow: {
    flexDirection: "row-reverse",
    borderBottomWidth: 0.5,
    borderBottomColor: "#666",
  },
  tableRowLast: { flexDirection: "row-reverse" },
  th: {
    padding: 3,
    borderLeftWidth: 0.5,
    borderLeftColor: COLORS.border,
    justifyContent: "center",
    alignItems: "center",
    fontWeight: "bold",
    fontSize: 7.5,
    textAlign: "center",
  },
  thLast: {
    padding: 3,
    justifyContent: "center",
    alignItems: "center",
    fontWeight: "bold",
    fontSize: 7.5,
    textAlign: "center",
  },
  td: {
    padding: 2,
    borderLeftWidth: 0.5,
    borderLeftColor: COLORS.border,
    justifyContent: "center",
    alignItems: "center",
    fontSize: 7.5,
    textAlign: "center",
  },
  tdRight: {
    padding: 2,
    borderLeftWidth: 0.5,
    borderLeftColor: COLORS.border,
    justifyContent: "center",
    alignItems: "center",
    fontSize: 7.5,
    textAlign: "right",
  },
  tdLast: {
    padding: 2,
    justifyContent: "center",
    alignItems: "center",
    fontSize: 7.5,
    textAlign: "center",
  },
  typeBadge: {
    fontSize: 7,
    fontWeight: "bold",
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
  },
});

function formatMoney(n: number): string {
  return n.toLocaleString("fa-IR");
}

export function FinancePdf({ rows, schoolTitle, academicYearTitle }: Props) {
  // ⬇⬇ عرض ستون‌ها (درصد)
  const COL = {
    rowNo: "4%",
    nationalCode: "12%",
    fullName: "20%",
    paye: "8%",
    klass: "8%",
    type: "10%",
    amount: "12%",
    description: "26%",
  };

  return (
    <Document>
      <Page size="A4" orientation="landscape" style={styles.page} wrap>
        {/* هدر سه ستونه */}
        <View style={styles.headerBox} fixed>
          <View style={styles.headerRow}>
            <View style={styles.headerCell}>
              <Text>جمهوری اسلامی ایران</Text>
              <Text>وزارت آموزش و پرورش</Text>
              <Text>سال تحصیلی: {academicYearTitle}</Text>
              <Text>گزارش مالی</Text>
            </View>
            <View style={styles.headerCell}>
              <Text>مدرسه: {schoolTitle}</Text>
              <Text>تعداد رکورد: {rows.length}</Text>
            </View>
            <View style={styles.headerCellLast}>
              <Text>تاریخ: {new Date().toLocaleDateString("fa-IR")}</Text>
              <Text>
                بدهکار: {rows.filter((r) => r.type === "DEBTOR").length}
              </Text>
              <Text>
                بستانکار: {rows.filter((r) => r.type === "CREDITOR").length}
              </Text>
            </View>
          </View>
          <View style={styles.titleBar}>
            <Text style={styles.titleText}>لیست مالی دانش‌آموزان</Text>
          </View>
        </View>

        {/* جدول */}
        <View style={styles.table}>
          <View style={styles.tableHeader} fixed>
            <View style={[styles.th, { width: COL.rowNo }]}>
              <Text>#</Text>
            </View>
            <View style={[styles.th, { width: COL.nationalCode }]}>
              <Text>کد ملی</Text>
            </View>
            <View style={[styles.th, { width: COL.fullName }]}>
              <Text>نام و نام خانوادگی</Text>
            </View>
            <View style={[styles.th, { width: COL.paye }]}>
              <Text>پایه</Text>
            </View>
            <View style={[styles.th, { width: COL.klass }]}>
              <Text>کلاس</Text>
            </View>
            <View style={[styles.th, { width: COL.type }]}>
              <Text>نوع</Text>
            </View>
            <View style={[styles.th, { width: COL.amount }]}>
              <Text>مبلغ</Text>
            </View>
            <View style={[styles.thLast, { width: COL.description }]}>
              <Text>شرح</Text>
            </View>
          </View>

          {rows.map((r, i) => {
            const isDebtor = r.type === "DEBTOR";
            const color = isDebtor ? COLORS.red : COLORS.green;
            const typeLabel = isDebtor ? "بدهکار" : "بستانکار";

            return (
              <View
                key={i}
                style={
                  i === rows.length - 1 ? styles.tableRowLast : styles.tableRow
                }
                wrap={false}
              >
                <View style={[styles.td, { width: COL.rowNo }]}>
                  <Text>{i + 1}</Text>
                </View>
                <View style={[styles.td, { width: COL.nationalCode }]}>
                  <Text>{r.nationalCode}</Text>
                </View>
                <View style={[styles.tdRight, { width: COL.fullName }]}>
                  <Text style={{ fontWeight: "bold" }}>{r.fullName}</Text>
                </View>
                <View style={[styles.td, { width: COL.paye }]}>
                  <Text>{r.payeTitle}</Text>
                </View>
                <View style={[styles.td, { width: COL.klass }]}>
                  <Text>{r.klassTitle}</Text>
                </View>
                <View style={[styles.td, { width: COL.type }]}>
                  <Text style={{ color, fontWeight: "bold" }}>{typeLabel}</Text>
                </View>
                <View style={[styles.td, { width: COL.amount }]}>
                  <Text style={{ color, fontWeight: "bold" }}>
                    {formatMoney(r.amount)}
                  </Text>
                </View>
                <View style={[styles.tdRight, { width: COL.description }]}>
                  <Text style={{ textAlign: "right" }}>{r.description}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </Page>
    </Document>
  );
}
