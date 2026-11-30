const workspaceDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Colombo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const monthName = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});

export function workspaceToday(date = new Date()) {
  return workspaceDate.format(date);
}

export function formatWorkspaceMonth(month: string) {
  return monthName.format(new Date(`${month}-01T00:00:00Z`));
}
