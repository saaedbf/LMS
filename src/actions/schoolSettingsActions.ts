"use server";

import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/auth-helpers";
import { isScopeError } from "@/lib/auth-helpers-utils";
import { PERMISSIONS } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import { updateSchoolSettingsSchema } from "@/lib/schemas/schoolSettings";

const SETTINGS_ROUTE = "/dashboard/manager/settings";

type ActionSuccess<T> = { status: "success"; data: T };
type ActionError = { status: "error"; error: string };

function success<T>(data: T): ActionSuccess<T> {
  return { status: "success", data };
}

function error(message: string): ActionError {
  return { status: "error", error: message };
}

// ==========================================
// ۱. دریافت تنظیمات مدرسه (یا ایجاد پیش‌فرض)
// ==========================================
export async function getSchoolSettings() {
  const scope = await getScope(PERMISSIONS.MANAGE_SETTINGS, {
    managerOnly: true,
  });
  if (isScopeError(scope)) return error(scope.error);

  try {
    let settings = await prisma.schoolSettings.findUnique({
      where: { schoolId: scope.schoolId },
    });

    if (!settings) {
      settings = await prisma.schoolSettings.create({
        data: {
          schoolId: scope.schoolId,
          gradingType: "NUMERIC",
          dailyBellCount: 3,
          showTuitionInStudentPanel: true,
          showDisciplinaryInStudentPanel: true,
          showAbsencesInStudentPanel: true,
          showReportCardsInStudentPanel: true,
          passingScore: 10, // ⬅️ جدید
        },
      });
    }

    return success(settings);
  } catch (err) {
    console.error("getSchoolSettings error:", err);
    return error("خطا در دریافت تنظیمات");
  }
}

// ==========================================
// ۲. به‌روزرسانی تنظیمات مدرسه
// ==========================================
export async function updateSchoolSettings(input: unknown) {
  const parsed = updateSchoolSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message || "داده نامعتبر");
  }

  const scope = await getScope(PERMISSIONS.MANAGE_SETTINGS, {
    managerOnly: true,
  });
  if (isScopeError(scope)) return error(scope.error);

  try {
    const settings = await prisma.schoolSettings.upsert({
      where: { schoolId: scope.schoolId },
      update: {
        gradingType: parsed.data.gradingType,
        showTuitionInStudentPanel: parsed.data.showTuitionInStudentPanel,
        dailyBellCount: parsed.data.dailyBellCount,
        showDisciplinaryInStudentPanel:
          parsed.data.showDisciplinaryInStudentPanel,
        showAbsencesInStudentPanel: parsed.data.showAbsencesInStudentPanel,
        showReportCardsInStudentPanel:
          parsed.data.showReportCardsInStudentPanel,
        passingScore: parsed.data.passingScore, // ⬅️ جدید
        lastEditedByUsername: scope.username,
      },
      create: {
        schoolId: scope.schoolId,
        gradingType: parsed.data.gradingType,
        showTuitionInStudentPanel: parsed.data.showTuitionInStudentPanel,
        dailyBellCount: parsed.data.dailyBellCount,
        showDisciplinaryInStudentPanel:
          parsed.data.showDisciplinaryInStudentPanel,
        showAbsencesInStudentPanel: parsed.data.showAbsencesInStudentPanel,
        showReportCardsInStudentPanel:
          parsed.data.showReportCardsInStudentPanel,
        passingScore: parsed.data.passingScore, // ⬅️ جدید
        lastEditedByUsername: scope.username,
      },
    });

    revalidatePath(SETTINGS_ROUTE);
    return success(settings);
  } catch (err) {
    console.error("updateSchoolSettings error:", err);
    return error("خطا در ذخیره تنظیمات");
  }
}
