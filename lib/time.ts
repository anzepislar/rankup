export function formatRelativeTime(dateString: string): string {
  const diffSeconds = Math.max(0, Math.floor((Date.now() - new Date(dateString).getTime()) / 1000));

  if (diffSeconds < 60) {
    return 'just now';
  }

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function formatLastUpdated(dateString: string): string {
  const dayDiff = Math.round((startOfDay(new Date()) - startOfDay(new Date(dateString))) / (24 * 60 * 60 * 1000));

  if (dayDiff <= 0) {
    return 'today';
  }
  if (dayDiff === 1) {
    return 'yesterday';
  }
  return `${dayDiff} days ago`;
}

export function formatShortDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
