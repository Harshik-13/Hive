export async function sendReminders(): Promise<{ categoryReminders: number; summaryReminders: number }> {
  // V1 redesign removes mandatory category selection and mandatory work summary reminders.
  return { categoryReminders: 0, summaryReminders: 0 };
}
